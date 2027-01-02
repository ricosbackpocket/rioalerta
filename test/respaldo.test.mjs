// Mismas zonas, catálogo y funciones del sitio. Todas las mediciones son inventadas.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANGS, strings } from '../config/i18n.js';
import { REGIONS } from '../config/regions.js';

const leer = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = leer('web/app.js'), build = leer('build.mjs');
const respaldos = new Function('EST', build.match(/function respaldos\(r\)[^]*?\n}/)[0] + ';return respaldos')(JSON.parse(leer('config/estaciones.json')));
const regions = REGIONS.map(r => ({ ...r, ...respaldos(r) })), zonas = Object.fromEntries(regions.map(r => [r.slug, r]));
const ahora = Date.parse('2027-01-04T21:00:00Z'), ms = h => ahora - h * 36e5, iso = h => new Date(ms(h)).toISOString();
const pagina = new Function('window', 'document', 'location', 'Date', 'datos', 'fetch', `
  ${leer('web/pure.js')}
  ${app.slice(0, app.indexOf('const shr ='))}
  ${app.match(/const PNA = .*/)[0]}
  D = datos;
  return { own2, feed, backup, dat, srcTx, srcG, srcA, at, kZ, chkL, lateL, okL, golpe, d24, saltoDe, lv, PRE };
}`);
function abrir(z, l = 'es') {
  const pedidos = [], r = zonas[z], d = { tr: [[1]], lv: { at: iso(30), v: 3, mx: 9, mxd: '2001-01-01', ...(r.dmh && { day: 1, src: 'dmh' }) } };
  const D = { regions: { [z]: d }, checked: { levels: iso(.1), dmh: iso(.2), sgb: iso(.3) } };
  const p = pagina({ C: { regions, lang: l, t: strings(l), social: [] } }, { body: { dataset: { reg: z, sec: 'level' } } }, {}, class extends Date { static now() { return ahora; } }, D, async u => { pedidos.push(u); return { ok: false }; });
  return { ...p, d, r, pedidos, ver: () => p.lv(r) };
}
const sgb = 'paraguai_pm3_s8_sr', murtinho = 'paraguai_pm7_s38_sr';
const casos = [
  ['formosa', 'ina', '57', 'INA', 'https://www.ina.gob.ar/alerta/'],
  ['pilar', 'sia', '16', 'SIAGUAPY (Paraguay)', 'https://siaguapy.mades.gov.py/monitoreo-cuencas-y-acuiferos/mapa'],
  ['corumba', 'sgb', sgb, 'SGB Brasil', 'https://sace.sgb.gov.br/niveis/relatorio.php?bacia=paraguai&amp;pm=3&amp;s=8&amp;sr='],
  ['porto-murtinho', 'sgb', murtinho, 'SGB Brasil', 'https://sace.sgb.gov.br/niveis/relatorio.php?bacia=paraguai&amp;pm=7&amp;s=38&amp;sr='],
];
for (const [z, src, id, nombre, url] of casos) {
  const p = abrir(z), { d } = p, fila = (q, at = iso(4), err) => ({ [src]: { at, err, v: { [id]: q } } });
  const buena = [4.126, ms(src === 'sgb' ? 1 : 18), -.12, 'E', ms(1)];
  for (const q of [[5, ms(32)], [5, ms(24)], [5, ms(-.01)], [5, NaN], [5, null], [Infinity, ms(1)], [null, ms(1)]]) {
    p.feed(fila(q)); assert.equal(p.own2(z), d.lv, z + ' ' + q); assert.equal(p.dat(z).tr, d.tr);
  }
  p.feed(fila(buena)); d.lv.at = iso(29.99); assert.equal(p.own2(z), d.lv);
  await p.backup(); assert.deepEqual(p.pedidos, []);
  d.lv.at = iso(30); await p.backup(); await p.backup(); assert.deepEqual(p.pedidos, ['/data/rios.js']);
  const x = p.ver();
  assert.equal(x.src, src); assert.equal(x.v, 4.13); assert.equal(x.d24, -.12); assert.equal(x.day, src !== 'sgb');
  assert.deepEqual([x.mx, x.mxd, x.a, x.e], [9, '2001-01-01', ...src === 'ina' ? [7.8, 8.3] : [null, null]]);
  assert.equal(p.dat(z).tr, null); assert.equal(p.dat(z).lv.v, x.v);
  assert.equal(p.chkL(x), iso(4)); assert.ok(p.okL(x)); assert.equal(p.lateL(x), '');
  p.feed(fila(buena, iso(1), 'error')); assert.ok(!p.okL(x));
  p.feed({ ...fila(buena, iso(8)), t: 2 }); p.feed({ ...fila(buena), t: 1 });
  assert.equal(p.chkL(x), iso(8)); assert.ok(!p.okL(x) && p.lateL(x));
  for (const l of LANGS) {
    const a = abrir(z, l); a.feed(fila(buena)); const y = a.ver();
    assert.equal(a.srcTx(y), nombre);
    for (const fn of [a.srcA, a.srcG]) assert.ok(fn(y).includes('href="' + url + '"') && fn(y).includes(nombre), l + z);
    assert.equal(a.at(y).includes(':'), src === 'sgb');
  }
}
{
  const p = abrir('corumba'), sia = { v: { 1: [5, ms(18), null] } };
  assert.equal(p.kZ(p.r), 'dmh');
  p.d.lv.at = iso(54);
  for (const [q, src] of [[[6, ms(19), null, 'A', ms(1)], 'sgb'], [[6, ms(48)], 'sia'], [[6, ms(-1)], 'sia'], [null, 'sia']]) {
    p.feed({ sgb: { v: { [sgb]: q } }, sia });
    const x = p.ver(); assert.equal(x.src, src); assert.equal(x.d24, undefined);
    if (src === 'sia') assert.match(p.at(x), /4/); // medianoche paraguaya no es el día anterior en la ficha de Brasil
  }
  const a = abrir('alegrete'); a.d.lv.src = 'sgb'; assert.equal(a.chkL(a.ver()), iso(.3));
}
{ // Los totales nombran de dónde salió lo que se muestra: si el INA reemplaza a una medición vieja, la fuente de esa ya no cuenta.
  const a = abrir('formosa'); a.d.lv.at = iso(1); assert.match(a.PRE(), /rioalert/); a.d.lv.dir = 1; assert(a.PRE().endsWith(strings('es').dirV)); a.d.lv.dir = 2; assert.doesNotMatch(a.PRE(), /rioalert|certificado/);
  for (const dir of [undefined, 1]) { const b = abrir('formosa'); b.d.lv.dir = dir; b.feed({ ina: { v: { 57: [4, ms(2)] } } }); assert.equal(b.ver().src, 'ina'); assert.doesNotMatch(b.PRE(), /rioalert|certificado/); }
}
for (const l of LANGS) {
  const p = abrir('formosa', l), t = strings(l), x = { r: { page: 'https://puerto.test/' } };
  assert.equal(p.srcTx(x), 'Prefectura Naval, ' + t.via + ' RíoAlert'); assert.match(p.srcA(x), /href="https:\/\/puerto.test\/"/);
  for (const [dir, texto] of [[1, ', ' + t.dirV], [2, '']]) {
    const y = { ...x, dir };
    assert.equal(p.srcTx(y), 'Prefectura Naval' + texto);
    for (const fn of [p.srcG, p.srcA]) assert.ok(fn(y).includes('href="https://contenidosweb.prefecturanaval.gob.ar/alturas/"') && fn(y).includes(texto));
  }
  const salto = { d24: null, g: 1 };
  assert.equal(p.saltoDe(salto), true); assert.match(p.golpe(salto), /⚠️/); assert.equal(p.d24(salto).trim(), '⚠️');
  assert.equal(p.golpe({ d24: null }), ''); assert.equal(p.saltoDe({ d24: -3 }), true);
}
console.log('Respaldos, fuentes, horas y saltos correctos en cuatro idiomas.');
