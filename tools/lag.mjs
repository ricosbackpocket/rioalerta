// Cuánto tarda una suba en llegar de un puerto a otro. Escribe config/lag.js; se corre a mano, una sola vez.
// Lee .raw/niveles/<zona>.json, { "2026-12-27": 10.28, ... }, nivel diario:
//   INA: https://alerta.ina.gob.ar/pub/datos/datos&timeStart=2005-01-01&timeEnd=2026-12-28&siteCode=19&varId=2&format=json (tablas de Prefectura Naval)
//   DMH: https://www.meteorologia.gov.py/nivel-rio/vermas_convencional.php?code=2000086134&page=1 (15 días por página: pedir despacio)
//   Villeta: https://siaguapy.mades.gov.py/historico-datos/11/data (la misma medición de la DMH, toda junta, desde fines de 2021)
// Dos métodos distintos: la demora que mejor alinea los cambios de nivel y los días entre los picos de crecida.
// El rango va del cuarto al tercer cuarto de las crecidas. Se comprueba en cuatro partes: se tapa un cuarto de los años, se calcula todo solo con el resto
// y se mira si acierta, con un día de margen, las crecidas del cuarto tapado, buscadas solo ahí. Tiene que acertar al menos la mitad del total.
// Con historia corta (Porto Murtinho, desde fines de 2024) no hay picos suficientes: los cambios de 3 y de 7 días tienen que coincidir con fuerza, también en cada mitad por separado.
// Si no hay relación directa clara se suman los tramos intermedios, y esa suma pasa la misma prueba con las dos puntas. Si nada alcanza, no se escribe nada.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { BY_SLUG } from '../config/regions.js';
import { upstream } from '../config/rivers.js';

const PURE = new Function(readFileSync(new URL('../web/pure.js', import.meta.url), 'utf8') + ';return PURE')();
const DAY = 864e5, D0 = Date.parse('2005-01-01'), ND = Math.round((Date.now() - D0) / DAY);
const A = {};
for (const f of readdirSync('.raw/niveles')) {
  const o = JSON.parse(readFileSync('.raw/niveles/' + f)), a = A[f.slice(0, -5)] = new Array(ND).fill(NaN);
  for (const d in o) { const i = Math.round((Date.parse(d) - D0) / DAY); if (i >= 0 && i < ND) a[i] = o[d]; }
}
// El puerto de enfrente, sobre el mismo río, vale como la misma medición.
const same = { encarnacion: 'posadas', alberdi: 'formosa' }, serie = s => A[s] || A[same[s]];
const ok = a => a.filter(Number.isFinite), q = (a, p) => { const s = ok(a).sort((x, y) => x - y); return s[Math.floor(s.length * p)]; };
// Un rango más ancho que esto ya no le dice nada a nadie
const wide = (lo, hi) => hi - lo > Math.min(8, Math.max(5, .65 * hi));
const dif = (a, w) => a.map((v, i) => { const d = v - a[i - w]; return i >= w && Math.abs(d) < 1.3 * w ? d : NaN; });
const only = (a, b) => b ? a.map((v, i) => b.some(([x, y]) => i >= x && i < y) ? v : NaN) : a; // solo los días de esos bloques; lo demás queda sin dato
function corr(x, y, l, min) {
  let n = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
  for (let i = l; i < ND; i++) { const a = x[i - l], b = y[i]; if (a !== a || b !== b) continue; n++; sx += a; sy += b; xx += a * a; yy += b * b; xy += a * b; }
  return n < min ? NaN : (xy / n - sx / n * sy / n) / Math.sqrt((xx / n - (sx / n) ** 2) * (yy / n - (sy / n) ** 2));
}
function align(u, z, w, max) {
  const x = dif(u, w), y = dif(z, w); let b = { r: -1, l: NaN };
  for (let l = 0; l <= max; l++) { const r = corr(x, y, l, 200); if (r > b.r) b = { r, l }; }
  return b;
}
// Picos: el máximo de tres semanas, en la parte alta del río (hi) y con una suba de medio metro o más
function peaks(a, hi) {
  const w = 10, out = [];
  for (let i = w; i < ND - w; i++) {
    if (!(a[i] >= hi)) continue;
    const s = ok(a.slice(i - w, i + w + 1));
    if (s.length < 16 || Math.max(...s) > a[i] || (out.length && i - out[out.length - 1] <= w)) continue;
    if (a[i] - Math.min(...ok(a.slice(i - w, i))) >= .5) out.push(i);
  }
  return out;
}
function gaps(u, z, max, hi) {
  const g = [];
  for (const p of peaks(u, hi)) {
    const from = Math.max(0, p - 3), to = Math.min(ND - 1, p + max); if (ok(z.slice(from, to + 1)).length < .8 * (to - from + 1)) continue; // sin casi todos los días no se sabe cuál fue el pico
    let b = -1; for (let i = from; i <= to; i++) if (Number.isFinite(z[i]) && (b < 0 || z[i] > z[b])) b = i;
    if (b > from && b < to) g.push(b - p);
  }
  return g;
}
const hits = (g, lo, hi) => g.filter(o => o >= lo - 1 && o <= hi + 1).length;
const both = (us, zs) => { const u = serie(us), z = serie(zs); return u && z && u !== z ? { u, z, max: Math.min(45, Math.ceil(km(us, zs) * 1.4 / 25) + 6) } : null; };
// Días con dato en los dos puertos, en n bloques seguidos
function blocks(u, z, n) {
  const d = u.map((v, i) => Number.isFinite(v) && Number.isFinite(z[i]) ? i : -1).filter(i => i >= 0), c = Array.from({ length: n }, (_, k) => k ? d[Math.floor(d.length * k / n)] : 0);
  return c.map((a, k) => [a, c[k + 1] ?? ND]);
}
// Rango calculado solo con los días de esos bloques (todos, si no se dice); el método también se elige solo con ellos: con menos de 8 picos, nada más que la alineación de los cambios.
const memoF = {};
function fit(us, zs, days) {
  return memoF[[us, zs, days]] ??= (() => {
    const o = both(us, zs), u = only(o.u, days), z = only(o.z, days), { max } = o, c3 = align(u, z, 3, max), c7 = align(u, z, 7, max), g = gaps(u, z, max, q(u, .6));
    const short = g.length < 8, c = [c3, c7].filter(o => o.r >= .55 && o.l < max).map(o => o.l), d = short ? c : g, can = c.length && d.length && !(short && c.length < 2);
    return { c3, c7, short, n: g.length, max, lo: can ? Math.max(0, Math.min(...c, q(d, .25))) : NaN, hi: can ? Math.max(0, ...c, q(d, .75)) : NaN };
  })();
}
const sum = (path, days) => path.slice(1).map((z, i) => fit(path[i], z, days)).reduce((a, b) => ({ lo: a.lo + b.lo, hi: a.hi + b.hi }), { lo: 0, hi: 0 });
// Prueba con lo tapado, para un tramo o una suma de tramos: [aciertos, total] de las crecidas entre las dos puntas
function proof(path) {
  const us = path[0], zs = path[path.length - 1], { u, z, max } = both(us, zs), B = blocks(u, z, 4); let good = 0, all = 0;
  for (const b of B) {
    const rest = B.filter(x => x !== b), e = sum(path, rest), g = gaps(only(u, [b]), only(z, [b]), max, q(only(u, rest), .6));
    all += g.length; if (Number.isFinite(e.hi)) good += hits(g, e.lo, e.hi);
  }
  return [good, all];
}
// Lo mismo con historia corta: la alineación de cada mitad, sola, contra el rango de la otra
function halves(path, min) {
  const us = path[0], zs = path[path.length - 1], { u, z } = both(us, zs), B = blocks(u, z, 2), say = [];
  const fine = B.every((b, k) => {
    const e = sum(path, [B[1 - k]]), { c3, c7 } = fit(us, zs, [b]); say.push(`${c3.r.toFixed(2)}:${c3.l}/${c7.r.toFixed(2)}:${c7.l}`);
    return Number.isFinite(e.hi) && [c3, c7].every(c => c.r >= min && c.l >= e.lo - 1 && c.l <= e.hi + 1) && Math.abs(c3.l - c7.l) <= 2;
  });
  return [fine, say.join(' ')];
}
function direct(us, zs) {
  if (!both(us, zs)) return { no: 'sin serie' };
  const { c3, c7, short, n, max, lo, hi } = fit(us, zs), info = `r3 ${c3.r.toFixed(2)}:${c3.l} r7 ${c7.r.toFixed(2)}:${c7.l} picos ${n}`, path = [us, zs];
  if (short) {
    if (!(Math.min(c3.r, c7.r) >= .7 && Math.max(c3.l, c7.l) < max && Math.abs(c3.l - c7.l) <= 1)) return { no: info };
    const [fine, say] = halves(path, .55); return fine ? { lo, hi, path, info: info + ' historia corta', test: say } : { no: info + ' las mitades no coinciden ' + say, bad: 1 };
  }
  if (!Number.isFinite(hi)) return { no: info };
  if (wide(lo, hi)) return { no: info + ` no coinciden ${lo}-${hi}` };
  const [good, all] = proof(path); return all < 6 || good < all / 2 ? { no: info + ` no acierta ${good}/${all} (${lo}-${hi})`, bad: 1 } : { lo, hi, path, info, test: `${good}/${all}` };
}
// Una suma de tramos pasa la misma prueba que un tramo directo, con las crecidas entre las dos puntas
function chain(path) {
  if (!both(path[0], path[path.length - 1])) return '';
  const [good, all] = proof(path); if (all >= 6) return good >= all / 2 ? `${good}/${all}` : '';
  const [fine, say] = halves(path, .4); return fine ? say : '';
}
const km = (a, b) => PURE.km(BY_SLUG[a], BY_SLUG[b]), ups = {}, UP = z => ups[z] ??= upstream(z, km), out = {}, memo = {};
// Directo o, si no se puede, la suma de tramos por el puerto intermedio que deja el rango más angosto
function best(u, z) {
  const k = u + '>' + z; if (memo[k]) return memo[k];
  let r = direct(u, z);
  // Lo que ya falló la prueba directa no entra sumando tramos.
  if (r.no && !r.bad) for (const m of UP(z).slice(0, UP(z).indexOf(u))) {
    if (!UP(m).includes(u)) continue;
    const a = best(u, m), b = best(m, z); if (a.no || b.no) continue;
    const lo = a.lo + b.lo, hi = a.hi + b.hi; if (wide(lo, hi) || !(r.no || hi - lo < r.hi - r.lo)) continue;
    const path = [...a.path, ...b.path.slice(1)], test = chain(path); if (test) r = { lo, hi, path, info: 'por ' + path.slice(1, -1).join(', '), test };
  }
  return memo[k] = r;
}
for (const z of Object.keys(BY_SLUG)) if (!BY_SLUG[z].marea) for (const u of UP(z)) {
  const r = best(u, z);
  console.log(`${u} > ${z}`.padEnd(44), r.no ? '--  ' + r.no : `${r.lo} a ${r.hi} d   ${r.info}   comprobado: ${r.test}`);
  if (!r.no) out[`${u}>${z}`] = [r.lo, r.hi];
}
writeFileSync('config/lag.js', `// Días que tarda una suba en llegar de un puerto a otro (mínimo y máximo). Lo escribe tools/lag.mjs; sin entrada, la página dice que no hay datos.
export const LAG_YEARS = '2005-2026';
export const LAG = {
${Object.entries(out).map(([k, v]) => `  '${k}': [${v}],`).join('\n')}
};
`);
