// node tools/roads-geo.mjs desde la raíz. IGN vial_nacional, localidades IGN/INDEC.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseRoads } from '../src/roads.js';

const read = file => readFileSync('.raw/' + file, 'utf8');
const features = name => JSON.parse(read(name + '.json')).features;
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f.]/g, '').toLowerCase().trim();
const towns = features('localidades').map(({ properties: p, geometry: g }) =>
  ({ name: norm(p.fna), prov: norm(p.nom_pcia), xy: g.coordinates[0] }));
const lines = features('nacional');
const km = (a, b) => 111.2 * Math.hypot((a[0] - b[0]) * Math.cos((a[1] + b[1]) * Math.PI / 360), a[1] - b[1]);
const mix = (a, b, f) => a.map((x, i) => x + (b[i] - x) * f);
const nearest = (list, distance) => {
  let best, min = Infinity;
  for (const x of list) {
    const d = distance(x);
    if (d < min) { min = d; best = x; }
  }
  return best;
};

// Grafo por ruta. Muestreo cada 500 m como máximo para ubicar los extremos.
const graphs = new Map();
function graph(r) {
  if (graphs.has(r)) return graphs.get(r);
  const nodes = [], ends = [];
  function link(a, b) { a.links.push(b); b.links.push(a); }
  for (const feature of lines) {
    if (!feature.properties.rtn.split('-').includes(r)) continue;
    for (const line of feature.geometry.coordinates) {
      let prev;
      function add(xy) {
        const node = { xy, line, links: [] };
        if (prev) link(prev, node); else ends.push(node);
        nodes.push(node); prev = node;
      }
      add(line[0]);
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], n = Math.ceil(km(a, b) * 2);
        for (let j = 1; j < n; j++) add(mix(a, b, j / n));
        add(b);
      }
      ends.push(prev);
    }
  }
  // Pequeñas discontinuidades en rotondas y cambios de calzada.
  for (const a of ends) {
    const closest = new Map();
    for (const b of nodes) {
      if (a.line === b.line || Math.abs(a.xy[1] - b.xy[1]) > .055) continue;
      const d = km(a.xy, b.xy);
      if (d < 6 && d < (closest.get(b.line)?.d ?? Infinity)) closest.set(b.line, { b, d });
    }
    for (const { b } of closest.values()) link(a, b);
  }
  graphs.set(r, nodes);
  return nodes;
}

// En autovías el IGN a veces recorre ambas manos en una sola línea.
function path(start, end, nodes) {
  const near = a => nodes.filter(b => a !== b && km(a.xy, b.xy) < .1);
  const starts = near(start), ends = new Set(near(end));
  const dist = new Map([[start, 0]]), from = new Map(), queue = [start];
  while (queue.length) {
    queue.sort((a, b) => dist.get(b) - dist.get(a));
    const a = queue.pop();
    if (a === end) break;
    const links = a === start ? a.links.concat(starts) : ends.has(a) ? a.links.concat(end) : a.links;
    for (const b of links) {
      const d = dist.get(a) + km(a.xy, b.xy) * (a.line === b.line ? 1 : 3);
      if (d >= (dist.get(b) ?? Infinity)) continue;
      dist.set(b, d); from.set(b, a); queue.push(b);
    }
  }
  if (!from.has(end)) return [];
  const out = [];
  for (let a = end; a; a = from.get(a)) out.push(a);
  return out.reverse();
}

const aliases = {
  'j g bazan': 'juan g bazan', 'juan bazan': 'juan g bazan', 'fortin leyes': 'fortin sargento 1º leyes',
  'empalme rn 12': 'emp rn 12',
  'sta fe': 'santa fe', 'bsas': 'buenos aires', 'bs as': 'buenos aires', 'sgo del estero': 'santiago del estero',
  'gdor virasoro': 'gobernador igr valentin virasoro', bompland: 'bonpland', galarza: 'general galarza',
  'lucio mansilla': 'general lucio v mansilla', 'p del mortero': 'pozo del mortero', 'ing juarez': 'ingeniero guillermo n juarez',
  'san martin 2': 'san martin ii', 'c zalazar': 'posta cambio zalazar', 'bdo de irigoyen': 'bernardo de irigoyen',
  'puerto san martin': 'puerto general san martin', 'pinalito': 'pinalito sur'
};
// Extremos de líneas IGN en puentes y accesos sin localidad homónima.
const ends = {
  'acc aer posadas': [-55.97,-27.4], 'puente inter tancredo neves': [-54.56,-25.59],
  'pte general m belgrano': [-58.85,-27.47], 'pte san ignacio de loyola': [-57.73,-25.27],
  'pte internacional con brasil': [-56.01,-28.61], 'pte internac gervasio artigas': [-58.1,-32.26],
  'pte internacional general san martin': [-58.25,-33.1], 'acc a salto grande': [-57.94,-31.27],
  'emp rp 20': [-58.52,-32.99], 'emp rp 11': [-60.64,-32.05], 'puerto aragon': [-60.92,-32.24],
  'acc a yapeyu': [-56.85,-29.42], 'centro yapeyu': [-56.82,-29.46], 'acc a santo tome': [-56.08,-28.57],
  'puerto reconquista': [-59.59,-29.23], 'acc aer iguazu': [-54.46,-25.71],
  'desmochado': [-59.01,-28.76], 'alto nivel rn 9(s)': [-60.64,-33.09], 'emp rn 9 (o)': [-60.9,-32.93]
};
function resolve(label, r, p) {
  const nodes = graph(r), snap = xy => nearest(nodes, n => km(n.xy, xy));
  let name = norm(label).replace(/^acc a (?!santo tome|yapeyu|salto grande)/, '').replace(/\bgral\b/, 'general');
  name = aliases[name] || name;
  if (ends[name]) return snap(ends[name]);
  if (r === '118' && name === 'emp rn 12') return snap([-57.15,-27.55]);
  if (name === 'cuatro bocas') name = r === '12' ? 'emp rn 123' : 'emp rn 127';
  if (r === 'A012' && name === 'emp rn 9') return snap(ends['emp rn 9 (o)']);
  const cross = /^emp *rn (?:n[°º] )?([\da-z-]+)/.exec(name);
  if (cross) {
    const other = graph(cross[1].toUpperCase().replace('-', ''));
    const south = Math.min(...other.map(b => b.xy[1])) - .02, north = Math.max(...other.map(b => b.xy[1])) + .02;
    let best, min = 1.5;
    for (const a of nodes) if (a.xy[1] >= south && a.xy[1] <= north) for (const b of other) {
      if (Math.abs(a.xy[1] - b.xy[1]) > .02 || Math.abs(a.xy[0] - b.xy[0]) > .02) continue;
      const d = km(a.xy, b.xy);
      if (d < min) { min = d; best = a; }
    }
    return best;
  }
  if (name.startsWith('km ')) {
    // Progresivas desde el empalme, en el sentido del tramo.
    const refs = { 119: ['emp rn 14', 'Mercedes'], 95: ['emp rn 81', 'Fortín Lavalle'] }[r];
    if (!refs) return;
    const [a, b] = refs.map(x => resolve(x, r, p));
    if (!a || !b) return;
    const line = path(a, b, graph(r));
    let left = Number(name.slice(3).replace(',', '.'));
    for (let i = 1; i < line.length; i++) {
      left -= km(line[i - 1].xy, line[i].xy);
      if (left <= 0) return line[i];
    }
    return;
  }
  if (name.startsWith('lte ')) {
    // Aproximación: punto de la ruta equidistante de pueblos de ambas provincias.
    const q = name.replace(/^lte (con )?/, ''), other = aliases[q] || q;
    // Fin de la doble calzada al oeste de Posadas.
    if (r === '12' && [p, other].sort().join() === 'corrientes,misiones') return snap([-56.04,-27.45]);
    const sides = [p, other].map(prov => towns.filter(t => t.prov === prov));
    if (!sides[1].length || p === other) return;
    return nearest(nodes.filter((_, i) => i % 3 === 0), n => {
      const [a, b] = sides.map(side => {
        let min = Infinity;
        for (const t of side) if (Math.abs(n.xy[1] - t.xy[1]) < .5) min = Math.min(min, km(n.xy, t.xy));
        return min;
      });
      return Math.max(a, b) < 55 ? Math.abs(a - b) + .1 * (a + b) : Infinity;
    });
  }
  const town = towns.find(t => t.name === name && t.prov === p) || towns.find(t => t.name === name);
  if (!town) return;
  const n = snap(town.xy);
  if (km(n.xy, town.xy) < 20) return n;
}

// Douglas-Peucker, en km.
function simplify(line) {
  const a = line[0], b = line.at(-1), dx = (b[0] - a[0]) * .87, dy = b[1] - a[1];
  let max = .15, split;
  for (let i = 1; i < line.length - 1; i++) {
    const p = line[i], f = ((p[0] - a[0]) * .87 * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
    const d = km(p, mix(a, b, Math.min(1, Math.max(0, f))));
    if (d > max) { max = d; split = i; }
  }
  return split ? [...simplify(line.slice(0, split + 1)).slice(0, -1), ...simplify(line.slice(split))] : [a, b];
}
const length = line => line.reduce((d, p, i) => d + (i ? km(p, line[i - 1]) : 0), 0);
const roads = {}, skipped = {}, rows = parseRoads(read('vis.csv'));
function place(row) {
  const r = row.r === '11-AO11' ? 'A011' : row.r.toUpperCase(), p = norm(row.p);
  if (!row.km) return 'sin km';
  if (!graph(r).length) return 'sin ruta IGN';
  const labels = r === 'A011' ? ['Emp RN 11', 'Puerto Pilcomayo'] : row.t.split(/\s+-\s*/);
  if (labels.length !== 2) return 'sin dos extremos';
  const [a, b] = labels.map(x => resolve(x, r, p));
  if (!a || !b) return 'extremo desconocido';
  const line = path(a, b, graph(r));
  if (!line.length) return 'sin conexión';
  // No dibujar líneas rectas sobre huecos del IGN.
  const parts = [[]];
  for (let i = 0; i < line.length; i++) {
    if (i && km(line[i].xy, line[i - 1].xy) > .6) parts.push([]);
    parts.at(-1).push(line[i].xy);
  }
  const points = parts.filter(l => l.length > 1).map(l => simplify(l).map(xy => xy.map(v => +v.toFixed(4))));
  if (!points.length) return 'sin conexión';
  const drawn = points.reduce((n, l) => n + length(l), 0);
  if ([length(line.map(n => n.xy)), drawn].some(d => Math.abs(d - row.km) > Math.max(8, row.km * .25))) {
    console.log(row.k, drawn.toFixed(1), 'vs', row.km);
    return 'longitud';
  }
  roads[row.k] = points.length === 1 ? points[0] : points;
}
for (const row of rows) {
  const reason = place(row);
  if (reason) (skipped[reason] ??= []).push(row.k);
}
for (const [reason, keys] of Object.entries(skipped)) console.log(reason, keys.length, keys.join(', '));
const data = '// Generado por tools/roads-geo.mjs con datos IGN/INDEC y Vialidad Nacional (Ley 27.275).\nexport const ROADS = {\n' +
  Object.entries(roads).map(([k, line]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(line)).join(',\n') + '\n};\n';
const n = Object.keys(roads).length;
console.log('Ubicados:', n, 'omitidos:', rows.length - n, 'bytes:', Buffer.byteLength(data));
if (Buffer.byteLength(data) >= 60000) throw new Error('Más de 60 KB');
writeFileSync('config/roads.js', data);
