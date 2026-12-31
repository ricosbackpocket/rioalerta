import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REGIONS } from '../config/regions.js';
import { due, emptyState, run } from '../src/collect.js';
import { CON_INA, parseRun } from '../src/ina.js';
import { calcular } from '../src/calculo.js';

const fixture = id => JSON.parse(readFileSync(new URL('../.data/ina-' + id + '.json', import.meta.url)));
const daily = fixture(312), weekly = fixture(289), now = new Date('2026-12-30T01:52Z');
const io = (fn, date = now) => ({ now: () => date, fetch: async url => {
  const data = fn(url);
  return { ok: data != null, status: 503, json: () => data, text: () => data };
} });
const data = url => url.includes('/312/') ? daily : weekly;
const st = emptyState(), calls = [];
st.partial = 'anterior';
await run('ina', io(u => { calls.push(u); return data(u); }), st);
assert.deepEqual(calls.sort(), [289, 312].map(id => `https://alerta.ina.gob.ar/a5/sim/calibrados/${id}/corridas/last?format=json&var_id=2&includeProno=true`));
assert.deepEqual(st.errors, {});
const slugs = ['clorinda', 'formosa', 'corrientes', 'resistencia', 'goya', 'reconquista', 'la-paz', 'parana', 'santa-fe', 'rosario'];
assert.equal(Object.keys(st.regions).length, 10);
assert.deepEqual(Object.keys(CON_INA).sort(), [...slugs].sort()); assert.deepEqual([CON_INA.formosa, CON_INA.clorinda, CON_INA.corrientes, CON_INA.rosario], [1, 1, 2, 2]);
for (const s of slugs) {
  const fc = st.regions[s].fc, d = ['formosa', 'clorinda'].includes(s);
  assert.equal(fc.at, (d ? daily : weekly).forecast_date);
  assert.equal(fc.src, 'ina'); assert.equal(fc.kind, d ? 'diario' : 'semanal');
  assert.equal(fc.pts.length, d ? 8 : 2);
  // El día en que sale trae el nivel de partida: no cuenta como pronóstico.
  assert.equal(fc.pts[0][0], d ? '2026-12-30' : '2027-01-05');
}
assert.deepEqual(st.regions.formosa.fc.pts[0], ['2026-12-30', 10.6732, 10.2564, 11.0769]);
assert.deepEqual(st.regions.corrientes.fc.pts[0], ['2027-01-05', 8.22, 7.85, 8.65]);
for (const j of [daily, weekly]) {
  const rev = structuredClone(j);
  for (const s of rev.series.reverse()) s.pronosticos.reverse();
  assert.deepEqual(parseRun(rev, j.cal_id, now), parseRun(j, j.cal_id, now));
}
for (const forecast_date of [null, 0, 'ayer', '2026-02-30T03:00Z', '2026-12-28T24:00Z', '2026-12-31T01:52:01Z'])
  assert.throws(() => parseRun({ ...daily, forecast_date }, 312, now));
const rows = daily.series[0].pronosticos.slice(0, 5).map(p => ({ ...p, timestart: '2026-12-31T02:59:00Z' }));
const parse = points => parseRun({ ...daily, series: [{ series_id: 1525, pronosticos: points }] }, 312, now);
assert.deepEqual(parse(rows.concat(rows)).clorinda.pts, [['2026-12-30', 9.76327, 9.35929, 10.1536]]);
assert.throws(() => parse(rows.map(p => ({ ...p, timestart: '2026-12-30T02:59:00Z' }))));
for (const [i, change] of [[0, { valor: 10 }], [3, { valor: 9 }], [2, { valor: NaN }], [2, { valor: '9.76' }], [2, { timestart: 'x' }], [0, { valor: null }]])
  assert.throws(() => parse(rows.with(i, { ...rows[i], ...change })));
for (const valor of [-60, 60, Infinity]) assert.throws(() => parse(rows.map(p => ({ ...p, valor }))));

// Un río sigue actualizándose si el otro falla.
for (const id of [289, 312]) {
  const old = structuredClone(st.regions), slug = id === 312 ? 'goya' : 'formosa';
  delete st.regions[slug].fc;
  await run('ina', io(u => u.includes('/' + id + '/') ? null : data(u)), st);
  assert.deepEqual(st.regions, old);
  assert.match(st.inaPart, new RegExp('1/2.*' + id)); assert.equal(st.partial, 'anterior');
  assert.deepEqual(st.errors, {});
}
const before = structuredClone(st);
await run('ina', io(() => null, new Date('2027-02-01')), st);
assert.ok(st.errors.ina); assert.deepEqual({ ...st, errors: {} }, before);
await run('ina', io(data), st);
assert.equal(st.inaPart, undefined); assert.deepEqual(st.errors, {});
const newer = { ...st.regions.formosa.fc, at: '2026-12-30T01:00:00Z', pts: [['2027-01-15', 7, 6, 8]] };
// El respaldo de RíoAlert puede tener una fecha posterior a la corrida del INA.
st.regions.formosa.fc = { kind: newer.kind, at: newer.at, pts: newer.pts };
await run('ina', io(data), st);
assert.deepEqual(st.regions.formosa.fc, before.regions.formosa.fc);
st.regions.formosa.fc = newer;
await run('ina', io(data), st); assert.deepEqual(st.regions.formosa.fc, newer);
await run('ina', io(data, new Date('2027-01-08T03:00Z')), st);
assert.equal(st.regions.clorinda.fc, undefined); assert.ok(st.regions.goya.fc);
assert.deepEqual(st.regions.formosa.fc, newer);

// Sin consultas extra si el INA respondió en las últimas 24 h.
const ports = REGIONS.filter(r => r.gauge), url = s => '/' + ports.find(r => r.slug === s).gauge;
const html = 'Pronóstico oficial del INA Emitido el 29 dic 2026·<tr><td>5 ene 2027</td><td></td><td>6,3</td><td>6,1 a 6,5</td></tr></table>';
const dailyAlt = { estado: 'vigente', emitidoEn: daily.forecast_date, puntos: [{ fecha: '2026-12-31', valor: 6, inferior: 5, superior: 7 }] };
const details = u => {
  calls.push(u);
  if (u.includes('/puertos/')) return html;
  return { datos: { serie: { desde: '2026-12-29', valores: [1] }, estado: { pronosticoOficialVigente: u.endsWith(url('goya')) },
    previsionCortoPlazo: u.endsWith(url('formosa')) ? dailyAlt : null } };
};
const state = structuredClone(before), old = structuredClone(state.regions);
// Hasta 25 puertos por vez: dos corridas seguidas los leen todos.
calls.length = 0;
const turno = {};
await run('details', io(details), state, turno); assert.equal(calls.length, 25);
await run('details', io(details), state, turno); assert.equal(calls.length, 50); assert.equal(new Set(calls).size, ports.length);
for (const s in old) { assert.deepEqual(state.regions[s].fc, old[s].fc); assert.deepEqual(state.regions[s].ser.vals, [1]); }
calls.length = 0;
for (const from of [0, 25]) await run('details', io(details, new Date(+now + 864e5)), state, { from });
assert.equal(new Set(calls).size, ports.length + 1); assert.equal(state.partial, undefined);
assert.deepEqual(state.regions.goya.fc, { kind: 'semanal', at: '2026-12-29', pts: [['2027-01-05', 6.3, 6.1, 6.5]] });
assert.equal(state.regions.formosa.fc.src, undefined); assert.equal(state.regions.formosa.fc.pts[0][1], 6);
assert.deepEqual(state.regions.clorinda.fc, old.clorinda.fc);
for (const from of [0, 25]) await run('details', io(() => ({ datos: { previsionCortoPlazo: dailyAlt } }), new Date('2027-01-01T12:00Z')), state, { from });
assert.deepEqual(state.regions.clorinda.fc, old.clorinda.fc);
assert.equal(state.regions.formosa.fc, undefined);

// Solo calc toca la estimación, incluso si ya hay pronóstico diario.
const R = old.formosa;
R.lv = { at: daily.forecast_date, v: 10, d72: .3 };
R.ser = { from: '2026-11-15', vals: Array(45).fill(10) };
const noNet = io(() => assert.fail('red')), want = calcular(old, now);
const estimates = { ...emptyState(), regions: old };
await run('calc', noNet, estimates);
assert.deepEqual(estimates.errors, {}); assert.ok(R.fc && R.tr && R.cal);
for (const [s, { tr, cal }] of Object.entries(want)) {
  assert.deepEqual(estimates.regions[s].tr, tr); assert.deepEqual(estimates.regions[s].cal, cal);
}
const { tr, cal } = R;
await run('levels', io(() => ({ datos: ports.map(r => ({ localidad: { id: r.gauge }, estado: { ultima: { valor: 1, medidoEn: now.toISOString() } } })) })), estimates);
await run('details', io(details), estimates);
assert.deepEqual(estimates.regions.formosa.tr, tr); assert.deepEqual(estimates.regions.formosa.cal, cal);
const saved = structuredClone(estimates), regions = estimates.regions;
estimates.regions = new Proxy(regions, { get() { throw Error('sin datos'); } });
await run('calc', io(() => assert.fail('red'), new Date(+now + 36e5)), estimates);
assert.equal(estimates.errors.calc, 'sin datos');
assert.deepEqual(estimates.checked, saved.checked);
assert.deepEqual(regions, saved.regions);

// Un día entero, incluidos los turnos de caudal y sequía.
for (let i = 0; i < 1440; i++) {
  const d = new Date(Date.UTC(2026, 11, 30, 0, i)), m = i % 60, h = d.getUTCHours();
  const slots = [m === 52 && h % 3 === 1 && 'ina', m === 52 && h % 12 === 5 && 'dry', m === 52 && h % 6 === 0 && 'flow', m === 52 && h % 6 === 3 && 'dmhfc', m === 37 && 'calc'].filter(Boolean);
  assert.ok(slots.length <= 1);
  if (m === 52 || m === 37) assert.equal(due(d), slots[0] || null);
  else assert.ok(!['ina', 'calc'].includes(due(d)));
  assert.equal(due(d, 'B'), ['news', 'social', 'news', 'social', 'news2', 'news', 'social', 'news', 'social', 'news2'][m % 10]);
}
console.log('pronósticos del INA y cálculo: bien');
