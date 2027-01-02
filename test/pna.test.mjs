// Lectura directa de Prefectura (src/pna.js, src/tls12.js) y cómo se junta con la de RíoAlert (levels en src/collect.js). Todo inventado y sin internet.
import assert from 'node:assert/strict';
import test from 'node:test';
import net from 'node:net';
import tls from 'node:tls';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { pedir, sha256 } from '../src/tls12.js';
import { aceptar, leerTabla, tabla, HOST, HUELLA } from '../src/pna.js';
import { emptyState, historyKey, puerto, run } from '../src/collect.js';
import { makeIO } from '../src/worker.js';
import { changes, corregido, levelText } from '../src/telegram.js';
import { REGIONS, BY_SLUG } from '../config/regions.js';
import { limiteSalto } from '../config/medidores.js';

// Un certificado propio, armado a mano para no guardar una clave en el repositorio. Está vencido desde 2021.
const der = (t, ...b) => { const c = Buffer.concat(b), n = c.length; return Buffer.concat([Buffer.from(n < 128 ? [t, n] : n < 256 ? [t, 0x81, n] : [t, 0x82, n >> 8, n & 255]), c]); };
function certificado() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), alg = der(0x30, Buffer.from('06092a864886f70d01010b0500', 'hex')), nombre = der(0x30, der(0x31, der(0x30, Buffer.from('0603550403', 'hex'), der(0x0c, Buffer.from('prueba.test')))));
  const tbs = der(0x30, der(0xa0, Buffer.from('020102', 'hex')), der(2, Buffer.from([7])), alg, nombre, der(0x30, der(0x17, Buffer.from('200101000000Z')), der(0x17, Buffer.from('210101000000Z'))), nombre, publicKey.export({ type: 'spki', format: 'der' }));
  const x = der(0x30, tbs, alg, der(3, Buffer.from([0]), createSign('sha256').update(tbs).sign(privateKey)));
  return { x, key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: '-----BEGIN CERTIFICATE-----\n' + x.toString('base64').replace(/.{64}/g, '$&\n') + '\n-----END CERTIFICATE-----\n' };
}
const C = certificado(), OTRO = certificado();
async function servidor(cuerpo, fn, op = {}) {
  const pedidos = [], abiertas = [], s = tls.createServer({ key: C.key, cert: C.cert, maxVersion: 'TLSv1.2', ...op }, c => { c.on('error', () => {}); c.once('data', d => { pedidos.push(String(d)); c.end(cuerpo); }); });
  s.on('tlsClientError', () => {}); await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  // cambia(pedazo, n): para tocar lo que llega.
  const abrir = cambia => { const c = net.connect(s.address().port, '127.0.0.1'), q = [], w = []; abiertas.push(c); let n = 0; const da = d => w.length ? w.shift()(d) : q.push(d); c.on('data', d => { const u = new Uint8Array(d); da(cambia ? cambia(u, n++) : u); }); c.on('end', () => da(null)); c.on('error', () => da(null)); return { leer: () => q.length ? Promise.resolve(q.shift()) : new Promise(f => w.push(f)), escribir: b => new Promise(f => c.write(b, f)) }; };
  try { await fn(abrir, pedidos); } finally { for (const c of abiertas) c.destroy(); s.close(); }
}
// Junta todo lo que llega después del pedido y lo entrega de una vez, recortado: sin los últimos n bytes.
const corta = ({ leer, escribir }, n) => { let k = 0, listo = null; return { escribir: b => { k++; return escribir(b); }, leer: async () => { if (k < 5) return leer(); if (listo) return null; const l = []; for (let d; (d = await leer());) l.push(d); listo = new Uint8Array(Buffer.concat(l)); return listo.slice(0, listo.length - n); } }; };
// Cambia los registros del servidor antes de entregarlos: fn(tipo, datos, número) devuelve una lista de [tipo, datos].
function registros({ leer, escribir }, fn) { let b = Buffer.alloc(0), n = 0; return { escribir, leer: async () => { for (;;) { const o = []; while (b.length >= 5 && b.length >= 5 + b.readUInt16BE(3)) { const z = 5 + b.readUInt16BE(3); for (const [t, d] of fn(b[0], b.subarray(5, z), n++)) o.push(Buffer.from([t, 3, 3, d.length >> 8, d.length & 255]), d); b = b.subarray(z); } if (o.length) return new Uint8Array(Buffer.concat(o)); const d = await leer(); if (!d) return null; b = Buffer.concat([b, d]); } } }; }
const mismo = async x => assert.deepEqual(Buffer.from(x), C.x);

test('TLS: lee entera una página con el certificado vencido', async () => {
  const cuerpo = 'HTTP/1.0 200 OK\r\n\r\n' + '<tr>Ñandubay, 3,21 m '.repeat(6000);
  await servidor(cuerpo, async (abrir, pedidos) => {
    assert.equal(await pedir(abrir(), 'prueba.test', '/alturas/', mismo), cuerpo);
    assert.match(pedidos[0], /^GET \/alturas\/ HTTP\/1\.0\r\nHost: prueba\.test\r\n/);
    // Los datos pueden llegar de a un byte.
    await servidor('HTTP/1.0 200 OK\r\n\r\ncorto', async a => { const io = a(); let r = new Uint8Array(); assert.equal(await pedir({ escribir: io.escribir, leer: async () => { if (!r.length) r = await io.leer() || r; const b = r.slice(0, 1); r = r.slice(1); return b.length ? b : null; } }, 'prueba.test', '/', mismo), 'HTTP/1.0 200 OK\r\n\r\ncorto'); });
  });
});
test('TLS: no acepta otro certificado, otra clave ni datos alterados', async () => {
  await servidor('HTTP/1.0 200 OK\r\n\r\n' + 'x'.repeat(40000), async (abrir, pedidos) => {
    await assert.rejects(pedir(abrir(), HOST, '/', aceptar), /no es el conocido/);
    // Alguien en el medio que muestra el certificado bueno pero no tiene su clave.
    await assert.rejects(pedir(abrir((u, n) => { if (!n) { const b = Buffer.from(u), i = b.indexOf(C.x.subarray(0, 300)); assert(i > 0 && C.x.length === OTRO.x.length); b.set(OTRO.x, i); return new Uint8Array(b); } return u; }), 'prueba.test', '/', async x => assert.deepEqual(Buffer.from(x), OTRO.x)), /no tiene la clave/);
    assert.equal(pedidos.length, 0, 'nada se pide antes de saber quién contesta');
    let total = 0; await assert.rejects(pedir(abrir(u => { total += u.length; if (total > 20000) u[u.length >> 1] ^= 1; return u; }), 'prueba.test', '/', mismo));
    await assert.rejects(pedir(abrir((u, n) => n ? null : u), 'prueba.test', '/', mismo), /cortó/);
  });
  await servidor('', async abrir => { await assert.rejects(pedir(abrir(), 'prueba.test', '/', mismo), /TLS/); }, { ciphers: 'ECDHE-RSA-AES256-GCM-SHA384' });
  assert.match(HUELLA, /^[0-9a-f]{64}$/); assert.notEqual(Buffer.from(await sha256(C.x)).toString('hex'), HUELLA);
});

const celda = (k, v) => `<td data-label="${k}" class="x">${v}</td>\n`, renglon = (p, v, at, pv = '-', pat = '-', a = '-', e = '-') => `<tr class="" >\n<th data-label="Puerto:">${p}</th>\n${celda('Río:', 'PARANA')}${celda('Ultimo Registro:', v)}${celda('Variacion', '0.00')}${celda('Periodo', '6')}${celda('Fecha Hora:', `<b>${at}</b>`)}${celda('Estado:', 'CRECE')}<td><img src="img/igual.svg" /></td>\n${celda('Registro Anterior:', pv)}${celda('Fecha Anterior:', pat)}${celda('Alerta:', a)}${celda('Evacuación:', e)}<td><a href="/alturas/?id=8"></a></td></tr>\n`;
const pagina = l => '<html><table><tr><th>Puerto</th></tr>' + l.join('') + '</table></html>', relleno = Array.from({ length: 50 }, (_, i) => renglon('RELLENO ' + i, '1.00', '02/JAN/27 - 0000'));
test('TLS: una respuesta cortada no pasa por entera', async () => {
  const pedirla = io => pedir(io, 'prueba.test', '/', mismo), sin = 'HTTP/1.0 200 OK\r\n\r\n' + '<table></table>'.repeat(3000), CIERRE = 31; // el aviso de cierre ocupa 31 bytes
  await servidor(sin, async abrir => { assert.equal(await pedirla(corta(abrir(), 0)), sin); await assert.rejects(pedirla(corta(abrir(), CIERRE)), /incompleta/); await assert.rejects(pedirla(corta(abrir(), CIERRE + 40)), /a la mitad/); });
  await servidor(sin + '</html>\n', async abrir => { assert.equal(await pedirla(corta(abrir(), CIERRE)), sin + '</html>\n', 'llega hasta el final del documento'); });
  for (const [largo, bien] of [[6, true], ['\t6', true], [500, false], ['\t500', false], [2, false]]) await servidor('HTTP/1.0 200 OK\r\nX-Lugar: Paraná\r\nContent-Length: ' + largo + '\r\n\r\nñandú'.replace('ú', 'u'), async abrir => { bien ? assert.match(await pedirla(abrir()), /ñandu$/) : await assert.rejects(pedirla(abrir()), /incompleta/); });
  await servidor('HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n', async abrir => { await assert.rejects(pedirla(abrir()), /incompleta/); });
});
test('TLS: saludo partido, avisos y mensajes fuera de lugar', async () => {
  const cuerpo = 'HTTP/1.0 200 OK\r\n\r\nhola', va = (abrir, fn) => pedir(registros(abrir(), fn), 'prueba.test', '/', mismo), igual = (t, d) => [[t, d]];
  await servidor(cuerpo, async (abrir, pedidos) => {
    assert.equal(await va(abrir, igual), cuerpo);
    assert.equal(await va(abrir, (t, d, n) => t === 22 && n < 4 ? Array.from({ length: Math.ceil(d.length / 50) }, (_, i) => [22, d.subarray(i * 50, i * 50 + 50)]) : [[t, d]]), cuerpo, 'mensajes partidos en varios registros');
    assert.equal(await va(abrir, (t, d, n) => n ? [[t, d]] : [[21, Buffer.from([1, 112])], [t, d]]), cuerpo, 'un aviso no corta la lectura');
    const antes = pedidos.length;
    for (const [fn, re] of [
      [(t, d, n) => n ? [[t, d]] : [[21, Buffer.from([2, 40])], [t, d]], /alerta 40/], [(t, d) => t === 20 ? [[20, Buffer.from([2])]] : [[t, d]], /inesperado/], [(t, d) => t === 20 ? [[t, d], [t, d]] : [[t, d]], /./],
      [(t, d) => t === 20 ? [] : [[t, d]], /inesperado/], [(t, d, n) => n ? [[t, d]] : [[t, d], [t, d]], /inesperado/], [(t, d, n) => n ? [[t, d]] : [[22, Buffer.alloc(0)], [t, d]], /inesperado/], [(t, d, n) => n ? [[t, d]] : [[23, Buffer.from('HTTP')], [t, d]], /cortó/],
    ]) await assert.rejects(va(abrir, fn), re);
    assert.equal(pedidos.length, antes, 'nada se pide si el saludo no cierra');
  });
});
test('tabla: puertos, horas, umbrales y lo que no sirve', () => {
  const o = leerTabla(pagina([...relleno, renglon('PUERTO  UNO', '10.91', '02/JAN/27 - 0300', '10.90', '01/JAN/27 - 2100', '7.80', '8.30'), renglon('DOS', '-0.35', '31/DIC/26 - 1200'), renglon('SIN DATO', 'S/E', '02/JAN/27 - 0000'), renglon('SIN HORA', '2.00', '-'), renglon('RARO', '2.00', '40/JAN/27 - 0000'), renglon('REPETIDO', '1.00', '02/JAN/27 - 0000'), renglon('REPETIDO', '9.00', '02/JAN/27 - 0000'), renglon('HOMONIMO', 'S/E', '-'), renglon('HOMONIMO', '7.00', '02/JAN/27 - 0000'), renglon('FEBRERO', '7.00', '30/FEB/26 - 1500'), renglon('HORA', '7.00', '02/JAN/27 - 2561')]));
  assert.deepEqual(o['PUERTO UNO'], [10.91, '2027-01-02T03:00:00-03:00', 10.9, '2027-01-01T21:00:00-03:00', 7.8, 8.3]);
  assert.deepEqual(o.DOS, [-.35, '2026-12-31T12:00:00-03:00', null, null, null, null]);
  for (const k of ['SIN DATO', 'SIN HORA', 'RARO', 'REPETIDO', 'HOMONIMO', 'FEBRERO', 'HORA']) assert(!(k in o), k);
  assert.throws(() => leerTabla(pagina(relleno).replace('</table>', '')), /incompleta/); assert.throws(() => leerTabla(pagina(relleno.slice(0, 20))), /formato/); assert.throws(() => leerTabla(pagina(relleno.map(x => x.replace('1.00', '?')))), /formato/);
});
test('primero de la manera normal; el certificado vencido solo si Cloudflare lo rechaza', async () => {
  const no = () => assert.fail('no hacía falta'), r = (status, b = '') => async () => new Response(b, { status });
  const t = await tabla(r(200, pagina(relleno)), no); assert.equal(t.v, undefined); assert.equal(Object.keys(t.p).length, 50);
  await assert.rejects(tabla(r(500), no), /HTTP 500/); await assert.rejects(tabla(r(403), no), /HTTP 403/);
  for (const mal of [async () => ({ ok: false, status: 526 }), async () => { throw Error('certificate has expired'); }]) { let pedido; await assert.rejects(tabla(mal, (d, o) => { pedido = [d, o.secureTransport]; return { writable: new WritableStream(), readable: new ReadableStream({ start: c => c.close() }), close: async () => {} }; }), /cortó/);
  assert.deepEqual(pedido, [{ hostname: HOST, port: 443 }, 'off']); }
});

const Z = s => new Date(s).toISOString(), AR = REGIONS.filter(r => r.gauge), T0 = Date.parse('2027-01-02T04:30:00-03:00'), ISO = h => { const t = new Date(T0 - 108e5 - h * 36e5); t.setUTCMinutes(0); return t.toISOString().slice(0, 19) + '-03:00'; };
const ra = (h, v, r = h, estado = 'sin_respuesta') => ({ fuentes: [{ id: 'pna', actualizadoEn: ISO(r), estado }], datos: AR.map(z => ({ localidad: { id: z.gauge, niveles: { alerta: 7, evacuacion: 8 } }, estado: { ultima: { valor: v, medidoEn: ISO(h) }, variacionM: { h24: .1, h48: .2, h72: .3 }, estadoNiveles: null } })) });
const filas = (h, v, otra = {}) => ({ ...Object.fromEntries(AR.map(z => [puerto(z.gauge), [v, ISO(h), v - .01, ISO(h + 3), 1, 2]])), ...otra });
// Un minuto cualquiera; RíoAlert contesta j (null: no contesta) y Prefectura t.
async function correr(st, mem, j, t, min = 0) {
  let n = 0; const io = { now: () => new Date(T0 + min * 6e4), fetch: async () => ({ ok: j !== null, status: 503, json: async () => j }), prefectura: async () => { n++; if (!t) throw Error('no abre'); return t; } };
  assert.equal(await run('levels', io, st, mem), mem); return n;
}
test('los 32 puertos se llaman distinto en la tabla', () => {
  assert.equal(new Set(AR.map(z => puerto(z.gauge))).size, AR.length);
  for (const [g, p] of [['formosa_paraguay', 'FORMOSA'], ['iguazu_iguazu', 'IGUAZU'], ['san_javier', 'SAN JAVIER (SANTA FE)'], ['san_pedro_delta_parana', 'SAN PEDRO'], ['parana_parana', 'PARANA'], ['concepcion_del_uruguay_uruguay', 'CONCEPCION DEL URUGUAY'], ['gualeguaychu_gualeguaychu', 'GUALEGUAYCHU'], ['paso_de_la_patria_parana', 'PASO DE LA PATRIA'], ['la_paz', 'LA PAZ']]) assert.equal(puerto(g), p);
});
test('corte: entra la medición más nueva, con su procedencia, y al volver RíoAlert se va sola', async () => {
  const st = emptyState(), mem = {}, F = () => st.regions.formosa.lv; assert.equal(historyKey('levels'), 'alturas');
  // Al día: no se lee nada más y no hay aviso.
  assert.equal(await correr(st, mem, ra(1, 8.5, 0, 'ok'), { p: filas(0, 9) }), 0); assert(!('pna' in st) && !F().dir); assert.equal(F().st, 'evacuacion');
  // Dos horas sin datos pero RíoAlert dice que está bien: se espera. Tres, ya no.
  { const s = emptyState(), m = {}; assert.equal(await correr(s, m, ra(1, 8.5, 1, 'ok'), { p: filas(0, 9) }, 60), 0); assert(!('pna' in s)); assert.equal(await correr(s, m, ra(1, 8.5, 1, 'ok'), { p: filas(0, 9) }, 150), 1); assert(s.pna.d); }
  // Una hora y media sin datos: se lee, una vez cada 10 minutos.
  const j = ra(1, 8.5); assert.equal(await correr(st, mem, j, { p: filas(-1, 8.6, { FORMOSA: [8.6, ISO(-1), 8.5, ISO(1), 1, 2] }), v: 1 }, 90), 1);
  assert.deepEqual([F().v, F().at, F().dir, F().prev, F().a, F().e, F().st], [8.6, ISO(-1), 1, { v: 8.5, at: ISO(1) }, 7, 8, 'evacuacion'], 'valen los umbrales que ya usábamos');
  assert.deepEqual(st.pna, { r: Z(ISO(0)), d: new Date(T0 + 90 * 6e4).toISOString(), v: 1 }); assert.deepEqual(st.errors, {});
  assert.equal(await correr(st, mem, j, { p: filas(-1, 8.6), v: 1 }, 95), 0); assert.equal(F().v, 8.6, 'RíoAlert, atrasado, no la pisa'); assert.equal(st.pna.v, 1);
  // Si Prefectura corrige esa medición, vale lo que dice ahora.
  await correr(st, mem, j, { p: filas(-1, 8.65), v: 1 }, 100); assert.equal(F().v, 8.65); assert.deepEqual(F().prev, { v: 8.5, at: ISO(1) });
  await correr(st, mem, ra(-1, 8.6, 1), null, 105); assert.equal(F().v, 8.65);
  // RíoAlert volvió y trae la misma medición: queda como siempre.
  await correr(st, mem, ra(-1, 8.65, -2, 'ok'), null, 130); assert.deepEqual([F().v, F().dir, 'pna' in st], [8.65, undefined, false]);
});
test('corte: si tampoco abre Prefectura, queda lo último y se sabe desde cuándo', async () => {
  const st = emptyState(), mem = {}; await correr(st, mem, ra(1, 8.5), null, 90); assert.deepEqual(st.pna, { r: Z(ISO(1)) }); assert.equal(st.regions.formosa.lv.v, 8.5); assert.deepEqual(st.errors, {});
  await correr(st, mem, ra(1, 8.5), { p: filas(-1, 9) }, 100); assert.equal(st.regions.formosa.lv.dir, 2, 'abre de la manera normal'); assert.equal(st.pna.v, undefined);
  const d = st.pna.d; await correr(st, mem, ra(1, 8.5), null, 110); assert.equal(st.pna.d, d);
  await correr(st, mem, ra(1, 8.5), { p: { OTRA: [1, ISO(0)] } }, 120); assert.equal(st.pna.d, d, 'una tabla con otro formato no cuenta como lectura');
});
test('RíoAlert caído: a la hora se lee directo y no figura como error', async () => {
  const st = emptyState(), mem = {}; await correr(st, mem, ra(1, 8.5, 0, 'ok'), null); const visto = st.checked.levels;
  assert.equal(await correr(st, mem, null, { p: filas(0, 9) }, 20), 0); assert.match(st.errors.levels, /503/); assert.equal(st.checked.levels, visto);
  assert.equal(await correr(st, mem, null, { p: filas(0, 9) }, 70), 1); assert.deepEqual(st.errors, {}); assert.equal(st.regions.formosa.lv.v, 9);
  await correr(st, mem, null, null, 75); assert.deepEqual(st.errors, {}); await correr(st, mem, null, null, 140); assert.match(st.errors.levels, /503/);
});
test('cambio en 24 horas solo con una medición de esa hora; un salto se marca igual', async () => {
  const st = emptyState(), mem = {}, lv = z => st.regions[z].lv; await correr(st, mem, ra(1, 8.5, 0, 'ok'), null);
  // A 2 horas de la última: la de 24 horas antes está a menos de 3 horas y sirve.
  await correr(st, mem, ra(1, 8.5), { p: filas(-1, 8.6, { ITATI: [3.5, ISO(-1), 8.5, ISO(1), 7, 8] }) }, 90); assert.equal(lv('formosa').d24, .2); assert.equal(lv('itati').d24, -4.9); assert(!lv('itati').g, 'ya lo dice d24');
  // A 10 horas no hay ninguna de esa hora: no se inventa el cambio, pero el salto se avisa. Y sigue avisado en la medición siguiente.
  await correr(st, mem, ra(1, 8.5), { p: filas(-9, 8.7, { ITATI: [3.6, ISO(-9), 3.5, ISO(-1), 7, 8] }) }, 600); assert.equal(lv('formosa').d24, null); assert(!lv('formosa').g); assert.equal(lv('itati').d24, null); assert.equal(lv('itati').g, 1);
  assert(limiteSalto(BY_SLUG.itati) < 4.9); assert.match(levelText(BY_SLUG.itati, lv('itati')), /leído directo de su página\)\. ⚠️ El valor cambió de golpe/);
  assert.match(levelText(BY_SLUG.formosa, { ...lv('formosa'), dir: 1 }), /8,70 m, nivel de EVACUACIÓN\. Medido 02\/01 13:00, Prefectura Naval \(leído directo de su página, con el certificado vencido\)\.$/);
  // Al otro día ya hay con qué comparar. No se guardan más de 80 horas.
  await correr(st, mem, ra(1, 8.5), { p: filas(-33, 8.9) }, 2010); assert.equal(lv('formosa').d24, .2); for (let h = -36; h > -140; h -= 3) await correr(st, mem, ra(1, 8.5), { p: filas(h, 9) }, -h * 60 + 30);
  assert(mem.h.formosa.length <= 28 && mem.h.formosa.every(([m]) => m * 6e4 > T0 + 137 * 36e5 - 81 * 36e5)); assert(JSON.stringify(mem).length < 2e4);
});
const mensajes = (a, b, min) => changes(a, b, T0 + min * 6e4).list.filter(x => x.path === 'nivel' && x.of === 'itati');
test('un valor suelto que salta y vuelve no da un cambio falso al otro día', async () => {
  const st = emptyState(), mem = {}, j = ra(3, 8.6, 1); for (const d of j.datos) d.estado.variacionM = { h24: 0, h48: 0, h72: 0 }; for (const [h, v] of [[0, 8.6], [-3, 5.6], [-6, 8.6], [-24, 8.6], [-27, 8.61]]) { await correr(st, mem, j, { p: filas(h, v) }, -h * 60); const x = st.regions.itati.lv; assert.equal(x.v, v, 'se muestra siempre lo publicado'); if (v < 6) assert(x.g || x.d24 === -3); }
  const x = st.regions.itati.lv; assert(!x.g); assert(Math.abs(x.d24) < .2, String(x.d24));
});
test('recién publicado, sin memoria y con RíoAlert caído: se lee directo y el salto se ve', async () => {
  const st = emptyState(), mem = {}; for (const z of AR) st.regions[z.slug] = { lv: { v: 8, at: ISO(10), a: 7, e: 7.5, st: 'evacuacion' } };
  const antes = structuredClone(st); assert.equal(await correr(st, mem, null, { p: filas(0, 8.01, { ITATI: [4, ISO(0), 3.99, ISO(3), null, null] }) }, 0), 1); assert.deepEqual(st.errors, {});
  const x = st.regions.itati.lv; assert.deepEqual([x.v, x.g, x.d24, x.e, x.pub], [4, 1, null, 7.5, null]); assert(!st.regions.formosa.lv.g);
  // Los centímetros del mensaje son contra la medición anterior de la tabla, y un salto no se anuncia como una bajada común.
  const [m] = mensajes(antes, st, 0); assert.match(m.txt, /^⚠️ Río .* Subió 1 cm desde la medición anterior\.$/); assert.match(m.txt, /cambió de golpe/); assert.doesNotMatch(m.txt, /BAJÓ DE NIVEL/);
  // La misma medición vuelve por RíoAlert, escrita en otro huso y sin el cambio en 24 horas: sigue marcada y conserva la anterior.
  const j = ra(0, 8.01, -1, 'ok'), d = j.datos.find(d => d.localidad.id === BY_SLUG.itati.gauge); d.estado = { ultima: { valor: 4, medidoEn: Z(ISO(0)) } }; await correr(st, mem, j, null, 65);
  const y = st.regions.itati.lv; assert.deepEqual([y.g, y.dir, y.prev], [1, undefined, { v: 3.99, at: ISO(3) }]); assert(!('pna' in st));
});
test('RíoAlert dice «ok» sin traer nada nuevo: el corte sigue y Telegram no anuncia cambios que no hubo', async () => {
  const st = emptyState(), mem = {}, j = e => { const x = ra(2, 7, 2, e); for (const d of x.datos) d.localidad.niveles = { alerta: 6, evacuacion: 7.5 }; return x; };
  await correr(st, mem, j('sin_respuesta'), { p: filas(2, 8) }, 0); assert.equal(st.regions.itati.lv.st, 'evacuacion'); let a = structuredClone(st);
  for (const [e, min] of [['ok', 5], ['sin_respuesta', 10], ['ok', 15]]) { await correr(st, mem, j(e), { p: filas(2, 8) }, min); assert(st.pna.d); assert.deepEqual(mensajes(a, st, min), []); a = structuredClone(st); }
});
test('una respuesta rechazada no deja nada en la memoria', async () => {
  const st = emptyState(), mem = {}; await correr(st, mem, ra(1, 8.5, 0, 'ok'), null); const h = structuredClone(mem), j = ra(0, 1, -1, 'ok'); j.datos.length = 1;
  await correr(st, mem, j, null, 60); assert.match(st.errors.levels, /formato/); assert.deepEqual(mem, h);
  // Y si sigue así, a la hora se lee directo aunque RíoAlert diga que está al día.
  assert.equal(await correr(st, mem, j, { p: filas(0, 8.6) }, 120), 1); assert.deepEqual(st.errors, {}); assert.equal(st.regions.formosa.lv.v, 8.6);
});
test('sin la lista de fuentes se mira la medición más nueva; una hora de publicación del futuro no se guarda', async () => {
  const st = emptyState(), mem = {}, j = ra(1, 8.5); delete j.fuentes; j.origenGeneradoEn = '2027-06-01T00:00:00Z';
  assert.equal(await correr(st, mem, j, { p: filas(0, 9) }, 60), 0); assert(!('pna' in st)); assert.equal(st.regions.formosa.lv.pub, null);
  assert.equal(await correr(st, mem, j, { p: filas(0, 9) }, 600), 1); assert.equal(st.regions.formosa.lv.v, 9);
});
test('base vacía y RíoAlert caído: a la hora empieza la lectura directa y no se interrumpe', async () => {
  const st = emptyState(), mem = {}, t = { p: filas(0, 9) }; assert.equal(await correr(st, mem, null, t, 0), 0); assert.match(st.errors.levels, /503/);
  assert.equal(await correr(st, mem, null, t, 60), 1); assert.deepEqual(st.errors, {}); await correr(st, mem, null, t, 65); assert.deepEqual(st.errors, {}); assert(st.pna.d && st.pna.r); assert.equal(await correr(st, mem, null, t, 70), 1); assert.deepEqual(st.errors, {});
});
test('un salto sigue marcado mientras no haya con qué comparar', async () => {
  const st = emptyState(), mem = {}, j = ra(6, 8, 6); for (const d of j.datos) delete d.estado.variacionM; const ve = [];
  for (const [h, v] of [[0, 4], [-3, 4.01], [-6, 4.02], [-9, 8.01], [-12, 8]]) { await correr(st, mem, j, { p: filas(h, v) }, -h * 60); ve.push(st.regions.itati.lv.g ?? 0); } assert.deepEqual(ve, [1, 1, 1, 0, 0]);
  // También si la siguiente llega por RíoAlert sin el cambio en 24 horas.
  const s = emptyState(), m = {}; await correr(s, m, j, { p: filas(0, 4) }, 0); const k = ra(-3, 4.01, -3, 'ok'); for (const d of k.datos) delete d.estado.variacionM; await correr(s, m, k, null, 185); const x = s.regions.itati.lv; assert.deepEqual([x.v, x.dir, x.d24, x.g], [4.01, undefined, null, 1]);
  // Si la anterior es de hace más de dos días, no es un salto.
  const s2 = emptyState(), lejos = ra(60, 4, 0, 'ok'); for (const d of lejos.datos) delete d.estado.variacionM; await correr(s2, {}, lejos, null); const c = ra(0, 8, 0, 'ok'); for (const d of c.datos) delete d.estado.variacionM; await correr(s2, {}, c, null, 5); assert(!s2.regions.itati.lv.g);
});
test('a una medición que llegó sin umbrales se le suman los de la tabla', async () => {
  const st = emptyState(), j = ra(1, 8.1); for (const d of j.datos) delete d.localidad.niveles; await correr(st, {}, j, { p: Object.fromEntries(AR.map(z => [puerto(z.gauge), [8.1, ISO(1), 8, ISO(4), 7, 8]])) }, 90);
  const x = st.regions.formosa.lv; assert.deepEqual([x.a, x.e, x.st, x.dir], [7, 8, 'evacuacion', undefined]);
  // Y la anterior, si no estaba: así se ve que saltó.
  { const s = emptyState(), m = {}, k = ra(1, 4); for (const d of k.datos) delete d.estado.variacionM; await correr(s, m, k, { p: Object.fromEntries(AR.map(z => [puerto(z.gauge), [4, ISO(1), 8, ISO(4), 7, 8]])) }, 90); const y = s.regions.itati.lv; assert.deepEqual([y.v, y.prev, y.g, y.dir, y.st], [4, { v: 8, at: ISO(4) }, 1, undefined, 'bajo_alerta']);
    await correr(s, m, k, { p: filas(-2, 4.01) }, 180); const z = s.regions.itati.lv; assert.deepEqual([z.v, z.d24, z.g], [4.01, null, 1], 'y en la siguiente sigue marcado'); }
  // Uno solo que falte también, sin pisar el otro.
  const s = emptyState(); for (const d of j.datos) d.localidad.niveles = { alerta: 7.5, evacuacion: null }; await correr(s, {}, j, { p: Object.fromEntries(AR.map(z => [puerto(z.gauge), [8.1, ISO(1), 8, ISO(4), 7, 8]])) }, 90); const y = s.regions.formosa.lv; assert.deepEqual([y.a, y.e, y.st], [7.5, 8, 'evacuacion']);
});
test('sin fecha de la fuente cuentan solo las mediciones que sirven', async () => {
  const con = async cambia => { const st = emptyState(), j = ra(9, 8.5); cambia(j); await correr(st, {}, j, null, 60); return 'pna' in st; };
  assert.equal(await con(j => { delete j.fuentes; j.datos[3].estado.ultima = { valor: null, medidoEn: ISO(0) }; }), true, 'una sin valor no cuenta');
  assert.equal(await con(j => { delete j.fuentes; j.datos.push({ localidad: { id: 'otro' }, estado: { ultima: { valor: 1, medidoEn: ISO(0) } } }); }), true, 'ni la de un puerto ajeno');
  assert.equal(await con(j => { delete j.fuentes[0].actualizadoEn; for (const d of j.datos) d.estado.ultima.medidoEn = ISO(0); }), false, 'si falta la fecha, valen las mediciones');
});
test('RíoAlert vuelve y compara con el valor suelto: la cuenta se rehace', async () => {
  const st = emptyState(), mem = {}, j = ra(3, 8.7, 1); for (const [h, v] of [[0, 8.7], [-3, 5.7], [-6, 8.72]]) await correr(st, mem, j, { p: filas(h, v) }, -h * 60);
  const k = ra(-27, 8.75, -27, 'ok'); for (const d of k.datos) d.estado.variacionM = { h24: 3.05, h48: .1, h72: null }; await correr(st, mem, k, null, 1625); const x = st.regions.itati.lv; assert.equal(x.dir, undefined); assert(Math.abs(x.d24) < .1, String(x.d24)); assert.equal(x.d48, .1);
  for (const d of k.datos) d.estado.variacionM.h24 = .4; await correr(st, mem, k, null, 1630); assert.equal(st.regions.itati.lv.d24, .4, 'si no comparó con ese, queda lo que dice');
});
test('Telegram: pasar el nivel de evacuación se avisa aunque no haya nivel de alerta, y un salto no lleva el verde', () => {
  const lv = (v, h, mas) => ({ regions: { formosa: { lv: { v, at: ISO(h), a: null, e: 8, st: v >= 8 ? 'evacuacion' : null, ...mas } } } }), dice = (a, b) => changes(a, b, T0).list.filter(x => x.path === 'nivel')[0];
  const sube = dice(lv(7.9, 3), lv(8.1, 0)); assert.match(sube.txt, /^🔴 SUBIÓ DE NIVEL/); assert.equal(sube.pri, 3); assert.match(dice(lv(8.1, 3), lv(7.9, 0)).txt, /^🟢 BAJÓ DE NIVEL/); assert.match(dice(lv(7.8, 3), lv(7.9, 0)).txt, /^🌊/);
  // Publicar un nivel de alerta que faltaba no es una bajada.
  assert.equal(dice(lv(6.5, 3), lv(6.5, 3, { a: 7, st: 'bajo_alerta' })), undefined); assert.match(dice(lv(6.5, 3), lv(6.6, 0, { a: 7, st: 'bajo_alerta' })).txt, /^🌊/);
  const u = { a: 6.8, e: 7.5 }, baja = dice({ regions: { itati: { lv: { v: 6.9, at: ISO(6), ...u, st: 'alerta' } } } }, { regions: { itati: { lv: { v: 6.7, at: ISO(3), ...u, st: 'bajo_alerta' } } } }); assert.match(baja.txt, /^🟢/);
  assert.match(corregido(baja, { v: 3.6, at: ISO(0), ...u, st: 'bajo_alerta', g: 1 }).txt, /^⚠️ Río .*cambió de golpe/); assert.match(corregido(baja, { v: 6.6, at: ISO(0), ...u, st: 'bajo_alerta' }).txt, /^🟢/);
  // La misma medición, pero ahora se sabe que saltó.
  const igual = corregido(baja, { v: 6.7, at: ISO(3), ...u, st: 'bajo_alerta', d24: -4 }); assert.match(igual.txt, /^⚠️ Río .*cambió de golpe/); assert.doesNotMatch(igual.txt, /corrigió/); assert.equal(corregido(baja, { v: 6.7, at: ISO(3), ...u, st: 'bajo_alerta', d24: -.1 }), baja);
});
test('un solo umbral alcanza para decir el nivel', async () => {
  const st = emptyState(), j = ra(1, 8); for (const d of j.datos) d.localidad.niveles = { alerta: null, evacuacion: 7.5 }; await correr(st, {}, j, null); assert.equal(st.regions.formosa.lv.st, 'evacuacion');
  for (const d of j.datos) d.estado.ultima.valor = 7; await correr(st, {}, j, null); assert.equal(st.regions.formosa.lv.st, null, 'sin el de alerta no se sabe');
  for (const d of j.datos) { d.localidad.niveles = { alerta: 7, evacuacion: null }; d.estado.ultima.valor = 6.9; } const s = emptyState(); await correr(s, {}, j, null); assert.equal(s.regions.formosa.lv.st, 'bajo_alerta');
});
test('mediciones cada 5 minutos: la memoria no crece sin fin', async () => {
  const st = emptyState(), mem = {}, j = ra(0, 8); for (let k = 0; k < 1000; k++) { const t = new Date(T0 + k * 3e5).toISOString(); j.fuentes[0].actualizadoEn = t; for (const d of j.datos) d.estado.ultima = { valor: 8 + k / 1e3, medidoEn: t }; await correr(st, mem, j, null, k * 5); }
  assert(mem.h.formosa.length <= 82 && mem.h.formosa.length > 75, String(mem.h.formosa.length)); assert.equal(mem.h.formosa.at(-1)[1], 8.999); assert(JSON.stringify(mem).length < 5e4);
});
test('una fecha del futuro no entra', async () => { const st = emptyState(), mem = {}; await correr(st, mem, ra(1, 8.5), { p: filas(-9, 9) }, 90); assert.equal(st.regions.formosa.lv.v, 8.5); });
test('la llamada al otro Worker cuenta en el límite de consultas', async () => {
  const io = makeIO(new Date(T0), 1), por = { fetch: async (u, o) => { assert.equal(o.por, undefined); return Response.json({ u }); } };
  assert.deepEqual(await (await io.fetch('https://pna/', { por })).json(), { u: 'https://pna/' }); assert.equal(io.remaining(), 0); await assert.rejects(io.fetch('https://pna/', { por }), /límite/);
});
