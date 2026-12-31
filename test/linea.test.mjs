// Línea de tiempo del mapa: horas, imágenes y alturas.
import assert from 'node:assert/strict';
import '../web/linea.js';
const { alturas, futuras, alturaEn, linea, paso, vecina, pasoDe, fechaDe, horaDe, H } = globalThis.LINEA, T = s => Date.parse(s + '-03:00'), ahora = T('2026-12-30T14:25:00');
assert.equal(fechaDe(T('2026-12-30T00:00:00')), '2026-12-30'); assert.equal(horaDe(T('2026-12-24T06:20:00')), '06:20');

// Alturas: mediciones con hora, promedios del día al mediodía, sin repetir lo que ya está medido cerca.
const lv = { v: 10.57, at: '2026-12-30T00:00:00-03:00', prev: { v: 10.55, at: '2026-12-29T21:00:00-03:00' }, d24: .14, d48: .28, d72: .42 };
const l = alturas({ lv, ser: { from: '2026-12-23', vals: [9.54, 9.76, null, 9.94, 10.11, 10.28, 10.4] }, desde: '2026-12-22', obs: [9.3, 1, 2] }, ahora);
assert.deepEqual(l.map(x => [fechaDe(x.t) + ' ' + horaDe(x.t), x.v, x.k]), [['2026-12-22 12:00', 9.3, 'dia'], ['2026-12-23 12:00', 9.54, 'dia'], ['2026-12-24 12:00', 9.76, 'dia'], ['2026-12-26 12:00', 9.94, 'dia'],
  ['2026-12-27 00:00', 10.15, 'med'], ['2026-12-28 00:00', 10.29, 'med'], ['2026-12-29 00:00', 10.43, 'med'], ['2026-12-29 21:00', 10.55, 'med'], ['2026-12-30 00:00', 10.57, 'med']]);
assert.deepEqual(alturas({ lv: { v: 9.29, at: '2026-12-29T12:00:00-03:00', day: 1, d24: .06 }, ser: { from: '2026-12-28', vals: [9.23, 9.29] } }, ahora).map(x => x.k), ['dia', 'dia']);
assert.deepEqual(alturas({ lv: { v: 'x', at: 'mal' }, ser: { from: 'mal', vals: [1] }, lec: [['mal', 3], null, ['2027-01-05T00:00:00-03:00', 3]] }, ahora), []); assert.deepEqual(alturas(undefined, ahora), []);
assert.equal(alturas({ lv, lec: [['2026-12-29T00:00:00-03:00', 10.44]] }, ahora).find(x => x.t === T('2026-12-29T00:00:00')).v, 10.44); // la guardada vale más que la resta

const fut = futuras([['2026-12-30', 9, 9, 9], ['2026-12-31', 10.77, 10.63, 10.91], ['2027-01-01', 10.88, 10.65, 11.11], ['mal', 1, 1, 1], ['2027-01-02', 5, 6, 7], null], ahora);
assert.equal(fut.length, 2);
const en = s => alturaEn(l, fut, T(s), ahora);
assert.deepEqual(en('2026-12-28T00:20:00'), { v: 10.29, k: 'med', t: T('2026-12-28T00:00:00') });
assert.deepEqual([en('2026-12-28T12:00:00').v, en('2026-12-28T12:00:00').k], [10.36, 'entre']);
assert.deepEqual([en('2026-12-30T14:00:00').v, en('2026-12-30T14:00:00').k], [10.57, 'ult']);
assert.deepEqual([en('2026-12-31T12:00:00').a, en('2026-12-31T12:00:00').v, en('2026-12-31T12:00:00').k], [10.63, 10.77, 'fut']);
const x = en('2026-12-31T00:00:00'); assert(x.k === 'fut' && x.v > 10.57 && x.v < 10.77 && x.a <= x.v && x.v <= x.b);
assert.equal(en('2027-01-01T13:00:00'), null); assert.equal(en('2026-12-20T00:00:00'), null);
assert.equal(alturaEn([{ t: T('2026-12-20T00:00:00'), v: 5, k: 'med' }, { t: T('2026-12-29T00:00:00'), v: 6, k: 'med' }], [], T('2026-12-24T00:00:00'), ahora), null); // hueco largo: no se inventa
assert.equal(alturaEn([{ t: T('2026-12-20T00:00:00'), v: 5, k: 'med' }], fut, T('2026-12-31T00:00:00'), ahora), null);

// Lo que falta no se completa: días sin pronóstico, y un valor diario junto a un hueco largo.
const salta = futuras([['2026-12-31', 10.7, 10.6, 10.8], ['2027-01-04', 11, 10.9, 11.3]], ahora);
assert.equal(alturaEn(l, salta, T('2027-01-02T00:00:00'), ahora), null); assert.equal(alturaEn(l, salta, T('2026-12-31T12:00:00'), ahora).v, 10.7); assert.equal(alturaEn(l, salta, T('2027-01-04T12:00:00'), ahora).v, 11);
assert.equal(alturaEn(l, futuras([['2027-01-03', 11, 10.9, 11.1]], ahora), T('2027-01-01T00:00:00'), ahora), null);
const sueltos = [{ t: T('2026-12-20T12:00:00'), v: 5, k: 'dia' }, { t: T('2026-12-25T12:00:00'), v: 6, k: 'dia' }];
assert.deepEqual(['2026-12-20T12:00:00', '2026-12-20T18:00:00', '2026-12-21T03:00:00', '2026-12-25T01:00:00'].map(s => alturaEn(sueltos, [], T(s), ahora)?.k), ['dia', 'dia', undefined, 'dia']);
// Una medición vale desde su hora, nunca antes; un valor diario en el medio no la tapa.
const mixta = [{ t: T('2026-12-26T09:45:00'), v: 5, k: 'med' }, { t: T('2026-12-26T09:50:00'), v: 5.2, k: 'dia' }, { t: T('2026-12-26T10:30:00'), v: 5.4, k: 'med' }];
assert.deepEqual([alturaEn(mixta, [], T('2026-12-26T10:00:00'), ahora).v, alturaEn(mixta, [], T('2026-12-26T11:00:00'), ahora).v], [5, 5.4]);

// Barra
const tomas = [T('2026-12-24T06:20:00'), T('2026-12-07T06:12:00'), T('2026-12-24T06:20:00'), T('2026-12-31T06:20:00')], L = linea({ ahora, tomas, fut });
assert.equal(L.ini, T('2026-12-07T06:00:00')); assert.deepEqual(L.marcas.map(m => m.i), [0, 17 * 24]); assert.equal(L.max, 25 * 24 + 6); assert.equal(L.ini + L.max * H, T('2027-01-01T12:00:00'));
assert.deepEqual([L.dias[0], L.dias.at(-1), L.dias.length], [{ i: 18, d: '2026-12-08' }, { i: 18 + 24 * 24, d: '2027-01-01' }, 25]);
assert.deepEqual(paso(L, 17 * 24), { i: 408, t: T('2026-12-24T06:20:00'), toma: L.marcas[1], justo: true, ahora: false, fut: false });
assert(!paso(L, 409).justo && paso(L, 409).toma === L.marcas[1]); assert.equal(paso(L, L.hoy).t, ahora); assert(paso(L, L.hoy).ahora && paso(L, L.hoy + 1).fut); assert.equal(paso(L, 1e9).i, L.max); assert.equal(paso(L, -5).i, 0); assert.equal(paso(L, NaN).i, 0);
assert.equal(vecina(L, 408, -1).i, 0); assert.equal(vecina(L, 0, 1).i, 408); assert.equal(vecina(L, 408, 1), null);
assert.equal(pasoDe(L, '2026-12-24'), 408); assert.equal(pasoDe(L, '2026-12-25'), 408 + 30); assert.equal(pasoDe(L, '2026-12-25T09'), 408 + 27); for (const s of ['2026-11-01', '2027-02-01', 'x', null, '2026-12-25T99', '2026-12-25T14:99', '2026-12-32', '2026-02-30']) assert.equal(pasoDe(L, s), null, s);
const S = linea({ ahora, tomas: [] }); assert.equal(S.max, S.hoy); assert.equal(S.hoy, 168); assert.equal(paso(S, 3).toma, null);

// Una imagen en la misma hora que ahora: se distingue la toma del momento actual.
const M2 = linea({ ahora: T('2026-12-30T10:50:00'), tomas: [T('2026-12-29T06:00:00'), T('2026-12-30T10:05:00')] });
assert.deepEqual([paso(M2, M2.hoy).t, paso(M2, M2.hoy).justo, paso(M2, M2.hoy).ahora], [T('2026-12-30T10:05:00'), true, false]);
assert.deepEqual([paso(M2, M2.hoy, true).t, paso(M2, M2.hoy, true).justo, paso(M2, M2.hoy, true).ahora, paso(M2, M2.hoy, true).toma], [T('2026-12-30T10:50:00'), false, true, M2.marcas[1]]);
assert(paso(M2, 0, true).justo); assert.equal(vecina(M2, M2.hoy, -1), M2.marcas[0]); assert.equal(vecina(M2, M2.hoy, -1, true), M2.marcas[1]);
const dos = [{ t: T('2026-12-30T10:00:00'), v: 5, k: 'med' }, { t: T('2026-12-30T10:45:00'), v: 6, k: 'med' }]; assert.equal(alturaEn(dos, [], paso(M2, M2.hoy).t, M2.ahora).v, 5); assert.equal(alturaEn(dos, [], paso(M2, M2.hoy, true).t, M2.ahora).v, 6);
// La medición diaria de hoy vale desde que se publica; el promedio de hoy, no.
const nueve = T('2026-12-30T09:00:00'), dmh = alturas({ lv: { v: 7, at: '2026-12-30T12:00:00-03:00', day: 1 }, ser: { from: '2026-12-29', vals: [5, 6.5] } }, nueve);
assert.deepEqual(dmh, [{ t: T('2026-12-29T12:00:00'), v: 5, k: 'dia' }, { t: T('2026-12-30T12:00:00'), v: 7, k: 'dia' }]); assert.deepEqual(alturaEn(dmh, [], nueve, nueve), { v: 7, k: 'dia', t: T('2026-12-30T12:00:00') });
// La altura de una hora pasada no cambia porque avance el reloj.
for (const h of ['09', '10', '11']) { const y = T(`2026-12-30T${h}:00:00`), z = alturaEn(alturas({ lv: { v: 7, at: '2026-12-30T12:00:00-03:00', day: 1 }, ser: { from: '2026-12-29', vals: [5] } }, y), [], T('2026-12-30T06:00:00'), y); assert.deepEqual([z.v, z.k], [6.5, 'entre']); }
assert.equal(alturaEn(dmh, futuras([['2026-12-31', 9, 8, 10]], nueve), T('2026-12-30T10:00:00'), nueve).k, 'fut');
assert.deepEqual(alturas({ lv: { v: 7, at: 'mal', day: 1 } }, nueve), []); assert.deepEqual(alturas({ lv: { v: 7, at: '2026-12-31', day: 1 } }, nueve), []);
// El pronóstico de hoy vale hasta el mediodía. Desde la última medición solo se une con un pronóstico de hoy o de mañana, y si es reciente.
const diez = T('2026-12-30T10:50:00'), seis = [{ t: T('2026-12-30T10:00:00'), v: 6, k: 'med' }], hoyFut = futuras([['2026-12-30', 7, 6.8, 7.2], ['2026-12-31', 6, 5.8, 6.2]], diez);
assert.equal(alturaEn(seis, hoyFut, T('2026-12-30T12:00:00'), diez).v, 7);
const lejos = futuras([['2027-01-01', 8, 7, 9]], diez); assert.equal(alturaEn(seis, lejos, T('2026-12-31T12:00:00'), diez), null); assert.equal(alturaEn(seis, lejos, T('2027-01-01T12:00:00'), diez).v, 8);
const vieja = [{ t: T('2026-12-29T04:00:00'), v: 6, k: 'med' }], tarde = T('2026-12-30T18:00:00'), manana = futuras([['2026-12-31', 8, 7.5, 8.5]], tarde);
assert.equal(alturaEn(vieja, manana, T('2026-12-30T19:00:00'), tarde), null); assert.equal(alturaEn(vieja, manana, T('2026-12-31T12:00:00'), tarde).v, 8);
console.log('línea de tiempo del mapa: bien');
