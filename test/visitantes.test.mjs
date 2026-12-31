import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { diaVisita, visitas } from '../src/visitas.js';
import { admin } from '../src/admin.js';
import worker from '../src/worker.js';
import { ADMIN_PATH } from '../config/site.js';

const sql = new DatabaseSync(':memory:'), schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const DB = { prepare: q => { const s = sql.prepare(q), api = a => ({ bind: (...v) => api(v), first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), run: async () => s.run(...a) }); return api([]); }, batch: l => Promise.all(l.map(s => s.run())) };
const env = { DB, ADMIN_KEY: 'solo para pruebas' }, origin = 'https://x.test', T = Date.UTC(2026, 11, 31, 15);
const primera = { v: 1, d: 1, n: 1 }, entrada = { v: 1, d: 0, n: 0 };
const filas = () => sql.prepare('SELECT * FROM visitas ORDER BY dia, pais').all().map(r => ({ ...r }));
const cambios = () => sql.prepare('SELECT total_changes() n').get().n;
beforeEach(() => sql.exec(schema + ' DELETE FROM visitas;'));

function request(data, pais, extra = {}, path = '/api/visita') {
  const headers = { origin, 'content-type': 'application/json', 'cf-connecting-ip': '2001:db8::1',
    referer: origin + '/zona?dato=privado', 'user-agent': 'Mozilla/5.0 (iPhone) Mobile Safari/604.1', ...extra };
  if (headers['user-agent'] == null) delete headers['user-agent'];
  const req = new Request(origin + path, { method: 'POST', headers, body: typeof data === 'string' ? data : JSON.stringify(data) });
  if (pais !== undefined) req.cf = { country: pais, city: 'Seúl' };
  return req;
}
async function check(res, status) {
  assert.equal(res.status, status);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), status === 200 ? { ok: true } : { err: 'bad' });
}
async function send(data, pais, now = T, headers = {}, status = 200) {
  await check(await visitas(request(data, pais, headers), env, now), status);
}

test('solo suma entradas, aparatos y nuevos por día de Corea y país', async () => {
  assert.equal(diaVisita(T - 1), '2026-12-31');
  assert.equal(diaVisita(T), '2027-01-01');
  const antes = cambios();
  await send(primera, 'AR', T - 60000);
  await send(entrada, 'AR', T - 1);
  await send({ v: 1, d: 1, n: 0 }, 'AR');
  await send({ v: 0, d: 1, n: 1 }, 'AR');
  await send({ v: 0, d: 1, n: 0 }, 'PY');
  assert.deepEqual(filas(), [
    { dia: '2026-12-31', pais: 'AR', veces: 2, personas: 1, nuevas: 1 },
    { dia: '2027-01-01', pais: 'AR', veces: 1, personas: 2, nuevas: 1 },
    { dia: '2027-01-01', pais: 'PY', veces: 0, personas: 1, nuevas: 0 }
  ]);
  assert.equal(cambios() - antes, 5, 'ninguna otra escritura');
});

test('acepta T1 y agrupa los países ausentes o inválidos en XX', async () => {
  await send(primera, 'T1');
  for (const pais of [undefined, null, 'ar', 'K', 'ARG', 'A!', 12, ['KR']]) await send(entrada, pais);
  assert.deepEqual(filas(), [
    { dia: '2027-01-01', pais: 'T1', veces: 1, personas: 1, nuevas: 1 },
    { dia: '2027-01-01', pais: 'XX', veces: 8, personas: 0, nuevas: 0 }
  ]);
});

test('solo POST en la ruta exacta', async () => {
  const config = { ...env, ASSETS: { fetch: () => new Response(null, { status: 404 }) } };
  for (const method of ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'])
    await check(await worker.fetch(new Request(origin + '/api/visita', { method }), config, {}), 405);
  for (const path of ['/api/visita/', '/api/visitas'])
    assert.equal((await worker.fetch(request(primera, 'AR', {}, path), config, {})).status, 404);
  assert.deepEqual(filas(), []);
  await check(await worker.fetch(request(primera, 'AR'), config, {}), 200);
  assert.equal(filas().length, 1);
});

test('rechaza cuerpos inválidos, origen ajeno, tipo y tamaño sin escribir', async () => {
  for (const data of [null, [], {}, { v: 0, d: 0, n: 0 }, { v: 0, d: 0, n: 1 }, { ...entrada, n: 1 }, { ...primera, url: 'privada' }])
    await send(data, 'AR', T, {}, 422);
  for (const k of ['v', 'd', 'n']) for (const x of [undefined, true, false, null, '1', '0', 2, -1, 0.5, [1]])
    await send({ ...primera, [k]: x }, 'KR', T, {}, 422);
  for (const headers of [{ origin: 'https://otro.test' }, { origin: '' }, { 'content-type': 'text/plain' }])
    await send(primera, 'AR', T, headers, 403);
  await send('{', 'AR', T, {}, 400);
  await send('가'.repeat(1400), 'AR', T, {}, 413);
  assert.deepEqual(filas(), []);
});

test('ignora robots y agentes ausentes pero cuenta navegadores móviles y de aplicaciones', async () => {
  for (const ua of [null, '', 'GoogleBot', 'Crawler', 'SPIDER', 'Yahoo! Slurp', 'HeadlessChrome', 'Chrome-Lighthouse',
    'facebookexternalhit/1.1', 'meta-externalagent', 'TelegramBot', 'Preview', 'Monitor', 'cURL/8', 'Wget', 'python-requests'])
    await send(primera, 'KR', T, { 'user-agent': ua });
  assert.deepEqual(filas(), []);
  await send(primera, 'KR', T, { 'user-agent': 'Mozilla/5.0 (Linux; Android 11; CUBOT X50) Chrome/100 Mobile Safari/537.36' });
  for (const ua of ['Chrome/131 Mobile Safari/537.36', 'Instagram 310', '[FBAN/FB4A;FBAV/400]', 'Telegram/10', 'WhatsApp/2'])
    await send(primera, 'KR', T, { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; wv) ' + ua });
  assert.equal(filas()[0].personas, 6);
});

test('al llegar a 20000 entre entradas y aparatos deja de escribir solo en ese día y país', async () => {
  sql.exec("INSERT INTO visitas VALUES ('2027-01-01','AR',15000,4999,123)");
  await send(entrada, 'AR');
  const antes = cambios();
  await send(primera, 'AR');
  assert.equal(cambios(), antes);
  assert.deepEqual(filas(), [{ dia: '2027-01-01', pais: 'AR', veces: 15001, personas: 4999, nuevas: 123 }]);
  await send(primera, 'PY');
  await send(primera, 'AR', T + 864e5);
  assert.equal(filas().length, 3);
});

async function resumen() {
  const headers = { authorization: 'Bearer ' + encodeURIComponent(env.ADMIN_KEY), 'cf-connecting-ip': '10.0.0.1' };
  const res = await admin(new Request(origin + '/api/' + ADMIN_PATH + '/resumen', { headers }), env, {}, T);
  assert.equal(res.status, 200);
  return (await res.json()).visitas;
}

test('resumen incluye hoy y los 13 días anteriores de Corea, del más nuevo al más viejo', async () => {
  for (const i of [-1, 0, 1, 13, 14]) await send(primera, 'AR', T - i * 864e5);
  await send(entrada, 'KR');
  assert.deepEqual(await resumen(), [
    { dia: '2027-01-01', pais: 'AR', veces: 1, personas: 1, nuevas: 1 },
    { dia: '2027-01-01', pais: 'KR', veces: 1, personas: 0, nuevas: 0 },
    { dia: '2026-12-31', pais: 'AR', veces: 1, personas: 1, nuevas: 1 },
    { dia: '2026-12-19', pais: 'AR', veces: 1, personas: 1, nuevas: 1 }
  ]);
});

test('resumen sigue disponible sin la tabla de visitas', async () => {
  sql.exec('DROP TABLE visitas');
  assert.deepEqual(await resumen(), []);
});
