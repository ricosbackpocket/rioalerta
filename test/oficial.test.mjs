import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIfrc, parseOps, parseGob, feeds, gob, mute } from '../src/oficial.js';
import worker from '../src/worker.js';

const now = new Date('2026-12-29T07:00:00Z');
test('GO, último por tipo, solo cifras y ningún contacto', () => {
  const x = { id: 18741, created_at: '2026-12-23T19:05:37.696972Z', dtype_details: { name: 'Flood' },
    countries: [134], title: 'Paraguay River floods Cyclone', gov_num_dead: 24, num_displaced: 21000, other_num_affected: 20000,
    gov_num_missing: 0, num_injured: null, contacts: [{ name: 'Privado', email: 'privado@test.org', phone: '112233' }],
    user_details: { name: 'Privado' }, description: 'Privado' };
  const change = (name, id, day) => ({ ...x, id, dtype_details: { name }, created_at: day + 'T12:00:00Z' });
  const results = [change('Flood', 1, '2026-12-10'), change('Epidemic', 2, '2026-12-28'), x,
    change('Landslide', 3, '2026-12-15'), change('Storm', 4, '2026-12-16'), change('Drought', 5, '2026-10-01')];
  const reports = parseIfrc({ results }, now, 'PY');
  assert.deepEqual(reports.map(a => a.id), [18741, 4]);
  assert.deepEqual(reports[0], { id: x.id, d: x.created_at, ty: 'Flood', s: x.title, g: { dead: 24, missing: 0 }, c: { displaced: 21000 }, o: { affected: 20000 } });
  assert.doesNotMatch(JSON.stringify(reports), /Privado|@|112233|contacts/);
  assert.deepEqual(parseIfrc({ results }, now, 'AR'), []);
  const storm = { ...change('Other', 18711, '2026-12-09'), title: 'Severe Storm Py 08/12/2026' };
  assert.equal(parseIfrc({ results: [storm] }, now)[0].ty, 'Storm');
  assert.deepEqual(parseIfrc({ results: [results.at(-1), { ...x, gov_num_dead: null, gov_num_missing: null, num_displaced: null, other_num_affected: null }] }, now), []);
  assert.throws(() => parseIfrc({}, now));
});
test('operaciones activas de la región', () => {
  const x = { code: 'MDRPY025', name: 'Paraguay - Floods', country: { iso: 'PY' }, dtype: { name: 'Flood' }, atype_display: 'DREF',
    start_date: '2026-12-19T00:00:00Z', end_date: '2027-06-30T00:00:00Z', amount_requested: 363473, amount_funded: 363473, num_beneficiaries: 12500 };
  assert.deepEqual(parseOps({ results: [x, { ...x, country: { iso: 'CU' } }, { ...x, end_date: x.start_date }, { ...x, dtype: { name: 'Earthquake' } }] }, now),
    [{ cc: 'PY', code: x.code, name: x.name, ty: 'DREF', from: x.start_date, to: x.end_date, ask: 363473, got: 363473, ppl: 12500 }]);
});
const item = (title, path, date = 'Sat, 26 Dec 2026 12:08:49 +0000') => '<item><title><![CDATA[' + title + ']]></title><link>' + path + '</link><pubDate>' + date + '</pubDate></item>';
test('RSS, enlaces, filtros, duplicados y conservación', async () => {
  const title = 'Gobierno activa evacuación preventiva de Alberdi ante crecida del río Paraguay';
  const body = item(title, '/noticias/1') + item(title, '/noticias/2') + item('Evacuación por inundaciones', 'https://otro.org/') +
    item('Fulano: “Evacuar por inundaciones”', '/3') + item('Capacitación sobre evacuación por inundaciones', '/4') +
    item('Decreto por inundaciones', '/5', '2026-12-01') + item('Evacuación por crecida', 'http://www.presidencia.gov.py/6');
  const seen = {}, all = parseGob(body, feeds[0], now, [], seen), v = all.filter(x => x.t === title);
  assert.deepEqual(all.map(x => x.u), ['https://www.presidencia.gov.py/noticias/1', 'https://www.presidencia.gov.py/6'], 'mismo sitio en http: pasa a https; otro sitio: afuera');
  assert.equal(parseGob(item('Evacuación por crecida', 'https://presidencia.gov.py/8'), feeds[0], now)[0].u, 'https://presidencia.gov.py/8');
  assert.equal(parseGob(item('Evacuación por crecida', 'https://mala-presidencia.gov.py/8') + item('Evacuación', 'javascript:alert(1)'), feeds[0], now).length, 0);
  // Para el registro: solo el dominio de la noticia más nueva, nunca el enlace.
  const log = {}; parseGob(item(title, 'https://u:clave@otro.org/x?token=1', 'Fri, 25 Dec 2026 12:00:00 +0000') + item(title, '/9'), feeds[0], now, [], log);
  assert.deepEqual(log, { last: Date.parse('2026-12-26T12:08:49Z'), host: 'www.presidencia.gov.py' });
  assert.equal(v.length, 1); assert.equal(v[0].k, 'evac'); assert.ok(v[0].regs.includes('alberdi'));
  const io = { now: () => now, fetch: async () => ({ ok: true, text: () => item('El Gobierno de Formosa decretó la Emergencia Hídrica por 180 días', '/7') }) };
  const row = await gob(io, { v }, 1);
  assert.equal(row.v.length, 2); assert.equal(row.v[0].k, 'decl');
  assert.throws(() => parseGob('<html>error</html>', feeds[0], now));
});
test('Paraguay queda con Presidencia y SEN y se purgan las fuentes retiradas', () => {
  assert.deepEqual(feeds.filter(([cc]) => cc === 'PY').map(([, n]) => n), ['Presidencia', 'SEN']);
  const [a] = parseGob(item('Evacuación por crecida', '/1'), feeds[0], now);
  const previous = [a, { ...a, n: 'Agencia IP', u: '/2' }, { ...a, n: 'Otra fuente retirada', u: '/3' }];
  assert.deepEqual(parseGob(item('Reunión', '/4'), feeds[1], now, previous), [a]);
});
test('gob registra hasta seis descartes recientes solo si la lectura no aporta anuncios', async t => {
  const log = t.mock.method(console, 'log', () => {});
  const index = feeds.findIndex(([, n]) => n === 'Gestión de Riesgos');
  const read = (body, v = []) => gob({ now: () => now, fetch: async () => ({ ok: true, text: () => body }) }, { v }, index);
  const body = item('Viejo', '/1', '2026-12-15T06:59:59Z') + item('Futuro', '/2', '2026-12-30') +
    item('Evacuación por crecida', 'https://otro.org/3') +
    item('Taller\r\nde prevención https://ejemplo.org/privado', '/4', '2026-12-27') +
    item('A'.repeat(120), '/5') + [1, 2, 3, 4, 5].map(i => item('Curso ' + i, '/curso/' + i)).join('');
  const row = await read(body);
  assert.deepEqual(row, { at: now.toISOString(), v: [] });
  assert.deepEqual(log.mock.calls[0].arguments.slice(6), ['Taller de prevención', 'A'.repeat(110), 'Curso 1', 'Curso 2', 'Curso 3', 'Curso 4']);
  const saved = await read(body + item('Evacuación por crecida', '/6'));
  assert.equal(saved.v.length, 1);
  assert.equal(log.mock.calls[1].arguments.length, 6);
  assert.deepEqual(await read(body, saved.v), saved);
  assert.deepEqual(log.mock.calls[2].arguments, log.mock.calls[0].arguments);
});
test('Ecuador: el título habla de la gente y el texto, del peligro', () => {
  const feed = feeds.find(([, n]) => n === 'Gestión de Riesgos');
  const one = (t, u, text, tag = 'description') => `<item><title>${t}</title><link>https://www.gestionderiesgos.gob.ec/${u}/</link><pubDate>Sat, 26 Dec 2026 20:00:00 +0000</pubDate><${tag}><![CDATA[<p>${text}</p>]]></${tag}></item>`;
  const help = 'El Gobierno Nacional despliega 2.381 efectivos y moviliza 2.500 kits para atender a familias afectadas en Esmeraldas';
  const rescue = 'El Gobierno Nacional coordina las operaciones de búsqueda, rescate y atención a la población afectada en Manabí';
  const v = parseGob(one(help, 'a', 'Tras las intensas lluvias en la provincia') + one(rescue, 'b', 'El desbordamiento del río dejó barrios bajo el agua', 'content:encoded') +
    one('SITREP: Eventos por Lluvias con incidencia del Evento El Niño desde el 29 de Agosto Hasta la Fecha', 'c', '') +
    one('Atención a la población afectada por el sismo en Manabí', 'd', 'El temblor de magnitud 6 dañó casas') +
    one('Reconocimiento a servidores públicos por resultados de Evaluación de Desempeño 2025', 'e', 'Trabajaron durante las lluvias') +
    one('SITREP: incendios en Loja', 'f', '') + one('SITREP 2: inundaciones en España', 'h', '') + one('Festival solidario para familias afectadas por inundaciones', 'i', 'Inundaciones') + one('Familias afectadas por el sismo en Manabí', 'j', 'El sismo provocó deslizamientos de tierra') +
    one('Moviliza brigadas ante incendios forestales', 'k', 'Por las lluvias') + one('El municipio despliega telescopios para observar lluvias de meteoros', 'n', '') + one('Familias afectadas por el sismo', 'o', '').replace(/<description>.*<\/description>/, '<description/><category>Lluvias</category>') + one('Moviliza maquinaria para rehabilitar vías tras inundaciones', 'l', '') + one('Taller sobre atención a la población afectada', 'g', 'Por las inundaciones'), feed, now);
  assert.deepEqual(Object.fromEntries(v.map(x => [x.u.at(-2), x.k])), { a: 'ayuda', b: 'ayuda', c: 'info', l: 'recu' });
  const start = process.cpuUsage(); parseGob(one('Familias afectadas en Manabí', 'm', '<content/>'.repeat(40000)), feed, now);
  assert.ok(process.cpuUsage(start).user < 60000);
});
test('fuente detenida solo si la noticia más nueva supera los 60 días, antes del filtro', () => {
  const limit = +now - 60 * 864e5;
  const old = item('Evacuación por crecida', '/1', new Date(limit - 1).toISOString());
  assert.throws(() => parseGob(old, feeds[0], now), { message: 'Fuente detenida' });
  assert.deepEqual(parseGob(old + item('Reunión', '/2', new Date(limit).toISOString()), feeds[0], now), []);
});
test('RSS 1.0 y Atom de Brasil', () => {
  const t = '<title>29/12/2026 - Previsão de riscos geo-hidrológicos</title>', d = '2026-12-29T06:14:27Z';
  const a = parseGob('<item rdf:about="a">' + t + '<link>https://www.gov.br/cemaden/a</link><dc:date>' + d + '</dc:date></item>', feeds[7], now);
  assert.equal(a[0].k, 'info');
  assert.equal(parseGob('<entry>' + t + '<link href="/mdr/b"/><updated>' + d + '</updated></entry>', feeds[6], now)[0].u, 'https://www.gov.br/mdr/b');
});
test('MIDR, asistencia humanitaria sin archivos adjuntos', () => {
  assert.equal(feeds[6][2], 'https://www.gov.br/mdr/pt-br/RSS');
  const t = 'Defesa Civil Nacional integra missão de assistência humanitária no Paraguai';
  const body = item('SITUAÇÃO DE EMERGÊNCIA.jpeg', '/mdr/a') + item('REPASSE.png', '/mdr/b') +
    item('Decreto por inundaciones.PDF', '/mdr/c') + item(t, '/mdr/d', '2026-12-29T04:00Z');
  assert.deepEqual(parseGob(body, feeds[6], now).map(x => [x.t, x.k]), [[t, 'ayuda']]);
});
test('informes diarios, gana el más nuevo del organismo incluso si ya estaba guardado', async () => {
  const day = d => item(d + '/12/2026 - Previsão de riscos geo-hidrológicos ' + (d - 20), '/cemaden/' + d, '2026-12-' + d);
  const io = body => ({ now: () => now, fetch: async () => ({ ok: true, text: () => body }) });
  const v = parseGob(day(26) + day(28) + day(27), feeds[7], now);
  assert.equal(v.length, 1); assert.match(v[0].t, /^28\//);
  const other = { ...v[0], n: 'MIDR', u: 'https://www.gov.br/mdr/28' };
  const row = await gob(io(day(29)), { v: [...v, other] }, 7);
  assert.equal(row.v.length, 2); assert.match(row.v[0].t, /^29\//); assert.deepEqual(row.v[1], other);
  assert.deepEqual((await gob(io(day(27)), row, 7)).v, row.v);
});
test('noticias HTML con fecha local y enlace del organismo', () => {
  const h = '<h3 class="Media-title"><a href="/aviso">Refugios para evacuados por inundaciones</a></h3>';
  const cases = [
    [2, h + '<time datetime="2026-12-28 16:01:00.000"></time></li>', '2026-12-28T21:01'],
    [3, h + '<span class="Box-info">23/12/2026</span></article>', '2026-12-23T03:00'],
    [4, h + '<span class="elementor-post-date"> 16 de Diciembre de 2026 </span><span class="elementor-post-time"> 16:07 </span></article>', '2026-12-16T19:07'],
    [5, '<div class="dateTime"><span>Bogotá, </span>diciembre 23, 2026</div><div class="link-item"><a href="/a">Asistencia a familias por inundaciones</a>', '2026-12-23T05:00']
  ];
  for (const [i, s, at] of cases) {
    const [a] = parseGob(s, feeds[i], now);
    assert.equal(a.at.slice(0, 16), at); assert.equal(a.k, i === 5 ? 'ayuda' : 'refu');
  }
});
test('rutas, una consulta, caché separada, sin metadatos y 503 sin D1', async () => {
  const cache = new Map();
  globalThis.caches = { default: { match: k => cache.get(k.url)?.clone(), put: (k, r) => cache.set(k.url, r) } };
  let calls = 0;
  const DB = { prepare: q => ({ bind: (...keys) => ({ all() {
    calls++; assert.match(q, /FROM kv WHERE k IN/); assert.ok(keys.every(k => /^(est|of):/.test(k)));
    return { results: [{ k: keys[0], v: '{"v":{ "a":1 }}' }] };
  } }) }) };
  for (const [path, names] of [['rios', ['ina', 'sat', 'ideam', 'sgb', 'sia']], ['oficial', ['ifrc', 'ops', 'gob']]]) {
    const get = db => worker.fetch(new Request('https://x.test/data/' + path + '.js?x=1'), { DB: db }, { waitUntil() {} });
    assert.equal((await get()).status, 503);
    const res = await get(DB);
    assert.match(res.headers.get('cache-control'), /s-maxage=300,/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.match(await res.text(), /"v":\{ "a":1 \}/);
    const data = await (await get()).json();
    assert.deepEqual(Object.keys(data), ['t', ...names, ...(path === 'oficial' ? ['mute'] : [])]); assert.ok(Math.abs(data.t - Date.now()) < 6e4); assert.equal(data[names[1]], null);
  }
  assert.equal(calls, 2);
});

test('país mudo: solo si todos sus sitios llevan 6 horas sin leerse', () => {
  const min = 1e6, pe = feeds.findIndex(f => f[0] === 'PE'), py = feeds.flatMap((f, i) => f[0] === 'PY' ? [i] : []);
  assert.deepEqual(mute({}, min), []);
  assert.deepEqual(mute({ ['gob' + pe]: { first: min - 359, last: min } }, min), []);
  assert.deepEqual(mute({ ['gob' + pe]: { first: min - 360, last: min } }, min), ['PE']);
  const e = Object.fromEntries(py.map(i => ['gob' + i, { first: min - 999, last: min }])); assert.deepEqual(mute(e, min), ['PY']);
  delete e['gob' + py[0]]; assert.deepEqual(mute(e, min), []);
});
