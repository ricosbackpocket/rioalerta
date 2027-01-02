// El aviso sobre las alturas argentinas: sale mientras se leen con el certificado vencido o no se pueden leer. Las funciones son las de web/app.js; los datos, inventados.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { strings } from '../config/i18n.js';

const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8'), desde = ini => { const i = app.indexOf('\n' + ini); assert(i >= 0, 'No está: ' + ini); return i + 1; };
const linea = ini => app.slice(desde(ini), app.indexOf('\n', desde(ini))), bloque = ini => app.slice(desde(ini), app.indexOf('\n}\n', desde(ini)) + 2);
const AHORA = Date.parse('2027-01-02T12:00:00Z'), hace = h => new Date(AHORA - h * 36e5).toISOString();
const abrir = (L, pna, zonas = {}) => new Function('t', 'D', 'AHORA', `
  const Date = class extends globalThis.Date { static now() { return AHORA; } }, T = d => +new Date(d.length === 10 ? d + 'T12:00:00Z' : d), I = { warn: '<svg></svg>' }, C = { country: { PY: 'Paraguay', BR: 'Brasil' } };
  const PNA = 'https://pna.test/', INA = 'https://ina.test/', DMH = 'https://dmh.test/', SGBR = 'https://sgb.test/', SGCT = 'https://sg.test/', A = (u, n) => '<a href="' + u + '">' + n + '</a>', dh = s => '[' + s + ']';
  const f = (s, o) => s.replace(/\\{(\\w+)\\}/g, (_, k) => o[k] ?? ''), lv = r => ({ r: r.ref || r });
  ${linea('const directo = ')} ${linea('const OFI = ')} ${bloque('function corteBox(z, pleg = z)')} return corteBox;`)(strings(L), { regions: {}, pna }, AHORA);
const ar = { slug: 'formosa', gauge: 'x' }, py = { slug: 'pilar', dmh: '1' };

for (const L of ['es', 'en', 'pt', 'ko']) test('aviso del corte: ' + L, () => {
  const t = strings(L), r = hace(15), d = '[' + r + ']', con = (k, s) => assert(s.includes(t[k].replace('{d}', d)), k), sin = (k, s) => assert(!s.includes(t[k].split('{d}')[1] || t[k]), k);
  for (const k of ['avT', 'avV', 'avC', 'avL', 'avA', 'dirV', 'respaldo']) assert(t[k], k); assert.doesNotMatch(t.avV, /\{/);
  // Sin corte no sale nada.
  assert.equal(abrir(L)(), ''); assert.equal(abrir(L)(ar), '');
  // Lectura directa al día, con el certificado vencido: qué pasó, qué cambió y los cinco organismos.
  let a = abrir(L, { d: hace(.1), v: 1 }), s = a(); con('avT', s); con('avV', s); con('avL', s); con('avA', s); sin('avC', s); assert.equal(s.match(/<a /g).length, 5); assert(!s.includes('undefined'));
  // En el mapa, la lista y la comparación va plegado, con los mismos cinco.
  s = a(null, 1); assert.match(s, /^<details/); con('avV', s); assert.equal(s.match(/<a /g).length, 5);
  // En un puerto argentino, plegado y solo con sus fuentes. En las otras zonas, nada.
  s = a(ar); assert.match(s, /<details/); con('avV', s); assert.equal(s.match(/<a /g).length, 2); assert.match(s, /pna\.test/); assert.equal(a(py), ''); assert.match(a({ slug: 'vecina', ref: ar }), /pna\.test/);
  // Se lee con el certificado al día: no hay nada que explicar.
  assert.equal(abrir(L, { r, d: hace(.1) })(), '');
  // Tampoco abre Prefectura, o dejó de abrir hace horas: no se dice que se lee directo. Y en la zona queda a la vista.
  for (const p of [{ r, c: 1 }, { r, d: hace(1), v: 1, c: 1 }, { r, d: hace(1.5), v: 1, c: 1 }, { r, d: hace(1.98), c: 1 }, { d: hace(3), v: 1 }, { r, d: hace(3), v: 1 }, { r: hace(2.5), d: hace(3) }]) { s = abrir(L, p)(ar); assert(s.includes(t.avC.replace('{d}', '[' + (p.r === hace(2.5) ? p.r : p.d || p.r) + ']')), 'la fecha es la de la última lectura buena'); sin('avV', s); sin('avT', s); assert.doesNotMatch(s, /<details/); con('avL', s); }
});
test('la marca de cambio brusco se explica al lado de la lista, con los nombres y una sola vez', () => {
  const t = strings('es'), saltosP = new Function('t', 'f', 'h', 'lateP', linea('const esSalto = ') + '\n' + linea('const saltoDe = ') + '\n' + linea('const saltosP = ') + '\nreturn saltosP;')(t, (s, o) => s.replace('{n}', o.n), s => s, s => '[' + s + ']');
  const x = (name, mas) => ({ v: 4, r: { name }, ...mas }); assert.equal(saltosP([]), ''); assert.equal(saltosP([x('A', { d24: .2 }), x('B', {})]), '');
  assert.equal(saltosP([x('A', { d24: -5.2 }), x('A', { d24: -5.2 }), x('B', { g: 1 }), x('C', { d24: 1, r: { name: 'C', limiteSalto: .9 } }), x('D', { g: 1, v: null })]), '[A, B, C: ' + t.salto + ']');
  assert.match(saltosP('ABCDEFGH'.split('').map(n => x(n, { g: 1 }))), /^\[A, B, C, D, E, F y 2 más: /);
});
test('el aviso va debajo del encabezado aunque los datos lleguen después, y se quita solo', () => {
  const hijos = ['s-hero', 's-now', 's-news'], nodo = id => ({ get nextElementSibling() { return nodos[hijos[hijos.indexOf(id) + 1]]; }, after(e) { const i = hijos.indexOf(e.id); if (i >= 0) hijos.splice(i, 1); hijos.splice(hijos.indexOf(id) + 1, 0, e.id); }, id }), nodos = Object.fromEntries([...hijos, 's-aviso'].map(id => [id, nodo(id)]));
  let html = '<p>x</p>'; const aviso = new Function('corteBox', 'put', 'drop', '$', linea('const aviso = ') + '\nreturn aviso;')(() => html, id => { if (!hijos.includes('s-' + id)) hijos.push('s-' + id); }, id => { const i = hijos.indexOf('s-' + id); if (i >= 0) hijos.splice(i, 1); }, s => nodos[s.slice(1)]);
  aviso(); assert.deepEqual(hijos, ['s-hero', 's-aviso', 's-now', 's-news']); aviso(); assert.deepEqual(hijos, ['s-hero', 's-aviso', 's-now', 's-news']);
  html = ''; aviso(); assert.deepEqual(hijos, ['s-hero', 's-now', 's-news']);
});
