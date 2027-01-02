// node test/agua.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { basename } from 'node:path';
import { runInNewContext } from 'node:vm';
import { REGIONS, BY_SLUG } from '../config/regions.js';
import { AGUA, SOLO_SAT, TA } from '../config/agua.js';
import { LANGS, SECTIONS } from '../config/i18n.js';
import '../web/linea.js';
import '../web/agua.js';
const { validar, limites, decodificar, dentro, tomas, cubren, fuera, proxima, cambio, desdeImagen, estadoMosaicos, pronostico, elegir, listas, llega, pintar } = globalThis.AGUA_TEST;
const cwd = fileURLToPath(new URL('../', import.meta.url)), read = p => readFileSync(cwd + p, 'utf8');
assert.doesNotMatch(read('web/agua.js'), /\.at\s*\(/);
// La pantalla se prueba con Formosa aunque una copia haya quitado su mapa (ver DATOS.md); la parte que compila usa las zonas que haya.
const quitada = !AGUA.formosa; if (quitada) AGUA.formosa = { puerto: 'Formosa' };
const barrio = v => ({ n: String(v), lat: -26, lon: -58, ini: [v, v, v], mitad: [v, v, v], ha: 10, sin: 4 });
const esq = [[-59,-25],[-57,-25.1],[-57.1,-27.1],[-59.1,-27]];
const borde = [...esq, [...esq[0]]];
const ejemplo = { w: 6, h: 1, esq, borde, esc: [6,7,8,9], barrios: [9,7,8,30,6].map(barrio) };
const meta = validar(ejemplo), g = decodificar('!"#$%!', meta);
assert.deepEqual(limites(meta.esq), [[-59.1,-27.1],[-57,-25]]);
for (const b of [undefined, null, {}, [], esq, borde.flat(), [esq[0], esq[1], esq[0]], Array(4).fill(esq[0]), Array(4097).fill(esq[0])])
  assert.throws(() => validar({ ...meta, borde: b }), /Borde/);
for (const p of [null, [-58], [-58,-26,1], ['-58',-26], [NaN,-26], [-58,Infinity], [0,0], [-58,89]])
  assert.throws(() => validar({ ...meta, borde: [esq[0],p,...borde.slice(1)] }), /Borde/);
assert.deepEqual([...g], [255,0,1,2,3,255]);
assert.deepEqual([...decodificar('[]', { w: 2, h: 1, esc: Array(59) })], [57,58]);
for (const s of ['!"#$%', '!"#$%!!', '!"#$%\\', '!"#$%&', '!"#$%\n', null]) assert.throws(() => decodificar(s, meta));
assert.throws(() => decodificar('\\', { w: 1, h: 1, esc: Array(80) }));
for (const dato of [{ w: 1.5 }, { w: 0 }, { h: 999999 }, { esq: undefined, box: [-59,-27,-57,-25] }, { esc: [6,6] }, { esc: [6,Infinity] }, { barrios: {} }]) assert.throws(() => validar({ ...meta, ...dato }));
for (const puntos of [null, esq.slice(1), esq.flat(), [...esq].reverse(), [esq[1],esq[2],esq[3],esq[0]], [esq[0],esq[2],esq[1],esq[3]]]) assert.throws(() => validar({ ...meta, esq: puntos }));
for (const p of [null, [], [-59], [-59,-25,0], [NaN,0], [-181,0], [-59,90], esq[1], [-57.2,-26.9]]) assert.throws(() => validar({ ...meta, esq: [p,...esq.slice(1)] }));
for (const b of [{ lat: NaN }, { lon: 200 }, { ini: [0,1] }, { mitad: [9,8,9] }, { ini: [1,2,null] }, { n: [] }, { sin: '4' }, { ha: -1 }]) assert.throws(() => validar({ ...meta, barrios: [{ ...barrio(7), ...b }] }));

const hoy = '2026-12-30', d = '2026-12-31', otro = '2027-01-01', ayer = '2026-12-29';
const hist = { desde: ayer, obs: [6.91], calc: [[ayer, [[d, 7.1, 7, 8]], 0], [hoy, [[d, 8, 7.2, 9], [otro, 6, 5, 7.1]], 0]] };
assert.deepEqual(cambio(10.2, 10.25), { k: 'aUp', n: 5 });
assert.deepEqual(cambio(10.25, 10.2), { k: 'aDown', n: -5 });
assert.deepEqual(cambio(6.95, 7.8), { k: 'aUp', n: 85 });
for (const v of [null, NaN, 7, 7.04, 6.96]) assert.equal(cambio(7, v), null);
assert.equal(cambio(null, 7), null);
const toma = { d: ayer, v: 7 };
const comparar = (at, v = 7.3) => desdeImagen(toma, v, at.slice(0,10), at, Date.parse(ayer + 'T18:00:00Z'));
assert.deepEqual(comparar(hoy), { k: 'aUp', n: 30 });
assert.deepEqual(comparar(ayer + 'T15:01:00-03:00', 6.8), { k: 'aDown', n: -20 });
for (const at of ['2026-12-28', ayer, ayer + 'T14:00:00-03:00', ayer + 'T15:00:00-03:00']) assert.equal(comparar(at), null);
assert.equal(desdeImagen(toma, 8, ayer, ayer + 'T20:00:00Z', null), null);
assert.equal(comparar(hoy, null), null);
// Al cambiar la vista solo cuentan los mosaicos que siguen en ella.
const mosaicos = new Map(), cache = { getIds: () => [...mosaicos.keys()], getTileByID: id => mosaicos.get(id) };
assert.equal(estadoMosaicos(cache), '');
mosaicos.set(1, { state: 'errored' }); mosaicos.set(2, { state: 'loading' });
assert.equal(estadoMosaicos(cache), 'parcial');
mosaicos.get(2).state = 'errored';
assert.equal(estadoMosaicos(cache), 'caida');
mosaicos.get(2).state = 'loaded';
assert.equal(estadoMosaicos(cache), 'parcial');
mosaicos.delete(1);
assert.equal(estadoMosaicos(cache), '');
const fila = observation_time_start => JSON.stringify({ observation_time_start }), instante = Date.parse(hoy + 'T10:00:00Z');
const primera = fila(d + ' 01:15:00.000000'), tarde = fila('2027-01-14T10:00:00');
const rotas = ['{', null, '{}', fila(123), fila('2026-12-32T01:00:00'), fila(hoy + 'T10:00:00'), fila(ayer + 'T13:00:00'), fila('2027-01-14T10:00:01')];
assert.equal(proxima(rotas, instante), null);
assert.equal(proxima([tarde, ...rotas, primera, primera], instante), Date.parse(hoy + 'T22:15:00-03:00'));
assert.equal(proxima([tarde, tarde], instante), instante + 15 * 864e5);
const tr = [[d, 8.71, 8, 9]], latest = { tr, cal: { d: '2026-12-28' }, ser: { from: ayer, vals: [6.95] } };
assert.deepEqual(pronostico(hoy, latest, hist), tr);
assert.deepEqual(pronostico(hoy, null, hist), hist.calc.at(-1)[1]);
for (const p of [{ tr, cal: { d: '2026-12-27' } }, { tr: {}, cal: { d: ayer } }, { tr: [[d, Infinity, 8, 9], [d, 7, 9, 6], [d, 7, null, 8], [ayer, 7, 7, 8], ['2026-12-32', 7, 6, 8], null], cal: { d: ayer } }]) assert.equal(pronostico(hoy, p, hist).length, 0);
const paraHoy = pronostico(hoy, { tr: [[hoy, 7, 7, 8]], cal: { d: ayer } });
assert.equal(LINEA.futuras(paraHoy, instante).length, 1);
assert.equal(LINEA.futuras(paraHoy, instante + 5 * LINEA.H).length, 0);
assert.equal(pronostico(otro, null, { calc: [[ayer, [[ '2027-01-02', 8, 7, 9 ]]]] }).length, 0);
const [alto, bajo] = LINEA.futuras(pronostico(hoy, null, hist), instante);
const ahora = elegir({ ahora: true }, { v: 7 }, 7), antes = elegir({ justo: true }, { v: 8 }, 7);
const sube = elegir({ fut: true }, alto, 7), max = elegir({ fut: true }, alto, 7, true);
const baja = elegir({ fut: true }, bajo, 7), sinHoy = elegir({ fut: true }, alto, null);
assert.equal(elegir({}, { v: 8 }, 7).azul, 8);
const out = new Uint32Array(6), codigo = new Uint8Array(out.buffer);
function colores(sel, sin) {
  pintar(out, g, sin, meta, sel);
  return Array.from(out, (_, i) => ({ '0,0,0,0': '.', '31,111,196,255': 'A', '199,119,0,255': 'N', '61,74,85,210': 'G' })[codigo.slice(4*i,4*i+4)] || '?').join('');
}
assert.equal(colores(ahora), '..A...'); assert.equal(colores(antes), '......');
assert.equal(colores(sube), '..AN..'); assert.equal(colores(max), '..ANN.');
assert.equal(colores(baja), '......'); assert.equal(colores({ ...baja, azul: 7, altura: 7 }), '..A...');
assert.equal(colores(sinHoy), '..AA..');
const sin = decodificar('!###$#', meta);
assert.equal(colores(sube, sin), '..ANGG'); assert.equal(colores(antes, sin), '......');
const cero = decodificar('""""""', meta);
assert.equal(colores(sube, cero), 'G.ANGG'); assert.equal(colores(antes, cero), '......');
assert.equal(colores(baja, cero), 'G.GGGG'); assert.equal(colores({ altura: 5.99, azul: 5.99 }, cero), '......');
const raya = new Uint32Array(32);
assert.equal(pintar(raya, new Uint8Array(32).fill(255), new Uint8Array(32).fill(1), { ...meta, w: 16 }, ahora), 4);
assert(raya[6] && !raya[7] && !raya[16+6] && raya[16+15]);
const grupos = s => listas(meta.barrios, s).map(o => [o.k, o.v, o.l.map(b => b.ini[1])]);
assert.deepEqual(grupos(antes), []); assert.deepEqual(grupos(ahora), [['aNow',7,[6,7]]]);
assert.deepEqual(grupos(max), [['aAdd',9,[8,9]],['aNow',7,[6,7]]]);
assert.deepEqual(grupos(baja), [['aStay',6,[6]]]); assert.deepEqual(grupos(sinHoy), [['aStay',8,[6,7,8]]]);
assert(!llega(30, 30) && llega(8, 8) && !llega(8, 7.99));

// Pantalla con reloj, red y mapa controlados.
const fotos = [ayer + 'T15:00:00Z', hoy + 'T09:20:00Z'];
async function pantalla({ slug = 'formosa', k = 'own', respuestas = [fotos], enlace = '', puntos = () => 500, marco = .1, datos = latest, reducida = false, at = hoy + 'T10:00:00Z', day = false, respaldo, historial = { ...hist, slug }, idioma = 0, tiempo = 0 } = {}) {
  const { lon, lat } = BY_SLUG[slug], anillo = [[lon - 1, lat - 1], [lon + 1, lat - 1], [lon + 1, lat + 1], [lon - 1, lat + 1], [lon - 1, lat - 1]];
  const t = Object.fromEntries(Object.entries(TA).map(([k, v]) => [k, v[idioma]]));
  t.noInfo = '–';
  const nodos = {}, pedidos = [], fuentes = {}, capas = { rutas0: { id: 'rutas0' } }, veces = {}, eventos = {}, acciones = {};
  const cuadros = [], tareas = new Map(), pinturas = [];
  let id = 0;
  const setTimeout = (fn, ms) => { tareas.set(++id, { fn, fin: tiempo + ms }); return id; };
  function avanzar(ms) {
    const fin = tiempo + ms;
    for (;;) {
      const sig = [...tareas].sort((a, b) => a[1].fin - b[1].fin)[0];
      if (!sig || sig[1].fin > fin) break;
      tareas.delete(sig[0]); tiempo = sig[1].fin; sig[1].fn();
    }
    tiempo = fin;
  }
  async function cuadro() {
    await new Promise(resolve => setImmediate(resolve));
    cuadros.splice(0).forEach(fn => fn());
  }
  const $ = s => nodos[s] ??= {
    dataset: {}, clientWidth: 300, contains: () => false, closest: () => null, addEventListener(k, fn) { this[k] = fn; },
    insertAdjacentHTML(pos, html) { assert.equal(pos, 'afterend'); this.despues = html; },
    setAttribute(k, v) { this[k] = String(v); }, focus() { document.activeElement = this; }
  };
  const casilla = nombre => $(`[data-agua-capa="${nombre}"]`);
  const window = { addEventListener() {}, U: {
    R: { ...BY_SLUG[slug] }, t, $, h: String, f: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]),
    M: v => v + ' m', day: String, at: x => x.at, plus: (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10),
    A: (_, n) => n, S: () => '', srcA: x => respaldo ? x.src : 'DMH Paraguay', corteBox: z => 'aviso de ' + z.slug,
    D: () => true, dat: () => datos, lv: () => ({ k, v: 7.5, at, day, ...respaldo }), cur: x => x.k === 'own' && instante + tiempo - Date.parse(x.at) <= 1.5 * 864e5,
    url: z => '/' + z + '/', Q: new URLSearchParams(enlace), view: () => 'city', floodUrl: (d, tipo) => `${tipo}/${d}`, wait() {},
    pases: async () => { pedidos.push('fechas'); const a = respuestas.shift(); if (!a) throw Error(); return a.map(s => [s, anillo]); },
    pintados: async d => puntos(d), passInfo: async () => { pedidos.push('agenda'); return [primera]; }
  } };
  const archivos = AGUA[slug] ? { meta: 'meta', grid: 'grid', sin: 'sin' } : {};
  const document = {
    body: { dataset: { agua: JSON.stringify(archivos) } }, activeElement: $('body'), addEventListener(k, fn) { acciones[k] = fn; },
    createElement: () => ({ getContext: () => ({ createImageData: () => ({ data: new Uint8ClampedArray(24) }), putImageData: x => pinturas.push([...x.data]) }) })
  };
  const mapa = {
    on(k, fn) { (eventos[k] ??= []).push(fn); }, once(k, fn) { fn(); }, fitBounds() {}, addImage() {},
    style: { sourceCaches: {} }, getStyle: () => ({ layers: Object.values(capas) }),
    getBounds: () => ({ getWest: () => lon - marco, getEast: () => lon + marco, getSouth: () => lat - marco, getNorth: () => lat + marco }),
    getLayer: id => capas[id], getSource: id => fuentes[id],
    addSource(id, o) {
      assert(!fuentes[id]); veces[id] = (veces[id] || 0) + 1; fuentes[id] = o;
      if (o.type === 'geojson') o.setData = v => { o.data = v; };
      if (o.type === 'canvas') o.play = o.pause = () => {};
    },
    addLayer(o) { capas[o.id] = o; }, removeLayer(id) { delete capas[id]; }, removeSource(id) { delete fuentes[id]; delete this.style.sourceCaches[id]; },
    setLayoutProperty(id, k, v) { capas[id][k] = v; }
  };
  runInNewContext(read('web/linea.js') + read('web/agua.js'), {
    window, document, location: { origin: 'https://local' }, setTimeout, clearTimeout: id => tareas.delete(id),
    requestAnimationFrame: fn => cuadros.push(fn), matchMedia: () => ({ matches: reducida }),
    Date: class extends Date { static now() { return instante + tiempo; } },
    fetch: async u => {
      pedidos.push(u);
      const j = u === 'meta' ? meta : u.startsWith('/data/niveles/') && Array.isArray(historial) ? historial.shift() : historial;
      return { ok: j !== null, json: async () => j, text: async () => u === 'grid' ? '!"#$%!' : '!###$#' };
    }
  });
  const ext = window.EXT;
  assert.equal($('#aEstado').textContent, t.aBusca);
  ext.attach(mapa);
  await ext.first; ext.render(); await ext.refresh(); await cuadro();
  assert.equal(pedidos.filter(s => s === 'fechas').length, 1);
  assert(!$('#aguaHead').innerHTML.includes('button'));
  assert($('#aBarra').innerHTML.includes(`aria-label="${t.aBarra}"`));
  assert($('#aguaTail').innerHTML.includes(archivos.grid ? t.aLimT : t.aLimST));
  assert(capas.rutas0);
  const visible = id => !!capas[id] && capas[id].visibility !== 'none';
  const tecla = key => $('#aHora').onkeydown({ key, preventDefault() {} });
  const evento = (k, sourceId) => eventos[k].forEach(fn => fn({ sourceId }));
  return { $, t, pedidos, ext, capas, fuentes, visible, casilla, cuadro, tecla, avanzar, veces, pinturas, mapa, evento, acciones, document, R: window.U.R };
}
const rosa = 'agua-' + hoy, gris = 'mascara-' + hoy, previa = 'agua-' + ayer;
{
  // La DMH fecha el dato diario al mediodía, incluso a las siete de la mañana.
  const at = hoy + 'T12:00:00-03:00', enlace = 't=ahora';
  const { $, t } = await pantalla({ at, day: true, enlace });
  assert($('#aCarta').innerHTML.includes('7.5 m') && $('#aCarta').innerHTML.includes(t.aLvDia));
  for (const opciones of [{ at }, { at: d + 'T12:00:00-03:00', day: true }]) {
    const { $, t } = await pantalla({ ...opciones, enlace });
    assert($('#aCarta').innerHTML.includes(t.aLvNo));
  }
}
{
  const { $ } = await pantalla({ slug: 'pilar', at: hoy, day: true, respaldo: { src: 'sia', res: 'siaR' }, datos: { ser: { from: ayer, vals: [6] } } });
  assert.match($('#aFuenteNivel').innerHTML, /dmh; sia/); assert.equal($('#aCorte').innerHTML, 'aviso de pilar');
}
{ // Formosa: la fuente de la altura es la del puerto en ese momento, no un nombre fijo.
  const { $, t } = await pantalla({ slug: 'formosa', respaldo: { src: 'la que toque', res: 'x' } });
  assert.equal($('#aFuenteNivel').innerHTML, t.aSrcN.replace('{n}', 'la que toque')); assert.equal($('#aCorte').innerHTML, 'aviso de formosa');
}
{
  // La toma y «Ahora» comparten paso.
  const at = hoy + 'T10:30:00Z', foto = hoy + 'T10:10:00Z';
  const historial = { ...hist, slug: 'formosa', lec: [[hoy + 'T10:05:00Z', 7.1]] };
  const { $, t, ext, visible, cuadro } = await pantalla({ at, tiempo: LINEA.H / 2, historial, respuestas: [[foto]], enlace: 't=ahora' });
  const barra = $('#aHora'), boton = $('#aAhora');
  assert.equal(boton['aria-pressed'], 'true');
  assert.equal(ext.share().text, ext.share().title + ' · ' + t.aAhora);
  assert(ext.share().url.endsWith('?t=ahora#agua'));
  assert(barra['aria-valuetext'].includes('07:30 · ' + t.aAhora + ' · 7.5 m'));
  assert(visible('alcance') && !$('#aAntes').disabled);
  $('#aAntes').onclick(); await cuadro();
  assert.equal(boton['aria-pressed'], 'false');
  assert.equal(barra['aria-valuetext'], hoy + ', 07:10 · ' + t.aVisto + ' · 7.1 m');
  assert(!visible('alcance') && $('#aAntes').disabled);
  assert(ext.share().url.endsWith('?t=' + hoy + 'T07#agua'));
  boton.onclick();
  $('#aPuntos').onclick({ target: { closest: () => ({ dataset: { paso: '0' } }) } });
  assert.equal(boton['aria-pressed'], 'false');
  // Al redibujar con la toma seleccionada, el perfil conserva el punto de ahora.
  const perfil = $('#aPerfil').innerHTML;
  boton.onclick(); barra.onclick({ type: 'click' }); ext.render();
  assert.equal($('#aPerfil').innerHTML, perfil);
  assert.equal(boton['aria-pressed'], 'false');
  ext.toggleSat();
  assert.equal(barra['aria-valuetext'], hoy + ', 07:10 · 7.1 m');
  // Apagar el satélite quita solo el rótulo.
  const nota = t.aLvMed.replace('{h}', '07:05');
  assert.equal($('#aCarta').innerHTML.replace(/\s+/g, ' ').trim(), `<strong>${hoy}, 07:10</strong><b>7.1 m</b> <small>${nota}</small>`);
}
{
  // Hay historial reciente, pero el puerto no tiene medición vigente.
  const { $, t, tecla } = await pantalla({ at: '2026-12-27T10:00:00Z', enlace: 't=' + hoy + 'T08' });
  assert($('#aCarta').innerHTML.includes(t.aLvNo));
  tecla('End'); assert($('#aCarta').innerHTML.includes('8.71 m'));
}
{
  // El valor diario aproxima tanto la altura de la toma como la diferencia.
  for (const [v, k] of [[7, 'aUp'], [8, 'aDown']]) {
    const datos = { ser: { from: ayer, vals: [v] } };
    const { $, t } = await pantalla({ datos, respuestas: [[fotos[0]]] });
    assert.equal($('#aFrase').textContent, t.aCapSat.replace('{d}', ayer).replace('{v}', '≈ ' + v + ' m'));
    assert.equal($('#aCambio').textContent, t.aLast + ' ' + t[k].replace('{n}', '≈ 50 cm'));
  }
}
{
  // Solo se comparan interpolaciones cortas.
  for (const [p, v, k] of [[6.5, 7, 'aUp'], [8.5, 8, 'aDown']]) {
    const historial = { ...hist, slug: 'formosa', lec: [[hoy + 'T08:00:00Z', p]] };
    const { $, t } = await pantalla({ historial, respuestas: [[hoy + 'T09:00:00Z']] });
    assert($('#aFrase').textContent.includes('≈ ' + v + ' m'));
    assert.equal($('#aCambio').textContent, t.aLast + ' ' + t[k].replace('{n}', '≈ 50 cm'));
  }
  for (const at of [hoy + 'T10:00:00Z', hoy + 'T08:00:00Z']) {
    const historial = { ...hist, slug: 'formosa', obs: [], lec: [[ayer + 'T06:00:00Z', 6]] };
    const { $, t } = await pantalla({ at, historial, datos: {}, respuestas: [[hoy + 'T09:00:00Z']] });
    assert.equal($('#aFrase').textContent, t.aCapSatN.replace('{d}', hoy));
    assert.equal($('#aCambio').textContent, t.aLast);
  }
}
{
  // El pronóstico se interrumpe y vuelve.
  const datos = { ...latest };
  const { ext, tecla } = await pantalla({ datos });
  tecla('End'); const fin = ext.share().url;
  datos.tr = []; ext.render(); ext.render();
  assert(ext.share().url.endsWith('?t=ahora#agua'));
  datos.tr = tr; ext.render(); assert.equal(ext.share().url, fin);
  datos.tr = []; ext.render(); tecla('Home');
  datos.tr = tr; ext.render(); assert(ext.share().url.endsWith('?t=' + ayer + 'T12#agua'));
}
{
  const { $, t } = await pantalla({ at: hoy + 'T02:50:00Z', respuestas: [[hoy + 'T03:10:00Z']] });
  assert($('#aCarta').innerHTML.includes(t.aLvUlt.replace('{d}', ayer).replace('{h}', '23:50')));
}
{
  const datos = { ...latest, tr: [[d, 8.71, 8, 8.71]] };
  const { $, t, tecla } = await pantalla({ datos });
  tecla('End'); $('#aMax').onclick();
  assert.equal($('#aFrase').textContent, d + ' · ' + t.aExp + ' 8.71 m (' + t.aRange.replace('{a}', '8 m').replace('{b}', '8.71 m') + ').');
}
{
  const { $, t, ext, capas, visible, casilla, fuentes, tecla, cuadro, pinturas, veces, mapa, evento, acciones } = await pantalla();
  assert(ext.share().url.endsWith(`?t=${hoy}T06#agua`));
  assert.equal($('#aHora')['aria-valuetext'], `${hoy}, 06:20 · ${t.aVisto} · 7.48 m`);
  assert($('#aCarta').innerHTML.includes(t.aLvEntre));
  assert($('#aVoz').textContent.includes('06:20'));
  assert($('#aPerfil').innerHTML.includes('stroke-dasharray'));
  assert($('#aPuntos').innerHTML.includes('06:20'));
  assert($('#maplg').despues.includes(t.aMarcas) && !$('#aMarcas').hidden);
  assert(visible(rosa) && visible(gris) && !visible('alcance'));
  assert.equal(fuentes[rosa].tiles[0], 'observed_flood_extent/' + hoy);
  assert.equal(fuentes[gris].tiles[0], 'exclusion_mask/' + hoy);
  assert.equal(capas[gris].paint['raster-opacity'], .2);
  assert(casilla('calc').disabled && casilla('fail').disabled && casilla('sat').checked);
  $('#aAntes').onclick(); assert(visible(previa) && !visible(rosa));
  $('#aDesp').onclick(); assert(visible(rosa) && !visible(previa));
  assert.equal(veces[rosa], 1); assert.equal(veces[gris], 1);
  $('#aAhora').onclick(); await cuadro();
  assert($('#aMarcas').hidden);
  assert(visible(rosa) && !visible(gris) && visible('alcance'));
  assert($('#aCarta').innerHTML.includes(t.aAhora) && $('#aCarta').innerHTML.includes('06:20'));
  assert($('#aguaLg').innerHTML.includes(t.aLgNow) && !$('#aguaLg').innerHTML.includes(t.aLgMask));
  assert(!casilla('calc').disabled && !casilla('fail').disabled);
  const n = pinturas.length;
  tecla('ArrowRight'); tecla('ArrowRight'); await cuadro();
  assert(!$('#aMarcas').hidden);
  assert.equal(pinturas.length, n);
  assert(!visible(rosa) && !visible(gris) && casilla('sat').disabled);
  assert($('#aCarta').innerHTML.includes(t.aEstW) && !$('#aAltura').hidden);
  tecla('End'); await cuadro();
  assert.equal(pinturas.length, n + 1);
  assert($('#aguaLg').innerHTML.includes(t.aLgAdd) && $('#aListas').innerHTML.includes('aAdd'));
  assert($('#aHora')['aria-valuetext'].includes('8.71 m'));
  $('#aMax').onclick(); await cuadro();
  assert($('#aHora')['aria-valuetext'].includes('9 m'));
  assert.equal(pinturas.length, n + 2);
  $('#aCapas').onchange({ target: { dataset: { aguaCapa: 'calc' }, checked: false } }); await cuadro();
  assert(!visible('alcance') && casilla('fail').disabled);
  tecla('Home'); tecla('PageUp'); assert.equal($('#aHora').value, 24);
  tecla('PageDown'); assert.equal($('#aHora').value, 0);
  tecla('ArrowUp'); assert.equal($('#aHora').value, 1);
  $('#aCapas').open = true;
  for (const mod of ['shiftKey', 'ctrlKey', 'altKey', 'metaKey']) {
    $('#aHora').onkeydown({ key: 'ArrowRight', [mod]: true, preventDefault: () => assert.fail(mod) });
    acciones.keydown({ key: 'Escape', [mod]: true, preventDefault: () => assert.fail(mod) });
    assert($('#aCapas').open);
    assert.equal($('#aHora').value, 1);
  }
  acciones.keydown({ key: 'Escape', preventDefault() {} });
  assert(!$('#aCapas').open);
  tecla('ArrowDown'); assert.equal($('#aHora').value, 0);
  $('#aDesp').onclick(); await cuadro();
  mapa.style.sourceCaches[rosa] = { getIds: () => [1], getTileByID: () => ({ state: 'errored' }) };
  evento('error', rosa); await cuadro();
  assert(!$('#aError').hidden && !$('#aguaLg').innerHTML.includes(t.aLgSat));
  await $('#aTry').onclick(); await cuadro();
  assert($('#aError').hidden && visible(rosa)); assert.equal(veces[rosa], 2); assert.equal(veces[gris], 1);
}
for (const [enlace, hora, imagen] of [
  ['dia=' + hoy, 'ahora', false], ['dia=' + hoy + '&sat=1', hoy + 'T06', true],
  ['dia=' + ayer, ayer + 'T12', true], ['t=' + ayer + 'T17', ayer + 'T17', false],
  ['t=' + d + 'T12', d + 'T12', false]
]) {
  const { ext, visible, veces, evento, cuadro, $ } = await pantalla({ enlace });
  assert(ext.share().url.endsWith(`?t=${hora}#agua`), enlace);
  assert.equal(visible('alcance'), !imagen);
  assert.equal(visible('mascara-' + hora.slice(0, 10)), imagen);
  if (!imagen) {
    evento('error', 'alcance'); await cuadro(); assert(!$('#aError').hidden && !visible('alcance'));
    await $('#aTry').onclick(); await cuadro(); assert.equal(veces.alcance, 2); assert(visible('alcance'));
  }
}
{
  const { $, t, visible, avanzar, veces, cuadro } = await pantalla();
  const voz = $('#aVoz').textContent, barra = $('#aHora');
  barra.value = 0; barra.oninput(); avanzar(150); await cuadro();
  assert(!veces[previa] && !visible(rosa)); assert.equal($('#aVoz').textContent, voz);
  avanzar(50); await cuadro(); assert(visible(previa)); assert.notEqual($('#aVoz').textContent, voz);
  $('#aPlay').onclick(); avanzar(999); assert.equal(barra.value, 0);
  avanzar(1); assert.equal(barra.value, 3); await cuadro(); assert(visible('alcance'));
  avanzar(550); assert.equal(barra.value, 18);
  avanzar(990); assert.equal(barra.value, 18);
  barra.onpointerdown(); avanzar(2000); assert.equal(barra.value, 18);
  assert.equal($('#aPlay')['aria-label'], t.aPlay);
}
{
  const { $, tecla, avanzar, document, acciones } = await pantalla({ reducida: true });
  tecla('End'); $('#aPlay').onclick(); assert.equal($('#aHora').value, 0);
  avanzar(1500); assert.equal($('#aHora').value, 18);
  document.hidden = true; acciones.visibilitychange(); avanzar(2000); assert.equal($('#aHora').value, 18);
}
{
  const { $, pedidos, acciones, document, avanzar, cuadro, ext } = await pantalla({ respuestas: [fotos, fotos, fotos] });
  $('#aAhora').onclick();
  const n = pedidos.length;
  document.hidden = true; acciones.visibilitychange();
  avanzar(2 * LINEA.H + 100); await ext.refresh(); await cuadro();
  assert.equal(pedidos.length, n);
  document.hidden = false; ext.render(); acciones.visibilitychange(); await cuadro();
  await ext.refresh();
  assert.deepEqual(pedidos.slice(n), ['/data/niveles/formosa.js', 'fechas']);
  assert(ext.share().url.endsWith('?t=ahora#agua'));
  assert($('#aHora')['aria-valuetext'].includes('09:00'));
  document.hidden = true; acciones.visibilitychange(); avanzar(120000);
  document.hidden = false; acciones.visibilitychange(); await cuadro();
  assert.equal(pedidos.length, n + 2);
  avanzar(LINEA.H - 120000); await cuadro();
  assert.deepEqual(pedidos.slice(n + 2), ['/data/niveles/formosa.js', 'fechas']);
}
{
  const { $, t, visible } = await pantalla({ respuestas: [[]] });
  assert.equal($('#aEstado').textContent, t.aNoPas); assert(visible('alcance'));
  assert($('#aHora').max > 168);
}
{
  // El puerto lleva tres días sin publicar.
  const fotos = ['2026-12-24T15:00:00Z', '2026-12-26T15:00:00Z'];
  const at = '2026-12-27T10:00:00Z', historial = { desde: '2026-12-24', obs: [7.12], calc: [] };
  const datos = { ...latest, ser: { from: '2026-12-26', vals: [7.3] } };
  for (const slug of ['formosa', 'asuncion']) {
    const { $, t, tecla, cuadro, visible, pedidos, casilla } = await pantalla({ slug, at, datos, historial: { ...historial, slug }, respuestas: [fotos] });
    assert.equal(pedidos.filter(s => s === `/data/niveles/${slug}.js`).length, 1);
    assert($('#aPerfil').innerHTML.includes('<polyline'));
    assert($('#aCarta').innerHTML.includes('7.3 m') && $('#aFrase').textContent.includes('7.3 m'));
    assert.equal($('#aCambio').textContent, t.aLast);
    tecla('Home'); assert($('#aCarta').innerHTML.includes('7.12 m'));
    $('#aDesp').onclick(); tecla('ArrowRight'); await cuadro();
    assert.equal(visible('alcance'), slug === 'formosa');
    if (slug === 'formosa') assert($('#aListas').innerHTML.includes(t.aStay));
    else assert($('#aFuenteNivel').innerHTML.includes('DMH Paraguay'));
    $('#aAhora').onclick(); await cuadro();
    assert($('#aCarta').innerHTML.includes(t.aLvNo) && !$('#aCarta').innerHTML.includes('<b>'));
    assert.equal($('#aFrase').textContent, t.aNoLv);
    assert(!visible('alcance') && !$('#aguaLg').innerHTML.includes(t.aLgNow));
    if (slug === 'formosa') {
      assert(casilla('calc').disabled && !$('#aListas').innerHTML);
      tecla('End'); await cuadro();
      assert($('#aListas').innerHTML.includes(t.aStay) && !$('#aListas').innerHTML.includes(t.aNow));
      assert($('#aFrase').textContent.includes(t.aNoLv) && $('#aguaLg').innerHTML.includes(t.aLgCalc));
    }
  }
  for (const k of ['own', 'ref']) {
    const { $, visible } = await pantalla({ k, at, datos, historial: { ...historial, slug: 'formosa' }, respuestas: [fotos], enlace: 't=2026-12-27T07' });
    assert(visible('alcance'));
    assert($('#aCarta').innerHTML.includes(k === 'own' ? '7.5 m' : '7.3 m'));
  }
}
{
  const { $, t, avanzar, ext } = await pantalla({ reducida: true, datos: {} });
  $('#aPlay').onclick(); avanzar(1500);
  assert(ext.share().url.endsWith(`?t=${d}T12#agua`));
  avanzar(1500);
  assert(ext.share().url.endsWith(`?t=${otro}T12#agua`));
  assert.equal($('#aPlay')['aria-label'], t.aPlay);
}
{
  const { $, t, tecla, visible, cuadro } = await pantalla({ respuestas: [['2026-12-20T09:20:00Z', fotos[0]]] });
  tecla('Home'); tecla('ArrowRight'); await cuadro();
  assert(visible('agua-2026-12-20') && !visible('alcance'));
  assert($('#aCarta').innerHTML.includes(t.aLvNo));
}
const pantallaSat = (slug, k, respuestas, enlace, puntos, marco) => pantalla({ slug, k, respuestas: respuestas.map(l => l?.map(d => fotos[d === hoy ? 1 : 0])), enlace, puntos, marco });
{
  // Con el nuevo total, el recuento guardado de hoy ya no alcanza y el nuevo falló.
  let falla = false;
  const { $, t, ext, visible } = await pantalla({ respuestas: [fotos, fotos, fotos], puntos: fecha => {
    if (fecha === hoy && falla) throw Error();
    return fecha === hoy ? 320 : fecha === ayer || !falla ? 500 : 600;
  } });
  assert(visible(rosa));
  falla = true; await ext.refresh(true);
  assert(visible(previa) && !visible(rosa));
  assert.equal($('#aError span').textContent, t.aErrS);
  assert.equal($('#aCambio').textContent, '');
  falla = false; await $('#aTry').onclick();
  assert(visible(rosa) && $('#aError').hidden);
}
{
  // Una consulta parcial conserva el enlace hasta el reintento o la intervención de la persona.
  for (const enlace of [`dia=${hoy}&sat=1`, `t=${hoy}T06`]) {
    for (const cambiar of [false, true]) {
      let falla = true;
      const { $, ext, visible, tecla } = await pantalla({ enlace, respuestas: [fotos, fotos], puntos: fecha => {
        if (fecha === hoy && falla) throw Error();
        return 500;
      } });
      assert(!$('#aError').hidden && !visible(rosa));
      if (cambiar) tecla('Home');
      falla = false; await $('#aTry').onclick();
      assert($('#aError').hidden && visible(cambiar ? previa : rosa));
      assert(ext.share().url.endsWith(`?t=${cambiar ? ayer + 'T12' : hoy + 'T06'}#agua`));
    }
  }
}
{
  // Falta comprobar la más nueva. Después falla el pedido entero.
  let falla = true;
  const { $, t, visible, ext } = await pantalla({ respuestas: [fotos, null, fotos, [fotos[0], hoy + 'T09:40:00Z']], puntos: d => {
    if (falla && d === hoy) throw Error();
    return 500;
  } });
  for (let intento = 0; intento < 2; intento++) {
    assert(visible(previa) && !visible(rosa));
    assert.equal($('#aCambio').textContent, '');
    assert(!$('#aError').hidden);
    assert.equal($('#aError span').textContent, t.aErrS);
    if (!intento) await $('#aTry').onclick();
  }
  falla = false; await $('#aTry').onclick();
  assert(visible(rosa) && $('#aError').hidden);
  assert($('#aCambio').textContent.includes(t.aLast));
  falla = true; await ext.refresh(true);
  assert(visible(previa) && !visible(rosa));
  assert.equal($('#aError span').textContent, t.aErrS);
  assert.equal($('#aCambio').textContent, '');
}
{
  const base = { ...hist, slug: 'formosa' }, lec = [[fotos[1], 6.25]];
  const historial = [{ ...base, lec }, base, { ...base, lec: {} }, { ...base, lec: [] }];
  const { $, ext } = await pantalla({ historial, respuestas: [fotos, fotos, fotos, fotos] });
  for (let n = 0; n < 3; n++) {
    assert($('#aCarta').innerHTML.includes('6.25 m'));
    await ext.refresh(true);
  }
  assert(!$('#aCarta').innerHTML.includes('6.25 m'));
}
{
  // Sin serie diaria, desde solo puede ser nulo cuando obs está vacío.
  for (const obs of [[], [7]]) {
    const historial = { slug: 'formosa', desde: null, obs, calc: [], lec: [[fotos[1], 6.25]] };
    const { $ } = await pantalla({ historial });
    assert.equal($('#aCarta').innerHTML.includes('6.25 m'), !obs.length);
  }
}
{
  // Una respuesta atrasada del historial no pisa a la más nueva, y una hora imposible no rompe la pantalla.
  const slug = 'asuncion', base = { slug, ...hist, obs: [] }, sueltas = [];
  const historial = [0, 1].map(() => new Promise(ok => sueltas.push(ok)));
  const { $, ext, cuadro } = await pantalla({ slug, datos: {}, historial, respuestas: Array(3).fill([fotos[1]]) });
  await ext.refresh(true); await cuadro();
  sueltas[1]({ ...base, lec: [[fotos[1], 7.25]] }); await cuadro(); assert($('#aCarta').innerHTML.includes('7.25 m'));
  sueltas[0]({ ...base, lec: [[fotos[1], 6.95]] }); await cuadro(); assert($('#aCarta').innerHTML.includes('7.25 m'));
  const mala = await pantalla({ slug, at: hoy + 'T25:00:00-03:00', day: true, enlace: 't=ahora' }); assert(mala.$('#aCarta').innerHTML.includes(mala.t.aLvNo));
}
{
  // Si faltan alturas tras una respuesta válida, volver a pedirlas en la próxima consulta.
  const slug = 'asuncion', base = { slug, ...hist, obs: [], lec: [] };
  const historial = [base, { ...base, lec: [[fotos[1], 6.25]] }];
  const { $, ext, pedidos, cuadro } = await pantalla({ slug, datos: {}, historial, respuestas: Array(3).fill([fotos[1]]) });
  const consultas = () => pedidos.filter(s => s === '/data/niveles/asuncion.js').length;
  ext.render(); await ext.refresh(); await cuadro();
  assert.equal(consultas(), 1);
  await ext.refresh(true); await cuadro();
  assert.equal(consultas(), 2);
  assert($('#aCarta').innerHTML.includes('6.25 m'));
  await ext.refresh(true); await cuadro();
  assert.equal(consultas(), 2);
}
{
  // Una toma de hoy sin altura también necesita historial.
  const slug = 'asuncion', lec = [[fotos[1], 6.25]], base = { ...hist, lec };
  const historial = [null, base, { ...base, slug: 'formosa' }, { ...base, slug }];
  const { $, ext, pedidos, cuadro } = await pantalla({ slug, historial, datos: {}, respuestas: [[], [fotos[1]]] });
  await ext.refresh(true); await cuadro();
  for (let n = 1; n <= 3; n++) {
    ext.render(); ext.render(); await cuadro();
    assert.equal(pedidos.filter(s => s === '/data/niveles/asuncion.js').length, n);
    assert(!$('#aCarta').innerHTML.includes('6.25 m'));
    await ext.refresh(); await cuadro();
  }
  assert($('#aCarta').innerHTML.includes('6.25 m'));
}
{
  const { $, ext, R } = await pantallaSat('filadelfia', 'none', [[hoy]]);
  R.barrios = [{ st: 'agua', name: 'Centro', lat: -26, lon: -58, src: { u: '' } }];
  ext.render(); assert($('#aConf').innerHTML.includes('Centro'));
  const target = { closest: () => ({ dataset: { conf: '0' }, textContent: 'Centro' }) };
  R.barrios[0].name = 'Otro'; await $('#agua').click({ target });
  R.barrios = []; await $('#agua').click({ target }); ext.render();
  assert.equal($('#aConf').innerHTML, '');
}
{
  // Cambia el índice, pero sigue la misma toma.
  const { $, ext, document } = await pantalla({ respuestas: [[fotos[1]], fotos, [fotos[0]]] });
  const puntos = $('#aPuntos'), toma = String(Date.parse(fotos[1]));
  let veces = 0, boton = { dataset: { toma }, closest: s => s === '#aPuntos', isConnected: true };
  document.activeElement = boton;
  Object.defineProperty(puntos, 'innerHTML', { set(html) {
    veces++; boton.isConnected = false;
    boton = { ...boton, isConnected: html.includes('data-toma="' + toma + '"'), focus() { document.activeElement = this; } };
  } });
  puntos.querySelector = s => boton.isConnected && s === '[data-toma="' + toma + '"]' ? boton : null;
  ext.render(); assert.equal(veces, 0);
  await ext.refresh(true); assert.equal(veces, 1); assert.equal(document.activeElement, boton);
  await ext.refresh(true); assert.equal(document.activeElement, $('#aHora'));
}
for (const [z, k] of [['filadelfia', 'none'], ['herradura', 'ref'], ['herradura', 'press']]) {
  const { $, pedidos, ext, capas, fuentes } = await pantallaSat(z, k, [[ayer, hoy]]);
  assert.deepEqual(pedidos, ['fechas', 'agenda']);
  assert.equal($('#aAviso').textContent, TA.aWarnZ[0]);
  assert.equal($('#aFuenteNivel').innerHTML, '');
  assert(!$('#aCarta').innerHTML.includes(' m') && !$('#aCarta').innerHTML.includes(TA.aLvNo[0]));
  assert.equal($('#aCambio').textContent, TA.aLast[0]);
  $('#aAhora').onclick(); assert($('#aCarta').innerHTML.includes('06:20')); assert.equal($('#aHora').max, 19);
  assert(ext.share().url.endsWith('?t=ahora#agua'));
  assert(fuentes[rosa].tiles[0].endsWith(hoy));
  ext.toggleSat(); assert.equal(capas[rosa].visibility, 'none'); assert.equal($('#aguaLg').innerHTML, '');
  ext.toggleSat(); assert.equal(capas[rosa].visibility, 'visible'); assert.equal(capas[gris].visibility, 'visible');
}
{
  const { $, t, pedidos, ext, fuentes } = await pantallaSat('filadelfia', 'none', [[]]);
  assert.equal($('#aEstado').textContent, t.aNoPas);
  assert($('#aError').hidden && $('[data-agua-capa="sat"]').disabled);
  assert.deepEqual(pedidos, ['fechas']); assert.deepEqual(fuentes, {});
  assert(ext.share().url.endsWith('?t=ahora#agua'));
}
{
  const { $, t, pedidos, ext, fuentes } = await pantallaSat('asuncion', 'own', [null, [ayer, hoy]], 'dia=' + ayer);
  assert.equal($('#aError span').textContent, t.aErrS); assert(!$('#aError').hidden);
  assert.deepEqual(pedidos, ['fechas']); assert.deepEqual(fuentes, {});
  await $('#aTry').onclick();
  assert.deepEqual(pedidos, ['fechas', 'fechas']); // No hace falta la agenda para una imagen anterior.
  assert($('#aError').hidden && !$('#aCambio').textContent);
  assert(fuentes[previa].tiles[0].endsWith(ayer));
  assert(ext.share().url.endsWith('?t=' + ayer + 'T12#agua'));
  assert($('#aCarta').innerHTML.includes(t.aLvDia));
  assert($('#aFrase').textContent.includes('6.95 m') && $('#aFuenteNivel').innerHTML.includes('DMH Paraguay'));
}
{
  const { $, t } = await pantallaSat('asuncion', 'own', [[ayer]]);
  assert.equal($('#aCambio').textContent, t.aLast + ' ' + t.aUp.replace('{n}', '≈ 55 cm'));
  assert($('#aProxima').textContent.includes(hoy));
  const tarde = await pantalla({ respuestas: [[hoy + 'T01:20:00Z']] });
  assert(tarde.ext.share().url.endsWith(`?t=${ayer}T22#agua`)); assert(tarde.visible(rosa));
}

{
  // Lo que queda fuera de la imagen, y los días en que la imagen no llegó a la ciudad.
  const lejos = await pantallaSat('cordoba', 'none', [[ayer, hoy]], '', d => d === hoy ? 90 : 500, 1.5);
  assert(!lejos.fuentes[rosa] && lejos.fuentes[previa]);
  assert(lejos.$('#aguaLg').innerHTML.includes(lejos.t.aLgOut) && lejos.fuentes.fuera.data.coordinates.length > 40);
  const mal = await pantallaSat('cordoba', 'none', [[ayer, hoy]], '', () => { throw Error(); });
  assert.equal(mal.$('#aError span').textContent, mal.t.aErrS);
  // Si falla la imagen completa, la cortada no pasa a ser la referencia.
  const media = await pantallaSat('cordoba', 'none', [[ayer, hoy]], '', d => { if (d === ayer) throw Error(); return d === hoy ? 188 : 2038; });
  assert.equal(media.$('#aError span').textContent, media.t.aErrS); assert.deepEqual(media.fuentes, {});
  // Falla todo una vez; al reintentar se vuelve a contar cada día.
  let cae = true; const vuelve = await pantallaSat('cordoba', 'none', [[ayer, hoy], [ayer, hoy]], '', () => { if (cae) throw Error(); return 500; });
  assert(!vuelve.$('#aError').hidden); cae = false; await vuelve.$('#aTry').onclick();
  assert(vuelve.$('#aError').hidden); assert(vuelve.fuentes[rosa]);
  const cerca = await pantallaSat('cordoba', 'none', [[ayer, hoy]]);
  assert(cerca.fuentes[rosa]); assert(!cerca.$('#aguaLg').innerHTML.includes(cerca.t.aLgOut));
}
{
  const caja = (x, y, X, Y) => [[x, y], [X, y], [X, Y], [x, Y], [x, y]], area = l => l.reduce((s, [r]) => s + Math.abs(r.slice(1).reduce((t, p, i) => t + r[i][0] * p[1] - p[0] * r[i][1], 0)) / 2, 0);
  assert(dentro(caja(0, 0, 2, 2), 1, 1) && !dentro(caja(0, 0, 2, 2), 3, 1));
  const de = tomas([['2026-12-24T09:20:00Z', caja(0, 0, 2, 2)], ['2026-12-24T09:20:00Z', caja(0, 0, 2, 2)], ['2026-12-24T09:20:30Z', caja(0, 2, 2, 4)], ['x', caja(0, 0, 2, 2)], ['2026-12-25T09:20:00Z', null]], 1, 1);
  assert.deepEqual(de.times, ['2026-12-24T09:20:00Z']); assert.deepEqual([...de.bordes].map(([d, l]) => [d, l.length]), [['2026-12-24', 2]]);
  // Cuentas reales: Córdoba (24 dic, el borde corta la ciudad) y Bella Vista (media ciudad).
  assert.deepEqual(cubren(['a', 'b', 'c', 'd'], [2038, 188, 0, NaN], 2038), ['a']); assert.deepEqual(cubren(['a', 'b'], [1087, 2181], 2176), ['b']);
  assert.deepEqual(cubren(['a', 'b'], [NaN, 188], 2038), []); assert.deepEqual(cubren(['a', 'b'], [1427, 1930], 1930), ['a', 'b']);
  const casi = (a, b) => assert(Math.abs(a - b) < 1e-3, a + ' ' + b);
  casi(area(fuera([], [0, 0, 4, 4])), 16); casi(area(fuera([caja(0, 0, 2, 2)], [0, 0, 4, 4])), 12); casi(area(fuera([caja(0, 0, 2, 2), caja(1, 1, 3, 3)], [0, 0, 4, 4])), 9);
  casi(area(fuera([[[0, 0], [1, 0], [4, 4], [3, 4], [0, 0]], [[3, 0], [4, 0], [1, 4], [0, 4], [3, 0]]], [0, 0, 4, 4])), 16 - 8 + 2 / 3);
  casi(area(fuera([[[-2, 1], [2, -1], [6, 3], [2, 5], [-2, 1]]], [0, 0, 4, 4])), 1);
  casi(area(fuera([[[2, 0], [4, 2], [2, 4], [0, 2], [2, 0]]], [0, 0, 4, 4])), 8); casi(area(fuera([caja(-9, -9, 9, 9)], [0, 0, 4, 4])), 0);
}

if (quitada) delete AGUA.formosa;
const dir = mkdtempSync(cwd + 'agua-test-'), dist = basename(dir), abrir = p => read(dist + '/' + p);
try {
  execFileSync(process.execPath, ['build.mjs'], { cwd, env: { ...process.env, DIST: dist } });
  const assets = readdirSync(dir + '/a'), rutas = [];
  for (const zona in AGUA) {
    const m = validar(JSON.parse(read(`config/agua/${zona}.json`)));
    if (zona === 'formosa') assert.deepEqual([m.w, m.h, m.esc.length, m.borde.at(-1)], [1267, 1633, 91, m.borde[0]]);
    for (const ext of ['.json', '.txt', '-sin.txt']) {
      const s = read(`config/agua/${zona}${ext}`), hash = createHash('sha256').update(s).digest('hex').slice(0, 12);
      const p = `a/agua-${zona}${ext.replace('.', '.' + hash + '.')}`;
      assert.equal(abrir(p), s); if (ext.endsWith('txt')) decodificar(s, m);
      rutas.push([zona, p]);
    }
  }
  assert.equal(assets.filter(x => x.startsWith('agua-')).length, rutas.length);
  assert.equal(REGIONS.filter(r => SOLO_SAT.includes(r.cc)).length, 45);
  const app = abrir('a/' + assets.find(x => x.startsWith('app.')));
  assert(!app.includes(TA.aH[0]) && !app.includes('decodificar('));
  assert(app.includes('maplibre-gl@4.7.1')); assert(!abrir('_headers').includes("'unsafe-eval'"));
  for (const k of ['connect-src','img-src']) assert.match(abrir('_headers'), new RegExp(k + " 'self'[^;]*https://geoserver\\.gfm\\.eodc\\.eu"));
  const pantalla = abrir('a/' + assets.find(x => x.startsWith('agua.')));
  for (const s of ['exclusion_mask', 'sentinel_1_schedule', 'https://santidkk-adkx.github.io/rio-formosa/mapa/', 'santidkk-adkx, mapa-rio-formosa', 'https://data.bris.ac.uk/data/dataset/s5hqmjcdj8yo2ibzi9b4ew3sn', 'https://creativecommons.org/licenses/by-nc-sa/4.0/']) assert(pantalla.includes(s), s);
  for (const [i, idioma] of LANGS.entries()) {
    const ta = abrir('a/' + assets.find(x => x.startsWith('ta-' + idioma + '.')));
    assert(ta.includes(TA.aH[i]) && ta.includes(TA.aLim[i][0]) && ta.includes(TA.aMarcas[i]));
    for (const k of ['aLgBox','aLgOut','aLast','aUp','aDown','aNext','aBarra','aImgDe','aLvNo','aAhora','aPlay','aEstW','aWarnS','aWarn','aSome','aTry','aHS','aIntroS','aBusca','aNoPas','aErrS','aWarnZ','aConfZ','aSrcS','aLimST']) assert(ta.includes(TA[k][i]), k);
    assert(!abrir('a/' + assets.find(x => x.startsWith('c-' + idioma + '.'))).includes(TA.aWarn[i]));
    const mapa = SECTIONS.map[i], nivel = SECTIONS.level[i];
    for (const ruta of readdirSync(dir + '/' + idioma, { recursive: true }).map(p => p.replaceAll('\\','/')).filter(p => p.endsWith('index.html'))) {
      const s = abrir(idioma + '/' + ruta), [z, sec] = ruta.split('/'), zonaAgua = !!AGUA[z] || SOLO_SAT.includes(BY_SLUG[z]?.cc), tiene = zonaAgua && sec === mapa;
      assert.equal(s.includes('data-agua='), tiene, ruta);
      if (tiene && !AGUA[z]) assert(s.includes('data-agua="{}"'), ruta);
      assert.equal(s.includes('/a/agua.'), tiene, ruta);
      assert.equal(s.includes('/a/ta-'), tiene, ruta);
      assert.equal(s.match(/data-agua-title="([^"]*)"/)?.[1], zonaAgua && sec === nivel ? (AGUA[z] ? TA.aH[i] : TA.aHS[i]) : undefined, ruta);
      if (tiene) assert(s.indexOf('/a/app.') < s.indexOf('/a/agua.'));
      for (const [zona, p] of rutas) assert.equal(s.includes(p), tiene && zona === z, ruta);
    }
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log('OK agua');
