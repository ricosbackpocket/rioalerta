// Cálculo de hasta dónde llega el agua y archivos que usa la página
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { M, FORMOSA as F, utm, geo, cerca, toca, alcance, pctl, celdas, superficie, ladoArgentino, letra, ESC, TOPE } from '../tools/inundacion/modelo.mjs'; import { AGUA, TA } from '../config/agua.js'; import { LANGS } from '../config/i18n.js';
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name); };
const { W, H } = M, N = W * H, at = (r, c) => r * W + c;

ok('UTM ida y vuelta, y el puerto donde corresponde', () => {
  const [e, no] = utm(...F.puerto), [lo, la] = geo(e, no); assert.ok(Math.abs(lo - F.puerto[0]) < 1e-7 && Math.abs(la - F.puerto[1]) < 1e-7);
  assert.ok(Math.abs(e - 383883) < 5 && Math.abs(no - 7103508) < 5);
});
ok('cerca(): distancia y avance a lo largo de una línea', () => {
  const y = M.north - 100.5 * M.ry, x0 = M.west + 100 * M.rx; let k = 0, far = 0; cerca([[x0, y], [x0 + 300, y]], 20, (i, s, d) => { k++; far = Math.max(far, d); assert.ok(s >= 0 && s <= 300); }); assert.ok(k >= 40 && k <= 70); assert.ok(far <= 20);
});
ok('el agua sube por el camino más bajo y una defensa la frena hasta su punto más bajo', () => {
  const cero = 40, DZ = new Float32Array(H), z = new Float32Array(N).fill(60), sem = new Int32Array(N);
  for (let r = 0; r < H; r++) for (let c = 0; c < 20; c++) { z[at(r, c)] = 42; sem[at(r, c)] = 400; }
  for (let r = 100; r < 200; r++) for (let c = 20; c < 120; c++) z[at(r, c)] = 45;            // bañado abierto al río
  for (let r = 100; r < 200; r++) z[at(r, 70)] = 51; z[at(150, 70)] = 49.3;                    // terraplén de 11 m con un punto bajo de 9,3
  const h = alcance(z, DZ, sem, cero); assert.equal(h[at(150, 30)], 500); assert.equal(h[at(150, 70)], 930); assert.equal(h[at(120, 100)], 930); assert.equal(h[at(120, 70)], 1100); assert.equal(h[at(500, 500)], 1500);
  z[at(150, 70)] = 51; assert.equal(alcance(z, DZ, sem, cero)[at(120, 100)], 1100);
  z[at(101, 70)] = 43; assert.equal(alcance(z, DZ, sem, cero)[at(120, 100)], 500);              // con un hueco, entra enseguida
});
ok('una entrada por el borde abre recién desde su altura', () => {
  const z = new Float32Array(N).fill(60), sem = new Int32Array(N); for (let c = 0; c < 50; c++) z[at(300, c)] = 44; sem[at(300, 0)] = 915; assert.equal(alcance(z, new Float32Array(H), sem, 40)[at(300, 49)], 915);
});
ok('la pendiente del río corre la altura necesaria', () => {
  const z = new Float32Array(N).fill(60), sem = new Int32Array(N), DZ = new Float32Array(H).fill(.2); sem[at(10, 10)] = 400; z[at(10, 10)] = 41; z[at(10, 11)] = 50; assert.equal(alcance(z, DZ, sem, 40)[at(10, 11)], 980);
});
ok('toca(): marca todas las celdas que pisa el corredor, también por la esquina', () => {
  const cx = 500, cy = 700, X = c => M.west + c * M.rx, Y = r => M.north - r * M.ry, m = (p, w) => { const s = new Set(); toca(p, w, i => s.add(i)); return s; };
  const e = [X(cx + 1) + 3, Y(cy) + 3], s = m([e, [e[0] + 200, e[1] + 200]], 6); assert.ok(s.has(at(cy, cx)), 'esquina a 4,2 m'); assert.ok(!m([e, [e[0] + 200, e[1] + 200]], 4).has(at(cy, cx)), 'fuera del corredor');
  const l = m([[X(cx + .5), Y(cy + .5)], [X(cx + 10.5), Y(cy + .5)]], 6); assert.equal([...l].filter(i => Math.floor(i / W) === cy).length, 11); assert.equal(l.size, 11);
});
ok('percentiles con interpolación, como numpy', () => { assert.equal(pctl([1, 2, 3, 4], .5), 2.5); assert.equal(pctl([10, 20], .1), 11); assert.equal(pctl([7], .9), 7); assert.equal(pctl([1, 2, 3], 1), 3); });
ok('cada altura cae en el primer escalón que la alcanza: nunca se muestra antes', () => {
  assert.ok(ESC.every((x, i) => !i || x > ESC[i - 1])); assert.equal(ESC.at(-1), TOPE * 100); const k = ch => { const c = ch.charCodeAt(0); return ch === '!' ? -1 : c - 34 - (c > 92 ? 1 : 0); };
  for (let cm = 300; cm <= 1400; cm += .5) { const c = letra(cm), i = k(c); assert.notEqual(c, '\\'); if (cm > TOPE * 100) assert.equal(i, -1); else assert.ok(ESC[i] >= cm && (!i || ESC[i - 1] < cm), String(cm)); }
});
ok('barrios: el terraplén no cuenta solo dentro del anillo, y los cauces nunca', () => {
  const p = (r0, r1, c0, c1) => [[c0, r0], [c1, r0], [c1, r1], [c0, r1], [c0, r0]].map(([c, r]) => geo(M.west + c * M.rx, M.north - r * M.ry)), f = (s, ...q) => ({ properties: { sector: s }, geometry: { type: 'Polygon', coordinates: [p(...q)] } }), tipo = new Uint8Array(N);
  for (let c = 0; c < W; c++) tipo[at(405, c)] = 1; tipo[at(402, 303)] = 4; const [a, b] = celdas([f('Anillo Principal (B1–B12)', 400, 410, 300, 310), f('Extramuros', 400, 410, 320, 330)], tipo); assert.equal(a.length, 100 - 10 - 1); assert.equal(b.length, 100);
});
ok('una defensa cierra el paso y un cauce la atraviesa', () => {
  const g = (c, r) => geo(M.west + (c + .5) * M.rx, M.north - (r + .5) * M.ry), L = Array.from({ length: 41 }, (_, k) => g(600, 600 + k * 2)), perfil = { lon: L.map(p => p[0]), lat: L.map(p => p[1]), z_real_reconstruida: L.map((_, k) => k === 20 ? 57.5 : 58), medido: L.map(() => 1) };
  const av = { pasos: [], avenidas: [], calzadas: [], barreras_de_barrio: [], cauces_abiertos: [], entradas_por_borde: [] }, d = { dem: new Float32Array(N).fill(50), sig: new Float32Array(N).fill(50), aud: { perfiles: { a: perfil } }, av };
  const s = superficie(d), i = at(620, 600); assert.equal(s.tipo[i], 1); assert.equal(s.z[i], 58); assert.equal(s.z[at(640, 600)], 57.5); assert.equal(s.z[at(620, 610)], 50); assert.ok(Math.abs(s.s[i] - .17) < 1e-6); assert.equal(superficie({ ...d, conDef: false }).z[i], 50);
  const u = superficie({ ...d, av: { ...av, cauces_abiertos: [{ linea: [g(580, 620), g(620, 620)], h_fondo: 2 }] } }); assert.equal(u.tipo[i], 4); assert.ok(u.z[i] < 50); assert.equal(u.tipo[at(625, 600)], 1);
});
ok('la frontera corta el mapa aunque el río dé una vuelta', () => {
  const g = (c, r) => geo(M.west + c * M.rx, M.north - r * M.ry), { en, borde } = ladoArgentino([g(1000, -50), g(1000, 400), g(600, 500), g(1100, 600), g(W + 80, 800), g(900, 1000), g(900, H + 50)]);
  for (const [r, c, v] of [[200, 900, 1], [200, 1100, 0], [500, 590, 1], [500, 700, 0], [800, W - 1, 1], [1200, 850, 1], [1200, 950, 0]]) assert.equal(en[at(r, c)], v, r + ',' + c);
  assert.deepEqual(borde[0], borde.at(-1)); assert.ok(borde.every(([x, y]) => x >= M.west - .01 && x <= M.east + .01 && y >= M.south - .01 && y <= M.north + .01)); let s = 0; for (let i = 1; i < borde.length; i++) s += (borde[i][0] - borde[i - 1][0]) * (borde[i][1] + borde[i - 1][1]) / 2; assert.ok(Math.abs(Math.abs(s) / (M.rx * M.ry) / en.reduce((a, b) => a + b, 0) - 1) < .002, 'el contorno encierra lo mismo que las celdas');
});
for (const z in AGUA) ok('archivos de ' + z, () => {
  const j = JSON.parse(readFileSync(`config/agua/${z}.json`, 'utf8')), a = readFileSync(`config/agua/${z}.txt`, 'latin1'), b = readFileSync(`config/agua/${z}-sin.txt`, 'latin1'), k = ch => { const c = ch.charCodeAt(0); return ch === '!' ? -1 : c - 34 - (c > 92 ? 1 : 0); };
  assert.equal(a.length, j.w * j.h); assert.equal(b.length, a.length); assert.ok(j.esc.every((x, i) => !i || x > j.esc[i - 1])); assert.ok(/^[!-[\]-~]+$/.test(a) && /^[!-[\]-~]+$/.test(b));
  let agua = 0, prot = 0; for (let i = 0; i < a.length; i++) { const x = k(a[i]), y = k(b[i]); assert.ok(x < j.esc.length && y < j.esc.length); if (x >= 0) agua++; if (y >= 0) { prot++; assert.ok(x < 0 || y < x); } } assert.ok(agua / a.length > .2 && agua / a.length < .8); assert.ok(prot > 0);
  const cel = (lon, lat) => { const [x, y] = utm(lon, lat); return [Math.floor((M.north - y) / M.ry), Math.floor((x - M.west) / M.rx)]; }; j.esq.forEach((p, i) => { const [x, y] = utm(...p); assert.ok(Math.abs(x - [M.west, M.east, M.east, M.west][i]) < .2 && Math.abs(y - [M.north, M.north, M.south, M.south][i]) < .2); });
  if (z === 'formosa') { assert.deepEqual([j.w, j.h], [W, H]); assert.ok(k(a[at(...cel(-58.1505, -26.1950))]) === 0, 'el río, frente al puerto'); assert.equal(k(a[at(...cel(-58.145, -26.188))]), -1, 'Alberdi queda fuera'); assert.ok(j.borde.length > 5 && String(j.borde[0]) === String(j.borde.at(-1))); assert.ok(prot / a.length < .08, 'la segunda capa solo tiene lo que frenan las defensas'); const b = j.barrios.find(x => x.n === 'Santa Rosa'); assert.ok(b.ini[1] > 11 && b.sin < 8); }
  assert.ok(j.barrios.length > 50); assert.ok(j.barrios.every(x => { const [r, c] = cel(x.lon, x.lat); return r >= 0 && c >= 0 && r < j.h && c < j.w; })); assert.equal(new Set(j.barrios.map(x => x.n)).size, j.barrios.length); j.barrios.forEach((x, i) => { for (const q of [x.ini, x.mitad]) assert.ok(q.length === 3 && q[0] <= q[1] && q[1] <= q[2], x.n); assert.ok(x.ini[1] <= x.mitad[1], x.n); assert.ok(!i || x.ini[1] >= j.barrios[i - 1].ini[1]); });
});
ok('textos en los cuatro idiomas, con las mismas variables', () => {
  for (const [k, v] of Object.entries(TA)) { assert.equal(v.length, LANGS.length, k); const vs = v.map(x => [...new Set([].concat(x).join(' ').match(/\{\w\}/g) || [])].sort().join()); assert.equal(new Set(vs).size, 1, k); if (Array.isArray(v[0])) assert.equal(new Set(v.map(x => x.length)).size, 1, k); assert.ok([].concat(...v).every(x => x.trim()), k); }
});
console.log(n, 'pruebas');
