// Nuestra estimación del nivel para los próximos días. NO es un pronóstico oficial.
// Mezcla dos cuentas. Una prolonga la velocidad de los últimos 3 días, frenándola un poco cada día. La otra suma lo que aporta cada dato: el nivel y el
// cambio río arriba, la lluvia que ya cayó y la prevista, con números fijos sacados de 2015-2026 (config/formula.js, los escribe tools/formula.mjs).
// Cada cuenta pesa según lo que se equivocó en ese puerto con el río alto y en los últimos 45 días: si una empieza a fallar, pesa menos sola.
import { REGIONS } from '../config/regions.js';
import { FORMULA, LIMITES } from '../config/formula.js';

const DAY = 864e5, num = k => Math.floor(Date.parse(k + 'T12:00:00Z') / DAY), iso = n => new Date(n * DAY).toISOString().slice(0, 10);
const ok = Number.isFinite, r2 = x => Math.round(x * 100) / 100, cm = x => Math.round(x * 100) || 0;
export const PREV = 6; // Open-Meteo: lluvia prevista hasta 6 días después de hoy
// Cuánto cambia el nivel en h días al ritmo p (metros por día)
export const ritmo = (p, h) => p * (1 - .95 ** h) / .05;
// Lo que se multiplica por los números de FORMULA. up: [nivel, ritmo] de cada puerto de río arriba; caida y prevista en mm.
export const rasgos = (h, p, z, up, caida, prevista) => { const x = [1, ritmo(p, h), z]; for (const [u, d] of up) x.push(d, u); x.push(caida / 100, prevista / 100); return x; };
export const cuantil = (a, p) => { const s = Float64Array.from(a).sort(), i = (s.length - 1) * p, l = Math.floor(i); return s[l] + (s[Math.min(l + 1, s.length - 1)] - s[l]) * (i - l); };
// Los errores de antes de 2027 cuentan como 15 días; los recientes, uno por día. r: lo que suma equivocarse en la lluvia prevista, porque el repaso usa la que cayó.
export const peso = (nueva, vieja, en, ev, r = 0) => { let a = 15 * (en + r), b = 15 * ev; for (const e of nueva) a += e * e + r; for (const e of vieja) b += e * e; return b / (a + b); };

// Todo sobre los mismos días: el lugar 0 es B, el último es B + LEN - 1. Las fechas se leen una sola vez, porque es lo que más tarda.
const LEN = 75, vacio = () => new Float64Array(LEN).fill(NaN);
function preparar(regions, slug, B, cache, ahora) {
  if (cache[slug]) return cache[slug];
  const R = regions[slug] || {}, o = cache[slug] = { niv: vacio(), mm: vacio(), lv: null };
  const put = (a, s) => { if (!s?.vals || !s.from) return; const k = num(s.from) - B; s.vals.forEach((v, i) => { if (ok(v) && k + i >= 0 && k + i < LEN) a[k + i] = v; }); };
  put(o.niv, R.ser); put(o.mm, R.rain);
  const W = R.wx?.days; if (Array.isArray(W) && W.length) { // si están todos los días seguidos, alcanza con leer la primera fecha
    const k = W[0] ? num(W[0][0]) - B : NaN, z = W[W.length - 1], seguido = W.every(Boolean) && num(z[0]) - B === k + W.length - 1;
    W.forEach((w, i) => { if (!w || !ok(w[1])) return; const j = seguido ? k + i : num(w[0]) - B; if (j >= 0 && j < LEN && !ok(o.mm[j])) o.mm[j] = w[1]; });
  }
  const t = Date.parse(R.lv?.at) / DAY, lim = LIMITES[slug];
  // Una medición de más de 2 días o con fecha futura no sirve para calcular. Las de Paraguay (DMH) son diarias y van fechadas al mediodía: pueden adelantarse unas horas.
  if (ok(R.lv?.v) && ahora - t < 2 && t - ahora < (R.lv.src === 'dmh' ? .5 : .01)) {
    const { v, d72 } = R.lv, k = Math.floor(t - .125), T = k - B, n = k + .625, q = ok(d72) ? d72 : (v - o.niv[T - 3]) * 3 / (t - n + 3);
    // Las cuentas son con el nivel del mediodía: la última lectura se corre hasta esa hora con el ritmo de estos días.
    // LIMITES: mínimo, máximo y mayor cambio en 3 días desde 2005. Muy lejos de eso es un error de lectura; apenas afuera, algo que no se vio nunca (raro).
    if (ok(q) && !(lim && (v < lim[0] - 1 || v > lim[1] + 3 || Math.abs(q) > 1.5 * lim[2]))) o.lv = { v, T, p: q / 3, t, noon: n, raro: !!lim && (v < lim[0] || v > lim[1] || Math.abs(q) > lim[2]) };
  }
  return o;
}
function zona(slug, regions, F, B, cache, ahora) {
  const Z = preparar(regions, slug, B, cache, ahora); if (!Z.lv) return null;
  const { v, T, p } = Z.lv, z = v - p * (Z.lv.t - Z.lv.noon), own = Z.niv; let up, U, L, raro = Z.lv.raro;
  if (F) {
    U = F.up.map(s => preparar(regions, s, B, cache, ahora));
    up = U.map(({ lv }) => lv && Math.abs(Z.lv.noon - lv.t) <= 1.5 ? [lv.v + lv.p * (Z.lv.noon - lv.t), lv.p] : null);
    // Lluvia media de esos lugares, sumada desde el primer día: la de un tramo es una resta. Donde falta un día, la resta da NaN.
    L = new Float64Array(LEN + 1); const M = F.ll.map(s => preparar(regions, s, B, cache, ahora).mm), hueco = new Int32Array(LEN + 1);
    for (let i = 0; i < LEN; i++) { let s = 0; for (const m of M) s += m[i]; hueco[i + 1] = hueco[i] + !ok(s); L[i + 1] = L[i] + (ok(s) ? s / M.length : 0); }
    F = { ...F, mm: (a, b) => a < 0 || b >= LEN || hueco[b + 1] > hueco[a] ? NaN : L[b + 1] - L[a] };
    if (up.includes(null) || !ok(F.mm(T - 4, T)) || !ok(F.mm(T + 1, T + Math.min(F.c.length, PREV)))) F = null; else raro ||= U.some(u => u.lv.raro);
  }
  // Repaso de los últimos 45 días, solo con días ya terminados. X: lo que no cambia con h, en el orden de "rasgos" y sin la lluvia prevista; el ritmo (lugar 1) se suma aparte.
  const n = F ? 4 + 2 * U.length : 0, X = new Float64Array(LEN * n), dia = [], tr = [], c = [], caida = F && F.mm(T - 4, T);
  for (let i = 4; i < T - 1; i++) {
    if (!ok(own[i] - own[i - 3])) continue;
    if (F) {
      const r = F.mm(i - 4, i); let k = dia.length * n, s = r; X[k++] = 1; X[k++] = 0; X[k++] = own[i];
      for (const u of U) { X[k++] = (u.niv[i] - u.niv[i - 3]) / 3; X[k++] = u.niv[i]; s += X[k - 2]; }
      if (!ok(s)) continue; X[k] = r / 100;
    }
    dia.push(i);
  }
  const prev = []; let g = 0;
  for (let h = 1; h <= (F ? F.c.length : 3); h++) {
    const nueva = [], vieja = [], C = F?.c[h - 1], m = Math.min(h, PREV), kh = ritmo(1, h);
    for (let j = 0; j < dia.length; j++) {
      const i = dia[j]; if (i + h >= T) break; const e = own[i + h] - own[i], q = kh * (own[i] - own[i - 3]) / 3; if (!ok(e)) continue;
      if (F) { let s = C[1] * q + C[n] * F.mm(i + 1, i + m) / 100 - e; if (!ok(s)) continue; for (let k = j * n, a = 0; a < n; a++) s += X[k + a] * C[a]; nueva.push(s); }
      vieja.push(q - e);
    }
    let w = 0, ap = [z - v + ritmo(p, h)];
    if (F) {
      const mm = F.mm(T + 1, T + m); prev.push(Math.round(mm)); w = peso(nueva, vieja, ...F.e[h - 1], F.r?.[h - 1]);
      const x = rasgos(h, p, z, up, caida, mm); let s = C[0]; for (let i = 2; i < n - 1; i++) s += x[i] * C[i];
      ap = [z - v + (w * C[1] + 1 - w) * ritmo(p, h), w * s, w * C[n - 1] * x[n - 1], w * C[n] * x[n]];
    } else if (vieja.length < 18) break;
    const err = vieja.map((e, i) => Math.abs(F ? w * nueva[i] + (1 - w) * e : e)), mid = ap.reduce((a, b) => a + b, v);
    // El margen nunca se achica con los días. Si algo está fuera de lo visto desde 2005, se agranda la mitad.
    g = Math.max(g, (raro ? 1.5 : 1) * Math.max(.05, F ? F.q[h - 1] : 0, err.length >= 12 ? cuantil(err, .95) : 0));
    tr.push([iso(B + T + h), r2(mid), r2(mid - g), r2(mid + g)]);
    // Lo que se pierde al redondear va al aporte más grande: así la tabla suma lo mismo que la línea.
    const a = ap.map(cm), k = a.reduce((k, x, i) => Math.abs(x) > Math.abs(a[k]) ? i : k, 0); a[k] += cm(r2(mid) - v) - a.reduce((x, y) => x + y, 0); c.push([h, ...a]);
  }
  return tr.length ? { tr, cal: { d: iso(B + T), v, c, ...raro && { raro: 1 }, ...F && { up: F.up.map((s, i) => [s, r2(U[i].lv.v), cm(U[i].lv.p * 3)]), ll: F.ll, mm: [Math.round(caida), prev], m: F.m } } } : null;
}
// regions: st.regions con lv, ser, rain y wx. Devuelve { tr, cal } de cada zona con medidor argentino y de las paraguayas que tienen fórmula; null donde no alcanza lo que hay.
// tr: [[día, nivel, mínimo, máximo], ...]. cal.c: [[días, ritmo propio, río arriba, lluvia caída, lluvia prevista], ...] en cm (solo el ritmo si faltan los demás datos).
// cal.mm: [mm caídos, [mm previstos hasta cada día]]. cal.raro: algo está fuera de lo medido desde 2005.
export function calcular(regions, now = new Date()) {
  const out = {}, ahora = +now / DAY, B = Math.floor(ahora) - 60, cache = {};
  for (const r of REGIONS) if (r.gauge || FORMULA[r.slug]) { const F = FORMULA[r.slug]; out[r.slug] = !r.marea && zona(r.slug, regions, F, B, cache, ahora) || { tr: null, cal: null }; }
  return out;
}
