// Entrada del Worker que junta los datos (la página usa worker.js directo).
// Una instancia nueva tiene que compilar todas las expresiones y funciones la primera vez que las usa, y eso solo ya pasaba los 10 ms de CPU por corrida del plan gratuito.
// Acá se hace antes, al cargar el programa, que tiene su propio límite (1 segundo): se corren las tareas de todos los días con datos inventados.
// No sale nada a internet ni a la base, y lo que se arma se tira. Si algo de esto falla, la corrida anda igual, solo que más lenta.
import worker, { makeIO } from './worker.js';
import { ensayo } from './ensayo-pdf.js';
import { lineC, nextC } from './linea.js';
import { ina, ideam, map, reports, sia } from './estaciones.js';
import { ifrc, ops, gob } from './oficial.js';
import catalog from '../config/estaciones.json' with { type: 'json' };
import { rotation, emptyState, historyKey, puerto, run } from './collect.js';
import { head, headQuery, load, loadQuery, store, NOTIFY } from './state.js';
import { changes, urgent } from './telegram.js';
import { pending, queue, queueC } from './bot.js';
import { archivar, novedades } from './medidores.js';
import { REGIONS } from '../config/regions.js';
import { MEDIDORES } from '../config/medidores.js';
import { CELLS } from '../config/rivers.js';

const T = Date.parse('2026-12-28T12:10:00Z'), iso = h => new Date(T - h * 36e5).toISOString(), hour = i => iso(24 - i).slice(0, 13) + ':00', day = i => iso(24 * (7 - i)).slice(0, 10);
const TITLES = ['El río Paraguay llegó a los 10,20 metros en Formosa y evacuaron a 300 familias del barrio San Martín', 'Se rompió la defensa costera en Clorinda: ordenan evacuar el barrio Porteño Norte', 'Corte total en la ruta 11 por el agua entre Resistencia y Formosa', 'Alerta naranja por tormentas fuertes en Corrientes y Chaco', 'Temporal en Mendoza – cayeron árboles en la avenida San Martín', 'Emiten un aviso – habría ráfagas y lluvia de críticas', 'Superó el nivel de alerta el arroyo, dicen – sin lluvia',
  'Evacúan familias en Pilar y Villeta, departamento Central', 'Inundaciones en Villeta – llega ayuda desde Formosa',
  'Ola de calor: temperaturas récord y cortes de luz en Asunción', 'Incendio forestal en Chile deja miles de evacuados', 'Enchente em Corumbá deixa famílias desabrigadas no Brasil', 'Inundaciones en Lima, Perú, y huaicos en Piura', 'El gobernador visitó la obra de la defensa en Pilar', 'Fútbol: Messi en el festival', '“Vamos a volver”, dijo una vecina', 'Milei: “No hay plata” para la emergencia hídrica'];
const RSS = '<?xml version="1.0"?><rss><channel>' + TITLES.map((t, i) => `<item><title><![CDATA[${t} &amp; m&aacute;s]]></title><link>https://a.org/${i}</link><description>&lt;p&gt;${t}. Hay ${i} albergues.&lt;/p&gt;</description><pubDate>${new Date(T - i * 36e5).toUTCString()}</pubDate></item>`).join('') + '</channel></rss>';
const CAP = i => `<?xml version="1.0"?><alert><info><event>Tormenta ${i}</event><severity>Severe</severity><onset>${iso(1)}</onset><expires>${iso(-9)}</expires><description>Lluvia fuerte</description><area><polygon>-20,-65 -20,-50 -35,-50 -35,-65 -20,-65</polygon></area></info></alert>`;
const WMO = '{"itemCount": 120, "lastUpdated": "2026-12-28 12:00:00", "items": [' + Array.from({ length: 120 }, (_, i) => `{"id": "urn:oid:2.49.0.1.${i % 4 ? 840 : 600}.0.2026.12.28.10.${i % 60}.${i >> 1}", "event": "Tormenta", "headline": "Lluvia en Central", "sent": "2026-12-28 10:00:00", "expires": "2026-12-29 12:00:00", "areaDesc": "Central, Ñeembucú", "s": 3}`).join(', ') + ']}';
const ANSWERS = [
  [/spreadsheets/, () => 'filtro-provincia,filtro-ruta,filtro-tramo,estado,calzada,extension,conoce-mas,observaciones,actualizado\nProvincia,Ruta,Tramo,Estado,Calzada,Km,Conoce mas,Observaciones,Actualizado\n' + 'Formosa,11,Formosa,HABILITADA,,,,,\n'.repeat(50)],
  [/gov\.py\/publicaciones/, () => '<html>' + '<a href="https://www.meteorologia.gov.py/wp-content/uploads/2026/12/Boletin_Pronostico_RioParaguay_20261228.pdf">Tendencia</a>'.repeat(3) + '</html>'],
  [/meteorologia/, () => REGIONS.filter(r => r.dmh).map(r => '<tr><span>Puerto</span><span>28-12-2026</span><span>5 m</span><span>3 cm</span><a href="?code=' + r.dmh + '">').join('')],
  [/sace\.sgb/, () => { const n = Array.from({ length: 600 }, (_, i) => 599 - i), z = Date.parse('2026-12-28T12:00:00Z'); return '<h2>1.300 Cota (cm)</h2>Última medição: <b>28/12/2026 09:00</b>' + REGIONS.filter(r => r.sgb).map(r => r.name) + ' Cota de alerta &gt;= 800 </div> Cota de inundação &gt;= 900 </div>const labels = [' + n.map(i => `'${new Date(z - i * 9e5 - 108e5).toISOString().slice(0, 19).replace('T', ' ')}'`).join(', ') + '];const valoresCota = [' + n.map(i => (1300 - i).toFixed(2)).join(', ') + '];'; }],
  [/saltogrande\.org\/datos/, u => `datos_estacion_csv.php?${u.match(/estacion=\w+/)[0]}"$.jqplot('charthidro', [[` + Array.from({ length: 400 }, (_, i) => `["${new Date(T - i * 9e5 - 108e5).toISOString().slice(0, 16).replace('T', ' ')}:00",${(12 - i / 100).toFixed(2)}]`).join() + ']], {'],
  [/calibrados/, u => ({ forecast_date: iso(1), series: [{ series_id: u.includes('/312/') ? 3127 : 1540,
    pronosticos: ['inferior', 'main', 'superior'].map((qualifier, i) => ({ qualifier, timestart: iso(-24), valor: 6 + i })) }] })],
  // Los 45 niveles llegan hasta ayer. Las primeras ventanas de cinco días no tienen toda la lluvia.
  [/localidades\//, () => ({ datos: { serie: { desde: day(-38), valores: Array.from({ length: 45 }, (_, i) => i === 12 ? null : 5 + i / 20) } } })],
  [/flood-api/, () => Object.values(CELLS).map(([latitude, longitude]) => ({ latitude, longitude, daily: { time: Array.from({ length: 60 }, (_, i) => day(i - 38)), river_discharge: Array(60).fill(500) } }))],
  [/past_days=90/, () => REGIONS.map(r => ({ latitude: r.lat, longitude: r.lon, daily: { time: Array.from({ length: 90 }, (_, i) => day(i - 83)), precipitation_sum: Array.from({ length: 90 }, (_, i) => i % 4 ? 0 : 12.5) } }))],
  [/wp-json/, () => TITLES.map((t, i) => ({ date_gmt: iso(i).slice(0, 19), link: 'https://b.org/' + i, title: { rendered: t } }))],
  [/bsky/, () => ({ posts: TITLES.slice(0, 10).map((t, i) => ({ uri: 'at://x/' + i, author: { handle: 'vecino.ar' }, record: { createdAt: iso(i), text: t + ' https://t.co/x #Formosa' } })) })],
  [/mastodon/, () => TITLES.map((t, i) => ({ url: 'https://m.org/' + i, created_at: iso(i), account: { acct: 'vecina@m.org' }, content: `<p>${t}</p>` }))],
  [/CAP\/AR\.php/, () => '<rss><channel>' + [1, 2, 3].map(i => `<link>https://ssl.smn.gob.ar/feeds/CAP/x/${i}_Llanura_.xml</link>`).join('') + '</channel></rss>'],
  [/feeds\/CAP/, () => CAP(1)], [/py-dmh-es/, () => CAP(2).replace(/<(\/?)(?=[a-z])/g, '<$1cap:')], [/wmo_all/, () => WMO],
  [/localidades$/, () => ({ fuentes: [{ id: 'pna', actualizadoEn: iso(3), estado: 'sin_respuesta' }], datos: REGIONS.filter(r => r.gauge).map((r, i) => ({ localidad: { id: r.gauge, niveles: { alerta: 7.8, evacuacion: 8.3 } }, estado: { ultima: { valor: 5 + i / 20, medidoEn: iso(2) }, estadoNiveles: 'alerta', variacionM: { h24: .1, h72: .3 } } })) })],
  [/open-meteo/, () => REGIONS.map(r => ({ latitude: r.lat, longitude: r.lon, utc_offset_seconds: -10800, current: { time: hour(24), temperature_2m: 30, apparent_temperature: 33, precipitation: 0, weather_code: 3, wind_speed_10m: 9, wind_gusts_10m: 20 }, hourly: { time: Array.from({ length: 50 }, (_, i) => hour(i)), precipitation: Array(50).fill(.5) },
    daily: { time: Array.from({ length: 14 }, (_, i) => day(i)), precipitation_sum: Array(14).fill(45), precipitation_probability_max: Array(14).fill(60), weather_code: Array(14).fill(3), temperature_2m_min: Array(14).fill(20), temperature_2m_max: Array(14).fill(33), wind_gusts_10m_max: Array(14).fill(40), apparent_temperature_max: Array(14).fill(36) } }))],
  [/usgs/, () => ({ features: [1, 2].map(i => ({ properties: { mag: 5 + i, time: T, place: 'Salta', url: 'https://earthquake.usgs.gov/' + i }, geometry: { coordinates: [-65, -24, 10] } })) })],
  [/gdacs/, () => ({ features: [{ properties: { eventtype: 'FL', alertlevel: 'Orange', country: 'Argentina, Paraguay', fromdate: iso(48), todate: iso(1), url: { report: 'https://www.gdacs.org/x' } } }] })],
];
const db = { prepare: q => ({ bind: () => q }) };
const answer = async u => {
  const v = (ANSWERS.find(([re]) => re.test(u)) || [0, () => RSS])[1](u), s = typeof v === 'string' ? v : JSON.stringify(v); let left = 1;
  return { ok: true, text: async () => s, json: async () => JSON.parse(s), body: { getReader: () => ({ read: async () => left-- ? { value: new TextEncoder().encode(s) } : { done: true } }) } };
};
export const TASKS = ['levels', 'alertsSmn', 'news', 'news2', 'social', 'alertsWmo', 'quakes', 'weather', 'gdacs', 'sgb', 'sg', 'dmh', 'dmhfc', 'ina', 'details', 'flow', 'dry', 'calc', 'roads'];
// Devuelve lo que quedó, para la prueba.
export async function warm() {
  const st = emptyState(), io = { now: () => new Date(T), signal: () => undefined, fetch: answer, prefectura: async () => ({ p: Object.fromEntries(REGIONS.filter(r => r.gauge).map(r => [puerto(r.gauge), [6, iso(1), 5.9, iso(4), 7, 8]])), v: 1 }) }; let mem = {}, seen = {};
  for (const r of REGIONS) st.regions[r.slug] = { lv: { v: 6, at: iso(26), st: '' }, ser: { from: day(-37), vals: Array.from({ length: 45 }, (_, i) => 5 + i / 40) } };
  for (const task of TASKS) for (const d of rotation(task, new Date(T))) {
    io.now = () => d;
    headQuery(db, 'x'); loadQuery(db, 'x', task, historyKey(task)); load(head({ checked: '{}' }), task, { regions: '{}', news: '[]' });
    const before = { ...st, checked: { news: 1, social: 1 }, regions: Object.fromEntries(Object.entries(st.regions).map(([s, r]) => [s, { ...r }])) };
    if (task === 'levels') await run(task, { ...io, prefectura: undefined }, st, {}); // el respaldo también tiene que estar compilado para el día que haga falta
    // weather y dry ya cargaron wx y rain en todas las zonas para ejercitar la fórmula completa.
    const veces = task === 'calc' ? 4 : 1;
    for (let i = 0; i < veces; i++) await run(task, io, st, task === 'alertsSmn' ? {} : seen);
    if (NOTIFY.has(task)) { const c = changes(before, st, T, mem); mem = c.mem; queue(db, 'x', [{ pri: 0 }, ...c.list], T); }
    store(db, 'x', st, task, ''); pending(db, T);
  }
  // Los dos PDF: descomprimir usa un flujo, que acá no se permite. Se ejercita solo la lectura.
  const { dmh, sg } = ensayo(); st.sg = sg; st.dmhfc = { ...st.dmhfc, v: dmh }; store(db, 'x', st, 'salto', ''); store(db, 'x', st, 'dmhfc', '');
  TITLES.forEach(t => urgent(t));
  return st;
}
export async function warmC() {
  const ids = src => catalog.l.filter(([k]) => k.startsWith(src + ':')).map(([k]) => k.split(':')[1]);
  const io = data => ({ now: () => new Date(T), signal: () => undefined, fetch: async () => ({ ok: true, text: () => data, json: () => data }) });
  nextC(Math.floor(T / 60000));
  const csv = 'id,tipo,series_id,timestart,valor\n' + ids('ina').map(id => '1,puntual,' + id + ',' + iso(1) + ',3').join('\n');
  const { v, muestras } = await ina(io(csv), {}), { list } = novedades('ina', Object.fromEntries(Object.keys(v).map(k => [k, [2, T - 30 * 36e5]])), v, new Set(MEDIDORES.map(m => m.slug)), T, {}, '', muestras);
  queueC(db, list, T, ''); archivar(db, 'ina', v, T, muestras);
  await ideam(io(ids('ideam').map(codigoestacion => ({ codigoestacion, f: iso(6).slice(0, 19), v: '3' }))), {});
  const html = catalog.l.filter(([k]) => k.startsWith('sgb:')).map(x =>
    'relatorio.php?' + x[8].q + '" circleMarker([1, -50]) fillColor: "#00FF33" bindTooltip("A")').join('');
  const row = await map(io(html), {});
  await reports(io('<h2>321 Cota (cm)</h2> Última medição: <b>28/12/2026 02:45</b>'), row, {});
  await sia(io(ids('sia').map(id => '<tr><td>A</td><td>B</td><td>28/12/2026</td><td>3 mts</td><td>historico-datos/' + id + '/a</td></tr>').join('')), {});
  await ifrc(io({ results: [{ id: 1, countries: [134], created_at: iso(1), title: 'A', dtype_details: { name: 'Flood' }, num_dead: 0 }] }), {}, 0);
  await ops(io({ results: [{ code: 'A', dtype: { name: 'Flood' }, country: { iso: 'AR' }, atype_display: 'DREF', end_date: iso(-24) }] }));
  await gob(io(RSS.replaceAll('https://a.org', 'https://agenfor.com.ar')), {}, 1);
}
try { await warm(); await warmC(); } catch (e) { console.error('Preparación:', e); } // la corrida compila lo que falte
// La línea B es otra corrida del mismo programa, con sus propios límites. No tiene dirección pública: solo la llama la de abajo (services en wrangler.cron.toml).
export const B = { async fetch(req, env) { await worker.scheduled({ scheduledTime: Number(await req.text()), line: 'B' }, env); return new Response(null, { status: 204 }); } };
export const C = { async fetch(req, env) {
  await lineC(env.DB, makeIO(new Date(Number(await req.text())), 47));
  return new Response(null, { status: 204 });
} };
// Una programación inicia las tres líneas. Se espera a todas aunque alguna falle.
export default { async scheduled({ scheduledTime }, env) {
  const call = async line => {
    const r = await env[line].fetch('https://' + line.toLowerCase() + '/', { method: 'POST', body: String(scheduledTime) });
    if (!r.ok) throw new Error('línea ' + line + ': ' + r.status);
  };
  const bad = (await Promise.allSettled([worker.scheduled({ scheduledTime }, env), call('B'), ...env.C ? [call('C')] : []])).filter(r => r.status === 'rejected').map(r => r.reason);
  if (bad.length) throw new AggregateError(bad, bad.map(e => e?.message || e).join(' · '));
} };
