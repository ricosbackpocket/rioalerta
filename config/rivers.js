// Orden de las zonas a lo largo de cada río, de aguas arriba hacia aguas abajo.
// Un río que desemboca en otro termina en la primera zona del río que lo recibe.
export const RIVERS = [
  ['corumba', 'porto-murtinho', 'concepcion', 'asuncion', 'clorinda', 'villeta', 'alberdi', 'formosa', 'herradura', 'pilar', 'puerto-bermejo', 'las-palmas', 'isla-del-cerrito', 'corrientes'],
  ['ciudad-del-este', 'encarnacion', 'posadas', 'ituzaingo', 'itati', 'paso-de-la-patria', 'corrientes', 'resistencia', 'bella-vista', 'goya', 'reconquista', 'esquina', 'la-paz', 'parana', 'santa-fe', 'diamante', 'victoria', 'rosario', 'san-nicolas', 'ramallo', 'san-pedro', 'zarate'],
  ['puerto-iguazu', 'encarnacion'],
  ['reconquista', 'san-javier', 'santa-fe'],
  ['sao-borja', 'itaqui', 'uruguaiana', 'salto', 'concordia', 'colon', 'paysandu', 'concepcion-del-uruguay'],
  ['alegrete', 'uruguaiana'],
  ['quarai', 'artigas', 'salto'],
];
// Punto sobre el cauce principal para pedir el caudal del modelo GloFAS (la coordenada de la ciudad suele caer en un arroyo).
// Se eligió la celda con más caudal alrededor de cada puerto y se comparó con 45 días de mediciones (28/12/2026).
// San Javier, Santa Fe y Victoria están sobre brazos o riachos: la celda del cauce principal no los representa y no llevan caudal.
// Esquina, Diamante, San Nicolás, Ramallo, San Pedro y Zárate se compararon el 30/12/2026: el modelo no sigue a lo medido (r de -0,16 a 0,7), así que tampoco llevan caudal.
// El recolector repite esa comparación cada vez: si el modelo no sigue a lo medido, su pronóstico no se muestra.
export const CELLS = {
  concepcion: [-23.475, -57.475], asuncion: [-25.225, -57.625], clorinda: [-25.275, -57.725], villeta: [-25.525, -57.625], alberdi: [-26.125, -58.075],
  formosa: [-26.125, -58.125], herradura: [-26.425, -58.275], pilar: [-26.825, -58.375], 'puerto-bermejo': [-26.925, -58.475],
  'las-palmas': [-27.125, -58.675], 'isla-del-cerrito': [-27.325, -58.675], 'puerto-iguazu': [-25.625, -54.625], posadas: [-27.325, -55.925],
  encarnacion: [-27.325, -55.925], ituzaingo: [-27.475, -56.825], itati: [-27.275, -58.275], 'paso-de-la-patria': [-27.325, -58.625],
  corrientes: [-27.525, -58.875], resistencia: [-27.475, -58.925], 'bella-vista': [-28.475, -59.075], goya: [-29.075, -59.275],
  reconquista: [-29.225, -59.525], 'la-paz': [-30.675, -59.675],
  parana: [-31.675, -60.525], rosario: [-32.975, -60.675], concordia: [-31.425, -58.075], colon: [-32.225, -58.175],
  'concepcion-del-uruguay': [-32.475, -58.225], gualeguaychu: [-33.075, -58.525], salto: [-31.375, -58.025], paysandu: [-32.275, -58.125],
  'porto-murtinho': [-21.675, -57.925], 'ciudad-del-este': [-25.575, -54.625],
};

const up = {}, down = {}, sameRiver = (a, b) => RIVERS.some(l => l.includes(a) && l.includes(b));
for (const l of RIVERS) for (let i = 1; i < l.length; i++) { (down[l[i - 1]] ??= []).push(l[i]); (up[l[i]] ??= []).push(l[i - 1]); }
// Zonas aguas arriba o abajo, en el orden del río. Por el brazo de San Javier hay menos pasos hasta Reconquista que por el cauce: cada zona va detrás de todas las que quedan en el medio. dist(a, b) en km: el puerto de enfrente no cuenta como arriba ni abajo, y de dos vecinos sobre el mismo río queda uno.
function walk(next, slug, max, dist) {
  const paso = new Map([[slug, 0]]), out = []; let row = [slug];
  for (let i = 1; row.length; i++) for (const s of row = [...new Set(row.flatMap(s => next[s] || []))]) paso.delete(s), paso.set(s, i);
  for (const s of [...paso.keys()].slice(1)) if (out.length < max && dist(slug, s) > 6 && !out.some(o => sameRiver(o, s) && dist(o, s) < 25)) out.push(s);
  return out;
}
export const upstream = (slug, dist, max = 8) => walk(up, slug, max, dist);
export const downstream = (slug, dist, max = 3) => walk(down, slug, max, dist);
