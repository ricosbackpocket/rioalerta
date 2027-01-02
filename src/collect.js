// Recolección de datos. Cada tarea recibe el estado, devuelve el estado nuevo y no guarda nada:
// así corre igual en Cloudflare (src/worker.js) y en la computadora (dev.mjs).
import { urgent } from './telegram.js';
import { CELLS } from '../config/rivers.js';
import { REGIONS, BY_SLUG } from '../config/regions.js';
import { NORMALS } from '../config/normals.js';
import { evento } from '../config/eventos.js';
import { roads } from './roads.js';
import { grosero } from './board.js';
import { sg, sgb } from './vecinos.js';
import { elegidos, leerBoletin } from './dmh-pronostico.js';
import { saltogrande } from './saltogrande.js';
import { calcular } from './calculo.js';
import { dia, parseRun, vigente } from './ina.js';
import { cambio, corregida } from '../config/correcciones.js';
import { limiteSalto } from '../config/medidores.js';

const UA = 'crecida-collector/0.1', MAX_BYTES = 2e7; // ninguna fuente llega a 20 MB; algo así agotaría la memoria
export const get = async (io, url, as = 'text', timeout = 20000, bytes) => {
  const r = await io.fetch(url, { headers: { 'user-agent': UA }, signal: io.signal ? io.signal(timeout) : AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error(`${r.status} ${new URL(url).host}`);
  if (r.headers?.get('content-length') > MAX_BYTES) throw new Error('Respuesta demasiado grande: ' + new URL(url).host);
  if (as === 'rss') return readRss(r, bytes);
  return r[as]();
};
async function readRss(r, limit = 200000) {
  if (!r.body?.getReader) {
    const raw = await r.text();
    if (raw.length * 3 <= limit) return { raw, cut: false };
    const bytes = new TextEncoder().encode(raw.slice(0, limit + 1));
    if (bytes.length <= limit) return { raw, cut: false };
    return { raw: new TextDecoder().decode(bytes.subarray(0, limit)), cut: true };
  }
  const reader = r.body.getReader(), decoder = new TextDecoder();
  let left = limit, raw = '';
  while (left) {
    const { done, value } = await reader.read();
    if (done) return { raw: raw + decoder.decode(), cut: false };
    const chunk = value.subarray(0, left);
    left -= chunk.length;
    raw += decoder.decode(chunk, { stream: !!left });
  }
  try { await reader.cancel(); } catch {}
  return { raw, cut: true };
}
// Pocas consultas a la vez, para no sobrecargar a la fuente (y que no nos rechace).
async function pool(list, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; try { out[k] = { ok: true, value: await fn(list[k]) }; } catch (reason) { out[k] = { ok: false, reason }; } } }));
  return out;
}
const round = (x, n = 2) => x == null ? null : Math.round(x * 10 ** n) / 10 ** n;
const reg = (st, slug) => (st.regions[slug] ??= {});
export const emptyState = () => ({ v: 1, regions: {}, alerts: [], news: [], social: [], quakes: [], gdacs: [], dmhfc: null, sg: null, checked: {}, errors: {} });

function checkLevels(st, list, count, src) {
  if (!count || count * 2 < list.filter(r => st.regions[r.slug]?.lv).length) throw new Error(src + ': formato distinto');
}
export function calc(io, st) {
  const result = calcular(st.regions, io.now());
  for (const [slug, { tr, cal }] of Object.entries(result)) Object.assign(reg(st, slug), { tr, cal });
}
// --- Niveles: cada 10 minutos se lee la tabla de Prefectura (src/pna.js), que trae todos los puertos. RíoAlert es el respaldo: se le pregunta solo mientras esa lectura falla y, una vez por hora, si a la tabla le falta un puerto.
// Vale la medición más nueva. dir: 1 si se leyó de Prefectura con el certificado vencido, 2 si se leyó de ahí de la manera normal; sin dir, llegó por RíoAlert.
// g: el valor saltó y todavía no hay con qué decir cuánto cambió en 24 horas. st.pna existe solo si hay algo que explicar, un certificado vencido o ninguna de las dos fuentes al día: d: última lectura directa; r: último dato que se supo que recibió RíoAlert; v: certificado vencido; c: ninguna de las dos está al día.
// mem, privado: d, r y v, siempre; i: último intento directo; c: RíoAlert tampoco está al día; y en h las mediciones de las últimas 80 horas de cada zona ([minuto, metros]), porque la tabla solo trae la última y la anterior.
const HORA = 36e5, NOMBRE = { san_javier: 'SAN JAVIER (SANTA FE)' }, esNum = Number.isFinite;
export const puerto = g => NOMBRE[g] || g.replace(/_(?:delta_)?(?:paraguay|parana|uruguay|iguazu|gualeguaychu)$/, '').replaceAll('_', ' ').toUpperCase();
const nivelDe = (v, a, e) => e != null && v >= e ? 'evacuacion' : a == null ? null : v >= a ? 'alerta' : 'bajo_alerta';
const aHora = (l, t, tol) => { let v = null; for (const [m, x] of l) { const d = Math.abs(m * 6e4 - t); if (d <= tol) { tol = d; v = x; } } return v; };
// Un valor suelto que salta y vuelve (suele ser un error al cargarlo) se muestra, pero no sirve para decir cuánto cambió el río un día después: se usa la medición de al lado.
const sinSaltos = (l, lim) => l.filter(([, v], i) => { const a = round(v - l[i - 1]?.[1]), b = round(v - l[i + 1]?.[1]); return !(Math.abs(a) >= lim && Math.abs(b) >= lim && a * b > 0); });
// Sin una medición de 24 horas antes, se compara con la más cercana que haya del último día y medio o, si no hay, con la anterior.
function marcarSalto(r, x, l) {
  const t = Date.parse(x.at); if (x.d24 != null) return;
  const b = aHora(l, t - 24 * HORA, 24 * HORA - 6e4) ?? (t - Date.parse(x.prev?.at) < 48 * HORA ? x.prev.v : null); if (b != null && Math.abs(round(x.v - b)) >= limiteSalto(r)) x.g = 1;
}
// Una por hora como mucho, para que la memoria no crezca si un puerto empieza a medir seguido.
// ant: la medición anterior según la tabla de Prefectura. Si es la misma hora y otro valor, la corrigieron: vale la de la tabla.
function anotarNivel(mem, slug, x, now, ant) {
  const t = Date.parse(x.at), l = mem.h[slug] || [], u = l.at(-1), ya = Math.floor(Date.parse(x.prev?.at) / HORA);
  if (u && u[0] === Math.round(t / 6e4) && u[1] === x.v && (!x.prev || l.some(q => Math.floor(q[0] / 60) === ya)) && (!ant || l.some(q => q[0] === Math.round(Date.parse(ant.at) / 6e4) && q[1] === ant.v))) return l;
  const o = new Map(l.map(q => [Math.floor(q[0] / 60), q])), pon = (at, v, pisa) => { const m = Math.round(at / 6e4), k = Math.floor(m / 60); if (esNum(m) && esNum(v) && (pisa || !o.has(k))) o.set(k, [m, v]); };
  if (ant) pon(Date.parse(ant.at), ant.v, true); if (x.prev) pon(Date.parse(x.prev.at), x.prev.v); if (!l.length) for (const h of [24, 48, 72]) if (esNum(x['d' + h])) pon(t - h * HORA, round(x.v - x['d' + h]));
  pon(t, x.v, true); return mem.h[slug] = [...o.values()].filter(([m]) => m * 6e4 > now - 80 * HORA).sort((a, b) => a[0] - b[0]);
}
// Lo que falte de los cambios en 24, 48 y 72 horas sale de las mediciones guardadas.
const cambios = (x, l) => { const t = Date.parse(x.at); for (const h of [24, 48, 72]) if (x['d' + h] == null) { const b = aHora(l, t - h * HORA, 3 * HORA); x['d' + h] = b == null ? null : round(x.v - b); } };
// Devuelve los puertos que la tabla no trae o de los que solo tiene una medición de hace más de 12 horas.
function directa(st, mem, list, { p, v: vencido }, now) {
  const dir = vencido ? 1 : 2, hay = list.flatMap(r => { const f = p[puerto(r.gauge)], t = Date.parse(f?.[1]); return esNum(f?.[0]) && t <= now + 6e5 ? [[r, f, t]] : []; });
  if (hay.length * 2 < list.length) throw new Error('Prefectura: formato distinto');
  for (const [r, f, t] of hay) {
    const R = { ...st.regions[r.slug] }, old = R.lv, v = corregida(r.slug, f[1], f[0]), antes = Date.parse(old?.at);
    const a = f[4] > 0 ? f[4] : old?.a ?? null, e = f[5] > 0 ? f[5] : old?.e ?? null; // los umbrales que la tabla muestra hoy; si no trae, los últimos
    const ant = Date.parse(f[3]) < t && esNum(f[2]) ? { v: corregida(r.slug, f[3], f[2]), at: f[3] } : null;
    const suya = ant && !(Date.parse(old?.prev?.at) > Date.parse(ant.at)) ? ant : old?.prev ?? null; // la anterior, cuando la última es la misma
    if (antes <= now + 6e5 && (antes > t || antes === t && old.v === v)) { // ya la tenemos, o hay una más nueva
      if (antes > t) continue;
      // La misma: se ponen al día los umbrales y la medición anterior, y se completan los cambios que falten. Si había llegado por RíoAlert, ahora se vio en la página de Prefectura.
      const era = Date.parse(old.prev?.at), hora = old.dir && ant && era !== Date.parse(ant.at) && Math.abs(era - Date.parse(ant.at)) < HORA; // a la anterior le corrigieron la hora: la otra no existió
      const { g, ...x } = { ...old, dir, a, e, st: a === old.a && e === old.e ? old.st : nivelDe(v, a, e), prev: hora ? ant : suya };
      if (hora) mem.h[r.slug] = (mem.h[r.slug] || []).filter(q => q[0] !== Math.round(era / 6e4));
      if (hora || ant && mem.h[r.slug]?.some(q => q[0] === Math.round(Date.parse(ant.at) / 6e4) && q[1] !== ant.v)) x.d24 = x.d48 = x.d72 = null; // corrigieron la anterior: lo que salió de ella se vuelve a contar
      const l = sinSaltos(anotarNivel(mem, r.slug, x, now, ant), limiteSalto(r)); cambios(x, l); marcarSalto(r, x, l); R.lv = x; st.regions[r.slug] = R; continue;
    }
    if (antes < t) anotarNivel(mem, r.slug, old, now);
    const prev = antes === t ? suya : ant ?? (antes < t ? { v: old.v, at: old.at } : null);
    // La tabla no dice cuándo se publicó cada medición: pub queda vacío.
    const x = { v, at: f[1], pub: antes === t ? old.pub ?? null : null, prev, a, e, dir }, l = sinSaltos(anotarNivel(mem, r.slug, x, now, ant), limiteSalto(r));
    cambios(x, l); marcarSalto(r, x, l); x.st = nivelDe(v, a, e); R.lv = x; st.regions[r.slug] = R;
  }
  return list.filter(r => !hay.some(o => o[0] === r && now - o[2] <= 12 * HORA));
}
// Hasta cuándo tiene datos de Prefectura: lo dice la propia RíoAlert; si deja de decirlo, la medición más nueva que trae.
const ultimoDato = (j, f, list, tope) => {
  const dice = Date.parse(f?.actualizadoEn); if (dice <= tope) return dice; const ids = new Set(list.map(r => r.gauge));
  return Math.max(0, ...j.datos.filter(d => ids.has(d?.localidad?.id) && esNum(d.estado?.ultima?.valor)).map(d => Date.parse(d.estado.ultima.medidoEn)).filter(t => t <= tope));
};
const pedirRA = async io => { const j = await get(io, 'https://rioalert.com.ar/api/v1/localidades', 'json'); if (!Array.isArray(j?.datos)) throw new Error('Niveles: formato distinto'); return j; };
export async function levels(io, st, mem = {}) {
  const now = +io.now(), tope = now + 6e5, list = REGIONS.filter(r => r.gauge), viejo = (t, h = 1) => !(now - t < h * HORA); mem.h ??= {};
  let bien = false, falla = null, j; const hace = Math.abs(now - Date.parse(mem.i));
  // Un intento cada 10 minutos: se mira el reloj y no el minuto, para que una corrida perdida no deje a Prefectura sin leer.
  if (io.prefectura && !(hace < 54e4)) {
    mem.i = io.now().toISOString();
    try { const t = await io.prefectura(), faltan = directa(st, mem, list, t, now); mem.d = mem.i; if (t.v) mem.v = 1; else delete mem.v; delete mem.c; bien = true;
      // Por un puerto que no está o quedó viejo no se deja de leer la tabla: una vez por hora, como mucho, se mira si RíoAlert tiene algo más nuevo de ese, sin tocar los demás.
      if (faltan.length && viejo(Date.parse(mem.x))) { mem.x = mem.i; try { entraRA(io, st, mem, await pedirRA(io), list, tope, faltan); } catch (e) { console.error('RíoAlert, puertos que faltan:', e?.message); } } } catch (e) { console.error('Prefectura, lectura directa:', e?.message); }
  } else if (hace < 54e4 && mem.d === mem.i) return mem.d; // la última salió bien: no hay nada nuevo que mirar hasta la próxima
  if (!bien) {
    try { j = await pedirRA(io); } catch (e) { falla = e; }
    // Sin memoria todavía: lo último que se supo es la medición más nueva guardada que no se leyó directo. Sin nada de eso y sin respuesta, se empieza a contar desde nuestra última lectura o desde ahora.
    let r = Date.parse(mem.r) || Math.max(0, ...list.map(z => st.regions[z.slug]?.lv).filter(x => x && !x.dir).map(x => Date.parse(x.at)).filter(t => t <= tope));
    // Atrasada, sigue así hasta que traiga algo más nuevo. Si dice «ok» se le da más tiempo, porque no avisa cada cuánto pregunta; y más si ya no dice nada, porque se mide cada 3 o 6 horas.
    const f = j?.fuentes?.find?.(f => f?.id === 'pna'), cortado = t => viejo(t, falla || mem.c ? 1 : Date.parse(f?.actualizadoEn) <= tope ? f.estado === 'ok' ? 3 : 1 : 8);
    if (!falla) try { if (r) mem.r = new Date(r).toISOString(); entraRA(io, st, mem, j, list, tope); r = Date.parse(mem.r); bien = true; } catch (e) { falla = e; }
    const corte = cortado(r ||= Date.parse(mem.d) || now); mem.r = new Date(r).toISOString(); if (corte) mem.c = 1; else delete mem.c;
  }
  const directo = !viejo(Date.parse(mem.d));
  if (directo ? mem.v : mem.c) st.pna = { ...mem.r && { r: mem.r }, ...mem.d && { d: mem.d }, ...mem.v && { v: 1 }, ...!directo && { c: 1 } }; else delete st.pna;
  // Que fallen las dos no es un error hasta que la última lectura directa tenga una hora. Mientras tanto, la hora de revisión es la de la última que salió bien, de cualquiera de las dos.
  if (!bien) { if (!directo) throw falla; const c = st.checked.levels; return Date.parse(c) > Date.parse(mem.d) && Date.parse(c) <= now ? c : mem.d; }
}
// Una medición que ya está cambia solo si esta respuesta no es más vieja que otra de RíoAlert y, si se leyó en la página de Prefectura, si RíoAlert recibió datos después de esa lectura. Las más nuevas entran siempre.
function entraRA(io, st, mem, j, list, tope, solo = list) {
  const q = ultimoDato(j, j.fuentes?.find?.(f => f?.id === 'pna'), list, tope), r = Date.parse(mem.r) || 0, d = Date.parse(mem.d);
  rioalert(io, st, mem, j, list, solo, old => q >= r && !(old.dir && q <= d)); mem.r = new Date(Math.max(r, q)).toISOString();
}
function rioalert(io, st, mem, j, list, solo, pisa) {
  const by = Object.fromEntries(j.datos.map(d => [d.localidad.id, d]));
  const updates = {}, tope = +io.now() + 6e5; let n = 0;
  // Hora en que la fuente actualizó sus datos: se guarda la primera vez que aparece cada medición.
  const pub = [j.fuentes?.find?.(f => f?.id === 'pna')?.actualizadoEn, j.origenGeneradoEn].find(s => Date.parse(s) <= tope) || null;
  for (const r of list) {
    const d = by[r.gauge], u = d?.estado?.ultima;
    // Una fecha del futuro taparía todas las mediciones siguientes.
    const cuando = typeof u?.medidoEn === 'string' ? Date.parse(u.medidoEn) : NaN; if (!esNum(u?.valor) || !(cuando <= tope)) continue; n++; if (!solo.includes(r)) continue;
    const R = { ...st.regions[r.slug] }, old = R.lv, v = d.estado.variacionM || {};
    const antes = old && Date.parse(old.at), misma = antes === cuando; if (antes > cuando && antes <= tope) continue;
    // Lo que el organismo corrigió entra corregido, también en los cambios que salen de compararse con eso (config/correcciones.js).
    const valor = corregida(r.slug, u.medidoEn, u.valor); if (misma && (!pisa(old) || old.dir && old.v === valor)) continue; // la misma medición: queda lo último que se supo, y si dice lo mismo, lo que se leyó en la página de Prefectura
    updates[r.slug] = R;
    // Si la fuente no dice el nivel, sale de los umbrales que ella misma publica (los de ahora o los últimos).
    const a = d.localidad.niveles?.alerta ?? old?.a ?? null, e = d.localidad.niveles?.evacuacion ?? old?.e ?? null, dicho = d.estado.estadoNiveles;
    const igual = misma && old.v === valor, dif = h => cambio(r.slug, u.medidoEn, u.valor, v['h' + h], h) ?? (igual ? old['d' + h] ?? null : null);
    const nivel = (valor === u.valor || a == null || e == null) && ['bajo_alerta', 'alerta', 'evacuacion'].includes(dicho) ? dicho : nivelDe(valor, a, e);
    const prev = antes > tope ? null : old && !misma ? { v: old.v, at: old.at } : old?.prev ?? null;
    R.lv = { v: valor, at: u.medidoEn, pub: misma && old.pub || pub, prev: prev && { ...prev, v: corregida(r.slug, prev.at, prev.v) }, d24: dif(24), d48: dif(48), d72: dif(72), a, e, st: nivel };
    if (igual && old.g && R.lv.d24 == null) R.lv.g = 1;
  }
  checkLevels(st, list, n, 'Niveles');
  Object.assign(st.regions, updates);
  for (const r of list) {
    const x = updates[r.slug]?.lv; if (!x) continue; const l = anotarNivel(mem, r.slug, x, +io.now()), s = sinSaltos(l, limiteSalto(r)), t = Date.parse(x.at);
    // RíoAlert también compara con el valor suelto: si fue ese, la cuenta se rehace con la medición de al lado.
    if (s.length < l.length) for (const h of [24, 48, 72]) {
      const k = 'd' + h; if (x[k] == null || !l.some(q => !s.includes(q) && q[1] === round(x.v - x[k]) && Math.abs(q[0] * 6e4 - t + h * HORA) <= 3 * HORA)) continue;
      const b = aHora(s, t - h * HORA, 3 * HORA); x[k] = b == null ? null : round(x.v - b);
    }
    cambios(x, s); marcarSalto(r, x, s);
  }
}

// --- Niveles diarios de la Dirección de Meteorología e Hidrología de Paraguay (una medición por día, sin umbrales)
const DMH_WEB = 'https://www.meteorologia.gov.py/', DMH = DMH_WEB + 'nivel-rio/';
const plus = (s, k) => new Date(Date.parse(s + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const cells = tr => [...tr.matchAll(/<span>([\s\S]{0,200}?)<\/span>/g)].map(m => m[1].replace(/<[^>]*>/g, '').trim());
const iso = s => { const m = /^(\d\d)-(\d\d)-(\d{4})$/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const met = s => { const m = /^(-?\d+(?:\.\d+)?) ?m$/.exec(s || ''); return m ? +m[1] : null; };
export function parseDmh(html, code) {
  const i = html.indexOf('code=' + code + '"'), a = html.lastIndexOf('<tr', i); if (i < 0 || a < 0) return null;
  const [, d, v, c, , mx] = cells(html.slice(a, i)), at = iso(d), x = met(v); if (!at || x == null) return null;
  const [m, md] = (mx || '').split('-->').map(s => s.trim()), dv = /^(-?\d+) ?cm$/.exec(c || '');
  return { at, v: x, d: dv ? +dv[1] / 100 : null, mx: met(m), mxd: iso(md) };
}
export function parseDmhDays(html) {
  const i = html.indexOf('id="theDataTable"'); if (i < 0) return [];
  return html.slice(i, i + 12000).split('<tr').slice(1).map(cells).map(([d, v]) => [iso(d), met(v)]).filter(p => p[0] && p[1] != null);
}
export async function dmh(io, st) {
  const html = await get(io, DMH + 'indexconvencional.php', 'text', 25000), list = REGIONS.filter(r => r.dmh), updates = {};
  const today = io.now().toISOString().slice(0, 10), pending = [], ports = [];
  for (const r of list) {
    const p = parseDmh(html, r.dmh), R = { ...st.regions[r.slug] };
    if (!p || !Number.isFinite(p.v) || !Number.isFinite(Date.parse(p.at)) || plus(p.at, 0) !== p.at || p.at > plus(today, 1)) continue;
    if (R.lv && R.lv.at.slice(0, 10) > p.at) continue;
    updates[r.slug] = R;
    const o = {}; (R.ser?.vals || []).forEach((v, i) => { if (v != null) o[plus(R.ser.from, i)] = v; });
    ports.push({ R, p, o });
    // Antes hist guardaba la fecha de la primera pagina.
    const asked = R.hist?.at === today ? R.hist.p : R.hist === today ? [1] : [];
    let page, oldest;
    for (let age = 44; age > 0; age--) {
      const n = 1 + Math.floor(age / 15);
      if (asked.includes(n)) continue;
      const date = plus(p.at, -age);
      if (o[date] != null) continue;
      oldest ??= date;
      if (!page || age === 1) page = n;
    }
    if (page) pending.push({ R, o, code: r.dmh, page, oldest, asked });
  }
  checkLevels(st, list, ports.length, 'DMH');
  // x: cuándo falló la última vez. Van al final, así dos puertos que no contestan no traban a los demás.
  pending.sort((a, b) => (a.R.hist?.x || 0) - (b.R.hist?.x || 0) || a.oldest.localeCompare(b.oldest));
  // Una pagina por puerto. Si falla, pool aisla el error y se conserva el indice.
  await pool(pending.slice(0, 2), 2, async ({ R, o, code, page, asked }) => {
    R.hist = { at: today, p: asked, x: +io.now() };
    const html = await get(io, DMH + 'vermas_convencional.php?code=' + code + '&page=' + page);
    for (const [date, value] of parseDmhDays(html)) o[date] = value;
    R.hist = { at: today, p: [...asked, page] };
  });
  for (const { R, p, o } of ports) {
    o[p.at] = p.v; const from = plus(p.at, -44), dif = k => o[plus(p.at, -k)] == null ? null : round(p.v - o[plus(p.at, -k)]);
    R.ser = { from, vals: Array.from({ length: 45 }, (_, i) => o[plus(from, i)] ?? null) };
    if (R.lv?.v !== p.v || R.lv.at.slice(0, 10) !== p.at) R.tr = R.cal = null; // con otra medición, la cuenta anterior ya no vale: se rehace en el minuto 37
    R.lv = { src: 'dmh', day: 1, v: p.v, at: p.at + 'T12:00:00-03:00', d24: dif(1) ?? p.d, d48: dif(2), d72: dif(3), a: null, e: null, st: null, mx: p.mx, mxd: p.mxd };
  }
  Object.assign(st.regions, updates);
}

// --- Pronóstico oficial del río Paraguay: la DMH publica un boletín en PDF con el nivel previsto día por día, a 7 días.
// La fecha de emisión está en el nombre del archivo. La página de publicaciones enlaza solo el último, así que se conserva el que ya teníamos si no aparece.
// Página y PDF se leen en corridas distintas, por los 10 ms de CPU. v: valores de cada ciudad; x: el PDF ya se intentó y no se pudo leer, así que antes se vuelve a mirar la página.
// n: boletín más nuevo cuyo PDF falta leer; mientras tanto se sigue mostrando el anterior, si le quedan días.
const BOLETIN = /https:\/\/www\.meteorologia\.gov\.py\/wp-content\/uploads\/\d{4}\/\d\d\/Boletin_Pronostico_RioParaguay_(\d{4})(\d\d)(\d\d)(?:-\d{1,2})?\.pdf(?=["'])/gi;
export async function dmhfc(io, st) {
  const hoy = new Date(io.now() - 108e5).toISOString().slice(0, 10), // El último día previsto todavía se muestra (hasta 7 días de emitido), pero un PDF que ya no trae días por delante no se baja.
    vale = (p, max = 7) => { const d = (Date.parse(hoy) - Date.parse(p?.em)) / 864e5; return d >= 0 && d <= max; };
  let f = st.dmhfc; if (f?.n && !vale(f)) f = st.dmhfc = { ...f.n, ...(f.x && { x: 1 }) };
  const falta = f?.n || (f && !(f.v && Object.keys(elegidos).every(z => f.v[z])) ? f : null); // también el que se leyó antes de sumar una ciudad: hasta leerlo de nuevo se muestra lo que hay
  if (falta && !f.x && vale(falta, 6)) {
    st.dmhfc = { ...f, x: 1 };
    const bytes = new Uint8Array(await get(io, falta.u, 'arrayBuffer', 25000));
    st.dmhfc = { em: falta.em, u: falta.u, v: await leerBoletin(bytes, falta.em) }; return;
  }
  const fallo = !!f?.x; if (fallo) { f = st.dmhfc = { ...f }; delete f.x; }
  const { raw, cut } = await get(io, DMH_WEB + 'publicaciones/', 'rss', 25000, 600000);
  if (cut || !raw.includes('/wp-content/uploads/') || !raw.includes('</html>')) throw new Error('DMH: formato distinto');
  let p = null; for (const [u, a, m, d] of raw.matchAll(BOLETIN)) {
    const em = a + '-' + m + '-' + d, t = Date.parse(em);
    if (t && new Date(t).toISOString().slice(0, 10) === em && em <= hoy && !(p?.em >= em)) p = { em, u };
  }
  if (f?.n && p?.u === f.u) { st.dmhfc = { em: f.em, u: f.u, v: f.v }; return; } // volvieron a enlazar el que ya leímos
  // Otro archivo del mismo día es una corrección. Si el último no se pudo leer, vale cualquiera más nuevo que el que se muestra.
  const ult = !fallo ? f?.n || f : f.v || !vale(p, 6) ? f : null;
  if (p && p.u !== ult?.u && !(ult?.em > p.em && ult.em <= hoy)) st.dmhfc = f?.v && vale(f) ? { em: f.em, u: f.u, v: f.v, n: p } : p;
}

// --- Pronóstico oficial del INA. Cada río puede fallar por separado.
export async function ina(io, st) {
  const now = io.now(), today = dia(now), ids = [312, 289];
  const res = await pool(ids, 2, async id => {
    const url = `https://alerta.ina.gob.ar/a5/sim/calibrados/${id}/corridas/last?format=json&var_id=2&includeProno=true`;
    return parseRun(await get(io, url, 'json'), id, now);
  });
  if (res.every(x => !x.ok)) throw res[0].reason;
  const bad = res.findIndex(x => !x.ok);
  st.inaPart = bad < 0 ? undefined : `1/2: INA ${ids[bad]}`;
  for (const x of res) if (x.ok) for (const [slug, fc] of Object.entries(x.value)) {
    const old = st.regions[slug]?.fc;
    if (!vigente(fc, today) || (old?.src === 'ina' && Date.parse(old.at) > Date.parse(fc.at))) continue;
    reg(st, slug).fc = fc;
  }
  for (const R of Object.values(st.regions)) if (R?.fc && !vigente(R.fc, today)) delete R.fc;
}

// --- Historia diaria (45 días) y respaldo de RíoAlert
const PAGE = { santa_fe_parana: 'santa-fe', rosario_parana: 'rosario', parana_parana: 'parana', la_paz: 'la-paz' };
const MES = { ene: '01', feb: '02', mar: '03', abr: '04', may: '05', jun: '06', jul: '07', ago: '08', sep: '09', oct: '10', nov: '11', dic: '12' };
const fecha = s => { const m = s.match(/(\d{1,2}) (\w{3})\w* (\d{4})/); return m && `${m[3]}-${MES[m[2]]}-${m[1].padStart(2, '0')}`; };
const num = s => { const m = s.match(/-?\d+,\d+/); return m ? +m[0].replace(',', '.') : null; };
export function parseIna(html) {
  const i = html.indexOf('Pronóstico oficial del INA'); if (i < 0) return null;
  const s = html.slice(i, i + 3000), end = s.indexOf('</table>'); if (end < 0) return null;
  const at = fecha((s.match(/Emitido el ([^·<]+)/i) || s.match(/emitida el ([^·<]+)/i) || [])[1] || '');
  const pts = [...s.slice(0, end).matchAll(/<tr><td>([^<]+)<\/td><td>[^<]*<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].map(m => {
    const [lo, hi] = m[3].split(' a '); return [fecha(m[1]), num(m[2]), num(lo || ''), num(hi || '')];
  }).filter(p => p[0] && p.slice(1).every(Number.isFinite));
  return at && pts.length ? { kind: 'semanal', at, pts } : null;
}
// El worker guarda el turno en su historial privado. Sin base, dura lo que dure el estado.
const turnos = new WeakMap();
export async function details(io, st, turno = {}) {
  // Si se pierde o se repite un turno, igual empezamos por los puertos que quedaron afuera.
  const now = io.now(), ports = REGIONS.filter(r => r.gauge), limit = 25;
  const from = turno.from ?? turnos.get(st) ?? Math.floor(+now / 108e5) * limit % ports.length;
  const list = ports.slice(from).concat(ports.slice(0, from)).slice(0, limit);
  turno.from = (from + list.length) % ports.length;
  turnos.set(st, turno.from);
  pruneFlow(st, now);
  const today = dia(now), age = +now - Date.parse(st.checked.ina);
  // El resto de las 50 consultas queda para D1 y, si hay bot, para los avisos.
  let pages = (io.max || 46) - list.length;
  const pageErrors = [];
  const res = await pool(list, 4, async r => {
    const { datos: d } = await get(io, `https://rioalert.com.ar/api/v1/localidades/${r.gauge}`, 'json');
    const R = { ...st.regions[r.slug] }, vals = d.serie?.valores || [], cut = vals.slice(-45);
    if (vals.length) {
      const from = new Date(d.serie.desde + 'T12:00:00Z'); from.setUTCDate(from.getUTCDate() + vals.length - cut.length);
      R.ser = { from: from.toISOString().slice(0, 10), vals: cut };
    }
    if (R.fc?.src === 'ina' && age >= 0 && age < 864e5) return R;
    const p = d.previsionCortoPlazo;
    const pts = p?.estado === 'vigente' && Number.isFinite(Date.parse(p.emitidoEn)) && Array.isArray(p.puntos) ? p.puntos.map(x => [x.fecha, x.valor, x.inferior, x.superior]).filter(q => q[0] && q.slice(1).every(Number.isFinite)) : [];
    if (pts.length) R.fc = { kind: 'diario', at: p.emitidoEn, pts };
    else if (d.estado?.pronosticoOficialVigente) {
      try {
        if (pages-- <= 0) throw new Error('INA: límite de consultas');
        const f = parseIna(await get(io, `https://rioalert.com.ar/puertos/${PAGE[r.gauge] || r.gauge.replace(/_/g, '-')}`));
        if (!f) throw new Error('INA: formato distinto');
        R.fc = f;
      } catch (reason) { pageErrors.push({ reason }); }
    } else delete R.fc;
    return R;
  });
  const bad = res.filter(x => !x.ok);
  if (bad.length === list.length) throw bad[0].reason;
  bad.push(...pageErrors);
  const updates = {};
  list.forEach((r, i) => {
    const R = res[i].ok ? res[i].value : { ...st.regions[r.slug] };
    if (!res[i].ok && !R.fc) return;
    if (!vigente(R.fc, today)) {
      const old = st.regions[r.slug]?.fc;
      if (old?.src === 'ina' && vigente(old, today)) R.fc = old;
      else delete R.fc;
    }
    updates[r.slug] = R;
  });
  Object.assign(st.regions, updates);
  st.partial = bad.length ? `${bad.length}/${list.length}: ${String(bad[0].reason?.message || bad[0].reason).slice(0, 60)}` : undefined;
}

// --- Caudal diario GloFAS. El orden de las celdas identifica cada respuesta.
const slugs = Object.keys(CELLS);
const floodUrl = 'https://flood-api.open-meteo.com/v1/flood?latitude=' + slugs.map(s => CELLS[s][0]).join()
  + '&longitude=' + slugs.map(s => CELLS[s][1]).join() + '&daily=river_discharge&past_days=45&forecast_days=15';

function pruneFlow(st, now) {
  // q.from es siete días anterior al día del pronóstico (UTC).
  const oldest = new Date(+now - 10 * 864e5).toISOString().slice(0, 10);
  for (const [slug, r] of Object.entries(st.regions)) if (r.q && (!(slug in CELLS) || r.q.from < oldest)) delete r.q;
}

function compareFlow(values, start, ser) {
  if (!ser?.vals?.length) return { n: 0, c: null };
  const offset = (Date.parse(ser.from) - start) / 864e5;
  // Pearson en una pasada sobre los días comunes, sin incluir hoy ni redondear.
  let n = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
  for (let i = Math.max(0, offset); i < 45 && i - offset < ser.vals.length; i++) {
    const x = values[i], y = ser.vals[i - offset];
    if (x == null || !Number.isFinite(y)) continue;
    const dx = x - mx, dy = y - my;
    n++;
    mx += dx / n;
    my += dy / n;
    xx += dx * (x - mx);
    yy += dy * (y - my);
    xy += dx * (y - my);
  }
  return { n, c: xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : null };
}

// Una correlación alta en 45 días no alcanza: el modelo puede dar por pasado el pico mientras el río sigue subiendo.
// Se comparan también el último día y los últimos tres, en centímetros enteros; si van para lados distintos, el pronóstico no se muestra.
function sameWay(values, start, ser, lv) {
  const day = i => new Date(start + i * 864e5).toISOString().slice(0, 10), level = {};
  ser?.vals?.forEach((v, i) => { if (Number.isFinite(v)) level[day((Date.parse(ser.from) - start) / 864e5 + i)] = v; });
  if (Number.isFinite(lv?.v)) level[lv.at.slice(0, 10)] = lv.v;
  let b = 45; while (b > 42 && level[day(b)] == null) b--;
  const agree = (days, cm) => {
    // Si el último día es el de la última medición, vale su propio cambio en 24 o 72 horas; si no, la diferencia entre promedios diarios.
    const own = lv?.at?.slice(0, 10) === day(b) ? lv?.[days === 1 ? 'd24' : 'd72'] : null, rise = Math.round((Number.isFinite(own) ? own : level[day(b)] - level[day(b - days)]) * 100), a = values[b - days], z = values[b];
    if (!Number.isFinite(rise) || !Number.isFinite(a) || !Number.isFinite(z) || a <= 0) return false;
    return !(rise >= cm && z / a < .995 - 1e-9) && !(rise <= -cm && z / a > 1.03 + 1e-9);
  };
  return agree(3, 5) && agree(1, 3);
}
export async function flow(io, st) {
  const now = io.now();
  pruneFlow(st, now);
  const rows = await get(io, floodUrl, 'json');
  if (!Array.isArray(rows) || rows.length !== slugs.length) throw new Error('GloFAS: cantidad distinta');
  const start = (Math.floor(+now / 864e5) - 45) * 864e5;
  const dates = Array.from({ length: 60 }, (_, i) => new Date(start + i * 864e5).toISOString().slice(0, 10));
  // Validar el lote entero antes de reemplazar un solo pronóstico.
  const updates = slugs.map((slug, i) => {
    const [lat, lon] = CELLS[slug], row = rows[i];
    if (!Number.isFinite(row?.latitude) || !Number.isFinite(row.longitude) ||
        row.latitude < lat - 0.1 || row.latitude > lat + 0.1 || row.longitude < lon - 0.1 || row.longitude > lon + 0.1)
      throw new Error('GloFAS: ubicación distinta');
    const { time, river_discharge: values } = row.daily || {};
    if (!Array.isArray(time) || !Array.isArray(values) || time.length !== 60 || values.length !== 60 ||
        dates.some((day, j) => time[j] !== day || (values[j] !== null && !Number.isFinite(values[j]))))
      throw new Error('GloFAS: serie inválida');
    const vals = values.slice(38).map(v => v === null ? null : Math.round(v));
    if (vals.every(v => v === null)) return null;
    const own = st.regions[slug]?.ser;
    const ser = own?.vals?.some(Number.isFinite) ? own : st.regions[BY_SLUG[slug].ref]?.ser;
    const { n, c } = compareFlow(values, start, ser);
    const from = own?.vals?.length ? slug : BY_SLUG[slug].ref;
    const ok = n >= 14 && c >= 0.8 && !vals.slice(7, 13).includes(null) && sameWay(values, start, ser, st.regions[from]?.lv);
    return { from: dates[38], vals, ok: ok ? 1 : 0, c: round(c) };
  });
  slugs.forEach((slug, i) => {
    if (updates[i]) reg(st, slug).q = updates[i];
    else if (st.regions[slug]) delete st.regions[slug].q;
  });
}

// --- Tiempo actual, lluvia y pronóstico de 7 días (Open-Meteo): una consulta para todas las zonas
function locations(st, a, build) {
  if (!Array.isArray(a) || a.length !== REGIONS.length) throw new Error('Open-Meteo: cantidad distinta');
  const updates = REGIONS.map((r, i) => {
    const w = a[i];
    if (!Number.isFinite(w?.latitude) || !Number.isFinite(w.longitude) || Math.abs(w.latitude - r.lat) > 1 || Math.abs(w.longitude - r.lon) > 1) throw new Error('Open-Meteo: ubicación distinta');
    return build(r, i);
  });
  REGIONS.forEach((r, i) => Object.assign(reg(st, r.slug), updates[i]));
}
export async function weather(io, st) {
  const params = new URLSearchParams({
    latitude: REGIONS.map(r => r.lat).join(), longitude: REGIONS.map(r => r.lon).join(),
    current: 'temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m',
    hourly: 'precipitation', past_hours: 24, forecast_hours: 26,
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max,apparent_temperature_max',
    past_days: 7, forecast_days: 7, timezone: 'auto', // días y horas de cada lugar
  });
  const u = new URL('https://api.open-meteo.com/v1/forecast?' + params);
  const a = await get(io, u, 'json');
  locations(st, a, (r, i) => {
    const w = a[i], c = w.current, d = w.daily, h = w.hourly.precipitation, n = w.hourly.time.findIndex(t => t > c.time);
    // Si falta alguna hora no hay total: un hueco no es "0 mm".
    const sum = x => x.length === 24 && x.every(Number.isFinite) ? round(x.reduce((p, q) => p + q, 0), 1) : null;
    return { wx: { at: c.time + offset(w.utc_offset_seconds), t: round(c.temperature_2m, 0), ap: round(c.apparent_temperature, 0), p: c.precipitation, code: c.weather_code, w: round(c.wind_speed_10m, 0), g: round(c.wind_gusts_10m, 0),
      p24: sum(h.slice(Math.max(0, n - 24), n)), n24: sum(h.slice(n, n + 24)),
      days: d.time.map((t, k) => [t, d.precipitation_sum[k], d.precipitation_probability_max[k], d.weather_code[k], round(d.temperature_2m_min[k], 0), round(d.temperature_2m_max[k], 0), round(d.wind_gusts_10m_max[k], 0), round(d.apparent_temperature_max[k], 0)]) } };
  });
}

const offset = s => (s < 0 ? '-' : '+') + new Date(Math.abs(s) * 1000).toISOString().slice(11, 16);

// --- Falta de lluvia: lo que llovió en 30 y 90 días contra lo normal de esos mismos días (dos veces por día)
export async function dry(io, st) {
  let incomplete = 0;
  const a = await get(io, `https://api.open-meteo.com/v1/forecast?latitude=${REGIONS.map(r => r.lat)}&longitude=${REGIONS.map(r => r.lon)}&daily=precipitation_sum&past_days=90&forecast_days=1&timezone=auto`, 'json');
  locations(st, a, (r, i) => {
    const t = a[i].daily?.time?.slice(0, 90) || [], v = a[i].daily?.precipitation_sum?.slice(0, 90) || [], N = NORMALS[r.slug];
    if (t.length < 90 || v.filter(Number.isFinite).length < 88) {
      if (++incomplete > a.length / 2) throw new Error('Open-Meteo: lluvia incompleta');
      return {};
    }
    const sum = n => round(v.slice(-n).reduce((p, q) => p + (q || 0), 0), 0), nor = n => round(t.slice(-n).reduce((p, d) => p + N[+d.slice(5, 7) - 1], 0), 0);
    return { dry: { at: t[89], r30: sum(30), n30: nor(30), r90: sum(90), n90: nor(90) }, rain: { from: t[45], vals: v.slice(45).map(x => round(x, 1)) } };
  });
}

// --- Sismos de magnitud 4,5 o más en los últimos 7 días (USGS)
export async function quakes(io, st) {
  const from = new Date(+io.now() - 7 * 864e5).toISOString().slice(0, 19);
  const j = await get(io, `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minmagnitude=4.5&starttime=${from}&minlatitude=-56&maxlatitude=13&minlongitude=-82&maxlongitude=-34&orderby=time&limit=60`, 'json');
  if (!Array.isArray(j.features)) throw new Error('USGS: formato distinto');
  st.quakes = j.features.filter(q => Number.isFinite(q.properties?.mag) && q.geometry?.coordinates?.length > 1 && okUrl(q.properties.url)).map(({ properties: p, geometry: g }) => ({ m: round(p.mag, 1), at: new Date(p.time).toISOString(), lat: round(g.coordinates[1]), lon: round(g.coordinates[0]), z: round(g.coordinates[2], 0), p: String(p.place || '').slice(0, 80), ts: p.tsunami ? 1 : undefined, u: p.url }));
}

// --- Alertas del SMN (Argentina): se cruza el polígono de cada alerta con cada zona
const inside = (y, x, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [e, f] = p[j]; if ((b > x) !== (f > x) && y < (e - a) * (x - b) / (f - b) + a) c = !c; } return c; };
const tag = (t, k) => dec((t.match(new RegExp(`<${k}>([^<]*)`)) || [])[1] || '');
const AR = REGIONS.filter(r => ['AR', 'PY', 'UY', 'BR'].includes(r.cc));
// El SMN publica la lista a veces como RSS y a veces como página: en los dos casos sirven los enlaces a cada aviso.
export function smnLinks(s) {
  if (!/<rss|<channel|RSS CAP/i.test(s.slice(0, 2500))) throw new Error('SMN: formato distinto');
  return [...new Set(s.match(/https:\/\/ssl\.smn\.gob\.ar\/feeds\/CAP\/[^"'<>\s]+\.xml/g) || [])];
}
// El polígono es aproximado y la zona es un punto. A esta escala alcanza con ajustar la longitud a la latitud del punto.
const KM = 5, margen = KM / 6371 * 180 / Math.PI;
// Hasta un polígono que antes no tocaba nada puede alcanzar una zona nueva.
const marcaSmn = 1 + linkId(JSON.stringify([KM, AR.map(r => [r.slug, r.lat, r.lon])]));
function cerca(y, x, p, cos) {
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[j][0] - y, b = (p[j][1] - x) * cos, dy = p[i][0] - p[j][0], dx = (p[i][1] - p[j][1]) * cos;
    // La proyección se limita al segmento, incluso si se repite un vértice.
    const len = dy * dy + dx * dx, t = len ? Math.max(0, Math.min(1, -(a * dy + b * dx) / len)) : 0;
    if ((a + t * dy) ** 2 + (b + t * dx) ** 2 <= margen ** 2) return true;
  }
  return false;
}
// Un aviso CAP: sus polígonos y la forma de leer cada dato. Si no está completo, falla. La DMH antepone "cap:" a cada etiqueta.
function readCap(raw) {
  const t = raw.replace(/<!--[\s\S]*?-->/g, '').replace(/<(\/?)cap:/g, '<$1'), ex = tag(t, 'expires');
  if (!/^\s*(?:<\?[^>]*\?>\s*)*<alert(?=[\s>])/.test(t) || !/<\/alert>\s*$/.test(t) || !t.includes('</expires>') || !Number.isFinite(Date.parse(ex))) throw new Error('CAP');
  const polys = [...t.matchAll(/<polygon>([^<]+)<\/polygon>/g)].map(m => m[1].trim().split(/\s+/).map(s => s.split(',').map(x => x ? Number(x) : NaN)));
  if (!polys.length || polys.some(p => p.length < 3 || p.some(q => q.length !== 2 || !q.every(Number.isFinite)))) throw new Error('CAP');
  const areas = polys.map(p => {
    let south = Infinity, north = -Infinity, west = Infinity, east = -Infinity;
    for (const [y, x] of p) {
      south = Math.min(south, y); north = Math.max(north, y);
      west = Math.min(west, x); east = Math.max(east, x);
    }
    return ({ lat: y, lon: x }) => {
      if (y < south - margen || y > north + margen) return false;
      const cos = Math.cos(y * Math.PI / 180), ancho = margen / cos;
      if (x < west - ancho || x > east + ancho) return false;
      return inside(y, x, p) || cerca(y, x, p, cos);
    };
  });
  return { ex, infos: (t.match(/<info[\s>]/g) || []).length, get: k => tag(t, k), regs: list => list.filter(r => areas.some(contains => contains(r))).map(r => r.slug) };
}
export async function alertsSmn(io, st, seen = {}) {
  const rss = await get(io, 'https://ssl.smn.gob.ar/CAP/AR.php'); const links = smnLinks(rss).filter(l => /_Llanura_/.test(l));
  links.sort((a, b) => /Viento/.test(a) - /Viento/.test(b));
  const keep = {}; for (const l of links) if (l in seen) keep[l] = seen[l];
  // Tras cinco fallos se guarda la hora del próximo intento con signo negativo.
  const now = +io.now(), unread = l => !(l in keep) || keep[l] < 0;
  const pending = l => (keep[l]?.m ?? keep[l]) !== marcaSmn;
  const olds = links.filter(l => !unread(l) && pending(l));
  // Hasta 20 XML por defecto, 15 si el worker también envía avisos.
  const limit = Math.min(40, io.smnLimit ?? 20);
  // Se empieza cada vez por otra: las que fallan no tapan a las demás.
  const from = olds.length && Math.floor(now / 3e5) % olds.length;
  const todo = links.filter(l => unread(l) && (!keep[l] || keep[l] >= -now))
    .sort((a, b) => (keep[b] || 0) - (keep[a] || 0)).concat(olds.slice(from), olds.slice(0, from)).slice(0, limit);
  const got = await pool(todo, 6, async l => {
    const c = readCap(await get(io, l)), regs = c.regs(AR), on = ['onset', 'effective', 'sent'].map(c.get).find(x => Number.isFinite(Date.parse(x)));
    if (!on) throw new Error('CAP');
    return regs.length ? { ev: c.get('event'), sev: c.get('severity'), on, ex: c.ex, d: c.get('description'), regs, src: 'SMN', u: 'https://www.smn.gob.ar/alertas', m: marcaSmn } : marcaSmn;
  });
  todo.forEach((l, i) => {
    if (!got[i].ok && !unread(l)) return;
    const n = (keep[l] || 0) - 1;
    keep[l] = got[i].ok ? got[i].value : n <= -5 ? -(now + 18e5) : n;
  });
  const missing = links.filter(pending).length;
  const fresh = Object.values(keep).filter(x => x && typeof x === 'object').map(({ m, ...x }) => x);
  const alerts = merge(fresh);
  // El aviso guardado puede tener la descripción recortada, pero conserva su id original.
  if (missing) for (const a of live(io, st.alerts.filter(a => a.src === 'SMN'))) {
    const current = alerts.find(b => b.id === a.id);
    if (current) current.regs = [...new Set([...current.regs, ...a.regs])];
    else alerts.push({ ...a, d: (a.d || '').slice(0, 1200) });
  }
  st.alerts = live(io, [...alerts, ...st.alerts.filter(a => a.src !== 'SMN')]);
  if (missing) (st.miss ??= {}).alertsSmn = missing;
  else if (st.miss) delete st.miss.alertsSmn;
  return keep;
}
function merge(list) {
  const m = new Map();
  for (const a of list) {
    const ev = a.ev || '', key = JSON.stringify([a.src, ev, a.on, a.ex, a.sev, a.d || '']);
    const old = m.get(key);
    if (old) old.regs = [...new Set([...old.regs, ...a.regs])];
    else {
      let h = 2166136261;
      for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
      m.set(key, { ...a, ev, d: (a.d || '').slice(0, 1200), id: a.src + '-' + (h >>> 0).toString(36), regs: [...a.regs] });
    }
  }
  return [...m.values()];
}
const live = (io, list) => list.filter(a => Date.parse(a.ex) > +io.now()).sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0);

// --- Avisos oficiales de Brasil, Paraguay, Uruguay, Bolivia, Perú y Ecuador (Organización Meteorológica Mundial)
const OID = { 76: ['BR', 'INMET'], 600: ['PY', 'DMH'], 858: ['UY', 'INUMET'], 68: ['BO', 'SENAMHI'], 604: ['PE', 'SENAMHI'], 218: ['EC', 'INAMHI'], 152: ['CL', 'DMC'], 170: ['CO', 'IDEAM'], 862: ['VE', 'INAMEH'] };
const wmoId = /^(?:urn:oid:)?2\.49\.0\.\d+\.(\d+)\./;
// Son unas 1900 alertas y usamos unas 30: se leen solo las nuestras. Si algo no tiene la forma de siempre, se lee el archivo entero.
// Las comillas internas van escapadas, también en areaDesc: estas marcas no pueden aparecer dentro de un texto.
function scanWmo(t) {
  const head = /^\{"itemCount": (0|[1-9]\d*), "lastUpdated": "[\d :-]+", "items": \[/.exec(t);
  if (!head || !t.endsWith(']}')) return;
  const prefix = new RegExp(wmoId.source.slice(1), 'y');
  const items = [], key = '"id": "';
  let pos = head[0].length, rows = 0, count = 0, i;
  while ((i = t.indexOf(key, pos)) !== -1) {
    pos = i + key.length;
    rows++;
    prefix.lastIndex = pos;
    const match = prefix.exec(t);
    if (!match) continue;
    count++;
    if (!OID[match[1]]) continue;
    const start = t.lastIndexOf('{"', i), next = t.indexOf('}, {"', pos);
    const end = next < 0 ? t.length - 2 : next + 1;
    if (start < 0) return;
    let item;
    try { item = JSON.parse(t.slice(start, end)); } catch { return; }
    if (item.id !== t.slice(pos, t.indexOf('"', pos))) return;
    items.push(item);
  }
  if (rows === +head[1]) return { items, rows, count };
}
function readWmo(t, bad) {
  const fast = scanWmo(t);
  if (fast) return fast;
  let j;
  try { j = JSON.parse(t); } catch { throw bad; }
  const items = Array.isArray(j) ? j : Object.values(j || {}).find(a => Array.isArray(a) && a.length >= 100);
  if (!items) throw bad;
  return { items, rows: items.length };
}
// La DMH de Paraguay no nombra los departamentos ("Mapa 1 - Naranja"): la zona está solo en el polígono del aviso original, y su dirección sale de la hora que lleva el id.
const SEV = ['', 'Minor', 'Moderate', 'Severe', 'Extreme'], PY = REGIONS.filter(r => r.cc === 'PY'), marcaDmh = 1 + linkId(JSON.stringify([KM, PY.map(r => [r.slug, r.lat, r.lon])]));
const dmhCap = id => { const m = /\.600\.0\.(\d{4})((?:\.\d{1,2}){5})$/.exec(id); return m && `https://cap-sources.s3.amazonaws.com/py-dmh-es/${m[1]}${m[2].replace(/\.(\d+)/g, (_, n) => '-' + n.padStart(2, '0'))}.xml`; };
// Cada aviso se lee una sola vez y queda en seen (un número: intentos fallidos). Con otra lista de zonas (m) se lee de nuevo; mientras tanto, o si falla (f), vale lo ya leído. list: [id, aviso con las zonas que se hayan encontrado por nombre].
// Hasta cuatro por corrida, para no pasar el límite de CPU: primero los que no fallaron y, entre ellos, los más graves.
async function readDmh(io, list, seen) {
  const keep = {}; for (const [id] of list) if (id in seen) keep[id] = seen[id];
  const read = id => typeof keep[id] === 'object', al = id => keep[id]?.m === marcaDmh, veces = id => (read(id) ? keep[id].f : keep[id]) || 0, out = []; let missing = 0;
  const todo = list.filter(([id]) => !al(id) && dmhCap(id)).sort(([i, a], [j, b]) => read(i) - read(j) || veces(i) - veces(j) || SEV.indexOf(b.sev) - SEV.indexOf(a.sev)).slice(0, 4);
  const dura = (on, ex) => Date.parse(on) < Date.parse(ex); // falso también si falta una fecha
  const got = await pool(todo, 4, async ([id, a]) => {
    const c = readCap(await get(io, dmhCap(id), 'text', 8000)), at = Date.parse(c.get('onset'));
    const on = Number.isFinite(at) ? new Date(at).toISOString() : a.on, ex = dura(a.ex, c.ex) ? a.ex : new Date(c.ex).toISOString();
    // Siempre trae un solo bloque: con dos no se sabría qué polígono va con qué color.
    if (c.infos > 1 || !dura(on, ex)) throw new Error('CAP');
    return { regs: c.regs(PY), d: c.get('description').slice(0, 1200).replace(/ (?=• )/g, '\n') || a.d, on, ex, m: marcaDmh };
  });
  todo.forEach(([id], i) => { keep[id] = got[i].ok ? got[i].value : read(id) ? { ...keep[id], f: veces(id) + 1 } : veces(id) + 1; });
  for (const [id, a] of list) {
    if (!al(id)) missing++;
    const { m, f, ...leido } = read(id) ? keep[id] : {};
    // La DMH escribe sin tildes y repite el tipo de evento al final: si el nombre está en la tabla, sale bien escrito también en Telegram.
    const x = { ...a, ev: evento(a.ev, 'es') || a.ev, ...leido };
    if (x.regs.length && dura(x.on, x.ex)) out.push(x);
  }
  return { keep, out, missing };
}
export async function alertsWmo(io, st, seen = {}) {
  const t = await get(io, 'https://severeweather.wmo.int/v2/json/wmo_all.json');
  const bad = new Error('WMO: formato distinto');
  const { items, rows, count: matched } = readWmo(t, bad);
  const out = [], dmh = [], now = +io.now(), areas = {};
  const iso = s => typeof s === 'string' && s ? s.replace(' ', 'T') + (/(Z|[+-]\d\d:?\d\d)$/i.test(s) ? '' : 'Z') : '';
  let count = matched ?? 0;
  for (const a of items) {
    const match = typeof a?.id === 'string' && wmoId.exec(a.id);
    if (!match) continue;
    if (matched == null) count++;
    const country = OID[match[1]];
    if (!country) continue;
    const [cc, src] = country, ex = iso(a.expires);
    // Un aviso de Paraguay sin vencimiento legible sigue: el original lo dice.
    if (!(Date.parse(ex) > now) && !(cc === 'PY' && Number.isNaN(Date.parse(ex)))) continue;
    const d = String(a.headline || ''), area = String(a.areaDesc || '') + ' ' + d;
    const zones = areas[cc] ??= REGIONS.filter(r => r.cc === cc).map(r => [r.slug, (r.area || r.prov).split('|')]);
    const regs = [];
    const todas = cc === 'EC' && String(a.areaDesc).trim() === 'Ecuador'; // aviso para todo el país
    for (const [slug, names] of zones) if (todas || names.some(x => area.includes(x))) regs.push(slug);
    const x = { ev: typeof a.event === 'string' ? a.event : '', sev: SEV[a.s] || '', on: iso(a.effective || a.sent), ex, d, regs, src, u: 'https://severeweather.wmo.int/' };
    if (cc === 'PY') dmh.push([a.id, { ...x, u: DMH_WEB }]); else if (regs.length) out.push(x);
  }
  if (count < 100 || count < rows / 2) throw bad;
  const py = await readDmh(io, dmh, seen);
  st.alerts = live(io, [...st.alerts.filter(a => a.src === 'SMN'), ...merge([...out, ...py.out])]);
  // Solo Paraguay queda en duda: los demás países se leyeron enteros.
  if (py.missing) (st.miss ??= {}).dmhCap = py.missing;
  else if (st.miss) delete st.miss.dmhCap;
  return py.keep;
}

// --- Noticias: título, medio, hora y enlace. Nunca el texto completo.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', laquo: '«', raquo: '»', iexcl: '¡', iquest: '¿', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ' };
export const dec = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return Object.hasOwn(ENT, e) ? ENT[e] : m;
  const n = Number('0' + e.slice(1));
  return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : m;
}).replace(/<[^<>]{0,400}>/g, ' ').replace(/\s+/g, ' ').trim();
// Qué noticia sirve: tiene que hablar de un peligro concreto (agua, calor, sequía, luz, fuego, tierra) y no de otra cosa que lo menciona de paso.
const FLOOD = /\bsudestadas?\b|\binund(a|á|o|ó)|(avance|crecida|altura|nivel|agua)s? del r[ií]o|crecidas?\b|crecient|evacuad|evacuar|evacuaci|evac[uú][aeoó]|autoevacu|(?:est[aá]n?|qued[oó]|quedaron|siguen?|contin[uú]an?) bajo (?:el )?agua|anegad|anegami|desbord|emergencia h[ií]drica|alerta h[ií]drica|alagament|enchente|desabrigad|desalojad|damnificad/i;
// Con /iu también cuentan la ese larga y el signo Kelvin en los límites de palabra.
const FLOOD_U = new RegExp(FLOOD.source, 'iu');
const OTHER = /ola de calor|onda de calor|altas temperaturas|calor (extremo|mortal|agobiante)|golpe de calor|temperaturas? (r[eé]cord|extrema)|sequ[ií]a|estiagem|seca (na|no|hist|extrema|severa)|crisis h[ií]drica|racionamiento|cortes? de (luz|energ)|apag(ones|[oó]n)\b|apag[aã]o|incendios? forestal|inc[eê]ndios? florest|queimadas|deslizamiento|deslizamento|derrumbe|hua[iy]cos?\b|aluvi[oó]n|lluvias? (intensa|fuerte|torrencial)|chuvas? (forte|intensa)|(por|a|causad[oa]s por) las (fuertes |intensas )?lluvias|(alerta|aviso)s? (roj|naranj|amarill|meteorol|vermelh|laranj|amarel).{0,60}(lluvia|tormenta|viento|calor|chuva|tempest)|(fen[oó]meno (de )?)?el ni[nñ]o\b(?=.{0,70}(lluvia|sequ|inund|energ|muert|fallec|alert|emergenc|afectad|damnif|evacu))/i;
const RIVER_LEVEL = /r[ií]o (paraguay|paran[aá]|uruguay|pilcomayo|bermejo|cuareim|luj[aá]n|de la plata|iguaz[uú])(?!\p{L}).{0,60}(metros|nivel|altura|sub[ieó]|baj[aóo]|creci|r[eé]cord|marca|amenaza|pico|alert|desastre|cr[ií]tic)/iu;
const flood = t => {
  if ((/[ſK]/.test(t) ? FLOOD_U : FLOOD).test(t) || (/r[ií]o (?:par|uru|pil|ber|cua|igu|luj|de la pla)/i.test(t) && RIVER_LEVEL.test(t))) return true;
  const i = t.search(/defensas?\b/i);
  return i >= 0 && /agua|r[ií]o|coster/i.test(t.slice(i));
};
// Tormentas, granizo y viento: un hecho o un aviso. «Temporal» también es adjetivo y «tormenta» se usa en sentido figurado: eso se saca antes de mirar.
// Expresiones cortas y sin /u: la primera vez que se usan hay que compilarlas, y eso cuenta en el límite de proceso.
const STORMY = /torment|tempora|graniz|vendaval|tornado|diluvio|lluvi|vientos?\b|r[aá]fag|[aá]rboles|techos|ciclone/i;
const FIGURE = /(?:tormentas?|temporal(?:es)?) (?:pol[ií]tic|financier|perfect|solar|cambiari|intern|medi[aá]tic|judicial|econ[oó]mic)[a-záéíóú]*|ojo de la tormenta|(?:lluvia|diluvio) de (?:cr[ií]tic|denunci|goles|estrellas|inversi|quej|memes|elogi|reclam|insult|regalos|papel|balas|tiros)[a-záéíóú]*|\b(?:contrat|emple|trabaj|cierre|corte|suspensi|cese|refugi|soluci|alivio|medida|traslad|residenci|permis|prohibici|reubicaci|desv[ií]o|estad[ií]a|personal|car[aá]cter|forma|manera)[a-záéíóúñ]* (?:temporal(?:es)?|temporaria)/gi;
const HARD = '(?:fuertes?|violent[oa]s?|intens[oa]s?|fero(?:z|ces)|sever[oa]s?|brutal(?:es)?|impresionantes?|tremend[oa]s?|breves?|gran(?:des)?)', BLOW = '(?:tormentas?|temporal(?:es)?|vendaval(?:es)?)';
const STORM = [/\bgraniz(?:o|ó|os|adas?|ada)(?![a-zñ])|\btornados?\b|\bvendaval|\bdiluvio\b|\btemporais\b|\bciclone (?:extratropical|bomba)/i, /(?:cayeron|ca[ií]da de|derrib|voladuras? de|volaron)[^.;:]{0,30}(?:[aá]rboles|techos)/i,
  new RegExp('\\b' + HARD + ' ' + BLOW + '\\b|\\b' + BLOW + ' (?:muy )?' + HARD + '\\b', 'i'),
  new RegExp('\\b(?:' + BLOW + '|lluvias?|vientos?|r[aá]fagas) (?:que )?(?:azot|golpe|castig|arras|caus|dej[oóa]|provoc|sorprend|afect|derrib|destr)|\\b(?:tras|por|durante) (?:el|la|las|los|una?) ' + BLOW + '\\b', 'i'),
  /\b(?:alertas?|avisos?)\b[^.;:]{0,25} (?:por|de|para) [^.;:]{0,45}(?:tormentas?|lluvias?|vientos?|r[aá]fagas)\b/i];
export const storm = t => { if (!STORMY.test(t)) return false; const x = t.replace(FIGURE, ' '); return STORM.some(re => re.test(x)); };
const WARN = /alertas? meteorol[oó]gic|\br[ií]o\b.{0,60}(?:nivel|altura|cota) de alerta\b/i;
const HAZ = t => flood(t) || OTHER.test(t) || storm(t) || (/alerta/i.test(t) && WARN.test(t));
// En los diarios de la zona el título puede no nombrar el peligro ("el agua cortó los accesos"): entonces debe hablar de sus efectos y el resumen, del peligro.
const EFFECT = /\bagua\b|afectad|afectaci|aislad|aislamiento|albergue|refugi|centros? de evac|\brutas?\b|puente|defensa|bombas|asistencia|suspend.{0,20}clase|sin (luz|agua)|electric/i;
// Lo que menciona el tema pero no ayuda a nadie: espectáculo, deporte, fiestas, policiales, frases de políticos, publicaciones automáticas
const NOISE = /\bmessi\b|scaloni|\bDT\b|f[uú]tbol|futebol|mundialista|copa am[eé]rica|corrida|marat[oó]n|maratona|s[aã]o silvestre|reality|farándula|famos[oa]s|novela|hor[oó]scopo|quiniela|loter[ií]a|noche blanca|carnaval|recital|festival|premio|finalista|celebridad|influencer|viral|yarar[aá]|clickbait|\bspoiler\b|robo|robad|aprehend|homicid|narco|hist[oó]ria de amor|paseos gratuitos|c[aá]mara de comercio|bolsa de valores|acciones de|encuesta|elecciones|candidat|sal[aá]rio m[ií]nimo|cuidar la piel|sector privado|p[aá]g\. ?\d|corte suprema|\$libra\b|criptomoneda|\bIA:|#IA\b|im[aá]gen(?:es)? (?:de|con|hechas? con) IA\b|🤖|ar-condicionado|\(O\)\s*$/i;
const QUOTE = /^(la |el )?[\p{Lu}][\p{L}.]*( [\p{Lu}][\p{L}.]*){0,3}: ?[«"“'‘]/u;
const POLIT = /milei|gobernador|governador|intendent|diputad|senador|ministr|concejal|presidente\b|vald[eé]s|zdero|\bnoboa\b|\blula\b|peronis|\bUCR\b|uni[oó]n por la patria|oposici[oó]n|legislador|romero feris/i;
const VISIT = /visit|recorr|sobrevol|viaj|lleg[aóo]\b|se re[uú]n|encabez|exig|cuestion|critic|defend|denunci|reclam|promet|balance|agradec|expres|saluda|felicit/i;
// Opiniones, saludos y apoyos: no dicen qué pasa ni qué hacer.
const SOFT = /solidaridad|solidariedade|serenidad|defendiendo|les apuesto|\bvota\b|ignora los? alertas?|mi opini[oó]n|no informan|qu[eé] verg[uü]enza|me pregunto|entrega tractores|batalla descomunal/i;
const FACT = /evacu|albergue|refugi|escuelas?\b|\brutas?\b|puentes?\b|corte\b|metros|agua potable|fondos?\b|financi|decret|emergencia (nacional|h[ií]drica)|obras?\b|muert|fallec|familias|\d{3}/i;
const FAR = /mediterr[aá]neo|espa[nñ]a|espa[nñ]ol|andaluc|valencia\b|m[eé]xico|centroam[eé]rica|caribe|europa|california|texas|florida\b|portugal|\bitalia\b|indonesia|filipinas|\bindia\b|china\b/i;
export const offTopic = t => NOISE.test(t) || SOFT.test(t) || /^[«"“'‘]/.test(t) || FAR.test(t) || (POLIT.test(t) && VISIT.test(t) && !FACT.test(t));
export function useful(t, d = '') {
  t = t.slice(0, 300);
  if (offTopic(t)) return false;
  if (!HAZ(t) && !(EFFECT.test(t) && flood((typeof d === 'function' ? d() : d).slice(0, 1200)))) return false;
  if (/: ?[«"“'‘]/.test(t) && QUOTE.test(t)) return false;
  return true;
}
const LAND = { AR: /argentin/i, PY: /paragua(y|i)\b(?<!r[ií]o paragua[yi])/i, BR: /bra[sz]il/i, UY: /uruguay\b(?<!r[ií]o uruguay)|uruguai\b/i, BO: /bolivia/i, PE: /(?<!\p{L})per[uú](?!\p{L})/iu, EC: /ecuador/i, CL: /\bchile/i, CO: /colombia/i, VE: /venez[uo]ela/i };
const inLand = (c, t) => (c !== 'PE' || /per/i.test(t)) && LAND[c].test(t);
const landOf = t => { const l = Object.keys(LAND).filter(c => inLand(c, t)); return l.length === 1 ? l[0] : ''; };
const TAGS = [
  ['calor', /calor|altas temperaturas|temperaturas? (r[eé]cord|extrema)/i], ['sequia', /sequ[ií]a|\bseca\b|estiagem|crisis h[ií]drica|racionamiento/i], ['luz', /apag|cortes? de (luz|energ)|sin luz|sem luz/i], ['incendio', /incendio|inc[eê]ndio|queimada/i], ['deslizamiento', /desliza|derrumbe|hua[iy]co|aluvi/i],
  ['evacuacion', /evacua|albergue|refugi|desplaz|m[oó]dulos|desabrig/i], ['defensa', /defensa|barrera|terrapl|dique|contenci[oó]n/i],
  ['ruta', /\brutas?\b|\bcort(?:es?|ad[ao]s?|aron|an|ó)(?!\p{L}).{0,40}\b(?:calles?|avenidas?|tr[aá]nsito|accesos?|caminos?|paseo|calzada|autopista|circulaci)|\b(?:calles?|avenidas?|tr[aá]nsito|accesos?|caminos?|calzada|autopista)\b[^.,;:]{0,30}\b(?:cortad|cerrad)|puente|frontera|paso(s)? (fronteriz|internac)|ponte/iu], ['ayuda', /ayuda|donaci|asisten|solidari|voluntari|colecta|m[eé]dic|fondos/i],
  ['lluvia', /lluvia|tormenta|temporal|chuva|granizo/i], ['nivel', /metros|r[eé]cord|altura|nivel|pico|sudestada|crecida|creciente/i],
];
// Nombres que se repiten en otros lugares o son palabras comunes: se pide algo más que el nombre.
// Ramallo y Zárate también son apellidos. Pedimos un uso de lugar aun en el diario local.
const lugar = nombre => new RegExp('(?:^|[:,] )' + nombre + '(?=[:,]| (?:y|bajo|en alerta)\\b)|\\b(?:en|de|para|desde|hasta|hacia|entre|y|villa|evacuar(?:on)?|evac[uú]an|afect[oó]|azot[oó]) ' + nombre + '\\b|\\b' + nombre + ',? \\(?(?:provincia de )?Buenos Aires', 'i');
const AMBIG = {
  ramallo: lugar('Ramallo'), zarate: lugar('Z[aá]rate'), tigre: lugar('Tigre'),
  'la-paz': /La Paz\b.{0,40}Entre R[ií]os|Entre R[ií]os.{0,40}La Paz\b/, colon: /Col[oó]n\b.{0,30}(Entre R[ií]os|r[ií]o Uruguay)/, victoria: /Victoria\b.{0,30}Entre R[ií]os/, 'san-javier': /San Javier\b.{0,40}Santa Fe/,
  'concepcion-chile': /Concepci[oó]n\b(?! del Uruguay).{0,250}(Chile|Biob[ií]o)|(Chile|Biob[ií]o).{0,250}Concepci[oó]n\b(?! del Uruguay)/s,
  'puerto-iguazu': /(?<!(?:r[ií]o|foz do|foz de|foz|departamento|del) )(?<!\p{L})iguaz[uú](?!\p{L})/iu,
  parana: /^(?:(?=.*(?:Paran[aá],? \(?Entre R[ií]os|PARAN[AÁ],? \(?ENTRE R[IÍ]OS))|(?!.*(?:Brasil|BRASIL|Curitiba|CURITIBA|Foz do|FOZ DO))).*?(?:^Paran[aá](?= ?:|,? \(?Entre R)|^PARAN[AÁ](?= ?:|,? \(?ENTRE R)|(?:ciudad de|(?<!\p{L})(?:[Ee]n|de|Diamante y)) Paran[aá](?!\p{L})(?! Medio)|(?<!\p{L})(?:EN|DE|DIAMANTE Y) PARAN[AÁ](?!\p{L})(?! MEDIO))/su, salto: /\bSalto\b(?! (Grande|del Guair|alto))|\bEN SALTO\b(?! (GRANDE|DEL GUAIR|ALTO))/, salta: /(?:(?:en|de|para|En|EN|DE|PARA) |[,(] ?)(?:Salta|SALTA)\b|\bSalta:|\bSALTA:/,
  corrientes: /\bCorrientes\b|\bCORRIENTES\b/, cordoba: /\b(?:C[oó]rdoba|C[OÓ]RDOBA)\b(?!.{0,60}(Espa[nñ]a|ESPA[NÑ]A|Colombia|COLOMBIA|Monter[ií]a|MONTER[IÍ]A))/, 'santa-fe': /\bSanta Fe\b(?! de Bogot)|\bSANTA FE\b(?! DE BOGOT)/, rosario: /\bRosario\b(?! (?:Central|del Tala|de Lerma|de la Frontera|del Ingre))|\bROSARIO\b(?! (?:CENTRAL|DEL TALA|DE LERMA|DE LA FRONTERA|DEL INGRE))/, artigas: /\bArtigas\b(?=.{0,60}(Uruguay|Cuareim|r[ií]o|inund|evacu))/,
  'la-paz-bolivia': /\bLa Paz\b(?!.{0,40}Entre R[ií]os).{0,160}Bolivia|Bolivia.{0,160}\bLa Paz\b|\bEl Alto\b.{0,160}Bolivia/s, 'trinidad-bolivia': /Trinidad\b.{0,160}(Beni|Bolivia)|(Beni|Bolivia).{0,160}Trinidad\b/s, 'santa-cruz-bolivia': /Santa Cruz\b.{0,160}(Bolivia|la Sierra)|Bolivia.{0,160}Santa Cruz\b/s,
  'merida-venezuela': /M[eé]rida\b.{0,160}Venezuela|Venezuela.{0,160}M[eé]rida\b/s, 'santiago-de-chile': /Santiago de Chile|\bSantiago\b(?! del Estero).{0,160}Chile|Regi[oó]n Metropolitana.{0,160}Chile/s,
};
// Pueblos del Paraguay con tocayos en otros países: un aviso de evacuación no puede ir al pueblo equivocado. Se decide en este orden:
// 1) un barrio, una calle o una virgen no es el pueblo; 2) el título habla del Paraguay: es ese; 3) nombra el lugar del tocayo: no es; 4) si no dice nada, vale el país del diario o un pueblo vecino.
const TWIN = {
  villeta: [/(?<!\p{L})(?:Villeta|VILLETA)(?!\p{L})/gu, /(?<!\p{L})(?:col[oô]mbia|cund(?:inamarca|\.)|guaduas|(?:en|a|desde|hacia|hasta|v[ií]a) honda|honda(?: [ya] | *[-–—] *)villeta|villeta(?: y | *[-–—] *)honda|sasaima|[uú]tica|la vega|nocaima|bogot[aá]|medell[ií]n)(?!\p{L})/iu, /\b(?:formosa|clorinda|(?:departamento|dpto\.?) (?:de )?central)\b/i],
  pilar: [/(?<!\p{L})(?:Pilar|PILAR)(?!\p{L})/gu, /buenos aires|bonaerense|(?:r[ií]o|del) luj[aá]n|santa fe|c[oó]rdoba/i, /formosa|alberdi|bermejo/i], alberdi: [/(?<!\p{L})(?:Alberdi|ALBERDI)(?!\p{L})/gu, /c[oó]rdoba|tucum[aá]n|rosario|buenos aires|bonaerense|porteñ|santiago del estero|resistencia|corrientes|posadas/i, /./],
  concepcion: [/(?<!\p{L})(?:Concepci[oó]n|CONCEPCI[OÓ]N)(?!\p{L})(?! (?:del uruguay|de la sierra))/giu, /tucum[aá]n|chile|b[ií]o ?b[ií]o|corrientes|misiones|entre r[ií]os/i, /(?!)/], asuncion: [/(?<!\p{L})(?:Asunci[oó]n|ASUNCI[OÓ]N)(?!\p{L})/gu, /(?!)/, /./], encarnacion: [/(?<!\p{L})(?:Encarnaci[oó]n|ENCARNACI[OÓ]N)(?!\p{L})/gu, /(?!)/, /./],
};
const NOTOWN = /(?:(?<!\p{L})(?:barrios?|b[°º]\.?|bo\.|villa|calles?|avenida|avda?\.?|esquina(?: de)?|plaza|parque|escuela|colegio|hospital|cl[ií]nica|club|parroquia|bas[ií]lica|capilla|puente|(?:virgen|se[ñn]ora) de la|inmaculada|del|mar[ií]a|bautista|juan b\.?|j\. ?b\.?)) ?["“'«]?$/iu;
const PYSAYS = /paragua[yi]|ñeembuc|\(PY\)|(?<!\p{L})PY ?\d{2}(?!\d)|villa hayes|ciudad del este|humait[aá]|itap[uú]a/iu;
// El país de donde llega la ayuda no ubica a Villeta.
const hayVilleta = t => (t.includes('Villeta') || t.includes('VILLETA')) && t.search(TWIN.villeta[0]) >= 0;
const sinAyuda = t => t.replace(/\b(?:ayuda(?: humanitaria)?|donaciones|rescatistas) (?:de|desde) (?:paragua[yi]|col[oô]mbia)(?!\p{L})/giu, ' ');
const colombiana = (t, m) => /\b(?:localidad|municipio|ciudad|poblaci[oó]n) colombian[ao] de $/i.test(t.slice(0, m.index)) || /^ colombiana(?!\p{L})/iu.test(t.slice(m.index + m[0].length));
const pueblo = (slug, t) => {
  const k = slug.slice(1, 6); if (!t.includes(k) && !t.includes(k.toUpperCase())) return false; // lo más común, sin gastar proceso
  const [name, other] = TWIN[slug], town = m => {
    if (!/^\p{Lu}/u.test(m[0]) || NOTOWN.test(t.slice(Math.max(0, m.index - 24), m.index))) return false;
    // Lo pegado al nombre vale más que todo lo demás. El gentilicio debe calificar al pueblo.
    const rest = t.slice(m.index + m[0].length);
    if (slug === 'villeta' && colombiana(t, m)) return false;
    const q = /^ ?[,(–-] ?(?:en |provincia de |prov\. de )?/.exec(rest); return !(q && rest.slice(q[0].length).search(other) === 0);
  };
  return [...t.matchAll(name)].some(town);
};
// Villeta sirve de pista para los demás, salvo que sea la de Colombia.
const pistaPY = (slug, t) => pueblo(slug, t) && !TWIN[slug][1].test(t);
const dicePY = t => {
  if (!hayVilleta(t)) return PYSAYS.test(t);
  t = sinAyuda(t);
  return PYSAYS.test(t) || pistaPY('villeta', t);
};
const twin = (slug, t, cc) => {
  if (!pueblo(slug, t)) return false;
  const [, other, near] = TWIN[slug];
  if (slug === 'villeta') {
    t = sinAyuda(t);
    return PYSAYS.test(t) || !other.test(t) && (RIVER.includes(cc) || near.test(t) || ['asuncion', 'alberdi', 'encarnacion'].some(s => pistaPY(s, t)));
  }
  return dicePY(t) || !other.test(t) && (cc === 'PY' || near.test(t) || ['pilar', 'concepcion'].includes(slug) && (pistaPY('asuncion', t) || pistaPY('encarnacion', t)));
};
const sinTilde = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const lit = s => s.replace(/[.*+?^$()[\]{}|\\]/g, '\\$&');
// Las reglas ambiguas y los homónimos tienen sus propias variantes.
const NAME = REGIONS.map(({ slug, cc, name, prov }) => {
  const text = slug === 'puerto-iguazu' ? 'Iguazú' : name.replace(/ \(.*/, '');
  const upper = text.toUpperCase();
  return { slug, cc, prov, text, upper, forms: [...new Set([text, upper, sinTilde(text), sinTilde(upper)])], re: AMBIG[slug] };
});
// «Se inundó la avenida Corrientes» o «el barrio Córdoba»: es una calle o un barrio, no la ciudad.
const STREET = /(?:^|[^a-záéíóúñ])(?:calles?|avenidas?|avda?\.?|av\.|bulevar|boulevard|bv\.?|peatonal|pasaje|esquina(?: de)?|barrios?|b[°º]\.?|club|escuela|plaza|parque|estadio) ["“'«]?$/i;
const onlyStreet = (x, z) => {
  if (z.slug === 'puerto-iguazu') x = x.replace(/puerto (?=iguaz[uú])/gi, '');
  let any = false;
  for (const name of z.forms) for (let i = x.indexOf(name); i >= 0; i = x.indexOf(name, i + 1)) { any = true; if (!STREET.test(x.slice(Math.max(0, i - 16), i))) return false; }
  return any;
};
const LONG = { AR: 'Argentina', PY: 'Paraguay', BR: 'Brasil', UY: 'Uruguay', BO: 'Bolivia', PE: 'Perú', EC: 'Ecuador', CL: 'Chile', CO: 'Colombia', VE: 'Venezuela' }, RIVER = ['AR', 'PY', 'UY', 'BR'];
// El diario puede suplir la provincia en estos nombres, nunca las pistas que distinguen una ciudad de un río.
// Fuera de la provincia hace falta nombrarla o dar otra referencia inequívoca.
const PISTA = { esquina: /\bcorrentin[ao]\b/i, diamante: /\bentrerrian[ao]\b/i, 'san-nicolas': /\bbonaerense\b|san nicol[aá]s de los arroyos\b/i, 'san-pedro': /\bbonaerense\b/i };
const LOCAL = new Set(['san-javier', 'la-paz', 'colon', 'victoria', ...Object.keys(PISTA)]);
// Dónde hay otras localidades del mismo nombre.
const TOCAYOS = new Set(['Misiones', 'Buenos Aires', 'Mendoza', 'Córdoba', 'Tucumán', 'Salta', 'Bolivia', 'Chile', 'Jujuy', 'Paraguay']);
const encabeza = (t, z) => z.forms.some(w => t.startsWith(w + ':'));
const comun = (s, t) => {
  if (s === 'las-palmas') return /paran[aá] de las palmas\b/i.test(t);
  if (s === 'rosario') return /\bvirgen del rosario\b/i.test(t);
  if (s === 'esquina') return /\b(?:la|una|cada|esa|esta) esquina\b|\besquina de\b/i.test(t);
  if (s === 'diamante') return /\b(?:punta|un|el|club|atl[eé]tico|deportivo|joya|anillo de) diamante\b|\blos diamantes\b|\bdiamante (?:en bruto|de \d)|\b(?:quilates|joyer[ií]a)\b/i.test(t);
  if (s === 'san-pedro' || s === 'san-nicolas') {
    if (/\b(?:barrio(?: porteño)?|parroquia|iglesia|bas[ií]lica|capilla|santuario|virgen|santo|imagen|fiesta|patrono|rosario|rezan|piden) (?:de |a |del )?san (?:pedro|nicol[aá]s)\b/i.test(t)) return true;
    return s === 'san-pedro' ? dicePY(t) || /\bsan pedro (?:del? |sula|ap[oó]stol|y san pablo)|ycuamandiy[uú]|departamento de san pedro/i.test(t)
      : /\bcaba\b|pap[aá] noel|santa claus|navidad|regalos|san nicol[aá]s de (?!los arroyos)/i.test(t);
  }
  if (s === 'tigre') return /\b(?:el|un|del|al) tigre\b|\btigre (?:venci[oó]|gan[oó]|perdi[oó]|empat[oó]|juega|de bengala)|(?:estadio|cancha|plantel|hinchas|club) de tigre\b/i.test(t);
  if (s === 'colon') return /\b(?:crist[oó]bal|teatro) col[oó]n\b/i.test(t);
  if (s === 'victoria') return /\b(?:la|una) victoria\b|\bvictoria de (?:los|las|la|un)\b/i.test(t) || /\bVictoria \p{Lu}|\bVICTORIA (?!(?:POR|TRAS|Y|EN|BAJO|ANTE)\b)\p{Lu}/u.test(t);
  return false;
};
// El lugar que va pegado al nombre: «Goya, Corrientes» es una dirección; «Resistencia, Corrientes y Formosa», una lista.
const pegado = (t, z) => {
  for (const w of z.forms) {
    const i = t.indexOf(w), resto = i < 0 ? '' : t.slice(i + w.length).match(/^\s*[,(]\s*(?:provincia de )?(.*)/is)?.[1];
    const p = resto && PLACES.find(([, l]) => l.some(v => resto.startsWith(v) && !/^(?:\p{L}|\s*, \p{Lu}| [ye] )/u.test(resto.slice(v.length))));
    if (p) return p[0];
  }
};
// cc: país del diario. Un diario peruano que dice "Trinidad" no habla de Bolivia; los del Litoral sí cruzan la frontera.
export const regsOf = (t, cc, def, there = def && lugares(t)) => {
  // «Delta del Tigre» también es una localidad uruguaya.
  if (cc === 'AR' && !/uruguay|\bsan jos[eé](?!\p{L})|ciudad del plata|r[ií]o santa luc[ií]a/iu.test(t)) t = t.replace(/\bdelta del tigre\b/gi, 'Delta de Tigre');
  const x = cc ? t + ' ' + LONG[cc] : t, dudosos = [], prov = def && BY_SLUG[def[0]].prov;
  let out = [];
  for (const z of NAME) {
    const { slug: s, cc: c } = z;
    const local = prov && c === 'AR' && z.prov === prov;
    const costa = z.prov === 'Buenos Aires' && s !== 'buenos-aires';
    if (costa || PISTA[s] || !AMBIG[s] && !TWIN[s]) {
      if (local || costa || PISTA[s] ? !z.forms.some(w => t.includes(w)) : !x.includes(z.text) && !x.includes(z.upper)) continue;
    }
    if (cc && c !== cc && !(RIVER.includes(cc) && RIVER.includes(c)) && !inLand(c, t)) continue;
    if (TWIN[s]) { if (twin(s, t, cc)) out.push(s); continue; }
    const simple = PISTA[s] || local && (!AMBIG[s] || LOCAL.has(s)), key = simple ? 'local' : 're';
    z[key] ??= new RegExp('(?<!\\p{L})(?:' + (simple ? z.forms : [z.text, z.upper]).map(lit).join('|') + ')(?!\\p{L})', 'u');
    // La ciudad y la provincia pueden aparecer en el mismo título.
    const texto = s === 'buenos-aires' ? x.replace(/\b(?:prov(?:incia|\.) (?:de )?buenos aires|buenos aires province)\b/gi, ' ') : x;
    if (!z[key].test(texto) || onlyStreet(texto, z) || comun(s, t)) continue;
    if (c === 'AR') { const p = pegado(t, z); if (p && p !== z.prov) continue; }
    if (costa || PISTA[s] || def && LOCAL.has(s)) {
      there ??= lugares(t);
      if (costa && cc && cc !== 'AR' && !there.has(z.prov) && !/argentin|bonaerense/i.test(t)) continue;
      const cabecera = !costa && local && encabeza(t, z) && ![...there].some(p => TOCAYOS.has(p));
      if (!cabecera && (there.size ? there.size > 1 || !there.has(z.prov) : otroRio(t, z.prov))) continue;
      if (PISTA[s] && !local && !there.has(z.prov) && !PISTA[s].test(t)) dudosos.push(s);
    }
    out.push(s);
  }
  // Otro puerto puede venir después. Sólo cuentan los nombres que pasaron los filtros de homónimos.
  if (dudosos.length && !/\b(?:r[ií]o|del|el|alto) paran[aá](?!\p{L})/iu.test(t)) {
    const costa = out.filter(s => BY_SLUG[s].river?.startsWith('Paraná'));
    if (costa.length < 2) out = out.filter(s => !dudosos.includes(s));
  }
  // «Clorinda: evacúan un barrio tras las lluvias en Salta» es de Clorinda y «Goya, Corrientes» es Goya, no la capital.
  const capital = z => z.cc === 'AR' && z.text === z.prov, de = s => NAME.find(z => z.slug === s);
  const cab = out.length > 1 && out.find(s => {
    if (s === 'villeta') return false; // «Villeta: llega ayuda desde Formosa» conserva Formosa.
    const z = de(s);
    return !capital(z) && (encabeza(t, z) || z.cc === 'AR' && (pegado(t, z) === z.prov || z.prov === 'Buenos Aires' || s === 'esquina'));
  });
  // «Goya: evacúan en Goya y Corrientes» son las dos.
  return cab ? out.filter(s => { const z = de(s); return s === cab || !capital(z) || z.forms.some(w => t.includes(' y ' + w)); }) : out;
};
// "Corte de agua en la avenida San Martín": es un servicio, no una calle cortada
const SRV = 'luz|energ[ií]a|electricidad|agua|gas|internet', UTIL = new RegExp(`\\bcort(?:es?|ad[ao]s?|aron|an|ó)(?!\\p{L})(?:\\s+\\p{L}+)?\\s+(?:del?|en\\s+el)\\s+(?:la\\s+)?(?:${SRV}|(?:suministro|servicio)(?:\\s+(?:de\\s+(?:la\\s+)?(?:${SRV})|el[eé]ctrico))?)(?!\\p{L})(?:(?:\\s+(?:potable|programad[oa]s?|el[eé]ctrica)){0,2}\\s+en\\s+(?:el\\s+|las?\\s+|los\\s+)?(?:calles?|avenidas?|accesos?|caminos?|rutas?|autopista)(?!\\p{L})(?![^.,;:]{0,30}(?:cortad|cerrad)))?`, 'giu');
export const tagsOf = t => TAGS.filter(([k, re]) => {
  if (k !== 'ruta') return re.test(t);
  // Con /iu la ese larga también vale en «paso». UTIL siempre empieza por «cort».
  if (typeof t === 'string' && !/ruta|cort|cerrad|puente|frontera|pa[sſ]o|ponte/i.test(t)) return false;
  return re.test(typeof t !== 'string' || /cort/i.test(t) ? t.replace(UTIL, ' ') : t);
}).map(([k]) => k).slice(0, 3);

// Si un diario de Formosa cuenta algo de Mendoza, no es de Formosa: la zona por omisión vale solo cuando el título no nombra otra provincia ni otro país.
const PLACES = ['Buenos Aires', 'AMBA', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja', 'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán', 'Bahía Blanca', 'Mar del Plata', 'Foz', 'Iguazú', 'Paraguay', 'Brasil', 'Bolivia', 'Uruguay', 'Chile', 'Perú', 'Colombia', 'Ecuador', 'Venezuela', 'Cuba', 'Estados Unidos']
  .map(p => { const q = sinTilde(p); return [p, [...new Set([p, q, p.toUpperCase(), q.toUpperCase()])]]; });
// «La crecida del Uruguay» o «el río Paraguay» es el río; «avenida Chaco», una calle.
const WATER = /(?:r[ií]o|alto|(?:crecida|creciente|desborde|altura|nivel|aguas?|cuenca|costa|curso|delta)s? del) $/i;
// Los ríos de cada provincia: «la crecida del Iguazú» en un diario de Formosa no es de Formosa.
const RIOS = /(?:r[ií]o|alto|(?:crecida|creciente|desborde|altura|nivel|aguas?)s? del(?: r[ií]o)?) (?:alto )?(Paraguay|Paran[aá](?: de las Palmas)?|Luj[aá]n|de la Plata|Uruguay|Iguaz[uú]|Pilcomayo|Bermejo)(?!\p{L})/giu;
const PASAN = { Formosa: 'paraguay pilcomayo bermejo', Chaco: 'parana paraguay bermejo', Corrientes: 'parana paraguay uruguay', Misiones: 'parana uruguay iguazu', 'Santa Fe': 'parana', 'Entre Ríos': 'parana uruguay', 'Buenos Aires': 'parana uruguay lujan parana de las palmas de la plata', Salta: 'bermejo pilcomayo', PY: 'paraguay parana pilcomayo', UY: 'uruguay de la plata', BR: 'parana paraguay uruguay iguazu' };
const otroRio = (t, prov) => { const l = [...t.matchAll(RIOS)].map(m => sinTilde(m[1]).toLowerCase()); return l.length > 0 && !l.some(r => PASAN[prov]?.includes(r)); };
// Provincias y países que nombra como lugar, no como río ni como calle.
const lugares = t => {
  if (hayVilleta(t)) t = sinAyuda(t);
  const there = new Set();
  for (const [p, forms] of PLACES) for (const w of forms) for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) {
    if (/^\p{L}/u.test(t.slice(i + w.length)) || i && /\p{L}$/u.test(t.slice(0, i))) continue;
    const b = t.slice(Math.max(0, i - 16), i); if (WATER.test(b) || STREET.test(b) || p === 'Iguazú' && /foz d[oe] $/i.test(b) || p === 'Uruguay' && /concepci[oó]n del $/i.test(b)) continue;
    there.add(p === 'Iguazú' ? 'Misiones' : p);
  }
  // Sin otro lugar, evita la zona por omisión. Si dice «San Pedro (Buenos Aires) y Villeta (Cund.)», conserva San Pedro.
  if (!there.size && hayVilleta(t) && (TWIN.villeta[1].test(t) || [...t.matchAll(TWIN.villeta[0])].some(m => colombiana(t, m)))) there.add('Colombia');
  return there;
};
// Los diarios bonaerenses cubren muchos partidos. Sólo admitimos por omisión los vecinos que comparten la costa.
const COSTA = {
  tigre: /\b(?:san fernando|san isidro|escobar|vicente l[oó]pez|delta)\b/i,
  zarate: /\b(?:campana|baradero|lima)\b/i,
  ramallo: /\b(?:san nicol[aá]s|san pedro|villa constituci[oó]n)\b/i
};
const lejos = (t, s) => /\b(?:pilar|san miguel|jos[eé] c\.? paz|malvinas argentinas|mor[oó]n|mar del plata|bah[ií]a blanca|ezeiza|merlo|moreno|la matanza|san mart[ií]n|tres de febrero|hurlingham|pergamino|jun[ií]n|caba|tandil|olavarr[ií]a|chivilcoy|quilmes|lan[uú]s|avellaneda|jos[eé] le[oó]n su[aá]rez|ituzaing[oó]|general rodr[ií]guez|(?<!r[ií]o de )la plata|(?<!r[ií]o |del )luj[aá]n)\b/i.test(t)
  || Object.values(COSTA).some(re => re !== COSTA[s] && re.test(t))
  || /\bsan pedro\b/i.test(t) && comun('san-pedro', t)
  || /\b(?:tigre|z[aá]rate|ramallo)\b/i.test(t) && (!AMBIG[s].test(t) || comun(s, t));
const elsewhere = (t, slug, there = lugares(t)) => {
  const { prov, cc } = BY_SLUG[slug], ar = cc === 'AR';
  if (COSTA[slug] && lejos(t, slug) || slug === 'diamante' && comun(slug, t)) return true;
  return there.size ? !there.has(ar ? prov : LONG[cc]) : otroRio(t, ar ? prov : cc);
};
// El resumen puede contar de dónde salieron los bomberos: si el título nombra otro lugar, del resumen valen solo las zonas de ese lugar.
export const delResumen = (t, d, cc, there, def) => {
  const l = regsOf(d, cc); if (!l.length) return l; there ??= lugares(t);
  // Sin lugar en el título, una ciudad de otra provincia vale solo si el resumen nombra también esa provincia: hay otras Bella Vista. Los diarios de Formosa cubren además la frontera.
  const prov = !there.size && cc === 'AR' && def && BY_SLUG[def[0]].prov, dice = prov && lugares(d);
  return l.filter(s => { const z = BY_SLUG[s]; return (!prov || prov === 'Formosa' || z.prov === prov || dice.has(z.cc === 'AR' ? z.prov : LONG[z.cc])) && !elsewhere(t, s, there); });
};
export const porOmision = (t, def, there) => def && !elsewhere(t, def[0], there) ? def : [];
// La capital homónima solo se extiende si el alcance es provincial y no se pierde un aviso puntual.
const AVISO = /\b(?:alertas?|avisos?) (?:amarill[ao]s?|naranjas?|roj[ao]s?|meteorol[oó]gic[ao]s?|por (?:fuertes? |intens[ao]s? )?(?:tormentas?|lluvias?|vientos?))\b/i;
function provincia(t, f, named, there) {
  if (!f.def || f.cc !== 'AR') return;
  const { prov } = BY_SLUG[f.def[0]];
  if (named.some(s => BY_SLUG[s].name !== prov) || named.length && /\b(?:ciudad|capital|municipio)\b/i.test(t)) return;
  if (there.size > 1 || elsewhere(t, f.def[0], there)) return;
  // «Iguazú» cuenta como Misiones en lugares(), pero no abarca toda la provincia.
  const explicita = /\bla provincia\b/i.test(t);
  if (!explicita && (!there.has(prov) || prov === 'Misiones' && !/\bmisiones\b/i.test(t))) return;
  if (named.length) {
    if (!explicita && !AVISO.test(t) && !new RegExp('\\b(?:localidades|departamentos|municipios|norte|sur|este|oeste|interior) de ' + sinTilde(prov) + '\\b', 'i').test(sinTilde(t))) return;
    if (urgent(t)) return;
  }
  return REGIONS.filter(r => r.cc === f.cc && r.prov === prov).map(r => r.slug);
}

// De qué zonas es la nota y si puede avisar (na: no). Un diario provincial que no dice el lugar no avisa, salvo que el resumen nombre una sola ciudad.
function ubicar(t, f, there, resumen) {
  const named = regsOf(t, f.cc, f.def, there); if (!f.def) return { regs: named };
  const capital = s => BY_SLUG[s].name === BY_SLUG[s].prov, deProvincia = named.length === 1 && capital(named[0]) && /\bprovincia de /i.test(t);
  let local = named;
  if (!named.length) local = delResumen(t, resumen(), f.cc, there, f.def);
  else if (deProvincia) { const l = delResumen(t, resumen(), f.cc, there, f.def).filter(s => !capital(s)); if (l.length) local = l; }
  // Una orden de evacuar que el resumen ubica no se reparte: es de esa ciudad y avisa.
  const todas = !(local.length && urgent(t)) && provincia(t, f, named, there);
  if (todas) return { regs: todas, na: 1 };
  if (local.length) return { regs: local, na: f.sup && !named.length && (local.length > 1 || capital(local[0])) };
  // El resumen habla de una ciudad de otra provincia: se muestra, pero no avisa a la del diario.
  return { regs: porOmision(t, f.def, there), na: f.sup || regsOf(resumen(), f.cc).length > 0 };
}

const FEEDS = [
  { n: 'El Comercial', u: 'https://www.elcomercial.com.ar/rss', cc: 'AR', def: ['formosa'] },
  { n: 'Diario Opinión', u: 'https://www.diariopinion.com.ar/rss', cc: 'AR', def: ['formosa'] },
  { n: 'Diario Exprés', u: 'https://www.expresdiario.com.ar/feed/', cc: 'AR', def: ['formosa'] },
  { n: 'Diario Norte', u: 'https://www.diarionorte.com/rss', cc: 'AR', def: ['resistencia'] },
  { n: 'Norte de Corrientes', u: 'https://www.nortecorrientes.com/rss', cc: 'AR', def: ['corrientes'] },
  { n: 'Noticias Argentinas', u: 'https://noticiasargentinas.com/rss', cc: 'AR' },
  { n: 'La Nación (Paraguay)', u: 'https://www.lanacion.com.py/arc/outboundfeeds/rss/?outputType=xml', cc: 'PY' },
  { n: 'NEA HOY', u: 'https://neahoy.com/wp-json/wp/v2/posts?per_page=30&_fields=date_gmt,link,title', json: true, cc: 'AR' },
];
// Por el límite de CPU, 18 tandas de hasta dos medios. A cuatro cada diez minutos, la vuelta tarda 45 minutos.
// Los que entregan listas largas van con uno corto.
// sup: sin localidad en el título se muestra en la zona del diario, sin aviso por Telegram (na).
export const FEEDS2 = [
  [{ n: 'Gestión', u: 'https://gestion.pe/arc/outboundfeeds/rss/?outputType=xml', cc: 'PE' }, { n: 'Cba24n', u: 'https://cba24n.com.ar/rss', cc: 'AR', sup: 1, def: ['cordoba'] }],
  [{ n: 'La Tercera', u: 'https://www.latercera.com/arc/outboundfeeds/rss/?outputType=xml', cc: 'CL' }, { n: 'La Calle', u: 'https://www.lacalle.com.ar/feed/', cc: 'AR', sup: 1, def: ['concepcion-del-uruguay'] }],
  [{ n: 'Infobae Colombia', u: 'https://www.infobae.com/arc/outboundfeeds/rss/category/colombia/?outputType=xml', cc: 'CO' }, { n: 'Clarín', u: 'https://www.clarin.com/rss/sociedad/', cc: 'AR' }],
  [{ n: 'RPP', u: 'https://rpp.pe/rss', cc: 'PE' }, { n: 'Diario Panorama', u: 'https://www.diariopanorama.com/rss', cc: 'AR', sup: 1, def: ['santiago-del-estero'] }],
  [{ n: 'TalCual', u: 'https://talcualdigital.com/feed/', cc: 'VE' }, { n: 'Rosario3', u: 'https://www.rosario3.com/rss.html', cc: 'AR', sup: 1, def: ['rosario'] }],
  [{ n: 'El Universo', u: 'https://www.eluniverso.com/arc/outboundfeeds/rss/?outputType=xml', cc: 'EC' }, { n: 'Hoy Día Córdoba', u: 'https://hoydia.com.ar/feed/', cc: 'AR', sup: 1, def: ['cordoba'] }],
  [{ n: 'eju.tv', u: 'https://eju.tv/feed/', cc: 'BO' }, { n: 'El Diario (Paraná)', u: 'https://www.eldiario.com.ar/feed/', cc: 'AR', sup: 1, def: ['parana'] }],
  [{ n: 'El Tiempo', u: 'https://www.eltiempo.com/rss/colombia.xml', cc: 'CO' }, { n: 'Primera Edición', u: 'https://www.primeraedicion.com.ar/feed/', cc: 'AR', sup: 1, def: ['posadas'] }],
  [{ n: 'Efecto Cocuyo', u: 'https://efectococuyo.com/feed/', cc: 'VE' }, { n: 'Informate Salta', u: 'https://informatesalta.com.ar/rss', cc: 'AR', sup: 1, def: ['salta'] }],
  [{ n: 'Agência Brasil', u: 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml', cc: 'BR' }, { n: '7Páginas', u: 'https://7paginas.com.ar/feed/', cc: 'AR', sup: 1, def: ['concordia'] }],
  [{ n: 'Infobae', u: 'https://www.infobae.com/arc/outboundfeeds/rss/category/sociedad/?outputType=xml', cc: 'AR' }, { n: 'RCC', u: 'https://rcc.com.py/feed/', cc: 'PY' }],
  [{ n: 'Sin Mordaza', u: 'https://www.sinmordaza.com/feed/', cc: 'AR', sup: 1, def: ['santa-fe'] }, { n: 'El Libertador', u: 'https://www.diarioellibertador.com.ar/feed/', cc: 'AR', sup: 1, def: ['corrientes'] }],
  [{ n: 'El Territorio', u: 'https://www.elterritorio.com.ar/rss/noticias', cc: 'AR', sup: 1, def: ['posadas'] }, { n: 'El Litoral (Corrientes)', u: 'https://www.ellitoral.com.ar/feed/', cc: 'AR', sup: 1, def: ['corrientes'] }],
  [{ n: 'APF Digital', u: 'https://www.apfdigital.com.ar/rss/noticias', cc: 'AR', sup: 1, def: ['parana'] }, { n: 'Itapúa Noticias', u: 'https://itapuanoticias.tv/feed/', cc: 'PY', sup: 1, def: ['encarnacion'] }],
  [{ n: 'Conclusión', u: 'https://www.conclusion.com.ar/feed/', cc: 'AR', sup: 1, def: ['rosario'] }, { n: 'ADN Digital', u: 'https://www.adndigital.com.py/feed/', cc: 'PY' }],
  // Los RSS con texto completo pueden crecer mucho: repartimos los 200 kB entre los dos diarios.
  [{ n: 'Chaco Día por Día', u: 'https://www.chacodiapordia.com/feed/', cc: 'AR', sup: 1, def: ['resistencia'], bytes: 170000 }, { n: 'Diamante FM', u: 'https://diamantefm.com.ar/feed/', cc: 'AR', sup: 1, def: ['diamante'], bytes: 30000 }],
  [{ n: 'El Debate (Zárate)', u: 'https://www.eldebate.com.ar/feed/', cc: 'AR', sup: 1, def: ['zarate'], bytes: 140000 }, { n: 'Ramallo Noticias', u: 'https://www.ramallonoticias.com.ar/feed/', cc: 'AR', sup: 1, def: ['ramallo'], bytes: 60000 }],
  // Infocielo no se usa: contesta 403 a los programas.
  [{ n: 'InfoBAN', u: 'https://www.infoban.com.ar/feed/', cc: 'AR', sup: 1, def: ['tigre'], bytes: 100000 }, { n: 'Zona Norte Diario', u: 'https://www.zonanortediario.com.ar/feed/', cc: 'AR', sup: 1, def: ['tigre'], bytes: 100000 }],
];
const part = (st, names, got) => { st.down ??= {}; limpiar(st.down); names.forEach((n, i) => { if (got[i].status === 'fulfilled') delete st.down[n]; else st.down[n] = (st.down[n] || 0) + 1; }); };
// Los medios y las búsquedas que se sacan o cambian de nombre no quedan guardados. El historial es uno solo para noticias y redes.
let todos; const nombres = () => todos ??= new Set([...[...FEEDS, ...FEEDS2.flat()].map(f => f.n), ...Q.map(q => 'bsky:' + q), ...ETIQUETAS.map(q => 'mastodon:' + q)]);
const limpiar = o => { for (const n in o) if (n !== 'publicable' && !nombres().has(n)) delete o[n]; };
const okUrl = u => typeof u === 'string' && u.length < 400 && /^https:\/\/[\w-]+(\.[\w-]+)+(\/|$)/.test(u);
// Subir la versión al cambiar los filtros; al sumar una zona, no (releer todo de golpe gasta CPU y mezcla copias): las notas nuevas ya salen con ella. Recordamos también los descartes,
// sin depender del orden de publicación (pueden llegar notas atrasadas).
const RULES = 4;
function linkId(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function historyOf(vistos, name, now, max = 256) {
  const old = vistos[name], same = old?.v === RULES, ids = same ? old.ids : [], before = new Set(same ? old.a : old?.ids);
  const known = new Set(ids), added = [];
  return {
    pending(link) {
      const id = linkId(link);
      if (!known.has(id)) return id;
    },
    // Ya se había visto con otras reglas: si ahora entra, no es una novedad para avisar.
    again: id => before.has(id),
    recent(time) { return time > now - 7 * 864e5 && time < now + 36e5; },
    mark(id) { known.add(id); added.push(id); },
    // a: lo visto con las reglas anteriores, mientras falten notas por leer.
    save(partial) {
      vistos[name] = { v: RULES, ids: added.concat(ids).slice(0, max), ...(partial && before.size && { a: [...before] }) };
    }
  };
}
async function readFeeds(io, st, vistos, list, all) {
  const now = +io.now();
  limpiar(vistos);
  const got = await Promise.allSettled(list.map(async f => {
    const { raw, cut } = f.json ? { raw: await get(io, f.u, 'json') } : await get(io, f.u, 'rss', undefined, f.bytes);
    if (f.json && !Array.isArray(raw)) throw new Error('JSON: formato distinto');
    if (!f.json && !/<(?:rss|feed|rdf:RDF)\b/i.test(raw.slice(0, 3000))) throw new Error('RSS: formato distinto');
    const xml = f.json ? '' : raw, start = /<(?:item|entry)\b/gi;
    let m = start.exec(xml), nuevas = 0;
    if (!f.json && !m && (vistos[f.n] || st.news.some(x => x.by === f.n))) throw new Error('RSS vacío');
    const history = historyOf(vistos, f.n, now), posts = [];
    // El delimitador es el mismo que en split, incluso con mayúsculas o XML incompleto.
    const any = f.json ? raw.length : !!m;
    for (let i = 0; f.json ? i < raw.length : m; i++) {
      const from = start.lastIndex;
      const x = f.json ? raw[i] : xml.slice(from, (m = start.exec(xml))?.index);
      if (cut && !m && !/<\/(?:item|entry)\s*>/i.test(x)) break;
      const link = f.json ? x?.link : x.match(/<link>([^]{1,450}?)<\/link>/i)?.[1] || x.match(/<link\b[^>]*href=["']([^"']{1,400})/i)?.[1];
      if (typeof link !== 'string' || !link || (f.json && typeof x.date_gmt !== 'string')) continue;
      const id = history.pending(link);
      if (id == null) continue;
      const time = Date.parse(f.json ? x.date_gmt + 'Z' : x.match(/<(?:pubDate|published|updated|dc:date)>\s*(?:<!\[CDATA\[)?([^<\]]+)/i)?.[1].trim());
      if (!history.recent(time)) continue;
      const u = f.json ? link : dec(link).replace(/^http:/, 'https:');
      if (!okUrl(u)) continue;
      const title = f.json ? x.title?.rendered : x.match(/<title\b[^>]*>([^]{0,300})/i)?.[1]?.replace(/<\/title>[^]*/i, '');
      if (typeof title !== 'string') continue;
      const t = dec(title.slice(0, 300));
      if (!t) continue;
      // Algunos diarios mandan 200 notas: la primera lectura se reparte en varias vueltas por el límite de CPU.
      if (++nuevas > 40) break;
      history.mark(id);
      let d;
      const description = () => d ??= dec((x.match(/<(?:description|summary)\b[^>]*>([^]{0,1200})/i)?.[1] || '').split(/<\/(?:description|summary)>/i)[0]).slice(0, 300);
      if (!useful(t, f.def ? description : '')) continue;
      const z = ubicar(t, f, f.def && lugares(t), description), na = z.na || history.again(id);
      posts.push({ t, u, at: new Date(time).toISOString(), by: f.n, cc: landOf(t) || f.cc, regs: z.regs, tags: tagsOf(t), ...(na && { na: 1 }) });
    }
    if (any) history.save(cut || nuevas > 40);
    return posts;
  }));
  part(st, list.map(f => f.n), got);
  if (!got.some(g => g.status === 'fulfilled') && all.every(f => st.down[f.n])) return false;
  const ok = got.flatMap(g => g.value || []);
  // Las 100 más nuevas de la Argentina y 20 de cada país; aparte, hasta 10 por zona, para que un temporal en una provincia no borre lo de las demás.
  const n = {}, z = {};
  st.news = newest(now, ok, st.news, 600).filter(x => {
    n[x.cc] = (n[x.cc] || 0) + 1;
    const few = x.regs.some(s => (z[s] || 0) < 10);
    for (const s of x.regs) z[s] = (z[s] || 0) + 1;
    return n[x.cc] <= (x.cc === 'AR' ? 100 : 20) || few;
  });
}
// Una tanda por turno. En las corridas manuales fuera de turno se lee la primera.
const local = [0, 2, 5, 7], redes = [1, 3, 6, 8], otros = [3, 4, 8, 9];
const group = (io, minutes) => Math.max(0, minutes.indexOf(io.now().getUTCMinutes() % 10));
// Para la preparación y las pruebas locales, una vuelta completa hasta ahora.
export function rotation(task, now) {
  const minutes = { news: local, social: redes, news2: otros }[task];
  if (!minutes) return [now];
  const dates = [];
  for (let i = 0; dates.length < (task === 'news2' ? FEEDS2.length : minutes.length); i++) {
    const d = new Date(+now - i * 6e4);
    if (minutes.includes(d.getUTCMinutes() % 10)) dates.unshift(d);
  }
  return dates;
}
const allNews2 = FEEDS2.flat();
export const news = (io, st, vistos = {}) => {
  const turn = group(io, local);
  return readFeeds(io, st, vistos, FEEDS.filter((_, i) => i % 4 === turn), FEEDS);
};
export const news2 = (io, st, vistos = {}) => {
  // La vuelta puede cruzar la hora: contar los bloques de diez minutos sin reiniciar.
  const turn = (Math.floor(io.now() / 6e5) * otros.length + group(io, otros)) % FEEDS2.length;
  return readFeeds(io, st, vistos, FEEDS2[turn], allNews2);
};
// Palabras que distinguen un título (sin acentos, primeras 6 letras). Dos títulos son "el mismo" si comparten la mayor parte.
const words = s => new Set(s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]{5,}|\d[\d.,]*/g)?.map(w => w.slice(0, 6)) || []);
const newest = (now, posts, saved, max) => {
  const min = now - 7 * 864e5, seen = new Set();
  const current = saved.filter(x => { const at = Date.parse(x.at); return at > min && at < now + 36e5; });
  // Sin altas, la lista guardada ya está ordenada y sin duplicados.
  if (!posts.length) return current;
  // Primero las que pueden avisar: una copia sin zona, o con la zona supuesta (na), no puede tapar a la que sí la dice.
  const orden = x => x.na ? 2 : x.regs?.length ? 0 : 1, uniq = posts.concat(current).sort((a, b) => orden(a) - orden(b)).filter(x => {
    const k = x.t.toLowerCase().replace(/[^\p{L}\d?]/gu, '') + '|' + (x.regs || '');
    if (seen.has(k) || seen.has(x.u)) return false;
    seen.add(k); seen.add(x.u); return true;
  })
    .sort((a, b) => a.at < b.at ? 1 : -1).slice(0, max).sort((a, b) => orden(a) - orden(b));
  // La misma noticia contada por varios: queda la más nueva.
  // «Descartan evacuar» o «Evalúan evacuar» comparten las palabras con «Ordenan evacuar», pero no son la misma noticia.
  // Contamos sólo las coincidencias con títulos ya aceptados. Hacen falta al menos cuatro.
  const kept = [], index = new Map();
  outer: for (const x of uniq) {
    const w = words(x.t);
    if (w.size >= 4) {
      const hits = new Map();
      for (const word of w) for (const other of index.get(word) || []) {
        const n = (hits.get(other) || 0) + 1;
        if (n >= 4 && n >= Math.min(w.size, other.size) * .6 && (x.regs || []).every(s => other.regs.includes(s)) && (x.na || urgent(x.t)?.topic === urgent(other.t)?.topic)) continue outer;
        hits.set(other, n);
      }
      const me = { size: w.size, regs: x.regs || [], t: x.t };
      for (const word of w) {
        if (!index.has(word)) index.set(word, []);
        index.get(word).push(me);
      }
    }
    kept.push(x);
  }
  return kept.sort((a, b) => a.at < b.at ? 1 : -1);
};

// --- Redes con búsqueda pública abierta: Bluesky y Mastodon
const Q = ['inundación Formosa', 'inundación Clorinda', 'crecida Clorinda', 'evacuados Formosa', 'defensa barrio Formosa', 'Herradura defensa río', 'Alberdi crecida evacuación', 'Pilar inundación Ñeembucú', 'crecida río Paraguay', 'inundaciones Corrientes', 'inundaciones Chaco', 'inundaciones Asunción', 'inundaciones Litoral', 'inundaciones Salto Paysandú', 'enchente Mato Grosso do Sul', 'ola de calor', 'sequía río', 'apagón calor', 'huaico Perú', 'inundaciones Ecuador', 'inundaciones Bolivia', 'incendio forestal Chile', 'sequía Colombia', 'onda de calor', 'seca Amazonas', 'temporal Córdoba', 'inundaciones Santa Fe', 'granizo Argentina'];
const ETIQUETAS = ['inundaciones', 'inundacion', 'enchentes'];
// Cuentas automáticas que repiten títulos o generan textos: no son vecinos ni medios.
const BOT = /bot\b|bot[.-]|-rss|akerix|seligueaqui|killbait|netasgard|twuai|capitancache|news\.|\.brid\.gy|uhnplus/i;
// Texto sin direcciones cortadas, etiquetas finales ni adornos al comienzo.
export function tidy(s) {
  const parts = s.split('🔗', 1)[0].replace(/https?:\/\/\s?\S*/g, ' ').split(/\s+/);
  const kept = [];
  for (const w of parts) {
    if (!w) continue;
    const slash = w.indexOf('/'), dot = w.indexOf('.');
    if (slash >= 0 && ((dot >= 0 && dot < slash) || w.slice(slash).split('-').length >= 3)) continue;
    if ((w.match(/-[^-]+/g) || []).length >= 4) continue;
    kept.push(w);
  }
  while (kept.length && kept.at(-1)[0] === '#' && /^#[\p{L}\d]+$/u.test(kept.at(-1))) kept.pop();
  const joined = kept.join(' ');
  const t = /^[a-z0-9]/i.test(joined) ? joined : joined.replace(/^(?:[^\p{L}\d¿¡"“«#]|#(Noticia|News|ÚltimaHora|Urgente)\b)+/iu, '');
  let end = t.length;
  while (end && (t[end - 1] === '|' || t[end - 1] === ' ')) end--;
  return t.slice(0, end);
}
// Cualquiera puede escribirlas: las que hablan de muertos o desaparecidos no se muestran (los medios lo informan en las noticias), y las que insultan o acusan, tampoco.
const DURO = /\b(?:muert[eo]s?|muertas?|murio|mur(?:ieron|iendo)|mueren?|morir|mort[eo]s?|mortas?|morrem?|morreu|morreram|mortal(?:es)?|mortais|letal\w*|obitos?|fallec\w*|falec\w*|(?:victimas?|vitimas?) fata(?:l|les|is)|cadaver\w*|desaparec\w*|ahog\w*|afog\w*|suicid\w*|asesin\w*|assassin\w*|dead|deaths?|died|dies|killed|missing|pedofil\w*|violador\w*|merda|matar?(?:on|am)|matou|mata(?:ndo|n)|mat[ao] (?:al?|\d+) |deceso\w*|difunt\w*|s(?:in|em) vida|cobr\w+ (?:\S+ ){0,3}vidas?|(?:perd|quit|llev)\w+ (?:(?:las?|sus?|as?|una|\d+|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|varias|muchas|tantas|otras?|mas|de|al|menos) ){0,4}vidas?)\b/;
// Subir la versión al cambiar DURO o las palabras vedadas: lo ya guardado se vuelve a filtrar una sola vez (cada vez costaría 5 ms de CPU).
const PUBLICABLE = 1;
// «Mató» con tilde siempre cuenta; sin tilde también es el monte y Mato Grosso.
export const duro = t => DURO.test(sinTilde(t.toLowerCase())) || /mató/i.test(t), publicable = t => !duro(t) && !grosero(t);
export async function social(io, st, vistos = {}) {
  // Un cuarto de las búsquedas; los tres primeros grupos llevan una etiqueta.
  const turn = group(io, redes), qs = Q.filter((_, i) => i % 4 === turn), tags = ETIQUETAS;
  const now = +io.now(), limpias = vistos.publicable === PUBLICABLE; limpiar(vistos); vistos.publicable = PUBLICABLE;
  if (!limpias) st.social = st.social.filter(p => publicable(p.t)); // antes de pedir: aunque fallen todas, lo guardado queda limpio
  const accepted = new Set(st.social.map(p => p.u));
  const got = await Promise.allSettled(qs.concat(tags.slice(turn, turn + 1)).map(async (q, i) => {
    const sky = i < qs.length, name = (sky ? 'bsky:' : 'mastodon:') + q;
    const old = vistos[name], full = sky ? 25 : 20;
    const load = async limit => {
      const url = sky ? 'https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?sort=latest&limit=' + limit + '&q=' + encodeURIComponent(q)
        : 'https://mastodon.social/api/v1/timelines/tag/' + q + '?limit=' + limit;
      const j = await get(io, url, 'json');
      return sky ? j.posts : j;
    };
    // Cada 10 minutos. Ampliar si falta la hora previa a la visita anterior.
    const small = old?.v === RULES && now - old.at < 15 * 6e4;
    let items = await load(small ? 10 : full);
    if (small && items.length === 10) {
      const last = items.at(-1);
      if (!(Date.parse(sky ? last?.record?.createdAt : last?.created_at) < old.at - 36e5)) items = await load(full);
    }
    const history = historyOf(vistos, name, now, 32), fresh = [];
    for (const p of items) {
      if (sky) {
        if (typeof p?.author?.handle !== 'string' || typeof p.uri !== 'string' || typeof p.record?.createdAt !== 'string' || p.labels?.length || p.record.reply) continue;
        const id = history.pending(p.uri);
        if (id == null || !history.recent(Date.parse(p.record.createdAt)) || typeof p.record.text !== 'string') continue;
        history.mark(id);
        fresh.push({ ...(history.again(id) && { na: 1 }), net: 'Bluesky', by: '@' + p.author.handle, at: p.record.createdAt, raw: p.record.text, u: 'https://bsky.app/profile/' + p.author.handle + '/post/' + p.uri.split('/').pop() });
      } else {
        if (typeof p?.account?.acct !== 'string' || typeof p.created_at !== 'string' || p.sensitive || p.in_reply_to_id || !okUrl(p.url)) continue;
        const id = history.pending(p.url);
        if (id == null || !history.recent(Date.parse(p.created_at)) || typeof p.content !== 'string') continue;
        history.mark(id);
        fresh.push({ ...(history.again(id) && { na: 1 }), net: 'Mastodon', by: '@' + p.account.acct, at: p.created_at, raw: p.content, u: p.url });
      }
    }
    history.save();
    vistos[name].at = now;
    return old && old.v !== RULES ? fresh : fresh.filter(p => !accepted.has(p.u));
  }));
  if (!got.some(g => g.status === 'fulfilled')) throw got[0].reason;
  const seen = new Set(), posts = [];
  for (const p of got.flatMap(g => g.value || [])) {
    if (seen.has(p.u) || !okUrl(p.u) || BOT.test(p.by)) continue; seen.add(p.u);
    const { raw, ...o } = p, t = tidy(dec(raw.slice(0, 1200))).replace(/\s+/g, ' ').trim(); if (t.length < 30 || !useful(t) || !publicable(t)) continue;
    // Tiene que nombrar una zona nuestra o un solo país de la región.
    const cc = landOf(t), regs = regsOf(t); if (!regs.length && !cc) continue;
    posts.push({ ...o, at: new Date(p.at).toISOString(), t: t.length > 200 ? t.slice(0, 200).replace(/\s\S*$/, '') + '…' : t, regs, cc: cc || (regs[0] && REGIONS.find(r => r.slug === regs[0]).cc) });
  }
  const by = {}; st.social = newest(now, posts, st.social, 200).filter(p => (by[p.by] = (by[p.by] || 0) + 1) <= 3).slice(0, 80);
}

// --- Registro internacional de desastres (GDACS): inundación, sequía, incendio, ciclón y volcán
const SA = { Argentina: 'AR', Paraguay: 'PY', Brazil: 'BR', Uruguay: 'UY', Bolivia: 'BO', Peru: 'PE', Ecuador: 'EC', Chile: 'CL', Colombia: 'CO', Venezuela: 'VE' };
export async function gdacs(io, st) {
  const day = n => new Date(+io.now() - n * 864e5).toISOString().slice(0, 10), m = {};
  const got = await Promise.all(['FL;DR', 'WF;TC;VO'].map(l => get(io, `https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=${l}&fromDate=${day(21)}&toDate=${day(0)}&alertlevel=Green;Orange;Red`, 'json')));
  for (const { properties: p } of got.flatMap(j => j.features || [])) for (const c of (p.country || '').split(',').map(s => SA[s.trim()]).filter(Boolean)) {
    const id = c + p.eventtype; if (!/^(FL|DR|WF|TC|VO)$/.test(p.eventtype) || !/^(Green|Orange|Red)$/.test(p.alertlevel)) continue; if (!m[id] || m[id].to < p.todate) m[id] = { cc: c, ty: p.eventtype, lvl: p.alertlevel, from: p.fromdate, to: p.todate, u: okUrl(p.url?.report || '') ? p.url.report : 'https://www.gdacs.org/' };
  }
  st.gdacs = Object.values(m).sort((a, b) => 'ROG'.indexOf(a.lvl[0]) - 'ROG'.indexOf(b.lvl[0]));
}

// Qué toca en cada minuto. Una tarea por línea y minuto: así entra en los 10 ms de CPU del plan gratuito.
// Los minutos libres se usan para repetir lo que falló o quedó atrasado; al empezar de cero se corre todo una vez.
const EVERY = { levels: 10, alertsSmn: 5, weather: 30, news: 2.5, news2: 2.5, alertsWmo: 5, quakes: 60, sgb: 30, sg: 60, salto: 180, dmh: 60, gdacs: 60, ina: 180, details: 180, flow: 360, dry: 720, calc: 60, dmhfc: 360, social: 2.5, roads: 60 };
const initial = Object.keys(EVERY).filter(k => !['news', 'social', 'news2', 'roads', 'dmhfc'].includes(k));
export function next(d, st, line = 'A') {
  if (line === 'B') return due(d, line);
  // B mantiene su vuelta incluso al arrancar. A recupera las demás tareas.
  const c = st.checked || {}, first = initial.find(k => !c[k] && !st.errors?.[k]); if (first) return first;
  const k = due(d); if (k) return k;
  const b = due(d, 'B'), late = Object.keys(EVERY).filter(k => k !== b && (!c[k] || d - new Date(c[k]) > EVERY[k] * 9e4)); // 1,5 veces su intervalo
  return late.length ? late[Math.floor(d / 6e5) % late.length] : null;
}
export function due(d, line = 'A') {
  const m = d.getUTCMinutes(), h = d.getUTCHours(), u = m % 10;
  if (line === 'B') return local.includes(u) ? 'news' : redes.includes(u) ? 'social' : 'news2';
  if (u % 5 === 0) return 'levels';
  if (u % 5 === 1) return 'alertsSmn';
  if (u === 2) {
    if (m % 30 === 2) return 'weather';
    if (m === 12) return 'dmh'; // antes de la cuenta (minuto 37), que usa esa medición
    if (m === 22) return 'roads';
    if (m === 52 && h % 12 === 5) return 'dry';
    if (m === 42) return 'gdacs';
    if (m === 52 && h % 6 === 0) return 'flow';
    if (m === 52 && h % 3 === 1) return 'ina';
    if (m === 52 && h % 6 === 3) return 'dmhfc';
    return null;
  }
  if (m === 37) return 'calc';
  if (m % 30 === 27) return 'sgb';
  if (m === 17 && h % 3 === 1) return 'dmhfc'; // el PDF, si la corrida anterior encontró uno nuevo; si no, la página otra vez
  if (m === 17 && h % 3 === 2) return 'salto';
  if (m === 47) return 'sg';
  if (u === 7) return m === 7 && h % 3 === 0 ? 'details' : 'quakes';
  return u === 3 || u === 8 ? 'news2' : 'alertsWmo';
}
const TASKS = { levels, sgb, sg, salto: saltogrande, dmh, dmhfc, ina, details, calc, flow, weather, dry, quakes, alertsSmn, alertsWmo, news, news2, social, gdacs, roads };
// Historial privado de cada tarea, fuera del JSON público.
export const historyKey = name => name === 'alertsSmn' ? 'seen' : name === 'alertsWmo' ? 'seenDmh' : name === 'details' ? 'turnoDetails' : name === 'levels' ? 'alturas' : ['news', 'news2', 'social'].includes(name) ? 'vistos' : null;
// Corre una tarea. Si falla, quedan los datos anteriores y se anota el error. Si no había nada nuevo que mirar, la tarea devuelve la hora de su última lectura.
export async function run(name, io, st, seen = {}) {
  delete st.feeds; // Estados anteriores al historial separado.
  try {
    const at = io.now().toISOString(), r = await TASKS[name](io, st, seen);
    if (r === false) { st.errors[name] = 'Sin fuentes disponibles'; return seen; }
    st.checked[name] = typeof r === 'string' ? r : at; delete st.errors[name];
    return ['alertsSmn', 'alertsWmo'].includes(name) ? r : seen;
  } catch (e) { st.errors[name] = String(e?.message || e).replace(/https?:\/\/\S+/gi, '[URL]').slice(0, 120); return seen; }
}
