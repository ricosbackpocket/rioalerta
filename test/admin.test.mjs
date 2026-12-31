// node test/admin.test.mjs — sin red, con el esquema real.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { admin } from '../src/admin.js';
import worker from '../src/worker.js';
import { ADMIN_PATH } from '../config/site.js';

const topics = readFileSync('web/admin.html', 'utf8').match(/const topics = (.*);/)[1];
for (const [key, label] of Object.entries({ nivel: '강 수위', lluvia: '비·기온·경보', ruta: '도로 통제', refugio: '대피소·침수 동네', telefono: '전화번호', noticia: '뉴스·SNS', otro: '기타' }))
  assert.ok(topics.includes(key + ": '" + label + "'"), key);
const sql = new DatabaseSync(':memory:'); sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
const DB = { prepare: q => { const s = sql.prepare(q), api = a => ({ bind: (...v) => api(v), first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), run: async () => s.run(...a) }); return api([]); }, batch: l => Promise.all(l.map(s => s.run())) };
const deleted = [], ctx = { waitUntil() {} }, O = 'https://x.test', T = Date.UTC(2026, 11, 28), H = 36e5;
globalThis.caches = { default: { delete: async k => deleted.push(k.url) } };
const key = '비밀번호 100% prueba', env = { DB, ADMIN_KEY: key };
const ips = new Map(), dir = n => ips.get(n) ?? (ips.set(n, '10.0.0.' + (ips.size + 1)), ips.get(n)); // cada nombre, una conexión distinta
async function call({ body, path = '', to = 'avisos', ip = 'a', now = T, password = key, origin = O, type = 'application/json', config = env } = {}) {
  const headers = { origin, 'content-type': type, 'cf-connecting-ip': dir(ip), authorization: 'Bearer ' + encodeURIComponent(password) };
  const req = new Request(O + `/api/${ADMIN_PATH}/` + to + path, { method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body) });
  const res = await admin(req, config, ctx, now);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  return { s: res.status, j: await res.json() };
}
for (const config of [{ DB }, { DB, ADMIN_KEY: '12345678901' }])
  assert.deepEqual(await call({ config }), { s: 503, j: { err: 'off' } });
const count = () => sql.prepare('SELECT COUNT(*) n FROM admin_attempts').get().n;
const wrong = ip => call({ ip, password: key + 'x' });
assert.deepEqual(await wrong('a'), { s: 401, j: { err: 'auth' } });
assert.deepEqual(await call(), { s: 200, j: { avisos: [], horas: 12 } }); assert.equal(count(), 1);
const burst = await Promise.all(Array.from({ length: 10 }, () => wrong('a')));
assert.equal(burst.filter(r => r.s === 401).length, 9);
assert.deepEqual(await call(), { s: 429, j: { err: 'fast' } });
for (let i = 0; i < 89; i++) assert.equal((await wrong(String(i))).s, 401);
assert.equal((await call({ ip: 'clean' })).s, 200);
assert.equal((await wrong('last')).s, 401);
assert.equal((await call({ ip: 'otra', now: T + H - 1 })).s, 429); assert.equal(count(), 100);
assert.equal((await call({ ip: 'clean', now: T + H - 1 })).s, 200, 'los errores ajenos no dejan afuera a quien ya entró'); assert.equal(count(), 100);
assert.equal((await wrong('clean')).s, 401); assert.equal((await wrong('clean')).s, 401); sql.exec('DELETE FROM admin_attempts WHERE id IN (SELECT id FROM admin_attempts ORDER BY id DESC LIMIT 2)');
assert.equal((await call({ ip: 'clean', now: T + H })).s, 200);
assert.equal((await call({ now: T + 24 * H + 1 })).s, 200); assert.equal(count(), 0);

const body = { reg: 'lima', txt: '<script>alert(1)</script> https://x.test/', horas: 12 };
assert.equal((await call({ body, password: 'bad' })).s, 401);
assert.equal((await call({ body, origin: 'https://y.test' })).s, 403);
assert.equal((await call({ body, type: 'text/plain' })).s, 403);
assert.equal((await call({ body: { ...body, txt: '가'.repeat(1400) } })).s, 413);
for (const change of [{ reg: 'constructor' }, { txt: '짧은 글' }, { txt: 'x'.repeat(601) }, { horas: 48 }])
  assert.equal((await call({ body: { ...body, ...change } })).s, 422);
assert.equal((await call({ body })).s, 201);
assert.equal((await call({ body: { ...body, reg: '', horas: 168 }, now: T + 1 })).s, 201);
const rows = (await call({ now: T + 2 })).j.avisos;
assert.equal(rows.length, 2); assert.equal(rows[0].reg, '');
const id = rows[1].id, path = '/' + id + '/borrar';
assert.deepEqual(rows[1], { id, reg: 'lima', at: T, until: T + 12 * H, txt: body.txt });
assert.deepEqual((await call({ now: T + 12 * H })).j.avisos, [rows[0]]);
assert.equal((await call({ body: {}, path, origin: 'https://y.test' })).s, 403);
assert.equal((await call({ body: {}, path })).s, 200);
assert.equal((await call({ body: {}, path })).s, 404);
assert.deepEqual((await call()).j.avisos, [rows[0]]);
assert.deepEqual(deleted, Array(2).fill(O + '/api/muro?z=lima&antes=0'));
// Plazo de los mensajes de vecinos: solo con la clave y solo valores de la lista.
assert.equal((await call({ to: 'plazo', body: { horas: 24 }, password: 'bad' })).s, 401);
assert.equal((await call({ to: 'plazo', body: { horas: 24 }, origin: 'https://y.test' })).s, 403);
for (const horas of [0, 13, '24', null, 1e9]) assert.equal((await call({ to: 'plazo', body: { horas } })).s, 422);
assert.equal((await call({ to: 'plazo' })).s, 405);
assert.equal((await call({ to: 'plazo', body: { horas: 24 } })).s, 200); assert.equal((await call()).j.horas, 24);
// La dirección anterior no existe: ni la página ni la API contestan distinto que cualquier otra que no está.
for (const [p, asked] of [['/admin', '/-'], ['/admin/', '/-'], ['/admin/x', '/-'], ['/administrar', '/administrar'], ['/api/admin/avisos', '/api/admin/avisos'], ['/api/admin/plazo', '/api/admin/plazo']]) {
  const seen = [], res = await worker.fetch(new Request(O + p, { headers: { authorization: 'Bearer x' } }), { ...env, ASSETS: { fetch: async r => { seen.push(new URL(r.url).pathname); return new Response('no', { status: 404 }); } } }, ctx);
  assert.equal(res.status, 404, p); assert.deepEqual(seen, [asked]);
}

// Rutas y autenticación antes de validar los datos.
for (const to of ['resumen', 'mensajes', 'errores', 'palabras', 'cerrado', 'bloqueos']) {
  if (['mensajes', 'errores', 'resumen'].includes(to)) assert.equal((await call({ to, ip: to, password: 'bad' })).s, 401);
  else assert.equal((await call({ to })).s, 405);
  if (to === 'resumen') assert.equal((await call({ to, body: {} })).s, 405);
  else for (const [options, status] of [[{ password: 'bad' }, 401], [{ origin: 'x' }, 403], [{ type: 'text/plain' }, 403]])
    assert.equal((await call({ to, body: {}, ...options })).s, status);
}
assert.equal((await call({ to: 'otra' })).s, 404);
const summary = async (now = T) => (await call({ to: 'resumen', now })).j;
const list = async (path = '') => (await call({ to: 'mensajes', path: '?' + path })).j;
const write = (to, body, now = T) => call({ to, body, now });
assert.deepEqual((await summary()).bot, { suscriptos: 0, hoy: 0 });
sql.exec(`INSERT INTO tg_subs VALUES (1,'lima'),(1,'formosa'),(2,'lima'); INSERT INTO kv VALUES ('tgDia','{"2026-12-28":7}')`);
const insert = sql.prepare("INSERT INTO posts(id,at,reg,name,place,txt,k,ip,page_lang,reports,hidden,ok) VALUES(?,?,?,'Ana','Sur',?,?,?,'es',?,?,?)");
const add = (at, reg, txt, ip, reports = 0, hidden = 0, ok = 0) => {
  const id = crypto.randomUUID();
  insert.run(id, at, reg, txt, txt.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''), ip, reports, hidden, ok);
  return id;
};
const txt = 'Río al 50% _ \\ 12345678 ' + '🌧'.repeat(60) + 'á'.repeat(60);
const one = add(T, 'lima', txt, '2800:0810:5:1::1', 2);
const two = add(T - H, 'formosa', 'Otro', '2800:810:5:1::9', 3, 1);
const old = add(T - 24 * H, 'lima', '1.2.3.4', null, 1, 0, 1);
const four = add(T - H, 'lima', 'Hola', '1.2.3.4', 0, 2);
const { palabras, avisos: notes, ...stats } = await summary();
assert.deepEqual(notes, (await call()).j.avisos);
assert.deepEqual(stats, { horas: 24, cerrado: false, erroresNuevos: 0, visitas: [], telegram: { desde: null }, total: 4, dia: 3, visibles: 1, ocultos: 2, denunciados: 1, bot: { suscriptos: 2, hoy: 7 }, bloqueos: [] });
assert.equal((await summary(T + 24 * H)).bot.hoy, 0);
assert.equal((await summary(T + 24 * H)).denunciados, 0); // ya no se ve: no hace falta revisarlo
for (const [estado, ids] of Object.entries({ todos: [one, two, old, four], visibles: [one], ocultos: [two, four], denunciados: [one], vencidos: [old] }))
  assert.deepEqual((await list('estado=' + estado)).mensajes.map(r => r.id).sort(), ids.sort());
assert.deepEqual((await list('zona=formosa')).mensajes.map(r => r.estado), ['denuncias']);
assert.equal((await list('estado=vencidos')).mensajes[0].estado, 'vencido');
for (const q of ['%', '_', '\\', 'rio', 'RÍO', 'Á'.repeat(60), '2800:0810:5:1::1']) assert.deepEqual((await list('q=' + encodeURIComponent(q))).mensajes.map(r => r.id), [one]);
assert.deepEqual((await list('q=' + encodeURIComponent('\u0301'))).mensajes, []);
for (const q of ['ana', 'sur']) assert.equal((await list('q=' + q)).mensajes.length, 4);
assert.equal((await list('q=1.2.3.4')).mensajes[0].estado, 'admin');
assert.equal((await list('q=1.2.3.4')).mensajes.length, 1);
for (const path of ['estado=constructor', 'zona=nada', 'antes=2_x', 'antes=-2_' + one, 'q=' + 'a'.repeat(61)])
  assert.deepEqual(await call({ to: 'mensajes', path: '?' + path }), { s: 422, j: { err: 'server' } });

const block = (post, dias) => write('bloqueos', { post, dias });
assert.equal((await block(old, 1)).s, 422);
assert.equal((await block(crypto.randomUUID(), 1)).s, 404);
assert.equal((await block(one, 2)).s, 422);
for (const dias of [1, 30]) assert.equal((await block(one, dias)).s, 200);
const red = '2800:810:5:1::/64';
assert.deepEqual((await summary()).bloqueos, [{ red, at: T, until: T + 30 * 864e5, nota: [...('Ana: ' + txt)].slice(0, 80).join('') }]);
assert.deepEqual((await list()).mensajes[0], { id: one, at: T, reg: 'lima', name: 'Ana', place: 'Sur', txt, lang: 'es', ip: '2800:0810:5:1::1', country: null, region: null, city: null, isp: null, reports: 2, ok: 0, estado: 'visible', bloqueado: true });
assert.ok((await list('zona=formosa')).mensajes[0].bloqueado);
await write('bloqueos', { post: four, dias: 7 }, T + 1);
assert.equal((await summary(T + 2)).bloqueos[0].red, '1.2.3.4');
assert.deepEqual((await summary(T + 30 * 864e5)).bloqueos, []);
assert.equal((await write('bloqueos', { post: four, dias: 7 }, T + 30 * 864e5)).s, 200); // lo vencido se borra con la nota
assert.equal(sql.prepare('SELECT COUNT(*) n FROM bloqueos').get().n, 1);
{ // la copia del mensaje no dura más que el mensaje, que se borra a los 89 días
  const p = sql.prepare('SELECT at FROM posts WHERE id = ?').get(four).at, nota = async (dia, dias) => { assert.equal((await write('bloqueos', { post: four, dias }, p + dia * 864e5)).s, 200); return sql.prepare('SELECT nota FROM bloqueos').all().map(x => ({ ...x }.nota !== '')); };
  assert.deepEqual(await nota(80, 7), [true]); assert.deepEqual(await nota(83, 7), [false]); assert.deepEqual(await nota(60, 30), [false]); assert.deepEqual(await nota(58, 30), [true]);
}
assert.equal((await write('bloqueos', { post: one, dias: 1 })).s, 200);
assert.equal((await write('bloqueos', { red, dias: 0 })).s, 200);
assert.equal((await list()).mensajes[0].bloqueado, false);

deleted.length = 0;
const moderate = (ids, accion) => write('mensajes', { ids, accion });
for (const ids of [[], ['-'.repeat(36)], Array(51).fill(one), null]) assert.equal((await moderate(ids, 'mostrar')).s, 422);
assert.equal((await moderate([one], 'constructor')).s, 422);
assert.deepEqual(await moderate([crypto.randomUUID()], 'mostrar'), { s: 404, j: { err: 'missing' } });
assert.deepEqual((await moderate([one, two], 'mostrar')).j, { ok: true, n: 2 });
assert.deepEqual(deleted.sort(), ['/zonas', '?z=lima&antes=0', '?z=formosa&antes=0'].map(p => O + '/api/muro' + p).sort());
assert.equal((await summary()).denunciados, 0);
await moderate([one], 'ocultar');
assert.equal((await list()).mensajes[0].ok, 0);
assert.equal((await list()).mensajes[0].estado, 'admin');
sql.prepare("INSERT INTO reports VALUES (?,'ip',?)").run(one, T);
assert.equal((await moderate([one], 'borrar')).j.n, 1);
assert.equal(sql.prepare('SELECT count(*) n FROM reports').get().n, 0);
assert.equal((await summary()).total, 3);
deleted.length = 0;
assert.equal((await write('cerrado', { cerrado: 1 })).s, 422);
for (const cerrado of [true, false]) {
  assert.equal((await write('cerrado', { cerrado })).s, 200);
  assert.equal((await summary()).cerrado, cerrado);
}
assert.ok(deleted.includes(O + '/api/muro?z=lima&antes=0'));
const ids = Array.from({ length: 53 }, () => add(T, 'posadas', 'Mismo instante', '1.1.1.1')).sort().reverse();
const first = await list('zona=posadas'), rest = await list('zona=posadas&antes=' + first.sigue);
assert.equal(first.sigue, T + '_' + ids[49]); assert.equal(rest.sigue, null);
assert.deepEqual([...first.mensajes, ...rest.mensajes].map(r => r.id), ids);
assert.equal((await moderate(ids.slice(0, 50), 'borrar')).j.n, 50);

const word = (palabra, activa, lista = 'money') => write('palabras', { palabra, activa, lista });
for (const w of ['ab', 'a b', 'ab*', 'abc**', 'a*bc', 'x'.repeat(41), null])
  assert.deepEqual(await word(w, true), { s: 422, j: { err: 'word' } });
assert.equal((await word('algo', 1)).s, 422); assert.equal((await word('algo', true, 'otra')).s, 422);
for (const activa of [false, true]) {
  await word('Cbú', activa);
  assert.deepEqual((await summary()).palabras.money.find(x => x.w === 'cbu'), { w: 'cbu', activa, propia: false });
}
for (const w of ['Río*', 'r10*', 'rio']) assert.equal((await word(w, true)).s, 200);
assert.deepEqual((await summary()).palabras.money.filter(x => x.propia).map(x => x.w), ['Río*', 'rio']);
await word('RIO*', false);
assert.equal((await summary()).palabras.money.filter(x => x.propia).length, 1);
const full = { word: { sumar: Array.from({ length: 200 }, (_, i) => 'ejemplo' + i), quitar: [] }, money: { sumar: [], quitar: [] } };
sql.prepare("UPDATE kv SET v=? WHERE k='filtro'").run(JSON.stringify(full));
assert.equal((await word('otra', true, 'word')).s, 422);
sql.exec("UPDATE kv SET v='{' WHERE k='filtro'");
assert.deepEqual((await summary()).palabras, palabras);
console.log('administración: todas las pruebas pasaron');
