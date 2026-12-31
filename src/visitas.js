import { readWrite, reply } from './board.js';

const TOPE = 20000;
// CUBOT es una marca de teléfonos.
const robot = /(?<!\bcu)bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|meta-external|preview|monitor|curl|wget|python|phantomjs|pagespeed|go-http-client|node-fetch|axios|scrapy|uptime|pingdom/i;
export const diaVisita = now => new Date(+now + 9 * 36e5).toISOString().slice(0, 10);

export async function visitas(req, env, now = Date.now()) {
  if (req.method !== 'POST') return reply({ err: 'bad' }, 405);
  const b = await readWrite(req);
  if (b instanceof Response) return reply({ err: 'bad' }, b.status);
  if (!b || Object.keys(b).length !== 3) return reply({ err: 'bad' }, 422);
  const { v, d, n } = b;
  if (![v, d, n].every(x => x === 0 || x === 1) || (n && !d) || (!v && !d))
    return reply({ err: 'bad' }, 422);

  const ua = req.headers.get('user-agent')?.trim();
  if (!ua || robot.test(ua)) return reply({ ok: true });
  const country = req.cf?.country;
  const pais = typeof country === 'string' && /^[A-Z0-9]{2}$/.test(country) ? country : 'XX';
  await env.DB.prepare(`INSERT INTO visitas (dia,pais,veces,personas,nuevas) VALUES (?,?,?,?,?)
    ON CONFLICT(dia,pais) DO UPDATE SET
      veces=veces+excluded.veces, personas=personas+excluded.personas, nuevas=nuevas+excluded.nuevas
    WHERE veces + personas < ${TOPE}`)
    .bind(diaVisita(now), pais, v, d, n).run();
  return reply({ ok: true });
}
