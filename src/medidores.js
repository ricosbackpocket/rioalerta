// Medidores que se siguen por separado (config/medidores.js): qué merece un aviso, qué se archiva y qué contesta el bot.
// Los datos son los de la línea C: { "21": [nivel, cuándo, cambio en 24 h, …] } de est:ina y est:sia.
import { MEDIDORES, MED, limiteSalto, nombreDe, rioDe, rutaDe } from '../config/medidores.js';
import { CORRIGE, RARO, num, when } from './telegram.js';

const H = 36e5, DAY = 24 * H, NOMBRE = { ina: 'INA', sia: 'SIAGUAPY' }, partes = m => m.id.split(':'), dia = t => new Date(t - 3 * H).toISOString().slice(0, 10);
const NIVEL = m => ['por debajo del nivel de alerta', 'nivel de ALERTA', m.cc === 'PY' ? 'nivel CRÍTICO' : 'nivel de EVACUACIÓN', 'nivel de DESASTRE'];
// 0 debajo de alerta, 1 alerta, 2 evacuación o crítico, 3 desastre; null si la fuente no publica niveles. Se compara con dos decimales, como se muestra.
// Primero a milímetros: 9.995 × 100 da 999,4999 y quedaría en 9,99 (igual que r2 en web/pure.js).
const r2 = v => Math.round(Math.round(v * 1000) / 10) / 100;
export const estado = (m, v) => { v = r2(v); return m.a == null ? null : m.d != null && v >= m.d ? 3 : m.e != null && v >= m.e ? 2 : v >= m.a ? 1 : 0; };
// Las que van a la medianoche argentina son de todo el día: se escribe el día, sin hora. Donde publican varias por día, la medianoche es una hora más.
const fecha = (t, m) => m.horas || (t - 3 * H) % DAY ? when(t) : when(t).slice(0, 5);
export const textoNivel = (m, x) => { const s = estado(m, x[0]); return `${rioDe(m)}: ${num(r2(x[0]), 2)} m${s == null ? '' : ', ' + NIVEL(m)[s]}. Dato del ${fecha(x[1], m)}, ${NOMBRE[partes(m)[0]]}.`; };
// Hay ciudades y medidores con el mismo nombre: cada aviso dice que es un medidor, cuál y de qué provincia.
const quien = m => `📏 Medidor ${nombreDe(m)}. `;
const cambio = (cm, desde) => cm ? ` ${cm > 0 ? 'Subió' : 'Bajó'} ${Math.abs(cm)} cm ${desde}.` : '', MAREA = ' Acá el nivel cambia con la marea.';
// Cuánto cambió una medición en 24 horas, contra la de la tanda más cercana a esa hora del día anterior.
const en24 = (l, x) => { let d = H + 1, v; for (const p of l) { const q = Math.abs(x[1] - DAY - p[1]); if (q < d) { d = q; v = Math.round((x[0] - p[0]) * 1000) / 1000; } } return v; };
const ok = (x, now) => Number.isFinite(x?.[0]) && Number.isFinite(x[1]) && x[1] <= now;

// mem, por medidor: t y w, última medición leída y su altura; s, último nivel avisado; o, medición con la que empezó; u, última que lo alcanzó;
// v y r, altura desde la que se cuenta el cambio y de cuándo es; b, la que valía antes de la última medición, por si la fuente la corrige; q, día del último aviso. subs: los que alguien sigue. muestras: todas las del día, de los que publican varias.
// No descartamos ningún valor publicado: si cambia de golpe, el aviso pide confirmarlo en la fuente.
// Con marea el río cruza el mismo nivel dos veces por día: se avisa al subir, con el pico más alto de la tanda, y al bajar recién cuando pasó casi un día sin volver y no está subiendo.
// Lo de más de dos días ya no se avisa ni cuenta.
export function novedades(src, antes, ahora, subs, now, mem, site, muestras) {
  const list = [], out = { ...mem };
  for (const m of MEDIDORES) {
    const [de, k] = partes(m); if (de !== src) continue;
    const a = ahora?.[k], b = antes?.[k]; if (!ok(a, now) || now - a[1] > 2 * DAY) continue;
    const de0 = ok(b, now) ? b : a, s0 = estado(m, de0[0]), M = mem[m.slug] ? { ...mem[m.slug] } : { t: de0[1], w: de0[0], s: s0, o: de0[1], u: de0[1], v: de0[0], r: de0[1], q: dia(de0[1]) };
    const l = muestras?.[k]?.length ? muestras[k] : [a]; let aviso, pico;
    for (const x of l) {
      if (!ok(x, now) || now - x[1] > 2 * DAY || x[1] < M.t || x[1] === M.t && x[0] === M.w) continue;
      const corrige = x[1] === M.t, s = estado(m, x[0]), cm = Math.round((x[0] - M.v) * 100), hoy = dia(x[1]); if (!corrige) M.b = [M.v, M.r];
      const b = M.b || [M.v, M.r], base = x[1] - b[1] <= 3 * DAY ? b[0] : null;
      const paso = s == null ? 0 : s > M.s ? 1 : s < M.s && (!m.marea || corrige && M.o === x[1] || x[0] <= M.w && x[1] - M.u >= 20 * H) ? -1 : x[0] > pico ? 1 : 0;
      if (paso || !m.marea && !corrige && cm && hoy > M.q) {
        const lim = limiteSalto(m), raro = base != null && Math.abs(Math.round((x[0] - base) * 100)) >= lim * 100 || Math.abs(x[1] === a[1] ? a[2] ?? en24(l, x) : en24(l, x)) >= lim;
        // Con esto, quien reparte (bot.js) tira o corrige lo que quedó viejo mientras esperaba: at y v, de qué medición sale; b, la altura anterior; n, su nivel; st y paso, si cambió de nivel.
        // pico: con marea, que ya haya bajado no quita que llegó.
        aviso = { regs: [m.slug], pri: paso > 0 ? Math.min(s + 1, 3) : paso < 0 ? 1 : 0, u: site + rutaDe(m), of: m.slug, at: x[1], v: x[0], b: base, n: String(s), ...paso && { st: String(s), paso: 1 }, ...m.marea && paso > 0 && { pico: 1 },
          txt: (paso > 0 ? s > 1 ? '🔴 SUBIÓ DE NIVEL: ' : '🟠 SUBIÓ DE NIVEL: ' : paso < 0 ? '🟢 BAJÓ DE NIVEL: ' : '') + quien(m) + textoNivel(m, x) + (corrige ? CORRIGE : m.marea ? '' : cambio(cm, `desde el ${fecha(M.r, m)}`)) + (raro ? RARO : '')
            + (m.marea ? MAREA + (x[1] < a[1] ? ` Última medición: ${num(a[0], 2)} m (${when(a[1])}).` : '') : '') };
        M.v = x[0]; M.r = x[1]; M.q = hoy; if (m.marea) pico = paso > 0 ? x[0] : undefined;
      } else if (m.marea || !cm || corrige && M.r === x[1]) { M.v = x[0]; M.r = x[1]; } // sin aviso, pero la próxima cuenta sale de acá
      if (paso || s === M.s) { if (s !== M.s) M.o = x[1]; M.s = s; M.u = x[1]; }
      M.t = x[1]; M.w = x[0];
    }
    if (aviso && subs.has(m.slug)) list.push(aviso);
    out[m.slug] = M;
  }
  return { list: list.sort((p, q) => q.pri - p.pri), mem: out };
}

// Un aviso que esperaba sale con la última altura si el nivel es el mismo; si es de la misma medición, la fuente la corrigió.
// Con marea sale como se anotó: el pico llegó aunque ahora esté más bajo, y ante la duda preferimos que un aviso de evacuación salga.
export function alDia(p, x) {
  const m = MED[p.of]; if (!m || m.marea || !x || x[1] < p.at || x[1] === p.at && r2(x[0]) === r2(p.v) || String(estado(m, x[0])) !== p.n) return p;
  return { ...p, txt: p.txt.split(textoNivel(m, [p.v, p.at]))[0] + textoNivel(m, x) + (x[1] === p.at ? CORRIGE : '') + (Math.abs(x[2]) >= limiteSalto(m) || p.b != null && Math.abs(Math.round((x[0] - p.b) * 100)) >= limiteSalto(m) * 100 ? RARO : '') };
}

// La historia de cada medidor: un valor por día, el último que publicó la fuente. De los que publican varios, el más alto de cada día que las muestras cubren entero.
export const archivar = (db, src, v, now, muestras) => {
  const filas = MEDIDORES.flatMap(m => {
    const [de, k] = partes(m), x = v?.[k], l = (muestras?.[k] || []).filter(p => ok(p, now)); if (de !== src) return [];
    if (l.length) { const d = {}; for (const p of l) if (dia(p[1]) > dia(l[0][1])) d[dia(p[1])] = Math.max(d[dia(p[1])] ?? -Infinity, p[0]); return Object.entries(d).map(([k, n]) => [m.slug, k, n]); }
    return !m.horas && ok(x, now) && now - x[1] < 7 * DAY ? [[m.slug, dia(x[1]), x[0]]] : [];
  });
  return db.prepare(`INSERT INTO nivel (slug, dia, v) SELECT value ->> 0, value ->> 1, value ->> 2 FROM json_each(?1) WHERE true
    ON CONFLICT (slug, dia) DO UPDATE SET v = excluded.v WHERE nivel.v IS NOT excluded.v`).bind(JSON.stringify(filas));
};

// Las mediciones guardadas de estos medidores: { slug: [nivel, cuándo, cambio] }.
export const medidasQuery = (db, slugs) => db.prepare('SELECT j.value ->> 0 s, json_extract(kv.v, j.value ->> 2) x FROM json_each(?1) j JOIN kv ON kv.k = j.value ->> 1')
  .bind(JSON.stringify(slugs.filter(s => MED[s]).map(s => { const [de, k] = partes(MED[s]); return [s, 'est:' + de, `$.v."${k}"`]; })));
export const deMedidas = r => Object.fromEntries(r.results.map(r => [r.s, r.x && JSON.parse(r.x)]));
export const medidas = async (db, slugs) => slugs.some(s => MED[s]) ? deMedidas(await medidasQuery(db, slugs).all()) : {};
// Cómo está un medidor ahora, para el bot.
export function medidor(m, x, now) {
  if (!ok(x, now + H)) return '🌊 No hay una medición reciente.';
  return '🌊 ' + textoNivel(m, x) + (Number.isFinite(x[2]) ? cambio(Math.round(x[2] * 100), 'en 24 horas') || ' Sin cambios en 24 horas.' : '') + (Math.abs(x[2]) >= limiteSalto(m) ? RARO : '') + (now - x[1] > 2 * DAY ? ' Es el último dato que encontramos.' : '') + (m.marea ? MAREA : '');
}
