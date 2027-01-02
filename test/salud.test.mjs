// Revisión de los datos publicados. node test/salud.test.mjs
import assert from 'node:assert/strict';
import { salud, certificados } from '../tools/salud.mjs';
import { REGIONS } from '../config/regions.js';

const NOW = Date.parse('2026-12-30T18:00:00Z'), H = 36e5, iso = h => new Date(NOW - h * H).toISOString(), est = { l: [['ina:19', 0, 0, 0, 0, 0, 0, 0, { z: 'formosa' }]] };
const K = ['levels', 'sgb', 'sg', 'salto', 'dmh', 'dmhfc', 'ina', 'calc', 'roads', 'flow', 'details', 'alertsSmn', 'alertsWmo', 'weather', 'dry', 'quakes', 'gdacs', 'news', 'news2', 'social'];
const sano = () => ({
  D: { checked: Object.fromEntries(K.map(k => [k, iso(.3)])), errors: {}, sg: { hasta: iso(-20) }, dmhfc: { em: '2026-12-28', v: { asuncion: [] } }, alerts: [], news: [{ at: iso(1) }], regions: Object.fromEntries(REGIONS.map(r => [r.slug, { wx: { at: iso(.5), p24: 3 }, ...((r.gauge || r.dmh || r.sgb || r.sg) && { lv: { v: 5, at: iso(2), a: 6, e: 7, d24: .1, ...r.gauge && { dir: 2 } }, ser: { from: '2026-12-28', vals: [4.8, 4.9] } }) }])) },
  V: Object.fromEntries(['ina', 'sat', 'ideam', 'sgb', 'sia'].map(k => [k, { at: iso(1), v: { 19: [5.1, NOW - 2 * H] } }])),
});
const con = f => { const o = sano(); f(o); return salud(o.D, o.V, est, NOW).revisar; };
assert.deepEqual(con(() => {}), []); assert.match(salud(sano().D, sano().V, est, NOW).bien.join(), /1 puertos comparados/);
for (const [pna, dice] of [
  [{ d: iso(.9), v: 1 }, 'bien (certificado vencido)'], [{ r: iso(2), d: iso(1), v: 1, c: 1 }, 'sin respuesta desde hace 1 h, y RíoAlert no recibe datos desde hace 2 h'], [{ r: iso(37), c: 1 }, 'sin respuesta, y RíoAlert no recibe datos desde hace 37 h'],
  [{ r: iso(37), d: iso(5), v: 1, c: 1 }, 'sin respuesta desde hace 5 h, y RíoAlert no recibe datos desde hace 37 h'],
]) assert.deepEqual(con(o => { o.D.pna = pna; }), ['Prefectura: lectura directa' + (dice.startsWith('bien') ? ': ' : ' ') + dice]);
// Sin aviso y con alturas que llegan por el respaldo: la lectura directa está fallando.
assert.deepEqual(con(o => { delete o.D.regions.formosa.lv.dir; delete o.D.regions.corrientes.lv.dir; }), ['Prefectura: 2 puertos llegan por RíoAlert (respaldo)']);
{
  const { D, V } = sano();
  D.regions.formosa.lv.dir = 1;
  const { bien, revisar } = salud(D, V, est, NOW);
  assert.ok(bien.includes('32 alturas leídas en la página de Prefectura')); assert.deepEqual(revisar, []);
}
assert.deepEqual(certificados([
  { host: 'uno.test', hasta: iso(-240) }, { host: 'dos.test', hasta: NOW - 48 * H },
  { host: 'tres.test', hasta: iso(-240.01) }, { host: 'cuatro.test' }, { host: 'cinco.test', hasta: 'x' },
], NOW), ['certificado de uno.test: vence en 10 días', 'certificado de dos.test: venció hace 2 días']);
for (const [f, re] of [
  [o => { o.D.checked.levels = iso(1.2); }, /levels: última lectura hace 1\.2 h/], [o => { delete o.D.checked.sg; }, /sg: nunca/], [o => { o.D.errors.dmh = '504'; }, /dmh: error «504»/],
  [o => { o.D.regions.formosa.lv.v = 510; }, /Formosa: medición imposible/], [o => { o.D.regions.formosa.lv.at = iso(31); }, /Formosa: última medición hace 31 h/], [o => { o.D.regions.formosa.lv.d24 = 1.8; }, /cambió 1\.80 m/],
  [o => { o.D.regions.formosa.lv.a = 8; }, /alerta 8 mayor/], [o => { delete o.D.regions.formosa.lv; }, /Formosa: sin medición/], [o => { o.D.regions.formosa.ser.vals = [4.8, 9]; }, /último promedio diario/],
  [o => { o.D.regions.formosa.tr = [['2026-12-31', 5, 5.2, 5.4]]; }, /fuera de su margen/], [o => { o.D.regions.formosa.tr = [['2026-12-31', 7, 6, 8]]; }, /la estimación empieza en 7\.00/], [o => { o.D.regions.formosa.fc = { pts: [['2026-12-31', 51, 50, 52]] }; }, /pronóstico oficial raro/],
  [o => { o.D.sg.hasta = iso(13); }, /Salto Grande: el último comunicado venció/], [o => { delete o.D.sg; }, /Salto Grande/], [o => { o.D.dmhfc.em = '2026-12-22'; }, /DMH: el último boletín es del 2026-12-22/], [o => { delete o.D.dmhfc.v; }, /DMH: el boletín del 2026-12-28 no se pudo leer/], [o => { delete o.D.dmhfc; }, /DMH: el último/],
  [o => { o.D.dmhfc.n = { em: '2026-12-27' }; }, /DMH: el boletín nuevo/], [o => { o.D.regions.formosa.lv.at = 'x'; }, /Formosa: fecha imposible: x/], [o => { o.V.ina.v[19][1] = null; }, /Formosa: fecha imposible en ina/], [o => { o.V.ina.v[19][1] = 9e15; }, /fecha imposible en ina/],
  [o => { o.D.regions.formosa.lv.v = null; }, /Formosa: medición imposible: null m/],
  [o => { o.V.ina.v[19][0] = 5.6; }, /Formosa: 5\.00 m contra 5\.60 m de ina/], [o => { o.V.sat.at = iso(13); }, /mapa de ríos, sat: última/], [o => { o.V.sia.v = {}; }, /sia: sin mediciones/], [o => { o.D.news = []; }, /ninguna noticia/],
]) { const l = con(f); assert.ok(l.some(s => re.test(s)), re + ' ' + JSON.stringify(l)); assert.ok(l.length <= 3, JSON.stringify(l)); }
console.log('revisión de los datos: bien');
