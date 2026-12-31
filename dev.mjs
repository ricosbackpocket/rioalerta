// Vista previa en esta computadora: corre el mismo Worker que Cloudflare, con SQLite en lugar de D1.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { resolve, relative, extname, sep, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
process.chdir(import.meta.dirname);
const { default: worker } = await import('./src/worker.js');
const { archivo } = await import('./src/archivo.js');
const { rotation, run, emptyState, historyKey } = await import('./src/collect.js');
const PORT = process.env.PORT || 4173, root = resolve(process.env.DIST || 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
mkdirSync('.data', { recursive: true });
const sql = new DatabaseSync('.data/dev.sqlite'); sql.exec(readFileSync('schema.sql', 'utf8'));
export const DB = { prepare: q => { const s = sql.prepare(q), api = a => ({ bind: (...v) => api(v), first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), run: async () => /^\s*SELECT|RETURNING/.test(q) ? { results: s.all(...a) } : { meta: { changes: Number(s.run(...a).changes) } } }); return api([]); } };
DB.batch = async l => { const o = []; sql.exec('BEGIN'); try { for (const s of l) o.push(await s.run()); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; } return o; }; // todo o nada, como D1
globalThis.caches = { default: { match: async () => undefined, put: async () => {}, delete: async () => true } };
const ASSETS = { fetch: async req => {
  const p = decodeURIComponent(new URL(req.url).pathname), red = Object.fromEntries(readFileSync(join(root, '_redirects'), 'utf8').trim().split('\n').map(l => l.split(' '))), go = l => new Response(null, { status: 302, headers: { location: l } });
  if (p.startsWith('/kr/')) return go('/ko/' + p.slice(4));
  if (red[p.replace(/\/$/, '')]) return go(red[p.replace(/\/$/, '')]);
  let f = resolve(root, '.' + p); if (f !== root && !f.startsWith(root + sep)) return new Response('', { status: 403 });
  if (existsSync(f) && statSync(f).isDirectory()) { if (!p.endsWith('/')) return go(p + '/'); f = resolve(f, 'index.html'); }
  if (!existsSync(f) || relative(root, f).startsWith('_')) return new Response(readFileSync(join(root, '404.html')), { status: 404, headers: { 'content-type': TYPES['.html'] } });
  return new Response(readFileSync(f), { headers: { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' } });
} };
// La clave de abajo solo sirve en esta computadora; la real se carga como secreto en Cloudflare.
const env = { wait: () => {}, DB, ASSETS, ADMIN_KEY: 'solo-para-pruebas-locales', SITE: `http://localhost:${PORT}` }, ctx = { waitUntil: p => p?.catch?.(() => {}) };
const kv = async k => (await DB.prepare('SELECT v FROM kv WHERE k = ?').bind(k).first())?.v;
const tick = async t => { for (const line of ['A', 'B']) await worker.scheduled({ scheduledTime: t, line }, env); const v = await kv('latest'); if (v) writeFileSync('.data/latest.json', v); };
createServer(async (q, s) => {
  try {
    const body = q.method === 'POST' ? await new Promise(ok => { const c = []; q.on('data', d => c.push(d)).on('end', () => ok(Buffer.concat(c))); }) : undefined;
    const r = await worker.fetch(new Request(`http://${q.headers.host}${q.url}`, { method: q.method, headers: { ...q.headers, 'cf-connecting-ip': q.socket.remoteAddress }, body }), env, ctx);
    s.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { console.error(e); s.writeHead(500).end(); }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}/es/`));
// Al arrancar corre todas las tareas una vez; después, dos por minuto como en Cloudflare.
{
  const st = JSON.parse(await kv('latest') || 'null') || emptyState(), save = (k, v) => DB.prepare('INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = ?2').bind(k, JSON.stringify(v));
  for (const n of ['levels', 'roads', 'dmh', 'dmh', 'dmh', 'weather', 'alertsSmn', 'alertsSmn', 'alertsWmo', 'news', 'news2', 'quakes', 'gdacs', 'ina', 'details', 'flow', 'dry', 'calc', 'social']) for (const d of rotation(n, new Date())) {
    const io = { fetch, now: () => d };
    const key = historyKey(n), history = key ? JSON.parse(await kv(key) || '{}') : {};
    const kept = await run(n, io, st, history);
    if (key) await save(key, kept).run();
    const latest = save('latest', st);
    if ((n === 'ina' || n === 'calc') && !st.errors[n]) {
      await DB.batch([DB.prepare("INSERT OR IGNORE INTO kv VALUES ('turno','dev')"), latest, ...archivo(DB, 'dev', d),
        DB.prepare("DELETE FROM kv WHERE k='turno' AND v='dev'")]);
    } else await latest.run();
  }
  writeFileSync('.data/latest.json', JSON.stringify(st));
}
const st = JSON.parse(await kv('latest')); console.log('listo', JSON.stringify(st.errors), st.partial || '', st.inaPart || '');
setInterval(() => tick(Date.now()).catch(e => console.error(e)), 60000);
