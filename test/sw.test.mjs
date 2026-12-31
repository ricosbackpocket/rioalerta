import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync('web/sw.js', 'utf8'), snippet = readFileSync('web/offline.js', 'utf8');
const app = readFileSync('web/app.js', 'utf8');
const origin = 'https://test.local', url = p => new URL(p.url || p, origin).href;
const reply = (body, opts = {}) => ({
  body, type: 'basic', status: 200, redirected: false, headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
  async text() { return body; }, clone() { return reply(body, opts); }, ...opts
});
const site = v => '<link href="/a/style.' + v + '.css"><script src="/a/app.' + v + '.js"></script>';
const down = () => { throw Error('offline'); };
const fileReply = body => reply(body, { headers: new Headers({ 'content-type': 'application/octet-stream' }) });
function storage() {
  const all = new Map();
  return {
    async keys() { return [...all.keys()]; }, async delete(k) { return all.delete(k); },
    async open(k) {
      if (!all.has(k)) {
        const m = new Map();
        all.set(k, {
          async keys() { return [...m.keys()].map(url => ({ url })); },
          async match(p) { return m.get(url(p))?.clone(); },
          async put(p, r) { m.set(url(p), r); }, async delete(p) { return m.delete(url(p)); }
        });
      }
      return all.get(k);
    }
  };
}
function worker(v = 'v1', caches = storage()) {
  const calls = [], events = {}, timers = new Map();
  const w = { caches, calls, now: 0, answer: p => /^\/(a|icon)\//.test(p) ? fileReply(p) : reply(p) };
  const self = { location: { origin }, clients: { async claim() { w.claimed = true; } }, addEventListener(k, fn) { events[k] = fn; } };
  vm.runInNewContext(source.replaceAll('%VER%', v), {
    self, caches, URL, setTimeout(fn, ms) { timers.set(fn, ms); return fn; }, clearTimeout(fn) { timers.delete(fn); },
    Date: { now: () => w.now },
    async fetch(q, opts) { const u = new URL(url(q)); assert.equal(u.origin, origin); calls.push(u.pathname + u.search); return w.answer(calls.at(-1), opts); }
  });
  function fire(k, props) {
    const jobs = [], e = { ...props, waitUntil(p) { jobs.push(p); }, respondWith(p) { e.res = p; } };
    events[k](e);
    return { res: e.res, done: Promise.all(jobs) };
  }
  w.activate = () => fire('activate').done;
  w.message = (p, data, ack) => fire('message', { source: { url: url(p) }, ports: ack ? [{ postMessage: ack }] : [], data: { type: 'offline', ...data } }).done;
  w.request = (p, opts) => fire('fetch', { request: { url: url(p), mode: 'navigate', method: 'GET', ...opts } });
  w.get = async (p, opts) => {
    const { res, done } = w.request(p, opts);
    const r = await res; await done; return r?.body;
  };
  w.timeout = () => { assert.deepEqual([...timers.values()], [4000]); for (const f of timers.keys()) f(); };
  return w;
}

test('solo rutas públicas, GET y navegaciones o archivos propios', async () => {
  const w = worker();
  for (const p of ['/panel-x/', '/data/latest.js', '/api/a', '/m/es.webmanifest', '/es', '/fr/', '/esx/', '/og/a', 'https://other.test/es/', 'https://other.test/a/a.js']) {
    assert.equal(w.request(p).res, undefined);
    await w.message(p, { files: ['/a/a'] });
  }
  for (const p of ['/es/', '/a/a', '/icon/a']) assert.equal(w.request(p, { method: 'POST' }).res, undefined);
  assert.equal(w.request('/es/', { mode: 'cors' }).res, undefined);
  assert.deepEqual(w.calls, []);
  assert.deepEqual(await w.caches.keys(), []);
  for (const p of ['/', '/es/', '/pt/', '/en/', '/ko/']) assert.equal(await w.get(p), p);
});
test('guarda la pantalla de agua pero no las grillas, tampoco al preparar la copia', async () => {
  const w = worker(), p = '/es/formosa/mapa/', js = '/a/agua.v1.js', ta = '/a/ta-es.v1.js', meta = '/a/agua-formosa.012345abcdef.json';
  const grids = ['/a/agua-formosa.012345abcdef.txt', '/a/agua-formosa-sin.abcdef012345.txt?v=1'];
  w.answer = u => u === p ? reply(site('v1') + `<script src="${ta}"></script><script src="${js}"></script>`) : fileReply(u);
  await w.get(p);
  await w.message(p, { files: grids });
  for (const g of grids) assert.equal(w.request(g).res, undefined);
  assert(!w.calls.some(u => grids.includes(u)));
  await w.get(meta);
  w.answer = down;
  for (const path of [js,ta,meta]) assert.equal(await w.get(path), path);
});
test('red primero, ruta sin consulta, zona, idioma, error original', async () => {
  const w = worker();
  for (const p of ['/', '/es/', '/es/a/', '/es/a/r/?x']) await w.get(p);
  assert.equal(await w.get('/es/a/r/?y'), '/es/a/r/?y');
  w.answer = () => reply('error', { status: 503 });
  assert.equal(await w.get('/es/a/r/'), '/es/a/r/?y');
  assert.equal(await w.get('/en/'), 'error');
  w.answer = () => reply('falta', { status: 404 });
  assert.equal(await w.get('/es/a/'), 'falta');
  w.answer = down;
  assert.equal(await w.get('/es/a/b/'), '/es/a/');
  assert.equal(await w.get('/es/b/r/'), '/es/');
  assert.equal(await w.get('/'), '/');
  await assert.rejects(w.get('/ko/'), /offline/);
});
test('a los 4 s se sirve la copia si existe y se guarda la respuesta tardía', async () => {
  const w = worker();
  await w.get('/es/');
  for (const p of ['/es/', '/pt/']) {
    const late = Promise.withResolvers();
    w.answer = () => late.promise;
    const { res, done } = w.request(p);
    w.timeout();
    if (p === '/es/') assert.equal((await res).body, p);
    late.resolve(reply('nuevo'));
    if (p === '/pt/') assert.equal((await res).body, 'nuevo');
    await done;
    w.answer = down;
    assert.equal(await w.get(p), 'nuevo');
  }
});
test('sin copia exacta se espera la red y solo ante un fallo se usa la portada', async () => {
  const w = worker();
  await w.get('/es/');
  await w.get('/es/goya/');
  for (const [p, result, expected] of [
    ['/es/goya/mapa/', reply('mapa'), 'mapa'],
    ['/es/formosa/', reply('zona'), 'zona'],
    ['/es/goya/otra/', reply('error', { status: 503 }), '/es/goya/'],
    ['/es/otra/', null, '/es/']
  ]) {
    const late = Promise.withResolvers();
    w.answer = () => late.promise;
    const { res, done } = w.request(p);
    w.timeout();
    await new Promise(resolve => setImmediate(resolve));
    if (result) late.resolve(result); else late.reject(Error('offline'));
    assert.equal((await res).body, expected);
    await done;
  }
});
test('sin red el salto a Formosa recibe la misma portada sin otra redirección', async () => {
  const w = worker(), home = '<body data-reg="" data-sec="home">';
  w.answer = () => reply(home);
  await w.get('/es/');
  w.answer = down;
  for (const p of ['/es/', '/es/formosa/']) {
    const r = await w.request(p).res;
    assert.equal(r.status, 200);
    assert.equal(r.redirected, false);
    assert.equal(r.body, home);
  }
  assert.equal(await (await w.caches.open('rio-crecida-v1')).match('/es/formosa/'), undefined);
});
test('la navegación revalida el HTML aunque la caché HTTP aún lo considere vigente', async () => {
  const w = worker();
  w.answer = (_, opts) => reply(opts?.cache === 'no-cache' ? 'nuevo' : 'viejo');
  assert.equal(await w.get('/es/'), 'nuevo');
});
test('una portada de error con estado 200 no queda guardada como programa', async () => {
  const w = worker(), file = '/a/app.v1.js';
  w.answer = p => reply(p === '/es/' ? site('v1') : 'error');
  await w.get(file);
  await w.get('/es/');
  assert.equal(await (await w.caches.open('rio-crecida-v1')).match('/es/'), undefined);
  w.answer = () => reply('programa', { headers: new Headers({ 'content-type': 'text/javascript' }) });
  assert.equal(await w.get(file), 'programa');
});
test('no se reemplaza HTML con redirecciones, errores, otras clases ni otros tipos MIME', async () => {
  const w = worker();
  await w.get('/es/');
  for (const opts of [{ redirected: true }, { type: 'cors' }, { status: 201 }, { headers: new Headers({ 'content-type': 'text/htmlx' }) }, { headers: new Headers() }]) {
    w.answer = () => reply('otro', opts);
    assert.equal(await w.get('/es/'), 'otro');
    w.answer = down;
    assert.equal(await w.get('/es/'), '/es/');
  }
});
test('archivos primero en caché, sin guardar redirecciones', async () => {
  const w = worker();
  for (const p of ['/a/app.js', '/icon/192.png']) {
    w.answer = () => reply('otro', { redirected: true });
    await w.get(p);
    w.answer = () => reply('archivo', { headers: new Headers() });
    await w.get(p, { mode: 'cors' });
    w.answer = down;
    assert.equal(await w.get(p), 'archivo');
  }
  assert.equal(w.calls.length, 4);
});
test('se guardan primero la página y sus archivos, luego las pestañas locales una sola vez', async () => {
  const w = worker(), p = '/es/a/', files = ['/a/c.js', '/data/x', 'https://other.test/a/x'];
  const tabs = ['/es/', '/es/versiones/', '/en/versions/', '/en/', p, p + 'b/', '/es/b/', '/api/x', 'https://other.test/es/a/b/', p + 'c/'];
  let active = 0, max = 0;
  w.answer = async p => { max = Math.max(++active, max); await Promise.resolve(); active--; return p === files[0] ? fileReply(p) : reply(p); };
  await w.message(p, { files, tabs: [] });
  assert.deepEqual(w.calls, [p, '/a/c.js']);
  await Promise.all([w.message(p, { files, tabs }), w.message(p, { files, tabs })]);
  assert.deepEqual(w.calls, [p, '/a/c.js', '/es/', '/es/versiones/', p + 'b/', p + 'c/']);
  assert.equal(max, 1);
});
test('solo se confirma una zona completa, se reintentan las secciones fallidas', async () => {
  const w = worker(), p = '/es/a/', tabs = [p + 'a/', p + 'b/'], results = [];
  w.answer = x => x === tabs[0] ? down() : reply(x);
  await w.message(p, { tabs }, ok => results.push(ok));
  w.answer = x => reply(x);
  await w.message(p, { tabs }, ok => results.push(ok));
  assert.deepEqual(results, [false, true]);
  assert.deepEqual(w.calls, [p, ...tabs, tabs[0]]);
});
test('la migración omite páginas retiradas y continúa con las demás', async () => {
  const a = worker(), gone = [{ status: 404 }, { status: 410 }, { status: 0, type: 'opaqueredirect' },
    { redirected: true }, { status: 302 }];
  for (let i = 0; i <= gone.length; i++) await a.get('/es/' + i + '/');
  const b = worker('v2', a.caches);
  b.answer = (p, opts) => {
    const i = Number(p.split('/')[2]);
    if (i === 2 && opts.redirect !== 'manual') return down();
    return reply('nueva', gone[i]);
  };
  await b.activate();
  assert.deepEqual(await b.caches.keys(), ['rio-crecida-v2']);
  assert.deepEqual((await (await b.caches.open('rio-crecida-v2')).keys()).map(k => k.url), [url('/es/5/')]);
});
test('un error temporal o una versión distinta aplaza la migración cinco minutos', async () => {
  for (const answer of [down, ...[403, 408, 429, 500, 204].map(status => () => reply('error', { status })), () => reply('error', { headers: new Headers() }), () => reply(site('v1'))]) {
    const a = worker();
    await a.get('/es/');
    const b = worker('v2', a.caches);
    b.answer = answer;
    await b.activate();
    b.answer = p => reply(p);
    b.now = 299999;
    await b.get('/icon/x');
    assert.deepEqual(b.calls, ['/es/', '/icon/x']);
    assert.ok((await b.caches.keys()).includes('rio-crecida-v1'));
    b.now++;
    await b.get('/icon/x');
    assert.deepEqual(await b.caches.keys(), ['rio-crecida-v2']);
  }
});
test('la migración corrige también las navegaciones anteriores al reintento', async () => {
  const a = worker(), p = '/es/';
  await a.get(p);
  const b = worker('v2', a.caches);
  const serve = v => x => x.startsWith('/a/') ? fileReply(v) : reply(site(v));
  b.answer = serve('v1');
  await b.activate();
  for (const path of [p, '/en/']) await b.get(path);
  const late = Promise.withResolvers();
  b.answer = () => late.promise;
  const navigation = b.request(p);
  b.answer = serve('v2');
  b.now = 300000;
  await b.get('/icon/x');
  late.resolve(reply(site('v1')));
  await navigation.done;
  b.answer = down;
  for (const path of [p, '/en/']) assert.equal(await b.get(path), site('v2'));
  assert.deepEqual(await b.caches.keys(), ['rio-crecida-v2']);
  const active = worker();
  active.answer = serve('v2');
  await active.get(p);
  active.answer = down;
  assert.equal(await active.get(p), site('v2'));
  assert.equal(await active.get('/a/app.v2.js'), 'v2');
});

test('la primera portada prepara la raíz y sin ella se prefiere es, en y pt', async () => {
  const w = worker();
  await w.message('/es/', { tabs: ['/'] });
  w.answer = down;
  assert.equal(await w.get('/'), '/');
  const other = worker(), online = other.answer;
  for (const p of ['/pt/', '/en/', '/es/']) {
    other.answer = online;
    await other.get(p);
    other.answer = down;
    assert.equal(await other.get('/'), p);
  }
});

test('cambio sin red y con archivos incompletos, recuperación sin mezclar versiones', async () => {
  const a = worker(), p = '/es/a/';
  await a.caches.open('ajena');
  a.answer = x => x === p ? reply(site('v1')) : fileReply('v1');
  await a.get(p);
  const b = worker('v2', a.caches);
  b.answer = down;
  await b.activate();
  assert.ok(b.claimed);
  assert.equal(await b.get(p), site('v1'));
  assert.equal(await b.get('/a/app.v1.js'), 'v1');
  b.answer = x => x.endsWith('.js') ? down() : x === p ? reply(site('v2')) : fileReply('v2');
  b.now += 300000;
  await b.get('/icon/x');
  assert.equal((await b.caches.keys()).length, 3);
  b.answer = down;
  assert.equal(await b.get(p), site('v1'));
  b.answer = x => x === p ? reply(site('v2')) : fileReply('v2');
  b.now += 300000;
  await b.get('/icon/x');
  assert.deepEqual(await b.caches.keys(), ['ajena', 'rio-crecida-v2']);
  b.answer = down;
  assert.equal(await b.get(p), site('v2'));
  assert.equal(await b.get('/a/style.v2.css'), 'v2');
  assert.equal(await b.get('/a/app.v2.js'), 'v2');
});
test('60 páginas por versión y migración en línea de las últimas 40', async () => {
  const a = worker();
  await a.get('/icon/a');
  for (let i = 0; i < 62; i++) await a.get('/es/' + i + '/');
  const c = await a.caches.open('rio-crecida-v1');
  assert.equal((await c.keys()).length, 61);
  assert.equal(await c.match('/es/1/'), undefined);
  assert.ok(await c.match('/es/2/'));
  const b = worker('v2', a.caches);
  b.answer = p => p.startsWith('/es/') ? reply(site('v2')) : fileReply(p);
  await b.activate();
  assert.equal(b.calls.length, 42);
  assert.ok(b.calls.includes('/es/22/'));
  assert.ok(!b.calls.includes('/es/21/'));
  assert.deepEqual(await b.caches.keys(), ['rio-crecida-v2']);
});
test('otra fuente recién consultada no da por actualizado el nivel', () => {
  const el = { classList: { toggle(_, bad) { el.bad = bad; } } };
  const D = { regions: {}, checked: { weather: new Date().toISOString() } };
  const bar = vm.runInNewContext(app.slice(app.indexOf('function piePartes'), app.indexOf('const loadRG =')) + '\nbar', {
    D, R: null, SEC: 'compare', sel: [], bySlug: {}, stale: false, pre: false, $: s => s === '#chk' ? el : null, ago: () => 'ahora', f: (s, o) => o.k + ': ' + o.a, t: { level: 'Nivel', rain: 'Lluvia', lateNo: 'Sin verificar' }
  });
  bar();
  assert.equal(el.textContent, 'Nivel: Sin verificar · Lluvia: ahora');
  assert.equal(el.bad, true);
});
test('una respuesta atrasada no sustituye los datos más nuevos que ya se ven', async () => {
  const data = n => ({ regions: {}, checked: { levels: n } });
  let saved = data(2), latest = data(1);
  const run = vm.runInNewContext(`let D = JSON.parse(store.get()), stale;
    ${app.slice(app.indexOf('const stamp ='), app.indexOf('function bar()'))}
    ${app.slice(app.indexOf('const okD ='), app.indexOf('  render(); $$', app.indexOf('const okD =')))}
    }
    async () => { await loadData(); return [stamp(D), stale].join(); }`, {
    SEC: 'home', window: {}, loadRG() {}, wait() {}, fetch: async () => ({ ok: true, json: async () => latest }),
    store: { get: () => JSON.stringify(saved), set: (_, s) => { saved = JSON.parse(s); } }
  });
  assert.equal(await run(), '2,false');
  assert.deepEqual(saved, data(2));
  latest = data(3);
  assert.equal(await run(), '3,false');
  assert.deepEqual(saved, data(3));
});
test('registro seguro, al quedar libre, ahorro de datos y fallos silenciosos', async () => {
  const stored = new Map(), localStorage = { getItem: k => stored.get(k), setItem: (k, v) => stored.set(k, v) };
  class MessageChannel {
    port1 = { close() {} };
    port2 = { postMessage: data => this.port1.onmessage({ data }) };
  }
  async function run(protocol, hostname, saveData, fail, reg = 'a', script = '/a/app.js') {
    const calls = [], location = { protocol, hostname, origin, pathname: reg ? '/es/' + reg + '/' : '/es/' };
    let idle;
    const navigator = { connection: { saveData }, serviceWorker: {
      async register(p, o) { calls.push(p, o.scope); if (fail) down(); },
      ready: Promise.resolve({ active: { postMessage(m, ports) { calls.push(...m.files, ...m.tabs); ports?.[0].postMessage(true); } } })
    } };
    const document = { documentElement: { lang: 'es' }, body: { dataset: { reg } }, querySelector: () => ({ href: '/es/versiones/' }), querySelectorAll: s => s.startsWith('nav') ? [{ href: '/es/a/r/' }] :
      [{ src: origin + script }, { href: origin + '/a/s.css' }, { href: 'https://other.test/a/x' }] };
    await vm.runInNewContext(snippet + '\noffline()', { navigator, document, location, URL, localStorage, MessageChannel, window: { MessageChannel, requestIdleCallback(f) { idle = f; } } });
    assert.ok(calls.length <= 2);
    idle?.();
    return calls;
  }
  const base = ['/sw.js', '/', '/a/app.js', '/a/s.css', '/'];
  assert.deepEqual(await run('http:', 'test.local'), []);
  assert.deepEqual(await run('http:', 'localhost', true), base);
  assert.deepEqual(await run('https:', 'test.local', false), [...base, '/es/', '/es/versiones/', '/es/a/r/']);
  assert.deepEqual(await run('https:', 'test.local', false), base);
  assert.deepEqual(await run('https:', 'test.local', false, false, 'b'), [...base, '/es/', '/es/versiones/', '/es/a/r/']);
  assert.equal((await run('https:', 'test.local', false, false, 'a', '/a/app.v2.js')).at(-1), '/es/a/r/');
  assert.deepEqual(await run('https:', 'test.local', false, false, ''), [...base, '/es/', '/es/versiones/']);
  assert.deepEqual(await run('https:', 'test.local', false, true), base.slice(0, 2));
});
