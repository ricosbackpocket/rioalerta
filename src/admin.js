import { conexion, filtro, normal, palabras, red, refresh, validWord, firstPage, HOURS, readWrite, reply, shown, zone } from './board.js';
import { reportCutoff } from './errores.js';
import { diaVisita } from './visitas.js';
import { hex } from './bot.js';
import { ADMIN_PATH } from '../config/site.js';

const API = `/api/${ADMIN_PATH}/`;
const digest = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
async function matches(token, key) {
  let password;
  try { password = decodeURIComponent(token); } catch { return false; }
  const [a, b] = await Promise.all([digest(password), digest(key)]);
  if (crypto.subtle.timingSafeEqual) return crypto.subtle.timingSafeEqual(a, b);
  // Node sin la extensión de Workers: recorrer siempre los 32 bytes.
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < 32; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const invalid = (err = 'server') => reply({ err }, 422), missing = () => reply({ err: 'missing' }, 404);
const success = () => reply({ ok: true });
const save = (db, k, v) => db.prepare('INSERT INTO kv (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, v).run();
const states = {
  todos: '1', visibles: 'hidden=0 AND at>?1', denunciados: 'reports>0 AND hidden=0 AND ok=0 AND at>?1',
  ocultos: 'hidden<>0', vencidos: 'hidden=0 AND at<=?1'
};

const activos = async (db, now) => (await db.prepare('SELECT id, at, until, reg, txt FROM avisos WHERE until > ? ORDER BY at DESC, rowid DESC').bind(now).all()).results;
async function resumen(db, now) {
  const horas = await shown(db);
  const { cerrado, raw, suscriptos, diaBot, desde, ...counts } = await db.prepare(`SELECT
    count(*) total, count(*) FILTER (WHERE at>?2) dia, count(*) FILTER (WHERE ${states.visibles}) visibles,
    count(*) FILTER (WHERE ${states.ocultos}) ocultos, count(*) FILTER (WHERE ${states.denunciados}) denunciados,
    (SELECT count(DISTINCT chat) FROM tg_subs) suscriptos,
    (SELECT json_extract(v,'$.at') FROM kv WHERE k='adminTg') desde,
    (SELECT v FROM kv WHERE k='tgDia') diaBot, (SELECT v FROM kv WHERE k='filtro') raw,
    (SELECT v FROM kv WHERE k='muroCerrado') cerrado FROM posts`).bind(now - horas * 36e5, now - 864e5).first();
  let hoy = 0;
  try { hoy = Number(JSON.parse(diaBot)?.[new Date(now).toISOString().slice(0, 10)]) || 0; } catch {}
  const { results: bloqueos } = await db.prepare('SELECT red, at, until, nota FROM bloqueos WHERE until>? ORDER BY at DESC, rowid DESC').bind(now).all();
  let erroresNuevos = 0;
  try { erroresNuevos = (await db.prepare('SELECT count(*) n FROM errores WHERE visto=0 AND at>=?').bind(reportCutoff(now)).first()).n; }
  catch (e) { if (!/no such table: (main\.)?errores/i.test(e.message)) throw e; }
  let visitas = [];
  try {
    visitas = (await db.prepare('SELECT dia, pais, veces, personas, nuevas FROM visitas WHERE dia BETWEEN ? AND ? ORDER BY dia DESC, pais')
      .bind(diaVisita(now - 13 * 864e5), diaVisita(now)).all()).results;
  } catch (e) { if (!/no such table: (main\.)?visitas\b/i.test(e.message)) throw e; }
  return reply({ horas, cerrado: cerrado === '1', ...counts, erroresNuevos, visitas, telegram: { desde }, bot: { suscriptos, hoy }, palabras: palabras(filtro(raw)), bloqueos, avisos: await activos(db, now) });
}

async function telegram(db, accion, now) {
  if (accion === 'quitar') {
    await db.prepare("DELETE FROM kv WHERE k IN ('adminTg','adminTgLink')").run();
    return success();
  }
  if (accion !== 'enlazar') return invalid();
  const tg = JSON.parse((await db.prepare("SELECT v FROM kv WHERE k='tg'").first())?.v ?? 'null');
  if (!tg?.ready || !tg.user) return reply({ err: 'bot' }, 409);
  const code = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''), hasta = now + 6e5;
  await save(db, 'adminTgLink', JSON.stringify({ hash: await hex(code), hasta }));
  return reply({ ok: true, url: `https://t.me/${tg.user}?start=adm_${code}`, hasta });
}

function previous(params) {
  const antes = params.get('antes'), cursor = antes?.match(/^(\d+)_(.+)$/);
  if (antes === null) return [];
  return cursor && Number.isSafeInteger(+cursor[1]) && uuid.test(cursor[2]) ? [+cursor[1], cursor[2]] : null;
}
async function errores(db, now, params) {
  const estado = params.get('estado') ?? 'nuevos', cursor = previous(params);
  if (!['nuevos', 'todos'].includes(estado) || !cursor) return invalid();
  const where = estado === 'nuevos' ? 'visto=0' : '1';
  const stmt = db.prepare(`SELECT id, at, reg, sec, tema, txt, lang, ip, city, country, visto FROM errores
    WHERE at>=? AND ${where}${cursor.length ? ' AND (at,id)<(?,?)' : ''} ORDER BY at DESC, id DESC LIMIT 51`);
  const { results } = await stmt.bind(reportCutoff(now), ...cursor).all();
  const more = results.length > 50, last = results[49];
  return reply({ errores: results.slice(0, 50), more, next: more ? last.at + '_' + last.id : null });
}

async function mensajes(db, now, params) {
  const estado = params.get('estado') ?? 'todos', zona = params.get('zona') || '', q = params.get('q') || '';
  const cursor = previous(params);
  if (!Object.hasOwn(states, estado) || (zona && !zone(zona)) || [...q].length > 60 || !cursor) return invalid();
  const args = [now - await shown(db) * 36e5], where = [states[estado]];
  if (zona) { where.push('reg=?'); args.push(zona); }
  if (cursor.length) { where.push('(at,id)<(?,?)'); args.push(...cursor); }
  if (q && red(q)) { where.push('ip=?'); args.push(q); }
  else if (q) {
    const folded = q.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    const fields = ['name', 'place', 'txt'].map(col => 'instr(lower(' + col + '), lower(?)) > 0');
    args.push(q, q, q);
    if (folded) { fields.push('instr(k, ?) > 0'); args.push(folded); }
    where.push('(' + fields.join(' OR ') + ')');
  }
  const { results } = await db.prepare(`SELECT id, at, reg, name, place, txt, page_lang lang, ip, country, region, city, isp, reports, ok,
    CASE WHEN hidden=2 THEN 'admin' WHEN hidden=1 THEN 'denuncias' WHEN at<=?1 THEN 'vencido' ELSE 'visible' END estado
    FROM posts WHERE ${where.join(' AND ')} ORDER BY at DESC, id DESC LIMIT 51`).bind(...args).all();
  const page = results.slice(0, 50), last = page.at(-1);
  const networks = page.map(r => red(r.ip)), nets = [...new Set(networks.filter(Boolean))];
  const blocked = new Set(nets.length ? (await db.prepare('SELECT red FROM bloqueos WHERE until>? AND red IN (SELECT value FROM json_each(?))')
    .bind(now, JSON.stringify(nets)).all()).results.map(r => r.red) : []);
  return reply({ mensajes: page.map((r, i) => ({ ...r, bloqueado: blocked.has(networks[i]) })), sigue: results.length > 50 ? last.at + '_' + last.id : null });
}

const validIds = ids => Array.isArray(ids) && ids.length > 0 && ids.length <= 50 && ids.every(id => typeof id === 'string' && uuid.test(id));
async function revisar(db, { ids, accion }) {
  if (!validIds(ids) || !['visto', 'nuevo', 'borrar'].includes(accion)) return invalid();
  const visto = accion === 'visto' ? 1 : 0;
  const action = accion === 'borrar' ? 'DELETE FROM errores WHERE' : `UPDATE errores SET visto=${visto} WHERE visto<>${visto} AND`;
  const { results } = await db.prepare(`${action} id IN (SELECT value FROM json_each(?)) RETURNING id`).bind(JSON.stringify(ids)).all();
  return reply({ n: results.length });
}

async function moderar(db, ctx, origin, { ids, accion }) {
  const actions = { ocultar: 'UPDATE posts SET hidden=2, ok=0', mostrar: 'UPDATE posts SET hidden=0, ok=1', borrar: 'DELETE FROM posts' };
  if (!validIds(ids) || typeof accion !== 'string' || !Object.hasOwn(actions, accion)) return invalid();
  // El disparador borra también las denuncias en la misma operación.
  const { results } = await db.prepare(`${actions[accion]} WHERE id IN (SELECT value FROM json_each(?)) RETURNING reg`).bind(JSON.stringify(ids)).all();
  if (!results.length) return missing();
  refresh(ctx, origin, results.map(r => r.reg));
  return reply({ ok: true, n: results.length });
}

async function cambiarPalabra(db, { lista, palabra, activa }) {
  const w = typeof palabra === 'string' ? palabra.trim() : '';
  if (!['word', 'money'].includes(lista) || typeof activa !== 'boolean' || !validWord(w)) return invalid('word');
  const f = filtro((await db.prepare("SELECT v FROM kv WHERE k='filtro'").first())?.v), l = f[lista];
  const key = normal(w), other = x => normal(x) !== key;
  const base = palabras(f)[lista].find(x => !x.propia && !other(x.w));
  if (base) {
    l.quitar = l.quitar.filter(other);
    if (!activa) l.quitar.push(base.w);
  } else if (!activa) l.sumar = l.sumar.filter(other);
  else if (l.sumar.every(other)) {
    if (l.sumar.length >= 200) return invalid('word');
    l.sumar.push(w);
  }
  await save(db, 'filtro', JSON.stringify(f));
  return success();
}

async function bloquear(db, now, { red: net, post, dias }) {
  if (dias === 0) {
    if (!net || typeof net !== 'string' || red(net.replace(/\/64$/, '')) !== net) return invalid();
    await db.prepare('DELETE FROM bloqueos WHERE red=?').bind(net).run();
  } else {
    if (![1, 7, 30].includes(dias) || typeof post !== 'string' || !uuid.test(post)) return invalid();
    const row = await db.prepare('SELECT at, ip, name, txt FROM posts WHERE id=?').bind(post).first();
    if (!row) return missing();
    const network = red(row.ip), hasta = now + dias * 864e5; if (!network) return invalid();
    await db.prepare('DELETE FROM bloqueos WHERE until<=?').bind(now).run(); // la nota copia parte del mensaje: no guardarla de más
    // El mensaje se borra a los 89 días: si el bloqueo dura más, va sin esa copia.
    await db.prepare('INSERT OR REPLACE INTO bloqueos (red, at, until, nota) VALUES (?,?,?,?)')
      .bind(network, now, hasta, hasta < row.at + 89 * 864e5 ? [...(row.name + ': ' + row.txt)].slice(0, 80).join('') : '').run();
  }
  return success();
}

export async function admin(req, env, ctx, now = Date.now()) {
  const { ADMIN_KEY: key, DB: db } = env, url = new URL(req.url);
  if (typeof key !== 'string' || [...key].length < 12) return reply({ err: 'off' }, 503);
  const path = url.pathname.startsWith(API) ? url.pathname.slice(API.length) : '', del = path.match(/^avisos\/([0-9a-f-]{36})\/borrar$/), plazo = path === 'plazo';
  if (!del && !plazo && !['avisos', 'resumen', 'telegram', 'mensajes', 'errores', 'palabras', 'cerrado', 'bloqueos'].includes(path)) return reply({ err: 'missing' }, 404);
  const write = req.method === 'POST';
  if (write ? path === 'resumen' : req.method !== 'GET' || !['avisos', 'resumen', 'mensajes', 'errores'].includes(path)) return reply({ err: 'server' }, 405);
  const body = write && await readWrite(req); if (body instanceof Response) return body;
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply({ err: 'auth' }, 401);
  const ip = conexion(req);
  await db.prepare('DELETE FROM admin_attempts WHERE at < ?').bind(now - 864e5).run();
  // Reservar antes de comparar para que ni las peticiones simultáneas superen el límite.
  // Con 100 fallos incluso una IP nueva debe esperar, salvo la última que entró con la clave (kv adminRed, 30 días):
  // así nadie puede dejar afuera al administrador equivocándose a propósito. La ventana móvil libera un lugar
  // al vencer el fallo más antiguo; los rechazos no prolongan el bloqueo y los aciertos no cuentan.
  const attempt = await db.prepare(`INSERT INTO admin_attempts (ip, at) SELECT ?1, ?2
    WHERE NOT EXISTS (SELECT 1 FROM admin_attempts WHERE ip = ?1 AND at > ?3 LIMIT 1 OFFSET 9)
      AND (NOT EXISTS (SELECT 1 FROM admin_attempts WHERE at > ?3 LIMIT 1 OFFSET 99)
        OR EXISTS (SELECT 1 FROM kv WHERE k = 'adminRed' AND v ->> '$.ip' = ?1 AND v ->> '$.at' > ?2 - 30 * 864e5)) RETURNING id`)
    .bind(ip, now, now - 36e5).first();
  if (!attempt) return reply({ err: 'fast' }, 429);
  if (!await matches(token, key)) return reply({ err: 'auth' }, 401);
  // Se anota una vez por día o si cambió la conexión.
  await db.batch([db.prepare('DELETE FROM admin_attempts WHERE id = ?').bind(attempt.id), db.prepare(`INSERT INTO kv (k, v) SELECT 'adminRed', json_object('ip', ?1, 'at', ?2) WHERE ?1 <> ''
    ON CONFLICT (k) DO UPDATE SET v = excluded.v WHERE kv.v ->> '$.ip' IS NOT ?1 OR kv.v ->> '$.at' < ?2 - 864e5`).bind(ip, now)]);

  if (path === 'resumen') return resumen(db, now);
  if (path === 'telegram') return telegram(db, body?.accion, now);
  if (path === 'errores') return write ? revisar(db, body ?? {}) : errores(db, now, url.searchParams);
  if (path === 'mensajes') return write ? moderar(db, ctx, url.origin, body ?? {}) : mensajes(db, now, url.searchParams);
  if (path === 'palabras') return cambiarPalabra(db, body ?? {});
  if (path === 'bloqueos') return bloquear(db, now, body ?? {});
  if (path === 'cerrado') {
    if (typeof body?.cerrado !== 'boolean') return invalid();
    await save(db, 'muroCerrado', body.cerrado ? '1' : '0');
    // Priorizar las zonas con actividad reciente. Las demás vencen en un minuto.
    const { results } = await db.prepare('SELECT reg FROM posts GROUP BY reg ORDER BY max(at) DESC LIMIT 40').all();
    refresh(ctx, url.origin, results.map(r => r.reg));
    return success();
  }
  if (!write) {
    return reply({ avisos: await activos(db, now), horas: await shown(db) });
  }
  if (plazo) {
    // Vale para todos los mensajes, también los ya publicados: nada se borra, solo cambia lo que se muestra.
    if (!HOURS.includes(body?.horas)) return reply({ err: 'hours' }, 422);
    await db.prepare("INSERT INTO kv (k, v) VALUES ('muroHoras', ?1) ON CONFLICT(k) DO UPDATE SET v = ?1").bind(String(body.horas)).run();
    return reply({ ok: true });
  }
  let reg;
  if (del) {
    const row = await db.prepare('DELETE FROM avisos WHERE id = ? RETURNING reg').bind(del[1]).first();
    if (!row) return reply({ err: 'missing' }, 404);
    reg = row.reg;
  } else {
    reg = body?.reg;
    if (reg !== '' && !zone(reg)) return reply({ err: 'zone' }, 422);
    const txt = typeof body.txt === 'string' ? body.txt.trim() : '', n = [...txt].length;
    if (n < 5 || n > 600) return reply({ err: 'text' }, 422);
    if (![12, 24, 72, 168].includes(body.horas)) return reply({ err: 'hours' }, 422);
    await db.prepare('INSERT INTO avisos (id, at, until, reg, txt) VALUES (?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), now, now + body.horas * 36e5, reg, txt).run();
  }
  // Para todo el país y los demás, basta esperar el minuto de caché.
  if (reg) ctx.waitUntil(caches.default.delete(firstPage(url.origin, reg)));
  return reply({ ok: true }, del ? 200 : 201);
}
