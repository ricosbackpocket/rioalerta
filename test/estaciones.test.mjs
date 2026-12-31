import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import catalog from '../config/estaciones.json' with { type: 'json' };
import { ina, parseIna, parseIdeam, parseMap, parseReport, parseSia, map, reports, groups } from '../src/estaciones.js';
import { feeds } from '../src/oficial.js';
import { nextC, lineC } from '../src/linea.js';
import cron, { B, warmC } from '../src/cron.js';

const now = new Date('2026-12-29T07:00:00Z'), ms = Date.parse;
test('catálogo, puertos y umbrales', () => {
  const rows = new Map(catalog.l.map(x => [x[0], x]));
  assert.equal(rows.size, catalog.l.length);
  for (const [, , , , lat, lon] of catalog.l) assert.ok(lat >= -56 && lat <= 13 && lon >= -82 && lon <= -34);
  assert.deepEqual(rows.get('sia:15').slice(6), [6, 7, { q: 'alberdi', z: 'alberdi', d: 8 }]);
  assert.ok(rows.has('sia:35') && !rows.get('sia:35')[8].z);
  assert.equal(rows.get('ina:57')[8].z, 'formosa');
  const zones = { 9: 'puerto-iguazu', 15: 'ituzaingo', 20: 'resistencia', 24: 'reconquista', 32: 'victoria', 55: 'clorinda', 99: 'gualeguaychu' };
  for (const id in zones) assert.equal(rows.get('ina:' + id)[8].z, zones[id]);
  assert.equal(rows.get('ina:65')[8]?.z, undefined);
  const assigned = catalog.l.map(x => x[8]?.z).filter(Boolean);
  assert.equal(new Set(assigned).size, assigned.length);
  assert.equal(rows.get('sgb:acre_pm1_s38_sr25')[8].q, 'bacia=acre&pm=1&s=38&sr=25');
  assert.equal(rows.get('ideam:3516700232')[1], 'El Tobal');
  assert.equal(new Set(groups.flatMap(g => [...g])).size, catalog.l.filter(([k]) => k.startsWith('sat:')).length);
});
test('CSV UTC, orden, tolerancias y descarte', () => {
  const csv = 'id,tipo,series_id,timestart,timeend,nombre,descripcion,unit_id,timeupdate,valor\n' +
    '30201377717,puntual,6955,2026-12-28T15:00:00.000Z,2026-12-28T15:00:00.000Z,upsertObservacionesPuntual,,,2026-12-28T16:02:33.602Z,3.34\n' +
    '1,puntual,6955,2026-12-27T10:00:00,,,,,,3.11\n2,puntual,6955,2026-12-27T09:00:00,,,,,,3\n' +
    '3,puntual,5,2026-12-29T08:01:00Z,,,,,,1\n4,puntual,6,2026-12-21T15:00:00Z,,,,,,1\n' +
    '5,puntual,7,2026-12-28T15:00:00Z,,,,,,-61\n6,puntual,8,2026-12-28T15:00:00Z,,,,,,n/d';
  assert.deepEqual(parseIna(csv, now), { 6955: [3.34, ms('2026-12-28T15:00Z'), .23, null] });
  assert.equal(parseIna(csv, now, true)[6955][2], null);
  assert.throws(() => parseIna('error', now));
});
test('SAT pide 36 h y compara aun con 8 h de atraso', async () => {
  const io = { now: () => now, fetch: async url => {
    const q = new URL(url).searchParams;
    assert.equal(ms(q.get('timeend')) - ms(q.get('timestart')), 36 * 36e5);
    const csv = [...groups[0]].map(id => id + ',2026-12-27T23:00Z,3\n' + id + ',2026-12-28T23:00Z,' + (id === '6741' ? 20.5 : 3.1)).join('\n');
    return { ok: true, text: () => 'series_id,timestart,valor\n' + csv };
  } };
  const { v } = await ina(io, { v: { 6741: [4.17, ms('2026-12-28T16:00Z'), 17.5, null] } }, 0);
  assert.ok(!v[6741]);
  for (const id of groups[0]) if (id !== '6741') assert.equal(v[id][2], .1);
});
test('saltos mayores a 8 m: los oficiales del INA se muestran como vienen; los sensores automáticos, no', () => {
  const csv = 'series_id,timestart,valor\n6741,2026-12-28T01:00Z,21.67\n6741,2026-12-29T01:00Z,4.17';
  assert.deepEqual(parseIna(csv, now, true), {});
  assert.deepEqual(parseIna(csv, now)[6741], [4.17, ms('2026-12-29T01:00Z'), -17.5, null]);
  assert.equal(parseIna(csv.replace('21.67', '12.17'), now, true)[6741][2], -8);
  const a = { codigoestacion: '123', f: '2026-12-27T23:00:00', v: '1' };
  assert.deepEqual(parseIdeam([a, { ...a, f: '2026-12-28T23:00:00', v: '9.01' }], now), {});
});
test('IDEAM en metros, promedio de Colombia', () => {
  const a = { codigoestacion: '3518700145', d: '2026-12-25T00:00:00.000', v: '3.4591304347826087', f: '2026-12-25T23:00:00.000' };
  assert.deepEqual(parseIdeam([a, { ...a, v: '106.16' }, { ...a, v: null }], now), { 3518700145: [3.459, ms('2026-12-26T04:00Z'), null, null] });
});
const report = '<h2>435 Cota (cm)</h2> Última medição: <b>29/12/2026 02:45</b>';
const sgb = catalog.l.filter(([key]) => key.startsWith('sgb:'));
const station = sgb[0][0].slice(4);
function readMap(row, time, skip = 0) {
  const html = sgb.slice(skip).map(x => 'src="relatorio.php?' + x[8].q +
    '" L.circleMarker([0, 0], {fillColor: "#cc0000"}).bindTooltip("SGB")').join('\n');
  return map({ now: () => new Date(time), fetch: async () => ({ ok: true, text: () => html }) }, row);
}
test('SGB, una fila antigua solo recibe fecha de estado al aparecer en el mapa', async () => {
  const io = { now: () => now, fetch: async () => ({ ok: true, text: () => report }) };
  const old = { at: now.toISOString(), v: { [station]: [3, +now - 2 * 36e5, null, 'A'] } };
  const absent = await readMap(old, +now, 1);
  assert.deepEqual(absent.v[station], [...old.v[station], null]);
  const row = await reports(io, absent, {});
  assert.deepEqual(row.v[station], [4.35, ms('2026-12-29T05:45Z'), null, 'A', null]);
  const next = await readMap(row, +now);
  assert.deepEqual(next.v[station], [4.35, ms('2026-12-29T05:45Z'), null, 'E', +now]);
  const same = await readMap(next, +now + 36e5);
  assert.equal(same.v[station][4], +now + 36e5);
});
test('SGB, los informes conservan la fecha del estado al renovar o descartar el nivel', async () => {
  const read = +now - 25 * 36e5, old = [3, +now - 8 * 864e5, null, 'E', read];
  const other = sgb[1][0].slice(4);
  const io = { now: () => now, fetch: async () => ({ ok: true, text: () => report }) };
  const row = await reports(io, { v: { [station]: old, [other]: old } }, { [other]: Math.floor(now / 60000) });
  assert.equal(row.at, now.toISOString());
  assert.deepEqual(row.v[station], [4.35, ms('2026-12-29T05:45Z'), null, 'E', read]);
  assert.deepEqual(row.v[other], [null, null, null, 'E', read]);
});
test('SGB, solo un mapa válido borra el estado tras más de 24 h de ausencia', async () => {
  const value = [3, +now, null, 'E', +now], row = { v: { [station]: value } };
  const limit = +now + 24 * 36e5;
  const kept = await readMap(row, limit, 1);
  assert.deepEqual(kept.v[station], value);
  await assert.rejects(readMap(kept, limit + 1, sgb.length), /Formato incompleto/);
  const cleared = await readMap(kept, limit + 1, 1);
  assert.deepEqual(cleared.v[station], [3, +now, null, null, null]);
  assert.deepEqual(kept.v[station], [3, +now, null, 'E', +now]);
});
test('SGB, colores, cm y rotación de informes', async () => {
  for (const [color, state] of Object.entries({ '#00FF33': 'N', '#ffff00': 'T', '#ff9933': 'A', '#ff6600': 'A', '#cc0000': 'E', '#888888': null })) {
    const s = 'src="relatorio.php?apenas_grafico=sim&bacia=acre&pm=1&s=38&sr=25" L.circleMarker([-10.94361, -69.56556], {fillColor: "' + color + '"}).bindTooltip("ABR - 13450000 - ASSIS BRASIL")';
    assert.equal(parseMap(s).acre_pm1_s38_sr25, state);
  }
  assert.deepEqual(parseReport(report, now), [4.35, ms('2026-12-29T05:45Z')]);
  assert.equal(parseReport(report.replace('435', '6435'), now), null);
  const v = {}, r = {}, calls = [], minute = Math.floor(now / 60000);
  for (const [key] of catalog.l) if (key.startsWith('sgb:')) v[key.slice(4)] = [null, null, null, 'N'];
  const last = Object.keys(v).at(-1);
  v[last][3] = 'E'; r[last] = minute - 60;
  const first = Object.keys(v)[0]; r[first] = minute - 719;
  let active = 0, max = 0;
  const io = { now: () => now, fetch: async u => {
    calls.push(u); max = Math.max(max, ++active); await null; active--;
    return { ok: true, text: () => report };
  } };
  const row = await reports(io, { v }, r);
  assert.equal(max, 4); assert.equal(calls.length, 8);
  assert.equal(r[last], minute); assert.equal(row.v[last][3], 'E'); assert.equal(row.v[first][0], null);
  await reports(io, row, r);
  assert.equal(new Set(calls).size, 16);
});
test('SIAGUAPY, variación solo entre días consecutivos', () => {
  const s = '<tr><td>Alberdi</td><td>Superficial</td><td>28/12/2026</td><td class="text-center">10.55 mts</td><td><a href="/historico-datos/15/alberdi">Historial</a></td></tr>';
  const v = parseSia(s, now);
  assert.deepEqual(v[15], [10.55, ms('2026-12-28T03:00Z'), null, null]);
  assert.equal(parseSia(s.replace('28/', '29/').replace('10.55', '10.62'), now, v)[15][2], .07);
  assert.deepEqual(parseSia(s.replace('28/', '12/'), now), {});
});
test('1440 minutos UTC, una tarea por minuto, arranque y reintentos', async () => {
  await warmC();
  const counts = {};
  for (let m = 0; m < 1440; m++) {
    const j = nextC(m);
    if (j) counts[j.name] = (counts[j.name] || 0) + 1;
  }
  const expected = { ina: 12, ideam: 8, sgb: 48, reports: 144, sia: 24, ops: 4 };
  for (const [prefix, n, times] of [['sat', groups.length, 24], ['ifrc', 5, 8], ['gob', feeds.length, 24]])
    for (let i = 0; i < n; i++) expected[prefix + i] = times;
  assert.deepEqual(counts, expected);
  assert.equal(nextC(0, ['of:ops']).name, 'ops');
  const errors = { ops: { first: 6, last: 6 } };
  assert.equal(nextC(12, [], errors), undefined);
  assert.equal(nextC(16, [], errors).name, 'ops');
  errors.ops.last = 366;
  assert.equal(nextC(386, [], errors), undefined);
  assert.equal(nextC(426, [], errors).name, 'ops');
});
test('24 h sin SEN ni Gestión de Riesgos, sin atrasar las demás tareas', () => {
  const down = ['SEN', 'Gestión de Riesgos'].map(n => 'gob' + feeds.findIndex(f => f[1] === n));
  const errors = {}, counts = {};
  for (let m = 0; m < 1440; m++) {
    const scheduled = nextC(m), j = nextC(m, [], errors);
    if (scheduled && !down.includes(scheduled.name)) assert.equal(j?.name, scheduled.name, 'minuto ' + m);
    if (!j) continue;
    counts[j.name] = (counts[j.name] || 0) + 1;
    if (down.includes(j.name)) errors[j.name] = { first: errors[j.name]?.first ?? m, last: m };
  }
  for (const name of down) assert.ok(counts[name] > 24, name);
  feeds.forEach(([, n], i) => {
    if (!down.includes('gob' + i)) assert.equal(counts['gob' + i], 24, n);
  });
});
test('D1, un fallo conserva la lectura y no cambia latest ni turno', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const db = { prepare: q => { const con = args => ({ bind: (...a) => con(a), all: () => ({ results: sql.prepare(q).all(...args) }) }); return con([]); },
    batch: a => a.map(s => s.all()) };
  const row = { at: now.toISOString(), v: { 57: [3, +now, null, null] } };
  for (const k of ['latest', 'turno', 'est:sgb', 'est:ina', 'est:sat', 'est:ideam', 'est:sia', 'of:ops', 'of:gob', 'of:ifrc'])
    sql.prepare('INSERT INTO kv VALUES(?,?)').run(k, JSON.stringify(row));
  const read = k => JSON.parse(sql.prepare('SELECT v FROM kv WHERE k=?').get(k).v);
  const io = { now: () => new Date('2026-12-29T00:04Z'), fetch: async () => ({ ok: true, text: () => 'series_id,timestart,valor\n57,2026-12-29T00:00Z,1' }) };
  assert.equal(await lineC(db, io), 'ina');
  const { err, ...saved } = read('est:ina');
  assert.ok(err && !err.m.includes('http'));
  for (const x of [saved, read('latest'), read('turno')]) assert.deepEqual(x, row);
});
test('las tres líneas terminan independientemente', async () => {
  let batches = 0, called = 0;
  const env = { wait() {}, DB: { prepare: () => ({ bind() {} }), batch: async l => { batches++; return l.map(() => ({ results: [] })); } },
    B: { fetch: (u, o) => B.fetch(new Request(u, o), env) }, C: { fetch: async () => { called++; throw Error('falló C'); } } };
  const ev = { scheduledTime: ms('2026-12-29T00:02Z') };
  await assert.rejects(cron.scheduled(ev, env), /falló C/);
  assert.equal(batches, 18);
  env.DB.batch = async () => { throw Error('falló base'); };
  env.C.fetch = async () => { called++; return new Response(); };
  await assert.rejects(cron.scheduled(ev, env), e => e.errors.length === 2);
  assert.equal(called, 2);
});
