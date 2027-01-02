// Lectura directa de la tabla de alturas de Prefectura, la fuente de los puertos argentinos. Es un Worker aparte (wrangler.pna.toml), sin dirección pública ni base de datos:
// lo llama el recolector. Va aparte porque tiene que correr en San Pablo: la página de Prefectura no contesta fuera de Sudamérica.
// Primero se pide como cualquier página. Solo si el certificado está vencido se lee con src/tls12.js, y solo si es el mismo certificado de siempre.
import { pedir, sha256 } from './tls12.js';

export const HOST = 'contenidosweb.prefecturanaval.gob.ar', RUTA = '/alturas/';
// SHA-256 de *.prefecturanaval.gob.ar (Sectigo, del 17/6/2026 al 1/1/2027), comprobado el 2/1/2027 con su cadena hasta la raíz. Cuando lo renueven ya no se usa: la página abre de la manera normal.
export const HUELLA = 'f456c2e10ee259f5fdf7abc75aa6ca8d488e5ac4e10b128de179a94410d8647b';
const MES = { ENE: 1, JAN: 1, FEB: 2, MAR: 3, ABR: 4, APR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, AUG: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12, DEC: 12 }, d2 = n => String(n).padStart(2, '0');
// «02/JAN/27 - 0300», hora argentina.
const hora = s => { const m = /^(\d\d)\/([A-Z]{3})\/(\d\d) - (\d\d)(\d\d)$/.exec(s || ''), M = m && MES[m[2]], at = M && `20${m[3]}-${d2(M)}-${m[1]}T${m[4]}:${m[5]}:00-03:00`; const t = Date.parse(at); return Number.isFinite(t) && new Date(t - 108e5).toISOString().slice(0, 16) === at.slice(0, 16) ? at : null; }; // el 30 de febrero no existe, pero Date lo acepta
const metros = s => /^-?\d{1,3}(?:[.,]\d+)?$/.test(s || '') ? +s.replace(',', '.') : null;
// { PUERTO: [altura, hora, altura anterior, hora anterior, alerta, evacuación] }. Un puerto sin dato («S/E») no entra; un nombre repetido tampoco, porque no se sabría cuál es.
export function leerTabla(html) {
  const o = {}, vistos = new Set(), dos = new Set(); let n = 0;
  if (!html.includes('</table>')) throw new Error('Prefectura: página incompleta');
  for (const fila of html.split('<tr').slice(1)) {
    const c = {}; for (const m of fila.matchAll(/data-label="([^":]+):?"[^>]*>([^]*?)<\/t[dh]>/g)) c[m[1]] = m[2].replace(/<[^>]*>/g, '').trim();
    const p = c.Puerto?.replace(/\s+/g, ' ').toUpperCase(); if (!p) continue; n++; vistos.has(p) ? dos.add(p) : vistos.add(p); // antes de mirar si trae dato
    const v = metros(c['Ultimo Registro']), at = hora(c['Fecha Hora']); if (v == null || !at) continue;
    o[p] = [v, at, metros(c['Registro Anterior']), hora(c['Fecha Anterior']), metros(c.Alerta), metros(c['Evacuación'])];
  }
  for (const p of dos) delete o[p];
  if (n < 40 || Object.keys(o).length * 2 < n) throw new Error('Prefectura: formato distinto');
  return o;
}
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export async function aceptar(cert, huella = HUELLA) { if (hex(await sha256(cert)) !== huella) throw new Error('Prefectura: el certificado no es el conocido'); }
export async function vencida(connect) {
  const s = connect({ hostname: HOST, port: 443 }, { secureTransport: 'off', allowHalfOpen: true }); let reloj; s.closed?.catch?.(() => {});
  try {
    const w = s.writable.getWriter(), r = s.readable.getReader(), leer = async () => (await r.read()).value, escribir = b => w.write(b);
    const t = await Promise.race([pedir({ leer, escribir }, HOST, RUTA, aceptar), new Promise((_, no) => { reloj = setTimeout(() => no(new Error('Prefectura: no contestó a tiempo')), 15000); })]);
    const i = t.indexOf('\r\n\r\n'), estado = /^HTTP\/1\.[01] (\d{3})/.exec(t)?.[1]; if (estado !== '200' || i < 0) throw new Error('Prefectura: HTTP ' + (estado || '?'));
    return t.slice(i + 4);
  } finally { clearTimeout(reloj); Promise.resolve(s.close()).catch(() => {}); }
}
// Como en src/cron.js: se ejercita al cargar, para que la primera lectura no gaste CPU en compilar.
const ENSAYO = '<table>' + Array.from({ length: 90 }, (_, i) => `<tr class="" >\n<th data-label="Puerto:">P ${i}</th>\n<td data-label="Ultimo Registro:">1.00</td>\n<td data-label="Fecha Hora:"><b>01/JAN/27 - 0900</b></td>\n<td data-label="Registro Anterior:">1.00</td>\n<td data-label="Fecha Anterior:">01/JAN/27 - 0300</td>\n<td data-label="Alerta:">-</td>\n<td data-label="Evacuación:">-</td></tr>`).join('') + '</table>';
try { for (let i = 0; i < 3; i++) leerTabla(ENSAYO); } catch (e) { console.error('Preparación:', e); }
// t: la página; v: 1 si hubo que leerla con el certificado vencido.
export async function pagina(pedirla = fetch, connect) {
  // Cloudflare dice que el certificado no vale con un 526 o cortando la conexión. Cualquier otra respuesta es de Prefectura y se respeta.
  const r = await pedirla('https://' + HOST + RUTA, { headers: { 'user-agent': 'crecida-collector/0.1' }, signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (r?.ok) return { t: await r.text() };
  await r?.body?.cancel(); if (r && r.status !== 526) throw new Error('Prefectura: HTTP ' + r.status);
  return { t: await vencida(connect || (await import('cloudflare:sockets')).connect), v: 1 };
}
const armar = ({ t, v }) => ({ p: leerTabla(t), ...v && { v: 1 } });
export const tabla = async (...a) => armar(await pagina(...a));
// El plan gratuito da 10 ms de CPU por llamada, y bajar la página más leerla queda justo. Por eso este Worker se llama a sí mismo (YO): una llamada la baja y la otra la lee.
export default { async fetch(req, env) {
  try {
    if (new URL(req.url).pathname === '/pagina') { const { t, v } = await pagina(); return new Response(t, { headers: v ? { 'x-vencido': '1' } : {} }); }
    if (!env?.YO) return Response.json(await tabla());
    const r = await env.YO.fetch('https://pna/pagina'), t = await r.text(); if (!r.ok) throw new Error(t || 'Prefectura: HTTP ' + r.status);
    return Response.json(armar({ t, v: r.headers.has('x-vencido') }));
  } catch (e) { return new Response(String(e?.message || e).slice(0, 120), { status: 502 }); }
} };
