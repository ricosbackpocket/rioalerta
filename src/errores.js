import { clean, readWrite, red, reply, zone } from './board.js';

export const reportCutoff = now => now - 90 * 864e5;
// Todas las páginas que llevan el botón. La de un medidor llega como 'level'.
export const sections = ['home', 'level', 'rain', 'heat', 'map', 'evac', 'news', 'board', 'areas', 'compare', 'sources', 'versions', 'atlas', 'sit', 'don'];
const topics = ['nivel', 'lluvia', 'ruta', 'refugio', 'telefono', 'noticia', 'otro'];
const ok = () => reply({ ok: true });

export async function errores(req, env, now = Date.now()) {
  if (req.method !== 'POST') return reply({ err: 'bad' }, 405);
  const b = await readWrite(req);
  if (b instanceof Response) return reply({ err: 'bad' }, b.status);
  if (b?.web) return ok();
  const { reg, sec, tema, lang } = b ?? {};
  if ((reg !== '' && !zone(reg)) || !sections.includes(sec) || !topics.includes(tema) ||
    !['es', 'en', 'pt', 'ko'].includes(lang) || typeof b.txt !== 'string') return reply({ err: 'bad' }, 422);
  const txt = clean(b.txt).trim();
  if (txt.length < 5) return reply({ err: 'short' }, 422);
  if (txt.length > 500) return reply({ err: 'long' }, 422);

  const ip = req.headers.get('cf-connecting-ip') || '', cf = req.cf || {};
  const args = [red(ip), now, txt, now - 864e5, reg, sec, tema];
  const blocked = 'EXISTS (SELECT 1 FROM bloqueos WHERE red=?1 AND until>?2)';
  const duplicate = 'EXISTS (SELECT 1 FROM errores WHERE red=?1 AND at>?4 AND txt=?3 AND reg=?5 AND sec=?6 AND tema=?7)';
  // Comprobar dentro del INSERT evita que dos envíos se queden con el último lugar.
  const saved = await env.DB.prepare(`INSERT INTO errores (red,at,txt,reg,sec,tema,id,lang,ip,city,country)
    SELECT ?1,?2,?3,?5,?6,?7,?8,?9,?10,?11,?12
    WHERE NOT ${blocked} AND NOT ${duplicate}
      AND NOT EXISTS (SELECT 1 FROM errores WHERE red=?1 AND at>?13 LIMIT 1 OFFSET 2)
      AND NOT EXISTS (SELECT 1 FROM errores WHERE red=?1 AND at>?4 LIMIT 1 OFFSET 9)
      AND NOT EXISTS (SELECT 1 FROM errores WHERE at>?4 LIMIT 1 OFFSET 299) RETURNING id`)
    .bind(...args, crypto.randomUUID(), lang, ip, cf.city ?? null, cf.country ?? null, now - 6e5).first();
  if (saved) return ok();
  const reason = await env.DB.prepare(`SELECT ${blocked} closed, ${duplicate} dup`).bind(...args).first();
  if (reason.closed) return reply({ err: 'closed' }, 403);
  return reason.dup ? ok() : reply({ err: 'fast' }, 429);
}
