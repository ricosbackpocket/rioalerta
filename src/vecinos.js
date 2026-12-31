// Nivel del río en ciudades de Brasil (dos veces por hora) y de Uruguay (una), en dos tareas por los 10 ms de CPU. Si falla una estación, las demás se actualizan igual.
// Brasil: página de la estación en el SACE del Servicio Geológico (SGB), con un mes de mediciones y sus cotas de alerta y de inundación.
// Uruguay: página de la estación en Salto Grande, por rango de fechas. La cota de seguridad de cada ciudad (seg) es la que publica el SINAE.
import { get } from './collect.js';
import { REGIONS } from '../config/regions.js';

const HORA = 36e5, DIA = 24 * HORA, DIAS = 45;
export const SGB = 'https://sace.sgb.gov.br/niveis/relatorio.php?', SG = 'https://www.saltogrande.org/datos_estacion.php?estacion=';
const BR = REGIONS.filter(r => r.sgb), UY = REGIONS.filter(r => r.sg);
// Las dos fuentes escriben la hora local, UTC-3, sin decirlo. Son miles de horas por página: cada fecha se interpreta una sola vez.
let ult = '', base = 0;
const hora = s => { const d = s.slice(0, 10); if (d !== ult) { ult = d; base = Date.parse(d) + 3 * HORA; } return base + s.slice(11, 13) * HORA + s.slice(14, 16) * 6e4; };
const nDia = t => Math.floor((t - 3 * HORA) / DIA), dia = t => new Date(nDia(t) * DIA).toISOString().slice(0, 10);
const plus = (d, k) => new Date(Date.parse(d) + k * DIA).toISOString().slice(0, 10), r2 = x => Math.round(x * 100) / 100;
const bueno = (t, v) => Number.isFinite(t) && Number.isFinite(v) && Math.abs(v) <= 40;

// Mediciones [hora, metros], de la más vieja a la más nueva, y las cotas en metros. Sin `todo` lee solo los últimos cuatro días.
export function leerSgb(html, nombre, todo) {
  const fin = /Última medição:\s*<b>(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d)/.exec(html), cota = /([\d.,]+)\s+Cota \(cm\)/.exec(html);
  const lista = k => { const a = html.indexOf(`const ${k} = [`), b = html.indexOf(']', a); return a < 0 || b < 0 ? null : [html.indexOf('[', a) + 1, b]; };
  const L = lista('labels'), C = lista('valoresCota');
  if (!fin || !cota || !L || !C || !html.includes(nombre)) throw new Error('SGB: formato distinto');
  const cola = ([a, b], ancho) => { const l = html.slice(todo ? a : Math.max(a, b - 400 * ancho), b).split(','); if (!todo && b - 400 * ancho > a) l.shift(); return l; };
  const t = cola(L, 23), v = cola(C, 8), n = Math.min(t.length, v.length), pts = [];
  if (todo && t.length !== v.length) throw new Error('SGB: formato distinto');
  for (let i = n; i > 0; i--) {
    const s = t[t.length - i].trim(), x = v[v.length - i].trim(), at = hora(s.slice(1, 17)), m = x && +x / 100;
    if (x && bueno(at, m)) pts.push([at, m]);
  }
  // El título repite la última medición: si no coincide con el final del gráfico, algo cambió.
  const z = pts[pts.length - 1], cm = +cota[1].replace(/\.(?=\d{3}(?!\d))/g, '').replace(',', '.');
  if (!z || z[0] !== hora(`${fin[3]}-${fin[2]}-${fin[1]} ${fin[4]}`) || Math.abs(z[1] * 100 - cm) > 1.01) throw new Error('SGB: el gráfico no coincide con la última medición');
  const de = k => { const m = new RegExp(`Cota de ${k} (?:&gt;|>)= (\\d+(?:\\.\\d+)?)\\s*<`).exec(html); return m ? +m[1] / 100 : null; };
  return { pts, a: de('alerta'), e: de('inundação') };
}
export function leerSg(html, id) {
  const a = html.indexOf("$.jqplot('charthidro', [["), b = html.indexOf(']]]', a);
  if (!html.includes('datos_estacion_csv.php?estacion=' + id)) throw new Error('Salto Grande: formato distinto');
  const pts = a < 0 || b < 0 ? [] : [...html.slice(a, b + 1).matchAll(/\["(\d{4}-\d\d-\d\d \d\d:\d\d):\d\d",\s*(-?\d+(?:\.\d+)?)\]/g)].map(m => [hora(m[1]), +m[2]]).filter(p => bueno(...p));
  return { pts: pts.sort((p, q) => p[0] - q[0]) };
}

// Promedio de cada día. Uno con muchas menos mediciones que los demás no sirve: serían unas pocas horas.
function promedios(pts) {
  const o = new Map(); for (const [t, v] of pts) { const d = nDia(t), s = o.get(d); if (s) { s[0] += v; s[1]++; } else o.set(d, [v, 1]); }
  const tope = Math.max(...[...o.values()].map(s => s[1]));
  return [...o].filter(([, s]) => s[1] >= tope * .6).map(([d, s]) => [new Date(d * DIA).toISOString().slice(0, 10), r2(s[0] / s[1])]);
}
function guardar(R, r, { pts, a = null, e = null }, now, viejos) {
  const z = pts[pts.length - 1], old = R.lv;
  if (!viejos) {
    if (!z || z[0] > +now + HORA || z[0] < now - 7 * DIA) return false;
    if (old && Date.parse(old.at) > z[0]) return true;
    // Cuánto cambió en 24, 48 y 72 horas: contra la medición más cercana a esa hora, con tres horas de tolerancia.
    const antes = h => { let k = null, d = 3 * HORA; for (const [t, v] of pts) { const x = Math.abs(z[0] - h * HORA - t); if (x <= d) { d = x; k = v; } } return k == null ? null : r2(z[1] - k); };
    const at = new Date(z[0] - 3 * HORA).toISOString().slice(0, 19) + '-03:00', v = r2(z[1]), prev = old && old.at !== at ? { v: old.v, at: old.at } : old?.prev ?? null;
    e ??= r.seg ?? null;
    R.lv = { src: r.sgb ? 'sgb' : 'sg', v, at, prev, d24: antes(24), d48: antes(48), d72: antes(72), a, e, st: null };
  }
  const o = {}, hoy = dia(Date.parse(R.lv.at)), from = plus(hoy, -DIAS), t0 = pts[0]?.[0] ?? 0, borde = dia(t0), entero = t0 - 3 * HORA - nDia(t0) * DIA <= HORA;
  (R.ser?.vals || []).forEach((v, i) => { if (v != null) o[plus(R.ser.from, i)] = v; });
  // El primer día leído suele empezar por la mitad y su promedio sería falso (con el río en subida, casi un metro): solo se usa si arranca a la medianoche y no hay otro. El de hoy está incompleto.
  for (const [d, v] of promedios(pts)) if (d < hoy && (d !== borde || (entero && o[d] == null))) o[d] = v;
  R.ser = { from, vals: Array.from({ length: DIAS }, (_, i) => o[plus(from, i)] ?? null) };
  return true;
}
// Los días que faltan en la historia de una zona, sin contar los que ya se pidieron hoy.
const faltan = (R, hoy) => { const o = {}; (R.ser?.vals || []).forEach((v, i) => { if (v != null) o[plus(R.ser.from, i)] = 1; }); return Array.from({ length: DIAS }, (_, i) => plus(hoy, i - DIAS)).filter(d => !o[d]); };

const url = d => d.split('-').reverse().join('/');
function anotar(st, zonas, got, now) {
  let bien = 0;
  got.forEach((g, i) => { if (g.status === 'fulfilled') { const [R, x] = g.value; if (guardar(R, zonas[i], x, now)) { st.regions[zonas[i].slug] = R; bien++; } } });
  if (bien * 2 < zonas.length) throw got.find(g => g.status === 'rejected')?.reason || new Error('Sin mediciones nuevas');
}
export async function sgb(io, st) {
  const now = io.now(), hoy = dia(+now);
  // El mes entero se lee de a una estación por corrida y una vez por día, solo si le faltan días: es lo que más cuesta. Van por turno, así una que falla no tapa a las demás.
  const cola = BR.filter(r => { const R = st.regions[r.slug]; return R?.hist?.at !== hoy && faltan(R || {}, hoy).some(d => d >= plus(hoy, -28)); }), entera = cola[Math.floor(now / (HORA / 2)) % cola.length];
  anotar(st, BR, await Promise.allSettled(BR.map(async r => {
    const R = { ...st.regions[r.slug] }, todo = r === entera;
    const x = leerSgb(await get(io, SGB + 'apenas_grafico=sim&' + r.sgb, 'text', 25000), r.name, todo);
    if (todo) R.hist = { at: hoy, p: [1] };
    return [R, x];
  })), now);
}
export async function sg(io, st) {
  const now = io.now(), hoy = dia(+now), leer = async (r, a, b) => leerSg(await get(io, `${SG}${r.sg}&desde=${url(a)}&hasta=${url(b)}`, 'text', 25000), r.sg);
  anotar(st, UY, await Promise.allSettled(UY.map(async r => [{ ...st.regions[r.slug] }, await leer(r, plus(hoy, -4), hoy)])), now);
  // Una semana vieja por corrida, hasta completar los 45 días. Cada una se pide una sola vez por día, conteste o no: así una que falla no tapa a las demás.
  for (const r of UY) {
    const R = { ...st.regions[r.slug] }, h = R.hist?.at === hoy ? R.hist.p : [], d = R.lv && faltan(R, hoy).find(d => d < plus(hoy, -4) && !h.some(p => d >= p && d <= plus(p, 6)));
    if (!d) continue;
    R.hist = { at: hoy, p: [...h, d] }; st.regions[r.slug] = R;
    try { guardar(R, r, await leer(r, d, [plus(d, 6), plus(hoy, -1)].sort()[0]), now, true); } catch { /* se vuelve a pedir mañana */ }
    break;
  }
}
