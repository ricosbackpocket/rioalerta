// Muro: uno por zona, del más nuevo al más viejo. Pasado el plazo (12 horas, salvo que el administrador lo cambie) el mensaje deja de mostrarse,
// pero la fila queda completa en la base hasta que la borre el administrador o, a los 90 días, la limpieza diaria (src/worker.js).
import { WORDS, MONEY } from '../config/blocked.js';
import { BY_SLUG } from '../config/regions.js';

export const HOURS = [6, 12, 24, 48, 72, 168];
// El plazo lo fija solo el administrador (src/admin.js); quien escribe no lo elige.
export async function shown(db) { const r = await db.prepare("SELECT v FROM kv WHERE k = 'muroHoras'").first(), n = Number(r?.v); return HOURS.includes(n) ? n : 12; }
const PAGE = 100, HIDE_AT = 3, IP_10MIN = 3, IP_DAY = 12, ALL_10MIN = 120, REP_DAY = 10;
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[@4]/g, 'a').replace(/[1!|]/g, 'i').replace(/0/g, 'o').replace(/3/g, 'e').replace(/\$/g, 's').replace(/[^\p{L}\d]+/gu, ' ').replace(/(.)\1{2,}/g, '$1');
// Después de plain() solo quedan letras, cifras y espacios. Con \p{L} compilarla tarda 30 ms.
const rx = l => l.length ? new RegExp(`(?:^| )(?:${l.map(w => normal(w).replace('*', '[^ 0-9]*')).join('|')})(?= |$)`, 'u') : /(?!)/;
export const normal = w => plain(w).trim() + (w.endsWith('*') ? '*' : '');
export const validWord = w => typeof w === 'string' && [...w].length >= 2 && [...w].length <= 40 &&
  !w.slice(0, -1).includes('*') && [...plain(w).replaceAll(' ', '')].length >= 3;
export function filtro(raw) {
  try {
    const f = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if ([f.word, f.money].every(l => Array.isArray(l.sumar) && l.sumar.length <= 200 && l.sumar.every(validWord)
      && Array.isArray(l.quitar) && l.quitar.every(validWord))) return f;
  } catch {} // Si se dañó el valor, siguen vigentes las dos listas originales.
  return { word: { sumar: [], quitar: [] }, money: { sumar: [], quitar: [] } };
}
export function palabras(f) {
  const list = (base, { sumar, quitar }) => {
    const off = new Set(quitar.map(normal));
    return base.map(w => ({ w, propia: false, activa: !off.has(normal(w)) }))
      .concat(sumar.map(w => ({ w, propia: true, activa: true })));
  };
  return { word: list(WORDS, f.word), money: list(MONEY, f.money) };
}
const defaults = [rx(WORDS), rx(MONEY)];
export const grosero = s => defaults[0].test(plain(s));
let last, rules;
function patterns(raw) {
  if (!raw) return defaults;
  const key = typeof raw === 'string' ? raw : JSON.stringify(raw);
  if (key !== last) {
    const { word, money } = palabras(filtro(raw));
    rules = [word, money].map(list => rx(list.filter(x => x.activa).map(x => x.w)));
    last = key;
  }
  return rules;
}
const LINK = /https?:|www\.|\b[a-z0-9-]{2,}\.(com|net|org|ar|py|br|uy|me|ly|io|app|link|info|xyz|site|online)\b/i;
const reply = (o, status = 200, cache = 'no-store') => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': cache } });

// El correo solo se intenta al inicio de cada secuencia, sin volver a probar cada sufijo.
const contact = /(?<![\p{L}\p{M}\p{N}_.+-])[\p{L}\p{M}\p{N}_.+-]+@[\p{L}\p{M}\p{N}_-]+(?:\.[\p{L}\p{M}\p{N}_-]+)+|@[\p{L}\p{N}_]{3,}/gu;
export const mask = s => (s.includes('@') ? s.replace(contact, '•••') : s).replace(/\+?\d(?:[\s().-]*\d){6,}/g, '•••');
const keyOf = s => [...s.toLowerCase().normalize('NFD').replace(/[\p{M}\p{P}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 120).join('');
const LIMIT = 4000;
async function readBody(req) {
  if (Number(req.headers.get('content-length')) > LIMIT) return null;
  if (!req.body) return '';
  const reader = req.body.getReader(), decoder = new TextDecoder();
  let size = 0, raw = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return raw + decoder.decode();
    if ((size += value.byteLength) > LIMIT) { reader.cancel().catch(() => {}); return null; }
    raw += decoder.decode(value, { stream: true });
  }
}
const clean = s => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u200b-\u200f\u202a-\u202e]/g, '');
const label = s => [...clean(s).replace(/\s+/g, ' ').trim()].slice(0, 40).join('');
const zone = z => typeof z === 'string' && Object.hasOwn(BY_SLUG, z);
export { clean, reply, zone };
export const firstPage = (origin, z) => new Request(origin + '/api/muro?z=' + z + '&antes=0');
export async function readWrite(req) {
  if (req.headers.get('origin') !== new URL(req.url).origin || !/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') || '')) return reply({ err: 'server' }, 403);
  const raw = await readBody(req); if (raw === null) return reply({ err: 'long' }, 413);
  try { return JSON.parse(raw); } catch { return reply({ err: 'server' }, 400); }
}
export function check(b, f) {
  const [BAD, CASH] = patterns(f);
  const txt = clean(b?.txt).replace(/\n{3,}/g, '\n\n').trim(), name = label(b?.name), place = label(b?.place);
  const all = plain([name, txt, place].join(' '));
  if (b?.web) return { err: 'word' }; if (!/[\p{L}\d]/u.test(name)) return { err: 'name' }; if (txt.length < 5) return { err: 'short' }; if (txt.length > 500) return { err: 'long' };
  if (LINK.test(txt) || LINK.test(name) || LINK.test(place)) return { err: 'link' }; if (CASH.test(all)) return { err: 'money' }; if (BAD.test(all)) return { err: 'word' };
  return zone(b.reg) ? { txt, name, place, reg: b.reg } : { err: 'zone' };
}
const out = r => ({ id: r.id, at: new Date(r.at).toISOString(), name: mask(r.name), place: mask(r.place), reg: r.reg, txt: mask(r.txt) });

export function red(ip) {
  if (!ip || typeof ip !== 'string') return '';
  if (!ip.includes(':')) return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip.split('.').every(n => +n <= 255) ? ip : '';
  if (!/^[\da-f:.]+$/i.test(ip)) return '';
  // URL valida y convierte también las IPv4 incrustadas a dos grupos hexadecimales.
  let host;
  try { host = new URL('http://[' + ip + ']').hostname.slice(1, -1); } catch { return ''; }
  const [a, b] = host.split('::').map(s => s ? s.split(':') : []);
  const g = b ? [...a, ...Array(8 - a.length - b.length).fill('0'), ...b] : a;
  if (g.slice(0, 6).join(':') === '0:0:0:0:0:ffff')
    return g.slice(6).flatMap(x => [parseInt(x, 16) >> 8, parseInt(x, 16) & 255]).join('.');
  return g.slice(0, 4).join(':') + '::/64';
}
// La conexión de quien escribe. En IPv6 una sola persona dispone de toda una red /64: se guarda y se cuenta la red, no cada dirección.
export const conexion = req => red(req.headers.get('cf-connecting-ip')).replace('/64', '');
export function refresh(ctx, origin, regs) {
  const keys = [new Request(origin + '/api/muro/zonas'), ...[...new Set(regs)].map(z => firstPage(origin, z))];
  ctx.waitUntil(Promise.all(keys.map(k => caches.default.delete(k))));
}

export async function board(req, env, ctx, now = Date.now()) {
  const url = new URL(req.url), db = env.DB, ip = conexion(req);
  const first = z => firstPage(url.origin, z), zones = new Request(url.origin + '/api/muro/zonas');
  if (req.method === 'GET' && (url.pathname === '/api/muro/zonas.js' || url.pathname === '/api/muro/zonas')) {
    const key = zones, hit = await caches.default.match(key); if (hit) return hit;
    const { results } = await db.prepare('SELECT reg, COUNT(*) n FROM posts WHERE hidden = 0 AND at > ?1 GROUP BY reg').bind(now - await shown(db) * 36e5).all();
    const res = reply(Object.fromEntries(results.map(r => [r.reg, r.n])), 200, 'public, max-age=0, s-maxage=60'); ctx.waitUntil(caches.default.put(key, res.clone())); return res;
  }
  const slug = url.pathname.match(/^\/api\/muro\/([^/]+)\.js$/);
  if (req.method === 'GET' && (slug || url.pathname === '/api/muro')) {
    const z = slug ? slug[1] : url.searchParams.get('z'); if (!zone(z)) return reply({ err: 'zone' }, 400);
    const before = slug ? 0 : Math.floor(Number(url.searchParams.get('antes'))) || 0;
    if (!Number.isSafeInteger(before) || before < 0) return reply({ err: 'antes' }, 400);
    // Solo la primera página tiene una clave que podemos invalidar al ocultar un mensaje.
    const key = first(z), hit = !before && await caches.default.match(key);
    if (hit) return hit;
    const horas = await shown(db), { results } = await db.prepare('SELECT id, at, name, place, reg, txt FROM posts WHERE reg = ?4 AND hidden = 0 AND at > ?1 AND at < ?2 ORDER BY at DESC LIMIT ?3').bind(now - horas * 36e5, before || now + 1000, PAGE + 1, z).all();
    const page = { posts: results.slice(0, PAGE).map(out), more: results.length > PAGE, horas };
    if (!before) {
      if ((await db.prepare("SELECT v FROM kv WHERE k = 'muroCerrado'").first())?.v === '1') page.cerrado = true;
      try {
        const rows = await db.prepare("SELECT id, at, until, txt FROM avisos WHERE reg IN ('', ?1) AND until > ?2 ORDER BY at DESC, rowid DESC LIMIT 5").bind(z, now).all();
        page.avisos = rows.results.map(r => ({ ...r, at: new Date(r.at).toISOString(), until: new Date(r.until).toISOString() }));
      } catch { page.avisos = []; } // El muro sigue disponible durante la migración.
    }
    const res = reply(page, 200, before ? 'no-store' : 'public, max-age=0, s-maxage=60');
    if (!before) ctx.waitUntil(caches.default.put(key, res.clone())); return res;
  }
  if (req.method !== 'POST') return reply({ err: 'server' }, 405);
  const b = await readWrite(req); if (b instanceof Response) return b;

  const rep = url.pathname.match(/^\/api\/muro\/([0-9a-f-]{36})\/denuncia$/);
  if (rep) {
    // Diez denuncias por día y por conexión: nadie puede vaciar el muro denunciando todo. Pasado el tope se contesta igual, sin contarla.
    const added = await db.prepare('INSERT OR IGNORE INTO reports (post, ip, at) SELECT id, ?2, ?3 FROM posts WHERE id = ?1 AND hidden = 0 AND at > ?4 AND NOT EXISTS (SELECT 1 FROM bloqueos WHERE red = ?7 AND until > ?3) AND NOT EXISTS (SELECT 1 FROM reports WHERE ip = ?2 AND at > ?5 LIMIT 1 OFFSET ?6) RETURNING post').bind(rep[1], ip, now, now - await shown(db) * 36e5, now - 864e5, REP_DAY - 1, red(ip)).first();
    if (!added) return reply({ ok: true });
    const post = await db.prepare('UPDATE posts SET (reports, hidden) = (SELECT COUNT(*), ok = 0 AND COUNT(*) >= ?2 FROM reports WHERE post = ?1) WHERE id = ?1 AND hidden = 0 RETURNING reg, hidden').bind(rep[1], HIDE_AT).first();
    if (post?.hidden) refresh(ctx, url.origin, [post.reg]);
    return reply({ ok: true });
  }
  if (url.pathname !== '/api/muro') return reply({ err: 'server' }, 404);
  const cfg = await db.prepare(`SELECT (SELECT v FROM kv WHERE k = 'filtro') filtro,
    (SELECT v FROM kv WHERE k = 'muroCerrado') cerrado,
    EXISTS (SELECT 1 FROM bloqueos WHERE red = ? AND until > ?) bloqueado`).bind(red(ip), now).first();
  if (cfg.cerrado === '1' || cfg.bloqueado) return reply({ err: 'closed' }, 403);
  const p = check(b, cfg.filtro); if (p.err) return reply(p, 422);
  const cf = req.cf || {}, row = { id: crypto.randomUUID(), at: now, ...p }, H = k => (req.headers.get(k) || '').slice(0, 400);
  const keys = [keyOf(p.txt), ip, p.reg, now - 864e5, now - 36e5];
  const duplicate = `EXISTS (SELECT 1 FROM posts WHERE k = ?1 AND ip = ?2 AND at > ?4)
    OR EXISTS (SELECT 1 FROM posts WHERE k = ?1 AND reg = ?3 AND at > ?5)`;
  // Cada límite busca solo hasta la fila que impediría el envío, dentro de la misma inserción.
  const saved = await db.prepare(`INSERT INTO posts (k, ip, reg, id, at, name, txt, page_lang, country, region, city, tz, asn, isp, ua, langs, ray, place)
    SELECT ?1,?2,?3,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20
    WHERE NOT (${duplicate})
      AND NOT EXISTS (SELECT 1 FROM posts WHERE ip = ?2 AND at > ?21 LIMIT 1 OFFSET ?22)
      AND NOT EXISTS (SELECT 1 FROM posts WHERE ip = ?2 AND at > ?4 LIMIT 1 OFFSET ?23)
      AND NOT EXISTS (SELECT 1 FROM posts WHERE at > ?21 LIMIT 1 OFFSET ?24) RETURNING id`)
    .bind(...keys, row.id, now, p.name, p.txt, String(b.lang || '').slice(0, 2), cf.country ?? null, cf.region ?? null, cf.city ?? null, cf.timezone ?? null, cf.asn ?? null, cf.asOrganization ?? null, H('user-agent'), H('accept-language'), H('cf-ray'), p.place, now - 6e5, IP_10MIN - 1, IP_DAY - 1, ALL_10MIN - 1).first();
  if (!saved) {
    const dup = await db.prepare(`SELECT 1 WHERE ${duplicate}`).bind(...keys).first();
    return dup ? reply({ err: 'dup' }, 409) : reply({ err: 'fast' }, 429);
  }
  refresh(ctx, url.origin, [p.reg]);
  return reply({ post: out(row) }, 201);
}
