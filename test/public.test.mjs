import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/worker.js';

const cache = new Map(), data = { regions: {}, at: 10 };
globalThis.caches = { default: { match: async k => cache.get(k.url)?.clone(), put: async (k, r) => cache.set(k.url, r) } };
const DB = { prepare: () => ({ bind: () => ({ first: async () => ({ v: JSON.stringify(data) }) }) }) };
const get = (path, db) => worker.fetch(new Request('https://x.test' + path), { DB: db }, { waitUntil() {} });
for (const [path, status] of [['/data/latest.js', 503], ['/api/muro/lima.js', 500]]) {
  const r = await get(path);
  assert.equal(r.status, status); assert.equal(r.headers.get('cache-control'), 'no-store');
}
for (const r of [await get('/data/latest.js?a', DB), await get('/data/latest.json'), await get('/data/latest.js?b')]) {
  assert.equal(r.headers.get('cache-control'), 'public, max-age=0, s-maxage=60, stale-while-revalidate=60, stale-if-error=86400');
  assert.match(r.headers.get('content-type'), /^application\/json/); assert.deepEqual(await r.json(), data);
}

const src = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const part = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
let now = 1e6, calls = [], queue = []; const form = { hidden: false }, text = { value: '' };
const fetch = async (url, opts) => {
  calls.push([url, opts.cache]);
  const j = queue.shift(); return { ok: !!j, json: async () => j };
};
const posts = new Function('fetch', 'Date', '$', `
  const R = { slug: 'lima' }, wait = () => {}, sec = () => {}, postsHtml = () => {};
  ${part('let form0,', 'const live =')}
  ${part('let depth =', '// Antes de publicar')}
  return async older => { await posts(older); return P.map(p => p.id); };
`)(fetch, class extends Date { static now() { return now; } }, s => s === '.wr' ? form : text);
const page = (...ids) => ({ posts: ids.map(id => ({ id, at: id })), more: true });
queue.push(page(6, 5, 4), page(3, 2, 1), page(7, 6, 5), page(7, 5, 4), page(8, 7, 5), page(4, 2, 1));
await posts(); await posts(true);
now += 6e4; assert.deepEqual(await posts(), [7, 6, 5, 4, 3, 2, 1]);
now += 6e4; assert.deepEqual(await posts(), [7, 5, 4, 3, 2, 1]);
now += 18e4; assert.deepEqual(await posts(), [8, 7, 5, 4, 2, 1]);
assert.deepEqual(calls, [0, 4, 0, 0, 0, 5].map(c => [c ? '/api/muro?z=lima&antes=' + c : '/api/muro/lima.js', 'no-cache']));
queue.push(page(20, 19, 18)); assert.deepEqual(await posts(), [20, 19, 18]);
// Muro cerrado: se esconde el formulario, salvo que alguien ya esté escribiendo; al abrir, vuelve.
for (const [cerrado, value, hidden] of [[true, '', true], [undefined, '', false], [true, 'Hola', false]]) { text.value = value; queue.push({ ...page(20), cerrado }); await posts(); assert.equal(form.hidden, hidden); }

const delays = [];
const poll = new Function('Date', 'setTimeout', part('function poll(', 'const wall = poll') + 'return poll;')({ now: () => now }, (_, ms) => { delays.push(ms); });
let failed = true, n = 0;
const run = poll(async () => { n++; }, 6e4, () => failed);
await Promise.all([run(), run.resume(), run()]); assert.equal(n, 1);
assert.equal(run.resume(), undefined);
for (let i = 0; i < 4; i++) { now += 6e5; await run.resume(); }
failed = false; await run();
// Al volver a la pestaña se acepta pedir antes, salvo que venga fallando.
now += 3e4; assert.equal(run.resume(2e4), undefined); now += 15e3; const early = run.resume(2e4); assert.ok(early); await early; delays.pop();
failed = true; now += 5e4; assert.equal(run.resume(2e4), undefined); failed = false;
assert.deepEqual(delays, [12e4, 24e4, 48e4, 6e5, 6e5, 6e4]);

const load = new Function('fetch', `
  const loadRG = () => {}, wait = () => ({ addEventListener() {} }), stamp = d => d?.at || 0, window = {};
  let D, stale, saved; const store = { get: () => JSON.stringify(saved), set() {} };
  ${part('const okD =', '  render();')} }
  return async (mem, local, early) => { D = mem; saved = local; window.P = early; await loadData(); return [D, stale]; };
`)(fetch);
calls = [];
queue.push(null, null, data, null, null);
assert.deepEqual(await load(data), [data, true]);
assert.deepEqual(await load(null, { ...data, at: 5 }), [data, true]);
assert.deepEqual(await load(null, data), [data, true]);
assert.deepEqual(calls, ['latest.js', 'latest.js', 'snapshot.json', 'latest.js', 'snapshot.json'].map(p => ['/data/' + p, 'no-cache']));
// El pedido que sale desde la cabecera se usa una sola vez; si falló, queda lo guardado y se avisa.
calls = [];
assert.deepEqual(await load(null, null, Promise.resolve(data)), [data, false]); assert.deepEqual(calls, []);
queue.push(null); assert.deepEqual(await load(null, data, Promise.reject(0)), [data, true]); assert.deepEqual(calls, [['/data/snapshot.json', 'no-cache']]);
queue.push(data); assert.deepEqual(await load(data), [data, false]);
