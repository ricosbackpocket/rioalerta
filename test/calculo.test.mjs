import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FORMULA, LIMITES } from '../config/formula.js';
import { REGIONS } from '../config/regions.js';
import { calcular, peso } from '../src/calculo.js';

const { regions, at } = JSON.parse(readFileSync(new URL('./datos-calculo.json', import.meta.url))); // estado real del 29 de diciembre de 2026; los siete puertos agregados el 30, con las series del INA y la lluvia de Open-Meteo
const now = new Date(at);
const diaAR = at => new Date(Date.parse(at) - 3 * 36e5).toISOString().slice(0, 10);
const sinDatos = { tr: null, cal: null };

function revisar({ tr, cal }, lv, slug) {
  assert.ok(tr?.length && cal, slug);
  assert.equal(cal.v, lv.v, slug);
  assert.equal(cal.d, diaAR(lv.at), slug);
  assert.equal(cal.c.length, tr.length, slug);
  for (const [i, [d, v, min, max]] of tr.entries()) {
    const h = i + 1, caso = slug + ' +' + h;
    assert.equal(d, new Date(Date.parse(cal.d) + h * 864e5).toISOString().slice(0, 10), caso);
    assert.ok([min, v, max].every(Number.isFinite) && min <= v && v <= max, caso);
    const [dias, ...partes] = cal.c[i];
    assert.equal(dias, h, caso);
    assert.ok(partes.every(Number.isInteger), caso);
    const suma = partes.reduce((a, b) => a + b, 0), cambio = Math.round(100 * (v - lv.v));
    assert.equal(suma, cambio, `${caso}: ${suma} cm vs ${cambio} cm`);
  }
}

test('hoy: intervalos, fechas y aportes de todos los medidores, sin modificar la entrada', () => {
  const copia = structuredClone(regions), out = calcular(copia, now);
  assert.deepEqual(copia, regions);
  const slugs = REGIONS.filter(r => r.gauge || r.slug === 'asuncion').map(r => r.slug); // de Paraguay, solo Asunción tiene fórmula
  assert.deepEqual(Object.keys(out).sort(), slugs.sort());
  for (const s of slugs) {
    // En esta captura Las Palmas tiene lectura pero no serie para estimar el error.
    // En Zárate y Tigre mandan la marea y el viento: hay datos, pero no se estima.
    if (s === 'las-palmas' || s === 'zarate' || s === 'tigre') { assert.deepEqual(out[s], sinDatos); continue; }
    revisar(out[s], regions[s].lv, s);
    assert.equal(out[s].tr.length, FORMULA[s]?.c.length ?? 3, s);
    assert.ok(out[s].cal.c.every(row => row.length === (FORMULA[s] ? 5 : 2)), s);
  }
});

test('sin zona, lectura o historia suficiente no inventa una estimación', () => {
  const { lv, ser } = regions.formosa;
  for (const formosa of [undefined, null, { lv: null, ser }, { lv: { ...lv, v: null }, ser },
    { lv, ser: null }, { lv, ser: { ...ser, vals: Array(45).fill(null) } }]) {
    assert.deepEqual(calcular(formosa === undefined ? {} : { formosa }, now).formosa, sinDatos);
  }
  assert.deepEqual(calcular(regions, new Date('2027-04-01')).formosa, sinDatos);
});

test('con huecos usa el nivel de hace tres días si falta d72', () => {
  const formosa = structuredClone(regions.formosa);
  formosa.lv.d72 = null;
  formosa.ser.vals[5] = null;
  delete formosa.ser.vals[15];
  const out = calcular({ formosa }, now).formosa;
  revisar(out, formosa.lv, 'formosa');
  const i = (Date.parse(out.cal.d) - Date.parse(formosa.ser.from)) / 864e5 - 3;
  // De la media de aquel día (mediodía) a la lectura de las 15 h pasaron 3 días y 3 horas.
  formosa.lv.d72 = (formosa.lv.v - formosa.ser.vals[i]) * 3 / 3.125;
  assert.deepEqual(calcular({ formosa }, now).formosa, out);
  formosa.lv.d72 = formosa.ser.vals[i] = null;
  assert.deepEqual(calcular({ formosa }, now).formosa, sinDatos);
});

test('cada puerto conserva su día y una lectura vieja río arriba deja solo el ritmo', () => {
  const r = structuredClone(regions);
  r.clorinda.lv.at = '2026-12-28T12:00:00-03:00';
  const out = calcular(r, now);
  assert.equal(out.clorinda.cal.d, '2026-12-28');
  assert.equal(out.formosa.cal.d, '2026-12-29');
  assert.ok(out.formosa.cal.up.some(([s]) => s === 'clorinda'));
  r.clorinda.lv.at = '2026-12-20T12:00:00-03:00';
  const solo = calcular({ formosa: r.formosa }, now).formosa;
  assert.deepEqual(calcular(r, now).formosa, solo);
  delete r.clorinda;
  assert.deepEqual(calcular(r, now).formosa, solo);
});

test('si falta lluvia, caída o prevista, usa solo el ritmo', () => {
  const formosa = structuredClone(regions.formosa);
  const solo = calcular({ formosa }, now).formosa;
  assert.equal(solo.tr.length, 3);
  assert.ok(solo.cal.c.every(row => row.length === 2));
  assert.deepEqual(calcular({ ...regions, formosa: { ...formosa, rain: null, wx: null } }, now).formosa, solo);
  const days = formosa.wx.days.filter(([d]) => d > solo.cal.d);
  days[2][1] = null;
  assert.deepEqual(calcular({ ...regions, formosa }, now).formosa, solo);
  days[0][1] = null;
  assert.deepEqual(calcular({ ...regions, formosa }, now).formosa, solo);
});

test('si la fórmula empeora, el peso y el pronóstico vuelven al ritmo', () => {
  const errores = Array(40).fill(.02);
  assert.ok(peso(Array(40).fill(1), errores, .001, .001) < .001);
  const r = structuredClone(regions);
  const normal = calcular(r, now).formosa, solo = calcular({ formosa: r.formosa }, now).formosa;
  // Solo se altera la historia río arriba. La lectura actual y el ritmo local son los mismos.
  r.asuncion.ser.vals = r.asuncion.ser.vals.map((_, i) => i % 2 ? 10 : 1);
  const peor = calcular(r, now).formosa;
  assert.equal(peor.tr.length, normal.tr.length);
  for (const [i, [, v]] of solo.tr.entries()) {
    assert.notEqual(normal.tr[i][1], v);
    assert.equal(peor.tr[i][1], v);
    assert.deepEqual(peor.cal.c[i], [...solo.cal.c[i], 0, 0, 0]);
  }
});

test('el día argentino cambia a las 03 UTC aunque la medición venga en UTC', () => {
  const formosa = structuredClone(regions.formosa);
  const fechas = ['2026-12-29T23:59:59Z', '2026-12-30T00:15:00Z', '2026-12-30T02:59:59Z', '2026-12-30T03:00:00Z'];
  const dias = fechas.map(at => {
    formosa.lv.at = at;
    return calcular({ formosa }, new Date('2026-12-30T04:00Z')).formosa.cal.d;
  });
  assert.deepEqual(dias, ['2026-12-29', '2026-12-29', '2026-12-29', '2026-12-30']);
});

test('una medición sin fecha no interrumpe las demás zonas', () => {
  const r = structuredClone(regions);
  r.formosa.lv.at = null;
  const out = calcular(r, now);
  assert.deepEqual(out.formosa, sinDatos);
  assert.ok(out.clorinda.tr.length);
});

for (const hueco of ['fila nula', 'fecha omitida']) {
  test('lluvia de mañana ausente: ' + hueco, () => {
    const formosa = structuredClone(regions.formosa), days = formosa.wx.days;
    const i = days.findIndex(([d]) => d > diaAR(formosa.lv.at));
    if (hueco === 'fila nula') days[i] = null;
    else days.splice(i, 1);
    const out = calcular({ ...regions, formosa }, now).formosa;
    assert.deepEqual(out.tr, calcular({ formosa }, now).formosa.tr);
  });
}

test('una lectura vieja, futura o imposible no da una estimación', () => {
  const formosa = structuredClone(regions.formosa), con = lv => calcular({ ...regions, formosa: { ...formosa, lv: { ...formosa.lv, ...lv } } }, now).formosa;
  assert.ok(con({}).tr.length);
  for (const lv of [{ at: '2026-12-27T09:00:00-03:00' }, { at: '2026-12-31T12:00:00-03:00' }, { at: '2026-12-30T02:00:00-03:00' }, { v: -5 }, { v: 40 }, { d72: -30 }]) assert.deepEqual(con(lv), sinDatos, JSON.stringify(lv));
});

test('fuera de lo visto desde 2005 el margen es más ancho y se avisa', () => {
  const r = structuredClone(regions), ancho = q => q.tr.map(([, , lo, hi]) => hi - lo), [, max] = LIMITES.posadas;
  const normal = calcular(r, now).posadas; assert.equal(normal.cal.raro, undefined);
  r.posadas.lv.v = max + 1; const raro = calcular(r, now).posadas;
  assert.equal(raro.cal.raro, 1); ancho(raro).forEach((a, i) => assert.ok(a > ancho(normal)[i]));
});

test('un nivel más bajo que todo lo medido también agranda el margen', () => {
  const r = structuredClone(regions), [min] = LIMITES.posadas, d = r.posadas.lv.v - min + .2;
  r.posadas.lv.v -= d; r.posadas.ser.vals = r.posadas.ser.vals.map(v => v == null ? v : v - d);
  assert.equal(calcular(r, now).posadas.cal.raro, 1);
});

test('el error de la lluvia prevista (r) le saca peso a la fórmula, y cada plazo dice su lluvia', () => {
  const antes = calcular(regions, now).formosa, { r } = FORMULA.formosa, solo = calcular({ formosa: regions.formosa }, now).formosa.tr[2][1];
  assert.equal(antes.cal.mm[1].length, antes.tr.length); assert.ok(antes.cal.mm[1].every((x, i, a) => !i || x >= a[i - 1]));
  FORMULA.formosa.r = Array(7).fill(1000);
  try { assert.equal(calcular(regions, now).formosa.tr[2][1], solo); } finally { FORMULA.formosa.r = r; }
  assert.notEqual(antes.tr[2][1], solo);
});

test('el margen no se achica con los días', () => {
  for (const [s, q] of Object.entries(calcular(regions, now))) (q.tr || []).forEach(([, , lo, hi], i, a) => i && assert.ok(hi - lo >= a[i - 1][3] - a[i - 1][2] - .011, s));
});

test('el repaso no usa días que todavía no terminaron', () => {
  const r = structuredClone(regions), antes = calcular(r, now).goya, { d } = antes.cal, k = (Date.parse(d) - Date.parse(r.goya.ser.from)) / 864e5;
  r.goya.ser.vals[k] = 1; r.goya.ser.vals[k + 1] = 30;
  assert.deepEqual(calcular(r, now).goya, antes);
});
