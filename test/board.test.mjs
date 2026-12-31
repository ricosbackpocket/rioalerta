// node test/board.test.mjs — prueba el muro con el mismo código y SQL que corre en Cloudflare.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { admin } from '../src/admin.js';
import { ADMIN_PATH } from '../config/site.js';
import { MONEY } from '../config/blocked.js';
import { board, check, conexion, mask, red } from '../src/board.js';
const TTL = 12 * 36e5; // el plazo si el administrador no eligió otro
const sql = new DatabaseSync(':memory:'); sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
let queries = 0;
const DB = { prepare: q => { queries++; const s = sql.prepare(q), api = a => ({ bind: (...v) => api(v), first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), run: async () => s.run(...a) }); return api([]); }, batch: l => Promise.all(l.map(s => s.run())) };
const cache = new Map();
globalThis.caches = { default: { match: async k => cache.get(k.url)?.clone(), put: async (k, v) => cache.set(k.url, v), delete: async k => cache.delete(k.url) } };
const ctx = { waitUntil() {} }, O = 'https://x.test', T0 = Date.UTC(2026, 11, 28, 12);
const call = async (path, sent, { ip = '1.1.1.1', now = T0, origin = O } = {}) => { const body = sent?.txt !== undefined && sent.name === undefined ? { name: 'Ana', ...sent } : sent; const q = new Request(O + path, body ? { method: 'POST', headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': ip, 'user-agent': 'UA', 'accept-language': 'es-AR' }, body: JSON.stringify(body) } : {}); q.cf = { country: 'AR', region: 'Formosa', city: 'Formosa', postalCode: '3600', timezone: 'America/Argentina/Cordoba', latitude: '-26.18', longitude: '-58.17', asn: 1, asOrganization: 'ISP' }; const r = await board(q, { DB }, ctx, now); return { s: r.status, j: await r.json() }; };
const row = (q, ...a) => sql.prepare(q).get(...a);

assert.equal(mask('ana@mañana.es, ana.pérez@x.com.ar @abc @José_2 @ab'), '•••, ••• ••• ••• @ab');
const batch = Array.from({ length: 100 }, (_, i) => 'a'.repeat(500 - i) + (i ? '@'.padEnd(i) : ''));
batch.forEach(mask);
const start = performance.now();
batch.forEach(mask);
assert.ok(performance.now() - start < 60);

// Sin lectura anticipada, cada petición de datos cuenta como una lectura.
for (const length of ['4001', null, '4000']) {
  let reads = 0, cancelled = false;
  const body = new ReadableStream({
    pull(c) { if (++reads > 2) throw Error('lectura extra'); c.enqueue(new TextEncoder().encode('á'.repeat(1001))); },
    cancel() { cancelled = true; }
  }, { highWaterMark: 0 });
  const headers = new Headers({ origin: O, 'content-type': 'application/json' });
  if (length) headers.set('content-length', length);
  const res = await board({ url: O + '/api/muro', method: 'POST', headers, body }, { DB }, ctx);
  assert.equal(res.status, 413); assert.equal(reads, length === '4001' ? 0 : 2); assert.equal(cancelled, reads > 0);
}

const a = await call('/api/muro', { txt: 'Entró agua en la calle Salta, llamame al 370 4123456', name: 'A\u202ena', place: '  San\t  Jo\u200bsé 3704123456 ', reg: 'formosa', lang: 'es' });
assert.equal(a.s, 201); assert.match(a.j.post.txt, /•••/); assert.ok(!/4123456/.test(JSON.stringify(a.j)));
const r = row('SELECT * FROM posts WHERE id=?', a.j.post.id); assert.match(r.txt, /4123456/); assert.deepEqual([r.ip, r.city, r.ua, r.langs, r.isp], ['1.1.1.1', 'Formosa', 'UA', 'es-AR', 'ISP']);
for (const field of ['lat', 'lon', 'postal']) assert.ok(!Object.hasOwn(r, field));
assert.deepEqual([r.country, r.region, r.tz, r.asn], ['AR', 'Formosa', 'America/Argentina/Cordoba', 1]);
assert.equal(r.k, 'entro agua en la calle salta llamame al 370 4123456');
assert.equal(r.place, 'San José 3704123456'); assert.equal(a.j.post.place, 'San José •••'); assert.equal(a.j.post.name, 'Ana');
for (const [place, err] of [['www.ejemplo.com', 'link'], ['putos', 'word'], ['CBU', 'money']])
  assert.equal((await call('/api/muro', { reg: 'formosa', txt: 'Hay agua', place })).j.err, err);
assert.equal(check({ reg: 'formosa', name: 'Ana', txt: 'Hay agua', place: 'x'.repeat(41) }).place, 'x'.repeat(40));
assert.equal(check({ reg: 'constructor', name: 'Ana', txt: 'Hay agua' }).err, 'zone');
assert.equal((await call('/api/muro?z=__proto__')).s, 400);
assert.equal((await call('/api/muro?z=formosa&antes=Infinity')).s, 400);
const g = await call('/api/muro?z=formosa'); assert.equal(g.j.posts.length, 1); assert.deepEqual(Object.keys(g.j.posts[0]).sort(), ['at', 'id', 'name', 'place', 'reg', 'txt']); assert.deepEqual(g.j.posts[0], a.j.post);
for (const [t, e] of [['hola', 'short'], ['x'.repeat(501), 'long'], ['miren https://estafa.com ya', 'link'], ['entren a premios.xyz ahora', 'link'], ['manden plata a mi CBU 123', 'money'], ['ayuda por Mercado Pago gracias', 'money'], ['son todos unos p.u.t.o.s de verdad', null], ['son unos putos de verdad', 'word'], ['h1jo de put4 el intendente', 'word']]) { const c = check({ name: 'Ana', txt: t, reg: 'formosa' }); assert.equal(c.err ?? null, e, t); }
for (const t of ['El agua llegó a la escuela, necesitamos bolsas de arena', 'Computadoras y disputas: reunión en el club', 'Se cortó la ruta 11 a la altura de Tatané, 9,50 metros', 'Vecinos de San Agustín con agua en las casas, hay chicos', 'Transporte gratis desde el puerto a las 18.30 hs', 'A água subiu na rua principal, cuidado']) assert.ok(!check({ name: 'Ana', txt: t, reg: 'formosa' }).err, t + ' → ' + check({ name: 'Ana', txt: t, reg: 'formosa' }).err);
assert.equal((await call('/api/muro', { txt: 'Mensaje desde otro sitio', reg: 'formosa' }, { origin: 'https://malo.test' })).s, 403);
assert.equal((await call('/api/muro', { txt: 'Entró agua en la calle Salta, llamame al 370 4123456', reg: 'formosa' }, { ip: '2.2.2.2' })).j.err, 'dup');
assert.equal((await call('/api/muro', { txt: 'Segundo mensaje mío', reg: 'formosa' })).s, 201); assert.equal((await call('/api/muro', { txt: 'Tercer mensaje mío', reg: 'formosa' })).s, 201); assert.equal((await call('/api/muro', { txt: 'Cuarto mensaje mío', reg: 'formosa' })).j.err, 'fast');
assert.equal((await call('/api/muro', { txt: 'Cuarto, diez minutos después', reg: 'formosa' }, { now: T0 + 601e3 })).s, 201);
assert.equal((await call('/api/muro', { txt: 'Hace mucho calor en Lima', reg: 'lima' }, { ip: '3.3.3.3' })).s, 201); assert.deepEqual((await call('/api/muro?z=lima')).j.posts.map(p => p.reg), ['lima']); assert.ok((await call('/api/muro?z=formosa')).j.posts.every(p => p.reg === 'formosa')); assert.equal((await call('/api/muro/zonas')).j.lima, 1); assert.equal((await call('/api/muro', { txt: 'Mensaje sin zona elegida' }, { ip: '4.4.4.4' })).j.err, 'zone'); assert.equal((await call('/api/muro?z=nada')).s, 400);
assert.equal((await call('/api/muro?z=formosa&antes=' + (T0 + 1))).j.posts.length, 3);
const get = path => board(new Request(O + '/api/muro/' + path), { DB }, ctx, T0);
const keys = [...cache.keys()];
for (const [path, old, ttl] of [['formosa.js', '?z=formosa', 60], ['zonas.js', '/zonas', 60]]) {
  const r = await get(path);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=0, s-maxage=' + ttl);
  assert.deepEqual(await r.json(), (await call('/api/muro' + old)).j);
}
assert.deepEqual([...cache.keys()], keys);
const badZone = await get('nada.js?z=formosa');
assert.equal(badZone.status, 400); assert.equal(badZone.headers.get('cache-control'), 'no-store');
const older = await board(new Request(O + '/api/muro?z=formosa&antes=' + T0), { DB }, ctx, T0);
assert.equal(older.headers.get('cache-control'), 'no-store');
const id = a.j.post.id; for (const ip of ['5.5.5.5', '5.5.5.5', '6.6.6.6']) await call(`/api/muro/${id}/denuncia`, {}, { ip });
const unchanged = async (postId, ip, now = T0) => {
  const before = row('SELECT total_changes() n').n;
  assert.deepEqual((await call(`/api/muro/${postId}/denuncia`, {}, { ip, now })).j, { ok: true });
  assert.equal(row('SELECT total_changes() n').n, before);
};
await unchanged(id, '5.5.5.5');
await unchanged(id, '7.7.7.7', T0 + TTL);
await unchanged(crypto.randomUUID(), '7.7.7.7');
assert.equal(row('SELECT reports FROM posts WHERE id=?', id).reports, 2);
assert.equal(row('SELECT hidden FROM posts WHERE id=?', id).hidden, 0); await call(`/api/muro/${id}/denuncia`, {}, { ip: '7.7.7.7' }); assert.equal(row('SELECT hidden, reports FROM posts WHERE id=?', id).hidden, 1);
assert.ok(!(await (await get('formosa.js')).json()).posts.some(p => p.id === id));
await unchanged(id, '8.8.8.8');
// Una misma conexión denuncia como mucho diez mensajes por día: la undécima no cuenta.
{
  const later = T0 + 30 * 864e5, ids = [];
  for (let i = 0; i < 11; i++) { const r = await call('/api/muro', { txt: 'Mensaje para denunciar ' + 'abcdefghijk'[i].repeat(2) + ' en la costanera', reg: 'posadas' }, { ip: '20.0.0.' + i, now: later }); assert.equal(r.s, 201); ids.push(r.j.post.id); }
  for (const x of ids) assert.deepEqual((await call(`/api/muro/${x}/denuncia`, {}, { ip: '9.9.9.9', now: later })).j, { ok: true });
  assert.equal(row('SELECT COUNT(*) n FROM reports WHERE ip = ?', '9.9.9.9').n, 10);
  await call(`/api/muro/${ids[10]}/denuncia`, {}, { ip: '9.9.9.9', now: later + 864e5 / 4 }); assert.equal(row('SELECT COUNT(*) n FROM reports WHERE ip = ?', '9.9.9.9').n, 10);
  row('DELETE FROM reports WHERE ip = ?', '9.9.9.9'); for (const x of ids) row('DELETE FROM posts WHERE id = ?', x);
}
assert.ok(!(await call('/api/muro?z=formosa')).j.posts.some(p => p.id === id));
assert.equal((await call('/api/muro/zonas')).j.formosa, 3);
assert.equal((await call('/api/muro?z=formosa&antes=' + (T0 + 1))).j.posts.length, 2);
cache.clear(); // Pasaron más de 12 horas.
assert.equal((await call('/api/muro?z=formosa', null, { now: T0 + TTL + 602e3 })).j.posts.length, 0); assert.equal(row('SELECT COUNT(*) n FROM posts').n, 5);
const html = { name: '<b>Ana</b>', place: '<i>Sur</i>', txt: '<script>alert(1)</script>', reg: 'lima' };
const post = body => call('/api/muro', body, { ip: '8.8.8.8' });
const pair = await Promise.all([post(html), post(html)]);
assert.deepEqual(pair.map(x => x.s).sort(), [201, 409]);
const saved = pair.find(x => x.s === 201).j.post;
assert.deepEqual(saved, { ...html, id: saved.id, at: new Date(T0).toISOString() });
assert.ok((await call('/api/muro?z=lima')).j.posts.some(p => p.id === saved.id && p.txt === html.txt && p.name === html.name && p.place === html.place));
assert.deepEqual((await Promise.all([1, 2, 3].map(i => post({ ...html, txt: 'Corte ' + i })))).map(x => x.s).sort(), [201, 201, 429]);
cache.clear();
assert.equal((await call('/api/muro?z=lima', null, { now: T0 + TTL })).j.posts.length, 0);
assert.equal(row('SELECT COUNT(*) n FROM posts').n, 8);

// Una hora por zona y un día por IP, incluso cuando el mensaje ya no se ve.
const corte = (reg, ip, min) => call('/api/muro', { reg, txt: 'Se cortó la luz' }, { ip, now: T0 + min * 60000 });
assert.equal((await corte('lima', '9.0.0.1', 0)).s, 201);
assert.equal((await corte('formosa', '8.8.8.8', 0)).j.err, 'fast'); // IP al límite, texto solo en otra zona.
assert.equal((await corte('formosa', '9.0.0.2', 1)).s, 201);
assert.equal((await corte('lima', '9.0.0.3', 59)).j.err, 'dup');
assert.equal((await corte('lima', '9.0.0.3', 61)).s, 201);
assert.equal((await corte('formosa', '9.0.0.1', 1439)).j.err, 'dup');
assert.equal((await corte('formosa', '9.0.0.1', 1440)).s, 201);
const send = (txt, ip, now, reg = 'lima') => call('/api/muro', { reg, txt }, { ip, now });
assert.equal((await send('¡SE   corto la LU.Z!', '9.0.0.4', T0 + 60000)).j.err, 'dup');
assert.equal((await send('Se corto la luz...', '9.0.0.1', T0 + 7200000, 'formosa')).j.err, 'dup');
const prefix = '🌧'.repeat(120);
assert.equal((await send(prefix + 'uno', '10.0.0.1', T0)).s, 201);
assert.equal(row('SELECT k FROM posts WHERE ip=?', '10.0.0.1').k, prefix);
assert.equal((await send(prefix + 'dos', '10.0.0.2', T0)).s, 409);

const later = T0 + 3 * 864e5;
for (let i = 0; i < 13; i++)
  assert.equal((await send('Aviso diario ' + i, '10.0.0.3', later + i * 6e5)).s, i < 12 ? 201 : 429);
const peak = later + 864e5;
for (let i = 0; i < 121; i++)
  assert.equal((await send('Aviso general ' + i, '10.1.0.' + i, peak)).s, i < 120 ? 201 : 429);
assert.equal((await send('Fin del pico', '10.1.0.121', peak + 6e5)).s, 201);

// Nombre y mensaje son obligatorios
for (const name of ['', '   ', '...', undefined]) assert.equal(check({ name, txt: 'Hay agua en la calle', reg: 'formosa' }).err, 'name');
assert.equal((await call('/api/muro', { reg: 'formosa', txt: 'Hay agua en la calle', name: ' ' }, { ip: '11.0.0.1', now: peak + 9e5 })).j.err, 'name');

cache.clear();
const pin = sql.prepare('INSERT INTO avisos VALUES (?, ?, ?, ?, ?)');
for (let i = 0; i < 6; i++) pin.run(String(i), T0 - 10 + i, T0 + TTL, i % 2 ? '' : 'lima', html.txt);
pin.run('otra', T0, T0 + TTL, 'formosa', 'Otra zona');
pin.run('fin', T0, T0, '', 'Ya terminó');
const pins = (await call('/api/muro?z=lima')).j.avisos;
assert.deepEqual(pins.map(p => p.id), ['5', '4', '3', '2', '1']);
assert.deepEqual(pins[0], { id: '5', at: new Date(T0 - 5).toISOString(), until: new Date(T0 + TTL).toISOString(), txt: html.txt });
assert.ok(!Object.hasOwn((await call('/api/muro?z=lima&antes=' + T0)).j, 'avisos'));
// El plazo del administrador vale para lo ya publicado, en la lista y en el recuento; un valor raro vuelve a 12.
const at = h => { cache.clear(); return call('/api/muro?z=lima', null, { now: T0 + h * 36e5 }); }, plazo = v => sql.prepare("INSERT INTO kv (k, v) VALUES ('muroHoras', ?1) ON CONFLICT(k) DO UPDATE SET v = ?1").run(v);
assert.equal((await at(20)).j.horas, 12); assert.equal((await at(20)).j.posts.length, 0);
plazo('24'); assert.equal((await at(20)).j.horas, 24); assert.ok((await at(20)).j.posts.some(p => p.id === saved.id));
cache.clear(); assert.ok((await call('/api/muro/zonas', null, { now: T0 + 20 * 36e5 })).j.lima >= 1);
plazo('6'); assert.equal((await at(8)).j.posts.length, 0); plazo('9999'); assert.equal((await at(1)).j.horas, 12);
sql.exec("DELETE FROM kv WHERE k = 'muroHoras'");
cache.clear(); sql.exec('DROP TABLE avisos');
const fallback = (await call('/api/muro?z=lima')).j;
assert.deepEqual(fallback.avisos, []); assert.ok(fallback.posts.some(p => p.id === saved.id));
console.log('muro: todas las pruebas pasaron');
// Palabras parecidas a las prohibidas que aparecen en mensajes de ayuda.
for (const t of ['Faltan pijamas y ropa para chicos', 'Prestamos lanchas y bombas en el barrio', 'La abuela fue transferida a otro refugio', 'La transfirieron al hospital de Formosa', 'El agua llegó a la esquina del casino'])
  assert.equal(check({ name: 'Marta Vergara', txt: t, reg: 'formosa' }).err, undefined, t);
for (const [t, e] of [['transferime plata al toque', 'money'], ['Transferile plata a Juan', 'money'], ['Podés transferir dinero para los evacuados', 'money'], ['préstamos en efectivo ya', 'money'], ['doy préstamo hoy mismo', 'money'], ['casino online con bono', 'word'], ['sos una p1j4', 'word'], ['me chupa la verga', 'word']])
  assert.equal(check({ name: 'Ana', txt: t, reg: 'formosa' }).err, e, t);
console.log('palabras parecidas: bien');

// Moderación y muro comparten la base y la caché.
for (const [ip, net] of [['', ''], ['1.2.3.4', '1.2.3.4'], ['::ffff:1.2.3.4', '1.2.3.4'], ['::1', '0:0:0:0::/64'],
  ['2800:0810:0005:0001:0:0:0:2', '2800:810:5:1::/64'], ['FE80::AB:2', 'fe80:0:0:0::/64'], ['AB::1:2:3:4:5', 'ab:0:0:1::/64']])
  assert.equal(red(ip), net);
const now = peak + 2 * 864e5, pass = 'prueba de moderación';
async function change(path, body) {
  const headers = { origin: O, 'content-type': 'application/json', authorization: 'Bearer ' + encodeURIComponent(pass) };
  const res = await admin(new Request(O + '/api/' + ADMIN_PATH + '/' + path, { method: 'POST', headers, body: JSON.stringify(body) }), { DB, ADMIN_KEY: pass }, ctx, now);
  assert.equal(res.status, 200);
}
assert.equal(conexion({ headers: new Headers({ 'cf-connecting-ip': '2800:810:5:1:9::7' }) }), '2800:810:5:1::'); assert.equal(red('2800:810:5:1::'), '2800:810:5:1::/64');
const publish = (txt, ip = '2800:810:5:1::a') => send(txt, ip, now);
queries = 0;
const target = (await publish('Puente cortado')).j.post.id;
assert.equal(queries, 2); // Una consulta de configuración y la inserción.
const closed = { s: 403, j: { err: 'closed' } };
await change('bloqueos', { post: target, dias: 1 });
const same = '2800:0810:0005:1:abcd::3';
await unchanged(target, same, now);
const total = () => row('SELECT COUNT(*) n FROM posts').n, n = total();
queries = 0;
assert.deepEqual(await publish('Otro puente cortado', same), closed);
assert.equal(queries, 1);
assert.equal(total(), n);
assert.equal((await publish('Otro puente cortado', '2800:810:5:2::3')).s, 201);
assert.equal((await send('Después del bloqueo', same, now + 864e5)).s, 201);
const page = (suffix = '') => call('/api/muro?z=lima' + suffix, null, { now });
assert.ok(!Object.hasOwn((await page()).j, 'cerrado'));
await change('cerrado', { cerrado: true });
assert.equal((await page()).j.cerrado, true);
assert.ok(!Object.hasOwn((await page('&antes=' + now)).j, 'cerrado'));
assert.deepEqual(await publish('Mensaje al cerrar', '8.1.1.1'), closed);
assert.equal(total(), n + 2);
await change('cerrado', { cerrado: false });
assert.ok(!Object.hasOwn((await page()).j, 'cerrado'));
assert.equal((await publish('Mensaje al cerrar', '8.1.1.1')).s, 201);
const report = i => call('/api/muro/' + target + '/denuncia', {}, { ip: '12.0.0.' + i, now });
for (const i of [1, 2, 3]) await report(i);
assert.equal(row('SELECT hidden FROM posts WHERE id=?', target).hidden, 1);
assert.ok(!(await page()).j.posts.some(p => p.id === target));
await change('mensajes', { ids: [target], accion: 'mostrar' });
for (const i of [4, 5, 6]) await report(i);
assert.deepEqual({ ...row('SELECT hidden, reports, ok FROM posts WHERE id=?', target) }, { hidden: 0, reports: 6, ok: 1 });
assert.ok((await page()).j.posts.some(p => p.id === target));
await change('mensajes', { ids: [target], accion: 'borrar' });
assert.equal(row('SELECT count(*) n FROM reports WHERE post=?', target).n, 0);
assert.ok(!(await page()).j.posts.some(p => p.id === target));

const toggle = (lista, palabra, activa) => change('palabras', { lista, palabra, activa });
await toggle('word', 'Puent*', true);
assert.equal((await publish('Puentes de madera', '8.2.2.2')).j.err, 'word');
await toggle('word', 'puént*', false);
assert.equal((await publish('Puentes de madera', '8.2.2.2')).s, 201);
await toggle('money', 'CBU', false);
assert.equal((await publish('Mensaje con CBU', '8.2.2.2')).s, 201);
await toggle('money', 'cbu', true);
assert.equal((await publish('Otro mensaje con CBU', '8.2.2.2')).j.err, 'money');
const custom = { word: { sumar: [], quitar: ['PÚTO*'] }, money: { sumar: ['monedas'], quitar: [] } };
assert.equal(check({ name: 'Ana', reg: 'lima', txt: 'unos putos' }, custom).err, undefined);
assert.equal(check({ name: 'Ana', reg: 'lima', txt: 'unas monedas' }, custom).err, 'money');
const sinDinero = { ...custom, money: { sumar: [], quitar: MONEY } };
assert.equal(check({ name: 'Ana', reg: 'lima', txt: 'Mensaje con CBU', place: '' }, sinDinero).err, undefined);
sql.exec("UPDATE kv SET v='true' WHERE k='muroCerrado'");
for (const raw of ['{', 'null', '{"money":{"quitar":["cbu"]}}', JSON.stringify({ ...custom, word: { sumar: [null], quitar: [] } })]) {
  sql.prepare("UPDATE kv SET v=? WHERE k='filtro'").run(raw);
  assert.equal((await publish('Mensaje con CBU', '8.2.2.3')).j.err, 'money');
  assert.equal((await publish('unos putos', '8.2.2.3')).j.err, 'word');
}
console.log('moderación del muro: bien');
