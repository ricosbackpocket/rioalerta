// Hasta dónde llega el agua. El cálculo se hace fuera del navegador. Acá solo se eligen alturas y se colorean los puntos.
{
const rango = (v, a, b) => Number.isFinite(v) && v >= a && v <= b, nivel = v => rango(v, -10, 29.99), fecha = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const dia = d => Date.parse(d) / 864e5, serie = (l, k) => Array.isArray(l) && l.length === k;
function validar(j) {
  const { w, h, esq, borde, esc, barrios } = j, tam = x => Number.isInteger(x) && rango(x, 1, 4096);
  const punto = p => serie(p, 2) && rango(p[0], -180, 180) && rango(p[1], -85.05113, 85.05113);
  const trio = a => serie(a, 3) && a.every((v, i) => rango(v, -10, 30) && (!i || v >= a[i - 1]));
  if (!tam(w) || !tam(h) || w * h > 8e6) throw Error('Dimensiones');
  if (!serie(esq, 4) || !esq.every(punto)) throw Error('Coordenadas');
  // La malla UTM queda inclinada. Debe ser convexa, desde el noroeste en sentido horario.
  const [no, ne, se, so] = esq;
  if (Math.max(no[0], so[0]) >= Math.min(ne[0], se[0]) || Math.max(so[1], se[1]) >= Math.min(no[1], ne[1]) || !esq.every(([x,y], i) => {
    const [a,b] = esq[(i + 1) % 4], [c,d] = esq[(i + 2) % 4];
    return (a - x) * (d - y) < (b - y) * (c - x);
  })) throw Error('Esquinas');
  const [[oeste, sur], [este, norte]] = limites(esq);
  if (!Array.isArray(borde) || !rango(borde.length, 4, 4096) ||
      !borde.every(p => punto(p) && rango(p[0], oeste, este) && rango(p[1], sur, norte)) ||
      !borde[0].every((v, i) => v === borde[borde.length - 1][i]) ||
      !borde.slice(1).reduce((area, [x,y], i) => area + (x - borde[i][0]) * (y + borde[i][1]), 0)) throw Error('Borde');
  if (!Array.isArray(esc) || !rango(esc.length, 2, 92) || !esc.every((x, i) => nivel(x) && (!i || x > esc[i - 1]))) throw Error('Escala');
  if (!Array.isArray(barrios) || barrios.length > 5000 || !barrios.every(b => typeof b?.n === 'string' && b.n.trim() && b.n.length <= 200 && rango(b.lon, -180, 180) && rango(b.lat, -85, 85) && trio(b.ini) && trio(b.mitad) && b.mitad.every((v, i) => v >= b.ini[i]) && rango(b.sin, -10, 30) && rango(b.ha, 0, 1e7))) throw Error('Barrios');
  barrios.sort((a, b) => a.ini[1] - b.ini[1]); return j;
}
function limites(esq) {
  const x = esq.map(p => p[0]), y = esq.map(p => p[1]);
  return [[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]];
}
function decodificar(s, { w, h, esc }) {
  if (typeof s !== 'string' || s.length !== w * h) throw Error('Tamaño');
  const a = new Uint8Array(s.length);
  for (let i = 0; i < a.length; i++) {
    const c = s.charCodeAt(i), k = c - 34 - (c > 92 ? 1 : 0);
    if (c < 33 || c === 92 || k >= esc.length) throw Error('Escalón');
    a[i] = c === 33 ? 255 : k; // 255 = nunca. Solo en la grilla principal 0 es cauce.
  }
  return a;
}
// Contorno de una toma: ¿tiene adentro este punto?
const anilloOk = a => Array.isArray(a) && rango(a.length, 4, 100) && a.every(p => Array.isArray(p) && rango(p[0], -180, 180) && rango(p[1], -90, 90));
function dentro(a, x, y) {
  let si = false;
  for (let i = 0, k = a.length - 1; i < a.length; k = i++) if (a[i][1] > y !== a[k][1] > y && x < (a[k][0] - a[i][0]) * (y - a[i][1]) / (a[k][1] - a[i][1]) + a[i][0]) si = !si;
  return si;
}
// Las tomas repetidas (una por cuadro del mapa) cuentan una vez. bordes: todas las del día, porque la imagen del día las junta.
function tomas(filas, lon, lat) {
  const bordes = new Map(), times = new Set(), vistas = new Set();
  for (const [s, a] of filas) {
    if (typeof s !== 'string' || !fecha(s.slice(0, 10)) || !anilloOk(a)) continue;
    const k = s + JSON.stringify(a), d = s.slice(0, 10); if (vistas.has(k)) continue; vistas.add(k);
    if (!bordes.has(d)) bordes.set(d, []); bordes.get(d).push(a);
    if (dentro(a, lon, lat)) times.add(s);
  }
  return { times: [...times], bordes };
}
// El contorno es aproximado y a veces la imagen se corta antes. Si en la ciudad casi no hay nada pintado y otros días sí, ese día no la muestra.
// Si no se pudo comprobar, tampoco se muestra.
const cubren = (dias, n, total) => dias.filter((_, i) => n[i] >= total * .6);
// Lo que queda afuera de las tomas, en franjas entre un vértice y el siguiente.
function fuera(anillos, [x0, y0, x1, y1]) {
  const corte = (a, y) => { const l = []; for (let i = 1; i < a.length; i++) { const [p, q] = [a[i - 1], a[i]]; if (p[1] !== q[1] && (y - p[1]) * (y - q[1]) <= 0) l.push(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])); } return l.length ? [Math.min(...l), Math.max(...l)] : null; };
  // Donde se cruzan dos lados, o un lado con el marco, empieza otra franja.
  const lados = anillos.flatMap(a => a.slice(1).map((q, i) => [a[i], q])).concat([[[x0, y0], [x0, y1]], [[x1, y0], [x1, y1]]]), cruces = [];
  lados.forEach(([p, q], i) => { for (const [r, s] of lados.slice(0, i)) { const den = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]); if (!den) continue; const k = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / den, y = p[1] + k * (q[1] - p[1]); if (k > 0 && k < 1 && y > y0 && y < y1) cruces.push(y); } });
  const lim = x => Math.min(x1, Math.max(x0, x)), ys = [...new Set([...cruces, y0, y1, ...Array.from({ length: 39 }, (_, i) => y0 + (y1 - y0) * (i + 1) / 40), ...anillos.flat().map(p => p[1]).filter(y => y > y0 && y < y1)])].sort((a, b) => a - b), out = [];
  for (let i = 1; i < ys.length; i++) {
    const a = ys[i - 1], b = ys[i], e = (b - a) * 1e-6; if (b - a < 1e-9) continue;
    const l = anillos.map(r => [corte(r, a + e), corte(r, b - e)]).filter(([p, q]) => p && q).map(([p, q]) => [p[0], q[0], p[1], q[1]].map(lim)).sort((p, q) => p[0] + p[1] - q[0] - q[1]);
    let u = x0, v = x0; const caja = (r, s) => { if (r - u > 1e-6 || s - v > 1e-6) out.push([[[u, a], [Math.max(u, r), a], [Math.max(v, s), b], [v, b], [u, a]]]); };
    for (const [p, q, r, s] of l) { caja(p, q); u = Math.max(u, r); v = Math.max(v, s); }
    caja(x1, x1);
  }
  return out;
}
function proxima(filas, ahora) {
  let primera = null;
  for (const fila of filas) {
    if (typeof fila !== 'string') continue;
    let s;
    try { s = JSON.parse(fila)?.observation_time_start; } catch { continue; }
    if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d+)?Z?$/.test(s) || !fecha(s.slice(0, 10))) continue;
    // El servidor informa UTC sin zona. No usar el huso del teléfono.
    const ms = Date.parse(s.replace(' ', 'T').replace(/Z$/, '') + 'Z');
    if (ms > ahora && ms <= ahora + 15 * 864e5 && (primera == null || ms < primera)) primera = ms;
  }
  return primera;
}
function cambio(antes, hoy) {
  if (!nivel(antes) || !nivel(hoy)) return null;
  const n = Math.round(hoy * 100) - Math.round(antes * 100);
  return Math.abs(n) >= 5 ? { k: n > 0 ? 'aUp' : 'aDown', n } : null;
}
function desdeImagen(x, v, diaMedido, at, pasada) {
  // A igual fecha hacen falta las dos horas para saber cuál fue posterior.
  const posterior = diaMedido > x.d || (diaMedido === x.d && pasada != null && at?.length > 10 && Date.parse(at) > pasada);
  return posterior ? cambio(x.v, v) : null;
}
function pronostico(hoy, datos, hist) {
  const pron = datos?.tr != null ? [datos.cal?.d, datos.tr] : hist?.calc?.[hist.calc.length - 1];
  if (!Array.isArray(pron) || !fecha(pron[0]) || !rango(dia(hoy) - dia(pron[0]), 0, 2) || !Array.isArray(pron[1]) || pron[1].length > 31) return [];
  const futuros = new Map();
  for (const p of pron[1]) {
    if (!serie(p, 4)) continue;
    const [d, v, a, b] = p;
    if (fecha(d) && d >= hoy && dia(d) - dia(pron[0]) <= 31 && nivel(a) && nivel(b) && rango(v, a, b)) futuros.set(d, p);
  }
  return [...futuros.values()];
}
function elegir(p, lectura, hoy, max = false) {
  const { justo: sat, fut } = p;
  const altura = sat || !lectura ? null : fut && max ? lectura.b : lectura.v;
  const baja = fut && altura != null && hoy != null && altura < hoy;
  return { ...p, sat, lectura, altura, hoy, baja, azul: fut && !baja && hoy != null ? hoy : altura };
}
const llega = (v, altura) => altura != null && v !== 30 && v <= altura;
function listas(barrios, { sat, fut, baja, hoy, altura, ahora }) {
  if (sat || altura == null) return [];
  const grupo = (k, v, desde) => ({ k, v, l: barrios.filter(b => llega(b.ini[1], v) && !llega(b.ini[1], desde)) });
  if (!fut) return [grupo(ahora ? 'aNow' : 'aStay', altura)];
  return baja || hoy == null ? [grupo('aStay', altura)] : [grupo('aAdd', altura, hoy), grupo('aNow', hoy)];
}
// Una escritura por píxel, en el orden de bytes de ImageData. La leyenda usa los colores que efectivamente aparecen.
const [azul, naranja, gris] = new Uint32Array(Uint8Array.of(31,111,196,255, 199,119,0,255, 61,74,85,210).buffer);
function escalon(esc, v) {
  let i = -1;
  while (v != null && i + 1 < esc.length && esc[i + 1] <= v) i++;
  return i;
}
function pintar(out, grilla, sin, { w, esc }, { altura, azul: base }) {
  const a = escalon(esc, base), b = escalon(esc, altura); let colores = 0;
  for (let i = 0, y = 0; i < out.length; y++) {
    for (let x = 0; x < w; x++, i++) {
      const k = grilla[i];
      if (k && k <= a) { out[i] = azul; colores |= 1; }
      else if (k && k <= b) { out[i] = naranja; colores |= 2; }
      else if (sin && k && sin[i] <= b && ((x + y) & 15) < 7) { out[i] = gris; colores |= 4; }
      else out[i] = 0;
    }
  }
  return colores;
}
// En MapLibre 4.7.1 estos son los mosaicos activos de la fuente, incluidos
// los que se reutilizaron al desplazar el mapa sin emitir otro evento de carga.
function estadoMosaicos(cache) {
  const estados = cache.getIds().map(id => cache.getTileByID(id).state);
  if (!estados.includes('errored')) return '';
  return estados.every(s => s === 'errored') ? 'caida' : 'parcial';
}
if (typeof window === 'undefined') globalThis.AGUA_TEST = { validar, limites, decodificar, dentro, tomas, cubren, fuera, proxima, cambio, desdeImagen, estadoMosaicos, pronostico, elegir, listas, llega, pintar };
else if (window.U?.t.aH) {
const { R, t, $, h, f, M, day, plus, at, lv, cur, dat, srcA, corteBox, D, A, S, url, Q, wait, openMap, pases, pintados, passInfo, floodUrl, GFM, view } = window.U;
const { alturas, futuras, alturaEn, linea, paso, vecina, pasoDe, fechaDe, horaDe, H } = window.LINEA;
const archivos = JSON.parse(document.body.dataset.agua), soloSat = !archivos.grid, titulo = soloSat ? t.aHS : t.aH;
const hoyAR = () => fechaDe(Date.now()), utc = ms => new Date(ms).toISOString().slice(0, 10);
const raiz = $('#agua'), panel = $('#aCapas'), mostrar = new Set();
let errorFechas = false, diaAgenda, historialPedido = false, buscando = true;
let meta, grilla, sin, hist, fechas = [], horas = new Map(), bordes = new Map(), agenda = [];
let L, i, lecturas, fut, actual, vigente, sel, max = false;
let pedido = Q.get('t') || Q.get('dia'), inicio = true, seguirAhora = Q.get('t') === 'ahora', elegido;
let mapa, globo, ctx, imagen, pixeles, dibujo = '', colores = 0, fallaCanvas = false;
const capas = { sat: true, calc: !soloSat, fail: false };
const texto = (s, v) => { const e = $(s); v = v.replace(/(\p{L})\.\.(?=\s|$)/gu, '$1.'); if (e.textContent !== v) e.textContent = v; };
const html = (s, v) => { const e = $(s); if (e._agua !== v) e.innerHTML = e._agua = v; };
const desde = b => f(t.aFrom, { v: M(b.ini[1]) });
const cuando = ms => ({ d: day(fechaDe(ms)), h: horaDe(ms) });
const momento = ms => `${day(fechaDe(ms))}, ${horaDe(ms)}`;
const en = ms => ms === L.ahora && vigente == null ? null : alturaEn(ms > L.ahora && vigente == null ? [] : lecturas, fut, ms, L.ahora);
const gfm = A(GFM, 'Copernicus GFM');
const fuentes = soloSat ? f(h(t.aSrcS), { s: gfm }) : f(h(t.aSrc), { m: A('https://santidkk-adkx.github.io/rio-formosa/mapa/', 'santidkk-adkx, mapa-rio-formosa'), f: A('https://data.bris.ac.uk/data/dataset/s5hqmjcdj8yo2ibzi9b4ew3sn', 'FABDEM v1-2'), s: gfm });
const licencia = soloSat ? '' : h(t.aLic).replace('CC BY-NC-SA 4.0', s => A('https://creativecommons.org/licenses/by-nc-sa/4.0/', s));
$('#aguaHead').innerHTML = `<h2>${h(titulo)}</h2><p>${h(soloSat ? t.aIntroS : t.aIntro)}</p><div id="aCorte"></div>`;
const icono = d => `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const boton = (id, nombre, d, rotulo = '') => `<button id="${id}" aria-label="${h(nombre)}" title="${h(nombre)}">${icono(d)}${rotulo}</button>`;
const play = 'M6 4 19 12 6 20Z', pausa = 'M8 5v14M16 5v14';
$('#aBarra').innerHTML = `<div class="mandos">
  ${boton('aPlay', t.aPlay, play)}
  ${boton('aAntes', t.aImgAntes, 'M5 5v14M19 5 9 12l10 7Z')}
  ${boton('aMenos', t.aHoraAntes, 'M2 12h8M14 9l4-4v14', 'h')}
  ${boton('aMas', t.aHoraDesp, 'M2 12h8M6 8v8M14 9l4-4v14', 'h')}
  ${boton('aDesp', t.aImgDesp, 'M19 5v14M5 5l10 7-10 7Z')}
  ${boton('aAhora', t.aAhora, 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l3 2', `<span>${h(t.aAhora)}</span>`)}
  </div>
  <div class="tiempo"><div id="aPerfil" aria-hidden="true"></div><div id="aPuntos"></div>
  <input id="aHora" type="range" min="0" step="1" aria-label="${h(t.aBarra)}" aria-describedby="aZona"></div>
  <div id="aZona">${h(t.aZona)}</div>
  ${soloSat ? '' : `<div id="aAltura" role="group" aria-label="${h(t.aLevel)}" hidden><button id="aExp">${h(t.aExp)}</button><button id="aMax">${h(t.aMax)}</button></div>`}
  <p id="aEstado" tabindex="-1"></p>
  <div id="aError" hidden><span></span> <button class="btn" id="aTry">${h(t.aTry)}</button></div>
  <p class="vh" id="aVoz" aria-live="polite" aria-atomic="true"></p>`;
$('#aguaTail').innerHTML = `<p id="aFrase"></p>
  <p id="aCambio"></p><p id="aProxima"></p>${soloSat ? '' : '<p class="sm mut" id="aSinFc"></p>'}
  <p class="nota" id="aAviso"></p>
  <div id="aConf"></div>${soloSat ? '' : `<div id="aListas"></div><p class="sm" id="aComo">${h(t.aHow)}</p>`}
  <details id="terreno"><summary>${h(soloSat ? t.aLimST : t.aLimT)}</summary>${(soloSat ? t.aLimS : t.aLim).map(s => `<p>${h(s)}</p>`).join('')}</details>
  <p class="src">${fuentes}</p><p class="src" id="aFuenteNivel"></p>${soloSat ? '' : `<p class="src">${licencia}</p>`}`;
$('#maplg').insertAdjacentHTML('afterend', `<p id="aMarcas" hidden>${h(t.aMarcas)}</p>`);
const barra = $('#aHora'), reproducir = $('#aPlay'), casilla = k => $(`[data-agua-capa="${k}"]`);
function toggleSat() {
  if (casilla('sat').disabled) return;
  capas.sat = !capas.sat; actualizar();
}
panel.onchange = e => {
  const k = e.target.dataset.aguaCapa;
  if (k in capas) { capas[k] = e.target.checked; actualizar(); }
};
document.addEventListener('keydown', e => {
  if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
  if (panel.open && e.key === 'Escape') { e.preventDefault(); panel.open = false; $('#aCapas summary').focus(); }
});
$('#mapbox').addEventListener('pointerdown', () => { panel.open = false; }, true);

function aclaracion(x) {
  if (!x) return t.aLvNo;
  if (x.k === 'med') return f(fechaDe(x.t) === fechaDe(sel.t) ? t.aLvMed : t.aLvUlt, cuando(x.t));
  if (x.k === 'ult') return f(x.de === 'dia' ? t.aLvUltD : t.aLvUlt, cuando(x.t));
  if (x.k === 'fut') return max ? `${t.aMax} · ${t.aExp} ${M(x.v)}` : f(t.aLvFut, { a: M(x.a), b: M(x.b) });
  return x.k === 'dia' ? t.aLvDia : t.aLvEntre;
}
function carta() {
  const { sat, ahora, fut, lectura, toma } = sel;
  const tipo = sat && !capas.sat ? '' : ahora ? t.aAhora : sat ? t.aVisto : soloSat ? t.aSat : t.aEst;
  const valor = lectura && M(fut && max ? lectura.b : lectura.v);
  const nota = (tipo || lectura) && (!soloSat || actual.k === 'own') ? aclaracion(lectura) : '';
  const anterior = sel.pasada && toma.t !== sel.t && estado('agua') !== 'caida' ? f(t.aImgDe, cuando(toma.t)) : '';
  const aviso = !soloSat && !sat && lectura ? t.aEstW : '';
  const hora = momento(sel.t);
  const rotulo = tipo && `<div class="${sat || soloSat ? 'real' : 'estimada'}">${h(tipo)}</div>`;
  html('#aCarta', soloSat && !toma ? '' : `${rotulo}
    <strong>${h(hora)}</strong>${valor ? `<b>${h(valor)}</b>` : ''}
    ${[nota, anterior, aviso].filter(Boolean).map(s => `<small>${h(s)}</small>`).join('')}`);
  const valorTexto = [hora, tipo, fut && max && t.aMax, valor || nota, anterior].filter(Boolean).join(' · ');
  barra.setAttribute('aria-valuetext', valorTexto);
  return valorTexto;
}
function controles() {
  const oculto = soloSat && !L.marcas.length;
  $('.mandos', $('#aBarra')).hidden = $('.tiempo', $('#aBarra')).hidden = $('#aZona').hidden = oculto;
  barra.max = L.max; barra.value = i;
  const fraccion = i / (L.max || 1);
  $('#aPerfil').setAttribute('style', `--cursor:calc(${100 * fraccion}% + 11px - ${22 * fraccion}px)`);
  reproducir.disabled = !L.max;
  $('#aAntes').disabled = !vecina(L, i, -1, sel.ahora); $('#aDesp').disabled = !vecina(L, i, 1, sel.ahora);
  $('#aMenos').disabled = i === 0; $('#aMas').disabled = i === L.max;
  $('#aAhora').setAttribute('aria-pressed', sel.ahora);
  $('#aMarcas').hidden = sel.ahora;
  const disponibles = { sat: !!sel.toma && !sel.fut, calc: sel.altura != null, fail: sel.calculo };
  for (const k of Object.keys(capas)) {
    const b = casilla(k); if (!b) continue;
    b.disabled = !disponibles[k]; b.checked = !b.disabled && capas[k];
  }
  if (!soloSat) {
    $('#aAltura').hidden = !sel.fut;
    $('#aExp').setAttribute('aria-pressed', !max); $('#aMax').setAttribute('aria-pressed', max);
  }
  texto('#aEstado', buscando ? t.aBusca : !L.marcas.length && !errorFechas ? t.aNoPas : '');
}
function perfil() {
  const w = barra.clientWidth;
  if (!L || !w) return;
  const x = j => 11 + (w - 22) * j / (L.max || 1), hoy = x(L.hoy);
  const puntos = [];
  for (let j = 0; j <= L.max; j += 3) puntos.push(j);
  const muestras = [...new Set([...puntos, L.hoy, L.max])].sort((a, b) => a - b).map(j => {
    const l = en(paso(L, j, true).t);
    return l && { x: x(j), j, v: l.v, a: l.a ?? l.v, b: l.b ?? l.v };
  });
  const valores = muestras.filter(Boolean), min = Math.min(...valores.map(p => p.a)), alto = Math.max(...valores.map(p => p.b)) - min;
  const y = v => alto ? 59 - 48 * (v - min) / alto : 35;
  const trazo = (l, k) => l.map(p => `${p.x.toFixed(1)},${y(p[k]).toFixed(1)}`).join(' ');
  let svg = `<rect x="${hoy}" width="${x(L.max) - hoy}" height="66" fill="var(--obs)" opacity=".09"/>`;
  const pasoDia = Math.max(1, Math.ceil(84 / (x(24) - x(0))));
  let previa = -Infinity;
  L.dias.forEach(({ i, d }, n) => {
    const px = x(i);
    svg += `<path d="M${px} 0V69" stroke="var(--line)"/>`;
    const centro = Math.min(w - 40, Math.max(40, px));
    if (n % pasoDia || centro - previa < 80) return;
    previa = centro;
    svg += `<text x="${centro}" y="91" fill="var(--mut)" text-anchor="middle">${h(day(d))}</text>`;
  });
  // Un hueco sin mediciones corta el perfil.
  for (const futuro of [false, true]) {
    let tramo = [];
    for (const p of [...muestras, null]) {
      if (p && (futuro ? p.j >= L.hoy : p.j <= L.hoy)) { tramo.push(p); continue; }
      if (tramo.length > 1) {
        const linea = trazo(tramo, 'v');
        const area = futuro ? `${trazo(tramo, 'b')} ${trazo([...tramo].reverse(), 'a')}` : `${tramo[0].x},66 ${linea} ${tramo[tramo.length - 1].x},66`;
        svg += `<polygon points="${area}" fill="var(--obs)" opacity=".16"/><polyline points="${linea}" stroke="var(--obs)" stroke-width="2" fill="none" stroke-linejoin="round" ${futuro ? 'stroke-dasharray="4 4"' : ''}/>`;
      }
      tramo = [];
    }
  }
  svg += `<path d="M${hoy} 0V69" stroke="var(--ink)" stroke-width="2"/>`;
  html('#aPerfil', `<svg viewBox="0 0 ${w} 96" width="100%" height="96">${svg}</svg>`);
  const posiciones = L.marcas.map(m => x(m.i)), foco = document.activeElement;
  const toma = foco.closest('#aPuntos') && foco.dataset.toma;
  html('#aPuntos', L.marcas.map(({ i, t: ms }, n) => {
    const px = posiciones[n], ancho = Math.min(44, px - (posiciones[n - 1] ?? -44), (posiciones[n + 1] ?? w + 44) - px);
    const nombre = h(f(t.aImgDe, cuando(ms)));
    return `<button data-paso="${i}" data-toma="${ms}" style="left:${px}px;width:${ancho}px" aria-label="${nombre}" title="${nombre}"></button>`;
  }).join(''));
  if (toma && !foco.isConnected) {
    ($('#aPuntos').querySelector(`[data-toma="${toma}"]`) || barra).focus({ preventScroll: true });
  }
}
if (window.ResizeObserver) new window.ResizeObserver(perfil).observe(barra);
else window.addEventListener('resize', perfil);

let reloj, quietud;
const arrastrando = () => quietud && !reloj;
function detener() {
  if (!reloj) return;
  clearTimeout(reloj); reloj = null;
  reproducir.innerHTML = icono(play); reproducir.setAttribute('aria-label', t.aPlay); reproducir.title = t.aPlay;
}
function mover(j, continuo = false, ahora = false) {
  inicio = false; seguirAhora = ahora; pedido = null;
  i = paso(L, j, seguirAhora).i;
  elegido = L.ini + i * H;
  clearTimeout(quietud);
  quietud = continuo ? setTimeout(() => { quietud = null; actualizar(); }, 200) : null;
  actualizar();
}
function reproducirPaso() {
  if (i >= L.max) return detener();
  const reducida = matchMedia('(prefers-reduced-motion: reduce)').matches;
  reloj = setTimeout(() => {
    const proxima = vecina(L, i, 1, sel.ahora)?.i;
    const dia = reducida && fut.find(p => p.t > sel.t);
    const j = reducida ? proxima ?? (dia ? (dia.t - L.ini) / H : L.max) : Math.min(i + 3, proxima ?? L.max);
    mover(j, !reducida && j !== proxima && j < L.max);
    reproducirPaso();
  }, reducida ? 1500 : sel.sat ? 1000 : 110);
}
reproducir.onclick = () => {
  if (reloj) return detener();
  if (i === L.max) mover(0);
  reproducir.innerHTML = icono(pausa); reproducir.setAttribute('aria-label', t.aPausa); reproducir.title = t.aPausa;
  reproducirPaso();
};
document.addEventListener('click', e => { if (e.target.closest('button,summary,input') && !reproducir.contains(e.target)) detener(); }, true);
barra.onpointerdown = detener;
barra.onclick = barra.oninput = e => { detener(); mover(+barra.value, e?.type !== 'click'); };
barra.onkeydown = e => {
  if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
  const j = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, PageDown: i - 24, PageUp: i + 24, Home: 0, End: L.max }[e.key];
  if (Number.isInteger(j)) { e.preventDefault(); detener(); mover(j, e.repeat); }
};
$('#aPuntos').onclick = e => {
  const b = e.target.closest('[data-paso]');
  if (b) mover(+b.dataset.paso);
};
$('#aAntes').onclick = () => mover(vecina(L, i, -1, sel.ahora).i);
$('#aDesp').onclick = () => mover(vecina(L, i, 1, sel.ahora).i);
$('#aMenos').onclick = () => mover(i - 1);
$('#aMas').onclick = () => mover(i + 1);
$('#aAhora').onclick = () => mover(L.hoy, false, true);
if (!soloSat) {
  $('#aExp').onclick = () => { max = false; actualizar(); };
  $('#aMax').onclick = () => { max = true; actualizar(); };
}
function frase(valorToma) {
  const { lectura, toma, sat, fut, baja, hoy, pasada } = sel;
  if (sel.ahora && !lectura && (!soloSat || actual.k === 'own')) return t.aNoLv;
  const conSat = pasada && estado('agua') !== 'caida';
  if (sat || soloSat) {
    if (!conSat) return '';
    return f(valorToma ? t.aCapSat : t.aCapSatN, { d: day(fechaDe(toma.t)), v: valorToma });
  }
  if (!lectura) return t.aLvNo;
  if (!sel.calculo || fallaCanvas) return '';
  if (!fut) {
    if (sel.ahora && lectura.v === vigente && (lectura.k === 'med' || lectura.k === 'ult')) return f(conSat ? t.aCapNow : t.aCapNowN, { v: M(lectura.v), t: at(actual), d: conSat ? day(fechaDe(toma.t)) : '' });
    return [momento(sel.t), M(lectura.v), aclaracion(lectura), conSat && f(t.aImgDe, cuando(toma.t))].filter(Boolean).join(' · ');
  }
  const vals = { d: day(fechaDe(sel.t)), v: M(lectura.v), a: M(lectura.a), b: M(lectura.b), h: M(hoy) };
  const breve = `${vals.d} · ${t.aExp} ${vals.v} (${f(t.aRange, vals)}).`;
  const comparar = max ? vals.b !== vals.v : !baja && hoy != null && lectura.v !== hoy;
  return (comparar ? f(max ? t.aCapMax : t.aCapFut, vals) : breve) + (baja ? ' ' + t.aCapLess : hoy == null ? ' ' + t.aNoLv : '');
}
function leyenda() {
  const { baja, hoy, ahora, fut } = sel, lg = (c, s) => `<span><i class="bar ${c}"></i>${h(s)}</span>`;
  const calc = sel.calculo && dibujo && !fallaCanvas, d = visibles.agua;
  html('#aguaLg', [
    calc && (colores & 1) ? lg('aAzul', baja || hoy == null || !ahora && !fut ? t.aLgCalc : t.aLgNow) : '',
    calc && (colores & 2) ? lg('aNaranja', t.aLgAdd) : '',
    calc && (colores & 4) ? lg('aGris', t.aLgProt) : '',
    calc ? lg('aBorde', t.aLgBox) : '',
    d && estado('agua') !== 'caida' ? lg('aRosa', t.aLgSat + ' · ' + day(fechaDe(sel.toma.t))) : '',
    visibles.mascara && estado('mascara') !== 'caida' ? lg('aMascara', t.aLgMask) : '',
    d && fueraDe === d && asoma(d) ? lg('aFuera', t.aLgOut) : ''
  ].join(''));
}
// ¿Se ve en pantalla algo que quedó fuera de la imagen?
function asoma(d) {
  const l = bordes.get(d); if (!l) return false;
  const b = mapa.getBounds(), [x, y, X, Y] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) { const p = [x + (X - x) * i / 6, y + (Y - y) * j / 6]; if (Math.abs(p[0] - R.lon) < 2 && Math.abs(p[1] - R.lat) < 2 && !l.some(a => dentro(a, ...p))) return true; }
  return false;
}
let fueraDe;
const contados = new Map();
function borde(d) {
  if (fueraDe === d) return; fueraDe = d;
  const l = d && bordes.get(d), data = { type: 'MultiPolygon', coordinates: l ? fuera(l, [R.lon - 2, R.lat - 2, R.lon + 2, R.lat + 2]) : [] };
  if (mapa.getSource('fuera')) return mapa.getSource('fuera').setData(data);
  if (!l) return;
  const n = 12, px = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + y) % n < 3) px.set([71, 85, 99, 170], (y * n + x) * 4);
  mapa.addImage('raya', { width: n, height: n, data: px }, { pixelRatio: 2 });
  mapa.addSource('fuera', { type: 'geojson', data });
  mapa.addLayer({ id: 'fuera', type: 'fill', source: 'fuera', paint: { 'fill-pattern': 'raya', 'fill-antialias': false } }, encima());
}
function punto(b) { return meta?.barrios.find(o => o.n === b.name) || b; }
function barrios() {
  const foco = document.activeElement, dentro = foco.closest('#aConf, #aListas'), abierto = $('#aListas details')?.open;
  const agua = (R.barrios || []).filter(b => b.st === 'agua');
  if (soloSat && !agua.length) return html('#aConf', '');
  html('#aConf', `<h3>${h(t.aConf)}</h3>${agua.length ? `<ul class="tagb">${agua.map(b => `<li><i class="mk agua"></i>${punto(b).lat != null ? `<button id="ac${R.barrios.indexOf(b)}" data-conf="${R.barrios.indexOf(b)}">${h(b.name)}</button>` : h(b.name)}</li>`).join('')}</ul>
    <p class="src">${h(t.source)}: ${[...new Map(agua.map(b => [b.src.u, b.src])).values()].map(S).join('; ')}</p>` : `<p>${h(t.noInfo)}</p>`}<p class="sm">${h(soloSat ? t.aConfZ : t.aConfS)}</p>`);
  if (soloSat) return;
  const grupos = meta && sel.calculo ? listas(meta.barrios, sel) : [];
  html('#aListas', grupos.map(({ k, v, l }, i) => {
    const titulo = h(f(t[k], { d: day(fechaDe(sel.t)) })), mas = l.length > 8 && !mostrar.has(k);
    const filas = l.slice(0, mas ? 8 : l.length).map(b => {
      const j = meta.barrios.indexOf(b), rango = b.ini[0] < b.ini[2] ? f(t.aRange, { a: M(b.ini[0]), b: b.ini[2] === 30 ? '–' : M(b.ini[2]) }) : '';
      return `<li><button id="${k}${j}" data-barrio="${j}"><b>${h(b.n)}</b><span>${h(desde(b))} · ${h(llega(b.mitad[1], v) ? t.aHalf : t.aPart)}</span>${rango && `<span class="mut">${h(rango)}</span>`}</button></li>`;
    }).join('');
    const cuerpo = filas ? `<ul>${filas}</ul>${mas ? `<button class="btn" id="mas${k}" data-mas="${k}">${h(f(t.aMore, { n: l.length }))}</button>` : ''}` : `<p>${h(t.aNone)}</p>`;
    return i ? `<details><summary id="aPlegar">${titulo}</summary>${cuerpo}</details>` : `<h3>${titulo}</h3>${cuerpo}`;
  }).join(''));
  if (abierto && $('#aListas details')) $('#aListas details').open = true;
  $('#aComo').hidden = !grupos.length;
  if (dentro && !foco.isConnected) (document.getElementById(foco.id) || barra).focus({ preventScroll: true });
}
raiz.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.mas) {
    const noveno = listas(meta.barrios, sel).find(g => g.k === d.mas)?.l[8]; if (!noveno) return;
    mostrar.add(d.mas); barrios(); document.getElementById(d.mas + meta.barrios.indexOf(noveno))?.focus({ preventScroll: true }); return;
  }
  const barrio = R.barrios?.[d.conf];
  if (d.conf != null && (!barrio || barrio.name !== b.textContent)) return;
  const o = d.conf != null ? punto(barrio) : d.barrio != null ? meta.barrios[d.barrio] : null;
  if (!o) return;
  await openMap(); if (!mapa) return;
  const p = [o.lon, o.lat], el = document.createElement('div');
  el.innerHTML = `<b>${h(o.n || o.name)}</b><br>${h(o.ini && o.ini[1] !== 30 ? desde(o) : t.bAgua)}`;
  globo?.remove();
  const caja = $('#mapbox');
  caja.style.scrollMarginBottom = ($('.dock')?.offsetHeight || 0) + 'px';
  caja.scrollIntoView({ block: 'center' });
  mapa.flyTo({ center: p, zoom: 14, animate: !matchMedia('(prefers-reduced-motion:reduce)').matches });
  globo = new maplibregl.Popup({ anchor: 'bottom', focusAfterOpen: false, offset: 16 }).setLngLat(p).setDOMContent(el).addTo(mapa);
});
function city() {
  if (!mapa || !meta) return false;
  mapa.fitBounds(limites(meta.esq), { padding: 18, maxZoom: 11.8, animate: false }); return true;
}
const encima = () => mapa.getLayer('rutas0') ? 'rutas0' : mapa.getStyle().layers.find(l => l.type === 'symbol')?.id;
function ocultar(id) {
  try { if (mapa.getLayer(id)) mapa.setLayoutProperty(id, 'visibility', 'none'); } catch { /* mapa no disponible */ }
}
const visibles = { agua: null, mascara: null }, fallas = new Map();
const estado = tipo => fallas.get(`${tipo}-${visibles[tipo]}`) || '';
function satelite(tipo, d) {
  const previa = visibles[tipo], id = `${tipo}-${d}`;
  if (previa === d) return;
  if (previa) ocultar(`${tipo}-${previa}`);
  visibles[tipo] = null;
  if (!d || arrastrando() && !mapa.getLayer(id)) return;
  visibles[tipo] = d;
  try {
    if (mapa.getLayer(id)) return mapa.setLayoutProperty(id, 'visibility', 'visible');
    if (fallas.has(id)) return;
    const mascara = tipo === 'mascara', tiles = [floodUrl(d, mascara ? 'exclusion_mask' : 'observed_flood_extent')];
    mapa.addSource(id, { type: 'raster', tileSize: 256, minzoom: 6, tiles, attribution: 'Copernicus GFM' });
    const paint = mascara ? { 'raster-opacity': .2, 'raster-brightness-min': .5, 'raster-brightness-max': .5 } : { 'raster-opacity': .8 };
    const antes = mascara && mapa.getLayer(`agua-${d}`) ? `agua-${d}` : mapa.getLayer('borde') ? 'borde' : encima();
    mapa.addLayer({ id, type: 'raster', source: id, paint: { ...paint, 'raster-fade-duration': 0 } }, antes);
  } catch { fallas.set(id, 'caida'); ocultar(id); }
}
function quitar(id) {
  if (mapa.getLayer(id)) mapa.removeLayer(id);
  if (mapa.getSource(id)) mapa.removeSource(id);
  fallas.delete(id);
}
function ocultarCalculo() {
  ocultar('alcance'); ocultar('borde');
}
function canvas() {
  if (!grilla) return;
  if (!sel.calculo || fallaCanvas || !ctx && arrastrando()) return ocultarCalculo();
  const extra = capas.fail && sin, sig = [escalon(meta.esc, sel.azul), escalon(meta.esc, sel.altura), !!extra].join();
  if (!ctx) {
    const c = document.createElement('canvas');
    c.width = meta.w; c.height = meta.h; ctx = c.getContext('2d'); imagen = ctx.createImageData(meta.w, meta.h); pixeles = new Uint32Array(imagen.data.buffer);
    mapa.addSource('alcance', { type: 'canvas', canvas: c, animate: false, coordinates: meta.esq });
    mapa.addSource('borde', { type: 'geojson', data: { type: 'LineString', coordinates: meta.borde } });
    mapa.addLayer({ id: 'borde', type: 'line', source: 'borde', paint: { 'line-color': '#243746', 'line-width': 2, 'line-dasharray': [3, 2] } }, encima());
    mapa.addLayer({ id: 'alcance', type: 'raster', source: 'alcance', paint: { 'raster-resampling': 'nearest', 'raster-opacity': .61, 'raster-fade-duration': 0 } }, mapa.getStyle().layers.find(l => l.id.startsWith('agua-'))?.id || 'borde');
  }
  mapa.setLayoutProperty('alcance', 'visibility', 'visible');
  mapa.setLayoutProperty('borde', 'visibility', 'visible');
  if (dibujo === sig) return;
  colores = pintar(pixeles, grilla, extra, meta, sel); ctx.putImageData(imagen, 0, 0); dibujo = sig;
  const src = mapa.getSource('alcance'); src.play(); mapa.once('render', () => src.pause());
}
let cuadro = false;
function programarCanvas() {
  if (cuadro || !grilla) return;
  cuadro = true;
  requestAnimationFrame(() => {
    cuadro = false;
    try { canvas(); } catch { fallaCanvas = true; ocultarCalculo(); }
    leyenda();
    if (fallaCanvas && !quietud) detalles();
  });
}
function attach(m) {
  mapa = m;
  let pendiente = false;
  function revisar() {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      let cambio = false;
      for (const tipo of Object.keys(visibles)) {
        const id = `${tipo}-${visibles[tipo]}`;
        if (!visibles[tipo] || !mapa.getLayer(id)) continue;
        const cache = mapa.style?.sourceCaches?.[id];
        if (!cache) continue;
        const nuevo = estadoMosaicos(cache);
        if (estado(tipo) !== nuevo) { fallas.set(id, nuevo); cambio = true; }
      }
      if (cambio) { leyenda(); const valor = carta(); if (!quietud) detalles(valor); }
    });
  }
  mapa.on('moveend', revisar); mapa.on('moveend', leyenda);
  mapa.on('idle', revisar);
  mapa.on('sourcedata', e => { if (e.sourceId === `agua-${visibles.agua}` || e.sourceId === `mascara-${visibles.mascara}`) revisar(); });
  mapa.on('error', e => {
    if (e.sourceId === `agua-${visibles.agua}` || e.sourceId === `mascara-${visibles.mascara}`) revisar();
    if ((e.sourceId === 'alcance' || e.sourceId === 'borde') && !fallaCanvas) { fallaCanvas = true; ocultarCalculo(); actualizar(); }
  });
  if (view() === 'city') city(); render();
}
const errores = new Set(), pendientes = new Set();
async function pedir(k) {
  if (pendientes.has(k)) return;
  pendientes.add(k); errores.delete(k);
  try {
    const r = await fetch(archivos[k], { cache: k === 'meta' ? 'default' : 'no-store', signal: wait(20000) }); if (!r.ok) throw Error();
    if (k === 'meta') { meta = validar(await r.json()); if (view() === 'city') city(); }
    else {
      const a = decodificar(await r.text(), meta);
      if (k === 'grid') grilla = a; else sin = a;
    }
  } catch { errores.add(k); }
  pendientes.delete(k); actualizar();
}
function cargar() {
  if (!meta || !sel.calculo || buscando && inicio && !L.marcas.length) return;
  if (!grilla && !errores.has('grid')) pedir('grid');
  if (capas.fail && !sin && !errores.has('sin')) pedir('sin');
}
$('#aTry').onclick = () => {
  for (const tipo of Object.keys(visibles)) if (estado(tipo)) {
    quitar(`${tipo}-${visibles[tipo]}`); visibles[tipo] = null;
  }
  if (fallaCanvas) {
    quitar('alcance'); quitar('borde');
    ctx = null; dibujo = ''; colores = 0; fallaCanvas = false;
  }
  errores.clear(); if (!soloSat && !meta) pedir('meta');
  if (errorFechas) return refresh(true);
  actualizar();
};
function detalles(valor = carta()) {
  const hoy = fechaDe(L.ahora), { sat, pasada, toma, lectura } = sel;
  barrios();
  texto('#aAviso', soloSat ? t.aWarnZ : sat ? t.aWarnS : t.aWarn);
  const error = errores.has('meta') || sel.calculo && (errores.has('grid') || fallaCanvas || capas.fail && errores.has('sin'));
  const sinSat = estado('agua') === 'caida' ? `${t.aSat} · ${t.noInfo}` : '';
  const parcial = estado('agua') === 'parcial' || estado('mascara') ? t.aSome : '';
  const mensaje = [error && t.aErr, errorFechas && t.aErrS, sinSat, parcial].filter(Boolean).join(' ');
  $('#aError').hidden = !mensaje;
  texto('#aError span', mensaje);
  if (soloSat) {
    const anterior = actual.res && lecturas.some(p => p.t < Date.parse(actual.at));
    html('#aFuenteNivel', lecturas.length ? `${h(t.aLevel)}: ${[...anterior ? [srcA({ ...actual, src: R.dmh ? 'dmh' : null })] : [], srcA(actual)].join('; ')}` : '');
  } else { texto('#aSinFc', fut.length ? '' : t.aNoFc); html('#aFuenteNivel', actual.v == null ? '' : f(h(t.aSrcN), { n: srcA(actual) })); }
  html('#aCorte', corteBox(R)); // si las alturas de este puerto tienen algo que explicar, se dice también acá
  const l = pasada && en(toma.t);
  const aprox = l?.k === 'dia' || l?.k === 'entre' && l.q.t - l.p.t <= 1.1 * 864e5;
  const v = aprox || l?.k === 'med' ? l.v : null;
  const prefijo = aprox ? '≈ ' : '';
  const reciente = !errorFechas && pasada && toma === L.marcas[L.marcas.length - 1];
  let aviso = '', siguiente = '';
  if (reciente) {
    const d = fechaDe(toma.t), edad = dia(hoy) - dia(d);
    const medida = vigente == null ? null : actual.at.length === 10 ? actual.at : fechaDe(Date.parse(actual.at));
    const delta = desdeImagen({ d, v }, vigente, medida, actual.day ? null : actual.at, toma.t);
    aviso = [t.aLast, edad >= 5 && f(t.aOld, { n: edad }), delta && f(t[delta.k], { n: prefijo + Math.abs(delta.n) + ' cm' })].filter(Boolean).join(' ');
    if (diaAgenda !== hoy) {
      diaAgenda = hoy;
      passInfo('sentinel_1_schedule', 'metadata').then(filas => { agenda = filas; if (!quietud) detalles(); }, () => {});
    }
    const prox = proxima(agenda, Date.now());
    if (prox) siguiente = f(t.aNext, { d: day(fechaDe(prox)) });
  }
  texto('#aCambio', aviso); texto('#aProxima', siguiente);
  texto('#aFrase', frase(v == null ? '' : prefijo + M(v)));
  texto('#aVoz', [(!soloSat || toma) && valor, lectura && aclaracion(lectura), lectura && !soloSat && !sat && t.aEstW, aviso, capas.fail && sel.calculo && t.aLgProt, $('#aEstado').textContent, mensaje].filter(Boolean).join(' · '));
  const foco = document.activeElement;
  if (raiz.contains(foco) && (foco.disabled || foco.closest('[hidden]'))) (soloSat && !toma ? $('#aEstado') : barra).focus({ preventScroll: true });
}
function actualizar() {
  const p = paso(L, i, seguirAhora);
  sel = elegir(p, en(p.t), en(L.ahora)?.v ?? null, max);
  sel.pasada = capas.sat && !p.fut && p.toma ? utc(p.toma.t) : null;
  sel.calculo = capas.calc && sel.altura != null;
  if (!arrastrando()) cargar();
  if (mapa) {
    satelite('agua', sel.pasada);
    satelite('mascara', soloSat || p.justo ? sel.pasada : null);
    try { borde(visibles.agua); } catch { /* sin contorno */ }
    programarCanvas();
  }
  controles(); leyenda();
  const valor = carta();
  if (!quietud) detalles(valor);
}
function render() {
  const ahora = Date.now(), hoy = fechaDe(ahora);
  actual = lv(R);
  const delPuerto = actual.k === 'own', propia = !soloSat || delPuerto, datos = propia && D() && dat(R.slug);
  const fechaLocal = typeof actual.at === 'string' && actual.at.slice(0, 10);
  const aTiempo = fechaLocal && Number.isFinite(Date.parse(actual.at)) && (actual.day ? fecha(fechaLocal) && fechaLocal <= hoy : Date.parse(actual.at) <= ahora + 3e5);
  vigente = delPuerto && cur(actual) && nivel(actual.v) && aTiempo ? actual.v : null;
  lecturas = propia ? alturas({ lec: hist?.lec, lv: delPuerto ? actual : null, ser: datos?.ser, desde: hist?.desde, obs: hist?.obs }, ahora) : [];
  fut = soloSat ? [] : futuras(pronostico(hoy, datos, hist), ahora);
  fechas = fechas.filter(d => dia(hoy) - dia(fechaDe(horas.get(d))) < 30);
  L = linea({ ahora, tomas: fechas.map(d => horas.get(d)), fut });
  if (soloSat && delPuerto && !historialPedido && L.marcas.some(m => m.t < ahora && !en(m.t))) {
    historialPedido = true; niveles().then(render, () => { historialPedido = 'fallo'; });
  }
  if (pedido && !Q.get('t') && pedido === hoy && Q.get('sat') !== '1') seguirAhora = true;
  const destino = seguirAhora ? L.hoy : pasoDe(L, pedido);
  if (destino != null && !buscando && (!errorFechas || seguirAhora || L.marcas.some(m => fechaDe(m.t) === pedido.slice(0, 10)))) {
    inicio = false; pedido = null; elegido = L.ini + destino * H;
  }
  i = destino ?? (inicio ? L.marcas[L.marcas.length - 1]?.i ?? L.hoy : paso(L, (elegido - L.ini) / H, seguirAhora).i);
  actualizar(); perfil();
}
let enCurso, turno, solicitado = 0, ultimoNiveles = 0;
async function niveles() {
  const n = ++ultimoNiveles;
  const r = await fetch(`/data/niveles/${R.slug}.js`, { cache: 'no-cache', signal: wait(12000) }); if (!r.ok) throw Error();
  const j = await r.json();
  if (!j || j.slug !== R.slug || !Array.isArray(j.obs) || j.obs.length > 10000 || !Array.isArray(j.calc)) throw Error();
  if (!fecha(j.desde) && !(j.desde === null && !j.obs.length)) throw Error();
  if (n === ultimoNiveles) hist = Array.isArray(j.lec) ? j : { ...j, lec: hist?.lec }; // una respuesta atrasada no pisa a la más nueva
}
function refresh(reintentar = false) {
  if (document.hidden) {
    if (!L) render();
    return;
  }
  const ahora = Date.now(), hoy = fechaDe(ahora);
  const mismaHora = Math.floor(ahora / H) === Math.floor(solicitado / H);
  if (enCurso) return enCurso;
  const repetirHistorial = historialPedido === 'fallo';
  if (repetirHistorial) historialPedido = false;
  if (!reintentar && mismaHora && (soloSat || ahora - solicitado < 60000)) {
    if (repetirHistorial) render();
    return;
  }
  solicitado = ahora;
  historialPedido = false;
  buscando = true;
  render();
  const sat = async () => {
    const instantes = new Map(), fallidas = new Set();
    try {
      const desde = plus(hoy, -29), hasta = utc(Date.now());
      const de = tomas(await pases(desde, hasta), R.lon, R.lat);
      for (const s of de.times) {
        // GFM también devuelve fechas sin hora, completadas con medianoche UTC.
        if (s[10] !== 'T' || /^T00:00:00(?:\.0+)?Z?$/.test(s.slice(10))) continue;
        const ms = Date.parse(/Z|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z');
        if (!Number.isFinite(ms) || ms > Date.now()) continue;
        const d = utc(ms);
        if (fechaDe(ms) >= desde && d <= hasta && ms > (instantes.get(d) ?? -Infinity)) instantes.set(d, ms);
      }
      const todas = [...instantes.keys()].sort();
      const ciudad = todas.length && pintados(desde, hasta);
      if (ciudad) ciudad.catch(() => {});
      // Verificar de a cuatro y reutilizar los recuentos anteriores.
      for (let fin = todas.length; fin > 0; fin -= 4) {
        const grupo = todas.slice(Math.max(0, fin - 4), fin);
        await Promise.all(grupo.map(async d => {
          const misma = horas.get(d) === instantes.get(d);
          if (misma && contados.has(d) && d !== todas[todas.length - 1]) return;
          const n = await pintados(d).catch(() => NaN);
          if (Number.isFinite(n)) contados.set(d, n);
          else {
            fallidas.add(d);
            if (!misma || !fechas.includes(d)) contados.delete(d);
          }
        }));
      }
      const total = await ciudad;
      if (todas.length && !(total >= 20)) throw Error('Sin comprobar');
      const nuevas = cubren(todas, todas.map(d => contados.get(d)), total);
      const incompleta = [...fallidas].some(d => !nuevas.length || d > nuevas[nuevas.length - 1]);
      if (incompleta && !nuevas.length) throw Error('Sin comprobar');
      if (hoy !== hoyAR()) return;
      errorFechas = incompleta;
      fechas = nuevas; horas = instantes; bordes = de.bordes; fueraDe = undefined;
    } catch { errorFechas = true; }
    finally { buscando = false; render(); }
  };
  // Una demora del satélite no debe demorar los niveles, ni al revés.
  enCurso = Promise.allSettled(soloSat ? [sat()] : [niveles().finally(render), sat()]).finally(() => {
    enCurso = null;
    siguienteHora();
  });
  return enCurso;
}
function share() {
  const title = `${R.name} · ${titulo}`, base = location.origin + url(R.slug, 'map');
  if (sel.ahora) return { title, text: `${title} · ${t.aAhora}`, url: base + '?t=ahora#agua' };
  if (soloSat && !sel.toma) return { title, text: title, url: base + '#agua' };
  const ms = L.ini + i * H;
  return { title, text: `${title} · ${momento(sel.t)}`, url: `${base}?t=${fechaDe(ms)}T${horaDe(ms).slice(0, 2)}#agua` };
}
function siguienteHora() {
  clearTimeout(turno);
  if (document.hidden) return detener();
  const ahora = Date.now();
  if (Math.floor(ahora / H) !== Math.floor(solicitado / H)) refresh();
  turno = setTimeout(siguienteHora, H - ahora % H + 100);
}
window.EXT = { render, refresh, attach, city, toggleSat, share };
document.addEventListener('visibilitychange', siguienteHora);
window.EXT.first = soloSat ? refresh() : Promise.all([pedir('meta'), refresh()]);
}
}
