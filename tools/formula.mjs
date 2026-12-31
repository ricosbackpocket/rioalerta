// Escribe config/formula.js: los números fijos de src/calculo.js. No hace falta volver a correrlo; sirve para rehacerlos con más años de datos.
// node tools/formula.mjs <carpeta con niveles/*.json {día: m}> <carpeta con lluvia/*.json {día: mm}> <carpeta de tools/lluvia-prevista.mjs> [--probar zona,zona] [--hasta 2026-10-31 --salida archivo.json]
// Con salida .json guarda los datos para tools/archivo.mjs. Por defecto escribe el módulo de la página.
// Con --hasta no se usa nada posterior a ese día: sirve para rehacer estimaciones pasadas sin que la fórmula conozca lo que vino después.
// Niveles diarios: Prefectura (vía RíoAlert e INA) y DMH de Paraguay. Lluvia diaria: archivo de Open-Meteo en el punto de cada zona.
// Prueba: cada año se calcula con números hechos sin ese año ni los días vecinos que lo tocan. Tampoco lo usan el peso inicial, r ni los errores recientes, aunque sean de fines del año anterior.
// "Alto" es el 20 % de los días con el río más alto. Los topes salen de los años anteriores a PROBADO, así el error publicado no los conoce de antemano. Para los otros años son solo una definición común.
// Los números se ajustan con la lluvia que cayó. Los días de 2026 (PROBADO; los textos del sitio nombran ese año) se prueban con la lluvia que se preveía: de ahí salen el error publicado (m), el margen (q) y r.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { rasgos, ritmo, peso, cuantil, PREV } from '../src/calculo.js';
import { BY_SLUG } from '../config/regions.js';
const [,, NIV, LLU, PRE] = process.argv, opt = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] || ''; }, only = opt('--probar'), HASTA = opt('--hasta') || '9999', SALIDA = opt('--salida') || new URL('../config/formula.js', import.meta.url), H = 7, WIN = 41, MIN = 60, PROBADO = '2026', DAY = 864e5, D0 = Date.parse('2015-12-01'), files = d => readdirSync(d).filter(f => f.endsWith('.json')).map(f => [f.slice(0, -5), Object.fromEntries(Object.entries(JSON.parse(readFileSync(d + '/' + f, 'utf8'))).filter(e => e[0] <= HASTA))]);
const ZONAS = {
  asuncion: [['concepcion'], ['asuncion', 'concepcion']],
  clorinda: [['asuncion', 'concepcion'], ['asuncion', 'concepcion']], formosa: [['clorinda', 'asuncion', 'concepcion'], ['formosa', 'asuncion', 'concepcion']],
  'puerto-bermejo': [['formosa', 'clorinda', 'asuncion'], ['puerto-bermejo', 'formosa', 'asuncion']], 'isla-del-cerrito': [['paso-de-la-patria', 'formosa', 'itati'], ['corrientes', 'formosa']],
  posadas: [['puerto-iguazu'], ['posadas', 'puerto-iguazu']], ituzaingo: [['posadas', 'puerto-iguazu'], ['ituzaingo', 'posadas']], itati: [['ituzaingo', 'posadas', 'puerto-iguazu'], ['ituzaingo', 'posadas']],
  'paso-de-la-patria': [['itati', 'ituzaingo', 'formosa'], ['corrientes', 'posadas']], corrientes: [['itati', 'ituzaingo', 'formosa'], ['corrientes', 'posadas']], resistencia: [['corrientes', 'itati', 'formosa'], ['corrientes', 'posadas']],
  'bella-vista': [['corrientes', 'itati', 'formosa'], ['corrientes', 'goya']], goya: [['bella-vista', 'corrientes', 'itati'], ['goya', 'corrientes']], reconquista: [['goya', 'corrientes', 'itati'], ['goya', 'corrientes']],
  'la-paz': [['reconquista', 'goya'], ['la-paz', 'goya']], 'santa-fe': [['la-paz', 'reconquista', 'goya'], ['santa-fe', 'la-paz']], parana: [['la-paz', 'reconquista', 'goya'], ['parana', 'la-paz']],
  rosario: [['parana', 'la-paz', 'reconquista'], ['rosario', 'parana']],
  esquina: [['reconquista', 'goya', 'corrientes'], ['goya', 'la-paz']], diamante: [['parana', 'la-paz', 'reconquista'], ['parana', 'la-paz']], 'san-nicolas': [['rosario', 'parana', 'la-paz'], ['rosario', 'parana']],
  // Zárate y Tigre se probaron: la marea y el viento mandan y la cuenta erra 30 a 45 cm.
  ramallo: [['san-nicolas', 'rosario', 'parana'], ['rosario', 'parana']], 'san-pedro': [['ramallo', 'rosario', 'parana'], ['rosario', 'parana']],
  colon: [['concordia'], ['colon', 'concordia']], 'concepcion-del-uruguay': [['colon', 'concordia'], ['colon', 'concordia']],
};
const CORTOS = ['colon', 'concepcion-del-uruguay']; // la represa de Salto Grande decide más que el río: solo 3 días
const niv = files(NIV), llu = files(LLU), last = niv.reduce((m, [, o]) => Object.keys(o).reduce((a, d) => Math.max(a, Date.parse(d)), m), 0), N = (last - D0) / DAY + 1, dt = i => new Date(D0 + i * DAY).toISOString().slice(0, 10), ok = Number.isFinite;
// Donde falta un día no se inventa: esa cuenta no se hace.
const fill = o => { const a = new Float64Array(N).fill(NaN); for (const d in o) { const i = (Date.parse(d) - D0) / DAY; if (i >= 0 && i < N && ok(o[d])) a[i] = o[d]; } return a; };
const L = Object.fromEntries(niv.map(([k, o]) => [k, fill(o)])), P = Object.fromEntries(llu.map(([k, o]) => [k, fill(o)]));
// V[lugar][k][i]: lluvia del día i según el pronóstico de k días antes (0: la del propio día)
const V = Object.fromEntries(files(PRE).map(([k, o]) => [k, Array.from({ length: 7 }, (_, n) => fill(Object.fromEntries(Object.entries(o).map(([d, q]) => [d, q[n]]))))]));
const LIMITES = Object.fromEntries(niv.filter(([k]) => BY_SLUG[k]?.gauge || Object.values(ZONAS).some(z => z[0].includes(k))).map(([k, o]) => { let a = Infinity, b = -Infinity, c = 0; for (const d in o) { const v = o[d], w = o[new Date(Date.parse(d) - 3 * DAY).toISOString().slice(0, 10)]; if (!ok(v)) continue; a = Math.min(a, v); b = Math.max(b, v); if (ok(w)) c = Math.max(c, Math.abs(v - w)); } return [k, [a, b, c].map(x => +x.toFixed(2))]; }));
const sum = (a, i, j) => { let s = 0; for (let k = i; k <= j; k++) s += a[k]; return s; };
// Mínimos cuadrados. Ni el ritmo, ni una suba de río arriba, ni la lluvia pueden restar: si da negativo, ese dato queda en 0.
function solve(S, libres) {
  const m = S.length, use = Array.from({ length: m }, (_, i) => i);
  for (;;) {
    const n = use.length, A = use.map((i, k) => { const r = Float64Array.from([...use.map(j => S[i][j]), S[i][m]]); if (i) r[k] += 1; return r; });
    for (let i = 0; i < n; i++) { let p = i; for (let r = i; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; } }
    const c = A.map((r, i) => r[n] / r[i]), neg = use.map((i, k) => [libres.includes(i) ? 0 : c[k] * Math.sqrt(S[i][i]), k]).sort((a, b) => a[0] - b[0])[0];
    if (neg[0] >= 0) { const out = Array(m).fill(0); use.forEach((i, k) => { out[i] = c[k]; }); return out; }
    use.splice(neg[1], 1);
  }
}
const mae = a => a.reduce((s, x) => s + Math.abs(x), 0) / a.length * 100, FORMULA = {};
for (const [zona, [up, ll]] of Object.entries(ZONAS)) {
  if (only && !only.split(',').includes(zona)) continue;
  const z = L[zona], U = up.map(u => L[u]), R = ll.map(r => P[r]), sv = [...z].filter((v, i) => ok(v) && dt(i) < PROBADO).sort((a, b) => a - b), c60 = sv[Math.floor(sv.length * .6)], hi = sv[Math.floor(sv.length * .8)], F = { up, ll, c: [], e: [], q: [], r: [], m: [] }, T = { v: [], n: [], x: [], rv: [], rx: [], cub: [], cubc: [], cv: [], cx: [], n24: 0 };
  for (let h = 1; h <= (CORTOS.includes(zona) ? 3 : H); h++) {
    const I = [], X = [], t = [], X2 = [];
    for (let i = 6; i < N - h; i++) {
      if (![z[i], z[i - 3], z[i + h]].every(ok) || U.some(u => !ok(u[i]) || !ok(u[i - 3]))) continue;
      const m = R.length, a = R.reduce((s, r) => s + sum(r, i - 4, i), 0) / m, b = R.reduce((s, r) => s + sum(r, i + 1, i + Math.min(h, PREV)), 0) / m; if (!ok(a + b)) continue;
      I.push(i); X.push(rasgos(h, (z[i] - z[i - 3]) / 3, z[i], U.map(u => [u[i], (u[i] - u[i - 3]) / 3]), a, b)); t.push(z[i + h] - z[i]);
      // Como en producción: si falta un día de la lluvia prevista, ese día no se prueba.
      const tope = Math.min(CORTOS.includes(zona) ? 3 : H, PREV); let f = 0, g = ll.some(s => { for (let k = 1; k <= tope; k++) if (!ok(V[s][k][i + k])) return true; }) ? NaN : 0; for (const s of ll) { for (let k = 1; k <= Math.min(h, PREV); k++) f += V[s][k][i + k]; g += sum(V[s][0], i - 4, i); } X2.push(ok(f + g) ? [g / m / 100, f / m / 100] : null);
    }
    const n = X[0].length, libres = [0, 2, ...up.map((_, k) => 4 + 2 * k)], by = {}, borde = {}, anio = i => dt(i).slice(0, 4), zero = () => Array.from({ length: n }, () => new Float64Array(n + 1)), tot = zero();
    // Los días con el río por encima de lo normal pesan 4 veces más.
    I.forEach((i, k) => { const w = z[i] >= c60 ? 4 : 1, x = X[k], y = anio(i); for (const S of [by[y] ??= zero(), ...[anio(i - 4), anio(i + h)].filter(q => q !== y).map(q => (borde[q] ??= {})[y] ??= zero())]) for (let a = 0; a < n; a++) { const f = w * x[a]; for (let b = 0; b < n; b++) S[a][b] += f * x[b]; S[a][n] += f * t[k]; } });
    for (const S of Object.values(by)) for (let a = 0; a < n; a++) for (let b = 0; b <= n; b++) tot[a][b] += S[a][b];
    // Números hechos sin los años pedidos ni los días de otros años que los tocan (borde).
    const sinA = (...ys) => { const Q = ys.flatMap(y => [by[y], ...Object.entries(borde[y] || {}).filter(([o]) => !ys.includes(o)).map(e => e[1])]); return solve(tot.map((r, a) => r.map((v, b) => Q.reduce((s, S) => s - S[a][b], v))), libres); };
    const ys = Object.keys(by), cs = Object.fromEntries(ys.map(y => [y, sinA(y)])), nu = new Float64Array(N).fill(NaN), vi = nu.slice(), mz = nu.slice(), nr = nu.slice(), mr = nu.slice(); const pre = (k, c) => X[k].reduce((s, v, a) => s + v * c[a], 0) - t[k], efecto = (k, c) => X2[k] ? c[n - 2] * (X2[k][0] - X[k][n - 2]) + c[n - 1] * (X2[k][1] - X[k][n - 1]) : NaN;
    I.forEach((i, k) => { const c = cs[anio(i)]; nu[i] = pre(k, c); vi[i] = ritmo((z[i] - z[i - 3]) / 3, h) - t[k]; nr[i] = nu[i] + efecto(k, c); });
    const alto = I.filter(i => z[i] >= hi), cre = I.filter(i => i >= (Date.parse('2026-11-25') - D0) / DAY), mse = (a, J) => J.reduce((s, i) => s + a[i] ** 2, 0) / J.length, en = mse(nu, alto), ev = mse(vi, alto), lugar = new Map(I.map((i, k) => [i, k])), toca = (i, y) => anio(i - 4) === y || anio(i + h) === y, lluv = I.filter(i => z[i] >= c60 && X2[lugar.get(i)]);
    // Lo que vería ese año una fórmula que no lo conoce: errores de otros años, sin los días que lo tocan.
    const prom = (J, g) => J.length ? J.reduce((s, i) => s + g(i) ** 2, 0) / J.length : 0, r = prom(lluv, i => efecto(lugar.get(i), cs[anio(i)]));
    const sin = Object.fromEntries(ys.map(y => { const C = {}, c = i => C[anio(i)] ??= sinA(y, anio(i)), f = i => anio(i) !== y && !toca(i, y), J = alto.filter(f); return [y, [prom(J, i => pre(lugar.get(i), c(i))), prom(J, i => vi[i]), prom(lluv.filter(f), i => efecto(lugar.get(i), c(i)))]]; }));
    // Errores recientes: también los de fines del año anterior se calculan con los números del año probado.
    const rec = i => { const a = []; for (let j = Math.max(0, i - WIN); j + h < i; j++) if (ok(nu[j])) a.push([anio(j) === anio(i) ? nu[j] : pre(lugar.get(j), cs[anio(i)]), vi[j]]); return a; };
    const pw = {}; for (const i of I) { const j = rec(i); pw[i] = peso(j.map(e => e[0]), j.map(e => e[1]), ...sin[anio(i)]); mz[i] = pw[i] * nu[i] + (1 - pw[i]) * vi[i]; mr[i] = pw[i] * nr[i] + (1 - pw[i]) * vi[i]; }
    const real = I.filter(i => ok(mr[i]) && z[i] >= c60 && anio(i) === PROBADO); if (real.length < MIN) throw Error(`${zona}: hay solo ${real.length} días para probar con lluvia prevista`);
    const q90 = Math.max(cuantil(alto.map(i => Math.abs(mz[i])), .9), cuantil(real.map(i => Math.abs(mr[i])), .9)), dentro = J => Math.round(J.filter(i => { const e = rec(i).map(e => Math.abs(pw[i] * e[0] + (1 - pw[i]) * e[1])); return Math.abs(ok(mr[i]) ? mr[i] : mz[i]) <= Math.max(.05, q90, e.length >= 12 ? cuantil(e, .95) : 0); }).length / J.length * 100);
    const at = (a, J) => mae(J.map(i => a[i])); T.v.push(at(vi, alto)); T.n.push(at(nu, alto)); T.x.push(at(mz, alto)); T.cv.push(at(vi, cre)); T.cx.push(at(mr, cre.filter(i => ok(mr[i])))); T.rv.push(at(vi, real)); T.rx.push(at(mr, real)); T.n24 = real.length; T.cub.push(dentro(alto)); T.cubc.push(dentro(cre));
    F.c.push(solve(tot, libres).map(x => +x.toPrecision(4))); F.e.push([+en.toPrecision(3), +ev.toPrecision(3)]); F.q.push(+q90.toFixed(3)); F.r.push(+r.toPrecision(3));
  }
  const peor = T.rx.map((x, i) => x > T.rv[i] ? i + 1 : 0).filter(Boolean); if (peor.length) console.log(`¡OJO! ${zona}: con lluvia prevista erra más que el ritmo a ${peor} días`);
  const at = h => [T.rv[h - 1], T.rx[h - 1]].map(x => +x.toFixed(1)); F.m = [at(3), ...T.v.length > 3 ? [at(7)] : []]; FORMULA[zona] = F;
  const f = a => a.map(x => x.toFixed(0)).join('/'); console.log(`${zona}\n  alto     ritmo ${f(T.v)}  nueva ${f(T.n)}  mezcla ${f(T.x)}  dentro ${f(T.cub)} %\n  prevista ritmo ${f(T.rv)}  mezcla con lluvia prevista ${f(T.rx)}  (${T.n24} días)\n  crecida  ritmo ${f(T.cv)}  mezcla ${f(T.cx)}  dentro ${f(T.cubc)} %`);
}
if (only == null) writeFileSync(SALIDA, /\.json$/i.test(SALIDA) ? JSON.stringify({ FORMULA, LIMITES }) + '\n' : `// Lo escribe tools/formula.mjs con ${dt(0).slice(0, 4)}-${dt(N - 1).slice(0, 4)}. up: puertos de río arriba; ll: dónde se mira la lluvia; c: números por día de anticipación (en el orden de "rasgos");
// e: error cuadrático con el río alto de la cuenta nueva y del ritmo solo; q: margen en metros; r: error cuadrático que agrega la lluvia prevista;
// m: error medio en cm a 3 y 7 días, [ritmo solo, mezcla], con el río alto, en ${PROBADO} y con la lluvia que se preveía cada día.
export const FORMULA = {\n${Object.entries(FORMULA).map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`).join('\n')}\n};\n// Nivel mínimo, máximo y mayor cambio en 3 días desde 2005, en metros.\nexport const LIMITES = ${JSON.stringify(LIMITES)};\n`);
