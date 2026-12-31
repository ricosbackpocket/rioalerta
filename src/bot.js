// Bot de Telegram: guarda qué zonas eligió cada chat y reparte los avisos que arma telegram.js.
// Pages recibe los mensajes (webhook) y contesta en la misma respuesta, sin necesitar el token. El token lo tiene solo el Worker que junta los datos:
// él conecta el bot (connect) y envía (deliver).
import { BY_SLUG, km, mide } from '../config/regions.js';
import { BOT } from '../config/bot.js';
import { MED, MEDIDORES, nombreDe, rutaDe } from '../config/medidores.js';
import { ZONES, corregido, render, levelText, nameOf, names, phones } from './telegram.js';
import { alDia, deMedidas, estado, medidas, medidasQuery, medidor } from './medidores.js';
import { ahora, vigentes } from './ahora.js';
import { reportCutoff } from './errores.js';
import { provinces } from './roads.js';

const MAX = 10, H = 36e5, VERSION = 1, ABOUT = 3; // subir VERSION vuelve a registrar el webhook; subir ABOUT, solo los comandos y la descripción, sin frenar los envíos
const BTN = { add: '➕ Agregar zona', mine: '📋 Mis zonas', now: '📈 Cómo está ahora', stop: '🔕 Dejar de recibir', back: '↩️ Volver' };
const help = slugs => { const l = phones(slugs, p => `${p.n} (${p.es.replace(/^[^:]*: /, '').toLowerCase()})`, ', '); return 'Nadie lee este chat. Si hay peligro, llamá' + (l.length > 1 ? '.\n' + l.join('.\n') : ': ' + l[0]) + '.'; }, ALL = ZONES.map(r => r.slug);
const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
// Si un medidor se llama igual que una ciudad u otro medidor, hay que escribirlo con su provincia.
const solo = m => !ZONES.some(z => norm(z.name) === norm(m.name)) && MEDIDORES.filter(o => o.name === m.name).length === 1;
const byName = new Map([...MEDIDORES.flatMap(m => [[norm(nombreDe(m)), m.slug], ...solo(m) ? [[norm(m.name), m.slug]] : []]), ...ZONES.map(r => [norm(r.name), r.slug])]), sigue = s => ZONES.some(z => z.slug === s) || Object.hasOwn(MED, s), area = r => r.cc === 'AR' ? r.prov : BOT.country[r.cc];
// El menú: los otros países, enteros, y después las provincias argentinas.
const OTHER = BOT.cc.filter(c => c !== 'AR').map(c => BOT.country[c]), AREAS = [...OTHER, ...[...new Set(ZONES.filter(r => r.cc === 'AR').map(area))].sort((a, b) => a.localeCompare(b, 'es'))];
const kv = async (db, k) => { const r = await db.prepare('SELECT v FROM kv WHERE k = ?1').bind(k).first(); return r ? JSON.parse(r.v) : null; };
const put = (db, k, v) => db.prepare('INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, JSON.stringify(v)).run();
export const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const pairs = l => l.reduce((o, x, i) => (i % 2 ? o.at(-1).push(x) : o.push([x]), o), []);
const board = rows => ({ keyboard: rows.map(r => r.map(text => ({ text }))), resize_keyboard: true, is_persistent: true });
const ESPECIAL = 'Los que tienen 📏 son medidores, no ciudades: avisan solo sobre la altura del río, sin alertas del tiempo ni noticias.';
const WHERE = `¿De dónde sos? Elegí tu provincia${OTHER.map(c => ' o ' + c).join('')}.`;
const MAIN = [[BTN.add, BTN.mine], [BTN.now, BTN.stop]];

const zonesOf = async (db, chat) => (await db.prepare('SELECT reg FROM tg_subs WHERE chat = ?1 ORDER BY reg').bind(chat).all()).results.map(r => r.reg).filter(sigue);
const gaugesQuery = (db, slugs) => db.prepare(`SELECT j.value s, json_extract(kv.v, '$.regions."' || j.value || '".lv') lv FROM kv, json_each(?1) j WHERE kv.k = 'latest'`).bind(JSON.stringify(slugs)),
  byGauge = r => Object.fromEntries(r.results.map(x => [x.s, x.lv && JSON.parse(x.lv)]));
export const unlink = (db, chat) => db.prepare("DELETE FROM kv WHERE k='adminTg' AND json_extract(v,'$.chat')=? RETURNING k").bind(chat);
const forget = (db, chat) => [unlink(db, chat), ...['tg_subs', 'tg_to'].map(t => db.prepare(`DELETE FROM ${t} WHERE chat = ?1`).bind(chat))];
// Los datos guardados pueden faltar o venir rotos: la suscripción y las demás zonas se contestan igual.
const state = db => kv(db, 'latest').then(D => D?.regions ? D : null, () => null), safe = (fn, alt) => { try { return fn(); } catch { return alt; } };
const levelOf = (s, D) => { const g = BY_SLUG[s].ref || s, x = D.regions?.[g]?.lv; return Number.isFinite(x?.v) ? '🌊 ' + (g === s ? '' : `${BY_SLUG[s].name}, referencia: `) + levelText(BY_SLUG[g], x) : ''; };
// Cómo está cada zona. Es un solo mensaje (Telegram acepta 4096 letras): las zonas que no entran completas quedan con su enlace.
// X: las mediciones de los medidores sueltos.
function panorama(mine, D, X, site, now) {
  const link = s => MED[s] ? site + rutaDe(MED[s]) : `${site}/es/${s}/`, brief = s => `${MED[s] ? '' : '📍 '}${nameOf(s)}: ${link(s)}`, end = 'Datos reunidos automáticamente; no es un servicio oficial. Emergencias: ' + phones(mine, p => p.n, ' · ').join('. ');
  const falta = !D && mine.some(s => !MED[s]) ? ['No pudimos leer los datos en este momento. Probá de nuevo en unos minutos o mirá la página.'] : [];
  const left0 = 3900 - end.length - falta.join().length - mine.reduce((n, s) => n + brief(s).length + 2, 0); let left = left0;
  // Con muchas zonas se dejan primero las noticias: vale más el río y las alertas de todas que la noticia de algunas.
  const all = mine.map(s => safe(() => MED[s] ? [`📏 Medidor ${nombreDe(MED[s])}`, medidor(MED[s], X[s], now), link(s)] : D ? [...ahora(s, D, now), link(s)] : [brief(s)], [brief(s)])), size = all.reduce((n, l, i) => n + l.join('\n').length - brief(mine[i]).length, 0);
  return [...falta, ...mine.map((s, i) => { const full = all[i].filter(x => size <= left0 || !x.startsWith('📰')).join('\n'), more = full.length - brief(s).length; if (more > left) return brief(s); left -= more; return full; }), end].join('\n\n');
}
async function altaMedidor(m, db, site, now) {
  const x = (await medidas(db, [m.slug]).catch(() => ({})))[m.slug], alto = m.cc === 'PY' ? 'crítico' : 'de evacuación', cerca = ZONES.filter(z => z.cc === m.cc).map(z => [km(m, z), z]).sort((a, b) => a[0] - b[0])[0];
  return `✅ Listo: vas a recibir avisos del medidor ${nombreDe(m)}.\n\nTe escribimos cuando:\n${m.marea ? '' : `• cambia la altura del río (como mucho, un aviso por día)\n`}${m.a == null ? '' : `• el río pasa el nivel de alerta${m.e == null ? '' : ' o ' + alto}, o vuelve a bajar\n`}${m.marea ? '\nAcá el nivel sube y baja todos los días con la marea, por eso no avisamos cada cambio.\n' : ''}\n${medidor(m, x, now)}\n${site}${rutaDe(m)}\n\nUn medidor avisa solo sobre la altura del río. Para recibir también alertas del tiempo y noticias, agregá una zona${cerca ? `; la más cercana es ${cerca[1].name} (${Math.round(cerca[0])} km)` : ''}.\n\n${help([m.slug])}`;
}
async function answer(text, chat, db, site, now) {
  const say = (t, rows = MAIN) => ({ text: t, reply_markup: board(rows) });
  const start = /^\/start(?:@\w+)?(?:\s+([\w-]{1,64}))?$/.exec(text), t = norm(text.replace(/^[➕➖]\s*/u, '').replace(/^📏\s*/u, '')), add = async slug => {
    await db.prepare('INSERT INTO tg_subs (chat, reg) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM tg_subs WHERE chat = ?1) < ?3 ON CONFLICT DO NOTHING').bind(chat, slug, MAX).run();
    const mine = await zonesOf(db, chat), r = BY_SLUG[slug]; if (!mine.includes(slug)) return say(`Podés elegir hasta ${MAX} zonas. Quitá una para agregar ${nameOf(slug)}.`, [...pairs(mine.map(s => '➖ ' + nameOf(s))), [BTN.back]]);
    if (MED[slug]) return say(await altaMedidor(MED[slug], db, site, now));
    const D = await state(db) || {}, lv = safe(() => levelOf(slug, D), ''), river = !!lv || mide(BY_SLUG[r.ref || slug]), ar = r.cc === 'AR';
    return say(`✅ Listo: vas a recibir avisos de ${r.name}.\n\nTe escribimos cuando:\n${river ? `• se publica una altura nueva del río${ar ? ' o cambia de nivel' : ' (una por día)'}\n` : ''}• sale una alerta oficial o se espera lluvia fuerte\n${ar && provinces.includes(r.prov) ? '• cortan una ruta nacional\n' : ''}• hay una noticia urgente: evacuación, rotura de defensas, agua en los barrios\n\nLo de rutina llega sin sonido.${ar ? '' : ` No tenemos datos de cortes de rutas en ${BOT.country[r.cc]} ni del nivel de evacuación del río.`}\n\n${[lv, ...safe(() => vigentes(slug, D, now), [])].filter(Boolean).map(x => x + '\n').join('')}${site}/es/${slug}/\n\nPara ver cómo está tu zona en cualquier momento, tocá «${BTN.now}».\n\n${help([slug])}`);
  };
  const pick = () => say(WHERE, [...pairs(AREAS.map(p => p + ' ›')), [BTN.back]]);
  if (/^adm_[0-9a-f]{32}$/.test(start?.[1])) {
    const valid = "k='adminTgLink' AND json_extract(v,'$.hash')=? AND json_extract(v,'$.hasta')>?";
    const hash = await hex(start[1].slice(4));
    const [, , used] = await db.batch([
      db.prepare(`INSERT OR REPLACE INTO kv (k,v) SELECT 'adminTg', ? FROM kv WHERE ${valid}`).bind(JSON.stringify({ chat, at: now }), hash, now),
      db.prepare(`UPDATE errores SET avisado=1 WHERE avisado=0 AND EXISTS (SELECT 1 FROM kv WHERE ${valid})`).bind(hash, now),
      db.prepare(`DELETE FROM kv WHERE ${valid}
        RETURNING (SELECT count(*) FROM errores WHERE visto=0 AND at>=?) n`).bind(hash, now, reportCutoff(now))
    ]);
    const row = used.results[0];
    if (row) return say('관리자 알림을 연결했습니다. 새 오류 제보가 오면 여기로 알려 드립니다.' + (row.n ? `\n아직 확인하지 않은 제보가 ${row.n}건 있습니다.` : ''));
  }
  if (start) return start[1] && sigue(start[1]) ? add(start[1]) : { ...await pick(), text: `Hola. Este bot avisa sobre el río, la lluvia, las rutas y las emergencias de las zonas que elijas. Junta datos públicos; no es un servicio oficial.\n\n${help(ALL)}\n\n${WHERE}` };
  if (text === BTN.add || /^\/zonas?\b/.test(text)) return pick();
  if (text === BTN.stop || /^\/(stop|baja|salir)\b/.test(text)) {
    const [removed] = await db.batch(forget(db, chat));
    const extra = removed.results.length ? '\n관리자 제보 알림도 껐습니다. 관리자 페이지에서 다시 연결할 수 있습니다.' : '';
    return say('Listo: no vas a recibir más avisos y borramos tu chat de la lista. Si querés volver, elegí una zona.' + extra, [[BTN.add]]);
  }
  const medida = /^(?:[➕➖]\s*)?📏/u.test(text), igual = [...medida ? [] : ZONES, ...MEDIDORES].filter(z => norm(z.name) === t).map(z => z.slug);
  const hallado = byName.get(t), slug = !medida || MED[hallado] ? hallado : igual.length === 1 ? igual[0] : undefined, prov = !medida && (text.endsWith('›') || !slug) && AREAS.find(p => norm(p) === norm(text.replace(/›$/, '')));
  if (prov) { const mine = await zonesOf(db, chat); const l = MEDIDORES.filter(m => area(m) === prov), boton = s => (mine.includes(s) ? '➖ ' : '➕ ') + nameOf(s); return say(`Zonas de ${prov}:${l.length ? '\n\n' + ESPECIAL : ''}`, [...pairs(ZONES.filter(z => area(z) === prov).map(z => boton(z.slug))), ...pairs(l.map(m => boton(m.slug))), [BTN.add, BTN.back]]); }
  // Escrito a mano, un nombre puede ser de una ciudad y de un medidor (Rosario), o de dos medidores (Santo Tomé): se pregunta cuál.
  // Los botones (➕ o ➖) ya dicen cuál; con 📏 se busca solo entre los medidores.
  if (igual.length > 1 && (medida ? !slug : !/^[➕➖]/u.test(text))) { const p = !medida && AREAS.find(p => norm(p) === t); return say(`Hay más de un lugar con ese nombre. Tocá el que querés seguir.\n\n${ESPECIAL}`, [...igual.map(s => ['➕ ' + nameOf(s)]), ...p ? [[p + ' ›']] : [], [BTN.back]]); }
  if (slug && text.startsWith('➖')) { await db.prepare('DELETE FROM tg_subs WHERE chat = ?1 AND reg = ?2').bind(chat, slug).run(); const mine = await zonesOf(db, chat); return say(`Quitamos ${nameOf(slug)}. ${mine.length ? 'Seguís con: ' + names(mine) + '.' : 'No te queda ninguna zona.'}`, mine.length ? MAIN : [[BTN.add]]); }
  if (slug) return add(slug);
  const mine = await zonesOf(db, chat), none = () => say('Todavía no elegiste ninguna zona.', [[BTN.add]]);
  if (text === BTN.mine) return mine.length ? say(`Recibís avisos de: ${names(mine)}.\nTocá una para quitarla.${mine.some(s => MED[s]) ? '\n\n' + ESPECIAL : ''}`, [...pairs(mine.map(s => '➖ ' + nameOf(s))), [BTN.add, BTN.back]]) : none();
  if (text === BTN.now || /^\/ahora\b/.test(text)) return mine.length ? say(panorama(mine, mine.some(s => !MED[s]) ? await state(db) : null, await medidas(db, mine).catch(() => ({})), site, now)) : none();
  if (text === BTN.back) return say(mine.length ? `Recibís avisos de: ${names(mine)}.` : 'Todavía no elegiste ninguna zona.', mine.length ? MAIN : [[BTN.add]]);
  return say(`Usá los botones o escribí el nombre de una zona, por ejemplo Formosa.\n\n${help(mine.length ? mine : ALL)}`);
}

const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return !d; };
// Contesta con un solo método, dentro de la respuesta al webhook. null: la dirección se comporta como una que no existe.
export async function webhook(req, env, site, now = Date.now()) {
  const key = req.headers.get('x-telegram-bot-api-secret-token'); if (req.method !== 'POST' || !key) return null;
  const cfg = await kv(env.DB, 'tg'); if (![cfg?.secret, cfg?.next].some(x => x && same(key, x))) return null;
  const ok = new Response('{}', { headers: { 'content-type': 'application/json' } }); let up; try { up = await req.json(); } catch { return ok; }
  const m = up?.message, c = up?.my_chat_member, chat = (m || c)?.chat; if (chat?.type !== 'private' || !Number.isSafeInteger(chat.id)) return ok;
  if (c) { if (c.new_chat_member?.status === 'kicked') await env.DB.batch(forget(env.DB, chat.id)); return ok; }
  if (now / 1000 - m.date > 600) return ok; // reintento viejo: podría deshacer algo que la persona pidió después
  const text = typeof m.text === 'string' ? m.text.trim().slice(0, 120) : '';
  return Response.json({ method: 'sendMessage', chat_id: chat.id, link_preview_options: { is_disabled: true }, ...await answer(text, chat.id, env.DB, site, now) });
}

const call = async (io, env, method, body) => {
  const r = await io.fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  let j = null; try { j = await r.json(); } catch { /* respuesta sin JSON */ }
  return { s: r.status, j };
};
// Comandos y descripción: se cargan en la corrida siguiente a la conexión. Si fallan, el bot anda igual y se prueba de nuevo a los 10 minutos.
const TEXTS = [['setMyCommands', { commands: [{ command: 'start', description: 'Elegir una zona' }, { command: 'ahora', description: 'Cómo está mi zona ahora' }, { command: 'zonas', description: 'Agregar zonas' }, { command: 'baja', description: 'Dejar de recibir avisos' }] }],
    ['setMyDescription', { description: 'Avisos del río, la lluvia, las rutas y las emergencias de tu zona en la Argentina y el Paraguay. Junta datos públicos con su fuente. No es un servicio oficial.\n\nTocá INICIAR y elegí tu zona.' }]];
async function about(io, env, now) {
  const got = await Promise.all(TEXTS.map(([k, b]) => call(io, env, k, b).then(r => r.j?.ok === true, () => false)));
  await env.DB.prepare("UPDATE kv SET v = json_set(v, '$.asked', ?1, '$.about', ?2) WHERE k = 'tg'").bind(now, got.every(Boolean) ? ABOUT : 0).run();
}
// Registra el bot la primera vez que aparece un token, o cuando cambia. Devuelve su nombre de usuario; null si no hay token, undefined si todavía no se pudo.
// La clave del webhook sale del token: si algo se corta a la mitad, el próximo intento repite exactamente lo mismo. Hasta que Telegram acepta la nueva (next), vale también la anterior.
// row: la fila 'tg' ya leída (null si no hay); sin ella, la busca.
export async function connect(io, env, row) {
  const token = env.TELEGRAM_BOT_TOKEN; if (!token) return null;
  const now = +io.now(), cfg = row === undefined ? await kv(env.DB, 'tg') : row && JSON.parse(row.v), id = (await hex(['id', VERSION, BOT.hook, token].join('|'))).slice(0, 32);
  if (cfg?.id === id && cfg.ready) { if (cfg.about !== ABOUT && !(now - cfg.asked < H / 6)) await about(io, env, now).catch(() => {}); return cfg.user; }
  if (cfg?.id === id && now - cfg.at < H / 6) return undefined; // falló hace poco
  const next = (await hex('webhook|' + token)).slice(0, 48); let user;
  await put(env.DB, 'tg', { ...cfg, id, next, at: now, ready: false }); // antes del webhook, para reconocer el primer mensaje
  try {
    user = (await call(io, env, 'getMe', {})).j?.result?.username; if (!user) return undefined;
    if (!(await call(io, env, 'setWebhook', { url: BOT.hook, secret_token: next, allowed_updates: ['message', 'my_chat_member'], max_connections: 1 })).j?.ok) return undefined; // de a uno: conserva el orden
    await put(env.DB, 'tg', { id, secret: next, at: now, user, ready: true });
  } catch { return undefined; }
  return user;
}

// Un cambio de nivel nuevo (paso) deja sin efecto todo lo que esperaba de ese puerto o medidor: sale solo el último. Se marca antes de anotar el nuevo,
// y como él solo si esta corrida guardó lo suyo (clave k con el valor v): si otra se adelantó, borraría los avisos de ella.
// No se quitan de la lista, para no correr las partes de quien ya recibió algunas.
export const vencer = (db, list, k, v) => db.prepare(`UPDATE tg_out SET body = (SELECT json_group_array(json(CASE WHEN e.value ->> 'of' IN (SELECT value FROM json_each(?1)) THEN json_set(e.value, '$.until', 0) ELSE e.value END)) FROM json_each(tg_out.body) e)
  WHERE EXISTS (SELECT 1 FROM json_each(tg_out.body) e WHERE e.value ->> 'of' IN (SELECT value FROM json_each(?1))) AND EXISTS (SELECT 1 FROM kv WHERE k = ?2 AND v = ?3)`).bind(JSON.stringify(list.filter(p => p.of && p.paso).map(p => p.of)), k, v);
// Anota un aviso (tg_out) y una fila por persona que lo espera (tg_to). Van en la misma transacción que los datos nuevos.
export const queue = (db, owner, list, now) => [
  db.prepare("INSERT INTO tg_out (at, pri, body) SELECT ?1, ?2, ?3 FROM kv WHERE k = 'turno' AND v = ?4").bind(now, Math.max(...list.map(p => p.pri)), JSON.stringify(list), owner),
  db.prepare("INSERT INTO tg_to (msg, chat, regs) SELECT (SELECT MAX(id) FROM tg_out), chat, group_concat(reg) FROM tg_subs WHERE reg IN (SELECT value FROM json_each(?1)) AND EXISTS (SELECT 1 FROM kv WHERE k = 'turno' AND v = ?2) GROUP BY chat").bind(JSON.stringify([...new Set(list.flatMap(p => p.regs))]), owner),
];
// Lo mismo desde la línea C, que no usa el turno: solo si su memoria (kv c:av) quedó guardada. Lo urgente y la rutina van aparte, para que una no demore a la otra.
// Quien reparte lo encuentra en el minuto siguiente.
export const queueC = (db, list, now, av) => [list.filter(p => p.pri), list.filter(p => !p.pri)].filter(l => l.length).flatMap(l => [
  db.prepare("INSERT INTO tg_out (at, pri, body) SELECT ?1, ?2, ?3 FROM kv WHERE k = 'c:av' AND v = ?4").bind(now, Math.max(...l.map(p => p.pri)), JSON.stringify(l), av),
  db.prepare("INSERT INTO tg_to (msg, chat, regs) SELECT (SELECT MAX(id) FROM tg_out), chat, group_concat(reg) FROM tg_subs WHERE reg IN (SELECT value FROM json_each(?1)) AND EXISTS (SELECT 1 FROM kv WHERE k = 'c:av' AND v = ?2) GROUP BY chat").bind(JSON.stringify([...new Set(l.flatMap(p => p.regs))]), av),
]);
// Qué pasó con un envío: ok, gone (bloqueó el bot), auth (token inválido), slow (Telegram pidió esperar), bad (rechazado: no sirve repetir) o retry.
export async function send(io, env, chat, text, quiet) {
  let r; try { r = await call(io, env, 'sendMessage', { chat_id: chat, text, disable_notification: quiet, link_preview_options: { is_disabled: true } }); } catch { return { is: 'retry' }; }
  const why = String(r.j?.description || ''); if (r.j?.ok === true) return { is: 'ok' };
  if (r.s === 403 || (r.s === 400 && /chat not found|deactivated|PEER_ID_INVALID/i.test(why))) return { is: 'gone' };
  if (r.s === 429) return { is: 'slow', wait: Math.min(Number(r.j?.parameters?.retry_after) || 60, 3600) * 1000 };
  if (r.s === 401 || r.s === 404) return { is: 'auth' };
  if (r.s === 400) { console.error('Telegram rechazó un aviso:', why.slice(0, 120)); return { is: 'bad' }; }
  return { is: 'retry' };
}
// Tira lo vencido y busca lo pendiente. Lo último que devuelve son las filas para deliver.
export const pending = (db, now) => [
    db.prepare('DELETE FROM tg_out WHERE at < ?1 - CASE pri WHEN 0 THEN ?2 ELSE ?3 END OR NOT EXISTS (SELECT 1 FROM tg_to WHERE msg = tg_out.id)').bind(now, H, 3 * H),
    db.prepare('DELETE FROM tg_to WHERE msg NOT IN (SELECT id FROM tg_out)'),
    db.prepare("SELECT t.msg, t.chat, t.regs, t.part, t.tries, (SELECT group_concat(reg) FROM tg_subs WHERE chat = t.chat) mine FROM tg_out o JOIN tg_to t ON t.msg = o.id WHERE t.wait <= ?1 AND COALESCE((SELECT json_extract(v, '$.wait') FROM kv WHERE k = 'tg'), 0) <= ?1 ORDER BY o.pri DESC, t.tries, o.id, t.chat LIMIT 25").bind(now),
];
// Reparte lo pendiente, primero lo más urgente, sin pasar de left consultas (left cuenta los envíos y las llamadas a la base).
// Cada persona tiene su fila: regs son sus zonas cuando se anotó el aviso (fijan cómo se parte en mensajes), part el próximo mensaje que le falta,
// tries las fallas y wait desde cuándo reintentar. La fila se borra cuando ya lo tiene todo.
// rows: lo que devolvió pending, si ya se pidió.
export async function deliver(io, env, site, left, rows) {
  const db = env.DB, now = +io.now(); let sent = 0; if (left < 4) return sent; left -= 2;
  rows ??= (await db.batch(pending(db, now))).at(-1).results; if (!rows.length) return sent;
  const sueltos = [...new Set(rows.flatMap(r => r.regs.split(',')))].filter(s => MED[s]);
  const [bodies, lv, ms] = await db.batch([db.prepare('SELECT id, body FROM tg_out WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify([...new Set(rows.map(r => r.msg))])), gaugesQuery(db, ZONES.map(r => r.slug)), ...sueltos.length ? [medidasQuery(db, sueltos)] : []]);
  const X = ms ? deMedidas(ms) : {}, cur = byGauge(lv), lists = new Map(bodies.results.map(r => [r.id, JSON.parse(r.body).map(p => MED[p.of] ? alDia(p, X[p.of]) : corregido(p, cur[p.of]))]));
  for (const [s, x] of Object.entries(X)) if (x && Number.isFinite(x[1])) cur[s] = { at: x[1], st: String(estado(MED[s], x[0])) };
  // Lo vencido no sale. Con una altura más nueva, la anterior tampoco, salvo un cambio de nivel que sigue vigente.
  // Tampoco si la fuente corrigió esa misma medición y cambió de nivel. Un pico de marea sí sale, y también lo que no se puede comparar porque falta el nivel.
  const dead = p => { const c = cur[p.of], d = c && p.at ? new Date(c.at) - new Date(p.at) : NaN, otro = n => !!n && !!c.st && c.st !== n; return p.until < now || !p.pico && (d === 0 && p.n !== undefined && otro(p.n) || d > 0 && (p.st === undefined || otro(p.st))); };
  for (let rest = rows, stop = false; rest.length && !stop && left >= 2;) {
    left--; // para guardar lo que pasó con este grupo
    // De a cinco personas distintas: a cada una le llega un mensaje por vez, en orden.
    const before = sent, group = []; rest = rest.filter(r => group.length === 5 || group.some(g => g.chat === r.chat) || !group.push(r));
    const got = await Promise.all(group.map(async ({ msg, chat, part, regs, mine }) => {
      const has = (mine || '').split(','), m = render(lists.get(msg), regs.split(','), site, now, p => dead(p) || !p.regs.some(s => has.includes(s))), n = m ? m.texts.length : 0;
      for (; part < n; part++) {
        if (!m.texts[part]) continue; if (left < 1 || stop) return { is: 'later', part };
        left--; const r = await send(io, env, chat, m.texts[part], m.quiet); if (r.is === 'ok') sent++; else if (r.is !== 'bad') { if (r.is === 'slow' || r.is === 'auth') stop = true; return { ...r, part }; }
      }
      return { is: 'done' };
    }));
    const save = group.map(({ msg, chat, tries }, k) => got[k].is === 'done' ? db.prepare('DELETE FROM tg_to WHERE msg = ?1 AND chat = ?2').bind(msg, chat)
      : got[k].is === 'retry' ? db.prepare('UPDATE tg_to SET part = ?3, tries = tries + 1, wait = ?4 WHERE msg = ?1 AND chat = ?2').bind(msg, chat, got[k].part, now + Math.min(2 ** tries, 30) * 6e4 - 1e4)
      : db.prepare('UPDATE tg_to SET part = ?3 WHERE msg = ?1 AND chat = ?2').bind(msg, chat, got[k].part));
    got.forEach((r, k) => { if (r.is === 'gone') save.push(...forget(db, group[k].chat)); if (r.is !== 'done') rest = rest.filter(x => x.chat !== group[k].chat); });
    const wait = Math.max(0, ...got.map(r => r.wait || 0)), auth = got.some(r => r.is === 'auth');
    if (wait) save.push(db.prepare("UPDATE kv SET v = json_set(v, '$.wait', ?1) WHERE k = 'tg'").bind(+(io.clock || io.now)() + wait)); // vale para todo el bot
    if (auth) save.push(db.prepare("UPDATE kv SET v = json_set(v, '$.ready', json('false'), '$.at', ?1) WHERE k = 'tg'").bind(now));
    // Solo mensajes aceptados en este grupo. Hoy en UTC y los 39 dias anteriores.
    if (sent > before) save.push(db.prepare(`INSERT INTO kv (k, v) VALUES ('tgDia', json_object(?1, ?2))
      ON CONFLICT(k) DO UPDATE SET v = (SELECT json_group_object(day, total) FROM (
        SELECT day, sum(n) total FROM (
          SELECT key day, cast(value AS integer) n FROM json_each(iif(json_valid(kv.v), kv.v, '{}'))
          WHERE type IN ('integer', 'real') AND value >= 0 AND key = date(key) AND key BETWEEN date(?1, '-39 days') AND ?1
          UNION ALL SELECT ?1, ?2
        ) GROUP BY day
      ))`).bind(new Date(now).toISOString().slice(0, 10), sent - before));
    try { await db.batch(save); } catch { left--; await db.batch(save); }
    if (got.every(r => r.is === 'retry')) stop = true; // todos fallaron: Telegram no responde
  }
  return sent;
}
