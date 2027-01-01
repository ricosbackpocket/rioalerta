// Mediciones que el propio organismo corrigió después de publicarlas, mientras la fuente que leemos sigue dando el valor viejo.
// Solo entra lo que el organismo rectificó, con la nota que lo cuenta. Un valor que solo parece raro no va acá: se muestra como se publicó, con su aviso.
// slug: zona. at: hora de la medición. de: lo que se publicó. v: lo corregido. org: quién lo corrigió. src: dónde se cuenta (n: medio, u: enlace, d: día de la nota).
export const CORRECCIONES = [
  // Rectificada el 30/12 a las 23:53. La nota dice que la altura real de las 21:00 fue 10,79 m y no 10,90 m.
  { slug: 'formosa', at: '2026-12-30T21:00:00-03:00', de: 10.9, v: 10.79, org: 'Prefectura', src: { n: 'El Comercial', d: '2026-12-31', u: 'https://www.elcomercial.com.ar/59776-tras-el-error-de-prefectura-sobre-la-altura-del-rio-asi-amanecio-hoy-el-puerto-formosa' } },
];

const H = 36e5, r2 = v => Math.round(v * 100) / 100, igual = (a, b) => Math.abs(a - b) < .001;
// El valor corregido de una medición, o el mismo si no hubo corrección.
export const corregida = (slug, at, v, l = CORRECCIONES) => l.find(c => c.slug === slug && Date.parse(c.at) === Date.parse(at) && igual(c.de, v))?.v ?? v;
// Cuánto cambió en h horas. La fuente compara con la medición más cercana a esa hora: si fue la que se corrigió, o si se corrigió la última, la cuenta se rehace.
// Los puertos miden cada 3 horas: a más de una hora y media ya es otra medición, aunque tenga la misma altura.
export function cambio(slug, at, v, d, h, l = CORRECCIONES) {
  if (!Number.isFinite(d)) return null;
  const antes = r2(v - d), t = Date.parse(at) - h * H, c = l.find(c => c.slug === slug && igual(c.de, antes) && Math.abs(Date.parse(c.at) - t) <= 1.5 * H), ya = corregida(slug, at, v, l);
  return c || ya !== v ? r2(ya - (c ? c.v : antes)) : d;
}
