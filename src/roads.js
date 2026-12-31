import { REGIONS } from '../config/regions.js';

const sheet = 'https://docs.google.com/spreadsheets/d/17AqjqeNvM4nG6cOUsUFKFaKXMiNmztYfzHIxeM9FcXk/gviz/tq?tqx=out:csv&sheet=tablavisible';
const u = 'https://www.argentina.gob.ar/transporte/vialidad-nacional/estado-de-rutas';
export const provinces = ['Formosa', 'Chaco', 'Corrientes', 'Misiones', 'Santa Fe', 'Entre Ríos'];
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü' };
const clean = s => !/[&<\s]/.test(s) ? s : s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (_, k) => {
  if (k[0] !== '#') return entities[k.toLowerCase()] || ' ';
  const n = Number(k.slice(1).replace(/^x/i, '0x'));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
}).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

function* rows(csv) {
  // El salto de línea sólo termina la fila fuera de las comillas.
  const padding = /(?:"",)*(?:"")?(?:\r?\n|$)/y;
  const cell = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n?|\n|$)/y;
  // Validar también las filas de otras provincias, sin extraer sus celdas.
  const rest = /(?:(?:"(?:[^"]|"")*"|[^",\r\n]*),)*(?:"(?:[^"]|"")*"|[^",\r\n]*)(?:\r\n?|\n|$)/y;
  let row = [], headers = 2;
  csv = csv.replace(/^\uFEFF/, '');
  while (cell.lastIndex < csv.length) {
    const m = cell.exec(csv);
    if (!m) throw new Error('Vialidad: CSV inválido');
    if (!row.length && !headers) {
      const p = clean(m[2] ?? m[1].replace(/""/g, '"'));
      if (!provinces.includes(p)) {
        if (m[3] === ',') {
          rest.lastIndex = cell.lastIndex;
          if (!rest.test(csv)) throw new Error('Vialidad: CSV inválido');
          cell.lastIndex = rest.lastIndex;
        }
        continue;
      }
      row.push(p);
    } else if (row.length < 9) {
      if (!row.length) headers--;
      row.push(m[2] ?? (m[1].includes('""') ? m[1].replace(/""/g, '"') : m[1]));
    }
    // La hoja añade columnas vacías a la derecha.
    if (row.length === 9 && m[3] === ',') {
      padding.lastIndex = cell.lastIndex;
      if (padding.test(csv)) { cell.lastIndex = padding.lastIndex; yield row; row = []; continue; }
    }
    if (m[3] !== ',') { yield row; row = []; }
  }
  if (row.length) yield [...row, ''];
}

function status(label, obs) {
  const state = fold(label);
  if (state.includes('corte total')) return 'cut';
  if (!obs) return /corte parcial|restringid/.test(state) ? 'part' : 'ok';
  // Una reapertura no anula otro aviso en la misma fila.
  const o = fold(obs).split(/[.;]|\bpero\b/).filter(x =>
    !/\b(?:se (?:restablecio|reanudo|normalizo)|(?:transito|paso|circulacion) (?:restablecid|rehabilitad)|(?:ahora|ya) habilitad)/.test(x))
    .join('.').replace(/\b(?:sin|ya no|no (?:hay|se encuentra|esta|presenta|se registra))\b[^.,;]*/g, '');
  const cut = /\b(?:intransitable|impasable|interrumpid[ao]|(?:transito|circulacion) (?:suspendid[ao]|cortad[ao])|se interrumpe (?:el transito|la circulacion)|interrupcion (?:total )?(?:del? (?:la )?)?(?:transito|circulacion)|(?:ruta|tramo|puente) cerrad[ao]|cerrad[ao] temporalmente)\b/;
  const part = /\b(?:desvio total|un (?:solo |unico )?carril|una (?:sola )?mano|paso alternado|paso de a un vehiculo|carril unico|corte (?:total |parcial )?(?:en (?:la |el |una )?)?(?:interseccion|cruce|empalme)|corte parcial)\b/;
  const water = /\b(?:agua (?:acumulada )?(?:sobre|en) (?:la |el )?(?:calzada|ruta|camino|pavimento|cinta asfaltica)|anegad|anegamiento|inundad|inundacion|desbord|erosion|socav)/;
  const rain = /\b(?:dias de lluvia|en caso de lluvia|con lluvia)\b/;
  const restricted = /\b(?:prohibido el (?:cruce|paso) de:? (?:camiones|vehiculos|colectivos|omnibus)|cortes progresivos)\b/;
  let conditional = false;
  for (const sentence of o.split('.')) {
    if (rain.test(sentence) && /\b(?:intransitable|impasable|cerrad[ao])\b/.test(sentence)) conditional = true;
    else if (cut.test(sentence)) return 'cut';
  }
  if (conditional || ((o.includes('prohibido') || o.includes('cortes progresivos')) && restricted.test(o))) return 'part';
  if (/corte parcial|restringid/.test(state) || part.test(o)) return 'part';
  return /agua|anega|inunda|desbord|erosion|socav/.test(o) && water.test(o) ? 'water' : 'ok';
}

// "Pte. X cerrado temporalmente" y nada más: la ruta sigue abierta, el corte es solo en ese puente.
// Si el puente es una punta del tramo ("Lucio Mansilla - Pte. X"), devuelve cuál: 0 el comienzo, 1 el final; si no, null.
export function bridge({ t, o }) {
  const m = /^\s*(?:el )?(?:pte\b\.?|puente)\s+([^,;]*?)\s+(?:se encuentra |esta |permanece )?cerrado\b([^]*)$/.exec(fold(o));
  // Después de "cerrado" solo se acepta cuánto dura y por qué; si dice cualquier otra cosa, vale para todo el tramo.
  const only = /^\s*(?:temporalmente|temporariamente|provisoriamente|preventivamente|momentaneamente|al transito|hasta nuevo aviso|[\s,])*(?:por (?:la |el )?(?:crecida|creciente|inundacion(?:es)?|precaucion|prevencion|seguridad|altura|nivel)(?: del? (?:agua|(?:rio|riacho|arroyo)(?: (?:paraguay|parana|uruguay|pilcomayo|bermejo|negro|salado|san javier|corriente|santa lucia|gualeguay|gualeguaychu|guayquiraro|iguazu|dulce))?))?)?[\s.]*$/;
  if (!m || /\bruta\b/.test(m[1]) || (!/^\s*(?:temporalmente)?[\s.]*$/.test(m[2]) && !only.test(m[2]))) return undefined;
  const words = s => fold(s).split(/[^a-z0-9]+/).filter(w => w.length > 3), name = words(m[1]).pop(), ends = t.split(/\s+-\s*|\s*-\s+/);
  const i = ends.findIndex(e => /\b(?:pte|puente)\b/.test(fold(e)) && name && words(e).includes(name));
  return i === 0 ? 0 : i > 0 && i === ends.length - 1 ? 1 : null;
}

function updated(s) {
  const m = /^(\d\d)\/(\d\d)\/(\d{4}) ([01]\d|2[0-3]):([0-5]\d)$/.exec(s);
  if (!m) return null;
  const day = m[3] + '-' + m[2] + '-' + m[1], d = new Date(day);
  return isFinite(+d) && d.toISOString().startsWith(day) ? day + 'T' + m[4] + ':' + m[5] + ':00-03:00' : null;
}

export function parseRoads(csv) { return sectionsOf(csv, false); }
function sectionsOf(csv, summary) {
  const it = rows(csv), result = [], labels = new Map(), dates = new Map();
  for (const header of ['filtro-provincia,filtro-ruta,filtro-tramo,estado,calzada,extension,conoce-mas,observaciones,actualizado',
    'provincia,ruta,tramo,estado,calzada,km,conoce mas,observaciones,actualizado']) {
    if (fold(it.next().value?.map(clean).join(',') || '') !== header) throw new Error('Vialidad: formato distinto');
  }
  for (const row of it) {
    if (row.length < 8) continue;
    const p = row[0], r = clean(row[1]), t = clean(row[2]);
    if (!r || !t) continue;
    const date = row[8] || '';
    if (!dates.has(date)) dates.set(date, updated(clean(date)));
    if (!labels.has(row[3])) labels.set(row[3], clean(row[3]));
    const label = labels.get(row[3]), o = clean(row[7]), up = dates.get(date);
    const s = status(label, o);
    if (summary && s === 'ok') { result.push({ p, s, up }); continue; }
    const k = fold([p, r, t].join('-')).replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
    const end = s === 'cut' && !fold(label).includes('corte total') ? bridge({ t, o }) : undefined;
    result.push({ k, p, r, t, s, ...(end === undefined ? {} : { end }), km: Number(clean(row[5]).replace(',', '.')) || null, o, up });
  }
  return result;
}

function zones({ p, t }, geometry) {
  if (!geometry) {
    const words = s => ' ' + fold(s).replace(/[^a-z0-9]+/g, ' ') + ' ', text = words(t);
    return REGIONS.filter(z => z.cc === 'AR' && z.prov === p && text.includes(words(z.name))).map(z => z.slug);
  }
  // Distancia al segmento más cercano, en km en el plano local de la zona.
  const near = [], parts = Array.isArray(geometry[0][0]) ? geometry : [geometry];
  // Un grado de latitud ya supera los 60 km, incluso en el punto más cercano.
  let south = Infinity, north = -Infinity;
  for (const line of parts) for (const point of line) {
    south = Math.min(south, point[1]); north = Math.max(north, point[1]);
  }
  for (const { slug, lat, lon } of REGIONS) {
    if (lat < south - 1 || lat > north + 1) continue;
    const scale = 111.2 * Math.cos(lat * Math.PI / 180);
    let d = Infinity;
    for (const line of parts) for (let i = 1; i < line.length; i++) {
      const [a, b] = line[i - 1], x = (lon - a) * scale, y = (lat - b) * 111.2;
      const dx = (line[i][0] - a) * scale, dy = (line[i][1] - b) * 111.2;
      const f = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
      d = Math.min(d, (x - f * dx) ** 2 + (y - f * dy) ** 2);
    }
    if (d <= 3600) near.push({ slug, d });
  }
  return near.sort((a, b) => a.d - b.d).map(z => z.slug);
}

export async function roads(io, st) {
  const response = await io.fetch(sheet, { signal: io.signal ? io.signal(20000) : AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(response.status + ' Vialidad');
  const sections = sectionsOf(await response.text(), true), now = io.now();
  if (sections.length < 50) throw new Error('Vialidad: tabla incompleta');
  const provs = Object.fromEntries(provinces.map(p => [p, { n: 0, up: null }]));
  const rank = { cut: 0, part: 1, water: 2 }, list = [];
  for (const row of sections) {
    const info = provs[row.p];
    info.n++;
    if (Date.parse(row.up) > +now) row.up = null;
    if (row.up && (!info.up || row.up > info.up)) info.up = row.up;
    if (row.s !== 'ok') list.push(row);
  }
  const { ROADS } = await import('../config/roads.js');
  for (const row of list) {
    let geometry = ROADS[row.k];
    const { end } = row; delete row.end;
    if (!geometry) row.z = 1; // sin ubicar en el mapa
    if (end !== undefined) {
      row.b = 1;
      const line = geometry && (Array.isArray(geometry[0][0]) ? geometry.flat() : geometry);
      if (line && end !== null) { row.pt = line.at(end ? -1 : 0); geometry = [row.pt, row.pt]; }
    }
    row.regs = zones(row, geometry);
    const max = row.regs.length ? 400 : 200;
    if (row.o.length > max) row.o = row.o.slice(0, max + 1).replace(/\S*$/, '').trimEnd() + ' …';
  }
  // Primero lo que está cerca de alguna zona: si hay que recortar, se pierde lo demás y la provincia lo dice (x).
  list.sort((a, b) => !a.regs.length - !b.regs.length || rank[a.s] - rank[b.s]);
  for (const row of list.splice(80)) provs[row.p].x = (provs[row.p].x || 0) + 1;
  list.sort((a, b) => rank[a.s] - rank[b.s]);
  st.roads = { at: now.toISOString(), u, provs, list };
}
