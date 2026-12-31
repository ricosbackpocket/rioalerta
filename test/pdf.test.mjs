// Lectores de PDF. node test/pdf.test.mjs
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { readFileSync, existsSync } from 'node:fs';
import { textos } from '../src/pdf.js';
import { leerBoletin } from '../src/dmh-pronostico.js';
import { leerComunicado, saltogrande } from '../src/saltogrande.js';
import { ensayo } from '../src/ensayo-pdf.js';

{
  const funciones = [[globalThis, 'DecompressionStream'], [globalThis, 'fetch'], [globalThis, 'setTimeout'], [Math, 'random'], [Date, 'now']];
  const originales = funciones.map(([obj, clave]) => obj[clave]);
  let resultado, usada;
  try {
    for (const [obj, clave] of funciones) obj[clave] = function () { usada = clave; throw Error('El ensayo usó ' + clave); };
    resultado = ensayo();
  } finally {
    funciones.forEach(([obj, clave], i) => { obj[clave] = originales[i]; });
  }
  assert.equal(usada, undefined);
  const { dmh, sg } = resultado;
  for (const [ciudad, nivel] of [['concepcion', 3], ['asuncion', 5], ['alberdi', 7], ['pilar', 8]]) {
    assert.equal(dmh[ciudad].length, 7);
    for (let d = 1; d <= 6; d++) assert.deepEqual(dmh[ciudad][d - 1], ['2026-03-' + (10 + d), nivel + d / 10, null, null]);
    assert.deepEqual(dmh[ciudad][6], ['2026-03-17', nivel + .7, nivel + .5, nivel + .9]);
  }
  assert.deepEqual(sg, { at: '2026-03-10', hasta: '2026-03-11T12:00:00-03:00', concordia: 8.25, salto: 9.35,
    q: [null, 11000], sale: 9800, entra: 10500, lago: 33.2, lagoA: 33.4 });
}

const bin = s => Buffer.from(s, 'latin1'), escapar = s => String(s).replace(/[()\\]/g, '\\$&');
function pdf(...paginas) {
  const partes = [bin('%PDF-1.5\n')];
  paginas.forEach((p, i) => {
    const { datos, tipo = '' } = typeof p === 'string' ? { datos: deflateSync(bin(p)) } : p;
    partes.push(bin(`${i + 1} 0 obj\n<< /Filter /FlateDecode /Length ${datos.length} ${tipo} >>\nstream\r\n`), datos, bin('\r\nendstream\nendobj\n'));
  });
  return Buffer.concat([...partes, bin('%%EOF\n')]);
}
const td = (x, y, s) => 'BT ' + x + ' ' + y + ' Td [(' + escapar(s) + ')] TJ ET\n';
const cm = (x, y, s) => 'q\n1 0 -0 1 ' + x + ' ' + y + ' cm\nBT\n/F3 8 Tf\n0 0 Td\n[ (' + escapar(s) + ') ] TJ\nET\nQ\n';
{
  const be = s => Buffer.from(s, 'utf16le').swap16().toString('latin1');
  const a = 'q 1 0 0 1 15 20 cm BT 3 4 Td [(A\\(b\\)\\\\) 10 (\\363\\226)] TJ 8 0 Td (fin) Tj ET Q';
  const b = 'BT 1 0 0 1 8 11 Tm (letra) Tj ET\n' + td(1, 2, be('Ñandú')) + td(3, 4, be('\ufeffRío'));
  const otros = ['/Subtype /Image', '/Type /ObjStm', '/Type /XRef', '/Type /Font', '/Length1 31', '/Type /Metadata'].map(tipo => ({ tipo, datos: bin('x') }));
  const dos = pdf(...otros, a, b);
  assert.deepEqual(await textos(dos), []);
  const paginas = await textos(dos, { min: 0 });
  assert.deepEqual(paginas, [[{ x: 18, y: 24, s: 'A(b)\\ó–' }, { x: 26, y: 24, s: 'fin' }],
    [{ x: 8, y: 11, s: 'letra' }, { x: 1, y: 2, s: 'Ñandú' }, { x: 3, y: 4, s: 'Río' }]]);
  assert.deepEqual(await textos(dos, { min: 0, max: 1 }), paginas.slice(0, 1));
  await assert.rejects(textos(pdf(a, { datos: deflateSync(bin(b)).subarray(0, -3) }), { min: 0 }));
  await assert.rejects(textos(pdf('BT ' + '('.repeat(60000)), { min: 0 }));
}

const puertos = ['Pilar', 'Bahía Negra', 'Concepción', 'Alberdi', 'Fuerte Olimpo', 'Vallemí', 'Villeta', 'Asunción', 'Puerto Rosario'];
const dias = ['30/12', '31/12', '01/01', '02/01', '03/01', '04/01', '05/01'], em = '2025-12-29';
function boletin(falla = '') {
  let a = cm(10, 790, 'Emisión ' + (falla === 'fecha' ? '28' : '29') + '/12/2025');
  a += cm(100, 760, 'Nivel actual') + cm(160, 760, '+7d') + cm(230, 760, 'Rango') + cm(230, 752, '+7d');
  let b = '';
  for (const [i, nombre] of puertos.entries()) {
    const y = 720 - 22 * i;
    a += cm(15, y, falla === 'resumen' && !i ? puertos[1] : nombre) + cm(100, y, i) + cm(160, y, i + (falla === 'final' ? .6 : .7));
    a += cm(219, y, i + .5) + cm(241, y, i + (falla === 'rango' ? .6 : .9));
  }
  for (const cambio of [false, true]) {
    const y = cambio ? 350 : 740, x = j => 100 + (cambio ? 50 : 60) * j;
    dias.forEach((d, j) => { b += cm(x(j), y, '(' + (falla === 'día' && j === 3 ? '01/01' : d) + ')'); });
    for (const [i, nombre] of puertos.entries()) {
      const h = y - 25 * (1 + (cambio ? 8 - i : i));
      if (!(falla === 'falta' && cambio && i === 4)) b += cm(10, h, falla === 'repetido' && !i ? puertos[1] : nombre);
      // Orden inverso y distinto orden de filas en la segunda tabla.
      for (let j = 6; j >= 0; j--) {
        const raro = i === 1 && j === 2 && !cambio;
        const v = (cambio ? 0 : i) + (j + 1) / 10 + (raro && falla === 'cambio' ? .02 : 0) + (j === 0 && falla === 'alto' ? 31 : 0);
        b += cm(x(j) + (raro && falla === 'columna' ? 50 : 2), h + 1, raro && falla === 'valor' ? 'NaN' : v.toFixed(2));
      }
    }
  }
  return pdf(a, b);
}
const dmh = { message: 'DMH: PDF con formato distinto' }, sg = { message: 'Salto Grande: formato distinto' };
const pron = await leerBoletin(boletin(), em);
assert.deepEqual(Object.keys(pron).sort(), ['alberdi', 'asuncion', 'concepcion', 'pilar', 'villeta']);
assert.deepEqual(pron.alberdi[2], ['2026-01-01', 3.3, null, null]);
assert.deepEqual(pron.asuncion[6], ['2026-01-05', 7.7, 7.5, 7.9]);
for (const f of ['fecha', 'final', 'rango', 'día', 'falta', 'repetido', 'resumen', 'cambio', 'columna', 'valor', 'alto']) await assert.rejects(leerBoletin(boletin(f), em), dmh, f);
await assert.rejects(leerBoletin(boletin(), '2025-12-30'), dmh);

const now = new Date('2025-12-31T18:30:00Z');
const cotas = 'Las cotas máximas en los puertos de Salto y Concordia no superarán los valores de 9,35 y 8.25 metros, respectivamente.';
function comunicado({ fecha = '31/12/2025', titulo = 'COMUNICADO', periodo = '11:20 de mañana', frase = cotas, q = 'variará entre 12.300 y 9.700', tabla = true } = {}) {
  let t = td(70, 800, titulo + ' FECHA: ' + fecha);
  if (tabla) t += td(10, 750, 'Aporte últimas 24hs (m³/s)') + td(430, 750, '10.225') + td(10, 730, 'Evacuado a la hora 07:00 (m³/s)') +
    td(430, 729.8, '9800') + td(10, 710, 'Nivel del embalse hora 07:00 (m)') + td(430, 710, '33.20');
  t += td(20, 670, 'Hasta la hora ' + periodo + ', el caudal medio') + td(20, 655, 'diario evacuado ' + q + ' m³/s.');
  t += td(20, 590, 'El nivel del embalse tenderá a 32,90 m.');
  const j = frase.indexOf(' no ');
  if (tabla === 'inválida') t = t.replace('10.225', '99').replace('9800', '81.000').replace('33.20', '24.99').replace('32,90', '40,10');
  return pdf(t + td(20, 620, frase.slice(j)) + td(20, 635, frase.slice(0, j)));
}
const leer = o => leerComunicado(comunicado(o), now);
const esperado = { at: '2025-12-31', hasta: '2026-01-01T11:20:00-03:00', concordia: 8.25, salto: 9.35, q: [9700, 12300], sale: 9800, entra: 10225, lago: 33.2, lagoA: 32.9 };
assert.deepEqual(await leer(), esperado);
assert.deepEqual(await leer({ periodo: '09:30 de hoy', tabla: false, frase: '', q: 'sin datos' }),
  { ...esperado, hasta: '2025-12-31T09:30:00-03:00', concordia: null, salto: null, q: null, entra: null, sale: null, lago: null });
assert.deepEqual(await leer({ frase: cotas.replace('máximas', 'mínimas'), q: 'será de 12000' }), { ...esperado, concordia: null, salto: null, q: [12000, 12000] });
assert.deepEqual((await leer({ q: 'no superará los 9.999' })).q, [null, 9999]);
assert.equal((await leer({ q: 'no superará los 80.001' })).q, null);
assert.deepEqual(await leer({ frase: cotas.replace('8.25', '26'), q: 'será de 80.001' }), { ...esperado, concordia: null, q: null });
assert.deepEqual(await leer({ tabla: 'inválida', frase: cotas.replace('9,35', '-1') }), { ...esperado, salto: null, sale: null, entra: null, lago: null, lagoA: null });
await assert.rejects(leerComunicado(comunicado(), new Date('2025-12-31T02:59:59Z')), sg);
await assert.rejects(leerComunicado(comunicado({ fecha: '31/11/2025' }), new Date('2025-12-02T15:00:00Z')), sg);
for (const o of [{ titulo: 'Aviso' }, { fecha: '01/01/2026' }, { fecha: '25/12/2025' }, { fecha: '31/11/2025' }, { periodo: '16:10 del viernes' }, { periodo: '23:60 de hoy' }]) await assert.rejects(leer(o), sg);

for (const bytes of [bin('basura'), comunicado().subarray(0, -5), Buffer.concat([comunicado(), Buffer.alloc(400001)]), pdf(' '.repeat(2000000))]) {
  await assert.rejects(leerBoletin(bytes, em), dmh);
  await assert.rejects(leerComunicado(bytes, now), sg);
}
{
  const u = 'https://www.saltogrande.org/docs/hidrologia/Comunicado.pdf', st = {};
  const recoger = r => saltogrande({ now: () => now, signal: ms => { assert.equal(ms, 20000); return AbortSignal.timeout(ms); },
    fetch: async (url, o) => { assert.equal(url, u + '?h=' + +now, 'cada vez, una dirección nueva: sin copias viejas'); assert.equal(o.cache, 'no-store'); assert.ok(o.headers['user-agent'] && o.signal); return r; } }, st);
  await recoger(new Response(comunicado()));
  await recoger(new Response(comunicado({ fecha: '30/12/2025' })));
  let cancelado = false;
  const infinito = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(8192)); }, cancel() { cancelado = true; } });
  for (const r of [new Response(comunicado(), { status: 206 }), new Response('error'), new Response(infinito)]) await assert.rejects(recoger(r));
  assert.ok(cancelado);
  assert.deepEqual(st.sg, { ...esperado, u });
}

const tiempos = [];
async function medir(nombre, leer) {
  // En Windows el contador puede avanzar de a 15,6 ms. Medir en tandas para que no dé cero.
  const n = process.platform === 'win32' ? 100 : 1;
  for (let i = 0; i < 5; i++) await leer();
  let mejor = Infinity;
  for (let i = 0; i < 5; i++) {
    const t = process.cpuUsage();
    for (let j = 0; j < n; j++) await leer();
    const { user, system } = process.cpuUsage(t);
    mejor = Math.min(mejor, (user + system) / n / 1000);
  }
  tiempos.push(nombre + ' ' + mejor.toFixed(2) + ' ms de CPU');
}
if (existsSync('.raw/b28.pdf')) {
  const b = readFileSync('.raw/b28.pdf'), leer = () => leerBoletin(b, '2026-12-28'), p = await leer();
  assert.deepEqual(p.asuncion.map(a => a[1]), [9.28, 9.33, 9.37, 9.40, 9.43, 9.46, 9.48]);
  for (const [k, v, lo, hi] of [['asuncion', 9.48, 9.10, 9.86], ['pilar', 10, 9.65, 10.34], ['alberdi', 11.16, 10.82, 11.51], ['concepcion', 8.88, 8.39, 9.36]]) {
    assert.deepEqual(p[k][6], ['2027-01-04', v, lo, hi]);
    assert.ok(p[k].slice(0, 6).every(a => a[2] === null && a[3] === null));
  }
  await medir('DMH', leer);
}
if (existsSync('.raw/Comunicado.pdf')) {
  const b = readFileSync('.raw/Comunicado.pdf'), t = new Date('2026-12-30T18:00:00Z'), leer = () => leerComunicado(b, t);
  assert.deepEqual(await leer(), { at: '2026-12-30', hasta: '2026-12-31T15:00:00-03:00', concordia: 12.5, salto: 12.8, q: [16500, 18500], sale: 16507, entra: 14924, lago: 34.4, lagoA: 34.8 });
  await medir('Salto Grande', leer);
}
console.log(['PDF bien', ...tiempos].join(' · '));
