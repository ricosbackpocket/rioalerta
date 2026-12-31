// Hasta dónde llega el río según la altura del puerto: para cada punto, la altura del hidrómetro que hace falta para que el agua lo alcance.
// El método y los datos de defensas, calzadas y terreno son de santidkk-adkx (mapa-rio-formosa); acá se vuelve a calcular con código propio.
export const M = { W: 1267, H: 1633, west: 368500, south: 7090500, east: 387500, north: 7115000 };
M.rx = (M.east - M.west) / M.W; M.ry = (M.north - M.south) / M.H;
export const FORMOSA = { cero: 47.30, pend: 0.0311, puerto: [-58.1620277777778, -26.1831944444444] };

// UTM 21 Sur (WGS84), serie de Krüger: error menor a un milímetro en esta zona
const a = 6378137, fl = 1 / 298.257223563, n = fl / (2 - fl), Ar = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64), E = Math.sqrt(fl * (2 - fl));
const al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240], be = [n / 2 - 2 * n * n / 3 + 37 * n ** 3 / 96, n * n / 48 + n ** 3 / 15, 17 * n ** 3 / 480], de = [2 * n - 2 * n * n / 3 - 2 * n ** 3, 7 * n * n / 3 - 8 * n ** 3 / 5, 56 * n ** 3 / 15], rad = Math.PI / 180, L0 = -57 * rad;
export function utm(lon, lat) { const f = lat * rad, l = lon * rad - L0, s = Math.sin(f), t = Math.sinh(Math.atanh(s) - E * Math.atanh(E * s)), x = Math.atan2(t, Math.cos(l)), y = Math.atanh(Math.sin(l) / Math.hypot(1, t)); let N = x, Q = y; al.forEach((k, i) => { const j = 2 * (i + 1); N += k * Math.sin(j * x) * Math.cosh(j * y); Q += k * Math.cos(j * x) * Math.sinh(j * y); }); return [5e5 + .9996 * Ar * Q, 1e7 + .9996 * Ar * N]; }
export function geo(e, nn) { const x = (nn - 1e7) / (.9996 * Ar), y = (e - 5e5) / (.9996 * Ar); let X = x, Y = y; be.forEach((k, i) => { const j = 2 * (i + 1); X -= k * Math.sin(j * x) * Math.cosh(j * y); Y -= k * Math.cos(j * x) * Math.sinh(j * y); }); const c = Math.asin(Math.sin(X) / Math.cosh(Y)); let f = c; de.forEach((k, i) => { f += k * Math.sin(2 * (i + 1) * c); }); return [(L0 + Math.atan2(Math.sinh(Y), Math.cos(X))) / rad, f / rad]; }

// Recorre las celdas a menos de `w` metros de una línea; f(celda, distancia a lo largo, distancia)
export function cerca(pts, w, f) {
  const best = new Map(); let along = 0;
  for (let k = 0; k + 1 < pts.length; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    const c0 = Math.max(0, Math.floor((Math.min(x0, x1) - w - M.west) / M.rx)), c1 = Math.min(M.W - 1, Math.ceil((Math.max(x0, x1) + w - M.west) / M.rx)), r0 = Math.max(0, Math.floor((M.north - Math.max(y0, y1) - w) / M.ry)), r1 = Math.min(M.H - 1, Math.ceil((M.north - Math.min(y0, y1) + w) / M.ry));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const x = M.west + (c + .5) * M.rx, y = M.north - (r + .5) * M.ry, s = L ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (L * L))) : 0, d = Math.hypot(x - x0 - s * dx, y - y0 - s * dy); if (d <= w) { const i = r * M.W + c, o = best.get(i); if (!o || d < o[0]) best.set(i, [d, along + s * L]); } }
    along += L; }
  for (const [i, [d, s]] of best) f(i, s, d);
}
const lin = (lon, lat) => lon.map((x, i) => utm(x, lat[i])), pares = l => l.map(p => utm(...p));
// Todas las celdas que toca el corredor de `w` metros a cada lado de una línea (como all_touched en rasterio)
export function toca(pts, w, f) {
  const s = new Set(), hx = M.rx / 2, hy = M.ry / 2;
  for (let k = 0; k + 1 < pts.length; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], dx = x1 - x0, dy = y1 - y0;
    const c0 = Math.max(0, Math.floor((Math.min(x0, x1) - w - M.west) / M.rx)), c1 = Math.min(M.W - 1, Math.floor((Math.max(x0, x1) + w - M.west) / M.rx)), r0 = Math.max(0, Math.floor((M.north - Math.max(y0, y1) - w) / M.ry)), r1 = Math.min(M.H - 1, Math.floor((M.north - Math.min(y0, y1) + w) / M.ry));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const cx = M.west + (c + .5) * M.rx, cy = M.north - (r + .5) * M.ry; if (d2(x0 - cx, y0 - cy, dx, dy, hx, hy) <= w * w) s.add(r * M.W + c); } }
  s.forEach(i => f(i));
}
// Distancia al cuadrado entre un segmento (desde x,y con avance dx,dy) y el rectángulo centrado en 0 de lados 2hx, 2hy
function d2(x, y, dx, dy, hx, hy) {
  let a = 0, b = 1; for (const [p, d, h] of [[x, dx, hx], [y, dy, hy]]) { if (!d) { if (Math.abs(p) > h) { a = 2; break; } } else { const u = (-h - p) / d, v = (h - p) / d; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); } } if (a <= b) return 0;
  const pt = (px, py) => Math.max(0, Math.abs(px) - hx) ** 2 + Math.max(0, Math.abs(py) - hy) ** 2, L = dx * dx + dy * dy; let m = Math.min(pt(x, y), pt(x + dx, y + dy));
  for (const qx of [-hx, hx]) for (const qy of [-hy, hy]) { const t = L ? Math.max(0, Math.min(1, ((qx - x) * dx + (qy - y) * dy) / L)) : 0; m = Math.min(m, (x + t * dx - qx) ** 2 + (y + t * dy - qy) ** 2); } return m;
}
const RIO = [[-58.118, -26.060], [-58.123, -26.095], [-58.129, -26.130], [-58.136, -26.155], [-58.151, -26.176], [-58.156, -26.185], [-58.148, -26.198], [-58.140, -26.212], [-58.146, -26.235], [-58.163, -26.260], [-58.174, -26.305]];

// El mapa termina en la frontera, que va por el río: del lado paraguayo (Alberdi tiene un muro) no hay datos de las defensas.
// `linea`: la frontera de norte a sur, [lon, lat]. Devuelve qué celdas quedan del lado argentino y el contorno cerrado de lo calculado, en UTM.
export function ladoArgentino(linea) {
  const L = pares(linea), en = new Uint8Array(M.W * M.H);
  for (let r = 0; r < M.H; r++) { const y = M.north - (r + .5) * M.ry, xs = []; for (let k = 1; k < L.length; k++) { const [a, b] = [L[k - 1], L[k]]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); } for (let c = 0; c < M.W; c++) { const x = M.west + (c + .5) * M.rx; let n = 0; for (const q of xs) if (q < x) n++; en[r * M.W + c] = 1 - n % 2; } }
  // Recorte del lado argentino con el rectángulo de la malla, un borde por vez
  let p = [...L, [M.west - 1e5, L.at(-1)[1]], [M.west - 1e5, L[0][1]]]; for (const [e, lim, s] of [[0, M.west, 1], [0, M.east, -1], [1, M.south, 1], [1, M.north, -1]]) { const ok = q => (q[e] - lim) * s >= 0, o = []; p.forEach((b, i) => { const a = p.at(i - 1); if (ok(a) !== ok(b)) { const u = (lim - a[e]) / (b[e] - a[e]); o.push(e ? [a[0] + (b[0] - a[0]) * u, lim] : [lim, a[1] + (b[1] - a[1]) * u]); } if (ok(b)) o.push(b); }); p = o; }
  p = p.filter((q, i) => { const a = p.at(i - 1); return Math.hypot(q[0] - a[0], q[1] - a[1]) > .5; }); return { en, borde: [...p, p[0]] };
}

// Superficie que tiene que pasar el agua: `conDef` con terraplenes y calzadas, si no solo el terreno. Alturas IGN.
export function superficie({ dem, sig, aud, av, conDef = true, zona = FORMOSA, pasoAbierto = false }) {
  const N = M.W * M.H, z = Float32Array.from(dem), s = Float32Array.from(sig, v => v / 100), tipo = new Uint8Array(N), np = utm(...zona.puerto)[1], dz = r => (M.north - (r + .5) * M.ry - np) / 1000 * zona.pend, DZ = Float32Array.from({ length: M.H }, (_, r) => dz(r));
  const puente = new Uint8Array(N), paso = new Uint8Array(N), rib = new Uint8Array(N), W = M.W;
  for (const p of av.pasos) for (const c of p.cauces) cerca(pares(c), 20, i => { puente[i] = 1; if (p.avenida === 'ribereña') rib[i] = 1; });
  for (let i = 0; i < N; i++) if (puente[i]) z[i] = Math.min(z[i], 53.20);
  for (const p of av.pasos) if (p.tipo !== 'puente' || !p.cauces.length) for (const l of p.lineas) cerca(pares(l), p.tipo === 'viaducto' ? 30 : 14, i => { paso[i] = 1; });
  { const o = Float32Array.from(z); for (let i = 0; i < N; i++) if (paso[i]) { const c = i % W, r = (i - c) / W, v = []; for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) v.push(o[Math.max(0, Math.min(M.H - 1, r + y)) * W + Math.max(0, Math.min(W - 1, c + x))]); v.sort((p, q) => p - q); z[i] = Math.min(z[i], v[20]); } }
  const base = Float32Array.from(z);
  if (conDef) {
    const cota = new Float32Array(N), med = new Uint8Array(N);
    for (const t of [...av.avenidas.flatMap(x => x.tramos), ...av.calzadas]) { const p = lin(t.lon, t.lat), d = [0]; for (let k = 1; k < p.length; k++) d.push(d[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])); const las = d.filter((_, k) => t.laser[k]);
      cerca(p, 13, (i, x) => { let k = 1; while (k < d.length - 1 && d[k] < x) k++; const u = (x - d[k - 1]) / (d[k] - d[k - 1] || 1), h = t.z[k - 1] + (t.z[k] - t.z[k - 1]) * Math.max(0, Math.min(1, u)); if (h > cota[i]) { cota[i] = h; med[i] = las.some(q => Math.abs(q - x) < 300) ? 1 : 0; } }); }
    for (let i = 0; i < N; i++) if (cota[i] > 0 && !paso[i] && !puente[i]) { z[i] = Math.max(z[i], cota[i]); tipo[i] = 2; if (med[i]) s[i] = .25; }
    const bar = new Map(), abre = aud.paso_sin_confirmar, est = new Map(), G = 40, caja = new Map();
    for (const f of Object.values(aud.perfiles)) f.lon.forEach((lo, k) => { const [e, n] = utm(lo, f.lat[k]), c = Math.floor((e - M.west) / M.rx), r = Math.floor((M.north - n) / M.ry); if (c >= 0 && r >= 0 && c < W && r < M.H) { const i = r * W + c, h = f.z_real_reconstruida[k]; if (!est.has(i) || h > est.get(i)[0]) est.set(i, [h, f.medido[k], f.sin_confirmar?.[k] || 0]); } });
    for (const i of est.keys()) { const c = i % W, r = (i - c) / W, k = Math.floor(r / G) * 1000 + Math.floor(c / G); caja.has(k) ? caja.get(k).push([r, c, i]) : caja.set(k, [[r, c, i]]); }
    const vecina = i => { const c = i % W, r = (i - c) / W, R = Math.floor(r / G), C = Math.floor(c / G); let b = 1e9, o; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) for (const [p, q, j] of caja.get((R + y) * 1000 + C + x) || []) { const e = (p - r) ** 2 + (q - c) ** 2; if (e < b) { b = e; o = j; } } return est.get(o); };
    for (const f of Object.values(aud.perfiles)) cerca(lin(f.lon, f.lat), 26, i => { if (!rib[i] && !bar.has(i)) bar.set(i, vecina(i)); });
    for (const b of av.barreras_de_barrio) cerca(pares(b.linea), 13, i => { if (bar.has(i)) return; const h = zona.cero + b.h_puerto + DZ[Math.floor(i / W)]; if (z[i] < h) { z[i] = h; s[i] = .05; } tipo[i] = 3; });
    for (const [i, [h, m, q]] of bar) { z[i] = pasoAbierto && q ? Math.max(base[i], zona.cero + abre.h_puerto + DZ[Math.floor(i / W)]) : Math.max(base[i], h); s[i] = pasoAbierto && q ? .12 : m ? .17 : .25; tipo[i] = 1; }
  }
  for (const c of av.cauces_abiertos) toca(pares(c.linea), 6, i => { const h = zona.cero + c.h_fondo + DZ[Math.floor(i / W)]; z[i] = Math.min(z[i], h); base[i] = Math.min(base[i], h); s[i] = .10; tipo[i] = 4; });
  const sem = new Int32Array(N); cerca(pares(RIO), 320, i => { if (base[i] <= 53.30) sem[i] = 400; });
  for (const e of av.entradas_por_borde) cerca(pares(e.linea), 6, i => { if (!sem[i]) sem[i] = Math.round(e.h_entrada * 100); });
  return { z, s, tipo, sem, base, DZ };
}
// Camino más bajo desde el río (minimax con cubetas de 1 cm, 8 vecinos). Devuelve la altura del puerto en cm (30000 = no llega con 15 m).
const [LO, HI] = [400, 1500];
export function alcance(z, DZ, sem, cero) {
  const { W, H } = M, N = W * H, req = new Int32Array(N), d = new Int32Array(N).fill(30000), next = new Int32Array(N).fill(-1), head = new Int32Array(HI - LO + 1).fill(-1);
  for (let i = 0; i < N; i++) req[i] = Math.max(LO, Math.min(HI, Math.round((z[i] - cero - DZ[(i / W) | 0]) * 100)));
  const put = (i, v) => { d[i] = v; next[i] = head[v - LO]; head[v - LO] = i; };
  for (let i = 0; i < N; i++) if (sem[i] === 400) { const c = i % W; if (c && c < W - 1 && i >= W && i < N - W && sem[i - 1] === 400 && sem[i + 1] === 400 && sem[i - W] === 400 && sem[i + W] === 400) d[i] = LO; else put(i, LO); } else if (sem[i]) put(i, Math.max(sem[i], req[i]));
  const hecho = new Uint8Array(N), V = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1], cx = [-1, 0, 1, -1, 1, -1, 0, 1];
  // Cada celda está en una sola cubeta a la vez: si mejora, se la vuelve a poner con copia en una pila
  const pila = Array.from({ length: HI - LO + 1 }, () => []); for (let b = 0; b < head.length; b++) for (let i = head[b]; i >= 0; i = next[i]) pila[b].push(i);
  for (let b = 0; b < pila.length; b++) { const q = pila[b], cur = LO + b; while (q.length) { const u = q.pop(); if (hecho[u] || d[u] < cur) continue; hecho[u] = 1; const c = u % W; for (let k = 0; k < 8; k++) { const v = u + V[k], x = c + cx[k]; if (v < 0 || v >= N || x < 0 || x >= W || hecho[v]) continue; const w = cur > req[v] ? cur : req[v]; if (w < d[v]) { d[v] = w; pila[w - LO].push(v); } } } pila[b] = null; }
  return d;
}
// Percentil con interpolación lineal, como numpy. `a` tiene que estar ordenado.
export const pctl = (a, p) => { const x = p * (a.length - 1), i = Math.floor(x); return i + 1 < a.length ? a[i] + (a[i + 1] - a[i]) * (x - i) : a[i]; };
// Celdas de cada barrio. En los barrios de adentro del anillo no cuenta el propio terraplén; los cauces, que siempre tienen agua, no cuentan nunca.
// `rellenar`: sin respetar los agujeros de los polígonos, como hace el autor del modelo (solo para comparar con sus números).
export function celdas(features, tipo, rellenar = false) {
  const dentro = (x, y, rings) => { let q = false; for (const g of rings) for (let i = 0, j = g.length - 1; i < g.length; j = i++) if ((g[i][1] > y) !== (g[j][1] > y) && x < (g[j][0] - g[i][0]) * (y - g[i][1]) / (g[j][1] - g[i][1]) + g[i][0]) q = !q; return q; }, due = new Uint16Array(M.W * M.H);
  features.forEach((f, k) => { for (const p of (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => (rellenar ? p.slice(0, 1) : p).map(r => r.map(q => utm(...q))))) { const xs = p[0].map(q => q[0]), ys = p[0].map(q => q[1]); for (let r = Math.max(0, Math.floor((M.north - Math.max(...ys)) / M.ry)); r <= Math.min(M.H - 1, (M.north - Math.min(...ys)) / M.ry); r++) for (let c = Math.max(0, Math.floor((Math.min(...xs) - M.west) / M.rx)); c <= Math.min(M.W - 1, (Math.max(...xs) - M.west) / M.rx); c++) if (dentro(M.west + (c + .5) * M.rx, M.north - (r + .5) * M.ry, p)) due[r * M.W + c] = k + 1; } });
  const out = features.map(() => []); due.forEach((k, i) => { if (k) out[k - 1].push(i); });
  return out.map((l, k) => { if (['Anillo Principal (B1–B12)', 'Circuito Cinco'].includes(features[k].properties.sector)) { const q = l.filter(i => tipo[i] !== 1); if (q.length >= 5) l = q; } return l.filter(i => tipo[i] !== 4); });
}
// Escalones del mapa: finos donde importa. El primero (4 m o menos) es el río de siempre y no se pinta. Un carácter por escalón, desde '"' y salteando la barra invertida; '!' = no llega con la altura máxima.
export const TOPE = 12.5, ESC = [400, 500, ...Array.from({ length: 8 }, (_, i) => 600 + i * 20), ...Array.from({ length: 15 }, (_, i) => 750 + i * 10), ...Array.from({ length: 61 }, (_, i) => 900 + i * 5), ...Array.from({ length: 5 }, (_, i) => 1210 + i * 10)];
export const letra = cm => { const k = ESC.findIndex(q => cm <= q); return k < 0 ? '!' : String.fromCharCode(34 + k + (k >= 58 ? 1 : 0)); };
