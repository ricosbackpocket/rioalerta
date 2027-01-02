// Cloudflare Worker: sirve las páginas (dist/) y recoge datos.
import { run, next, due, emptyState, historyKey } from './collect.js';
import { head, headQuery, load, loadQuery, store, create, NOTIFY } from './state.js';
import { archivo, historial } from './archivo.js';
import { BY_SLUG, mide } from '../config/regions.js';
import { MED } from '../config/medidores.js';
import { changes } from './telegram.js';
import { connect, deliver, pending, queue, vencer, webhook } from './bot.js';
import { avisarAdmin } from './avisoadmin.js';
import { board, reply } from './board.js';
import { errores, reportCutoff } from './errores.js';
import { visitas } from './visitas.js';
import { mute } from './oficial.js';
import { SITE, ADMIN_PATH } from '../config/site.js';

const read = async (env, k) => { const r = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(k).first(); return r ? r.v : null; };
const save = (env, owner, k, v) => env.DB.prepare("INSERT INTO kv (k, v) SELECT ?1, ?2 FROM kv WHERE k = 'turno' AND v = ?3 ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, v, owner);

const routes = { '/data/rios.js': ['est:', 'ina', 'sat', 'ideam', 'sgb', 'sia'], '/data/oficial.js': ['of:', 'ifrc', 'ops', 'gob'] };
async function bundle(db, [prefix, ...names]) {
  const { results } = await db.prepare('SELECT k,v FROM kv WHERE k IN (' + names.map(() => '?').join() + ",'c:err')").bind(...names.map(n => prefix + n)).all();
  const rows = Object.fromEntries(results.map(x => [x.k, x.v])), min = Math.floor(Date.now() / 60000);
  // t: cuándo se armó esta respuesta. La página descarta una copia más vieja que la que ya tiene.
  return '{"t":' + Date.now() + ',' + names.map(n => '"' + n + '":' + (rows[prefix + n] || 'null')).join() + (prefix === 'of:' ? ',"mute":' + JSON.stringify(mute(JSON.parse(rows['c:err'] || '{}'), min)) : '') + '}';
}
export function makeIO(now, cap, tg = false) {
  let used = 0;
  return { now: () => now, remaining: () => cap - used, smnLimit: tg ? 15 : 20, max: tg ? Math.min(34, cap - 2) : cap, clock: () => Date.now(), fetch: async (url, o) => {
    for (let hop = 0; hop < 5; hop++) {
      if (used >= cap) throw new Error('límite de consultas'); used++;
      const r = await (o?.por || globalThis).fetch(url, { ...o, por: undefined, redirect: 'manual' }), to = [301, 302, 303, 307, 308].includes(r.status) && r.headers.get('location'); if (!to) return r;
      await r.body?.cancel(); url = new URL(to, url).href;
    }
    throw new Error('demasiadas redirecciones');
  } };
}
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === '/api/error') return errores(req, env).catch(() => reply({ err: 'server' }, 500));
    if (url.pathname === '/api/visita') return visitas(req, env).catch(() => reply({ err: 'server' }, 500));
    if (url.pathname.startsWith(`/api/${ADMIN_PATH}/`)) return import('./admin.js').then(m => m.admin(req, env, ctx)).catch(() => Response.json({ err: 'server' }, { status: 500, headers: { 'cache-control': 'no-store' } }));
    if (url.pathname.startsWith('/api/muro')) return board(req, env, ctx).catch(() => reply({ err: 'server' }, 500));
    if (url.pathname === '/api/telegram') return await webhook(req, env, SITE).catch(() => new Response('{}', { status: 500 })) || env.ASSETS.fetch(new Request(url.origin + '/-'));
    // Cloudflare guarda hasta 7 días las páginas ya vistas aunque se borren: la dirección vieja contesta como cualquier otra que no existe.
    if (/^\/admin(\/|$)/.test(url.pathname)) return env.ASSETS.fetch(new Request(url.origin + '/-'));
    const route = routes[url.pathname], slug = /^\/data\/niveles\/([a-z-]+)\.js$/.exec(url.pathname)?.[1];
    const zone = slug && BY_SLUG[slug]; // si no es una ciudad, puede ser un medidor suelto
    if (slug && (!(zone ? mide(zone) : Object.hasOwn(MED, slug)) || !['GET', 'HEAD'].includes(req.method))) return env.ASSETS.fetch(req);
    if (!slug && !route && url.pathname !== '/data/latest.js' && url.pathname !== '/data/latest.json') return env.ASSETS.fetch(req);
    const key = new Request(url.origin + (slug || route ? url.pathname : '/data/latest.js')), hit = await caches.default.match(key);
    const send = r => req.method === 'HEAD' ? new Response(null, r) : r;
    if (hit) return send(hit);
    let body = null; try { body = slug ? await historial(env.DB, slug, Date.now()) : route ? await bundle(env.DB, route) : await read(env, 'latest'); } catch { /* base sin responder */ }
    // Sin base responde 503: la página usa lo último que guardó el teléfono o, si no hay nada, /data/snapshot.json.
    if (!body) return send(new Response('{}', { status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }));
    const res = new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=0, s-maxage=' + (slug ? 3600 : route ? 300 : 60) + ', stale-while-revalidate=60, stale-if-error=86400' } });
    ctx.waitUntil(caches.default.put(key, res.clone()));
    return send(res);
  },
  async scheduled(ev, env) {
    const now = new Date(ev.scheduledTime), line = ev.line || 'A';
    // Avisos de error y mensajes del muro (con sus denuncias): a la gente se le dice "hasta 90 días" y esto corre una vez por día, así que borra a los 89.
    // También los bloqueos vencidos, que copian parte de un mensaje.
    // Una sola línea, en el primer minuto del día UTC (la hora de la corrida trae segundos) y fuera del lote. Si falla, la recolección sigue igual y se intenta al otro día.
    const purge = line === 'A' && ev.scheduledTime % 864e5 < 6e4;
    if (purge) try {
      const corte = reportCutoff(ev.scheduledTime) + 864e5;
      await env.DB.batch([...['errores', 'posts'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE at < ?`).bind(corte)), env.DB.prepare('DELETE FROM bloqueos WHERE until < ?').bind(ev.scheduledTime)]);
    } catch (e) { console.error('limpieza:', e.message); }
    const wait = env.wait || (ms => new Promise(ok => setTimeout(ok, ms)));
    let adminCost = 0;
    if (line === 'B') {
      let open = true;
      if (env.TELEGRAM_BOT_TOKEN) {
        adminCost = 1;
        const io = { now: () => now, clock: Date.now, fetch: (url, o) => fetch(url, { ...o, redirect: 'manual' }) };
        // Si la lectura llega tarde, queda para el próximo minuto. Una vez enviado, debe poder marcar aun con un reintento.
        avisarAdmin(io, env, () => {
          if (!open) return false;
          adminCost = 4;
          return true;
        }).then(n => { adminCost = n; }).catch(() => {});
      }
      await wait(20000);
      open = false;
    }
    // Seis minutos cubren las consultas de detalles, de a cuatro y con tope de 20 s.
    const owner = Date.now() + ':' + crypto.randomUUID();
    // Todo lo que hay que leer va en el mismo viaje: el turno, la conexión del bot y las partes de la tarea que toca en este minuto.
    const plan = due(now, line);
    let retries = 0, turn, tgRow, top, row;
    for (;;) {
      [turn, tgRow, top, row] = (await env.DB.batch([
        env.DB.prepare("INSERT INTO kv (k, v) VALUES ('turno', ?1) ON CONFLICT(k) DO UPDATE SET v = ?1 WHERE CAST(v AS INTEGER) < ?2 RETURNING v").bind(owner, Date.now() - 36e4),
        env.DB.prepare("SELECT v FROM kv WHERE k = 'tg' AND EXISTS (SELECT 1 FROM kv WHERE k = 'turno' AND v = ?1)").bind(owner), headQuery(env.DB, owner), ...plan ? [loadQuery(env.DB, owner, plan, historyKey(plan))] : [],
      ])).map(r => r.results[0]);
      if (turn) break;
      if (retries++ === 8) return;
      await wait(5000);
    }
    let done = {};
    // El plan gratuito permite 50 consultas por corrida, entre internet y D1 (cada batch cuenta como una; cada redirección, como otra).
    // D1, reintentos, servicios llamados desde A, limpieza y avisos.
    const tg = !!env.TELEGRAM_BOT_TOKEN, cap = (tg ? 41 : 46) - retries - !!env.B - (line === 'A' && !!env.C) - purge - adminCost;
    const io = makeIO(now, cap, tg);
    // La tabla de Prefectura la lee otro Worker, en San Pablo (src/pna.js). Cuenta como una consulta.
    if (env.PNA) io.prefectura = async () => { const r = await io.fetch('https://pna/', { por: env.PNA }); if (!r.ok) throw new Error(await r.text()); return r.json(); };
    try {
      const bot = await connect(io, env, tgRow ?? null).catch(() => undefined);
      try { done = await collect(env, io, owner, bot, head(top), { plan, row, line }) || {}; }
      finally { if (bot) await deliver(io, env, SITE, io.remaining(), done.rows).catch(() => console.error('Telegram: no se pudieron repartir los avisos')); }
    } finally { if (!done.free) await env.DB.prepare("DELETE FROM kv WHERE k = 'turno' AND v IN (?1, ?1 || ':r')").bind(owner).run(); }
  },
};
// bot: nombre de usuario del bot; null si no hay, undefined si todavía no se pudo conectar (la página sigue como estaba).
// Devuelve los avisos por repartir (rows) y si ya soltó el turno (free).
async function collect(env, io, owner, bot, stored, { plan, row, line }) {
    const now = io.now(), st = stored || emptyState(), task = next(now, st, line); if (!task) return;
    const key = historyKey(task), { seen, mem, was } = stored ? load(st, task, task === plan ? row : await loadQuery(env.DB, owner, task, key).first()) : {};
    const before = env.TELEGRAM_BOT_TOKEN && stored && NOTIFY.has(task) && { checked: { ...st.checked }, regions: Object.fromEntries(Object.entries(st.regions).map(([k, r]) => [k, { lv: r.lv && { ...r.lv } }])), alerts: [...st.alerts], news: [...st.news], roads: st.roads && { list: [...st.roads.list || []] } };
    const kept = await run(task, io, st, JSON.parse(seen || '{}'));
    if (bot) st.bot = bot; else if (bot === null) delete st.bot;
    const writes = [...stored ? [] : [create(env.DB, owner)], store(env.DB, owner, st, task, was)];
    // Los avisos se anotan aunque el bot no esté conectado en este momento: salen cuando vuelva, si no vencieron.
    if (before) {
      const { list, mem: after } = changes(before, st, +now, JSON.parse(mem || '{}')), m = JSON.stringify(after);
      if (m !== mem) writes.push(save(env, owner, 'tgMem', m));
      if (list.some(p => p.paso)) writes.push(vencer(env.DB, list, 'turno', owner));
      if (list.length) writes.push(...queue(env.DB, owner, list, +now));
    }
    if (key) { const h = JSON.stringify(kept); if (h !== seen) writes.push(save(env, owner, key, h)); }
    // En el mismo viaje: lo pendiente del bot y soltar el turno o, si queda algo por repartir, marcarlo como guardado (:r).
    // Si falla el archivo o el bot, guardar igual el estado y los avisos. Si solo se perdió la respuesta, el turno ya cambió.
    const archive = (task === 'calc' || task === 'ina') && !st.errors[task];
    let out;
    try {
      out = await env.DB.batch([...writes, ...archive ? archivo(env.DB, owner, now) : [],
        ...bot ? [env.DB.prepare("UPDATE kv SET v = v || ':r' WHERE k = 'turno' AND v = ?1 AND EXISTS (SELECT 1 FROM tg_to)").bind(owner), ...pending(env.DB, +now)] : [],
        env.DB.prepare("DELETE FROM kv WHERE k = 'turno' AND v = ?1 RETURNING k").bind(owner)]);
    } catch (e) { if (!bot && !archive) throw e; await env.DB.batch(writes); return { rows: [] }; }
    return { rows: bot ? out.at(-2).results : [], free: out.at(-1).results.length > 0 };
}
