// La preparación al cargar corre todas las tareas de todos los días sin red, reloj ni azar: Cloudflare no los permite fuera de una corrida.
import assert from 'node:assert/strict';
import { REGIONS } from '../config/regions.js';
import { FORMULA } from '../config/formula.js';
const used = [], ban = (o, k) => { const f = o[k]; Object.defineProperty(o, k, { configurable: true, writable: true, value: (...a) => { used.push(k); return f.apply(o, a); } }); };
ban(globalThis, 'fetch'); ban(globalThis, 'setTimeout'); ban(AbortSignal, 'timeout'); ban(crypto, 'randomUUID'); ban(crypto, 'getRandomValues'); ban(crypto.subtle, 'digest');
const { default: worker, B, warm, TASKS } = await import('../src/cron.js'), st = await warm();
assert.deepEqual(used, []); assert.deepEqual(st.errors, {}); assert.deepEqual(st.down, {}); assert.deepEqual(Object.keys(st.checked).sort(), [...TASKS].sort());
for (const k of ['news', 'social', 'alerts', 'quakes', 'gdacs']) assert.ok(st[k].length, k);
assert.equal(TASKS.length, 19); assert.equal(st.dmhfc.em, '2026-12-28'); assert.equal(st.dmhfc.v.asuncion.length, 7); assert.ok(st.sg.concordia && st.regions.alegrete.lv.src === 'sgb' && st.regions.salto.lv.src === 'sg'); assert.ok(st.roads && st.regions.formosa.dry && st.regions.asuncion.lv);
assert.equal(st.regions.formosa.fc.src, 'ina'); assert.ok(st.regions.formosa.cal); assert.equal(st.inaPart, undefined);
assert.ok(st.regions.formosa.wx && st.regions.formosa.tr); assert.deepEqual(Object.keys(worker), ['scheduled']);
for (const { slug } of REGIONS) {
  const { rain, wx, cal } = st.regions[slug];
  assert.ok(rain?.vals.length && wx?.days.length, slug);
  if (FORMULA[slug]) {
    assert.equal(cal.c.length, FORMULA[slug].c.length, slug);
    assert.ok(cal.c.every(row => row.length === 5), slug);
  }
}
// Una sola programación pone en marcha las dos líneas; si una falla, la otra corre igual y el error se ve.
{
  const T = Date.parse('2026-12-29T00:10:00Z'), waits = [], DB = { prepare: () => ({ bind: () => ({}) }), batch: async l => l.map(() => ({ results: [] })) }; let got;
  const env = { DB, wait: ms => { waits.push(ms); } };
  env.B = { fetch: async (u, o) => { got = o.body; return B.fetch(new Request(u, o), env); } };
  await worker.scheduled({ scheduledTime: T }, env);
  assert.equal(got, String(T)); assert.equal(waits.filter(x => x === 20000).length, 1); assert.equal(waits.filter(x => x === 5000).length, 16);
  waits.length = 0; env.B = { fetch: async () => new Response(null, { status: 500 }) };
  await assert.rejects(worker.scheduled({ scheduledTime: T }, env), /línea B: 500/); assert.equal(waits.length, 8);
  // Falla la A y la B termina; fallan las dos y quedan los dos errores.
  let ran = 0; const down = { ...env, DB: { ...DB, batch: async () => { throw new Error('base caída'); } } };
  down.B = { fetch: async () => { await null; ran++; return new Response(null, { status: 204 }); } }; await assert.rejects(worker.scheduled({ scheduledTime: T }, down), e => e.message === 'base caída' && ran === 1);
  down.B = { fetch: async () => { throw new Error('sin línea B'); } }; await assert.rejects(worker.scheduled({ scheduledTime: T }, down), e => e.errors.length === 2 && e.message === 'base caída · sin línea B');
}
{
  const { DatabaseSync } = await import('node:sqlite');
  const sql = new DatabaseSync(':memory:'), day = 864e5, T = Date.parse('2026-12-29T00:00:00Z');
  sql.exec('CREATE TABLE errores(at INTEGER); CREATE TABLE posts(at INTEGER); CREATE TABLE bloqueos(until INTEGER)');
  for (const age of [91, 89.5, 88]) for (const t of ['errores', 'posts']) sql.prepare(`INSERT INTO ${t} VALUES (?)`).run(T - age * day);
  for (const until of [T - 1, T + day]) sql.prepare('INSERT INTO bloqueos VALUES (?)').run(until);
  let runs = 0;
  const DB = {
    prepare: q => ({ bind: (...args) => ({ q, run: () => sql.prepare(q).run(...args) }) }),
    batch: async l => { if (l[0].q?.startsWith('DELETE FROM errores')) { runs++; l.forEach(s => s.run()); } return l.map(() => ({ results: [] })); }
  };
  const env = { DB, wait() {}, B: { fetch: (u, o) => B.fetch(new Request(u, o), env) } };
  for (const scheduledTime of [T + 2000, T + 62000, T + day - 58000]) await worker.scheduled({ scheduledTime }, env);
  for (const t of ['errores', 'posts']) assert.deepEqual(sql.prepare(`SELECT at FROM ${t}`).all().map(r => r.at), [T - 88 * day], t);
  assert.deepEqual(sql.prepare('SELECT until FROM bloqueos').all().map(r => r.until), [T + day], 'los bloqueos vigentes quedan');
  assert.equal(runs, 1);
  sql.exec('DROP TABLE errores');
  await worker.scheduled({ scheduledTime: T + day + 2000 }, env);
  assert.equal(runs, 2);
}
console.log('preparación: bien');
