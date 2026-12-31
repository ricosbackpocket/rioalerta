const prefix = 'rio-crecida-', version = '%VER%', name = prefix + version, origin = self.location.origin;
const page = p => p === '/' || /^\/(es|en|pt|ko)\//.test(p);
// Las grillas se descargan solo al pedir la estimación. No guardar copias por zona y versión.
const grilla = p => /^\/a\/agua-[^/]+\.txt$/.test(p);
const asset = p => /^\/(a|icon)\//.test(p) && !grilla(p);
const valid = r => r.status === 200 && r.type === 'basic' && !r.redirected;
const html = r => valid(r) && /^text\/html(?:\s*;|$)/i.test(r.headers.get('content-type') || '');
const ignore = () => {};
const old = async () => (await caches.keys()).reverse().filter(k => k.startsWith(prefix) && k !== name);
const current = () => caches.open(name);
async function lookup(paths) {
  const list = [await current(), ...await Promise.all((await old()).map(k => caches.open(k)))];
  for (const p of paths) for (const c of list) {
    const hit = await c.match(p);
    if (hit) return hit;
  }
}
const pages = async c => (await c.keys()).map(k => new URL(k.url)).filter(u => u.origin === origin && page(u.pathname)).map(u => u.pathname);
const pending = new Map();
async function ensure(c, p) {
  if (grilla(new URL(p, origin).pathname)) return;
  if (await c.match(p)) return;
  if (!pending.has(p)) pending.set(p, (async () => {
    const r = await fetch(p, { redirect: 'error' });
    if (!valid(r) || html(r)) throw Error(p);
    await c.put(p, r);
  })().finally(() => pending.delete(p)));
  return pending.get(p);
}

// No se publica una copia hasta tener los archivos que pide ese HTML, incluso durante un despliegue.
let writes = Promise.resolve();
async function pageFiles(r) {
  const files = [];
  for (const m of (await r.clone().text()).matchAll(/\b(?:src|href)=["'](\/a\/[^"']+)["']/gi)) {
    const u = new URL(m[1], origin);
    if (u.origin !== origin || !u.pathname.startsWith('/a/')) throw Error(u.pathname);
    files.push(u.pathname + u.search);
  }
  return files;
}
const matchesVersion = (file, v) => new URL(file, origin).pathname.includes('.' + v + '.');
let previous = [];
async function save(p, r, extra = [], migrating = false) {
  if (!html(r)) throw Error(p);
  const c = await current(), files = await pageFiles(r);
  if (migrating && !files.every(f => matchesVersion(f, version))) throw Error(p);
  for (const file of new Set([...extra, ...files])) await ensure(c, file);
  // Se serializa el recorte porque varias pestañas pueden escribir a la vez.
  const job = writes.then(async () => {
    // Una respuesta tardía no debe deshacer la migración, pero el servidor puede ir por delante.
    if ((migration || clean) && previous.some(v => files.some(f => matchesVersion(f, v)))) return;
    await c.put(p, r);
    const keys = await pages(c);
    for (const key of keys.slice(0, -60)) await c.delete(key);
  });
  writes = job.catch(ignore);
  return job;
}
async function refresh(p, files, migrating) {
  // Con redirect: 'error' no se distingue una página trasladada de una caída de red.
  const r = await fetch(p, { cache: 'no-cache', redirect: 'manual' });
  if (migrating && (r.status === 404 || r.status === 410 || r.redirected || r.type === 'opaqueredirect' ||
    [301, 302, 303, 307, 308].includes(r.status))) {
    await (await current()).delete(p);
    return;
  }
  await save(p, r, files, migrating);
}
let migration, clean = false, retryAt = 0;
async function renew() {
  const names = await old();
  if (names.length) {
    previous = names.map(k => k.slice(prefix.length));
    const paths = new Set();
    for (const k of names) for (const p of (await pages(await caches.open(k))).reverse()) paths.add(p);
    const c = await current();
    // Durante un reintento puede haber HTML anterior incluso en rutas nuevas.
    const pendingPages = new Set([...paths].slice(0, 40).reverse());
    for (const p of await pages(c)) {
      const hit = await c.match(p);
      if (hit && (await pageFiles(hit)).every(f => matchesVersion(f, version))) pendingPages.delete(p);
      else pendingPages.add(p);
    }
    for (const p of pendingPages) await refresh(p, [], true);
    for (const k of names) await caches.delete(k);
  }
  clean = true;
}
function retry() {
  if (!clean && Date.now() >= retryAt) return migration ??= renew()
    .catch(() => { retryAt = Date.now() + 300000; }).finally(() => { migration = null; });
}
// Las URL inmutables permiten claim desde la primera visita. Sin skipWaiting:
// una pestaña anterior todavía puede pedir sus rutas al abrir el mapa.
self.addEventListener('activate', e => {
  // Una conexión lenta no debe bloquear la primera navegación durante toda la migración.
  let timer;
  const limit = new Promise(resolve => { timer = setTimeout(resolve, 4000); });
  e.waitUntil(Promise.all([self.clients.claim(), Promise.race([retry(), limit]).finally(() => clearTimeout(timer))]));
});

async function navigate(e, p) {
  const net = fetch(e.request, { cache: 'no-cache' });
  let timer;
  e.waitUntil(net.then(r => {
    clearTimeout(timer);
    if (html(r)) return save(p, r.clone());
  }, () => clearTimeout(timer)).catch(ignore));
  const response = net.catch(ignore);
  let r = await Promise.race([response, new Promise(resolve => { timer = setTimeout(() => resolve(null), 4000); })]);
  if (r === null) {
    const hit = await lookup([p]).catch(ignore);
    if (hit) return hit;
    r = await response;
  }
  if (r && r.status < 500) return r;
  const [, lang, zone] = p.split('/'), paths = new Set([p]);
  if (p === '/') for (const home of ['/es/', '/en/', '/pt/']) paths.add(home);
  if (zone) paths.add('/' + lang + '/' + zone + '/');
  if (lang) paths.add('/' + lang + '/');
  return await lookup(paths).catch(ignore) || net;
}
async function staticFile(e, key) {
  const hit = await lookup([key]).catch(ignore);
  if (hit) return hit;
  const r = await fetch(e.request);
  if (valid(r) && !html(r)) await current().then(c => c.put(key, r.clone())).catch(ignore);
  return r;
}
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url), p = u.pathname;
  if (q.method !== 'GET' || u.origin !== origin) return;
  if (asset(p)) e.respondWith(staticFile(e, p + u.search));
  else if (q.mode === 'navigate' && page(p)) e.respondWith(navigate(e, p));
  else return;
  e.waitUntil(Promise.resolve(retry()));
});

let queue = Promise.resolve();
async function prepare({ path, files, tabs }) {
  const c = await current();
  if (!await c.match(path)) await refresh(path, files);
  else for (const file of files) await ensure(c, file);
  let complete = true;
  for (const p of tabs) if (!await c.match(p)) {
    try { await refresh(p); } catch { complete = false; }
  }
  return complete;
}
self.addEventListener('message', e => {
  if (!e.source?.url) return;
  const d = e.data, u = new URL(e.source.url);
  if (d?.type !== 'offline' || u.origin !== origin || !page(u.pathname)) return;
  const local = list => (Array.isArray(list) ? list : []).map(s => new URL(s, origin)).filter(x => x.origin === origin);
  const zone = u.pathname.match(/^\/(?:es|en|pt|ko)\/[^/]+\//)?.[0], home = u.pathname.match(/^\/(?:es|en|pt|ko)\//)?.[0];
  const files = local(d.files).filter(x => x.pathname.startsWith('/a/')).map(x => x.pathname + x.search);
  const tabs = local(d.tabs).filter(x => x.pathname === '/' || x.pathname === home || zone && x.pathname.startsWith(zone) || home && x.pathname.startsWith(home + 'vers')).map(x => x.pathname);
  e.waitUntil(queue = queue.then(() => prepare({ path: u.pathname, files, tabs }))
    .then(ok => e.ports?.[0]?.postMessage(ok), () => e.ports?.[0]?.postMessage(false)).catch(ignore));
});
