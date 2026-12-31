// Datos cargados a mano de las páginas de situación y donación: cada uno con fuente, fecha y cuatro idiomas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIT } from '../config/situacion.js';
import { X } from '../config/paginas.js';
import { SEO } from '../config/seo.js';
import { feeds } from '../src/oficial.js';
import { REGIONS } from '../config/regions.js';

const LN = ['es', 'en', 'pt', 'ko'], CC = Object.keys(SIT.slug), day = { test: s => /^20\d\d-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s };
const four = (x, where) => { if (x && typeof x === 'object' && !Array.isArray(x)) for (const l of LN) assert.ok(typeof x[l] === 'string' && x[l].trim(), `${where}: falta ${l}`); };
test('fuentes, fechas, países e idiomas', () => {
  for (const k of ['decl', 'figs', 'shelters', 'tels', 'aid']) for (const [i, x] of SIT[k].entries()) {
    const w = `${k}[${i}] ${x.cc} ${x.area || ''}`;
    assert.ok(CC.includes(x.cc), w); assert.ok(x.src?.n && /^https:\/\/\S+$/.test(x.src.u), w); assert.ok(!x.src.d || day.test(x.src.d), w);
    for (const f of ['d', 'to']) assert.ok(x[f] == null || day.test(x[f]), `${w} ${f}`);
    assert.ok(x.to == null || x.to >= x.d, `${w}: termina antes de empezar`); assert.ok(x.dur == null || (Number.isInteger(x.dur) && x.dur > 0 && x.dur <= 366), `${w} dur`);
    for (const f of ['n', 'say', 'note', 'cosas', 'area', 'name', 'by']) four(x[f], `${w} ${f}`);
    if (x.v) for (const n of Object.values(x.v)) assert.ok(Number.isSafeInteger(n) && n >= 0, w);
    if (x.tel) assert.match(x.tel, /^[+(\d][\d\s()/-]*$/, w);
  }
  for (const [i, x] of SIT.don.entries()) { assert.match(x.u, /^https:\/\/\S+$/, `don[${i}]`); assert.ok(day.test(x.d)); four(x.say, `don[${i}]`); four(x.n, `don[${i}]`); }
});
test('los países con anuncios son los que lee el recolector', () => assert.deepEqual(Object.keys(SIT.feeds).sort(), [...new Set(feeds.map(f => f[0]))].sort()));
test('donaciones: solo gobiernos, Cruz Roja y Naciones Unidas', () => {
  // Direcciones exactas, revisadas una por una: sumar una donación nueva obliga a sumarla también acá.
  const ok = ['www.ifrc.org', 'crisisrelief.un.org', 'donate.wfp.org', 'help.unicef.org', 'unicef.org.ec', 'emergencia.asuncion.gov.py', 'www.cruzroja.org.ar', 'cruzroja.org.ec', 'www.cruzrojacolombiana.org', 'cruzroja.org.uy', 'www.cruzroja.cl'];
  for (const x of SIT.don) assert.ok(ok.includes(new URL(x.u).hostname), x.u);
});
test('textos de las páginas nuevas en cuatro idiomas', () => {
  for (const [k, v] of Object.entries(X)) assert.ok(Array.isArray(v) && v.length === 4 && v.every(s => typeof s === 'string' && s.trim()), k);
  // Títulos y descripciones para buscadores: cuatro idiomas y solo las palabras que build.mjs sabe completar.
  const seo = [...Object.entries(SEO.T), ...Object.entries(SEO.D), ...Object.entries(SEO.P).flatMap(([k, l]) => l.map(v => [k, v]))];
  assert.deepEqual(Object.keys(SEO.T), Object.keys(SEO.D));
  for (const [k, v] of seo) { assert.ok(v.length === 4 && v.every(s => s.trim()), k); for (const s of v) { assert.ok(!/\{(?![nrpf]\})/.test(s), s); assert.deepEqual([...new Set(s.match(/\{\w\}/g))].sort(), [...new Set(v[0].match(/\{\w\}/g))].sort(), s); } }
});
test('respaldo del INA: una zona por estación y solo zonas que existen', () => {
  const l = JSON.parse(readFileSync(new URL('../config/estaciones.json', import.meta.url))).l, z = l.map(x => x[8]?.z).filter(Boolean), slugs = new Set(REGIONS.map(r => r.slug));
  assert.equal(new Set(l.map(x => x[0])).size, l.length); assert.ok(z.every(s => slugs.has(s)));
  const ina = l.filter(x => x[0].startsWith('ina:') && x[8]?.z).map(x => x[8].z); assert.equal(new Set(ina).size, ina.length);
});
