import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { REGIONS } from '../config/regions.js';
import { CELLS } from '../config/rivers.js';
import { emptyState, run, next, due, historyKey } from '../src/collect.js';
import { cambio, corregida } from '../config/correcciones.js';
import { changes } from '../src/telegram.js';
import worker from '../src/worker.js';

const at = '2026-12-28T12:00:00.000Z', ex = '2026-12-29T12:00:00Z';
const mock = (fn, minutes = 0) => ({
  now: () => new Date(Date.parse(at) + minutes * 60000),
  async fetch(url) {
    const body = fn(String(url));
    return { ok: body !== null, status: 503, text: () => body, json: () => body };
  }
});
async function fails(task, st, body) {
  const before = structuredClone(st);
  await run(task, mock(() => body), st);
  assert.ok(st.errors[task], task);
  assert.deepEqual({ ...st, errors: before.errors }, before);
}
const links = Array.from({ length: 45 }, (_, i) => 'https://ssl.smn.gob.ar/feeds/CAP/a_Llanura_' + i + '.xml');
const rss = n => '<rss>' + links.slice(0, n).join(' ') + '</rss>';
const cap = (r, d = 'Viento') => {
  const { lat: y, lon: x } = r;
  return `<?xml version="1.0"?>\n<?xml-stylesheet type="text/xsl" href="https://ssl.smn.gob.ar/estilo.xsl"?>\n<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><onset>${at}</onset><expires>${ex}</expires><description>${d}</description><polygon>${y-.01},${x-.01} ${y+.01},${x-.01} ${y},${x+.01} ${y-.01},${x-.01}</polygon></alert>`;
};
const ports = REGIONS.filter(r => r.gauge), py = REGIONS.filter(r => r.dmh);
const xml = cap(ports[0]), smn = (n, fn, m) => mock(u => u.endsWith('.php') ? rss(n) : fn(u), m);

// Antes de sumar Tigre, el 5 solo indicaba que el polígono no tocaba ninguna zona.
{
  const st = emptyState(), nuevo = cap(ports.find(r => r.slug === 'tigre'));
  const viejo = Object.fromEntries(links.slice(0, 20).map(l => [l, 5]));
  viejo[links[0]] = { m: 5, ev: '', sev: '', on: at, ex, d: 'Viento', regs: [ports[0].slug], src: 'SMN', u: 'x' };
  viejo[links[1]] = 0; // También quedan archivos de antes del margen.
  let leidos = [], falla = true;
  const io = { ...smn(20, u => { leidos.push(u); return falla ? null : u === links[0] ? xml : nuevo; }), smnLimit: 15 };
  let seen = await run('alertsSmn', io, st, viejo);
  assert.equal(leidos.length, 15); assert.deepEqual(seen, viejo);
  assert.deepEqual(st.alerts.map(x => x.regs), [[ports[0].slug]]); assert.equal(st.miss.alertsSmn, 20);
  // Quince que siempre fallan no impiden leer las otras cinco.
  let s = viejo; const b = emptyState(), mal = new Set(links.slice(0, 15));
  for (let i = 0; i < 20; i++) s = await run('alertsSmn', { ...smn(20, u => mal.has(u) ? null : nuevo, i * 5), smnLimit: 15 }, b, s);
  assert.equal(b.miss.alertsSmn, 15); assert.deepEqual(s[links[0]], viejo[links[0]]);
  assert.deepEqual(b.alerts.map(a => a.regs), [[ports[0].slug, 'tigre']]);
  falla = false; leidos = []; seen = await run('alertsSmn', io, st, seen); assert.equal(leidos.length, 15);
  assert.equal(st.miss.alertsSmn, 5);
  assert.deepEqual(st.alerts.map(a => a.regs), [[ports[0].slug, 'tigre']]);
  seen = await run('alertsSmn', io, st, seen); assert.equal(leidos.length, 20);
  assert.equal(st.miss.alertsSmn, undefined);
  const marca = seen[links[0]].m;
  assert.ok(Number.isInteger(marca) && marca > 0 && marca !== 5);
  assert.ok(Object.values(seen).every(a => a.m === marca));
  seen = await run('alertsSmn', io, st, seen); assert.equal(leidos.length, 20);
  assert.deepEqual(st.alerts.map(a => a.regs), [[ports[0].slug, 'tigre']]);
  assert.ok(!('m' in st.alerts[0]));
  const fuera = await run('alertsSmn', smn(1, () => cap({ lat: 0, lon: 0 })), st, { [links[0]]: 5 });
  assert.equal(fuera[links[0]], marca); assert.deepEqual(st.alerts, []);
}
// Sin comienzo vale la hora de emisión; sin ninguna fecha, el aviso queda por leer y no corta la corrida.
{
  const sin = xml.replace(/<onset>[^<]*<\/onset>/, ''), st = emptyState();
  await run('alertsSmn', smn(2, u => u === links[0] ? sin.replace('<expires>', '<sent>' + at + '</sent><expires>') : sin), st);
  assert.deepEqual(st.alerts.map(x => x.on), [at]); assert.equal(st.miss.alertsSmn, 1);
}
// CAP incompleto y reintentos
{
  const st = emptyState();
  let calls = 0, seen = {};
  const bad = [null, '<html>' + xml + '</html>', xml.replace('<polygon>', ''), xml.replace('<expires>', ''), xml.replace(ex, 'ayer')];
  for (let i = 0; i < 5; i++) {
    seen = await run('alertsSmn', smn(5, u => { calls++; return bad[links.indexOf(u)]; }, i * 5), st, seen);
    assert.equal(st.miss.alertsSmn, 5);
  }
  seen = await run('alertsSmn', smn(5, () => { calls++; return xml; }, 49), st, seen);
  assert.equal(calls, 25);
  await run('alertsSmn', smn(5, () => xml, 50), st, seen);
  assert.equal(st.miss.alertsSmn, undefined);
  assert.equal(st.alerts[0].ev, '');
  calls = 0;
  await run('alertsSmn', smn(45, () => { calls++; return xml; }), st);
  assert.equal(calls, 20);
  assert.equal(st.miss.alertsSmn, 25);
  calls = 0;
  for (const limit of [35, 45]) {
    await run('alertsSmn', { ...smn(45, () => { calls++; return xml; }), smnLimit: limit }, st);
    assert.equal(calls, Math.min(40, limit));
    calls = 0;
  }
  const telegram = { ...smn(45, () => { calls++; return xml; }), smnLimit: 15 };
  seen = await run('alertsSmn', telegram, st);
  assert.equal(calls, 15);
  assert.equal(st.miss.alertsSmn, 30);
  seen = await run('alertsSmn', telegram, st, seen);
  await run('alertsSmn', telegram, st, seen);
  assert.equal(calls, 45);
  assert.equal(st.miss.alertsSmn, undefined);
}

// Cobertura e identidad
{
  const st = emptyState();
  await run('alertsSmn', smn(2, u => u === links[0] ? xml : cap(ports[1])), st);
  const id = st.alerts[0].id;
  st.alerts.push({ ...st.alerts[0], ex: '2025-01-01' });
  await run('alertsSmn', smn(3, u => u === links[0] ? xml : u === links[1] ? null : cap(ports[2], 'Otro')), st);
  assert.equal(st.alerts.length, 2);
  assert.equal(st.alerts[0].id, id);
  assert.deepEqual(st.alerts[0].regs, ['clorinda', 'alberdi', 'formosa']); // Alberdi queda a menos de 5 km del aviso de Formosa.
  assert.notEqual(st.alerts[1].id, id);
  assert.deepEqual(st.alerts[1].regs, [ports[2].slug]);
  await run('alertsSmn', smn(1, () => xml), st);
  assert.deepEqual(st.alerts[0].regs, [ports[0].slug]);
}

// Isla del Cerrito: el lado largo y el vértice más cercano pueden quedar a distancias muy distintas.
{
  const r = REGIONS.find(r => r.slug === 'isla-del-cerrito'), st = emptyState();
  const km = 6371 * Math.PI / 180, punto = ([y, x]) => [r.lat + y / km, r.lon + x / (km * Math.cos(r.lat * Math.PI / 180))].join(',');
  const aviso = (coords, sev = 'Severe') => cap(r).replace(/<polygon>.*<\/polygon>/, '<event>Tormenta</event><severity>' + sev + '</severity><polygon>' + coords.map(punto).join(' ') + '</polygon>');
  const lado = x => [[-10, x], [-10, x + 1], [10, x + 1], [10, x], [-10, x]];
  for (const [p, llega] of [[lado(1), true], [lado(5), true], [lado(5.01), false], [[[3, 3], [3, 9], [9, 3]], true], [[[4, 4], [4, 9], [9, 4]], false], [[[-4, 10], [10, -4], [10, 10]], true], [[[-2, 10], [10, -2], [10, 10]], false]]) {
    await run('alertsSmn', smn(1, () => aviso(p)), st);
    assert.equal(st.alerts.some(a => a.regs.includes(r.slug)), llega, JSON.stringify(p));
  }
  const seen = await run('alertsSmn', smn(2, u => u === links[0] ? aviso(lado(-.5), 'Moderate') : aviso(lado(.5))), st);
  assert.deepEqual(st.alerts.filter(a => a.regs.includes(r.slug)).map(a => a.sev), ['Moderate', 'Severe']);
  let reads = 0;
  await run('alertsSmn', smn(2, () => { reads++; }), st, seen);
  assert.equal(reads, 0);
}

{
  const st = emptyState(), prefix = 'a'.repeat(1200);
  await run('alertsSmn', smn(2, u => cap(ports[0], prefix + u)), st);
  assert.deepEqual(st.alerts.map(a => a.d), [prefix, prefix]);
  assert.notEqual(st.alerts[0].id, st.alerts[1].id);
  const ids = st.alerts.map(a => a.id);
  await run('alertsSmn', smn(2, u => u === links[0] ? cap(ports[0], prefix + u) : null), st);
  assert.deepEqual(st.alerts.map(a => a.id), ids);
}

const area = REGIONS.find(r => r.cc === 'BR').area.split('|')[0];
const row = { areaDesc: area, headline: 'Aviso', s: 2, effective: at, expires: ex, id: 'urn:oid:2.49.0.1.76.1' };
const rows = Array.from({ length: 5000 }, (_, i) => ({ ...row, id: 'urn:oid:2.49.0.1.99.' + i, event: 'Chuva', sent: at, headline: 'a'.repeat(85) + i }));
const wmo = JSON.stringify({ alerts: [row, ...rows] });
// Formato WMO y vencimiento
{
  const st = emptyState();
  for (const space of [0, 2]) {
    await run('alertsWmo', mock(() => JSON.stringify({ alerts: [row, { ...row, event: 'Otro', expires: 'mal' }, ...rows] }, null, space)), st);
    assert.equal(st.alerts.length, 1);
    assert.equal(st.alerts[0].ev, '');
  }
  for (const body of ['{', '{}', JSON.stringify([row]), JSON.stringify(Array(500).fill({}))]) {
    await fails('alertsWmo', st, body);
    assert.equal(st.errors.alertsWmo, 'WMO: formato distinto');
  }
}

{
  const st = emptyState(), items = Array(100).fill({ id: '2.49.0.0.112.0-20261228-084701-0025741-00-EN' });
  items.push(row, { ...row, id: '2.49.0.0.76.0-123', effective: '', sent: '2026-12-28 08:47:01' });
  await run('alertsWmo', mock(() => JSON.stringify({ itemCount: items.length, items })), st);
  assert.deepEqual(st.alerts.map(a => a.on), ['2026-12-28T08:47:01Z', at]);
}

// Ecuador: un aviso para todo el país llega a cada zona
{
  const st = emptyState();
  await run('alertsWmo', mock(() => JSON.stringify({ alerts: [{ ...row, id: 'urn:oid:2.49.0.1.218.0.1', areaDesc: 'Ecuador' }, ...rows] })), st);
  assert.deepEqual(st.alerts[0].regs, REGIONS.filter(r => r.cc === 'EC').map(r => r.slug));
  await run('alertsWmo', mock(() => JSON.stringify({ alerts: [{ ...row, id: 'urn:oid:2.49.0.1.218.0.1', areaDesc: 'Sierra', headline: 'Lluvias en la Sierra del Ecuador' }, ...rows] })), st);
  assert.deepEqual(st.alerts[0].regs, ['quito']);
}

// Paraguay: la DMH no nombra la zona, así que sale del polígono del aviso original
{
  const [asu, cde] = ['asuncion', 'ciudad-del-este'].map(s => REGIONS.find(r => r.slug === s)), base = 'https://cap-sources.s3.amazonaws.com/py-dmh-es/';
  const aviso = (id, s = 3, areaDesc = 'Mapa 1 - Naranja') => ({ id: 'urn:oid:2.49.0.1.600.0.' + id, event: 'Lluvia, granizo y tormentas electricas', headline: 'Sistemas de tormentas', sent: '2026-12-28 02:57:53', expires: '2026-12-30 03:00:00', areaDesc, s });
  const lista = (...l) => JSON.stringify({ alerts: [...l, row, ...rows] });
  const dmhXml = (r, lejos) => {
    const { lat: y, lon: x } = lejos ? { lat: -20, lon: -62 } : r;
    return `<?xml version="1.0" encoding="UTF-8"?>\n<?xml-stylesheet type="text/xsl" href="${base}alert-style.xsl" ?>\n<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2"><cap:info><cap:onset>2026-12-29T00:00:00-03:00</cap:onset><cap:expires>2026-12-30T00:00:00-03:00</cap:expires><cap:description>• Lluvias: 50 a 100 mm.\n• Granizos.</cap:description><cap:area><cap:areaDesc>Mapa 1</cap:areaDesc><cap:polygon>${y-.01},${x-.01} ${y+.01},${x-.01} ${y},${x+.01} ${y-.01},${x-.01}</cap:polygon></cap:area></cap:info><ds:Signature xmlns:ds="x"></ds:Signature></cap:alert>\n`;
  };
  let pedidos = [];
  const io = (list, fn) => mock(u => u.endsWith('wmo_all.json') ? list : (pedidos.push(u), fn(u)));
  const a = '2026.12.28.2.57.53', b = '2026.12.28.12.3.4', urlA = base + '2026-12-28-02-57-53.xml', urlB = base + '2026-12-28-12-03-04.xml';
  const st = emptyState(), dmhDe = s => s.alerts.filter(x => x.src === 'DMH'), dmh = () => dmhDe(st);
  // Uno no se puede leer: el otro sale igual y queda dicho que falta, solo para Paraguay.
  let seen = await run('alertsWmo', io(lista(aviso(a), aviso(b, 4, 'Mapa 1 - Rojo')), u => u === urlA ? dmhXml(asu) : null), st);
  assert.deepEqual(pedidos.sort(), [urlA, urlB]);
  assert.deepEqual(dmh().map(({ id, ...x }) => x), [{ ev: 'Lluvia, granizo y tormentas eléctricas', sev: 'Severe', on: '2026-12-29T03:00:00.000Z', ex: '2026-12-30T03:00:00.000Z', d: '• Lluvias: 50 a 100 mm.\n• Granizos.', regs: ['asuncion'], src: 'DMH', u: 'https://www.meteorologia.gov.py/' }]);
  assert.equal(st.alerts.length, 2);
  assert.deepEqual(st.miss, { dmhCap: 1 });
  assert.equal(st.errors.alertsWmo, undefined);
  // La lista de Paraguay sigue igual: al recuperar su historial sólo se pide el que faltaba.
  assert.equal(historyKey('alertsWmo'), 'seenDmh');
  seen = JSON.parse(JSON.stringify(seen));
  pedidos = []; st.miss.alertsSmn = 2;
  seen = await run('alertsWmo', io(lista(aviso(a), aviso(b, 4, 'Mapa 1 - Rojo')), () => dmhXml(0, 1)), st, seen);
  assert.deepEqual(pedidos, [urlB]);
  assert.deepEqual(st.miss, { alertsSmn: 2 });
  pedidos = [];
  seen = await run('alertsWmo', io(lista(aviso(a), aviso(b, 4, 'Mapa 1 - Rojo')), () => null), st, seen);
  assert.deepEqual([pedidos, dmh().length, st.miss], [[], 1, { alertsSmn: 2 }]);
  // Con otra lista de zonas se lee de nuevo; si no se puede, vale lo ya leído y queda dicho que falta.
  const otra = structuredClone(seen); for (const k in otra) otra[k].m = 1;
  pedidos = []; let otra2 = await run('alertsWmo', io(lista(aviso(a), aviso(b, 4, 'Mapa 1 - Rojo')), () => null), st, otra);
  assert.deepEqual([pedidos.length, dmh().map(x => x.regs), st.miss], [2, [['asuncion']], { alertsSmn: 2, dmhCap: 2 }]);
  const villeta = REGIONS.find(r => r.slug === 'villeta'); pedidos = []; otra2 = await run('alertsWmo', io(lista(aviso(a), aviso(b, 4, 'Mapa 1 - Rojo')), u => u === urlA ? dmhXml(villeta) : dmhXml(0, 1)), st, otra2);
  assert.deepEqual([pedidos.length, dmh().map(x => x.regs), st.miss, Object.keys(dmh()[0]).some(k => k === 'm' || k === 'f')], [2, [['villeta']], { alertsSmn: 2 }, false]);
  pedidos = []; await run('alertsWmo', io(lista(aviso(a), aviso(b, 4, 'Mapa 1 - Rojo')), () => null), st, otra2); assert.equal(pedidos.length, 0);
  // Al sumar una zona hay que releer todo: lo nuevo va primero y lo ya leído espera.
  { const viejos = [1, 2, 3, 4].map(i => `2026.12.28.3.0.${i}`), o = { ...otra2 }, n = structuredClone(st); for (const v of viejos) o['urn:oid:2.49.0.1.600.0.' + v] = { regs: [], d: '', on: '2026-12-29T03:00:00.000Z', ex: '2026-12-30T03:00:00.000Z' };
    pedidos = []; await run('alertsWmo', io(lista(...viejos.map(v => aviso(v, 4)), aviso('2026.12.28.4.0.0', 3)), () => dmhXml(asu)), n, { ...o, 'urn:oid:2.49.0.1.600.0.2026.12.28.4.0.0': 1 }); assert.equal(pedidos.length, 4); assert.ok(pedidos.includes(base + '2026-12-28-04-00-00.xml')); }
  // Cuando sale de la lista, se olvida.
  assert.deepEqual(await run('alertsWmo', io(lista(), () => null), st, seen), {});
  assert.equal(dmh().length, 0);
  for (const [delta, alcanza] of [[.05, true], [.06, false]]) {
    const borde = emptyState();
    await run('alertsWmo', io(lista(aviso(a)), () => dmhXml({ ...asu, lat: asu.lat + delta })), borde);
    assert.equal(dmhDe(borde).some(x => x.regs.includes(asu.slug)), alcanza);
  }
  // Sin el original sirven los nombres, si los hay; un id sin hora no se pide.
  for (const [id, pedido] of [[a, [urlA]], ['7', []]]) for (const malo of ['<html></html>', dmhXml(asu).replace('</cap:alert>', ''), dmhXml(asu).replace(/<cap:polygon>.*<\/cap:polygon>/, ''), dmhXml(asu).replace('</cap:info>', '</cap:info><cap:info ></cap:info>'), dmhXml(asu).replace(/,-\S+/, ','), null]) {
    const uno = emptyState(); pedidos = [];
    assert.deepEqual(await run('alertsWmo', io(lista(aviso(id, 3, 'Alto Paraná')), () => malo), uno), pedido.length ? { [aviso(id).id]: 1 } : {});
    assert.deepEqual(pedidos, pedido);
    assert.deepEqual(uno.alerts.filter(x => x.src === 'DMH').map(x => x.regs), [[cde.slug]]);
    assert.deepEqual(uno.miss, { dmhCap: 1 });
  }
  // Manda el polígono: el nombre no agrega zonas.
  const dos = emptyState();
  await run('alertsWmo', io(lista(aviso(a, 3, 'Alto Paraná')), () => dmhXml(asu)), dos);
  assert.deepEqual(dos.alerts.find(x => x.src === 'DMH').regs, ['asuncion']);
  // Vencimiento: vale el más temprano; si la lista no lo trae, el del original. Sin inicio válido no se publica y queda dicho.
  for (const [cambio, xml, ex, falta] of [
    [{ expires: '2026-12-29 15:00:00' }, dmhXml(asu), '2026-12-29T15:00:00Z'], [{}, dmhXml(asu).replace('2026-12-29T00', '2026-12-28T00').replace('2026-12-30T00', '2026-12-28T08')],
    [{ expires: '' }, dmhXml(asu), '2026-12-30T03:00:00.000Z'], [{ expires: '' }, null, undefined, 1],
    [{ sent: '' }, dmhXml(asu).replace(/<cap:onset>.*<\/cap:onset>/, ''), undefined, 1], [{ sent: '' }, dmhXml(asu), '2026-12-30T03:00:00.000Z'],
  ]) {
    const uno = emptyState(); await run('alertsWmo', io(lista({ ...aviso(a), ...cambio }), () => xml), uno);
    assert.deepEqual([dmhDe(uno)[0]?.ex, uno.miss?.dmhCap], [ex, falta]);
  }
  // Fechas que no cierran: no se publica, y se vuelve a pedir por si lo corrigen.
  {
    const uno = emptyState(), l = lista({ ...aviso(a), sent: '', expires: '2026-12-28 20:00:00' });
    const s = await run('alertsWmo', io(l, () => dmhXml(asu)), uno);
    assert.deepEqual([dmhDe(uno).length, uno.miss, s], [0, { dmhCap: 1 }, { [aviso(a).id]: 1 }]);
    await run('alertsWmo', io(l, () => dmhXml(asu).replace('2026-12-29T00', '2026-12-28T10')), uno, s);
    assert.deepEqual([dmhDe(uno).map(x => x.on), uno.miss], [['2026-12-28T13:00:00.000Z'], {}]);
  }
  // Hasta cuatro por corrida: los más graves primero, y uno que falla deja pasar a los demás. Los vencidos no se piden.
  const muchos = Array.from({ length: 6 }, (_, i) => aviso('2026.12.28.3.0.' + i, i > 3 ? 4 : i > 1 ? 3 : 2)), tres = emptyState(), n = () => pedidos.splice(0).map(u => +u.slice(-5, -4)); pedidos = [];
  const lm = lista(...muchos, { ...aviso(b), expires: '2026-12-28 03:00:00' });
  let s3 = await run('alertsWmo', io(lm, u => u.endsWith('-04.xml') ? null : dmhXml(asu)), tres);
  assert.deepEqual([n().sort(), tres.miss], [[2, 3, 4, 5], { dmhCap: 3 }]);
  s3 = await run('alertsWmo', io(lm, u => u.endsWith('-04.xml') ? null : dmhXml(asu)), tres, s3);
  assert.deepEqual([n(), tres.miss, s3[muchos[4].id]], [[0, 1, 4], { dmhCap: 1 }, 2]);
  s3 = await run('alertsWmo', io(lm, () => dmhXml(asu)), tres, s3);
  assert.deepEqual([n(), tres.miss, dmhDe(tres).map(x => x.sev)], [[4], {}, ['Moderate', 'Severe', 'Extreme']]);
  // Y con eso sale el aviso de Telegram, una sola vez.
  const antes = { regions: {}, alerts: [], news: [], social: [], checked: {} }, sale = changes(antes, dos, Date.parse(at)).list;
  assert.deepEqual(sale.filter(x => x.txt.includes('DMH')).map(x => [x.regs, x.pri, x.txt]), [[['asuncion'], 2, '🟠 Alerta NARANJA (DMH): Lluvia, granizo y tormentas eléctricas. Desde 29/12 00:00 hasta 30/12 00:00.']]);
  assert.deepEqual(changes(tres, tres, Date.parse(at)).list, []);
  const doble = { ...dos, alerts: [...dos.alerts, { ...dmhDe(dos)[0], d: 'Otra', regs: ['asuncion', 'pilar'] }] };
  assert.deepEqual(changes(antes, doble, Date.parse(at)).list.filter(x => x.txt.includes('DMH')).map(x => x.regs), [['asuncion', 'pilar']]);
}

const rain = Array(91).fill(1), times = Array(91).fill(at.slice(0, 10));
const wx = REGIONS.map(r => ({ latitude: r.lat, longitude: r.lon, utc_offset_seconds: -10800,
  current: { time: at }, hourly: { time: times, precipitation: rain },
  daily: { time: times, precipitation_sum: rain, precipitation_probability_max: rain, weather_code: rain,
    temperature_2m_min: rain, temperature_2m_max: rain, wind_gusts_10m_max: rain, apparent_temperature_max: rain } }));
const weather = wx.map(w => ({ ...w, daily: { ...w.daily, time: times.slice(0, 14) } }));
// Lotes completos
for (const task of ['weather', 'dry']) {
  const st = emptyState();
  await run(task, mock(() => wx), st);
  assert.equal(st.checked[task], at);
  st.checked[task] = 'anterior';
  st.regions[REGIONS[0].slug] = { anterior: true };
  for (const change of [{ latitude: 0 }, { longitude: 0 }, ...(task === 'weather' ? [{ daily: null }] : [])]) {
    await fails(task, st, [{ ...wx[0], utc_offset_seconds: 0 }, ...wx.slice(1, -1), { ...wx.at(-1), ...change }]);
  }
  await fails(task, st, wx.slice(1));
  await fails(task, st, [...wx, wx[0]]);
}
{
  const st = emptyState(), shift = n => [{ ...wx[0], latitude: wx[0].latitude + n, longitude: wx[0].longitude - n }, ...wx.slice(1)];
  await run('weather', mock(() => shift(1)), st);
  assert.equal(st.checked.weather, at);
  await fails('weather', st, shift(1.01));
}
{
  const st = emptyState(), half = Math.floor(wx.length / 2);
  const batch = n => wx.map((w, i) => i < n ? { ...w, daily: { time: times, precipitation_sum: rain.slice(0, 87) } } : w);
  st.regions[REGIONS[0].slug] = { dry: { r90: 42 } };
  await run('dry', mock(() => batch(half)), st);
  assert.equal(st.regions[REGIONS[0].slug].dry.r90, 42);
  assert.equal(st.regions[REGIONS[half].slug].dry.r90, 90);
  await fails('dry', st, batch(half + 1));
}

const levels = (n, v = 1) => ({ datos: ports.slice(0, n).map(r => ({ localidad: { id: r.gauge }, estado: { ultima: { valor: v, medidoEn: at } } })) });
const dmh = (n, v = 1) => py.slice(0, n).map(r => `<tr><span>x</span><span>28-12-2026</span><span>${v} m</span>code=${r.dmh}"</tr>`).join('');
// Puertos con medición
for (const [task, make] of [['levels', levels], ['dmh', dmh]]) {
  const st = emptyState();
  await run(task, mock(() => make(4)), st);
  assert.equal(st.checked[task], at);
  st.checked[task] = 'anterior';
  await fails(task, st, make(0));
  await fails(task, st, make(1, 2));
  await run(task, mock(() => make(2, 2)), st);
  assert.equal(st.checked[task], at);
}

// Los siete que descansan conservan hasta el pronóstico viejo, pero el caudal vence para todos.
{
  const gauges = new Set(ports.map(r => r.gauge)), ser = { from: '2026-12-26', vals: [2] }, fc = { pts: [['2026-12-27', 1]] };
  assert.equal(gauges.size, 32);
  assert.ok(historyKey('details'));
  let turno = {}, prev;
  for (let i = 0; i <= gauges.size; i++) {
    const st = emptyState(), calls = [];
    for (const r of ports) st.regions[r.slug] = { ser, fc, q: { from: '2026-12-01' } };
    // La recuperación de un turno puede caer dentro de las mismas tres horas.
    turno = await run('details', mock(u => {
      calls.push(u.split('/').pop());
      return { datos: { serie: { desde: '2026-12-28', valores: [3] } } };
    }, i * 180 - (i === 1 ? 179 : 0)), st, turno);
    assert.deepEqual(st.errors, {});
    const read = new Set(calls);
    assert.equal(calls.length, 25); assert.equal(read.size, 25);
    if (prev) assert.deepEqual(new Set([...prev, ...read]), gauges);
    prev = read;
    for (const { slug, gauge } of ports) assert.deepEqual(st.regions[slug], read.has(gauge) ?
      { ser: { from: '2026-12-28', vals: [3] } } : { ser, fc }, slug);
  }
}
// El límite incluye las 25 mediciones. Sólo los puertos que no caben quedan sin pronóstico.
for (const max of [undefined, 34, 25]) {
  const st = emptyState(), calls = [], total = max ?? 46;
  const html = 'Pronóstico oficial del INA Emitido el 28 dic 2026·<tr><td>5 ene 2027</td><td></td><td>6,3</td><td>6,1 a 6,5</td></tr></table>';
  const io = mock(u => {
    calls.push(u);
    return u.includes('/puertos/') ? html : { datos: { estado: { pronosticoOficialVigente: true } } };
  });
  await run('details', { ...io, max }, st);
  assert.equal(calls.length, total);
  assert.equal(calls.filter(u => u.includes('/puertos/')).length, total - 25);
  assert.equal(Object.values(st.regions).filter(r => r.fc).length, total - 25);
  assert.equal(st.checked.details, at); assert.equal(st.partial, (50 - total) + '/25: INA: límite de consultas');
}
// Un fallo aislado conserva la medición anterior. Si fallan todos, no avanza la fecha.
{
  const st = emptyState(), calls = [], old = { ser: { from: '2026-12-27', vals: [1] }, fc: { pts: [['2026-12-29', 1]] } };
  for (const r of ports) st.regions[r.slug] = structuredClone(old);
  const io = mock(u => calls.push(u) === 1 ? null : { datos: { serie: { desde: '2026-12-28', valores: [2] } } });
  await run('details', io, st);
  assert.equal(calls.length, 25); assert.equal(st.checked.details, at); assert.match(st.partial, /^1\/25:/);
  assert.deepEqual(st.regions[ports.find(r => calls[0].endsWith('/' + r.gauge)).slug], old);
  assert.equal(Object.values(st.regions).filter(r => r.ser.vals[0] === 2).length, 24);
  const before = structuredClone(st);
  await run('details', mock(u => { calls.push(u); return null; }, 180), st);
  assert.equal(calls.length, 50); assert.ok(st.errors.details);
  assert.deepEqual({ ...st, errors: {} }, before);
}

// Pronóstico por puerto
{
  const st = emptyState(), fc = { kind: 'diario', at: '2026-12-26', pts: [['2026-12-28', 1, 1, 1]] };
  const [a, b] = ports.map(r => r.slug);
  st.regions[a] = { fc };
  st.regions[b] = { fc: { ...fc, pts: [['2026-12-27', 1, 1, 1]] } };
  await fails('details', st, null);
  await run('details', mock(u => u.endsWith('/' + ports[0].gauge) ? null : u.endsWith('/' + ports[1].gauge) ?
    { datos: { estado: { pronosticoOficialVigente: true } } } : u.includes('/puertos/') ? 'error' : { datos: {} }), st);
  assert.deepEqual(st.regions[a].fc, fc);
  assert.ok(!st.regions[b].fc);
}

{
  const st = emptyState(), r = ports[0], fc = { pts: [['2026-12-29', 1]] };
  st.regions[r.slug] = { fc };
  for (const page of [null, 'error']) {
    const valores = [page ? 2 : 1];
    await run('details', mock(u => u.includes('/puertos/') ? page : { datos: u.endsWith('/' + r.gauge) ?
      { serie: { desde: '2026-12-28', valores }, estado: { pronosticoOficialVigente: true } } : {} }), st);
    assert.deepEqual(st.regions[r.slug].ser.vals, valores);
    assert.deepEqual(st.regions[r.slug].fc, fc);
    assert.match(st.partial, /^1\//);
  }
}

// GloFAS: un lote en el orden de CELLS, incluso cuando dos puertos comparten celda.
const dates = Array.from({ length: 60 }, (_, i) => new Date(Date.parse(at) + (i - 45) * 864e5).toISOString().slice(0, 10));
const flood = Object.values(CELLS).map(([latitude, longitude], k) => ({
  latitude, longitude, daily: { time: dates, river_discharge: dates.map((_, i) => 100 * k + i + 0.6) }
}));
{
  const st = emptyState(), slugs = Object.keys(CELLS), calls = [];
  await run('flow', mock(url => { calls.push(url); return flood; }), st);
  assert.equal(st.checked.flow, at);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0]);
  assert.equal(url.origin + url.pathname, 'https://flood-api.open-meteo.com/v1/flood');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    latitude: slugs.map(s => CELLS[s][0]).join(), longitude: slugs.map(s => CELLS[s][1]).join(),
    daily: 'river_discharge', past_days: '45', forecast_days: '15'
  });
  slugs.forEach((slug, i) => assert.deepEqual(st.regions[slug].q, {
    from: dates[38], vals: Array.from({ length: 22 }, (_, j) => 100 * i + 39 + j), ok: 0, c: null
  }));
  await fails('flow', st, null);
  await fails('flow', st, flood.slice(1));
  await fails('flow', st, [...flood, flood[0]]);
  const bad = structuredClone(flood);
  bad[0].daily.river_discharge.fill(null);
  for (const axis of ['latitude', 'longitude']) {
    bad.at(-1)[axis] += 0.101;
    await fails('flow', st, bad);
    bad.at(-1)[axis] = flood.at(-1)[axis];
  }
  bad.at(-1).daily.time = dates.with(44, dates[45]);
  await fails('flow', st, bad);
  bad.at(-1).daily.time = dates;
  bad.at(-1).daily.river_discharge[5] = '12';
  await fails('flow', st, bad);
  bad.at(-1).daily.river_discharge.pop();
  await fails('flow', st, bad);
  bad[bad.length - 1] = flood.at(-1);
  await run('flow', mock(() => bad), st);
  assert.equal('q' in st.regions[slugs[0]], false);
  assert.equal(st.errors.flow, undefined);
  const old = structuredClone(st);
  await run('flow', mock(() => null, 3 * 1440), st);
  assert.ok(st.regions.formosa.q);
  await run('flow', mock(() => null, 4 * 1440), st);
  assert.ok(st.errors.flow);
  assert.equal(st.regions.formosa.q, undefined);
  await run('details', mock(() => null, 4 * 1440), old);
  assert.equal(old.regions.herradura.q, undefined);
}
{
  // El modelo ya baja y el río sigue subiendo: aunque los 45 días se parezcan, el pronóstico no se muestra.
  const st = emptyState(), rows = structuredClone(flood), v = rows[Object.keys(CELLS).indexOf('formosa')].daily.river_discharge;
  dates.forEach((_, i) => { v[i] = i <= 41 ? 1000 + i * 100 : 5100 - (i - 41) * 120; });
  const ser = end => ({ from: dates[0], vals: Array.from({ length: 45 }, (_, i) => i <= 41 ? 5 + i * .1 : end(i)) }), check = async (e, lv) => {
    st.regions.formosa = { ser: ser(e), lv: { v: lv, at: dates[45] + 'T03:00:00-03:00' } };
    await run('flow', mock(() => rows), st); assert.deepEqual(st.errors, {}); return st.regions.formosa.q;
  };
  const up = await check(i => 5 + i * .1, 9.5); assert.ok(up.c > .9); assert.equal(up.ok, 0);
  const down = await check(i => 9.1 - (i - 41) * .1, 8.7); assert.ok(down.c > .9); assert.equal(down.ok, 1);
  // El pico del modelo cae dentro de los tres días: decide el último día.
  const old = v.slice(); [5200, 6000, 5600, 5250].forEach((x, i) => { v[42 + i] = x; });
  assert.equal((await check(i => 9.2 + (i - 42) * .1, 9.5)).ok, 0);
  // Cinco centímetros justos cuentan, aunque la resta dé 4,9999.
  [5200, 5200, 5200, 5050].forEach((x, i) => { v[42 + i] = x; }); assert.equal((await check(() => 9.05, 9.1)).ok, 0);
  // Vale el cambio en 24 horas que trae la medición, no la diferencia con el promedio de ayer.
  st.regions.formosa = { ser: ser(() => 9.05), lv: { v: 9.07, d24: .04, d72: .04, at: dates[45] + 'T03:00:00-03:00' } }; await run('flow', mock(() => rows), st); assert.equal(st.regions.formosa.q.ok, 0);
  // Un hueco del modelo no es una bajada.
  old.forEach((x, i) => { v[i] = x; }); v[42] = null; assert.equal((await check(i => 9.1 - (i - 41) * .1, 8.7)).ok, 0); v[42] = old[42];
  // Un puerto que dejó de tener celda pierde su pronóstico.
  st.regions['san-javier'] = { q: structuredClone(st.regions.formosa.q) }; await check(i => 9.1 - (i - 41) * .1, 8.7); assert.equal(st.regions['san-javier'].q, undefined);
}
{
  const st = emptyState(), rows = structuredClone(flood);
  const values = rows[Object.keys(CELLS).indexOf('formosa')].daily.river_discharge, first = values[31];
  const measure = vals => ({ from: dates[31], vals });
  const rising = Array.from({ length: 15 }, (_, i) => i);
  st.regions.formosa = { ser: measure(rising) };
  const collect = async () => {
    await run('flow', mock(() => rows), st);
    assert.deepEqual(st.errors, {});
    return st.regions.formosa.q;
  };
  assert.equal((await collect()).ok, 1);
  assert.equal(st.regions.herradura.q.ok, 1); // Usa Formosa si no tiene serie.
  st.regions.herradura.ser = measure([1, 2]);
  values[31] = null; // Quedan 13 días comunes, aunque también hay medición de hoy.
  assert.equal((await collect()).ok, 0);
  assert.equal(st.regions.herradura.q.ok, 0);
  values[31] = first;
  for (const i of [45, 50, 51]) {
    const v = values[i];
    values[i] = null;
    const q = await collect();
    assert.equal(q.vals[i - 38], null);
    assert.equal(q.ok, i === 51 ? 1 : 0);
    values[i] = v;
  }
  st.regions.formosa.ser = measure(rising.map(() => 2.3));
  assert.equal((await collect()).c, null);
  assert.equal(st.regions.formosa.q.ok, 0);
  // Dos señales centradas, ortogonales y de igual varianza en 16 días.
  const x = Array.from({ length: 16 }, (_, i) => i % 2 ? 1 : -1);
  x.forEach((v, i) => { values[29 + i] = 100 + v * 0.1; });
  for (const r of [0.79, 0.799, 0.81]) {
    st.regions.formosa.ser = { from: dates[29], vals: x.map((v, i) => r * v + Math.sqrt(1 - r * r) * (i % 4 < 2 ? 1 : -1)) };
    const q = await collect();
    assert.equal(q.c, Math.round(r * 100) / 100);
    assert.equal(q.ok, r >= 0.8 ? 1 : 0);
  }
  x.forEach((v, i) => { values[29 + i] = 100 + v; });
  st.regions.formosa.ser.vals = x.map((v, i) => 4 * v + (i % 4 < 2 ? 3 : -3));
  assert.equal((await collect()).ok, 1); // Exactamente 0,80.
  values.fill(20);
  assert.equal((await collect()).c, null);
  assert.equal(st.regions.formosa.q.ok, 0);
}
{
  const st = emptyState(), order = [], slots = [];
  for (let i = 0; i < 1440; i++) {
    const d = new Date(Date.UTC(2026, 11, 28, 0, i));
    if (due(d) === 'flow') slots.push(i);
  }
  assert.deepEqual(slots, [52, 412, 772, 1132]);
  const d = new Date('2026-12-28T12:52Z');
  for (let i = 0; i < 30; i++) {
    const task = next(d, st);
    if (order.includes(task)) break;
    order.push(task);
    st.checked[task] = at;
  }
  for (const task of ['levels', 'dmh', 'details']) assert.ok(order.includes(task) && order.indexOf(task) < order.indexOf('flow'));
}

// Las dos líneas arrancan sin pisarse y recuperan tareas en los minutos libres.
{
  const st = emptyState();
  for (let m = 0; m < 18; m++) {
    const d = new Date(Date.parse(at) + m * 6e4), a = next(d, st), b = next(d, st, 'B');
    assert.notEqual(a, b);
    assert.equal(b, due(d, 'B'));
    for (const task of [a, b]) if (task) st.checked[task] = d.toISOString();
  }
  assert.equal(Object.keys(st.checked).length, 18); assert.ok(!st.checked.dmhfc, 'espera su turno y no corre a las demás');
  const d = new Date('2026-12-28T14:52Z');
  for (const task in st.checked) st.checked[task] = d.toISOString();
  st.checked.roads = at;
  assert.equal(next(d, st), 'roads');
  assert.equal(next(d, st, 'B'), 'news');
  await run('levels', mock(() => { throw new Error('falló HTTPS://a.org/clave y http://b.org/x'); }), st);
  assert.equal(st.errors.levels, 'falló [URL] y [URL]');
}

// Turno perdido entre lectura y escritura
{
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  const put = (k, v) => db.prepare('INSERT OR REPLACE INTO kv VALUES (?, ?)').run(k, v);
  const read = k => db.prepare('SELECT v FROM kv WHERE k=?').get(k)?.v;
  const DB = {
    prepare(q) {
      const stmt = db.prepare(q);
      const bind = (...args) => {
        const params = !args.length ? [] : q.includes('?1') ? [Object.fromEntries(args.map((x, i) => [i + 1, x]))] : args;
        return { bind, first: () => stmt.get(...params), run: () => /^SELECT|RETURNING/.test(q) ? { results: stmt.all(...params) } : { meta: stmt.run(...params) } };
      };
      return bind();
    },
    batch: list => { db.exec('BEGIN'); try { const out = list.map(x => x.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } }
  };
  const raw = JSON.stringify({ ...emptyState(), checked: { levels: at } });
  put('latest', raw);
  put('seen', '{}');
  const original = globalThis.fetch, waits = [], tick = line => worker.scheduled({ scheduledTime: Date.parse(at), line }, { DB, wait: ms => waits.push(ms) });
  try {
    globalThis.fetch = smn(1, () => { put('turno', Date.now() + ':otro'); return xml; }).fetch;
    await tick();
    assert.equal(read('latest'), raw);
    assert.equal(read('seen'), '{}');
    assert.match(read('turno'), /:otro$/);
    put('turno', String(Date.now() - 200000));
    globalThis.fetch = smn(1, () => xml).fetch;
    await tick();
    assert.equal(read('latest'), raw);
    assert.deepEqual(waits, Array(8).fill(5000));
    put('turno', '0');
    await tick();
    assert.equal(JSON.parse(read('latest')).alerts.length, 1);
    assert.ok(JSON.parse(read('seen'))[links[0]]);
    assert.equal(read('turno'), undefined);
    assert.equal(read('vistos'), undefined);

    const legacy = JSON.stringify({ ...emptyState(), checked: { levels: at, alertsSmn: at, weather: at }, feeds: { old: {} } });
    put('latest', legacy);
    put('vistos', '{"Gestión":{}}');
    let steal = true;
    globalThis.fetch = mock(u => {
      if (steal) put('turno', Date.now() + ':otro');
      return u.includes('wp-json') ? [] : '<rss><item><link>https://a.org/1</link><title>Local</title><pubDate>' + at + '</pubDate></item></rss>';
    }).fetch;
    await tick('B');
    assert.equal(waits.pop(), 20000);
    assert.equal(read('latest'), legacy);
    assert.equal(read('vistos'), '{"Gestión":{}}');
    steal = false;
    put('turno', '0');
    await tick('B');
    assert.equal(waits.pop(), 20000);
    assert.equal('feeds' in JSON.parse(read('latest')), false);
    const history = JSON.parse(read('vistos'));
    assert.deepEqual(history['Gestión'], {}); // lo de las otras tareas no se toca
    assert.equal(history['El Comercial'].ids.length, 1);
  } finally { globalThis.fetch = original; db.close(); }
}
console.log('recolección y turno: bien');

if (process.argv.includes('--cpu')) {
  const feed = '<rss>' + Array.from({ length: 25 }, (_, i) => `<item><title>${i ? 'Local' : 'Inundación en Formosa'}</title><link>https://a.org/${i}</link><pubDate>${at}</pubDate></item>`).join('') + '</rss>';
  const posts = Array.from({ length: 25 }, (_, i) => ({ record: { createdAt: at, text: 'Una noticia local acerca de la ciudad de Formosa' }, author: { handle: 'ana.ar' }, uri: 'at://ana/' + i }));
  const detail = { datos: { serie: { desde: '2026-11-14', valores: rain.slice(0, 45) } } };
  const fixtures = {
    levels: levels(ports.length), dmh: dmh(py.length), details: detail, flow: flood, weather, dry: wx,
    alertsSmn: smn(40, () => xml), alertsWmo: wmo,
    quakes: { features: Array(60).fill({ properties: { time: +new Date(at), mag: 5, url: 'https://a.org/' }, geometry: { coordinates: [-55, -30, 5] } }) },
    gdacs: { features: Array(30).fill({ properties: { country: 'Argentina', eventtype: 'FL', alertlevel: 'Red' } }) },
    news: mock(u => u.includes('wp-json') ? [] : feed), news2: feed, social: mock(u => u.includes('bsky') ? { posts } : [])
  };
  console.log('WMO bytes', Buffer.byteLength(wmo));
  for (const [name, value] of Object.entries(fixtures)) {
    const io = value.fetch ? value : mock(() => value), st = emptyState(), history = {};
    if (name === 'flow') {
      for (const slug of Object.keys(CELLS)) st.regions[slug] = { ser: { from: dates[0], vals: flood[0].daily.river_discharge.slice(0, 45) } };
    }
    await run(name, io, st, history);
    assert.deepEqual(st.errors, {});
    const start = process.threadCpuUsage();
    let n = 0, ms;
    do {
      await run(name, io, st, history);
      n++;
      const delta = process.threadCpuUsage(start);
      ms = (delta.user + delta.system) / 1000;
    } while (ms < 156);
    console.log(name, (ms / n).toFixed(2), 'ms', n);
  }
}

// Comparar la lectura selectiva con la completa, incluso si areaDesc va primero.
{
  const rows = Array.from({ length: 150 }, (_, i) => {
    const oid = [600, 858, 604][i % 3];
    const id = 'urn:oid:2.49.0.1.' + (i < 4 || i === 149 ? oid : 840) + '.' + i;
    const area = ['Capital', 'Montevideo', 'Lima'][i % 3];
    const first = i % 2 ? { areaDesc: area, id } : { id, areaDesc: area };
    const row = { ...first, event: 'Lluvia ' + i, headline: 'Atención "río" }, { { ]} "id": "falso"',
      sent: '2026-12-28 10:00:00', expires: i === 3 ? '2026-12-28 11:00:00' : '2026-12-29 12:00:00', s: 3 };
    return '{' + Object.entries(row).map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(', ') + '}';
  });
  const raw = '{"itemCount": 150, "lastUpdated": "2026-12-28 11:00:00", "items": [' + rows.join(', ') + ']}';
  const state = emptyState(), full = emptyState();
  const parse = JSON.parse, sizes = [];
  try {
    JSON.parse = s => { sizes.push(s.length); return parse(s); };
    await run('alertsWmo', mock(() => raw), state);
  } finally { JSON.parse = parse; }
  assert.ok(sizes.length && sizes.every(n => n < raw.length));
  await run('alertsWmo', mock(() => JSON.stringify(parse(raw))), full);
  assert.equal(full.alerts.length, 4);
  assert.deepEqual(state, full);
  // Con la cuenta cambiada, el archivo entero sigue valiendo.
  const other = emptyState(); await run('alertsWmo', mock(() => raw.replace(/"itemCount": \d+/, '"itemCount": 1')), other); assert.deepEqual(other, full);
  for (const broken of [raw.slice(0, -500), raw.replace('"event":', '"event"!')]) {
    await fails('alertsWmo', state, broken);
    assert.equal(state.errors.alertsWmo, 'WMO: formato distinto');
  }
}
// Lo que el organismo corrigió: la fuente sigue dando el valor viejo y los cambios que salen de compararse con él.
{
  const l = [{ slug: 'x', at: '2026-12-30T21:00:00-03:00', de: 10.9, v: 10.79 }], d = (at, v, c, h, s = 'x') => cambio(s, at, v, c, h, l);
  assert.equal(corregida('x', '2026-12-31T00:00:00Z', 10.9, l), 10.79, 'la misma hora escrita de otra forma');
  for (const [s, at, v] of [['y', l[0].at, 10.9], ['x', '2026-12-31T21:00:00-03:00', 10.9], ['x', l[0].at, 10.79], ['x', l[0].at, 10.8]]) assert.equal(corregida(s, at, v, l), v);
  // Caso real: 10,83 m contra 10,90 daba −7 cm; contra 10,79 son +4.
  assert.equal(d('2026-12-31T21:00:00-03:00', 10.83, -.07, 24), .04); assert.equal(d('2027-01-01T21:00:00-03:00', 10.88, -.02, 48), .09); assert.equal(d('2027-01-02T20:00:00-03:00', 10.95, .05, 72), .16);
  for (const t of ['18:00', '23:00']) assert.equal(d(`2026-12-31T${t}:00-03:00`, 10.83, -.07, 24), -.07, 'otra medición que también dio 10,90');
  assert.equal(corregida('x', l[0].at, 10.905, l), 10.905, 'otro valor parecido');
  assert.equal(d(l[0].at, 10.9, .35, 24), .24, 'la corregida es la última'); assert.equal(d(l[0].at, 10.79, .24, 24), .24, 'la fuente ya la corrigió');
  assert.equal(d('2026-12-31T21:00:00-03:00', 10.83, .28, 48), .28, 'compara con otra medición'); assert.equal(d('2026-12-31T21:00:00-03:00', 10.83, .04, 24), .04, 'la fuente ya rehizo el cambio');
  assert.equal(d('2026-12-31T21:00:00-03:00', 10.83, -.07, 24, 'y'), -.07); assert.equal(d('2027-01-09T21:00:00-03:00', 10.8, -.1, 24), -.1, 'otro día con la misma altura'); assert.equal(d(l[0].at, 10.9, undefined, 24), null);
}
{ // y de punta a punta, con la de Formosa: última, anterior y 24 horas después
  const st = emptyState(), con = (medidoEn, valor, h24, h48) => ({ datos: ports.map(r => ({ localidad: { id: r.gauge, niveles: { alerta: 7.8, evacuacion: 8.3 } }, estado: { ultima: { valor, medidoEn }, estadoNiveles: 'evacuacion', variacionM: { h24, h48 } } })) });
  const ver = async (t, ...x) => { await run('levels', mock(() => con(t, ...x), (Date.parse(t) - Date.parse(at)) / 6e4 + 60), st); assert.ok(!st.errors.levels, st.errors.levels); return st.regions.formosa.lv; };
  let x = await ver('2026-12-30T21:00:00-03:00', 10.9, .35); assert.equal(x.v, 10.79); assert.equal(x.d24, .24); assert.equal(x.st, 'evacuacion');
  st.regions.formosa.lv.v = 10.9; // guardada antes de que supiéramos de la corrección
  x = await ver('2026-12-31T00:00:00-03:00', 10.79, .22); assert.deepEqual(x.prev, { v: 10.79, at: '2026-12-30T21:00:00-03:00' }); assert.equal(x.d24, .22);
  x = await ver('2026-12-31T21:00:00-03:00', 10.83, -.07, .28); assert.equal(x.v, 10.83); assert.equal(x.d24, .04); assert.equal(x.d48, .28); assert.equal(x.d72, null);
  assert.equal(st.regions.corrientes.lv.d24, -.07, 'las demás zonas, con los mismos números, quedan como se publicaron');
  // Si llega otra medición cuando todavía estaba guardada la que se corrigió, Telegram no anuncia una bajante que no hubo.
  const lv = (v, at) => ({ regions: { formosa: { lv: { v, at, st: 'evacuacion' } } } }), antes = '2026-12-30T21:00:00-03:00', luego = '2026-12-31T00:00:00-03:00';
  assert.deepEqual(changes(lv(10.9, antes), lv(10.79, luego), Date.parse(luego)).list, []);
  assert.match(changes(lv(10.9, antes), lv(10.83, luego), Date.parse(luego)).list[0].txt, /Subió 4 cm/);
  // Sin umbrales vale el nivel que dice la fuente.
  const solo = emptyState(), j = con(antes, 10.9, .35); for (const d of j.datos) delete d.localidad.niveles; await run('levels', mock(() => j, 1e4), solo); assert.equal(solo.regions.formosa.lv.v, 10.79); assert.equal(solo.regions.formosa.lv.st, 'evacuacion');
}
// Una fecha del futuro no entra, y si ya estaba guardada no tapa lo que se mide después. Una respuesta enorme se rechaza sin leerla.
{
  const con = (medidoEn, v) => ({ datos: ports.map((r, i) => ({ localidad: { id: r.gauge }, estado: { ultima: { valor: v, medidoEn: i ? at : medidoEn } } })) }), z = ports[0].slug, st = emptyState();
  await run('levels', mock(() => con('2027-06-01T00:00:00Z', 9)), st); assert.ok(!st.errors.levels); assert.equal(st.regions[z]?.lv, undefined); assert.equal(st.regions[ports[1].slug].lv.v, 9);
  st.regions[z] = { lv: { v: 9, at: '2027-06-01T00:00:00Z' } }; await run('levels', mock(() => con(at, 3)), st); assert.equal(st.regions[z].lv.v, 3); assert.equal(st.regions[z].lv.prev, null, 'la del futuro no queda como anterior');
  await run('levels', mock(() => con('2026-12-28T12:30:00Z', 8)), st); assert.equal(st.regions[z].lv.v, 3, 'tampoco media hora adelantada');
  await run('levels', mock(() => con('2026-12-28T08:00:00-03:00', 2)), st); assert.equal(st.regions[z].lv.v, 3, 'las 08:00 de Argentina son anteriores a las 12:00 UTC');
  await run('levels', { ...mock(() => null), fetch: async () => ({ ok: true, headers: new Headers({ 'content-length': '3e7' }), json() { throw Error('no se lee'); } }) }, st); assert.match(st.errors.levels, /demasiado grande/);
}
