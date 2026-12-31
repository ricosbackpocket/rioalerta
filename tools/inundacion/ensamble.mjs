// Un grupo de corridas con errores al azar en las alturas y en el cero del puerto (se lanza desde hacer.mjs)
import { workerData as w, parentPort } from 'node:worker_threads'; import { M, FORMOSA, superficie, alcance } from './modelo.mjs';
const { W, H } = M, N = W * H, azar = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// Ruido suave (unos 90 m): tres pasadas de promedio móvil valen casi como un filtro gaussiano de 6 celdas.
// Se calcula con un margen alrededor y se recorta: así el borde de la malla lleva el mismo error que el resto.
function ruido(rnd) {
  const R = 6, G = 3 * R, X = W + 2 * G, Y = H + 2 * G, T = X * Y, a = new Float32Array(T), b = new Float32Array(T); for (let i = 0; i < T; i += 2) { const r = Math.sqrt(-2 * Math.log(1 - rnd())), t = 2 * Math.PI * rnd(); a[i] = r * Math.cos(t); if (i + 1 < T) a[i + 1] = r * Math.sin(t); }
  const blur = (src, dst, n, m, st, sk) => { for (let j = 0; j < m; j++) { let q = 0; const o = j * sk; for (let k = -R; k <= R; k++) q += src[o + Math.max(0, Math.min(n - 1, k)) * st]; for (let k = 0; k < n; k++) { dst[o + k * st] = q / (2 * R + 1); q += src[o + Math.min(n - 1, k + R + 1) * st] - src[o + Math.max(0, k - R) * st]; } } };
  for (let p = 0; p < 3; p++) { blur(a, b, X, Y, 1, X); blur(b, a, Y, X, X, 1); }
  const z = new Float32Array(N); for (let r = 0; r < H; r++) z.set(a.subarray((r + G) * X + G, (r + G) * X + G + W), r * W);
  let m = 0, v = 0; for (const x of z) m += x; m /= N; for (const x of z) v += (x - m) ** 2; v = Math.sqrt(v / N); for (let i = 0; i < N; i++) z[i] = (z[i] - m) / v; return z;
}
const S = [superficie(w.d), superficie({ ...w.d, pasoAbierto: true })], L = superficie({ ...w.d, conDef: false });
// Con y sin defensas llevan el mismo error de alturas y el mismo cero: así la diferencia es solo la que hacen las defensas.
const corre = (s, sg, n, cero) => { const z = new Float32Array(N); for (let i = 0; i < N; i++) z[i] = s.z[i] + n[i] * sg[i]; return Int16Array.from(alcance(z, s.DZ, s.sem, cero)); };
for (const k of w.ks) { const rnd = azar(20261230 + k), n = ruido(rnd), cero = 47.25 + .1 * rnd(), s = S[k % 2], a = corre(s, s.s, n, cero), b = corre(L, s.s, n, cero); parentPort.postMessage([k, a, b], [a.buffer, b.buffer]); }
