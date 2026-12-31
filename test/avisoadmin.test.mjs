import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { admin } from '../src/admin.js';
import { webhook } from '../src/bot.js';
import { avisarAdmin, topics, screens } from '../src/avisoadmin.js';
import { MEDIDORES, rutaDe } from '../config/medidores.js';
import worker from '../src/worker.js';
import { ADMIN_PATH } from '../config/site.js';
import { due } from '../src/collect.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('web/admin.html');
// La página de un medidor pone su clave en el texto y el panel arma el enlace con ella: tiene que dar la misma dirección para todos.
const clave = new RegExp(html.match(/p\.txt\.match\(\/(.+?)\/\)/)[1]);
for (const m of MEDIDORES) assert.equal('/es/estacion/' + `${m.name} (${m.slug})\nLa altura no coincide`.match(clave)[1] + '/', rutaDe(m));
assert.match(html, /'estacion\/' \+ est \+ '\/'/);
for (const [name, labels] of Object.entries({ topics, screens })) {
  const block = html.split('const ' + name + ' = {')[1].split('};')[0];
  assert.deepEqual(labels, Object.fromEntries([...block.matchAll(/(\w+):\s*\[?'([^']+)'/g)].map(([, k, v]) => [k, v])));
}

const sql = new DatabaseSync(':memory:'), T = Date.UTC(2026, 11, 28, 3, 1);
sql.exec(read('schema.sql'));
let queries = 0, failures = 0, hang = false, release;
const DB = {
  prepare(q) {
    const api = a => {
      const exec = (method, count = true) => {
        if (count) queries++;
        if (failures && q.startsWith('UPDATE errores SET avisado')) { failures--; throw Error('D1'); }
        if (hang && q.includes('CROSS JOIN errores')) return new Promise(resolve => { release = () => resolve(sql.prepare(q).all(...a)); });
        return sql.prepare(q)[method](...a);
      };
      return { bind: (...args) => api(args), first: async () => exec('get'), all: async () => ({ results: await exec('all') }),
        run: async () => exec('run'), batch: () => ({ results: exec('all', false) }) };
    };
    return api([]);
  },
  async batch(list) {
    queries++; sql.exec('BEGIN');
    try { const out = list.map(s => s.batch()); sql.exec('COMMIT'); return out; }
    catch (e) { sql.exec('ROLLBACK'); throw e; }
  }
};
const env = { DB, ADMIN_KEY: 'clave-de-prueba', TELEGRAM_BOT_TOKEN: 'prueba' }, origin = 'https://x.test';
const put = (k, v) => sql.prepare('INSERT OR REPLACE INTO kv VALUES (?,?)').run(k, JSON.stringify(v));
const get = k => JSON.parse(sql.prepare('SELECT v FROM kv WHERE k=?').get(k)?.v ?? 'null');
const add = (n = 1, reg = 'formosa', tema = 'nivel', sec = 'home', visto = 0) => {
  for (let i = 0; i < n; i++) sql.prepare(`INSERT INTO errores(id,at,reg,tema,sec,visto,txt,red,ip,city)
    VALUES (?,?,?,?,?,?,'secreto','red','192.0.2.7','Ciudad privada')`).run(crypto.randomUUID(), T + i, reg, tema, sec, visto);
};
const marked = () => sql.prepare('SELECT count(*) n FROM errores WHERE avisado=1').get().n;
const clear = () => sql.exec('DELETE FROM errores');
async function api(accion, status = 200, key = env.ADMIN_KEY) {
  const headers = { origin, authorization: 'Bearer ' + key, 'content-type': 'application/json' };
  const req = new Request(origin + '/api/' + ADMIN_PATH + (accion ? '/telegram' : '/resumen'),
    { headers, ...accion && { method: 'POST', body: JSON.stringify({ accion }) } });
  const r = await admin(req, { DB, ADMIN_KEY: env.ADMIN_KEY }, {}, T);
  assert.equal(r.status, status);
  return r.json();
}
async function chat(text, id = 77, now = T, type = 'private') {
  const chat = { id, type }, headers = { 'x-telegram-bot-api-secret-token': 'hook' };
  const body = JSON.stringify(text ? { message: { text, chat, date: now / 1000 } } : { my_chat_member: { chat, new_chat_member: { status: 'kicked' } } });
  return (await webhook(new Request(origin, { method: 'POST', body, headers }), { DB }, origin, now)).json();
}
const tg = { secret: 'hook', ready: true, user: 'Rio_bot' };
await api('enlazar', 401, 'otra');
await api('otra', 422);
for (const cfg of [null, { ready: true }, { ...tg, ready: false }]) {
  if (cfg) put('tg', cfg);
  assert.deepEqual(await api('enlazar', 409), { err: 'bot' });
}
put('tg', tg);
async function link() {
  const r = await api('enlazar');
  assert.match(r.url, /^https:\/\/t\.me\/Rio_bot\?start=adm_[a-f0-9]{32}$/);
  assert.ok(r.ok); assert.equal(r.hasta, T + 600000);
  const code = r.url.slice(-32);
  assert.deepEqual(get('adminTgLink'), { hash: createHash('sha256').update(code).digest('hex'), hasta: r.hasta });
  return '/start adm_' + code;
}
const normal = await chat('/start'), first = await link();
assert.deepEqual(await chat(first, 77, T + 600000), normal);
const code = await link();
assert.deepEqual(await chat(first), normal);
assert.deepEqual(await chat('/start adm_' + 'a'.repeat(32)), normal);
assert.deepEqual(await chat(code, 77, T, 'group'), {});
assert.equal(get('adminTg'), null);
add(3); add(1, '', 'otro', 'sources', 1);
sql.prepare('UPDATE errores SET at=at-? WHERE visto=0').run(90 * 864e5 + 1);
assert.equal((await api()).erroresNuevos, 2);
await chat('/start formosa');
const connected = '관리자 알림을 연결했습니다. 새 오류 제보가 오면 여기로 알려 드립니다.';
assert.equal((await chat(code)).text, connected + '\n아직 확인하지 않은 제보가 2건 있습니다.');
assert.equal(marked(), 4);
assert.equal(sql.prepare('SELECT reg FROM tg_subs WHERE chat=77').get().reg, 'formosa');
assert.deepEqual(get('adminTg'), { chat: 77, at: T });
assert.deepEqual((await api()).telegram, { desde: T });
add(); assert.deepEqual(await chat(code), normal); assert.equal(marked(), 3);
assert.equal((await chat(await link(), 88, T + 600000)).text, normal.text);
assert.deepEqual(get('adminTg'), { chat: 77, at: T });
assert.equal(marked(), 3);
clear();
const race = await link(), pair = await Promise.all([chat(race), chat(race, 88)]);
assert.equal(pair.filter(r => r.text === connected).length, 1);
assert.equal(pair.find(r => r.text === connected).chat_id, get('adminTg').chat);
assert.equal(pair.find(r => r.text !== connected).text, normal.text);
await link(); assert.deepEqual(await api('quitar'), { ok: true });
assert.equal(get('adminTg'), null); assert.equal(get('adminTgLink'), null);
for (const stop of ['/baja', '/stop', '🔕 Dejar de recibir', null]) {
  await chat(await link());
  assert.doesNotMatch((await chat('/stop', 88)).text, /관리자/);
  assert.equal(get('adminTg').chat, 77);
  const r = await chat(stop);
  if (stop) assert.match(r.text, /\n관리자 제보 알림도 껐습니다. 관리자 페이지에서 다시 연결할 수 있습니다\.$/);
  assert.equal(get('adminTg'), null);
}

let calls = [];
async function notify(cost, status = 200, now = T, config = env) {
  queries = 0; calls = [];
  const fetch = async (url, o) => {
    calls.push(JSON.parse(o.body));
    if (!status) throw Error('red');
    return Response.json({ ok: status === 200, parameters: { retry_after: 90 } }, { status });
  };
  assert.equal(await avisarAdmin({ fetch, now: () => new Date(now) }, config), cost);
  assert.equal(queries + calls.length, cost);
  assert.equal(calls.length, Number(cost > 1));
  return calls[0];
}
add(); await notify(1);
await chat(await link()); clear();
add(); add(1, '', 'otro', 'sources'); add(1, '', 'otro', 'rain', 1);
await notify(0, 200, T, { DB });
const body = await notify(3);
assert.deepEqual(body, { chat_id: 77, disable_notification: false, link_preview_options: { is_disabled: true },
  text: '🔔 새 오류 제보 2건\n\n• Formosa · 강 수위 · 홈 화면\n• 전체 지역 · 기타 · 자료 출처 화면\n\n내용은 관리자 페이지 「제보」 탭에서 볼 수 있습니다.' });
assert.doesNotMatch(JSON.stringify(body), /secreto|192\.0\.2\.7|Ciudad privada/);
assert.equal(marked(), 2); await notify(1);
clear(); add(101);
const large = await notify(3);
assert.match(large.text, /100건 이상/); assert.equal(marked(), 100);
assert.equal(large.text.match(/^•/gm).length, 5); assert.match(large.text, /외 95건/);
assert.match((await notify(3)).text, /1건/);
clear(); add(100); assert.doesNotMatch((await notify(3)).text, /이상/);
for (const [hour, quiet] of [[13, false], [14, true], [22, true], [23, false]]) {
  add(7); const r = await notify(3, 200, Date.UTC(2026, 11, 28, hour));
  assert.equal(r.disable_notification, quiet); assert.match(r.text, /외 2건/);
}
clear(); add();
for (const status of [401, 404, 500, 0]) { await notify(2, status); assert.equal(marked(), 0); }
await notify(3, 429); assert.equal(get('adminTg').wait, T + 90000); assert.equal(get('tg').wait, undefined, 'los avisos a los vecinos siguen'); await notify(1); assert.equal(marked(), 0);
put('tg', { ...tg, wait: T + 95000 }); await notify(1, 200, T + 90000); put('tg', tg);
await notify(3, 400, T + 90000); assert.equal(marked(), 1);
put('tg', tg); put('adminTg', { chat: 77, at: T }); add(); failures = 1; await notify(4); assert.equal(marked(), 2);
add(); await notify(3, 403); assert.equal(marked(), 2); assert.equal(get('adminTg'), null);

const original = globalThis.fetch, log = console.error;
try {
  for (const mode of ['A', 'ok', 'retry', 'down', 'hang', 'missing']) {
    const line = mode === 'A' ? 'A' : 'B', scheduledTime = T + (line === 'A' ? 6 : 2) * 6e4;
    const task = due(new Date(scheduledTime), line);
    const checked = Object.fromEntries(['levels','alertsSmn','weather','alertsWmo','quakes','dmh','sgb','sg','salto','dmhfc','gdacs','details','flow','dry','ina','calc'].map(k => [k, '2026-12-28T03:00:00Z']));
    put('latest', { checked, errors: {}, regions: {}, news: [], social: [], alerts: [] });
    put('tg', tg); put('adminTg', { chat: 77, at: T });
    sql.prepare("INSERT INTO kv VALUES ('turno',?)").run(Date.now() + ':otro');
    clear(); add();
    if (mode === 'missing') sql.exec('DROP INDEX errores_avisar; ALTER TABLE errores DROP COLUMN avisado');
    failures = mode === 'retry' ? 1 : mode === 'down' ? 2 : 0;
    hang = mode === 'hang';
    let net = 0, attempts = 0, sent = 0, waiting = false, during = false;
    queries = 0;
    globalThis.fetch = async (url, o) => {
      net++;
      if (url.endsWith('/sendMessage')) { sent++; during = waiting; return Response.json({ ok: true }); }
      if (url.endsWith('/getMe')) return Response.json({ ok: false });
      return new Response(null, { status: 302, headers: { location: '/otra' + net } });
    };
    const wait = async ms => {
      if (ms === 20000) { waiting = true; await new Promise(resolve => setImmediate(resolve)); waiting = false; }
      if (ms === 5000 && ++attempts === 8) sql.exec("DELETE FROM kv WHERE k='turno'");
    };
    console.error = () => {};
    await worker.scheduled({ line, scheduledTime }, { ...env, B: {}, wait });
    if (hang) { release(); await new Promise(resolve => setImmediate(resolve)); }
    assert.equal(attempts, 8);
    assert.equal(sent, Number(['ok', 'retry', 'down'].includes(mode)));
    assert.equal(during, !!sent);
    assert.ok(get('latest').errors[task] || Object.keys(get('latest').down || {}).length, task);
    // Las redirecciones agotan el cupo de red. La A conserva sus 32 aun con administrador.
    assert.equal(net, { A: 32, ok: 30, retry: 29, down: 29, hang: 31, missing: 31 }[mode]);
    assert.ok(net + queries + 1 <= 50, mode + ' ' + net + ' + ' + queries);
    assert.equal(get('turno'), null);
    if (sent) assert.equal(marked(), Number(mode !== 'down'));
  }
} finally { globalThis.fetch = original; console.error = log; }
console.log('avisos al administrador: bien');
