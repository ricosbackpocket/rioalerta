// Carga inicial del archivo de niveles y pronósticos (tablas nivel y pron). Se corre una sola vez; después el recolector agrega lo de cada día.
// node tools/archivo.mjs <latest.json> <carpeta de niveles> <carpeta de lluvia> <carpeta de lluvia-prevista.mjs> <carpeta del INA> <formula.json> > archivo.sql
// Carpeta del INA: corridas de su API (ina-312*.json, ina-289*.json) y, si está, leido.json = { zona: { emisión: [[día, nivel, mínimo, máximo], ...] } } con lo
// leído de los gráficos de sus informes diarios (re = 2).
// Los niveles y la lluvia vienen como { "2026-12-01": 7.5, ... }, un archivo por lugar. Nuestras estimaciones pasadas se recalculan con los datos que había
// cada día, la lluvia que Open-Meteo preveía ese día y una fórmula hecha solo con datos anteriores (formula.mjs --hasta ... --salida ...): llevan re = 1. Lo que ya esté en la base no se pisa.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { BY_SLUG, REGIONS } from '../config/regions.js';
import { FORMULA, LIMITES } from '../config/formula.js';
import { calcular } from '../src/calculo.js';
import { parseRun, dia } from '../src/ina.js';

const [fl, dn, dl, dp, di, fv] = process.argv.slice(2), json = f => JSON.parse(readFileSync(f, 'utf8')), st = json(fl);
const ok = Number.isFinite, objeto = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const zona = s => typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && Object.hasOwn(BY_SLUG, s);
const fecha = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && ok(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const lista = (a, n, test = ok) => Array.isArray(a) && a.length === n && a.every(test);
const nombres = a => Array.isArray(a) && a.length && a.every(zona);
const error = x => ok(x) && x >= 0, par = a => lista(a, 2, error);
function formula(f) {
  if (!objeto(f) || !nombres(f.up) || !nombres(f.ll)) return false;
  const n = f.c?.length;
  return [3, 7].includes(n) && lista(f.c, n, a => lista(a, 5 + 2 * f.up.length)) &&
    lista(f.e, n, par) && lista(f.q, n, error) && lista(f.r, n, error) && lista(f.m, n === 3 ? 1 : 2, par);
}
const mapa = (o, test) => objeto(o) && Object.keys(o).length && Object.entries(o).every(([s, v]) => zona(s) && test(v));
const vieja = json(fv);
if (!mapa(vieja?.FORMULA, formula) || !mapa(vieja?.LIMITES, a => lista(a, 3) && a[0] <= a[1] && a[2] >= 0)) throw Error('Fórmula o límites inválidos');
Object.assign(FORMULA, vieja.FORMULA); Object.assign(LIMITES, vieja.LIMITES);
function leer(d, s) {
  if (!zona(s)) throw Error('Zona inválida');
  const f = `${d}/${s}.json`, o = existsSync(f) ? json(f) : {};
  if (!objeto(o) || !Object.keys(o).every(fecha)) throw Error(`Serie inválida en ${s}`);
  return o;
}
const mas = (s, k) => new Date(Date.parse(s + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10), r2 = x => Math.round(x * 100) / 100;
for (const [s, r] of Object.entries(st.regions)) {
  if (!zona(s) || [r.ser, r.rain].some(a => a?.vals?.length && !fecha(a.from))) throw Error('Zona o inicio de serie inválido');
}
const hoy = dia(Date.now()), serie = s => Object.fromEntries((s?.vals || []).map((v, i) => [mas(s.from, i), v]).filter(e => ok(e[1])));
const N = {}, L = {}, zonas = REGIONS.filter(r => r.gauge || r.dmh).map(r => r.slug), ll = [...new Set(Object.values(FORMULA).flatMap(f => f.ll))];
for (const s of zonas) N[s] = { ...leer(dn, s), ...serie(st.regions[s]?.ser) };
for (const s of ll) L[s] = { ...leer(dl, s), ...serie(st.regions[s]?.rain) };
// Lluvia que se preveía k días antes: { día: [0, 1, ..., 6 días antes] }
const PR = {}; for (const s of ll) { const o = leer(dp, s); PR[s] = Array.from({ length: 7 }, (_, k) => Object.fromEntries(Object.entries(o).map(([d, q]) => [d, q[k]]))); }
function literal(x) {
  if (ok(x)) return x;
  if (typeof x !== 'string' || x.includes('\0')) throw Error('Valor SQL inválido');
  return "'" + x.replaceAll("'", "''") + "'";
}
const sql = [], put = (t, c, rows) => { for (let i = 0; i < rows.length; i += 60) sql.push(`INSERT OR IGNORE INTO ${t}(${c}) VALUES ${rows.slice(i, i + 60).map(r => `(${r.map(literal).join()})`).join()};`); };
put('nivel', 'slug,dia,v', zonas.flatMap(s => Object.entries(N[s]).filter(([d, v]) => ok(v) && d > mas(hoy, -400) && d < hoy).map(([d, v]) => [s, d, r2(v)])));
const pron = []; let sin = 0;
for (let k = 50; k >= 1; k--) {
  const d = mas(hoy, -k), R = {}, tira = (o, a, b) => Array.from({ length: b - a + 1 }, (_, i) => o[mas(d, a + i)] ?? null);
  for (const s of new Set([...zonas, ...ll])) {
    const n = N[s] || {}, v = n[d], z = R[s] = {}, dd = i => ok(v) && ok(n[mas(d, -i)]) ? r2(v - n[mas(d, -i)]) : null;
    if (ok(v)) z.lv = { v, at: d + 'T12:00:00-03:00', d24: dd(1), d48: dd(2), d72: dd(3) }; z.ser = { from: mas(d, -44), vals: tira(n, -44, 0) };
    if (L[s]) { z.rain = { from: mas(d, -45), vals: tira(L[s], -45, -1) }; z.wx = { days: Array.from({ length: 14 }, (_, i) => { const t = mas(d, i - 7); return [t, i < 7 ? L[s][t] : PR[s][i - 7][t]]; }).map(e => [e[0], e[1] ?? null]) }; }
  }
  const res = calcular(R, new Date(d + 'T18:00:00Z'));
  for (const s in res) if (res[s].tr) { pron.push([s, 'calc', d, JSON.stringify(res[s].tr), 1]); if (FORMULA[s] && !res[s].cal.up) sin++; }
}
// Lo que publicó el INA, tal como salió. Una corrida cuenta desde el día siguiente al que salió.
let api = 0, inf = 0;
function poner(s, em, pts, re) {
  if (!zona(s) || !fecha(em) || !Array.isArray(pts) || !pts.every(p => Array.isArray(p) && fecha(p[0]) && lista(p.slice(1), 3))) throw Error('Pronóstico del INA inválido');
  pts = pts.filter(p => p[0] > em);
  if (pts.length) pron.push([s, 'ina', em, JSON.stringify(pts), re]);
  return pts.length > 0;
}
for (const f of di ? readdirSync(di) : []) { const m = f.match(/^ina-(312|289)\b.*\.json$/); if (!m) continue; const j = JSON.parse(readFileSync(`${di}/${f}`, 'utf8')); for (const [s, fc] of Object.entries(parseRun(j, +m[1], new Date()))) api += poner(s, dia(Date.parse(fc.at)), fc.pts, 0); }
for (const [s, r] of Object.entries(st.regions)) if (r.fc?.kind === 'semanal' && !r.fc.src) {
  const { at, pts } = r.fc;
  const conHora = typeof at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(at) && ok(Date.parse(at));
  poner(s, conHora ? at.slice(0, 10) : at, pts, 0);
}
const leido = `${di}/leido.json`;
for (const [s, q] of Object.entries(di && existsSync(leido) ? json(leido) : {})) {
  if (!zona(s) || !objeto(q)) throw Error('Informe inválido');
  for (const [em, pts] of Object.entries(q)) inf += poner(s, em, pts, 2);
}
put('pron', 'slug,src,em,pts,re', pron);
console.log(sql.join('\n')); console.error('niveles', sql.filter(q => q.includes('INTO nivel')).length * 60, '· pronósticos', pron.length, '· del INA: por su API', api, 'y leídos de informes', inf, '· recalculados solo con el ritmo aunque hay fórmula', sin);
