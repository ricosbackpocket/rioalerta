// Carga inicial de la historia de los medidores sueltos (tabla nivel). Se corre una sola vez, o al agregar un medidor; después la línea C suma lo de cada día.
// node tools/historia-medidores.mjs <carpeta con los .csv del INA> <carpeta con los <id>.json de SIAGUAPY> > historia.sql
// INA: https://alerta.ina.gob.ar/a5/obs/puntual/observaciones?format=csv&series_id=21,22&timestart=…&timeend=…
// SIAGUAPY (CC BY 4.0): https://siaguapy.mades.gov.py/historico-datos/<id>/data
// Lo que ya está en la base no se pisa. Se carga todo lo que publicó la fuente, también los valores que saltan de golpe: la página pide confirmarlos. Acá solo se informan.
import { readFileSync, readdirSync } from 'node:fs';
import { MEDIDORES, limiteSalto } from '../config/medidores.js';

const [di, ds] = process.argv.slice(2), H = 36e5, DAY = 24 * H, dia = t => new Date(t).toISOString().slice(0, 10), min = dia(Date.now() - 399 * DAY), hoy = dia(Date.now() - 3 * H);
const cuando = s => Date.parse(/Z$|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z'); // sin zona es UTC, igual que en src/estaciones.js
const N = {}; // id → día → [cuándo, nivel]
const poner = (m, d, t, v) => { if (v == null || v === '' || !Number.isFinite(+v) || d < min || d >= hoy) return; const n = N[m.id] ??= {}, x = n[d]; if (!x || (m.horas ? +v > x[1] : t >= x[0])) n[d] = [t, +v]; };
const ina = Object.fromEntries(MEDIDORES.filter(m => m.id.startsWith('ina:')).map(m => [m.id.slice(4), m]));
for (const f of readdirSync(di).filter(f => f.endsWith('.csv'))) {
  const [h, ...l] = readFileSync(`${di}/${f}`, 'utf8').trim().split(/\r?\n/).map(x => x.split(',')), c = k => h.indexOf(k), [s, a, v] = [c('series_id'), c('timestart'), c('valor')];
  if (Math.min(s, a, v) < 0) throw Error(`${f}: faltan columnas`);
  for (const x of l) if (ina[x[s]]) poner(ina[x[s]], dia(cuando(x[a]) - 3 * H), cuando(x[a]), x[v]);
}
for (const m of MEDIDORES.filter(m => m.id.startsWith('sia:'))) {
  const j = JSON.parse(readFileSync(`${ds}/${m.id.slice(4)}.json`, 'utf8'));
  for (const [t, v] of j.series_data || j.nivel_data || []) poner(m, dia(t), t, v);
}
const filas = [];
for (const m of MEDIDORES) {
  const l = Object.entries(N[m.id] || {}).map(([d, x]) => [d, Math.round(x[1] * 100) / 100]).sort((a, b) => a[0] < b[0] ? -1 : 1);
  const saltos = l.filter((x, i) => i && Math.abs(x[1] - l[i - 1][1]) >= limiteSalto(m)).map(x => x.join(' '));
  filas.push(...l.map(x => [m.slug, ...x])); console.error(m.slug.padEnd(28), String(l.length).padStart(4), l[0]?.[0], l.at(-1)?.join(' '), saltos.length ? `saltos ${saltos.length}: ${saltos.slice(0, 5).join('; ')}` : '');
}
for (let i = 0; i < filas.length; i += 60) console.log(`INSERT OR IGNORE INTO nivel(slug,dia,v) VALUES ${filas.slice(i, i + 60).map(f => `('${f[0]}','${f[1]}',${f[2]})`).join()};`);
console.error('filas', filas.length);
