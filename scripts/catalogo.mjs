// node scripts/catalogo.mjs carpeta [fecha ISO de descarga] | --red
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { REGIONS } from '../config/regions.js';
import { markers, tables } from '../src/mapas.js';

const [dir = 'muestras', date] = process.argv.slice(2), now = date ? Date.parse(date) : Date.now();
const at = new Date(now).toISOString().slice(0, 10), since = new Date(now - 7 * 864e5).toISOString().slice(0, 19);
const base = 'https://siaguapy.mades.gov.py', ina = 'https://alerta.ina.gob.ar/a5/obs/puntual/series?var_id=2&proc_id=1&limit=5000';
const fields = 'codigoestacion,nombreestacion,departamento,municipio,zonahidrografica,latitud,longitud,unidadmedida,descripcionsensor';
async function read(file, url) {
  if (dir !== '--red') return readFile(join(dir, file), 'utf8');
  const r = await fetch(url, { headers: { 'user-agent': 'crecida-collector/0.1' } });
  if (!r.ok) throw Error(file + ' ' + r.status);
  return r.text();
}
const json = async (file, url) => JSON.parse(await read(file + '.json', url));
const l = [], counts = {}, keys = new Set();
function add(key, name, river, cc, lat, lon, alert, evac, extra = {}) {
  if (!(lat != null && lon != null && lat >= -56 && lat <= 13 && lon >= -82 && lon <= -34) || keys.has(key)) return;
  keys.add(key);
  const source = key.split(':')[0], group = counts[source] ??= {};
  group[cc] = (group[cc] || 0) + 1;
  l.push([key, name, river || null, cc, +Number(lat).toFixed(4), +Number(lon).toFixed(4), alert ?? null, evac ?? null, Object.keys(extra).length ? extra : null]);
}
const normal = s => s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase()).replace(/ (De|Del|La|Las|Los|El|Y) /g, c => c.toLowerCase()) : s;
const rivers = { PARANAMED: 'Paraná', PARANAINF: 'Paraná', PARANA: 'Paraná', IGUAZU: 'Iguazú', SANJAVIER: 'San Javier',
  PARANADELASPALMAS: 'Paraná de las Palmas', LATINTA: 'La Tinta', CANALGAFOTRE: 'Canal Gafotre', PARANAIBICUY: 'Paraná Ibicuy',
  RIODELAPLATA: 'Río de la Plata', PARANAGUAZU: 'Paraná Guazú', LUJAN: 'Luján', CHANA: 'Chaná', SALADOSANTAFE: 'Salado Santafesino', GUALEGUAYCHU: 'Gualeguaychú' };
const zones = {
  'ina:9': 'puerto-iguazu', 'ina:15': 'ituzaingo', 'ina:20': 'resistencia', 'ina:24': 'reconquista',
  'ina:32': 'victoria', 'ina:55': 'clorinda', 'ina:99': 'gualeguaychu'
};
function zone(x, river, lat, lon) {
  const name = x.nombre?.replace(/^Puerto /, '');
  return REGIONS.find(r => r.river === river && (x.code ? r.dmh === x.code :
    r.gauge && x.tabla === 'alturas_prefe' && (r.gaugeName || r.name).replace(/^Puerto /, '') === name) &&
    Math.hypot((r.lat - lat) * 111.195, (r.lon - lon) * 111.195 * Math.cos((r.lat + +lat) * Math.PI / 360)) < 6)?.slug;
}
for (const sat of [false, true]) {
  const data = await json('ina-series-' + (sat ? 'sat2' : 'pna'), ina + (sat ? '&tabla=sat2' : ''));
  if (data.is_last_page === false) throw Error('Lista INA incompleta');
  for (const { id, estacion: x, date_range: range, var: v, procedimiento } of data.rows) {
    if (v.id !== 2 || procedimiento.id !== 1 || (x.tabla === 'sat2') !== sat || !(range?.timeend >= since) || Date.parse(range.timeend + 'Z') > now + 36e5) continue;
    const [lon, lat] = x.geom?.coordinates || [];
    let name = x.nombre.trim(), river = x.rio;
    const parts = sat && /^(.+?)\s*[-–—]\s*(.+)$/.exec(name);
    if (parts && !/^(PN|NIV)$/.test(parts[1])) { river ||= parts[1].replace(/^Río /i, ''); name = parts[2]; }
    river = rivers[river] || normal(river);
    const key = (sat ? 'sat:' : 'ina:') + id;
    // San Javier de Misiones no corresponde a la zona de Santa Fe.
    const z = !sat && key !== 'ina:65' && (zones[key] ?? zone(x, river, lat, lon));
    add(key, normal(name), river, ({ URUGUAY: 'UY', BRASIL: 'BR', PARAGUAY: 'PY', BOLIVIA: 'BO' })[x.pais?.toUpperCase()] || 'AR',
      lat, lon, x.nivel_alerta, x.nivel_evacuacion, z ? { z } : {});
  }
}
const ideam = await json('ideam-estaciones', 'https://www.datos.gov.co/resource/bdmn-sqnh.json?$select=' + fields +
  ",count(*)&$where=fechaobservacion > '" + since + "' AND descripcionsensor='NIVEL INSTANTANEO'&$group=" + fields);
const coords = new Set();
for (const x of ideam.sort((a, b) => b.count - a.count)) {
  const lat = +x.latitud, lon = +x.longitud, point = lat.toFixed(4) + ',' + lon.toFixed(4);
  if (x.unidadmedida !== 'mt' || !x.latitud || !(lat >= -5 && lat <= 13 && lon >= -82 && lon <= -66) || coords.has(point)) continue;
  coords.add(point);
  // La zona hidrográfica no identifica el río.
  add('ideam:' + x.codigoestacion, normal(x.nombreestacion.replace(/\s*\[\d+\]\s*$/, '').replace(/\s+-?\s*AUT$/i, '').trim().replace(/\s+/g, ' ')), null, 'CO', lat, lon);
}
for (const m of markers(await read('sgb-mapa-brasil.html', 'https://sace.sgb.gov.br/niveis/estacoes_mapa.php?bacia=brasil'))) {
  add('sgb:' + m.id, normal(m.title.replace(/^[^-]+ - (?:\d+ - )?/, '').trim()), null, 'BR', m.lat, m.lon, null, null, { q: m.q, ...(z => z && { z })(REGIONS.find(r => r.sgb && r.sgb === m.q)?.slug) });
}
const seen = new Set();
for (const type of ['convencional', 'automatica']) {
  for (const { id, cells } of tables(await read('sia-' + type + '.html', base + '/monitoreo-cuencas-y-acuiferos?tipo=' + type)))
    if (/\d+([.,]\d+)?\s*m/.test(cells[3])) seen.add(+id);
}
const sia = await json('sia-estaciones', process.env.SIA_URL || base + '/api/stations');
for (const x of sia) {
  if (!seen.has(x.id) && sia.some(y => y.name === x.name && (seen.has(y.id) || y.id < x.id))) continue;
  const river = x.group?.replace(/^Río /, ''), z = zone(x, river, x.latitude, x.longitude);
  const cc = / - Brasil$/.test(x.name) ? 'BR' : x.name === 'Villa Montes' ? 'BO' : /^Misión La Paz/.test(x.name) ? 'AR' : 'PY';
  add('sia:' + x.id, x.name, river, cc, x.latitude, x.longitude, x.alert, x.critical,
    { q: x.slug, ...z && { z }, ...x.disaster != null && { d: x.disaster } });
}
if (Object.keys(counts).length !== 5) throw Error('Falta una fuente');
for (const key in zones) if (!keys.has(key)) throw Error('Falta la estación ' + key);
const assigned = new Set();
for (const row of l) {
  const z = row[8]?.z;
  if (!z) continue;
  if (assigned.has(z)) throw Error('Zona repetida: ' + z);
  assigned.add(z);
}
console.table(counts);
await writeFile(new URL('../config/estaciones.json', import.meta.url), JSON.stringify({ at, l }) + '\n');
