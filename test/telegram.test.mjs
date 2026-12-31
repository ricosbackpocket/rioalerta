// node test/telegram.test.mjs — qué se avisa, a quién y cómo, con el esquema real y un Telegram simulado. No usa la red.
import assert from 'node:assert/strict';
import { YES, NO } from './titulares.mjs';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { changes, corregido, render, urgent, ZONES } from '../src/telegram.js';
import { connect, deliver, vencer, webhook, queue } from '../src/bot.js';
import worker from '../src/worker.js';
import { due } from '../src/collect.js';
import { REGIONS } from '../config/regions.js';
import { SITE } from '../config/site.js';
import { BOT } from '../config/bot.js';

const H = 36e5, T = Date.parse('2026-12-28T15:00:00Z'), iso = t => new Date(t).toISOString();
const lv = (v, st, at) => ({ lv: { v, st, at } }), txt = l => l.map(p => p.txt).join('\n');

// --- Niveles: cada medición nueva con otro valor; sin sonido, salvo que cambie de nivel o supere el récord
{
  const go = (a, b, slug = 'formosa') => changes({ regions: { [slug]: a } }, { regions: { [slug]: b } }, T).list;
  const t1 = '2026-12-28T06:00:00-03:00', t2 = '2026-12-28T09:00:00-03:00';
  assert.equal(go(lv(10.3, 'evacuacion', t1), lv(10.3, 'evacuacion', t2)).length, 0, 'mismo valor');
  assert.equal(go(lv(10.3, 'evacuacion', t1), lv(10.4, 'evacuacion', t1)).length, 0, 'misma medición');
  // La misma medición corregida por la fuente: solo cuenta si cambia el nivel. Una guardada con fecha del futuro no sirve para comparar.
  const [mal] = go(lv(10.9, 'evacuacion', t1), lv(7, 'bajo_alerta', t1)); assert.equal(mal.pri, 1); assert.match(mal.txt, /^🟢 BAJÓ DE NIVEL: .*7,00 m.* La fuente corrigió este dato\.$/);
  { const [x] = go(lv(8.3, 'alerta', t1), lv(8.3, 'evacuacion', t1)); assert.equal(x.pri, 3, 'misma altura y otro nivel oficial'); assert.match(x.txt, /^🔴 SUBIÓ DE NIVEL: .*8,30 m.* La fuente corrigió este dato\.$/); } assert.equal(go(lv(11, 'evacuacion', iso(T + 5 * H)), lv(7, 'bajo_alerta', t2)).length, 0); assert.equal(go(lv(11, 'evacuacion', iso(T + H / 2)), lv(7, 'bajo_alerta', t2)).length, 0);
  assert.match(go(lv(10.9, 'evacuacion', t1), lv(7, 'bajo_alerta', '2026-12-28T09:00:00.000Z'))[0].txt, /La fuente corrigió este dato/, 'la misma hora escrita de otra forma');
  assert.match(go(lv(9.6, 'evacuacion', t1), lv(9.7, 'evacuacion', t2), 'clorinda')[0].txt, /Río Paraguay en Puerto Pilcomayo \(Clorinda\): 9,70 m/);
  const [r] = go(lv(10.32, 'evacuacion', t1), lv(10.34, 'evacuacion', t2));
  assert.equal(r.pri, 0); assert.match(r.txt, /Río Paraguay en Formosa: 10,34 m, nivel de EVACUACIÓN\. Medido 28\/12 09:00, Prefectura Naval vía RíoAlert\. Subió 2 cm/);
  assert.deepEqual(r.regs.sort(), ['formosa', 'herradura'], 'Herradura usa la medición de Formosa');
  assert.equal(go(lv(7.7, 'bajo_alerta', t1), lv(7.9, 'alerta', t2))[0].pri, 2); assert.equal(go(lv(8.2, 'alerta', t1), lv(8.4, 'evacuacion', t2))[0].pri, 3);
  const [down] = go(lv(8.4, 'evacuacion', t1), lv(8.2, 'alerta', t2)); assert.equal(down.pri, 1); assert.match(down.txt, /BAJÓ DE NIVEL.*Bajó 20 cm/);
  assert.match(go(lv(10.7, 'evacuacion', t1), lv(10.75, 'evacuacion', t2))[0].txt, /Superó el máximo de 1983 \(10,73 m\)/);
  // Paraguay: un dato por día, sin hora ni niveles; la fuente es otra.
  const py = (v, d) => ({ lv: { src: 'dmh', day: 1, v, at: `2026-12-${d}T12:00:00-03:00`, a: null, e: null, st: null } }), [p, ...rest] = go(py(10.37, 27), py(10.55, 28), 'alberdi');
  assert.equal(p.pri, 0); assert.deepEqual(p.regs, ['alberdi']); assert.equal(rest.length, 0); assert.equal(p.txt, '🌊 Río Paraguay en Alberdi: 10,55 m. Dato del 28/12, DMH Paraguay. Subió 18 cm desde la medición anterior.');
  assert.equal(go(py(9, 27), py(9.05, 28), 'asuncion')[0].pri, 2, 'supera el récord de 1983'); assert.equal(go(py(9.17, 27), py(9.23, 28), 'asuncion')[0].pri, 0, 'el récord se avisa una vez');
  assert.equal(go(py(7.2, 27), py(7.14, 28), 'porto-murtinho').length, 0, 'por ahora, Argentina y Paraguay');
}
// --- Alertas oficiales
{
  const al = (on, ex, regs, sev = 'Moderate', ev = 'Tormentas') => ({ src: 'SMN', ev, sev, on, ex, regs });
  const A = al(iso(T - H), iso(T + 6 * H), ['formosa']), go = (a, b) => changes({ alerts: a }, { alerts: b }, T).list;
  assert.equal(go([A], [al(iso(T), iso(T + 9 * H), ['formosa'])]).length, 0, 'la misma alerta con otro horario');
  assert.deepEqual(go([A], [al(iso(T), iso(T + 9 * H), ['formosa', 'clorinda', 'asuncion', 'corumba'])])[0].regs, ['clorinda', 'asuncion'], 'solo las zonas que se suman, de los países del bot');
  assert.equal(go([A], [al(iso(T), iso(T + 9 * H), ['formosa'], 'Severe')])[0].pri, 2); assert.equal(go([], [al(iso(T), iso(T + H), ['salta'], 'Extreme')])[0].pri, 3);
  assert.equal(go([], [al(iso(T), iso(T + H), ['salta'], 'Minor'), al(iso(T - 9 * H), iso(T - H), ['salta'], 'Severe')]).length, 0, 'leves y vencidas');
  assert.equal(go([al(iso(T + 5 * H), iso(T + 9 * H), ['salta'])], [al(iso(T + 5 * H), iso(T + 9 * H), ['salta']), al(iso(T + H), iso(T + 3 * H), ['salta'])]).length, 1, 'otra alerta igual, más temprano');
}
// --- Lluvia fuerte prevista: no avisa al arrancar, ni por cambios chicos, ni a cada rato
{
  const wx = (a, b, c, at = '2026-12-28T12:00-03:00') => ({ regions: { formosa: { wx: { at, days: [['2026-12-27', 90], ['2026-12-28', a], ['2026-12-29', b], ['2026-12-30', c], ['2026-12-31', 99]] } } } });
  let mem = {}, r; const go = (st, now) => (r = changes({}, st, now, mem), mem = JSON.parse(JSON.stringify(r.mem)), r.list);
  assert.equal(go(wx(5, 60, 0), T).length, 0); assert.equal(go(wx(5, 70, 0), T + H).length, 0);
  let l = go(wx(5, 70, 45), T + 2 * H); assert.equal(l.length, 1); assert.match(l[0].txt, /Lluvia fuerte prevista en Formosa: unos 45 mm el miércoles 30\/12\. Open/); assert.equal(l[0].pri, 1);
  assert.equal(go(wx(5, 95, 45), T + 3 * H).length, 0, 'espera 6 horas'); l = go(wx(5, 95, 45), T + 9 * H); assert.match(l[0].txt, /Subió el pronóstico.*95 mm el martes 29\/12 \(antes, 60 mm\)/);
  l = go(wx(5, 95, 8), T + 16 * H); assert.equal(l[0].pri, 0); assert.match(l[0].txt, /Bajó el pronóstico.*unos 8 mm.*antes, 45/);
  assert.equal(go({ regions: { formosa: {} } }, T + 17 * H).length, 0); assert.ok(mem.wx.formosa, 'si falta el dato, conserva la memoria');
}
{ // una zona que se suma al bot no recibe como nuevo lo que ya estaba pronosticado
  const day = mm => ({ regions: Object.fromEntries(['formosa', 'pilar'].map(z => [z, { wx: { at: '2026-12-28T11:00-03:00', days: [['2026-12-29', mm]] } }])) }), mem = { wx: { formosa: { told: {}, at: 0 } }, news: {} };
  const a = changes(day(45), day(45), T, mem); assert.deepEqual(a.list.map(p => p.regs[0]), ['formosa']); const b = changes(day(45), day(70), T + 7 * H, a.mem); assert.deepEqual(b.list.map(p => p.regs[0]).sort(), ['formosa', 'pilar']); assert.match(txt(b.list), /Subió el pronóstico en Pilar: unos 70 mm[^]*antes, 45 mm/);
}
// --- Rutas
{
  const x = (k, s) => ({ k, s, r: '11', t: 'Formosa - Clorinda', p: 'Formosa', o: 'Agua sobre calzada.', up: iso(T), regs: ['formosa', 'asuncion'] });
  const go = (a, b) => changes({ roads: a && { list: a } }, { roads: { list: b } }, T).list;
  assert.equal(go(undefined, [x('a', 'cut')]).length, 0); assert.equal(go([x('a', 'cut')], [x('a', 'cut'), x('b', 'care')]).length, 0);
  const l = go([x('a', 'care')], [x('a', 'cut')]); assert.deepEqual(l[0].regs, ['formosa', 'asuncion']); assert.match(l[0].txt, /Ruta nacional 11 cortada: Formosa - Clorinda \(Formosa, Argentina\)\. Agua sobre calzada\. Vialidad Nacional/);
  assert.match(go([], [{ ...x('a', 'cut'), regs: ['formosa'] }])[0].txt, /\(Formosa\)\. Agua/);
}
// --- Noticias y redes. Ejemplos escritos para probar qué hechos justifican un aviso urgente.
for (const [t, topic] of [
  ['En el barrio Fachini se rompió una barrera de contención y reportan el anegamiento de viviendas junto al canal', 'defensa'], ['En Herradura cedió parcialmente la barrera de contención del puerto y ahora recomiendan la autoevacuación', 'defensa'],
  ['Herradura declara la alerta hídrica por la rotura de la defensa que protege al barrio 8 de Diciembre', 'defensa'], ['Crecida en Clorinda: la intendenta pidió a los vecinos del bajo que se autoevacúen esta noche', 'evacuacion'],
  ['Resistencia ante la crecida del Paraná: el municipio pidió evacuar a las familias del otro lado de las defensas', 'evacuacion'], ['Cortaron el Paseo del Puerto porque el agua ya cubre dos cuadras de la avenida del Parque', 'agua'],
  ['En la ribera ordenan evacuar hoy a más de 200 familias del puerto', 'evacuacion'], ['Ordenan evacuar el camping para evitar una tragedia', 'evacuacion'], ['Ordenan evacuar el predio por riesgo de rotura de la defensa', 'evacuacion'], ['Ordenan evacuar Alberdi y confirman que ya habilitaron los centros del puerto', 'evacuacion'], ['En la costa se rompió la defensa y desde entonces no hay luz en el barrio', 'defensa'],
  ['Ante la crecida del río Paraguay rige la alerta roja y el Gobierno urge evacuar Alberdi', 'evacuacion'], ['¡Alerta roja!: en Alberdi el municipio insta a una evacuación total antes del anochecer', 'evacuacion'], ['Alberdi: en cuatro días buscan evacuar del casco urbano a 5.000 habitantes', 'evacuacion'], ['Evacuaciones preventivas en los campings de Concordia ante la crecida del Río Uruguay', 'evacuacion'],
  ['Córdoba tras el temporal con granizo: desbordó el río Suquía, arrastró varios botes y dañó el embarcadero', 'agua'], ['Hay familias aisladas desde que el arroyo Cululú se desbordó', 'agua'], ['Ante la crecida del Paraná en Resistencia evacúan a varias familias', 'evacuacion'], ['El municipio de Resistencia evacuó anoche a 20 familias del barrio Alvear', 'evacuacion'], ['En Goya piden a vecinos del barrio Evita Bajo que evacúen la zona', 'evacuacion'], ['Resistencia: en la costa descartan cortes, pero igual ordenan evacuar el club', 'evacuacion'], ['Clorinda: a primera hora ordenan evacuar a varias familias y descartan cortes de ruta', 'evacuacion'], ['Inundación en Corrientes: en Paso de la Patria el 85 por ciento del casco urbano está bajo el agua', 'agua'], ['Mojón de Fierro sin reparto de alimentos: el agua cortó ambos accesos terrestres y los comerciantes temen quedarse sin mercadería', 'ruta'],
]) assert.equal(urgent(t)?.topic, topic, t);
for (const t of ['En el NEA las crecidas dejan miles de evacuados y renuevan las alertas por El Niño en plena emergencia', 'La crecida récord del río Paraguay deja más de 10.000 evacuados en todo el Litoral', 'Para alojar a los evacuados la comisión vecinal reclamó la apertura de las escuelas',
  'Goya amplía la asistencia a familias y refuerza sus defensas ante otro pico de crecida', 'En cinco provincias de Argentina las inundaciones obligan a evacuar a miles de personas', 'Tras las inundaciones en Corrientes la Nación financiará un tramo nuevo de las defensas costeras',
  '¿En qué punto podría romperse la defensa de Formosa? Responde el equipo técnico', 'Buscan un acuerdo nacional sobre albergues y protocolos de evacuación', 'En Goya instan a no evacuar sin indicaciones del municipio', 'Buscan evitar que esta noche desborde el arroyo', 'El paseo desbordó de público durante la feria junto al río', 'Los clubes de la costa temen que esta noche el río Suquía se desborde', 'En Concordia el río no desbordó durante la noche', 'En Formosa la escala del río Paraguay marca 10,32 metros durante la jornada de prevención y asistencia', 'Colecta barrial: desde que se rompió la defensa las familias reciben aportes por alias',
  'Durante la noche la defensa resistió la presión y el río retrocedió', 'En Formosa no se ordenó evacuar el mercado', 'Piden al club ayuda para evacuados de las islas', 'El agua de la costa no entró en las casas del muelle', 'Defensa Civil descartó esta mañana la rotura de la defensa',
  'No es necesaria aún la evacuación preventiva del camping', 'Se levanta la orden de evacuación obligatoria en la ribera', 'Refuerzan la base de la defensa del puerto para evitar que colapse', 'Podrían disponer hoy la evacuación obligatoria de la isla', 'A la tarde habilitaron la ruta 11 tras permanecer cortada toda la noche', 'En Clorinda suspendieron la orden de evacuar el club', 'Goya sigue sin necesidad de evacuar, el río baja desde anoche',
  'En Concordia la evacuación obligatoria del puerto quedó sin efecto', 'Según Defensa Civil la evacuación preventiva del mercado fue suspendida', 'En Goya piden evitar una evacuación masiva del puerto', 'Clorinda: ante la crecida buscan evitar que los vecinos deban evacuar la isla', 'Tras medir la crecida descartan la evacuación del puerto de Clorinda', 'En Colón varios vecinos se resisten a evacuar el edificio']) assert.equal(urgent(t), null, t);
{
  const n = (u, t, at = T - H, regs = ['formosa'], o = {}) => ({ u: 'https://x.test/' + u, t, at: iso(at), by: 'NEA HOY', regs, ...o }), W = 'Se rompió la defensa que protege al barrio Fachini', old = [n('0', 'Otra cosa')];
  const C = { news: 'x', social: 'x' }, go = (news, mem) => changes({ checked: C, news: old }, { news }, T, mem);
  assert.equal(changes({ checked: {}, news: [] }, { news: [n(1, W)] }, T).list.length, 0, 'al arrancar no avisa lo ya publicado'); assert.equal(changes({ checked: C, news: [] }, { news: [n(1, W)] }, T).list.length, 1, 'lista vacía, pero ya consultada'); assert.equal(go([...old, n(1, W, T - 4 * H)]).list.length, 0, 'vieja');
  assert.equal(go([...old, n(1, W, T - H, [])]).list.length, 0, 'sin zona'); assert.equal(go([...old, n(1, W, T - H, ['formosa', 'clorinda', 'goya'])]).list.length, 0, 'demasiadas zonas');
  for (const [t, regs, want] of [['Ante la crecida evacúan a varias familias de Alberdi y Pilar y las trasladan en bus a Villeta', ['villeta', 'alberdi', 'pilar'], ['alberdi', 'pilar']], ['Ante la crecida evacúan a varias familias de Alberdi y Pilar: las trasladan en bus a 2 albergues en Villeta', ['villeta', 'alberdi', 'pilar'], ['alberdi', 'pilar']], ['Ante la crecida evacúan a varias familias de Alberdi y Pilar: las trasladan en bus a Villeta y Asunción', ['asuncion', 'villeta', 'alberdi', 'pilar'], ['alberdi', 'pilar']],
    ['Crecida: al amanecer evacúan y trasladan en bus a Villeta a varias familias de Alberdi y Pilar', ['villeta', 'alberdi', 'pilar'], ['alberdi', 'pilar']], ['Evacúan los barrios del puerto: trasladan en bus a varias familias de Alberdi y Pilar a Villeta', ['villeta', 'alberdi', 'pilar'], ['alberdi', 'pilar']], ['Ante la crecida evacúan a varias familias de Alberdi y Pilar: las trasladan en bus a Villeta y a Asunción', ['asuncion', 'villeta', 'alberdi', 'pilar'], ['alberdi', 'pilar']], ['Ante la crecida evacúan a varias familias de Alberdi y Pilar: las trasladan en bus a albergues de Villeta', ['villeta', 'alberdi', 'pilar'], ['alberdi', 'pilar']],
    ['Inundaciones: los camiones llevan ayuda desde Asunción y hoy evacúan a más familias en Villeta y Alberdi', ['asuncion', 'villeta', 'alberdi'], null], ['Por inundaciones cortan la ruta hacia Villeta: en Alberdi y Pilar los muelles siguen sin daños', ['villeta', 'alberdi', 'pilar'], null],
    ['Al anochecer evacúan a varias familias de Alberdi y las trasladan en bus a Villeta', ['villeta', 'alberdi'], ['alberdi', 'villeta']], ['Al anochecer evacúan a varias familias de Alberdi, Pilar y Villeta', ['villeta', 'alberdi', 'pilar'], null], ['Trasladan en bus a Villeta a los evacuados del puerto; hoy evacúan a más familias en Villeta, Alberdi y Pilar', ['villeta', 'alberdi', 'pilar'], null]])
    assert.deepEqual(go([...old, n(1, t, T - H, regs)]).list[0]?.regs.slice().sort() ?? null, want, t); // el pueblo que recibe no cuenta para el límite
  { const z = go([...old, n(1, 'Evacuación obligatoria en el puerto de Concordia a raíz de las inundaciones en Itaqui y Uruguaiana', T - H, ['concordia', 'itaqui', 'uruguaiana'])]).list; assert.deepEqual(z.map(x => [x.regs, x.pri]), [[['concordia'], 3]], 'las ciudades sin avisos no cuentan para el límite'); assert.equal(go([...old, n(1, 'Evacuación obligatoria en el puerto de Itaqui', T - H, ['itaqui'])]).list.length, 0, 'Brasil no recibe avisos');
    const TR = ['concordia', 'itaqui', 'uruguaiana'], r0 = go([...old, n(1, 'Tras las inundaciones evacúan a varias familias en Itaqui y Uruguaiana; el muelle de Concordia sigue sin daños', T - H, TR)]); assert.equal(r0.list.length, 0, 'lo urgente pasa en Brasil'); assert.equal(go([...old, n(2, 'Ante la crecida del río ordenan evacuar la terminal de Concordia', T - H, ['concordia'])], r0.mem).list.length, 1, 'y no tapa el aviso verdadero que llega después');
    for (const t of ['Ordenan evacuar la terminal de Concordia; reportan calles bajo agua en Itaqui y Uruguaiana', 'Avanza la crecida en Concordia y Uruguaiana; al amanecer ordenan evacuar a los vecinos del muelle', 'Itaqui y Uruguaiana, con patios bajo agua, mientras evacúan a más familias en Concordia', 'Al anochecer evacúan a varias familias en Itaqui y Uruguaiana; en Concordia también hay un operativo', 'Al anochecer evacúan a varias familias en Itaqui, Uruguaiana y en Concordia', 'Ante la crecida del río Uruguay: evacúan a más familias en Itaqui y en el puerto viejo de Concordia', 'Esta noche evacúan a más familias en Itaqui y en Concordia 20 familias aisladas esperan un bote']) assert.deepEqual(go([...old, n(1, t, T - H, TR)]).list.map(x => x.regs), [['concordia']], t);
    for (const [t, l] of [['Esta noche evacúan a más familias en Itaqui y en Concordia el río sigue bajando frente al puerto', ['concordia', 'itaqui']], ['Esta noche evacúan a más familias en Itaqui; en Iguazú ya volvió a su cauce el río', ['puerto-iguazu', 'itaqui']]]) assert.equal(go([...old, n(1, t, T - H, l)]).list.length, 0, t);
    assert.equal(go([...old, n(1, 'Al anochecer evacúan a varias familias en Goya; el puerto de Formosa sigue sin daños', T - H, ['goya', 'formosa'])]).list.length, 1, 'sin ciudades de afuera, como siempre'); }
  const r = go([...old, n(1, W), n(2, 'En Formosa cedió la defensa junto al muelle sur')]); assert.equal(r.list.length, 1, 'un aviso por tema'); assert.match(r.list[0].txt, /📰 Noticia de NEA HOY, 28\/12 11:00: Se rompió/); assert.equal(r.list[0].u, 'https://x.test/1');
  assert.equal(go([...old, n(3, W)], r.mem).list.length, 0, 'recordado'); const r2 = go([...old, n(3, 'Anoche cedió la defensa que protege al barrio San Pedro')], r.mem); assert.equal(r2.list.length, 1, 'otro barrio es otro hecho'); assert.equal(go([...old, n(4, W), n(5, 'Se rompió la defensa que protege al barrio San Pedro')], r2.mem).list.length, 0); assert.equal(changes({ checked: C, news: old }, { news: [n(6, W)] }, T + 7 * H, r2.mem).list.length, 0, 'vieja'); assert.deepEqual(Object.keys(changes({}, {}, T + 13 * H, r2.mem).mem.news), []);
  const so = { social: [...old, n(5, W, T - H, ['formosa'], { net: 'Bluesky', by: '@vecina' })] }, z = changes({ checked: C, news: old, social: old }, { news: old, ...so }, T);
  assert.deepEqual([z.list, z.mem.news], [[], {}], 'lo de redes sociales no se avisa');
}
for (const t of YES) assert.ok(urgent(t), t); for (const t of NO) assert.equal(urgent(t), null, t);
// --- Un solo mensaje por persona, solo con sus zonas
{
  const list = [{ regs: ['formosa', 'clorinda'], pri: 2, path: 'lluvia', list: 1, txt: 'Alerta.' }, { regs: ['goya'], pri: 3, u: 'https://x.test/1', list: 1, txt: 'Noticia.' }, { regs: ['formosa', 'herradura'], pri: 0, path: 'nivel', of: 'formosa', txt: 'Nivel.' }];
  const r = render(list, ['clorinda', 'herradura'], 'https://s.test', T);
  assert.equal(r.texts.join('|'), 'Alerta.\nZona: Clorinda.\nhttps://s.test/es/clorinda/lluvia/\n\nNivel.\nhttps://s.test/es/formosa/nivel/\n\nAviso automático, no es una orden oficial. Emergencias: 911 · 106 · 103 · 107'); assert.equal(r.quiet, false);
  assert.equal(render(list, ['herradura'], '', T).quiet, true); assert.equal(render(list, ['salta'], '', T), null); assert.equal(render([{ ...list[0], pri: 1 }], ['formosa'], '', Date.parse('2026-12-29T03:30:00Z')).quiet, true, 'de noche, lo útil llega sin sonido');
  const long = render(Array.from({ length: 12 }, (_, i) => ({ ...list[1], txt: `#${i}#` + 'x'.repeat(700) })), ['goya'], '', T).texts; assert.ok(long.length > 1 && long.every(t => t.length < 4096)); for (let i = 0; i < 12; i++) assert.ok(long.join('').includes(`#${i}#`), 'no se pierde ninguna parte');
  // Los teléfonos son los del país de cada zona.
  const two = [{ regs: ['clorinda', 'asuncion'], pri: 1, path: 'mapa', txt: 'Ruta.' }], end = regs => render(two, regs, '', T).texts[0].split('Emergencias: ')[1];
  assert.equal(end(['asuncion']), '911 · 132 · 141'); assert.equal(end(['clorinda', 'goya']), '911 · 106 · 103 · 107'); assert.equal(end(['clorinda', 'asuncion']), 'Argentina: 911 · 106 · 103 · 107. Paraguay: 911 · 132 · 141');
  assert.match(render([{ ...two[0], regs: ['goya'] }, { ...two[0], regs: ['asuncion'], txt: 'Vencida.' }], ['goya', 'asuncion'], '', T, p => p.txt === 'Vencida.').texts[0], /Emergencias: 911 · 106/, 'lo que ya no sale no suma teléfonos'); assert.equal(render(two, ['asuncion'], '', T, () => true).texts[0], '');
}

// --- El bot completo
const sql = new DatabaseSync(':memory:'); sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
// Las letras del guaraní también son letras: no cortan la palabra.
assert.equal(urgent("Rutaẽ cerrada"), null); assert.equal(urgent("Rutaʼ cerrada"), null); assert.ok(urgent("Ruta cerrada"));
const DB = { prepare: q => { const s = sql.prepare(q), api = a => ({ bind: (...v) => api(v), first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), run: async () => /^SELECT|RETURNING/.test(q) ? { results: s.all(...a) } : { meta: { changes: Number(s.run(...a).changes) } } }); return api([]); }, batch: async l => { const o = []; sql.exec('BEGIN'); try { for (const s of l) o.push(await s.run()); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; } return o; } };
const env = { DB, TELEGRAM_BOT_TOKEN: '1:prueba', ASSETS: { fetch: async () => new Response('no', { status: 404 }) } };
let calls = [], fail = {}; const tele = async (u, o) => { const m = u.split('/').at(-1), b = JSON.parse(o.body); assert.ok(u.startsWith('https://api.telegram.org/bot1:prueba/')); calls.push([m, b]); const f = fail[m] ?? fail[b.chat_id]; if (f === 0) throw new Error('red'); if (f) return Response.json({ ok: false, description: f[1], ...(f[2] && { parameters: { retry_after: f[2] } }) }, { status: f[0] }); return Response.json({ ok: true, result: m === 'getMe' ? { username: 'Prueba_bot' } : true }); };
const io = (now, fetch = tele) => ({ fetch, now: () => new Date(now) }), one = (q, ...a) => sql.prepare(q).get(...a), subs = chat => sql.prepare('SELECT reg FROM tg_subs WHERE chat = ? ORDER BY reg').all(chat).map(r => r.reg);

fail = { setWebhook: [401, 'x'] }; assert.equal(await connect(io(T), env), undefined); const tries = calls.length; assert.equal(await connect(io(T + 6e4), env), undefined); assert.equal(calls.length, tries, 'si falla, espera 10 minutos');
fail = {}; calls = []; assert.equal(await connect(io(T + 11 * 6e4), env), 'Prueba_bot'); const hook = calls.find(c => c[0] === 'setWebhook')[1]; assert.equal(hook.url, BOT.hook); assert.match(hook.secret_token, /^[0-9a-f]{48}$/); assert.equal(hook.max_connections, 1);
assert.deepEqual(calls.map(c => c[0]), ['getMe', 'setWebhook'], 'los textos del bot van en la corrida siguiente');
{ // comandos y descripción: aparte de la conexión, con reintento cada 10 minutos y sin perder la pausa pedida por Telegram
  const cfg = () => JSON.parse(one("SELECT v FROM kv WHERE k = 'tg'").v), at = async m => { calls = []; assert.equal(await connect(io(T + m * 6e4), env), 'Prueba_bot'); assert.ok(cfg().ready); return calls.map(c => c[0]).join(); };
  sql.exec("UPDATE kv SET v = json_set(v, '$.wait', 5) WHERE k = 'tg'"); fail = { setMyDescription: [429, 'x', 5] }; assert.equal(await at(12), 'setMyCommands,setMyDescription'); assert.equal(await at(13), '', 'espera para insistir');
  fail = { setMyCommands: 0 }; assert.equal(await at(23), 'setMyCommands,setMyDescription'); fail = {}; assert.equal(await at(34), 'setMyCommands,setMyDescription'); assert.match(calls[1][1].description, /la Argentina y el Paraguay/); assert.equal(cfg().wait, 5); assert.equal(await at(60), '');
  // Un bot conectado antes de que existiera about sigue conectado: no se vuelve a registrar.
  sql.exec("UPDATE kv SET v = json_remove(v, '$.about', '$.asked', '$.wait') WHERE k = 'tg'"); assert.equal(await at(61), 'setMyCommands,setMyDescription');
}
calls = []; assert.equal(await connect(io(T + 62 * 6e4), env), 'Prueba_bot'); assert.equal(calls.length, 0, 'conecta una sola vez'); assert.equal(await connect(io(T), { DB }), null);
{ // si se corta a la mitad, repite con la misma clave
  const e2 = { DB, TELEGRAM_BOT_TOKEN: '1:prueba' }, saved = one("SELECT v FROM kv WHERE k = 'tg'").v; sql.exec("UPDATE kv SET v = json_remove(v, '$.ready') WHERE k = 'tg'"); calls = [];
  assert.equal(await connect(io(T + 2 * H), e2), 'Prueba_bot'); assert.equal(calls.find(c => c[0] === 'setWebhook')[1].secret_token, hook.secret_token); assert.ok(JSON.parse(one("SELECT v FROM kv WHERE k = 'tg'").v).ready); fail = {}; assert.ok(saved);
}
assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM kv').all()).includes('1:prueba'), 'el token no se guarda');

sql.prepare("INSERT INTO kv VALUES ('latest', ?)").run(JSON.stringify({ regions: { formosa: lv(10.34, 'evacuacion', '2026-12-28T09:00:00-03:00'), asuncion: { lv: { src: 'dmh', day: 1, v: 9.23, at: '2026-12-28T12:00:00-03:00', st: null } } } }));
const post = (body, key = hook.secret_token, o = {}) => { const s = JSON.stringify(body); return new Request('https://x.test/api/telegram', { method: 'POST', body: s, headers: { 'content-type': 'application/json', ...(key && { 'x-telegram-bot-api-secret-token': key }) }, ...o }); };
const chatIs = (id, type = 'private') => ({ id, type }), send = async (text, id = 7) => (await webhook(post({ message: { chat: chatIs(id), text, date: T / 1000 } }), env, SITE, T)).json(), keys = r => r.reply_markup.keyboard.flat().map(k => k.text);
for (const k of ['', 'x', 'f'.repeat(32)]) assert.equal(await webhook(post({ message: { chat: chatIs(7), text: '/start formosa' } }, k), env, SITE), null);
const bad = await worker.fetch(post({}, 'x'), env, {}); assert.equal(bad.status, 404, 'sin la clave, la dirección no existe'); assert.deepEqual(subs(7), []);

let r = await send('/start'); assert.equal(r.method, 'sendMessage'); assert.equal(r.chat_id, 7); assert.match(r.text, /llamá\.\nArgentina: 911 \(policía y emergencias\), 106 \(rescate en el agua\)[^]*\nParaguay: 911 \(policía y emergencias\), 132 \(bomberos voluntarios\), 141 \(emergencias médicas\)\./); assert.match(r.text, /Elegí tu provincia o Paraguay\.$/); assert.equal(keys(r)[0], 'Paraguay ›'); assert.ok(keys(r).includes('Entre Ríos ›') && !keys(r).includes('Itapúa ›'));
r = await send('/start formosa'); assert.deepEqual(subs(7), ['formosa']); assert.match(r.text, /Listo: vas a recibir avisos de Formosa[^]*o cambia de nivel\n[^]*cortan una ruta nacional[^]*10,34 m, nivel de EVACUACIÓN[^]*\/es\/formosa\/\n\nPara ver cómo está tu zona en cualquier momento, tocá «📈 Cómo está ahora»\.\n\nNadie lee este chat\. Si hay peligro, llamá: 911 [^]*107 \(emergencias médicas\)\.$/); assert.doesNotMatch(r.text, /Paraguay:|no tenemos/);
r = await send('/start asuncion', 5); assert.deepEqual(subs(5), ['asuncion']); assert.match(r.text, /avisos de Asunción[^]*altura nueva del río \(una por día\)[^]*No tenemos datos de cortes de rutas en Paraguay ni del nivel de evacuación del río\.[^]*9,23 m\. Dato del 28\/12, DMH Paraguay[^]*\/es\/asuncion\/[^]*llamá: 911 [^]*141 \(emergencias médicas\)\.$/); assert.doesNotMatch(r.text, /cortan una ruta|106/);
for (const [z, si] of [['tigre', false], ['parana', true]]) { r = await send('/start ' + z, 5); assert.equal(/cortan una ruta nacional/.test(r.text), si, z); await send('/baja', 5); } await send('/start asuncion', 5);
r = await send('Paraguay ›', 5); assert.deepEqual(keys(r).slice(0, 8).sort(), ['➕ Alberdi', '➕ Ciudad del Este', '➕ Concepción', '➕ Encarnación', '➕ Filadelfia', '➕ Pilar', '➕ Villeta', '➖ Asunción']); r = await send('/start filadelfia', 5); assert.doesNotMatch(r.text, /altura nueva/); r = await send('/start villeta', 5); assert.match(r.text, /altura nueva del río \(una por día\)/, 'aunque falte la primera medición'); await send('➖ Villeta', 5);
r = await send('concepcion', 5); assert.ok(subs(5).includes('concepcion'), 'Concepción es la ciudad, no la de Entre Ríos'); await send('/start clorinda', 5); assert.match((await send('hola', 5)).text, /Argentina: 911[^]*\nParaguay: 911/); await send('/baja', 5); assert.deepEqual(subs(5), []);
r = await send('Formosa ›'); assert.deepEqual(keys(r).slice(0, 3), ['➕ Clorinda', '➖ Formosa', '➕ Herradura']);
r = await send('➕ Herradura'); assert.match(r.text, /Herradura, referencia: Río Paraguay en Formosa/); r = await send('➕ Salta'); assert.doesNotMatch(r.text, /altura nueva del río/); assert.deepEqual(subs(7), ['formosa', 'herradura', 'salta']);
await send('corrientes'); assert.ok(subs(7).includes('corrientes'), 'escrito a mano, sin mayúsculas'); r = await send('➖ Corrientes'); assert.match(r.text, /Quitamos Corrientes\. Seguís con: /); assert.ok(!subs(7).includes('corrientes'));
r = await send('chaco'); assert.ok(keys(r).includes('➕ Resistencia')); r = await send('📋 Mis zonas'); assert.match(r.text, /Formosa/); r = await send('📈 Cómo está ahora'); assert.match(r.text, /^📍 Formosa\n🌊 Río Paraguay en Formosa: 10,34 m, nivel de EVACUACIÓN[^]*\/es\/formosa\/\n\n📍 Herradura\n[^]*referencia: Río Paraguay en Formosa[^]*📍 Salta\n[^]*No hay medición[^]*\/es\/salta\/\n\nDatos reunidos automáticamente; no es un servicio oficial\. Emergencias: 911 · 106 · 103 · 107$/); assert.doesNotMatch(r.text, /undefined|NaN|null/); assert.deepEqual((await send('/ahora')).text, r.text);
{ // alertas en vigor: al suscribirse y en el botón; con muchas zonas, un solo mensaje de menos de 4096 letras y ninguna zona perdida
  const was = one("SELECT v FROM kv WHERE k = 'latest'").v, D = JSON.parse(was), set = o => sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(JSON.stringify(o)), al = (ev, sev, on, ex) => ({ ev, sev, on: iso(on), ex: iso(ex), regs: ZONES.map(z => z.slug), src: 'SMN' });
  set({ ...D, alerts: [al('Tormentas', 'Severe', T - H, T + 9 * H), al('Viento', 'Moderate', T - 9 * H, T - H)] });
  let q = await send('/start clorinda', 6); assert.match(q.text, /Alerta NARANJA \(SMN\): Tormentas\./); assert.doesNotMatch(q.text, /Viento/, 'lo vencido no se muestra'); assert.match((await send('📈 Cómo está ahora', 6)).text, /Alerta NARANJA \(SMN\): Tormentas\./);
  set({ regions: Object.fromEntries(ZONES.map(z => [z.slug, { lv: { v: 10.34, at: '2026-12-28T09:00:00-03:00', st: 'evacuacion', d24: .14 }, wx: { at: '2026-12-28T11:00-03:00', days: [['2026-12-28', 10], ['2026-12-29', 25.1], ['2026-12-30', 33.9]] } }])), alerts: ['Tormentas', 'Lluvias', 'Viento Zonda'].map(e => al(e, 'Severe', T, T + 30 * H)), checked: {}, roads: { at: iso(T), list: [1, 2, 3].map(n => ({ k: 'r' + n, r: '1' + n, t: 'Un tramo con un nombre bastante largo - Otro lugar ' + n, p: 'Formosa', s: 'cut', up: iso(T), regs: ZONES.map(z => z.slug) })) } });
  for (const z of ZONES.slice(0, 11)) await send('/start ' + z.slug, 6); q = await send('📈 Cómo está ahora', 6); assert.equal(subs(6).length, 10); assert.ok(q.text.length < 4096 && q.text.length > 2500, String(q.text.length)); for (const z of subs(6)) assert.ok(q.text.includes('/es/' + z + '/'), z); assert.equal(q.text.split('📍 ').length, 11);
  // datos rotos o ausentes: siempre contesta, dice que no los pudo leer y la suscripción queda confirmada
  const raw = v => sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(v);
  for (const v of ['{', '{}', 'null', '[]', '5', '']) { raw(v); q = await send('📈 Cómo está ahora', 6); assert.match(q.text, /^No pudimos leer los datos en este momento/, v); for (const z of subs(6)) assert.ok(q.text.includes('/es/' + z + '/')); await send('/baja', 8); q = await send('/start formosa', 8); assert.match(q.text, /^✅ Listo: vas a recibir avisos de Formosa/, v); assert.deepEqual(subs(8), ['formosa']); }
  raw(JSON.stringify({ ...D, regions: { ...D.regions, formosa: { lv: { v: 1, at: 'roto' }, wx: { at: 5, days: 7 } }, clorinda: { lv: { v: 9.58, at: '2026-12-28T09:00:00-03:00', st: 'evacuacion' } } }, alerts: [null, { regs: 5 }, { regs: ['formosa'], on: 'x', ex: 'y' }], roads: { list: [null, 3], provs: 1 } })); await send('/baja', 8); q = await send('/start formosa', 8); assert.match(q.text, /^✅ Listo[^]*\/es\/formosa\//); assert.doesNotMatch(q.text, /undefined|NaN|Invalid/); await send('/start clorinda', 8); q = await send('/ahora', 8); assert.match(q.text, /📍 Clorinda\n🌊 [^\n]*9,58 m[^]*📍 Formosa[^]*\/es\/formosa\//, 'una zona con datos rotos no tapa a las otras'); assert.doesNotMatch(q.text, /undefined|NaN|Invalid/); await send('/baja', 8);
  sql.exec("DELETE FROM kv WHERE k = 'latest'"); assert.match((await send('📈 Cómo está ahora', 6)).text, /^No pudimos leer/); assert.match((await send('/start formosa', 8)).text, /^✅ Listo/); await send('/baja', 8); sql.prepare("INSERT INTO kv VALUES ('latest', ?)").run(was); await send('/baja', 6);
}
r = await send('ayuda, estoy en el techo'); assert.match(r.text, /Nadie lee este chat\. Si hay peligro, llamá: 911/);
for (const z of ZONES) await send('/start ' + z.slug, 8); assert.equal(subs(8).length, 10, 'tope de zonas'); assert.match((await send('/start ' + ZONES.at(-1).slug, 8)).text, /hasta 10 zonas/);
for (const x of ['/start corumba', '/start <b>', 'constructor', '__proto__', '➖ toString']) assert.equal((await send(x, 9)).chat_id, 9); assert.deepEqual(subs(9), []);
assert.equal(await (await webhook(post({ message: { chat: chatIs(9), text: '/start formosa', date: T / 1000 - 700 } }), env, SITE, T)).text(), '{}'); assert.deepEqual(subs(9), [], 'un reintento viejo no vuelve a suscribir');
await webhook(post({ message: { chat: chatIs(-5, 'group'), text: '/start formosa' } }), env, SITE); assert.deepEqual(subs(-5), [], 'solo chats privados'); assert.equal((await webhook(post({ edited_message: {} }), env, SITE)).status, 200); assert.equal((await webhook(post({ message: { chat: chatIs(7), photo: [] } }), env, SITE)).status, 200);
await webhook(post({ my_chat_member: { chat: chatIs(8), new_chat_member: { status: 'kicked' } } }), env, SITE); assert.deepEqual(subs(8), [], 'quien bloquea el bot sale de la lista');

// --- Reparto: de a 25, primero lo urgente, sin perder ni repetir
sql.exec('DELETE FROM tg_subs'); for (let i = 1; i <= 60; i++) sql.prepare('INSERT INTO tg_subs VALUES (?, ?)').run(i, i % 2 ? 'formosa' : 'goya');
sql.exec("INSERT INTO kv VALUES ('turno', 't')");
const put = async (pri, regs, at = T, txt = 'm' + pri, o = {}) => { for (const q of queue(DB, 't', [{ regs, pri, path: 'nivel', txt, ...o }], at)) await q.run(); }, who = () => calls.filter(c => c[0] === 'sendMessage').map(c => c[1].chat_id);
await put(0, ['formosa']); await put(3, ['formosa', 'goya']); await put(0, ['formosa'], T - 2 * H, 'vieja'); for (const q of queue(DB, 'otro', [{ regs: ['goya'], pri: 3, txt: 'x' }], T)) await q.run(); assert.equal(one('SELECT COUNT(*) n FROM tg_out').n, 3, 'sin el turno no anota nada'); assert.equal(one('SELECT COUNT(*) n FROM tg_to').n, 120);
let got = [], asks = 0; const count = { prepare: q => { const w = p => ({ ...p, bind: (...a) => w(p.bind(...a)), first: () => (asks++, p.first()), all: () => (asks++, p.all()), run: () => (asks++, p.run()) }); return w(DB.prepare(q)); }, batch: async l => { const k = asks + 1, r = await DB.batch(l); asks = k; return r; } };
for (const room of [40, 40, 40, 12, 5, 40, 40, 40]) { calls = []; asks = 0; await deliver(io(T), { ...env, DB: count }, SITE, room); assert.ok(calls.length + asks <= room, `${calls.length} + ${asks} de ${room}`); got.push(...calls.map(c => c[1])); }
assert.deepEqual(got.filter(b => b.text.startsWith('m3')).map(b => b.chat_id), Array.from({ length: 60 }, (_, i) => i + 1)); assert.equal(got.filter(b => b.text.startsWith('m0')).length, 30); assert.ok(!got.some(b => b.text.startsWith('vieja')));
assert.ok(got.findLastIndex(b => b.text.startsWith('m3')) < got.findIndex(b => b.text.startsWith('m0'))); assert.equal(got[0].disable_notification, false); assert.equal(got.at(-1).disable_notification, true);
const left = () => one('SELECT COUNT(*) n FROM tg_to').n, odd = Array.from({ length: 30 }, (_, i) => 2 * i + 1), sorted = l => l.toSorted((a, b) => a - b); assert.equal(left(), 0);
const run = (now, room = 40) => (calls = [], deliver(io(now), env, SITE, room)), all = async (from, k) => { const o = []; for (let i = 0; i < k; i++) { await run(from + i * 6e4); o.push(...who()); } return o; };
await run(T); assert.equal(one('SELECT COUNT(*) n FROM tg_out').n, 0, 'lo repartido se borra');
{ // Suma por grupo y por corrida, con cambio de dia a medianoche UTC.
  const daily = () => JSON.parse(one("SELECT v FROM kv WHERE k = 'tgDia'").v);
  assert.deepEqual(daily(), { '2026-12-28': 90 });
  const sendOne = async at => { await put(3, ['formosa'], at); sql.exec('DELETE FROM tg_to WHERE chat <> 1'); await run(at); };
  await sendOne(T + 9 * H); assert.deepEqual(daily(), { '2026-12-28': 90, '2026-12-29': 1 });
  await sendOne(T + 40 * 24 * H); assert.deepEqual(daily(), { '2026-12-29': 1, '2027-02-06': 1 });
  sql.exec("UPDATE kv SET v = '{' WHERE k = 'tgDia'");
  await sendOne(T); assert.deepEqual(daily(), { '2026-12-28': 1 });
}
{ // cada falla por su lado; nadie recibe dos veces
  const err = console.error; let logged = 0; console.error = () => logged++; await put(3, ['formosa']); fail = { 5: [403, 'Forbidden: bot was blocked by the user'], 13: [429, 'Too Many Requests', 120], 3: [400, 'Bad Request: message text is empty'] }; await run(T); console.error = err; assert.equal(logged, 1);
  assert.deepEqual(JSON.parse(one("SELECT v FROM kv WHERE k = 'tgDia'").v), { '2026-12-28': 1 + who().length - 3 });
  const done = who().filter(c => c !== 13); assert.deepEqual(subs(5), []); assert.deepEqual(subs(3), ['formosa']); fail = {}; await put(3, ['goya']); await run(T + 6e4); assert.equal(who().length, 0, 'mientras Telegram pide esperar, no sale nada, ni lo nuevo'); sql.exec('DELETE FROM tg_out WHERE id = (SELECT MAX(id) FROM tg_out)');
  done.push(...await all(T + 12e4, 3)); assert.deepEqual(sorted(done), odd); assert.equal(left(), 0);
}
sql.exec("UPDATE kv SET v = json_remove(v, '$.wait') WHERE k = 'tg'");
{ // la fuente corrige la medición de una ciudad mientras el aviso espera
  const was = one("SELECT v FROM kv WHERE k = 'latest'").v, at = '2026-12-28T09:00:00-03:00', pon = (v, st) => sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(JSON.stringify({ regions: { formosa: lv(v, st, at) } })), esp = (txt, n) => put(3, ['formosa'], T, txt, { of: 'formosa', at, n, st: n });
  await esp('falsa', 'evacuacion'); pon(7, 'bajo_alerta'); assert.deepEqual(await all(T, 2), [], 'el nivel desmentido no sale'); assert.equal(left(), 0);
  await esp('primera', 'evacuacion'); await esp('corregida', 'bajo_alerta'); await vencer(DB, [{ of: 'formosa', paso: 1 }], 'turno', 't').run(); await esp('segunda', 'evacuacion'); pon(10.9, 'evacuacion');
  const lee6 = async () => { let s = ''; for (let i = 0; i < 6; i++) { await run(T + i * 6e4); s += JSON.stringify(calls); } return s; }; let todo = ''; for (let i = 0; i < 6; i++) { await run(T + i * 6e4); todo += JSON.stringify(calls); } assert.match(todo, /segunda/); assert.doesNotMatch(todo, /primera|corregida/, 'va y vuelve: solo el último'); assert.equal(left(), 0);
  // La fuente deja de decir el nivel, con la misma medición o con una más nueva: la evacuación sale igual.
  for (const x of [at, '2026-12-28T12:00:00-03:00']) { await esp('sigue', 'evacuacion'); sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(JSON.stringify({ regions: { formosa: lv(9, null, x) } })); assert.match(await lee6(), /sigue/, x); }
  // Corrige la altura sin cambiar el nivel: sale con la altura corregida, aunque la hora venga escrita de otra forma.
  const [nuevo] = changes({ regions: { formosa: lv(8, 'alerta', '2026-12-28T06:00:00-03:00') } }, { regions: { formosa: lv(9, 'evacuacion', at) } }, T).list; for (const q of queue(DB, 't', [nuevo], T)) await q.run(); sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(JSON.stringify({ regions: { formosa: lv(8.6, 'evacuacion', '2026-12-28T12:00:00.000Z') } }));
  todo = await lee6(); assert.match(todo, /🔴 SUBIÓ DE NIVEL: Río Paraguay en Formosa: 8,60 m, nivel de EVACUACIÓN\. Medido 28\/12 09:00, Prefectura Naval vía RíoAlert\. La fuente corrigió este dato\./); assert.doesNotMatch(todo, /9,00 m|Subió 100 cm/); assert.equal(left(), 0);
  // Y si después llega otra más nueva con el mismo nivel, sale esa: ni la corregida ni la desmentida.
  for (const q of queue(DB, 't', [nuevo], T)) await q.run(); sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(JSON.stringify({ regions: { formosa: lv(8.7, 'evacuacion', '2026-12-28T12:00:00-03:00') } })); todo = await lee6(); assert.match(todo, /🔴 SUBIÓ DE NIVEL: Río Paraguay en Formosa: 8,70 m, nivel de EVACUACIÓN\. Medido 28\/12 12:00/); assert.doesNotMatch(todo, /9,00 m|corrigió/);
  // Un récord sin nivel, con una evacuación en espera: no la reemplaza, y cuando se confirma el nivel salen los dos.
  { const t0 = '2026-12-28T06:00:00-03:00', t1 = '2026-12-28T07:00:00-03:00', E = 'evacuacion', de = (a, b) => changes({ regions: { formosa: a } }, { regions: { formosa: b } }, T).list, [sube] = de(lv(8, 'alerta', t0), lv(10.7, E, t1)), [rec] = de(lv(10.7, E, t1), lv(10.74, null, at));
    assert.equal(sube.paso, 1); assert.equal(rec.paso, undefined); assert.equal(rec.st, ''); for (const q of queue(DB, 't', [sube], T)) await q.run(); await vencer(DB, [rec], 'turno', 't').run(); for (const q of queue(DB, 't', [rec], T)) await q.run();
    pon(10.74, E); assert.deepEqual(de(lv(10.74, null, at), lv(10.74, E, at)), []); todo = await lee6(); assert.match(todo, /🔴 SUBIÓ DE NIVEL: Río Paraguay en Formosa: 10,74 m, nivel de EVACUACIÓN/); assert.match(todo, /Superó el máximo de 1983/); assert.equal(left(), 0);
    // Si además corrige la altura, no queda la desmentida ni un récord falso.
    for (const q of queue(DB, 't', [rec], T)) await q.run(); pon(9, E); todo = await lee6(); assert.match(todo, /9,00 m, nivel de EVACUACIÓN.*La fuente corrigió este dato/); assert.doesNotMatch(todo, /10,74|máximo/); assert.equal(left(), 0); }
  // El máximo histórico se vuelve a decir solo si la última altura también lo supera.
  const [max] = changes({ regions: { formosa: lv(10.7, 'evacuacion', '2026-12-28T06:00:00-03:00') } }, { regions: { formosa: lv(10.8, 'evacuacion', at) } }, T).list; assert.match(max.txt, /Superó el máximo de 1983/); for (const [v, si] of [[10.9, true], [10.6, false]]) assert.equal(/10,[69]0 m.*Superó el máximo/.test(corregido(max, lv(v, 'evacuacion', '2026-12-28T12:00:00-03:00').lv).txt), si);
  sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(was);
}
{ // Telegram caído
  await put(3, ['formosa']); fail = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i + 1, 0])); await run(T); assert.equal(who().length, 5, 'no insiste'); fail = {}; const done = await all(T + 6e4, 3); assert.deepEqual(sorted(done), odd.filter(c => c !== 5)); assert.equal(left(), 0);
}
{ // quien falla y después se da de baja no traba la fila; quien quita la zona no la recibe
  await put(3, ['formosa']); fail = { 1: [500, 'x'] }; await run(T); fail = {}; sql.exec('DELETE FROM tg_subs WHERE chat IN (1, 59)'); await put(3, ['goya']); const done = await all(T + 6e4, 4); assert.ok(!done.includes(1) && !done.includes(59)); assert.equal(done.filter(c => c % 2 === 0).length, 30); assert.equal(left(), 0);
  sql.exec("INSERT INTO tg_subs VALUES (1, 'formosa'), (59, 'formosa')");
}
{ // aviso largo: sigue desde el mensaje que falta, aunque entre uno por minuto o falle a la mitad
  const list = Array.from({ length: 12 }, (_, i) => ({ regs: ['formosa'], pri: 3, path: 'nivel', txt: `#${i}#` + 'x'.repeat(700), ...(i === 11 && { until: T + 3e4 }) })), add = async () => { for (const q of queue(DB, 't', list, T)) await q.run(); sql.exec('DELETE FROM tg_to WHERE chat <> 7'); }, n = render(list, ['formosa'], SITE, T).texts.length; assert.equal(n, 3);
  await add(); const seen = []; for (let i = 0; i < 4; i++) { await run(T, 4); assert.ok(calls.length <= 1); seen.push(...calls.map(c => c[1].text)); } assert.deepEqual(seen, render(list, ['formosa'], SITE, T).texts); assert.equal(left(), 0);
  // Si falla el primer guardado, se repite solo el guardado.
  await add(); calls = []; let saves = 0;
  const db = { ...DB, batch: async l => { if (calls.length && ++saves === 1) throw new Error('base ocupada'); return DB.batch(l); } };
  await deliver(io(T), { ...env, DB: db }, SITE, 40); assert.equal(saves, 2);
  await deliver(io(T), env, SITE, 40); assert.equal(calls.length, n); assert.equal(left(), 0);
  await add(); let k = 0; const flaky = { fetch: (u, o) => ++k === 2 ? Promise.reject(new Error('red')) : tele(u, o), now: () => new Date(T) }; calls = []; await deliver(flaky, env, SITE, 40); assert.equal(calls.length, 1); const first = calls[0][1].text; await run(T + 6e4); assert.equal(calls.length, 2); const text = first + calls.map(c => c[1].text).join(''); for (let i = 0; i < 12; i++) assert.equal(text.split(`#${i}#`).length - 1, i === 11 ? 0 : 1, 'cada parte una vez; la vencida, ninguna'); assert.equal(left(), 0);
  sql.exec("DELETE FROM tg_subs WHERE chat > 5"); for (let i = 0; i < 5; i++) sql.exec(`INSERT INTO tg_subs VALUES (${100 + i}, 'formosa')`); const big = Array.from({ length: 40 }, (_, i) => ({ regs: ['formosa'], pri: 3, path: 'nivel', txt: `#${i}#` + 'x'.repeat(790) })); for (const q of queue(DB, 't', big, T)) await q.run(); sql.exec('DELETE FROM tg_to WHERE chat < 100');
  let total = 0; for (let i = 0; i < 6; i++) { await run(T); total += calls.length; } assert.equal(total, 5 * render(big, ['formosa'], SITE, T).texts.length, 'cinco personas con más mensajes que lugar'); assert.equal(left(), 0);
  sql.exec('DELETE FROM tg_subs'); for (let i = 1; i <= 60; i++) sql.prepare('INSERT INTO tg_subs VALUES (?, ?)').run(i, i % 2 ? 'formosa' : 'goya');
}
{ // cinco que siempre fallan no tapan a los demás
  await put(3, ['formosa']); sql.exec('DELETE FROM tg_to WHERE chat > 13'); fail = Object.fromEntries([1, 3, 7, 9, 11].map(c => [c, [500, 'x']])); sql.exec("INSERT INTO tg_subs VALUES (5, 'formosa') ON CONFLICT DO NOTHING; DELETE FROM tg_to WHERE chat = 5"); await run(T); assert.deepEqual(sorted(who()), [1, 3, 7, 9, 11]); await run(T + 6e4); assert.equal(who()[0], 13); await run(T + 12e4); assert.equal(who().length, 0, 'cada vez espera más'); fail = {}; assert.deepEqual(sorted(await all(T + 24e4, 2)), [1, 3, 7, 9, 11]); assert.equal(left(), 0);
}
{ // cuando Telegram pide esperar, los que iban por la mitad también paran
  const long = Array.from({ length: 20 }, (_, i) => ({ regs: ['formosa'], pri: 3, path: 'nivel', txt: `#${i}#` + 'x'.repeat(700) })); for (const q of queue(DB, 't', long, T)) await q.run(); sql.exec('DELETE FROM tg_to WHERE chat NOT IN (1, 3)'); fail = { 1: [429, 'x', 120] }; await run(T); assert.deepEqual(who(), [1, 3]); fail = {}; sql.exec("UPDATE kv SET v = json_remove(v, '$.wait') WHERE k = 'tg'"); await run(T); const n = render(long, ['formosa'], SITE, T).texts.length; assert.equal(who().length, 2 * n - 1); assert.equal(left(), 0);
}
{ // si alguien quita una zona a mitad de un aviso largo, lo que falta de las otras le llega igual
  sql.exec("INSERT INTO tg_subs VALUES (200, 'formosa'), (200, 'goya')"); const two = ['formosa', 'goya'].map(z => ({ regs: [z], pri: 3, path: 'nivel', txt: z + 'x'.repeat(1100) + z + 'y'.repeat(900) })); for (const q of queue(DB, 't', two, T)) await q.run(); sql.exec('DELETE FROM tg_to WHERE chat <> 200');
  await run(T, 4); assert.match(calls[0][1].text, /^formosa/); sql.exec("DELETE FROM tg_subs WHERE chat = 200 AND reg = 'formosa'"); await run(T, 4); assert.match(calls[0]?.[1].text, /^goya/); await run(T); assert.equal(left(), 0);
}
{ // dos avisos para la misma persona: de a uno y en orden
  sql.exec("INSERT INTO tg_subs VALUES (200, 'formosa')"); await put(1, ['formosa'], T, 'segundo'); await put(3, ['formosa'], T, 'primero'); sql.exec('DELETE FROM tg_to WHERE chat <> 200'); let open = 0, top = 0; calls = []; await deliver({ now: () => new Date(T), fetch: async (u, o) => { top = Math.max(top, ++open); await new Promise(r => setTimeout(r, 2)); open--; return tele(u, o); } }, env, SITE, 40); assert.equal(top, 1); assert.deepEqual(calls.map(c => c[1].text.split('\n')[0]), ['primero', 'segundo']); sql.exec('DELETE FROM tg_subs WHERE chat = 200');
}
{ // token anulado
  await put(3, ['formosa']); fail = { 1: [401, 'Unauthorized'] }; await run(T); assert.equal(JSON.parse(one("SELECT v FROM kv WHERE k = 'tg'").v).ready, false); fail = {}; assert.equal(await connect(io(T + 6e4), env), undefined); assert.equal(await connect(io(T + 11 * 6e4), env), 'Prueba_bot', 'se vuelve a conectar solo'); await all(T, 3); assert.equal(left(), 0);
}
{ // token nuevo: hasta que Telegram lo acepta, vale la clave anterior
  const e2 = { DB, TELEGRAM_BOT_TOKEN: '1:prueba-2' }, tele2 = (u, o) => tele(u.replace('prueba-2', 'prueba'), o), says = async key => (await webhook(post({ message: { chat: chatIs(7), text: '/start', date: T / 1000 } }, key), env, SITE, T))?.status; fail = { setWebhook: [500, 'x'] }; calls = []; assert.equal(await connect(io(T, tele2), e2), undefined); const next = calls.find(c => c[0] === 'setWebhook')[1].secret_token; assert.notEqual(next, hook.secret_token); assert.equal(await says(hook.secret_token), 200); assert.equal(await says(next), 200);
  fail = {}; assert.equal(await connect(io(T + H, tele2), e2), 'Prueba_bot'); assert.equal(await says(hook.secret_token), undefined); assert.equal(await says(next), 200); assert.equal(await connect(io(T + 2 * H), env), 'Prueba_bot');
}
{ // alturas: con una más nueva, la anterior no sale; un cambio de nivel, solo si sigue vigente
  const older = { of: 'formosa', at: '2026-12-28T06:00:00-03:00' }; await put(0, ['formosa'], T, 'rutina', older); await put(3, ['formosa'], T, 'ya no', { ...older, st: 'alerta' }); await put(3, ['goya'], T, 'vencida', { until: T - 1 }); await all(T, 4); assert.equal(who().length, 0); assert.equal(left(), 0);
  await put(3, ['formosa'], T, 'sigue', { ...older, st: 'evacuacion' }); assert.equal((await all(T, 3)).length, 30); await put(3, ['formosa'], T, 'otra', { of: 'formosa', at: '2026-12-28T09:00:00-03:00', st: 'x' }); assert.equal((await all(T, 3)).length, 30, 'la última siempre sale');
}
calls = []; await put(3, ['formosa']); await deliver(io(T), env, SITE, 3); assert.equal(calls.length, 0, 'sin lugar en este minuto, espera al próximo'); await all(T, 3); await send('/baja', 7); assert.deepEqual(subs(7), []); assert.equal(one('SELECT COUNT(*) n FROM tg_to WHERE chat = 7').n, 0);

// --- Una corrida real del Worker: llega una medición nueva y le escribe solo a quien sigue esa zona
sql.exec('DELETE FROM tg_subs'); sql.prepare("INSERT INTO tg_subs VALUES (7, 'formosa'), (9, 'goya')").run();
const gauges = REGIONS.filter(r => r.gauge), tasks = ['levels', 'dmh', 'dmhfc', 'sgb', 'sg', 'salto', 'details', 'flow', 'weather', 'dry', 'quakes', 'alertsSmn', 'alertsWmo', 'news', 'news2', 'social', 'gdacs', 'roads', 'ina', 'calc'];
const state = { v: 1, regions: Object.fromEntries(gauges.map(r => [r.slug, { lv: { v: 8, at: '2026-12-28T09:00:00-03:00', a: 7.8, e: 8.3, st: 'alerta' } }])), alerts: [], news: [], social: [], quakes: [], gdacs: [], errors: {}, checked: Object.fromEntries(tasks.map(k => [k, iso(T)])) };
sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(JSON.stringify(state));
let gaugeNow = { valor: 8.4, medidoEn: '2026-12-28T12:00:00-03:00' }; const real = globalThis.fetch; globalThis.fetch = async (u, o) => String(u).startsWith('https://api.telegram.org/') ? tele(u, o) : Response.json({ datos: gauges.map(r => ({ localidad: { id: r.gauge, niveles: { alerta: 7.8, evacuacion: 8.3 } }, estado: { ultima: r.slug === 'formosa' ? gaugeNow : { valor: 8, medidoEn: '2026-12-28T09:00:00-03:00' }, estadoNiveles: r.slug === 'formosa' && gaugeNow.valor > 8.3 ? 'evacuacion' : 'alerta', variacionM: {} } })) });
try {
  // Aunque todo redirija, no pasa de 50 consultas entre internet y D1. slot: un minuto en el que toca esa tarea.
  const slot = task => { for (let t = T; t < T + 864e5; t += 6e4) for (const line of ['A', 'B']) if (due(new Date(t), line) === task) return { scheduledTime: t, line }; };
  const normal = globalThis.fetch, was = one("SELECT v FROM kv WHERE k = 'latest'").v; let net = 0; asks = 0; globalThis.fetch = async (u, o) => { net++; if (String(u).startsWith('https://api.telegram.org/')) return normal(u, o); assert.equal(o.redirect, 'manual'); return new Response(null, { status: 302, headers: { location: '/otra' + net } }); };
  const mute = console.error; console.error = () => {};
  for (const again of [false, true]) for (const task of tasks) {
    net = asks = 0; sql.exec(`DELETE FROM kv WHERE k IN (${again ? '' : "'tg', "}'turno')`); if (again) sql.exec("UPDATE kv SET v = json_remove(v, '$.about', '$.asked') WHERE k = 'tg'"); /* bot sin conectar, o conectado y sin sus textos */
    sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(JSON.stringify({ ...state, checked: { ...state.checked, [task]: iso(T - 90 * 864e5) } }));
    let retries = 0;
    if (again) sql.prepare("INSERT INTO kv VALUES ('turno', ?)").run(Date.now() + ':otro');
    // Mientras otro tiene el turno no vuelve a traer los datos.
    const db = { ...count, batch: async l => {
      const r = await count.batch(l);
      if (again && retries < 8) assert.deepEqual(r.map(x => x.results.length), [0, 0, 0, 0]);
      return r;
    } };
    await worker.scheduled(slot(task), { ...env, B: {}, DB: db, wait: ms => {
      if (ms === 5000 && ++retries === 8) sql.exec("DELETE FROM kv WHERE k = 'turno'");
    } });
    assert.equal(retries, again ? 8 : 0);
    const s = JSON.parse(one("SELECT v FROM kv WHERE k = 'latest'").v), e = s.errors[task] || Object.keys(s.down || {}).length;
    if (task === 'calc') assert.equal(s.checked.calc, iso(slot(task).scheduledTime));
    else { assert.ok(e, task + ' tiene que correr y fallar'); assert.ok(net > 4); }
    assert.ok(net + asks + 1 <= 50, /* y la llamada a la línea B */ `${task}: ${net} + ${asks}`);
  }
  console.error = mute;
  // Si falla la limpieza del bot, los datos y el aviso nuevo se guardan igual.
  globalThis.fetch = normal; sql.exec("DELETE FROM kv WHERE k = 'turno'; DELETE FROM tg_out; DELETE FROM tg_to; DELETE FROM kv WHERE k = 'tgMem'"); sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(was);
  const sick = { prepare: q => /^DELETE FROM tg_out/.test(q) ? { bind: () => ({ run: async () => { throw new Error('tg'); } }) } : DB.prepare(q), batch: DB.batch }; console.error = () => {}; calls = [];
  await worker.scheduled({ scheduledTime: T }, { ...env, DB: sick }); console.error = mute; assert.equal(JSON.parse(one("SELECT v FROM kv WHERE k = 'latest'").v).regions.formosa.lv.v, 8.4); assert.equal(one('SELECT COUNT(*) n FROM tg_to').n, 1); assert.deepEqual(who(), []); assert.equal(one("SELECT v FROM kv WHERE k = 'turno'"), undefined, 'suelta el turno');
  const reset = () => { sql.exec("DELETE FROM tg_out; DELETE FROM tg_to; DELETE FROM kv WHERE k = 'tgMem'"); sql.prepare("UPDATE kv SET v = ? WHERE k = 'latest'").run(was); };
  // Si se guardó y solo se perdió la respuesta, el aviso sale una sola vez.
  reset(); let nth = 0; calls = []; await worker.scheduled({ scheduledTime: T }, { ...env, DB: { ...DB, batch: async l => { const r = await DB.batch(l); if (++nth === 2) throw new Error('sin respuesta'); return r; } } }); assert.deepEqual(who(), []); assert.equal(one("SELECT v FROM kv WHERE k = 'turno'"), undefined); await worker.scheduled({ scheduledTime: T + 6e4 }, env); assert.deepEqual(who(), [7]); assert.equal(one('SELECT COUNT(*) n FROM tg_to').n, 0); assert.equal(one("SELECT v FROM kv WHERE k = 'turno'"), undefined);
  reset(); calls = []; await worker.scheduled({ scheduledTime: T }, env); assert.deepEqual(who(), [7]); calls = calls.filter(c => c[0] === 'sendMessage'); assert.match(calls[0][1].text, /^🔴 SUBIÓ DE NIVEL: Río Paraguay en Formosa: 8,40 m, nivel de EVACUACIÓN/); assert.equal(calls[0][1].disable_notification, false);
  assert.equal(JSON.parse(one("SELECT v FROM kv WHERE k = 'latest'").v).bot, 'Prueba_bot');
  assert.equal(one('SELECT COUNT(*) n FROM tg_to').n, 0);
  // Con el bot caído, el cambio queda anotado y sale cuando vuelve.
  sql.exec("UPDATE kv SET v = json_set(v, '$.ready', json('false'), '$.at', " + (T + 3e5) + ") WHERE k = 'tg'"); gaugeNow = { valor: 8.1, medidoEn: '2026-12-28T12:04:00-03:00' }; calls = []; await worker.scheduled({ scheduledTime: T + 3e5 }, env); assert.equal(calls.length, 0); assert.equal(one('SELECT COUNT(*) n FROM tg_to').n, 1);
  await worker.scheduled({ scheduledTime: T + 9e5 }, env); assert.match(calls.find(c => c[0] === 'sendMessage')[1].text, /^🟢 BAJÓ DE NIVEL/); calls = []; await worker.scheduled({ scheduledTime: T + 12e5 }, env); assert.deepEqual(who(), [], 'no repite'); calls = [];
  await worker.scheduled({ scheduledTime: T + 15e5 }, { ...env, TELEGRAM_BOT_TOKEN: undefined }); assert.ok(!('bot' in JSON.parse(one("SELECT v FROM kv WHERE k = 'latest'").v)), 'sin token no hay botón en la página'); assert.equal(calls.length, 0);
} finally { globalThis.fetch = real; }
console.log('telegram: todas las pruebas pasaron');
