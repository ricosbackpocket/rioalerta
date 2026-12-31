// node test/errores.test.mjs — sin red, con el esquema real.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { errores, sections } from '../src/errores.js';
import worker from '../src/worker.js';
import { ADMIN_PATH } from '../config/site.js';
import { PAGES, SECTIONS } from '../config/i18n.js';

const sql = new DatabaseSync(':memory:'), schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
sql.exec(schema); sql.exec(schema);
const DB = { prepare: q => { const s = sql.prepare(q), api = a => ({ bind: (...v) => api(v), first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), run: async () => s.run(...a) }); return api([]); }, batch: l => Promise.all(l.map(s => s.run())) };
const env = { DB, ADMIN_KEY: 'solo para pruebas' }, origin = 'https://x.test', T = Date.now(), day = 864e5;
const ip = '2001:db8::1', headers = { origin, 'content-type': 'application/json', 'cf-connecting-ip': ip };
const base = { reg: 'lima', sec: 'rain', tema: 'lluvia', txt: 'Falta la lluvia', lang: 'es', web: '' };
const ok = { ok: true }, fast = { err: 'fast' }, bad = { err: 'bad' };
const count = () => sql.prepare('SELECT count(*) n FROM errores').get().n;
const reset = () => sql.exec('DELETE FROM errores; DELETE FROM bloqueos');
async function read(res, status) {
  assert.equal(res.headers.get('cache-control'), 'no-store');
  if (status) assert.equal(res.status, status);
  return res.json();
}
async function send(data = {}, now = T, extra = {}) {
  const body = typeof data === 'string' ? data : JSON.stringify({ ...base, ...data });
  const req = new Request(origin + '/api/error', { method: 'POST', headers: { ...headers, ...extra }, body });
  req.cf = { city: 'Lima', country: 'PE' };
  return read(await errores(req, env, now));
}
async function route(path, body, status, auth = true, method = body ? 'POST' : 'GET') {
  const h = { ...headers };
  if (auth) h.authorization = 'Bearer ' + encodeURIComponent(env.ADMIN_KEY);
  const req = new Request(origin + '/api/' + path, { method, headers: h, body: JSON.stringify(body) });
  return read(await worker.fetch(req, env, {}), status);
}
const admin = (path, body, status = 200, auth = true) => route(ADMIN_PATH + '/' + path, body, status, auth);
for (const method of ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'])
  await route('error', undefined, 405, false, method);
for (const data of ['null', '{', '[]', { reg: null }, { reg: 'constructor' }, { reg: 'xxx' }, { sec: 'nivel' },
  { sec: ['home'] }, { tema: 'rain' }, { lang: 'fr' }, { txt: 12345 }, { txt: null }, { txt: '한'.repeat(1400) }])
  assert.deepEqual(await send(data), bad);
for (const h of [{ origin: 'https://other.test' }, { origin: '' }, { 'content-type': 'text/plain' }, { 'content-length': '4001' }])
  assert.deepEqual(await send({}, T, h), bad);
assert.deepEqual(await send({ txt: ' 1234\u0000 ' }), { err: 'short' });
assert.deepEqual(await send({ txt: 'x'.repeat(501) }), { err: 'long' });
assert.deepEqual(await route('error', { web: 'bot' }, 200, false), ok);
assert.equal(count(), 0);
const txt = '<img onerror=alert(1)> https://example.org';
assert.deepEqual(await route('error', { ...base, txt: ' \u202e' + txt + '\u0001 ' }, 200, false), ok);
assert.equal(sql.prepare('SELECT txt FROM errores').get().txt, txt);
reset();
assert.deepEqual(await send({ txt: ' 12345 ' }), ok);
assert.deepEqual(await send({ txt: 'x'.repeat(500), reg: '' }), ok);
const row = sql.prepare('SELECT * FROM errores WHERE txt=?').get('12345');
assert.deepEqual({ ...row }, { id: row.id, at: T, reg: 'lima', sec: 'rain', tema: 'lluvia', txt: '12345', lang: 'es',
  red: '2001:db8:0:0::/64', ip, city: 'Lima', country: 'PE', visto: 0, avisado: 0 });
sql.prepare('INSERT INTO bloqueos(red,at,until) VALUES(?,?,?)').run(row.red, T, T + 10);
assert.deepEqual(await send({}, T, { 'cf-connecting-ip': '2001:db8::2' }), { err: 'closed' });
assert.equal(count(), 2);
assert.deepEqual(await send({}, T + 10), ok);
assert.deepEqual(await send({ txt: '12345' }, T + 11), ok);
assert.equal(count(), 3);
assert.deepEqual(await send({ txt: '12345' }, T + 11, { 'cf-connecting-ip': '1.2.3.4' }), ok);
assert.equal(count(), 4);
assert.deepEqual(await send({ txt: '12345' }, T + day), ok);
assert.equal(count(), 5);
await send({}, T + 90 * day);
assert.equal(count(), 6);
await send({ txt: 'nuevo' }, T + 90 * day + 11);
assert.equal(count(), 4);

reset();
for (const change of [{ reg: 'formosa' }, { sec: 'home' }, { tema: 'otro' }]) {
  await send();
  assert.deepEqual(await send(change), ok);
  assert.equal(count(), 2);
  await send({ txt: 'tercero' });
  assert.deepEqual(await send(change), ok);
  assert.deepEqual(await send({ ...change, sec: 'news' }), fast);
  reset();
}
const burst = (n, f) => Promise.all(Array.from({ length: n }, (_, i) => f(i)));
assert.deepEqual(await burst(8, i => send({}, T, { 'cf-connecting-ip': '2001:db8::' + i })), Array(8).fill(ok));
assert.equal(count(), 1);
const rush = (now, n) => burst(8, i => send({ txt: 'prueba ' + now + i }, now)).then(results => {
  assert.equal(results.filter(r => r.ok).length, n);
  assert.equal(results.filter(r => r.err === 'fast').length, 8 - n);
});
await rush(T, 2); await rush(T + 599999, 0);
await rush(T + 6e5, 3); await rush(T + 12e5, 3); await rush(T + 18e5, 1);
await rush(T + day - 1, 0); await rush(T + day, 3);
reset();
// Toda página del sitio tiene el botón: ninguna puede quedar afuera de la lista.
assert.deepEqual([...sections].sort(), [...new Set(['home', ...Object.keys(SECTIONS), ...Object.keys(PAGES)])].sort());
for (const [i, sec] of ['atlas', 'sit', 'don'].entries()) assert.deepEqual(await send({ reg: '', sec }, T, { 'cf-connecting-ip': '10.9.0.' + i }), ok);
reset();
const secs = sections;
const temas = ['nivel', 'lluvia', 'ruta', 'refugio', 'telefono', 'noticia', 'otro'];
const global = await burst(306, i => send({ sec: secs[i % secs.length], tema: temas[i % 7], lang: ['es', 'en', 'pt', 'ko'][i % 4] },
  T, { 'cf-connecting-ip': '10.0.' + Math.floor(i / 256) + '.' + i % 256 }));
assert.equal(count(), 300);
assert.equal(global.filter(r => r.err === 'fast').length, 6);
assert.deepEqual(await send({}, T + day - 1), fast);
assert.deepEqual(await send({}, T + day), ok);

const ids = sql.prepare('SELECT id FROM errores ORDER BY at DESC,id DESC').all().map(r => r.id);
const action = (accion, ids, status) => admin('errores', { accion, ids }, status);
for (const body of [undefined, { accion: 'borrar', ids: [ids[0]] }])
  assert.deepEqual(await admin('errores', body, 401, false), { err: 'auth' });
for (const query of ['estado=otro', 'antes=', 'antes=0_x', 'antes=99999999999999999_' + ids[0]])
  await admin('errores?' + query, undefined, 422);
for (const list of [[], [1], ['x'], ids.slice(0, 51), ids[0]]) await action('visto', list, 422);
await action('ocultar', [ids[0]], 422);
const nuevos = async () => (await admin('resumen')).erroresNuevos;
assert.equal(await nuevos(), 301);
const first = await admin('errores?estado=nuevos');
assert.equal(first.more, true); assert.equal(first.errores.length, 50);
assert.equal(first.next, T + '_' + ids[49]);
assert.deepEqual(first.errores.map(r => r.id), ids.slice(0, 50));
assert.deepEqual(await action('visto', ids.slice(0, 50)), { n: 50 });
assert.deepEqual(await action('visto', [ids[0]]), { n: 0 });
assert.equal(await nuevos(), 251);
assert.deepEqual((await admin('errores?estado=nuevos&antes=' + first.next)).errores.map(r => r.id), ids.slice(50, 100));
assert.deepEqual(await action('nuevo', [ids[0]]), { n: 1 });
assert.equal(await nuevos(), 252);
assert.deepEqual(await action('borrar', [ids[0], ids[1]]), { n: 2 });
assert.equal(await nuevos(), 251);
let next = null;
const seen = [];
do {
  const page = await admin('errores?estado=todos' + (next ? '&antes=' + next : ''));
  assert.equal(page.more, !!page.next);
  seen.push(...page.errores.map(r => r.id)); next = page.next;
} while (next);
assert.deepEqual(seen, ids.slice(2));
reset();
await send({}, T - 89 * day);
await send({ txt: 'anterior' }, T - 91 * day);
assert.equal(count(), 2);
assert.equal(await nuevos(), 1);
for (const estado of ['todos', 'nuevos'])
  assert.deepEqual((await admin('errores?estado=' + estado)).errores.map(r => r.at), [T - 89 * day]);
sql.exec('DROP TABLE errores');
assert.deepEqual(await route('error', base, 500, false), { err: 'server' });
assert.equal(await nuevos(), 0);
assert.deepEqual((await admin('mensajes')).mensajes, []);
assert.deepEqual(await admin('errores', undefined, 500), { err: 'server' });
console.log('errores: todas las pruebas pasaron');
