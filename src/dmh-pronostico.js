import { textos } from './pdf.js';

const puertos = ['Bahía Negra', 'Fuerte Olimpo', 'Vallemí', 'Concepción', 'Puerto Rosario', 'Asunción', 'Villeta', 'Alberdi', 'Pilar'];
export const elegidos = { concepcion: 'Concepción', asuncion: 'Asunción', villeta: 'Villeta', alberdi: 'Alberdi', pilar: 'Pilar' };
const arriba = (a, b) => b.y - a.y, izquierda = (a, b) => a.x - b.x;
const fecha = d => d.slice(8) + '/' + d.slice(5, 7);
const nivel = v => v >= -2 && v <= 30;
function exigir(ok) { if (!ok) throw Error('DMH: PDF con formato distinto'); }
function numero(s) {
  exigir(/^[+-]?\d{1,2}(?:\.\d{1,3})?$/.test(s));
  return +s;
}
function filas(nombres) {
  exigir(nombres.length === 9 && new Set(nombres.map(o => o.s)).size === 9);
  for (let i = 1; i < 9; i++) exigir(nombres[i - 1].y - nombres[i].y > 5);
  return nombres;
}

function resumen(p) {
  const actual = p.find(o => /^(Nivel actual|actual)$/i.test(o.s)), rango = p.find(o => /^Rango( \+7d)?$/.test(o.s));
  exigir(actual && rango && Math.abs(actual.y - rango.y) < 12);
  const mas = p.filter(o => o.s.endsWith('+7d') && Math.abs(o.y - actual.y) < 12).sort(izquierda);
  exigir(mas.length === 2 && Math.abs(mas[1].x - rango.x) < 12);
  const x = actual.x, z = mas[0].x, r = rango.x;
  exigir(z - x > 20 && r - z > 30);
  // Más abajo el gráfico vuelve a nombrar los puertos. La tabla tiene los nombres alineados a la izquierda.
  const nombres = p.filter(o => o.y < actual.y && o.x < x - 10 && puertos.includes(o.s)).sort(arriba);
  exigir(nombres.length >= 9);
  const datos = new Map();
  for (const o of filas(nombres.filter(a => Math.abs(a.x - nombres[0].x) < 10))) {
    const c = p.filter(a => Math.abs(a.y - o.y) <= 2 && a.x >= x - 10 && a.x <= r + 25).sort(izquierda);
    exigir(c.length === 4 && Math.abs(c[0].x - x) <= 10 && Math.abs(c[1].x - z) <= 10);
    exigir(c[2].x >= r - 23 && c[2].x <= r && c[2].x < c[3].x && c[3].x >= r);
    const [hoy, fin, lo, hi] = c.map(a => numero(a.s));
    exigir(nivel(hoy) && nivel(lo) && nivel(hi) && lo <= fin && fin <= hi);
    datos.set(o.s, { hoy, fin, lo, hi });
  }
  return datos;
}

// Cada tabla tiene su propia escala horizontal. Las fechas pueden estar al pie de las columnas.
function tabla(p, nombres, dias, fechas) {
  dias.sort(izquierda);
  for (let i = 0; i < 7; i++) {
    const d = dias[i], f = fecha(fechas[i]);
    exigir((d.s === f || d.s === '(' + f + ')') && Math.abs(d.y - dias[0].y) <= 2);
    if (i) exigir(d.x - dias[i - 1].x > 18);
  }
  const datos = new Map();
  for (const o of filas(nombres)) {
    exigir(o.x < dias[0].x - 9);
    const c = p.filter(a => Math.abs(a.y - o.y) <= 2 && a.x >= dias[0].x - 9 && a.x <= dias[6].x + 9).sort(izquierda);
    exigir(c.length === 7);
    datos.set(o.s, c.map((a, i) => {
      exigir(Math.abs(a.x - dias[i].x) <= 9);
      return numero(a.s);
    }));
  }
  return datos;
}

export async function leerBoletin(bytes, em) {
  const [a, b] = await textos(bytes, { min: 0, max: 2 }).catch(() => exigir(false));
  return interpretarBoletin(a, b, em);
}

export function interpretarBoletin(a, b, em) {
  const t = Date.parse(em);
  exigir(a && b && /^\d{4}-\d\d-\d\d$/.test(em) && Number.isFinite(t) && new Date(t).toISOString().startsWith(em));
  const fechas = Array.from({ length: 7 }, (_, i) => new Date(t + (i + 1) * 864e5).toISOString().slice(0, 10));
  let emision = false;
  function limpiar(o) {
    const s = o.s.trim();
    if (s.includes('Emisión')) {
      const m = /Emisión:?\s+(\d\d\/\d\d\/\d{4})\b/.exec(s);
      exigir(m && m[1] === fecha(em) + '/' + em.slice(0, 4) && s.indexOf('Emisión') === s.lastIndexOf('Emisión'));
      emision = true;
    }
    return s === o.s ? o : { x: o.x, y: o.y, s };
  }
  a = a.map(limpiar);
  b = b.map(limpiar);
  exigir(emision);
  const base = resumen(a), nombres = b.filter(o => puertos.includes(o.s)).sort(arriba);
  const dias = b.filter(o => /^\(?\d\d\/\d\d\)?$/.test(o.s)).sort(arriba);
  exigir(nombres.length === 18 && dias.length === 14 && dias[6].y > dias[7].y + 5);
  exigir(Math.min(nombres[8].y, dias[6].y) > Math.max(nombres[9].y, dias[7].y));
  const valores = tabla(b, nombres.slice(0, 9), dias.slice(0, 7), fechas);
  const cambios = tabla(b, nombres.slice(9), dias.slice(7), fechas);
  for (const nombre of puertos) {
    const { hoy, fin } = base.get(nombre), v = valores.get(nombre), d = cambios.get(nombre);
    exigir(v[6] === fin && v.every((n, i) => nivel(n) && Math.abs(hoy + d[i] - n) <= .0150000001));
  }
  const out = {};
  for (const [slug, nombre] of Object.entries(elegidos)) {
    const { lo, hi } = base.get(nombre);
    out[slug] = valores.get(nombre).map((v, i) => [fechas[i], v, i === 6 ? lo : null, i === 6 ? hi : null]);
  }
  return out;
}
