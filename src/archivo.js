import { dia } from './ina.js';
import { CORRECCIONES } from '../config/correcciones.js';

// D1 lee el estado recién guardado, antes de soltar el turno.
const zonas = `WITH zonas(slug,z) AS (
  SELECT r.key, iif(r.type='object',r.value,'{}') FROM kv, json_each(kv.v,'$.regions') r
  WHERE k='latest' AND EXISTS (SELECT 1 FROM kv WHERE k='turno' AND v=?1)
)`;
const niveles = `${zonas}
  INSERT INTO nivel(slug,dia,v)
  SELECT slug, date(z ->> '$.ser.from','+' || p.key || ' days'), p.value
  FROM zonas, json_each(z,'$.ser.vals') p
  WHERE json_type(z,'$.ser.vals')='array' AND p.type IN ('integer','real')
    AND date(z ->> '$.ser.from') = z ->> '$.ser.from'
    AND date(z ->> '$.ser.from','+' || p.key || ' days') IS NOT NULL
  ON CONFLICT(slug,dia) DO UPDATE SET v=excluded.v WHERE nivel.v IS NOT excluded.v`;
// Cada medición con su hora, para el mapa. Las que llegan una vez por día ya están en nivel.
const lecturas = `${zonas}
  INSERT INTO lectura(slug,at,v)
  SELECT slug, m ->> '$.at', m ->> '$.v' FROM (
    SELECT slug, z -> '$.lv' m FROM zonas WHERE z ->> '$.lv.day' IS NULL
    UNION ALL SELECT slug, z -> '$.lv.prev' FROM zonas WHERE z ->> '$.lv.day' IS NULL)
  WHERE json_type(m,'$.v') IN ('integer','real') AND length(m ->> '$.at')>16 AND unixepoch(m ->> '$.at') BETWEEN unixepoch(?2,'-45 days') AND unixepoch(?2,'+1 hour')
  ON CONFLICT(slug,at) DO UPDATE SET v=excluded.v WHERE lectura.v IS NOT excluded.v`;
const viejas = "DELETE FROM lectura WHERE at < date(?2,'-45 days') AND EXISTS (SELECT 1 FROM kv WHERE k='turno' AND v=?1)";
// Lo que el organismo corrigió después de que lo guardáramos (config/correcciones.js).
const corregir = `UPDATE lectura SET v = c.v FROM (SELECT value ->> '$.slug' slug, value ->> '$.at' at, value ->> '$.de' de, value ->> '$.v' v FROM json_each(?2)) c
  WHERE lectura.slug = c.slug AND lectura.at = c.at AND abs(lectura.v - c.de) < .001 AND EXISTS (SELECT 1 FROM kv WHERE k='turno' AND v=?1)`;
// Vale la primera emisión del día, salvo que solo hubiera una reconstrucción.
const pron = `${zonas}, emisiones AS (
  SELECT slug, 'calc' src, ?2 em, z -> '$.tr' pts FROM zonas
  WHERE z ->> '$.cal.d'=?2 AND json_type(z,'$.tr')='array'
  UNION ALL
  SELECT slug, 'ina', date(z ->> '$.fc.at','-3 hours'), z -> '$.fc.pts' FROM zonas
  WHERE z ->> '$.fc.src'='ina' AND json_type(z,'$.fc.pts')='array'
  UNION ALL
  SELECT p.key, 'dmh', kv.v ->> '$.dmhfc.em', p.value FROM kv, json_each(kv.v,'$.dmhfc.v') p
  WHERE k='latest' AND p.type='array' AND EXISTS (SELECT 1 FROM kv WHERE k='turno' AND v=?1)
)
  INSERT INTO pron(slug,src,em,pts)
  SELECT slug,src,em,pts FROM emisiones WHERE em IS NOT NULL AND json_array_length(pts)>0
  ON CONFLICT(slug,src,em) DO UPDATE SET pts=excluded.pts, re=0 WHERE pron.re>0`;
export const archivo = (db, owner, now, l = CORRECCIONES.filter(c => now > Date.parse(c.at) && now - Date.parse(c.at) < 46 * 864e5)) => [db.prepare(niveles).bind(owner), db.prepare(pron).bind(owner, dia(now)), db.prepare(lecturas).bind(owner, new Date(+now).toISOString()), db.prepare(viejas).bind(owner, dia(now)),
  ...l.length ? [db.prepare(corregir).bind(owner, JSON.stringify(l))] : []];

// Con ||'' el numero viaja como texto para conservar el formato que le dio SQLite.
const consulta = `SELECT inicio,niveles,ina,calc,
    (SELECT json_group_array(json_array(at,v)) FROM
      (SELECT at,v FROM lectura WHERE slug=?1 AND at>=date(?2,'-31 days') ORDER BY unixepoch(at))) lec
  FROM (SELECT json_object('t',?3,'slug',?1,'desde',min(dia)) inicio,
      json_group_array(json_array(unixepoch(dia)/86400,json_quote(v)||'')) niveles
    FROM (SELECT dia,v FROM nivel WHERE slug=?1 AND dia BETWEEN date(?2,'-399 days') AND ?2
      AND v IS NOT NULL ORDER BY dia))
  CROSS JOIN (SELECT
      json_group_array(json_array(em,json(pts),re)) FILTER (WHERE src='ina') ina,
      json_group_array(json_array(em,json(pts),re)) FILTER (WHERE src='calc') calc
    FROM (SELECT src,em,pts,re FROM pron WHERE slug=?1 AND src IN ('ina','calc')
      AND em BETWEEN date(?2,'-99 days') AND ?2 ORDER BY src,em))`;
export async function historial(db, slug, now) {
  const { inicio, niveles, ina, calc, lec } = await db.prepare(consulta).bind(slug, dia(now), now).first();
  // Solo los huecos entre dos mediciones llevan null.
  const filas = JSON.parse(niveles), obs = [];
  for (const [d, v] of filas) {
    while (obs.length < d - filas[0][0]) obs.push('null');
    obs.push(v);
  }
  return `${inicio.slice(0, -1)},"obs":[${obs.join(',')}],"ina":${ina},"calc":${calc},"lec":${lec}}`;
}
