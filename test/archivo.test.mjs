import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { archivo, historial } from '../src/archivo.js';
import { emptyState } from '../src/collect.js';
import worker from '../src/worker.js';

const sql = new DatabaseSync(':memory:'), schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
sql.exec(schema); sql.exec(schema);
const one = (q, ...a) => sql.prepare(q).get(...a), batches = [];
const DB = {
  prepare(q) {
    const bind = (...args) => {
      const p = q.includes('?1') ? [Object.fromEntries(args.map((v, i) => [i + 1, v]))] : args;
      return { bind, q, first: () => one(q, ...p), run: () => /^SELECT|RETURNING/.test(q) ? { results: sql.prepare(q).all(...p) } : { meta: sql.prepare(q).run(...p) } };
    };
    return bind();
  },
  batch(list) {
    batches.push(list.map(s => s.q));
    sql.exec('BEGIN');
    try { const r = list.map(s => s.run()); sql.exec('COMMIT'); return r; }
    catch (e) { sql.exec('ROLLBACK'); throw e; }
  }
};
const put = (k, v) => sql.prepare('INSERT OR REPLACE INTO kv VALUES(?,?)').run(k, typeof v === 'string' ? v : JSON.stringify(v));
const latest = () => JSON.parse(one("SELECT v FROM kv WHERE k='latest'").v);
const now = Date.parse('2026-12-30T01:52Z'), day = i => new Date(now - 108e5 + i * 864e5).toISOString().slice(0, 10);
const pts = [[day(1), 6, 5, 7]], next = [[day(1), 7, 6, 8]];
const fc = { src: 'ina', at: new Date(now).toISOString(), pts }, calc = { cal: { d: day(0) }, tr: pts };
const ser = { from: day(-4), vals: [7.1, null, 0, -1, null] };
const st = { ...emptyState(), regions: {
  formosa: { ser, fc, ...calc }, asuncion: { ser },
  goya: { fc: { ...fc, src: undefined }, ...calc, cal: { d: day(-1) } },
  mal: 'no es JSON', nada: null, otra: { ser: { from: 'mal', vals: [1] }, fc: { ...fc, at: 'mal' } },
  rota: { ser: { from: day(0), vals: ['x', {}, null] }, fc: { ...fc, pts: 'x' }, tr: 'x', cal: calc.cal }
} };
put('latest', st); put('turno', 'yo');
const record = (owner = 'yo') => DB.batch(archivo(DB, owner, now)).map(s => s.meta.changes);
assert.deepEqual(record('otro'), [0, 0, 0, 0]);
assert.deepEqual(record(), [6, 2, 0, 0]);
assert.deepEqual(record(), [0, 0, 0, 0]);
const forecast = src => one('SELECT * FROM pron WHERE slug=? AND src=? AND em=?', 'formosa', src, day(0));
for (const src of ['calc', 'ina']) {
  assert.equal(forecast(src).re, 0); assert.deepEqual(JSON.parse(forecast(src).pts), pts);
}
st.regions.formosa = { ser: { ...ser, vals: [7.2, null, 0, null] }, fc: { ...fc, pts: next }, ...calc, tr: next };
put('latest', st);
assert.deepEqual(record(), [1, 0, 0, 0]);
assert.equal(one('SELECT count(*) n FROM nivel').n, 6);
for (const src of ['calc', 'ina']) assert.deepEqual(JSON.parse(forecast(src).pts), pts);
sql.exec("UPDATE pron SET re=CASE src WHEN 'ina' THEN 2 ELSE 1 END");
assert.deepEqual(record(), [0, 2, 0, 0]);
for (const src of ['calc', 'ina']) {
  assert.equal(forecast(src).re, 0); assert.deepEqual(JSON.parse(forecast(src).pts), next);
}

// Cada medición con su hora: la de ahora y la anterior, una sola vez; no las diarias ni las de fecha rara, y se borran a los 45 días.
{
  const lv = { v: 10.57, at: '2026-12-29T21:00:00-03:00', prev: { v: 10.55, at: '2026-12-29T18:00:00-03:00' } }, keep = structuredClone(st.regions);
  Object.assign(st.regions, { formosa: { ...st.regions.formosa, lv }, corrientes: { lv: { v: 8.3, at: '2026-12-29T22:00:00-03:00' } }, asuncion: { lv: { ...lv, day: 1 } }, goya: { lv: { v: 'x', at: lv.at } }, itati: { lv: { v: 5, at: '2027-03-01T00:00:00-03:00' } }, rosario: { lv: { v: 5, at: day(0) } } });
  put('latest', st); sql.exec("INSERT INTO lectura VALUES ('formosa','2026-11-01T00:00:00-03:00',7),('vieja','2026-01-01T00:00:00-03:00',1)");
  assert.deepEqual(record('otro'), [0, 0, 0, 0]); assert.deepEqual(record().slice(2), [3, 2]); assert.deepEqual(record().slice(2), [0, 0]);
  lv.v = 10.58; put('latest', st); assert.deepEqual(record().slice(2), [1, 0]); // corrección de la misma hora
  assert.deepEqual(sql.prepare("SELECT at,v FROM lectura WHERE slug='formosa' ORDER BY at").all().map(x => [x.at, x.v]), [['2026-12-29T18:00:00-03:00', 10.55], ['2026-12-29T21:00:00-03:00', 10.58]]);
  st.regions = keep; put('latest', st); sql.exec("DELETE FROM lectura WHERE slug<>'formosa'");
}
{ // lo que el organismo corrigió se arregla también en lo guardado: solo esa medición, solo si sigue con el valor viejo y solo con el turno
  const at = '2026-12-30T21:00:00-03:00', luego = Date.parse('2026-12-31T12:00Z'), filas = [['formosa', at, 10.9], ['formosa', '2026-12-31T00:00:00-03:00', 10.9], ['corrientes', at, 10.9]];
  const ver = () => sql.prepare('SELECT slug,at,v FROM lectura ORDER BY slug DESC, at').all().map(x => [x.slug, x.at, x.v]), guardar = (owner, t) => DB.batch(archivo(DB, owner, t)).map(s => s.meta.changes).slice(4);
  const poner = l => { sql.exec('DELETE FROM lectura'); for (const f of l) sql.prepare('INSERT INTO lectura VALUES (?,?,?)').run(...f); }, estaba = ver(); poner(filas);
  assert.deepEqual(guardar('yo', now), []); assert.deepEqual(guardar('otro', luego), [0]); assert.deepEqual(ver(), filas);
  assert.deepEqual(guardar('yo', luego), [1]); assert.deepEqual(guardar('yo', luego), [0]);
  filas[0][2] = 10.79; assert.deepEqual(ver(), filas); filas[0][2] = 10.8; poner(filas); assert.deepEqual(guardar('yo', luego), [0]); assert.deepEqual(ver(), filas); assert.deepEqual(guardar('yo', luego + 60 * 864e5), []);
  poner(estaba);
}
{ // el boletín de la DMH queda una sola vez por emisión, y solo con el turno
  const st = latest(), v = [['2027-01-04', 9.48, 9.1, 9.86]], n = () => sql.prepare("SELECT slug, em, pts FROM pron WHERE src='dmh' ORDER BY slug").all().map(x => ({ ...x }));
  put('latest', { ...st, dmhfc: { em: '2026-12-28', u: 'x', v: { asuncion: v, pilar: v } } }); record('otro'); assert.deepEqual(n(), []);
  record(); record(); assert.deepEqual(n(), ['asuncion', 'pilar'].map(slug => ({ slug, em: '2026-12-28', pts: JSON.stringify(v) })));
  put('latest', { ...st, dmhfc: { em: '2026-12-28', u: 'x' } }); record(); sql.exec("DELETE FROM pron WHERE src='dmh'"); put('latest', st);
}
{ // Comparamos el texto entero para detectar hasta un cambio de formato en los numeros.
  const serie = src => `(SELECT json_group_array(json_array(em,json(pts),re)) FROM
    (SELECT em,pts,re FROM pron WHERE slug=?1 AND src='${src}' AND em BETWEEN date(?2,'-99 days') AND ?2 ORDER BY em))`;
  const consulta = `WITH RECURSIVE
    limites AS (SELECT min(dia) desde, max(dia) hasta FROM nivel
      WHERE slug=?1 AND dia BETWEEN date(?2,'-399 days') AND ?2 AND v IS NOT NULL),
    dias(d) AS (SELECT desde FROM limites WHERE desde IS NOT NULL
      UNION ALL SELECT date(d,'+1 day') FROM dias, limites WHERE d<hasta)
    SELECT json_object('t',?3,'slug',?1,'desde',desde,
      'obs',json((SELECT json_group_array(v) FROM
        (SELECT v FROM dias LEFT JOIN nivel ON slug=?1 AND dia=d ORDER BY d))),
      'ina',json(${serie('ina')}),'calc',json(${serie('calc')}),
      'lec',json((SELECT json_group_array(json_array(at,v)) FROM
        (SELECT at,v FROM lectura WHERE slug=?1 AND at>=date(?2,'-31 days') ORDER BY unixepoch(at))))) v FROM limites`;
  const t = Date.parse('2024-03-03T01:00Z'), hoy = '2024-03-02';
  sql.exec(`SAVEPOINT casos;
    INSERT INTO nivel VALUES ('huecos','2024-02-26',NULL),('huecos','2024-02-27',-1.25),
      ('huecos','2024-02-28',NULL),('huecos','2024-03-01',0),('huecos','2024-03-02',NULL),
      ('una','2024-02-29',1.2345678901234567),('nulos','2024-02-29',NULL),('nulos','2024-03-01',NULL);
    INSERT INTO lectura VALUES ('huecos','2024-02-29T23:00:00-03:00',2),
      ('huecos','2024-03-01T01:00:00Z',1.5),('huecos','2024-03-01T02:00:00Z',NULL);
    INSERT INTO pron VALUES ('huecos','ina','2024-03-02','[[1.00, null]]',2),
      ('huecos','ina','2024-02-29','[[2]]',0),('huecos','calc','2024-03-01','[[3]]',1),
      ('huecos','dmh','2024-03-01','[[4]]',0),('nulos','calc','2024-03-02','[[5]]',0)`);
  for (const slug of ['huecos', 'una', 'nulos', 'vacia'])
    assert.equal(await historial(DB, slug, t), DB.prepare(consulta).bind(slug, hoy, t).first().v, slug);
  sql.exec('ROLLBACK TO casos; RELEASE casos');
}
{ // Una sola busqueda por tabla, con el rango completo de la clave.
  const plan = [];
  await historial({ prepare(q) {
    plan.push(...sql.prepare('EXPLAIN QUERY PLAN ' + q).all().map(r => r.detail));
    return DB.prepare(q);
  } }, 'formosa', now);
  assert.deepEqual(plan.filter(s => /^(SEARCH|SCAN) (nivel|pron|lectura)\b/.test(s)).sort(), [
    'SEARCH lectura USING PRIMARY KEY (slug=? AND at>?)',
    'SEARCH nivel USING PRIMARY KEY (slug=? AND dia>? AND dia<?)',
    'SEARCH pron USING PRIMARY KEY (slug=? AND src=? AND em>? AND em<?)'
  ]);
  assert.doesNotMatch(plan.join('\n'), /RECURSIVE|CORRELATED/);
}

// La ventana de lectura no borra el archivo.
const cache = new Map(), ASSETS = { fetch: () => new Response('página', { status: 404 }) };
globalThis.caches = { default: { match: k => cache.get(k.url)?.clone(), put: (k, r) => cache.set(k.url, r) } };
const request = (path, method = 'GET', db = DB) => worker.fetch(new Request('https://x.test/data/niveles/' + path, { method }), { DB: db, ASSETS }, { waitUntil() {} });
const clock = Date.now;
try {
  Date.now = () => now;
  for (const path of ['desconocido.js', 'herradura.js', 'formosa.json', 'formosa/a.js', 'constructor.js']) assert.equal((await request(path)).status, 404);
  assert.equal((await request('formosa.js', 'POST')).status, 404);
  const fail = await request('formosa.js', 'GET', {});
  assert.equal(fail.status, 503); assert.equal(fail.headers.get('cache-control'), 'no-store'); assert.equal(cache.size, 0);
  const head = await request('formosa.js?a', 'HEAD');
  assert.equal(head.status, 200); assert.equal(head.body, null);
  assert.deepEqual([...cache.keys()], ['https://x.test/data/niveles/formosa.js']);
  const r = await request('formosa.js?b', 'GET', {});
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('cache-control'), 'public, max-age=0, s-maxage=3600, stale-while-revalidate=60, stale-if-error=86400');
  assert.deepEqual(await r.json(), { t: now, slug: 'formosa', desde: day(-4), obs: [7.2, null, 0, -1], ina: [[day(0), next, 0]], calc: [[day(0), next, 0]], lec: [['2026-12-29T18:00:00-03:00', 10.55], ['2026-12-29T21:00:00-03:00', 10.58]] });
  assert.equal((await request('formosa.js', 'HEAD')).body, null);
  assert.deepEqual(await (await request('asuncion.js')).json(), { t: now, slug: 'asuncion', desde: day(-4), obs: [7.1, null, 0, -1], ina: [], calc: [], lec: [] });
  assert.deepEqual(await (await request('rosario.js')).json(), { t: now, slug: 'rosario', desde: null, obs: [], ina: [], calc: [], lec: [] });
  for (const i of [-400, -399, 0, 1]) sql.prepare("INSERT INTO nivel VALUES ('formosa',?,?)").run(day(i), i);
  for (const i of [-1, -100, -99, 1]) sql.prepare("INSERT INTO pron VALUES ('formosa','ina',?,?,2)").run(day(i), JSON.stringify(pts));
  cache.clear();
  const a = await (await request('formosa.js')).json();
  assert.equal(a.desde, day(-399)); assert.equal(a.obs.length, 400); assert.equal(a.obs[0], -399); assert.equal(a.obs.at(-1), 0);
  assert.deepEqual(a.ina, [[day(-99), pts, 2], [day(-1), pts, 2], [day(0), next, 0]]);
  assert.equal(one('SELECT count(*) n FROM pron').n, 6);
} finally { Date.now = clock; }

// Corridas reales del Worker, con y sin tablas, y pérdida del turno.
sql.exec('DELETE FROM kv; DELETE FROM pron; DELETE FROM nivel');
const base = { ...emptyState(), checked: Object.fromEntries('levels alertsSmn weather alertsWmo quakes dmh sgb sg salto dmhfc gdacs ina details flow dry calc'.split(' ').map(k => [k, 'ayer'])),
  regions: { formosa: { ser: { from: day(-44), vals: Array(45).fill(6) }, lv: { at: day(0) + 'T06:00:00-03:00', v: 6, d72: .3 } } } };
put('latest', base);
const tick = async (t = now) => { batches.length = 0; await worker.scheduled({ scheduledTime: t }, { DB }); };
const original = globalThis.fetch;
try {
  let calls = 0, steal = false, fail = false;
  globalThis.fetch = async u => {
    calls++;
    if (steal) put('turno', 'otro');
    if (fail) throw Error('sin datos');
    const id = u.includes('/312/') ? 312 : 289;
    return Response.json(JSON.parse(readFileSync(new URL('../.data/ina-' + id + '.json', import.meta.url))));
  };
  await tick(now - 15 * 6e4);
  assert.equal(calls, 0); assert.equal(batches.length, 2);
  assert.deepEqual(JSON.parse(forecast('calc').pts), latest().regions.formosa.tr);
  assert.equal(one('SELECT count(*) n FROM nivel').n, 45);
  await tick();
  assert.equal(calls, 2); assert.equal(batches.length, 2);
  assert.match(batches[1][0], /^UPDATE kv/); assert.match(batches[1][1], /INSERT INTO nivel/);
  assert.equal(one("SELECT count(*) n FROM pron WHERE src='ina'").n, 10);
  assert.deepEqual(JSON.parse(forecast('ina').pts), latest().regions.formosa.fc.pts);
  sql.exec('DELETE FROM pron; DELETE FROM nivel');
  steal = true;
  await tick();
  assert.equal(one('SELECT count(*) n FROM nivel').n, 0);
  assert.equal(one('SELECT count(*) n FROM pron').n, 0);
  sql.exec("DELETE FROM kv WHERE k='turno'");
  steal = false; fail = true;
  await tick();
  assert.ok(latest().errors.ina); assert.equal(one('SELECT count(*) n FROM nivel').n, 0);
  fail = false;
  sql.exec('DROP TABLE lectura');
  await tick();
  assert.equal(latest().errors.ina, undefined);
  sql.exec('DROP TABLE pron');
  await tick();
  assert.equal(batches.length, 3); assert.equal(latest().errors.ina, undefined);
  assert.equal(one('SELECT count(*) n FROM nivel').n, 0);
  assert.equal(one("SELECT v FROM kv WHERE k='turno'"), undefined);
  put('latest', base); sql.exec('DROP TABLE nivel');
  await tick(now - 15 * 6e4);
  assert.ok(latest().regions.formosa.tr); assert.ok(latest().regions.formosa.cal);
  assert.equal(one("SELECT v FROM kv WHERE k='turno'"), undefined);
} finally { globalThis.fetch = original; sql.close(); }
console.log('archivo y consulta de niveles: bien');
