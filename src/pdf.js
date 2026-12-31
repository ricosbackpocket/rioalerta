// Solo los flujos de página de matplotlib y TCPDF. Los índices en latin1 coinciden con los bytes del PDF.
const latin = new TextDecoder('latin1'), utf = new TextDecoder('utf-16be', { fatal: true });
const ansi = latin.decode(Uint8Array.from({ length: 32 }, (_, i) => 128 + i));
function mal() { throw Error('PDF incompleto o fuera de límites'); }

async function inflar(datos) {
  const d = new DecompressionStream('deflate'), w = d.writable.getWriter(), r = d.readable.getReader();
  // Entregar de a poco también la entrada: un solo bloque puede expandirse mil veces.
  async function enviar() {
    for (let i = 0; i < datos.length; i += 8192) await w.write(datos.subarray(i, i + 8192));
    await w.close();
  }
  const envio = enviar().catch(() => false);
  let s = '';
  for (;;) {
    const { done, value } = await r.read();
    if (done) {
      if (await envio === false) mal();
      return s;
    }
    if (s.length + value.length > 300000) { await r.cancel(); mal(); }
    s += latin.decode(value);
  }
}

const escapes = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
function literal(s) {
  if (s.length > 8192) mal();
  if (s.includes('\\')) s = s.replace(/\\([0-7]{1,3}|\r\n|[\s\S])/g, (_, c) => {
    if (c[0] === '\r' || c === '\n') return '';
    if (c[0] < '0' || c[0] > '7') return escapes[c] ?? c;
    const n = parseInt(c, 8) & 255;
    return ansi[n - 128] ?? String.fromCharCode(n);
  });
  if (s[0] !== '\0' && !s.startsWith('þÿ')) return s;
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) > 255 ? 128 + ansi.indexOf(s[i]) : s.charCodeAt(i);
  return utf.decode(bytes);
}

// Tomar solo los operandos del operador que interesa, sin recorrer las instrucciones de dibujo.
function numeros(t, fin, n) {
  const a = Array(n);
  while (n) {
    const tope = fin - 128;
    while (fin && fin > tope && t.charCodeAt(fin - 1) <= 32) fin--;
    let i = fin;
    while (i && t.charCodeAt(i - 1) > 32 && fin - i <= 24) i--;
    if (i === fin || fin - i > 24) mal();
    a[--n] = +t.slice(i, fin);
    if (!Number.isFinite(a[n])) mal();
    fin = i;
  }
  return a;
}
const unidad = [1, 0, 0, 1, 0, 0];
function aplicar([a,b,c,d,x,y], [e,f,g,h,u,v]) {
  return [a*e+c*f, b*e+d*f, a*g+c*h, b*g+d*h, x+a*u+c*v, y+b*u+d*v];
}
export function pagina(t) {
  // Caso más frecuente de matplotlib: una celda completa, sin escapes ni ajustes entre letras.
  // Solo se intenta en la posición de q. Si no coincide, se leen los operadores por separado.
  const celda = /\s+1 0 -?0 1 ([-.\d]{1,24}) ([-.\d]{1,24}) cm\s+BT\s+\/F\d+ [.\d]+ Tf\s+0 0 Td\s+\[ ?\(([^()\\\0]{1,64})\) ?\] TJ\s+ET\s+Q\b/y;
  const ops = /\b(?:BT|ET|Td|Tm|TJ|Tj|cm|q|Q)\b|\(|%[^\r\n]*/g, par = /[()]|\\[\s\S]/g;
  const pila = [], lista = [];
  let matriz = unidad, linea, s = '', m, pasos = 0;
  while ((m = ops.exec(t))) {
    if (++pasos > 16000) mal();
    const op = m[0];
    if (op === '(') {
      par.lastIndex = ops.lastIndex;
      let p, nivel = 1;
      do {
        p = par.exec(t);
        if (!p || ++pasos > 16000) mal();
        if (p[0] === '(') nivel++;
        if (p[0] === ')') nivel--;
      } while (nivel);
      if (linea) s += literal(t.slice(ops.lastIndex, p.index));
      ops.lastIndex = par.lastIndex;
    } else if (op === 'BT') {
      if (linea) mal();
      linea = unidad;
    } else if (op === 'ET') {
      if (s) mal();
      linea = null;
    } else if (op === 'q') {
      celda.lastIndex = ops.lastIndex;
      const c = matriz === unidad && !linea && celda.exec(t);
      if (!c) pila.push(matriz);
      else {
        const x = +c[1], y = +c[2];
        if (!Number.isFinite(x + y) || lista.length >= 2000) mal();
        lista.push({ x, y, s: literal(c[3]) });
        ops.lastIndex = celda.lastIndex;
      }
    } else if (op === 'Q') matriz = pila.pop() ?? unidad;
    else if (op === 'cm') matriz = aplicar(matriz, numeros(t, m.index, 6));
    else if (linea && op === 'Tm') linea = numeros(t, m.index, 6);
    else if (linea && op === 'Td') {
      const [u,v] = numeros(t, m.index, 2);
      linea = aplicar(linea, [1,0,0,1,u,v]);
    } else if (linea && (op === 'TJ' || op === 'Tj')) {
      const [,,,,x,y] = aplicar(matriz, linea);
      if (!Number.isFinite(x) || !Number.isFinite(y) || lista.length >= 2000) mal();
      if (s) lista.push({ x, y, s });
      s = '';
    }
  }
  if (linea) mal();
  return lista;
}

export async function textos(bytes, { min = 1500, max = 12 } = {}) {
  if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes);
  if (!(bytes instanceof Uint8Array) || bytes.length > 400000 || !Number.isInteger(max) || max > 32) mal();
  // Los dos informes ponen las páginas al principio, antes de las imágenes y las fuentes.
  let pdf = latin.decode(bytes.subarray(0, 16384));
  if (!pdf.startsWith('%PDF-') || !latin.decode(bytes.subarray(-64)).trimEnd().endsWith('%%EOF')) mal();
  function buscar(marca, desde) {
    const i = pdf.indexOf(marca, desde);
    if (pdf.length === bytes.length || i >= 0 && i + marca.length + 2 <= pdf.length) return i;
    pdf += latin.decode(bytes.subarray(pdf.length));
    return pdf.indexOf(marca, desde);
  }
  const flujos = [];
  let pos = 0, vistos = 0;
  while (max > 0) {
    const k = buscar('stream', pos);
    if (k < 0) break;
    if (++vistos > 1000) mal();
    const antes = pdf.slice(Math.max(pos, k - 2048), k).trimEnd();
    if (!antes.endsWith('>>')) { pos = k + 6; continue; }
    const dic = antes.slice(antes.lastIndexOf(' obj') + 1);
    if (!dic.includes('<<')) mal();
    let i = k + 6;
    if (pdf[i] === '\r') i++;
    if (pdf[i] !== '\n') mal();
    i++;
    const largo = /\/Length\s+(\d+)(\s+\d+\s+R)?/.exec(dic);
    const fin = largo && !largo[2] ? i + Number(largo[1]) : null;
    const j = buscar('endstream', fin ?? i);
    if (j < 0) mal();
    pos = j + 9;
    if (fin != null && (j - fin > 2 || pdf.slice(fin, j).trim())) mal();
    // matplotlib guarda la longitud en otro objeto. Descontar solo el salto que separa endstream.
    let hasta = fin ?? j;
    if (fin == null && pdf[j - 1] === '\n') {
      hasta--;
      if (pdf[k + 6] === '\r' && pdf[j - 2] === '\r') hasta--;
    }
    if (hasta - i < min || !/\/FlateDecode\b/.test(dic) || /\/(?:Image|ObjStm|XRef|Font\w*|Length1|Metadata|Type1C|CIDFontType0C|OpenType)\b/.test(dic)) continue;
    max--;
    flujos.push(bytes.subarray(i, hasta));
  }
  // A lo sumo dos descompresores activos, sin perder el orden de las páginas.
  const paginas = [];
  for (let i = 0; i < flujos.length; i += 2) {
    const par = await Promise.all(flujos.slice(i, i + 2).map(inflar));
    for (const t of par) {
      const lista = pagina(t);
      if (lista.length) paginas.push(lista);
    }
  }
  return paginas;
}
