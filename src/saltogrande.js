import { textos } from './pdf.js';

const url = 'https://www.saltogrande.org/docs/hidrologia/Comunicado.pdf', dia = 864e5, limite = 400000;
function mal() { throw Error('Salto Grande: formato distinto'); }
function caudal(s) {
  if (!/^(?:\d{1,5}|\d{1,2}\.\d{3})$/.test(s)) return null;
  const n = +s.replace('.', '');
  return n >= 100 && n <= 80000 ? n : null;
}
function nivel(s, min = 0, max = 25) {
  if (!/^\d{1,2}(?:[.,]\d{1,2})?$/.test(s)) return null;
  const n = +s.replace(',', '.');
  return n >= min && n <= max ? n : null;
}
const lago = s => nivel(s, 25, 40);

function lineas(p) {
  p = p.slice().sort((a, b) => b.y - a.y);
  const filas = [];
  for (let i = 0; i < p.length;) {
    let j = i + 1;
    while (j < p.length && p[i].y - p[j].y < 1) j++;
    const s = p.slice(i, j).sort((a, b) => a.x - b.x).map(o => o.s).join(' ').replace(/\s+/g, ' ').trim();
    if (s) filas.push(s.toLowerCase());
    i = j;
  }
  return filas;
}

export async function leerComunicado(bytes, ahora) {
  const [p] = await textos(bytes, { min: 0, max: 1 }).catch(mal);
  return interpretarComunicado(p, ahora);
}

export function interpretarComunicado(p, ahora) {
  if (!p) mal();
  const filas = lineas(p), s = filas.join(' ');
  const f = /\bcomunicado fecha ?: ?(\d\d)\/(\d\d)\/(\d{4})(?= |$)/.exec(s);
  const h = /\bhasta la hora ([01]\d|2[0-3]):([0-5]\d) de (mañana|hoy)(?=[,.]|$| el caudal | las cotas | el nivel )/.exec(s);
  if (!f || !h || f.index >= h.index || s.indexOf('comunicado fecha') !== s.lastIndexOf('comunicado fecha') ||
      s.indexOf('hasta la hora') !== s.lastIndexOf('hasta la hora')) mal();
  const at = f[3] + '-' + f[2] + '-' + f[1], t = Date.parse(at);
  if (!Number.isFinite(t) || !new Date(t).toISOString().startsWith(at) || !(t + 3 * 36e5 <= +ahora)) mal();
  const fin = new Date(t + (h[3] === 'hoy' ? 0 : dia)).toISOString().slice(0, 10);
  const hasta = fin + 'T' + h[1] + ':' + h[2] + ':00-03:00';
  if (!(Math.abs(Date.parse(hasta) - ahora) <= 3 * dia)) mal();

  const datos = { at, hasta, concordia: null, salto: null, q: null, sale: null, entra: null, lago: null, lagoA: null };
  for (const fila of filas) {
    const m = /^(aporte últimas 24 ?hs|evacuado a la hora \d\d:\d\d|nivel del embalse hora \d\d:\d\d) \((m³\/s|m)\) ([\d.,]{1,10})$/.exec(fila);
    if (!m) continue;
    if (m[1].startsWith('nivel')) datos.lago = m[2] === 'm' ? lago(m[3]) : null;
    else if (m[2] === 'm³/s') datos[m[1].startsWith('aporte') ? 'entra' : 'sale'] = caudal(m[3]);
  }
  const q = /\bel caudal medio diario evacuado (?:variará entre ([\d.]{1,9}) y|será de|(no superará los)) ([\d.]{1,9}) m³\/s\b/.exec(s);
  if (q) {
    const [, primero, tope, ultimo] = q, b = caudal(ultimo), a = primero ? caudal(primero) : b;
    if (a != null && b != null) datos.q = tope ? [null, b] : [Math.min(a, b), Math.max(a, b)];
  }
  const c = /\blas cotas máximas en los puertos de (concordia|salto) y (concordia|salto) no superarán los valores de (-?[\d.,]{1,8}) y (-?[\d.,]{1,8}) metros, respectivamente\b/.exec(s);
  if (c && c[1] !== c[2] && s.indexOf('las cotas máximas') === s.lastIndexOf('las cotas máximas')) {
    datos[c[1]] = nivel(c[3]);
    datos[c[2]] = nivel(c[4]);
  }
  const l = /\bel nivel del embalse tenderá a ([\d.,]{1,8}) m\b/.exec(s);
  if (l) datos.lagoA = lago(l[1]);
  return datos;
}

export async function saltogrande(io, st) {
  const signal = io.signal ? io.signal(20000) : AbortSignal.timeout(20000);
  // El archivo se llama igual todos los días y Cloudflare guarda los PDF: sin algo distinto en la dirección llegó el del día anterior.
  const r = await io.fetch(url + '?h=' + +io.now(), { headers: { 'user-agent': 'crecida-collector/0.1' }, cache: 'no-store', signal });
  if (r.status !== 200 || !r.body || +r.headers.get('content-length') > limite) {
    r.body?.cancel().catch(() => {});
    throw Error('Salto Grande: respuesta inválida (' + r.status + ')');
  }
  const lector = r.body.getReader(), bytes = new Uint8Array(limite);
  let n = 0, bloques = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    if (++bloques > 4096 || n + value.length > limite) { lector.cancel().catch(() => {}); mal(); }
    bytes.set(value, n);
    n += value.length;
  }
  const datos = await leerComunicado(bytes.subarray(0, n), io.now());
  if (!st.sg?.at || datos.at >= st.sg.at) st.sg = { ...datos, u: url };
}
