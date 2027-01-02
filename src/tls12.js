// Lectura de una página https cuando el certificado del servidor está vencido y fetch() la rechaza.
// Cloudflare no deja aceptar "el mismo certificado, pero vencido", así que el saludo TLS 1.2 se hace acá, sobre una conexión cruda y con WebCrypto.
// Un solo modo: ECDHE-RSA-AES128-GCM-SHA256 con P-256. Quien llama decide en `aceptar` si el certificado es el que espera. Además se comprueba que el servidor tenga
// la clave de ese certificado (firma del intercambio) y que nadie haya tocado el saludo (Finished); cada registro viene autenticado. Lo único que no se mira es la fecha.
const S = crypto.subtle, te = new TextEncoder(), de = (...b) => Uint8Array.of(...b), GCM = 'AES-GCM', FIRMA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, EC = { name: 'ECDH', namedCurve: 'P-256' };
const MAX = 2e6, MUCHOS = 4000, SALUDO = [2, 11, 12, 14]; // la página pesa unos 115 KB. SALUDO: ServerHello, Certificate, ServerKeyExchange y ServerHelloDone, una vez cada uno y en ese orden
const cat = (...a) => { const r = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { r.set(x, o); o += x.length; } return r; };
const n2 = n => de(n >> 8, n & 255), n3 = n => de(n >> 16, n >> 8 & 255, n & 255), v2 = b => cat(n2(b.length), b), l2 = (b, o) => b[o] << 8 | b[o + 1], l3 = (b, o) => b[o] << 16 | l2(b, o + 1);
export const sha256 = async b => new Uint8Array(await S.digest('SHA-256', b));
async function prf(secreto, etiqueta, semilla, largo) {
  const k = await S.importKey('raw', secreto, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), h = async b => new Uint8Array(await S.sign('HMAC', k, b)), s = cat(te.encode(etiqueta), semilla);
  let a = s, r = new Uint8Array(); while (r.length < largo) { a = await h(a); r = cat(r, await h(cat(a, s))); } return r.slice(0, largo);
}
// La clave pública de un certificado X.509: el séptimo campo (el sexto si no dice la versión).
function der(b, o) { let n = b[o + 1], c = o + 2; if (n & 128) { const k = n & 127; n = 0; for (let i = 0; i < k; i++) n = n * 256 + b[c++]; } return { c, fin: c + n }; }
function clave(x) { let p = der(x, der(x, 0).c).c; if (x[p] === 0xa0) p = der(x, p).fin; for (let i = 0; i < 5; i++) p = der(x, p).fin; return x.slice(p, der(x, p).fin); }

// leer() da el próximo pedazo (o null al cortarse); escribir(bytes) manda. aceptar(certificado en DER) tiene que lanzar un error si no es el esperado.
// Devuelve la respuesta HTTP en texto, y solo si llegó entera. No se manda nada propio antes de saber quién contesta: el pedido sale al final, cifrado.
export async function pedir({ leer, escribir }, host, ruta, aceptar) {
  let buf = new Uint8Array(), msgs = new Uint8Array(), cola = new Uint8Array(), nc = 0, ns = 0, total = 0, cuantos = 0, abrir = null;
  const registro = async () => {
    const hasta = async n => { while (buf.length < n) { const d = await leer(); if (!d?.length) return false; buf = cat(buf, d); } return true; };
    for (;;) {
      if (!await hasta(5)) { if (buf.length) throw new Error('TLS: se cortó a la mitad'); return null; }
      const t = buf[0], n = l2(buf, 3); if (l2(buf, 1) !== 0x303 || n > 18432) throw new Error('TLS: registro inesperado'); if (!await hasta(5 + n)) throw new Error('TLS: se cortó a la mitad');
      let d = buf.slice(5, 5 + n); buf = buf.slice(5 + n); if ((total += n) > MAX || ++cuantos > MUCHOS) throw new Error('TLS: respuesta demasiado larga');
      if (abrir) d = await abrir(t, d); if (d.length > 16384 || !d.length && t !== 23) throw new Error('TLS: registro inesperado');
      if (t === 21 && d[1] !== 0) { if (d[0] === 1) continue; throw new Error('TLS: alerta ' + d[1]); } // un aviso que no es de cierre no impide seguir
      return { t, d };
    }
  };
  // Un mensaje del saludo puede venir partido en varios registros, o varios en uno.
  const mensaje = () => { if (cola.length < 4 || cola.length < 4 + l3(cola, 1)) return null; const n = 4 + l3(cola, 1), m = cola.slice(0, n); cola = cola.slice(n); return m; };
  const arma = (t, b) => cat(de(t), n3(b.length), b), manda = (t, b) => escribir(cat(de(t, 3, 3), v2(b))), ext = (t, b) => cat(n2(t), v2(b));

  const cr = crypto.getRandomValues(new Uint8Array(32)), hola = arma(1, cat(de(3, 3), cr, de(0), v2(de(0xc0, 0x2f)), de(1, 0), v2(cat(
    ext(0, v2(cat(de(0), v2(te.encode(host))))), ext(10, v2(n2(23))), ext(11, de(1, 0)), ext(13, v2(de(4, 1))), ext(0xff01, de(0))))));
  msgs = hola; await manda(22, hola);
  let sr, cert, ske, fin = false, paso = 0;
  while (!fin) {
    const r = await registro(); if (r?.t !== 22) throw new Error('TLS: el servidor cortó el saludo'); cola = cat(cola, r.d);
    for (let m; (m = mensaje());) {
      if (m[0] === 0) continue; // el servidor pide saludar: ya lo estamos haciendo, y no cuenta
      const b = m.subarray(4); msgs = cat(msgs, m); if (m[0] !== SALUDO[paso++]) throw new Error('TLS: mensaje inesperado');
      if (m[0] === 2) { const p = 35 + b[34]; if (l2(b, 0) !== 0x303 || b[34] > 32 || l2(b, p) !== 0xc02f || b[p + 2] !== 0) throw new Error('TLS: versión o cifrado inesperado'); sr = b.slice(2, 34); }
      else if (m[0] === 11) cert = b.slice(6, 6 + l3(b, 3));
      else if (m[0] === 12) ske = b.slice();
      else { if (b.length || cola.length) throw new Error('TLS: mensaje inesperado'); fin = true; }
    }
  }
  await aceptar(cert);
  const q = 4 + ske[3]; if (ske[0] !== 3 || l2(ske, 1) !== 23 || ske[3] !== 65 || ske[4] !== 4 || l2(ske, q) !== 0x401 || ske.length !== q + 4 + l2(ske, q + 2)) throw new Error('TLS: intercambio inesperado');
  const publica = await S.importKey('spki', clave(cert), FIRMA, false, ['verify']);
  if (!await S.verify(FIRMA, publica, ske.slice(q + 4, q + 4 + l2(ske, q + 2)), cat(cr, sr, ske.subarray(0, q)))) throw new Error('TLS: el servidor no tiene la clave de su certificado');

  const par = await S.generateKey(EC, true, ['deriveBits']), suya = await S.importKey('raw', ske.slice(4, q), EC, false, []);
  const maestro = await prf(new Uint8Array(await S.deriveBits({ name: 'ECDH', public: suya }, par.privateKey, 256)), 'master secret', cat(cr, sr), 48), k = await prf(maestro, 'key expansion', cat(sr, cr), 40);
  const kc = await S.importKey('raw', k.slice(0, 16), GCM, false, ['encrypt']), ks = await S.importKey('raw', k.slice(16, 32), GCM, false, ['decrypt']);
  const orden = n => { const b = new Uint8Array(8); new DataView(b.buffer).setUint32(4, n); return b; }, datos = (n, t, l) => cat(orden(n), de(t, 3, 3), n2(l));
  const cifrar = async (t, b) => { const e = orden(nc), c = new Uint8Array(await S.encrypt({ name: GCM, iv: cat(k.slice(32, 36), e), additionalData: datos(nc++, t, b.length) }, kc, b)); return manda(t, cat(e, c)); };
  const descifrar = async (t, d) => { if (d.length < 24) throw new Error('TLS: registro corto'); return new Uint8Array(await S.decrypt({ name: GCM, iv: cat(k.slice(36, 40), d.subarray(0, 8)), additionalData: datos(ns++, t, d.length - 24) }, ks, d.subarray(8))); };

  const mia = new Uint8Array(await S.exportKey('raw', par.publicKey)), cke = arma(16, cat(de(mia.length), mia)); msgs = cat(msgs, cke);
  await manda(22, cke); await manda(20, de(1)); const listo = arma(20, await prf(maestro, 'client finished', await sha256(msgs), 12)); msgs = cat(msgs, listo); await cifrar(22, listo);
  for (let bien = false; !bien;) {
    // Primero, el cambio a cifrado, una sola vez; después, el cierre del saludo, que ya tiene que venir cifrado. Nada más.
    const r = await registro(); if (!r || r.t === 21) throw new Error('TLS: el servidor cortó el saludo');
    if (!abrir) { if (r.t !== 20 || r.d.length !== 1 || r.d[0] !== 1) throw new Error('TLS: registro inesperado'); abrir = descifrar; continue; }
    if (r.t !== 22) throw new Error('TLS: registro inesperado'); cola = cat(cola, r.d);
    for (let m; (m = mensaje());) {
      if (m[0] === 0) continue; const e = await prf(maestro, 'server finished', await sha256(msgs), 12);
      if (bien || m[0] !== 20 || m.length !== 16 || e.some((x, i) => x !== m[4 + i])) throw new Error('TLS: el saludo fue alterado'); bien = true;
    }
  }
  await cifrar(23, te.encode(`GET ${ruta} HTTP/1.0\r\nHost: ${host}\r\nUser-Agent: crecida-collector/0.1\r\nAccept: text/html\r\nConnection: close\r\n\r\n`));
  const partes = []; let r; while ((r = await registro()) && r.t !== 21) if (r.t === 23) partes.push(r.d); else if (r.t !== 22) throw new Error('TLS: registro inesperado');
  // Entera: tiene el largo que anunció o, si no lo dijo, el servidor cerró como corresponde o el documento llega hasta el final.
  const todo = cat(...partes), s = new TextDecoder().decode(todo), i = todo.findIndex((x, k) => x === 13 && todo[k + 1] === 10 && todo[k + 2] === 13 && todo[k + 3] === 10), cab = s.slice(0, Math.max(0, s.indexOf('\r\n\r\n'))), largo = /^content-length:[ \t]*(\d+)\s*$/im.exec(cab)?.[1];
  if (i < 0 || /^transfer-encoding:/im.test(cab) || (largo ? +largo !== todo.length - i - 4 : !r && !/<\/html>\s*$/i.test(s))) throw new Error('TLS: respuesta incompleta');
  return s;
}
