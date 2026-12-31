import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { emptyState, next, run } from '../src/collect.js';
import { bridge, parseRoads } from '../src/roads.js';
import { ROADS } from '../config/roads.js';
import { REGIONS } from '../config/regions.js';

const header = 'filtro-provincia,filtro-ruta,filtro-tramo,estado,calzada,extension,conoce-mas,observaciones,actualizado\r\nProvincia,Ruta,Tramo,Estado,Calzada,Km,Conocé más,Observaciones,Actualizado\r\n';
const row = (o, label = 'HABILITADA', up = '24/12/2026 18:00', t = 'Hernandarias - La Paz', p = 'Entre Ríos') =>
  p + ',12,' + t + ',<span>' + label + '</span>,PAVIMENTO,"65,00","<a href=""url"">ver</a>","' + o.replaceAll('"', '""') + '",' + up;
const parse = (...args) => parseRoads(header + row(...args))[0];
// Aunque no guardemos la provincia, hay que validar sus comillas y saltos de línea.
assert.throws(() => parseRoads(header + 'Otra,1,"sin cerrar'), /CSV inválido/);
assert.deepEqual(parseRoads(header + 'Otra,"tramo\r\nFormosa,1,x,,,,,agua"\r\n' +
  row('ok', undefined, undefined, undefined, 'Entre R&iacute;os')), [parse('ok')]);
const interrupted = 'Se encuentra interrumpida la circulación vehicular en la RN 12, a la altura del km 546, entre las localidades de La Providencia y El Solar.';
const one = parse(' <b>Atenci&oacute;n</b>&nbsp; "km 546",\r\n ' + interrupted);
assert.equal(one.o, 'Atención "km 546", ' + interrupted);
assert.equal(one.k, 'entre-rios-12-hernandarias-la-paz');
assert.equal(one.km, 65);
assert.equal(one.up, '2026-12-24T18:00:00-03:00');
assert.equal(one.s, 'cut');
assert.throws(() => parseRoads(header + '"sin cierre'));
for (const d of ['', '31/02/2026 12:00', '28/12/2026 24:01', '01/01/2026 11:60', 'ayer']) assert.equal(parse('', undefined, d).up, null);
for (const [s, sentences] of Object.entries({
  cut: [interrupted, 'Intransitable con lluvia. ' + interrupted, 'Cerrada temporalmente.', 'Pte. San Ignacio de Loyola cerrado temporalmente.'],
  part: ['Se realiza DESVÍO TOTAL en ambas manos de la autovía de la Ruta Nacional N° 18 entre el km 197 y el km 217, debiendo redireccionarse el tránsito a través de la ciudad de San Salvador (travesía urbana).',
    'ALERTA: (INTRANSITABLE DÍAS DE LLUVIA E INMEDIATOS POSTERIORES)', 'Ruta cerrada en caso de lluvia', 'Cerrado con lluvia',
    'Puente Carretero habilitado para todo tipo de vehículos. PROHIBIDO el cruce de: camiones con balancín',
    'Se efectuarán cortes progresivos en distintos sectores',
    'Corte total en la intersección con RN 34 por mantenimiento vial entre Ricardone y Roldán.',
    'Puentes Pirai y Paranay Guazú: tránisto restringido sobre ambos puentes. Paso de a un vehículo a la vez. Posibles demoras.',
    'Reducciones de carril durante las intevenciones, con paso alternado.', 'Habilitado un solo carril'],
  water: ['Agua sobre la calzada', 'Desborde de río', 'Erosión en banquina', 'Inundación', 'Calzada anegada'],
  ok: ['Circular con precaución', 'Circular con extrema precaución', 'Tareas de mantenimiento/corte de pastos.',
    'Precaución corte de pasto en banquinas y zona de camino - bacheo de transitabilidad - mantenimiento general',
    'Puente Internacional Gervasio Artigas: tránsito normal', 'ATENCION: Puente Carretero habilitado para todo tipo de vehículos incluidos colectivos de doble piso',
    'Precaución trabajos de mantenimiento general - posibles reducciones de carril puntuales por tareas en calzada',
    'Acceso a Cañada de Gómez cerrado por obras',
    'Trabajos de mantenimiento', 'Sin interrupciones', 'Se restableció la circulación interrumpida por inundación',
    'Ya no hay agua sobre la calzada', 'Tránsito habilitado', 'No se encuentra interrumpida la circulación']
})) for (const o of sentences) assert.equal(parse(o).s, s, o);
for (const state of ['CORTE PARCIAL', 'RESTRINGIDA']) assert.equal(parse('Agua en calzada', state).s, 'part');
assert.equal(parse('Desvío total', 'CORTE TOTAL').s, 'cut');

const now = new Date('2026-12-28T12:00Z'), st = emptyState();
const collect = csv => run('roads', { now: () => now, fetch: async () => ({ ok: true, text: () => csv }) }, st);
const table = header + [row('Agua en la calzada', undefined, '', 'Paraná - Goya'), row('Un carril', undefined, '28/12/2026 09:01', 'A - B'),
  row(interrupted + ' largo'.repeat(90), undefined, '01/01/2026 18:00'), row('', 'CORTE TOTAL', '', 'A - B', 'Salta'),
  ...Array(47).fill(row(''))].join('\r\n');
await collect(table);
assert.deepEqual(st.errors, {});
assert.equal(st.roads.at, now.toISOString());
assert.deepEqual(st.roads.provs['Entre Ríos'], { n: 50, up: one.up });
const [cut, part, water] = st.roads.list;
assert.deepEqual(st.roads.list.map(x => x.s), ['cut', 'part', 'water']);
assert.equal(cut.up, '2026-01-01T18:00:00-03:00');
assert.equal(part.up, null);
assert.ok(cut.o.length <= 402 && cut.o.endsWith(' largo …'));
assert.deepEqual(cut.regs, ['la-paz', 'san-javier']);
assert.deepEqual(part.regs, []);
assert.deepEqual(water.regs, ['parana']);
const previous = structuredClone(st.roads);
for (const bad of ['<html>', table.replace('Provincia', 'Pais'), table.replace('filtro-ruta', 'otro'), table.slice(0, table.lastIndexOf('\r\n'))]) {
  await collect(bad);
  assert.match(st.errors.roads, /Vialidad/);
  assert.deepEqual(st.roads, previous);
}
await run('roads', { now: () => now, fetch: async () => ({ ok: false, status: 503 }) }, st);
assert.match(st.errors.roads, /503/);
assert.deepEqual(st.roads, previous);
await collect(header + [...Array(85).fill(row('Inundación')), row(interrupted)].join('\n'));
assert.equal(st.roads.list.length, 80);
assert.equal(st.roads.list[0].s, 'cut');
assert.equal(st.roads.provs['Entre Ríos'].x, 6);
// Lo que está cerca de una zona no se pierde aunque haya cien cortes lejanos; lo no ubicado se marca.
await collect(header + [...Array(100).fill(row(interrupted, undefined, undefined, 'Lugar - Otro')), row('Inundación')].join('\n'));
assert.equal(st.roads.list.length, 80); { const x = st.roads.list.find(o => o.regs.includes('la-paz')); assert.equal(x.z, undefined); assert.equal(st.roads.list[0].z, 1); }
assert.deepEqual(st.errors, {});

// Un día de arranque y otro completo. Frecuencias de las dos líneas, incluidos los turnos de detalles en lugar de sismos.
const state = emptyState(), counts = {};
for (let i = -1440; i < 1440; i++) for (const line of ['A', 'B']) {
  const d = new Date(Date.UTC(2026, 11, 28, 0, i)), task = next(d, state, line);
  if (task) state.checked[task] = d.toISOString();
  if (i < 0) continue;
  if (task) counts[task] = (counts[task] || 0) + 1;
  if (line === 'B') continue;
  if (i % 5 === 0) assert.equal(task, 'levels');
  if (i % 5 === 1) assert.equal(task, 'alertsSmn');
  if (i % 60 === 22) assert.equal(task, 'roads');
}
assert.deepEqual(counts, { levels: 288, alertsSmn: 288, weather: 48, news: 576, news2: 576, social: 576,
  alertsWmo: 288, quakes: 24, sgb: 48, sg: 24, salto: 8, dmh: 24, gdacs: 24, ina: 8, details: 8, flow: 4, dry: 2, calc: 24, roads: 24, dmhfc: 12 });

assert.ok(statSync(new URL('../config/roads.js', import.meta.url)).size < 60000);
// Solo el puente cerrado: no se pinta la ruta entera
const span = 'Lucio Mansilla - Pte. San. Ignacio de Loyola';
for (const [t, o, end] of [[span, 'Pte. San Ignacio de Loyola cerrado temporalmente.', 1], ['Pte. San Ignacio de Loyola - Lucio Mansilla', 'Puente San Ignacio de Loyola se encuentra cerrado.', 0],
  ['A - B', 'Puente Loyola cerrado', null], [span, 'Pte. San Ignacio de Loyola cerrado. Ruta cerrada por agua.', undefined], [span, 'Puente San Ignacio de Loyola cerrado temporalmente. Corte total en todo el tramo', undefined], [span, 'Puente Loyola cerrado. Camino impasable.', undefined], [span, 'Puente Loyola cerrado temporalmente por crecida del río tramo inundado', undefined], [span, 'Puente Loyola cerrado por crecida del río.', 1], [span, 'Puente Loyola cerrado y banquinas descalzadas', undefined], [span, 'Puente Loyola cerrado preventivamente por la crecida del río Paraguay.', 1], [span, 'Cerrada temporalmente.', undefined], [span, interrupted, undefined],
  [span, 'Puente habilitado, ruta 11 cerrada', undefined]]) assert.equal(bridge({ t, o }), end, o);
await collect(header + Array(50).fill(row('Pte. San Ignacio de Loyola cerrado temporalmente.', 'HABILITADA', '23/12/2026 10:00', span, 'Formosa').replace(',12,', ',11,')).join('\n'));
assert.equal(parse('Pte. San Ignacio de Loyola cerrado', 'CORTE TOTAL', undefined, span, 'Formosa').end, undefined);
{ const x = st.roads.list[0]; assert.equal(x.b, 1); assert.equal(x.end, undefined); assert.equal(x.s, 'cut'); assert.deepEqual(x.pt, ROADS[x.k].at(-1)); assert.ok(x.regs.includes('clorinda') && !x.regs.includes('formosa')); }
const sample = new URL('../.raw/vis.csv', import.meta.url);
if (existsSync(sample)) {
  const csv = readFileSync(sample, 'utf8'), rows = parseRoads(csv);
  await collect(csv);
  assert.deepEqual(st.roads.list.map(x => x.s), [...Array(3).fill('cut'), ...Array(8).fill('part')]);
  assert.equal(st.roads.list[0].k, one.k);
  assert.equal(rows.length, 154);
  for (const [k, geometry] of Object.entries(ROADS)) {
    const { km } = rows.find(x => x.k === k);
    let d = 0;
    for (const line of Array.isArray(geometry[0][0]) ? geometry : [geometry]) {
      for (let i = 1; i < line.length; i++) {
        const [a, b] = line[i - 1], [x, y] = line[i];
        d += 111.2 * Math.hypot((x - a) * Math.cos((y + b) * Math.PI / 360), y - b);
      }
    }
    assert.ok(Math.abs(d - km) <= Math.max(8, km / 4), k);
  }
}
{
  const zones = REGIONS.filter(r => r.dmh).slice(0, 3), state = emptyState();
  const index = zones.map(r => `<tr><span>x</span><span>28-12-2026</span><span>45 m</span>code=${r.dmh}"</tr>`).join('');
  const [a, b, c] = zones.map(r => r.slug);
  state.regions[a] = { hist: '2026-12-27', ser: { from: '2026-12-28', vals: [45] } };
  const requests = [];
  let fail = true;
  async function tick(day = now) {
    const pages = [];
    await run('dmh', { now: () => day, fetch: async url => {
      if (url.endsWith('indexconvencional.php')) return { ok: true, text: () => index };
      const params = new URL(url).searchParams, page = +params.get('page');
      const slug = zones.find(r => String(r.dmh) === params.get('code')).slug;
      pages.push(slug);
      if (fail && slug === a) throw Error('timeout');
      requests.push([slug, page]);
      let html = '<table id="theDataTable">';
      for (let age = (page - 1) * 15; age < page * 15; age++) {
        if (slug === b && age === 1) continue;
        const date = new Date(+now - age * 864e5).toISOString().slice(0, 10).split('-').reverse().join('-');
        html += `<tr><span>${date}</span><span>${45 - age} m</span></tr>`;
      }
      return { ok: true, text: () => html };
    } }, state);
    assert.deepEqual(state.errors, {});
    assert.ok(pages.length <= 2);
    assert.equal(new Set(pages).size, pages.length);
  }
  await tick();
  assert.equal(state.regions[a].lv.v, 45);
  assert.equal(state.regions[b].ser.vals[42], 43);
  fail = false;
  for (let i = 0; i < 7; i++) await tick();
  for (const slug of [a, c]) assert.deepEqual(state.regions[slug].ser.vals, Array.from({ length: 45 }, (_, i) => i + 1));
  assert.equal(requests.length, 9);
  assert.equal(state.regions[b].ser.vals[43], null);
  await tick(new Date(+now + 864e5));
  assert.deepEqual(requests.slice(9), [[b, 1]]);
  state.regions[a].ser.vals[43] = null;
  state.regions[c].ser.vals[0] = null;
  await tick(new Date(+now + 2 * 864e5));
  assert.deepEqual(requests.slice(10), [[c, 3], [a, 1]]);
}
console.log('rutas nacionales y DMH: bien');
