// Línea C. Solo comparte la base con A y B.
import { groups, ina, ideam, map, reports, sia } from './estaciones.js';
import { pairs, feeds, ifrc, ops, gob } from './oficial.js';
import { archivar, novedades } from './medidores.js';
import { queueC, vencer } from './bot.js';
import { SITE } from '../config/site.js';

const jobs = [];
function add(key, run, minute, period, index) {
  const name = run === reports ? 'reports' : key.split(':')[1] + (index ?? '');
  jobs.push({ key, run, minute, period, index, name });
}
add('est:sgb', map, 2, 30);
add('est:ina', ina, 4, 120);
add('est:ideam', ideam, 14, 180);
add('est:sia', sia, 34, 60);
add('of:ops', ops, 24, 360);
// Los minutos terminados en 1 o 6 son para SAT, los de 3 u 8 para noticias.
groups.forEach((_, i) => add('est:sat', ina, Math.floor(i * 12 / groups.length) * 5 + 1, 60, i));
pairs.forEach((_, i) => add('of:ifrc', ifrc, [5, 45, 85, 125, 165][i], 180, i));
feeds.forEach((_, i) => add('of:gob', gob, i * 5 + 3, 60, i));
add('est:sgb', reports, 0, 10);
const keys = [...new Set(jobs.map(j => j.key))];
export function nextC(min, missing = [], errors = {}) {
  const ready = j => {
    const e = errors[j.name];
    return !e || min - e.last >= (min - e.first >= 360 ? 60 : 10);
  };
  return jobs.find(j => missing.includes(j.key) && j.run !== reports && ready(j)) ||
    jobs.find(j => min % j.period === j.minute && ready(j)) ||
    jobs.filter(j => errors[j.name] && ready(j)).sort((a, b) => errors[a.name].last - errors[b.name].last)[0];
}
const select = (db, key) => db.prepare('SELECT v FROM kv WHERE k = ?').bind(key);
const save = (db, key, value) => db.prepare('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(key, JSON.stringify(value));
export async function lineC(db, io) {
  const now = io.now(), min = Math.floor(now / 60000);
  const { results } = await db.prepare("SELECT k, CASE WHEN k='c:err' THEN v END AS v FROM kv WHERE k IN (" +
    keys.map(() => '?').join() + ",'c:err')").bind(...keys).all();
  const errors = JSON.parse(results.find(x => x.k === 'c:err')?.v || '{}');
  const job = nextC(min, keys.filter(k => !results.some(x => x.k === k)), errors);
  if (!job) return;
  const { key, run, index, name } = job, detail = run === reports;
  // Los medidores que alguien sigue por Telegram salen de estas dos lecturas. Si falla lo que hace falta para avisar, las mediciones se juntan igual.
  const med = { 'est:ina': 'ina', 'est:sia': 'sia' }[key], base = () => [select(db, key), ...detail ? [select(db, 'c:sgb')] : []];
  let rows, avisos = !!med;
  try { rows = await db.batch([...base(), ...med ? [select(db, 'c:av'), db.prepare("SELECT DISTINCT reg FROM tg_subs WHERE reg >= 'est-' AND reg < 'est.'")] : []]); }
  catch (e) { if (!med) throw e; console.error('medidores:', e.message); avisos = false; rows = await db.batch(base()); }
  const read = i => JSON.parse(rows[i].results[0]?.v || '{}'), old = read(0), r = detail && read(1);
  let out;
  try {
    out = await run(io, old, detail ? r : index);
    delete errors[name];
  } catch (e) {
    // No persistir direcciones ni fragmentos de respuestas en mensajes de excepción.
    const status = /^(\d{3}) /.exec(e?.message)?.[1];
    const m = status ? 'HTTP ' + status : e?.name === 'TimeoutError' ? 'Tiempo agotado' : 'No se pudo leer';
    errors[name] = { first: errors[name]?.first ?? min, last: min };
    out = { ...old, err: { at: now.toISOString(), m: (run === gob ? feeds[index][1] : name) + ' · ' + m } };
  }
  // Solo si nadie guardó otra cosa desde que se leyó: una corrida que falla o llega tarde no pisa la lectura de otra.
  const { muestras, ...dato } = out, propio = db.prepare('INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT (k) DO UPDATE SET v = excluded.v WHERE kv.v IS ?3').bind(key, JSON.stringify(dato), rows[0].results[0]?.v ?? null);
  const writes = [propio, save(db, 'c:err', errors)];
  if (detail) writes.push(save(db, 'c:sgb', r));
  let extra;
  if (avisos && !out.err) try {
    const antes = rows[1].results[0]?.v, { list, mem } = novedades(med, old.v, dato.v, new Set(rows[2].results.map(x => x.reg)), +now, JSON.parse(antes || '{}'), SITE, muestras);
    // La memoria lleva una marca propia: si otra corrida se adelantó con ella o con las mediciones, no se guarda nada y los avisos no se encolan dos veces.
    const nueva = JSON.stringify({ ...mem, _: crypto.randomUUID() });
    // Tampoco se pisan sus mediciones: las que quedan guardadas son las que se compararon con esa memoria.
    const gano = db.prepare("INSERT INTO kv (k, v) SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM kv WHERE k = 'c:av' AND v = ?3) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(key, JSON.stringify(dato), nueva);
    extra = [db.prepare("INSERT INTO kv (k, v) SELECT 'c:av', ?1 WHERE (SELECT v FROM kv WHERE k = ?3) IS ?4 ON CONFLICT (k) DO UPDATE SET v = excluded.v WHERE kv.v IS ?2").bind(nueva, antes ?? null, key, rows[0].results[0]?.v ?? null), gano, ...writes.slice(1), ...list.some(p => p.paso) ? [vencer(db, list, 'c:av', nueva)] : [], ...queueC(db, list, +now, nueva)];
  } catch (e) { console.error('medidores:', e.message); }
  try { await db.batch(extra || writes); } catch (e) { if (!extra) throw e; console.error('medidores:', e.message); await db.batch(writes); }
  // La historia va aparte: si falla, el aviso sale igual, y la próxima lectura la completa.
  if (med && !out.err) try { await db.batch([archivar(db, med, dato.v, +now, muestras)]); } catch (e) { console.error('historia:', e.message); }
  return name;
}
