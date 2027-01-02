// El estado se lee y se escribe por partes: lo que queda guardado tiene que ser igual que si se escribiera entero.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { due, emptyState } from '../src/collect.js';
import { head, headQuery, load, loadQuery, store, create, NOTIFY } from '../src/state.js';

const sql = new DatabaseSync(':memory:'); sql.exec('CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
const db = { prepare: q => { const bind = (...a) => { const s = sql.prepare(q), p = a.length ? [Object.fromEntries(a.map((x, i) => [i + 1, x]))] : []; return { bind, first: async () => s.get(...p) ?? null, run: async () => s.run(...p) }; }; return bind(); } };
const first = async () => head(await headQuery(db, 'yo').first()), more = async (st, task, key) => load(st, task, await loadQuery(db, 'yo', task, key).first());
const put = (k, v) => sql.prepare('INSERT OR REPLACE INTO kv VALUES (?, ?)').run(k, typeof v === 'string' ? v : JSON.stringify(v)), get = () => JSON.parse(sql.prepare("SELECT v FROM kv WHERE k = 'latest'").get().v);
const tasks = new Set(); for (let m = 0; m < 1440; m++) for (const line of ['A', 'B']) { const k = due(new Date(Date.UTC(2026, 11, 28, 0, m)), line); if (k) tasks.add(k); }
assert.equal(tasks.size, 20);

const odd = 'comillas " \' barra \\ línea\n emoji 🌊 ñ $.wx \u2028', FIELDS = ['lv', 'ser', 'fc', 'tr', 'cal', 'q', 'hist', 'wx', 'dry', 'rain'], TOP = ['alerts', 'miss', 'news', 'down', 'social', 'roads', 'quakes', 'gdacs', 'partial', 'inaPart', 'dmhfc', 'sg', 'pna'];
const zone = n => Object.fromEntries(FIELDS.map(f => [f, { n, a: null, t: odd, d: [1.5, null, -0.01] }]));
const full = () => ({ ...emptyState(), regions: { formosa: zone(1), 'la-paz': { ...zone(2), tr: null, otro: 7 }, goya: {} }, ...Object.fromEntries(TOP.map(k => [k, [{ k, t: odd }]])), checked: { levels: 'x' }, errors: { dmh: odd }, bot: 'b', feeds: { viejo: 1 }, otro: { a: null } });

for (const task of tasks) {
  put('turno', 'yo'); put('latest', full()); put('vistos', '{"a":1}'); put('tgMem', '{"wx":{}}');
  const st = await first(); assert.deepEqual([st.checked, st.errors, st.bot], [{ levels: 'x' }, { dmh: odd }, 'b']);
  const { was, seen, mem } = await more(st, task, 'vistos'); assert.equal(seen, '{"a":1}'); assert.equal(mem, '{"wx":{}}');
  const top = TOP.filter(k => JSON.stringify(st[k]) === JSON.stringify(full()[k])), reg = FIELDS.filter(f => st.regions.formosa?.[f]);
  // Sin cambios no cambia nada, salvo que se va lo que ya no se usa.
  const same = full(); delete same.feeds; await store(db, 'yo', st, task, was).run(); assert.deepEqual(get(), same, task);
  if (task === 'calc') {
    assert.deepEqual(reg, ['lv', 'ser', 'wx', 'rain']);
    st.regions.formosa.wx = 'x'.repeat(80000);
    Object.assign(st.regions.formosa, { tr: null, cal: null });
    st.regions.goya = { tr: [[1]], cal: { d: '2026-12-28' } };
    const small = { prepare: q => ({ bind: (...a) => { assert.ok(a.join('').length < 500); return db.prepare(q).bind(...a); } }) };
    await store(small, 'yo', st, task, was).run();
    Object.assign(same.regions.formosa, { tr: null, cal: null });
    same.regions.goya = st.regions.goya;
    assert.deepEqual(get(), same);
    continue;
  }
  if (task === 'levels') assert.deepEqual(reg, ['lv']);
  if (task === 'details') assert.deepEqual(reg, ['ser', 'fc', 'q']);
  if (task === 'ina') assert.deepEqual(reg, ['fc']);
  // Cambiar, quitar y agregar: igual que en el estado entero.
  const want = structuredClone(same), edit = s => { s.checked[task] = 'y'; delete s.errors.dmh; delete s.bot; for (const k of top) s[k] = [{ nuevo: odd, n: null }];
    if (top.includes('miss')) delete s.miss; if (top.includes('partial')) delete s.partial; if (top.includes('inaPart')) delete s.inaPart;
    for (const f of reg) { s.regions.formosa[f] = { n: 9, x: null }; delete s.regions['la-paz'][f]; (s.regions.goya ??= {})[f] = null; (s.regions['zona-nueva'] ??= {})[f] = [odd]; } };
  edit(st); edit(want); await store(db, 'yo', st, task, was).run(); assert.deepEqual(get(), want, task + ' con cambios');
  // Sin el turno no escribe.
  st.checked[task] = 'z'; await store(db, 'otro', st, task, was).run(); assert.deepEqual(get(), want, task + ' sin turno');
}
// Lluvia y tiempo se escriben sin leer lo anterior: la zona que no llegó conserva lo suyo, y si la fuente falla no se toca nada.
for (const [task, fields] of [['weather', ['wx']], ['dry', ['dry', 'rain']]]) {
  put('latest', full()); const st = await first(), { was } = await more(st, task); assert.deepEqual(st.regions, {}); assert.equal(was, undefined);
  const want = full(); delete want.feeds; await store(db, 'yo', st, task, was).run(); assert.deepEqual(get(), want);
  st.regions = { formosa: {}, goya: {}, otra: {} }; want.regions.otra = {}; for (const f of fields) st.regions.formosa[f] = want.regions.formosa[f] = { nuevo: null };
  await store(db, 'yo', st, task, was).run(); assert.deepEqual(get(), want, task);
}
// La DMH borra la cuenta propia de la zona que midió de nuevo y no toca la de las demás.
{ put('latest', full()); const st = await first(), { was } = await more(st, 'dmh'), want = full(); delete want.feeds; assert.equal(st.regions.formosa.tr, undefined);
  Object.assign(st.regions.formosa, { tr: null, cal: null }); Object.assign(want.regions.formosa, { tr: null, cal: null }); await store(db, 'yo', st, 'dmh', was).run(); assert.deepEqual(get(), want); }
// Primera corrida: crea la fila solo si tiene el turno.
sql.exec("DELETE FROM kv WHERE k = 'latest'"); assert.equal(await first(), null); assert.deepEqual(await more(emptyState(), 'news', 'vistos'), { seen: undefined, mem: undefined, was: undefined });
await create(db, 'otro').run(); assert.equal(await first(), null); await create(db, 'yo').run(); assert.deepEqual(get(), emptyState());
// Una fila rota cuenta como vacía y se reemplaza, con el turno.
for (const v of ['', 'null', '[]', '{}', '{"checked":', '{"checked":null}']) { put('latest', v); assert.equal(await first(), null, v); for (const task of tasks) assert.equal(await loadQuery(db, 'yo', task).first(), null, v); await create(db, 'otro').run(); assert.equal(await first(), null, v); await create(db, 'yo').run(); assert.deepEqual(get(), emptyState(), v); }
// Una zona rota no frena la lectura ni la escritura.
put('turno', 'yo'); put('latest', { ...full(), regions: { rota: 'x', formosa: zone(1) } }); { const st = await first(), { was } = await more(st, 'levels'); assert.deepEqual(st.regions.rota, {}); st.regions.rota = { lv: { n: 1 } }; await store(db, 'yo', st, 'levels', was).run(); assert.deepEqual(get().regions, { rota: { lv: { n: 1 } }, formosa: zone(1) }); }
assert.ok([...NOTIFY].every(k => tasks.has(k)));
console.log('estado por partes: bien');
