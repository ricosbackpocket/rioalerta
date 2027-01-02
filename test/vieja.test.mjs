// Una medición vencida conserva su etiqueta de nivel, pero lleva «Medición vieja» y la portada dice que quedó fuera de la cuenta.
// Así, contar las etiquetas sin esa marca da lo mismo que el número de la portada y el del filtro. Las funciones son las de web/app.js.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strings } from '../config/i18n.js';

const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const desde = ini => { const i = app.indexOf('\n' + ini); assert(i >= 0, 'No está: ' + ini); return i + 1; };
const linea = ini => app.slice(desde(ini), app.indexOf('\n', desde(ini)));
const bloque = ini => app.slice(desde(ini), app.indexOf('\n}\n', desde(ini)) + 2);
const AHORA = Date.parse('2027-01-01T18:00:00Z'), hace = h => new Date(AHORA - h * 36e5).toISOString();
const z = (slug, v, h, mas = {}, r = {}) => ({ slug, name: slug, prov: 'Chaco', cc: 'AR', hasLevel: true, lv: v == null ? null : { v, at: hace(h), a: 6, e: 7, ...mas }, ...r });
const sinUmbral = { a: null, e: null }, ina = { src: 'ina', day: true };
const todas = [
  z('nueva', 8, 1), z('de-ayer', 8, 15), z('justo', 8, 36), z('tranquila', 5, 2),
  z('vencida-baja', 5, 40), z('vencida', 9, 36.01), z('otra-vencida', 9.5, 100), z('perdida', 9, 130), z('sin-dato', null),
  z('ina-vigente', 8, 60, ina), z('ina-justo', 8, 72, ina), z('ina-vencida', 7.5, 72.1, ina),
  z('brasil', 8, 1, { src: 'sgb', a: null }), z('brasil-vencida', 8, 40, { src: 'sgb', a: null }), z('uruguay', 8, 1, { src: 'sg', a: null }),
  z('diaria', 8, 60, { day: true, src: 'dmh', ...sinUmbral }), z('diaria-vieja', 8, 80, { day: true, src: 'dmh', ...sinUmbral }),
  z('prensa', null, 0, {}, { manual: { v: 8, at: hace(90), delta: 2, src: { n: 'diario' } } }), z('referencia', null, 0, {}, { ref: 'vencida' }),
];
const caja = `
  const Date = class extends globalThis.Date { static now() { return AHORA; } };
  const T = s => +new Date(s), DAY = 864e5, C = { regions, name: 'sitio' }, D = { checked: { levels: hace(0) } }, bySlug = Object.fromEntries(regions.map(r => [r.slug, r])), I = { warn: '', down: '', dash: '', share: '' }, FIND = '';
  const own2 = s => bySlug[s]?.lv, f = (s, o) => s.replace(/\\{(\\w+)\\}/g, (_, k) => o[k] ?? ''), h = s => String(s), n = (v, k = 2) => v.toFixed(k), M = v => n(v) + ' m', cm = v => v + ' cm';
  const url = s => '/' + s, d24 = () => '', at = x => x.at, dh = s => s, day = s => s, srcTx = () => 'fuente', wxOf = () => 0, risksOf = () => [], riskPill = () => '', dk = k => new Date(k - 108e5).toISOString().slice(0, 10);
  const fixed = () => null, late = () => '', lateP = s => '<p class="late">' + s + '</p>', PRE = () => '', INA = '', A = () => '', tzl = () => '', locm = '', alOf = () => [], rk = () => () => false, fcBad = () => false, issued = () => '', dmhHtml = () => '', repHtml = () => '';
  ${linea('const old = ')}
  ${linea('const esSalto = ')}
  ${linea('const saltoDe = ')}
  ${linea('const saltosP = ')}
  ${bloque('function lv(r)')}
  ${linea('const cur = ')}
  ${linea('const fuera = ')}
  ${linea('const state = ')}
  ${linea('const flo = ')}
  ${linea('const pill = ')}
  ${bloque('function aged(x)')}
  ${linea('const isOld = ')}
  ${linea('const agedB = ')}
  ${bloque('function row(r, extra)')}
  ${bloque('function homeHero()')}
  const stOf = ${app.match(/, stOf = (r => \{.*?\}), rk = /)[1]};
  ${linea('const FLT = ')}
  ${linea('const vig = ')}
  ${linea('const inaPk = ')}
  ${linea('const pasado = ')}
  ${bloque('function fcHtml(m0, brief)')}
  return { filas: Object.fromEntries(regions.map(r => [r.slug, row(r)])), portada: homeHero(), filtro: k => regions.filter(FLT[k][1]).map(r => r.slug), fcHtml };`;
const correr = (regions, t) => new Function('regions', 't', 'AHORA', 'hace', caja)(regions, t, AHORA, hace);

for (const [i, L] of ['es', 'en', 'pt', 'ko'].entries()) {
  const t = strings(L), { filas, portada, filtro, fcHtml } = correr(todas, t), marca = `<span class="aged">${t.oldOut}</span>`;
  assert.equal(t.oldOut, ['Medición vieja', 'Old reading', 'Medição antiga', '오래된 측정값'][i]);
  // 36 horas; tres días para las que se miden una vez por día.
  assert.deepEqual(Object.keys(filas).filter(k => filas[k].includes(marca)), ['vencida-baja', 'vencida', 'otra-vencida', 'ina-vencida', 'brasil-vencida', 'diaria-vieja'], L);
  // La etiqueta de nivel sigue: una medición vieja por encima del nivel de evacuación no puede parecer tranquila.
  assert(filas.vencida.includes('pill pE') && filas.vencida.includes(t.stE), L);
  assert.equal(filas.vencida.split('class="aged"').length, 2, L + ': una sola marca por tarjeta');
  assert(filas['de-ayer'].includes('class="aged"') && !filas['de-ayer'].includes(t.oldOut), L);
  // Etiquetas rojas sin la marca = filtros = cuenta de la portada.
  const rojas = Object.keys(filas).filter(k => filas[k].includes('pill pE') && !filas[k].includes(marca)), ev = ['nueva', 'de-ayer', 'justo', 'ina-vigente', 'ina-justo'];
  assert.deepEqual(filtro('E'), ev, L); assert.deepEqual(filtro('F'), ['brasil', 'uruguay'], L); assert.deepEqual(rojas.sort(), [...ev, 'brasil', 'uruguay'].sort(), L);
  assert(portada.includes(`<b>${t.homeN.replace('{n}', 5).replace('{t}', 6)}</b>`), L + ': cuenta de la portada');
  // Quiénes quedaron fuera: primero las que están en evacuación.
  assert.equal(t.outN.split('{n}').length, 2, L);
  const aviso = l => `<p class="when">${t.outN.replace('{n}', l)}</p>`;
  assert(portada.includes(aviso('otra-vencida, vencida, ina-vencida, vencida-baja')), L + ': quiénes quedaron fuera');
  const muchas = Array.from({ length: 8 }, (_, k) => z('p' + k, k === 7 ? 9 : 5 + k / 10, 50));
  assert(correr([todas[0], ...muchas], t).portada.includes(aviso('p7, p6, p5, p4, p3, p2 ' + t.andMore.replace('{n}', 2))), L + ': de muchas, primero la que está en evacuación');
  // Sin ninguna vigente no hay cuenta, pero se dice por qué. Sin vencidas, nada que avisar.
  const sola = correr([todas[5]], t).portada; assert(!sola.includes('class="risk') && sola.includes(aviso('vencida')), L);
  assert(!correr(todas.slice(0, 4), t).portada.includes(t.outN.split('{n}')[0].trim()), L);

  // Un puerto con un cambio brusco entra en la cuenta con lo que se publicó, pero la portada lo nombra.
  const saltos = correr([...todas.slice(0, 4), z('brusco', 3, 1, { d24: null, g: 1 }), z('brusca', 3, 1, { d24: -5 })], t).portada;
  assert(saltos.includes(`<p class="late">brusco, brusca: ${t.salto}</p>`), L); assert(!portada.includes(t.salto), L);

  // «El río ya pasó ese margen»: medición vigente, posterior al pronóstico y en subida.
  const fc = { at: hace(10), kind: 'diario' }, m = lv => ({ r: {}, q: 'x', fc: [{ k: '2027-01-05', v: 7, lo: 6.8, hi: 7.4 }], d: { fc, lv: { v: 8, at: hace(1), d24: .1, ...lv } } }), dice = lv => fcHtml(m(lv)).includes(t.inaOver);
  const atrasado = m({ at: hace(40) }); atrasado.d.fc = { ...fc, at: hace(50) }; assert(!fcHtml(atrasado).includes(t.inaOver), L + ': posterior al pronóstico, pero vencida');
  assert.deepEqual([{}, { v: 7.4 }, { d24: -.1 }, { d24: 0 }, { d24: undefined }, { at: hace(10) }, { at: hace(12) }, { at: hace(40) }].map(dice), [true, false, false, false, false, false, false, false], L);
  // El semanal trae solo la fecha: una medición del mismo día puede ser anterior.
  const semanal = at => { const q = m({ at }); q.d.fc = { kind: 'semanal', at: '2026-12-31T03:00:00Z' }; return fcHtml(q).includes(t.inaOver); };
  assert.deepEqual(['2026-12-31T18:00:00-03:00', '2027-01-01T09:00:00-03:00'].map(semanal), [false, true], L);
  // «Seguirá subiendo» necesita una medición vigente.
  const sube = (at, d24 = .1) => fcHtml({ r: {}, q: 'x', fc: [{ k: '2027-01-02', v: 8.1, lo: 8, hi: 8.3 }, { k: '2027-01-03', v: 8.2, lo: 8, hi: 8.4 }], d: { fc: { at: hace(3), kind: 'diario' }, lv: { v: 8, at, d24 } } }), ini = t.inaUp.split('{')[0];
  assert(sube(hace(1)).includes(ini) && !sube(hace(40)).includes(ini) && !sube(hace(1), -.1).includes(ini), L);
}
console.log('Mediciones viejas: etiqueta, filtros, cuenta, aviso y pronóstico correctos en 4 idiomas.');
