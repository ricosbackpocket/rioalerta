import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MEDIDORES, MED, nombreDe, rutaDe } from '../config/medidores.js';
import { REGIONS } from '../config/regions.js';
import { BOT } from '../config/bot.js';

const est = Object.fromEntries(JSON.parse(readFileSync('config/estaciones.json', 'utf8')).l.map(x => [x[0], x]));
test('cada medidor existe en la lista de estaciones, con los mismos datos, y no es el de una ciudad', () => {
  for (const m of MEDIDORES) {
    const e = est[m.id]; assert.ok(e, m.id);
    const [, , , cc, lat, lon, a, ev, x] = e;
    assert.equal(x?.z, undefined, m.slug); assert.deepEqual([m.cc, m.lat, m.lon], [cc, lat, lon]);
    // Los niveles son los oficiales. Solo se dejan afuera los que no tienen sentido (evacuación por debajo de alerta).
    const raro = a != null && ev != null && ev <= a; assert.deepEqual([m.a, m.e, m.d], raro ? [undefined, undefined, undefined] : [a ?? undefined, ev ?? undefined, a != null ? x?.d : undefined], m.slug);
    assert.ok(BOT.cc.includes(m.cc));
  }
});
test('las claves son únicas y no se confunden con una ciudad', () => {
  assert.equal(Object.keys(MED).length, MEDIDORES.length); assert.equal(new Set(MEDIDORES.map(m => m.id)).size, MEDIDORES.length);
  assert.equal(new Set(MEDIDORES.map(m => `${m.name} (${m.prov})`)).size, MEDIDORES.length);
  for (const m of MEDIDORES) assert.match(m.slug, /^est-[a-z]+(-[a-z]+)*$/);
  assert.ok(!REGIONS.some(r => r.slug.startsWith('est-') || ['estacion', 'station', 'estacao'].includes(r.slug)));
  assert.equal(rutaDe(MED['est-humaita']), '/es/estacion/humaita/'); assert.equal(rutaDe(MED['est-humaita'], 'pt'), '/pt/estacao/humaita/');
});

// --- Avisos
import { DatabaseSync } from 'node:sqlite';
import { alDia, archivar, novedades, medidor, textoNivel } from '../src/medidores.js';
import { levelText } from '../src/telegram.js';
import { BY_SLUG } from '../config/regions.js';
import { lineC } from '../src/linea.js';
import { connect, deliver, vencer, webhook } from '../src/bot.js';
import { historial } from '../src/archivo.js';
import { SITE } from '../config/site.js';
import worker from '../src/worker.js';

const H = 36e5, DAY = 24 * H, D30 = Date.parse('2026-12-30T03:00:00Z'), dia = n => D30 + n * DAY;
const slugDe = id => MEDIDORES.find(m => m.id === id).slug;
// pasos: [[nivel, cuándo, demora en horas], …]; devuelve lo que se avisa en cada lectura
const avisa = (src, k, pasos, { seguido = true, av = {}, antes = {} } = {}) => pasos.map(([v, t, h = 9]) => {
  const ahora = { [k]: [v, t, null, null] }, r = novedades(src, antes, ahora, new Set(seguido ? [slugDe(`${src}:${k}`)] : []), t + h * H, av, 'https://s'); av = r.mem; antes = ahora; assert.ok(r.list.length < 2); return r.list[0];
});
test('cada altura nueva se cuenta una vez, con su fecha y su fuente', () => {
  const [a, b, c, d, e] = avisa('sia', 14, [[8.87, dia(-1)], [8.96, dia(0)], [8.96, dia(0)], [8.96, dia(1)], [8.9, dia(2)]]);
  assert.equal(a, undefined, 'la primera lectura no es una novedad');
  assert.deepEqual(b, { regs: ['est-humaita'], pri: 0, u: 'https://s/es/estacion/humaita/', of: 'est-humaita', at: dia(0), v: 8.96, b: 8.87, n: 'null', txt: '📏 Medidor Humaitá (Ñeembucú). Río Paraguay: 8,96 m. Dato del 30/12, SIAGUAPY. Subió 9 cm desde el 29/12.' });
  const [, y, x] = avisa('sia', 6, [[2, dia(0)], [5.4, dia(1), 9], [5.6, dia(1), 11]]); assert.match(alDia(y, [5.45, dia(1), null]).txt, /5,45 m, nivel de ALERTA[^]*La fuente corrigió este dato\. ⚠️/); assert.equal(alDia(y, [4.9, dia(1), null]), y, 'con otro nivel no se toca: lo resuelve el reparto'); assert.match(x.txt, /La fuente corrigió este dato\. ⚠️/, 'corregida sin d24, el salto se mide contra la altura de antes'); assert.equal(x.b, 2);
  assert.equal(c, undefined, 'la misma medición no se repite'); assert.equal(d, undefined, 'sin cambios no se avisa');
  assert.match(e.txt, /8,90 m\. Dato del 01\/01, SIAGUAPY\. Bajó 6 cm desde el 31\/12\.$/);
});
test('la rutina es una por día argentino, aunque la fuente publique varias', () => {
  const h = n => D30 + n * H, l = avisa('ina', 105, [[3.5, h(-10)], [3.6, h(1), 1], [3.65, h(21), 1], [3.7, h(25), 1], [3.7, h(30), 1], [3.8, h(47), 1]]);
  assert.deepEqual(l.map(x => x?.txt.match(/Dato del (\S+ \S+),/)[1]), [undefined, '30/12 01:00', undefined, '31/12 01:00', undefined, undefined]);
  assert.match(l[3].txt, /Subió 10 cm desde el 30\/12 01:00\.$/, 'se cuenta desde la última altura avisada');
});
test('los cambios de nivel van primero y dicen cuál es; en Paraguay, crítico y desastre', () => {
  const l = avisa('ina', 21, [[6.4, dia(0)], [6.55, dia(1)], [6.75, dia(2)], [6.72, dia(3)], [6.3, dia(4)]]);
  assert.deepEqual(l.map(x => x?.pri), [undefined, 2, 3, 0, 1]); assert.deepEqual(l.map(x => x?.st), [undefined, '1', '2', undefined, '0']);
  assert.match(l[1].txt, /^🟠 SUBIÓ DE NIVEL: 📏 Medidor Empedrado \(Corrientes\)\. Río Paraná: 6,55 m, nivel de ALERTA\. Dato del 31\/12, INA\. Subió 15 cm/);
  assert.match(l[2].txt, /^🔴 SUBIÓ DE NIVEL: [^]*nivel de EVACUACIÓN/); assert.match(l[4].txt, /^🟢 BAJÓ DE NIVEL: [^]*por debajo del nivel de alerta/);
  const p = avisa('sia', 6, [[4.97, dia(0)], [5.6, dia(1)], [6.49, dia(2)], [6.51, dia(3)], [6.2, dia(4)]]);
  assert.match(p[1].txt, /^🔴 [^]*nivel CRÍTICO/); assert.equal(p[2].pri, 0); assert.match(p[3].txt, /^🔴 SUBIÓ DE NIVEL: [^]*6,51 m, nivel de DESASTRE/); assert.equal(p[3].pri, 3); assert.match(p[4].txt, /^🟢 BAJÓ[^]*CRÍTICO/);
  assert.match(textoNivel(MED['est-empedrado'], [6.499, dia(0)]), /6,50 m, nivel de ALERTA/, 'el nivel coincide con el número que se lee');
  assert.match(avisa('ina', 65, [[9.9, dia(0)], [9.995, dia(1)]])[1].txt, /^🔴 SUBIÓ DE NIVEL: 📏 Medidor San Javier \(Misiones\)\. Río Uruguay: 10,00 m, nivel de EVACUACIÓN/, '9,995 se lee 10,00');
});
test('la fuente corrige un dato: se avisa si cambia el nivel, y si no, se corrige la cuenta en silencio', () => {
  const l = avisa('ina', 21, [[6.4, dia(0)], [6.45, dia(1)], [6.8, dia(1), 11], [6.45, dia(1), 13], [6.47, dia(1), 15], [6.49, dia(2)]]);
  assert.deepEqual(l.map(x => x?.pri), [undefined, 0, 3, 1, undefined, 0]); assert.match(l[2].txt, /^🔴 SUBIÓ DE NIVEL: [^]*6,80 m[^]*Dato del 31\/12, INA\. La fuente corrigió este dato\.$/);
  assert.match(l[5].txt, /Subió 2 cm desde el 31\/12\.$/);
});
test('un valor que cambia de golpe se muestra igual y pide confirmarlo; nada se descarta', () => {
  const l = avisa('ina', 21, [[4.03, dia(0)], [0, dia(1)], [12.33, dia(2)], [4.1, dia(3)], [4.2, dia(4)]]);
  for (const x of l.slice(1, 4)) assert.match(x.txt, /⚠️ El valor cambió de golpe y no sabemos si es un error: confirmalo en la fuente\.$/); assert.match(l[2].txt, /^🔴 SUBIÓ DE NIVEL: [^]*12,33 m/); assert.doesNotMatch(l[4].txt, /⚠️/);
  assert.doesNotMatch(avisa('ina', 67, [[8, dia(0)], [12.4, dia(1)]])[1].txt, /⚠️/, 'en el alto Uruguay 4 m en un día pasa de verdad'); assert.match(avisa('ina', 67, [[8, dia(0)], [14.4, dia(1)]])[1].txt, /⚠️/);
  assert.match(avisa('ina', 85, [[2, dia(0)], [20, dia(0) + 5 * H]])[1].txt, /^🔴[^]*⚠️/, 'con marea también'); assert.doesNotMatch(avisa('ina', 21, [[2, dia(-20)], [6, dia(1)]])[1].txt, /⚠️/, 'después de muchos días sin datos no es un salto');
  assert.match(medidor(MED['est-empedrado'], [12.33, dia(0), 8.3], dia(0)), /⚠️/); assert.match(levelText(BY_SLUG.formosa, { v: 14, at: '2026-12-30T09:00:00-03:00', d24: 3.2 }), /⚠️/); assert.doesNotMatch(levelText(BY_SLUG.formosa, { v: 10.9, at: '2026-12-30T09:00:00-03:00', d24: .19 }), /⚠️/);
});
test('con marea se avisa al pasar un nivel, no cada subida y bajada', () => {
  const h = n => D30 + n * H + 9e5, l = avisa('ina', 85, [[2, h(0)], [2.9, h(2)], [3.35, h(4)], [2.8, h(8)], [3.4, h(16)], [2.1, h(22)], [3.95, h(28)], [2, h(34)], [2.2, h(44)], [2.1, h(50)], [2.5, h(56)]]);
  assert.deepEqual(l.map(x => x?.pri), [undefined, undefined, 2, undefined, undefined, undefined, 3, undefined, undefined, 1, undefined]);
  assert.match(l[2].txt, /^🟠 SUBIÓ DE NIVEL: 📏 Medidor Buenos Aires \(Buenos Aires\)\. Río de la Plata: 3,35 m, nivel de ALERTA\. Dato del 30\/12 04:15, INA\. Acá el nivel cambia con la marea\.$/); assert.equal(l[2].pico, 1);
  assert.deepEqual(avisa('ina', 85, [[3.1, h(0)], [4, h(2)], [4.1, h(4), 1], [3.2, h(4), 2], [4, h(10)]]).map(x => x?.pri), [undefined, 3, undefined, undefined, undefined], 'una corrección no borra el pico anterior, que sigue siendo cierto');
  assert.deepEqual(avisa('ina', 85, [[3, h(0)], [4, h(2), 1], [3.1, h(2), 2]]).map(x => x?.pri), [undefined, 3, 1], 'si se corrige la que cruzó, sí baja');
  assert.deepEqual(avisa('ina', 85, [[2, h(0)], [4, h(2)], [3.1, h(20)], [3.4, h(22)], [3.2, h(30)]]).map(x => x?.pri), [undefined, 3, undefined, undefined, 1], 'no anuncia una bajada mientras está subiendo');
  assert.deepEqual(avisa('ina', 85, [[2, h(0)], [4, h(2)], [2, h(20)], [3.2, h(24)], [3.1, h(26)]]).map(x => x?.pri), [undefined, 3, undefined, undefined, 1], 'tampoco si sube sin llegar al nivel');
  assert.match(textoNivel(MED['est-buenos-aires'], [3.295, h(0)]), /: 3,30 m, nivel de ALERTA/, 'el nivel y la altura se redondean igual');
});
test('el pico entre dos lecturas no se pierde: ni el aviso ni el máximo del día', () => {
  const h = n => D30 + n * H, m = 'est-buenos-aires', antes = { 85: [3, h(8), null, null] }, ahora = { 85: [3.1, h(12), null, null] }, muestras = { 85: [[2.5, h(-20)], [3, h(-3)], [2.9, h(1)], [3, h(8)], [4, h(10)], [3.1, h(12)]] };
  const { list, mem } = novedades('ina', antes, ahora, new Set([m]), h(13), {}, '', muestras); assert.equal(list.length, 1); assert.match(list[0].txt, /^🔴 SUBIÓ DE NIVEL: [^]*4,00 m, nivel de EVACUACIÓN\. Dato del 30\/12 10:00, INA\.[^]*Última medición: 3,10 m \(30\/12 12:00\)\.$/);
  assert.deepEqual(novedades('ina', antes, ahora, new Set([m]), h(14), mem, '', muestras).list, []);
  let filas; const db = { prepare: () => ({ bind: x => filas = JSON.parse(x) }) }; archivar(db, 'ina', ahora, h(13), muestras); assert.deepEqual(filas, [[m, '2026-12-30', 4]], 'el primer día, que puede estar incompleto, no se toca');
  archivar(db, 'ina', { 21: [6.5, h(0)], 85: [3, h(8)] }, h(13)); assert.deepEqual(filas, [['est-empedrado', '2026-12-30', 6.5]], 'sin muestras no se guarda como máximo un valor suelto');
  const tanda = (l, now, x2) => novedades('ina', { 85: [2, l[0][1] - H] }, { 85: [...l.at(-1), x2 ?? null, null] }, new Set([m]), now, {}, '', { 85: l }).list.map(x => x.txt);
  assert.match(tanda([[3.4, h(8)], [3.8, h(9)], [3, h(11)]], h(12))[0], /3,80 m, nivel de ALERTA\. Dato del 30\/12 09:00/, 'el más alto de la tanda, no el primero que cruza');
  assert.match(tanda([[2.5, h(-1)], [4, h(0)], [3, h(1)]], h(2))[0], /4,00 m[^]*Dato del 30\/12 00:00, INA/, 'un pico a medianoche lleva su hora');
  assert.deepEqual(tanda([[4, h(-60)], [3, h(-40)], [2.8, h(1)]], h(2)), [], 'un pico de hace más de dos días ya no se avisa');
  assert.match(tanda([[3.2, h(8)], [4, h(9)]], h(10), 4.4)[0], /⚠️/, 'si el cambio en 24 horas es un salto, también se pide confirmarlo');
  assert.match(tanda([[.2, h(-15)], [.5, h(8)], [4.3, h(9)], [3.1, h(10)]], h(11))[0], /4,30 m[^]*⚠️/, 'también en un pico intermedio, contra la misma hora de ayer'); assert.doesNotMatch(tanda([[3.6, h(-15)], [3, h(8)], [4, h(9)], [3.1, h(10)]], h(11))[0], /⚠️/);
});
test('sin medición, con un dato viejo o futuro, o sin nadie que lo siga, no hay aviso', () => {
  assert.deepEqual(avisa('sia', 14, [[8.87, dia(-1)], [8.96, dia(0)]], { seguido: false }), [undefined, undefined]);
  assert.deepEqual(avisa('sia', 14, [[8.87, dia(-1)], [8.96, dia(0), 70], [8.99, dia(1), -.4], [8.99, dia(1), .6]]).map(x => x?.pri), [undefined, undefined, undefined, 0], 'ni atrasado ni con fecha de mañana; se avisa cuando llega el día');
  for (const a of [undefined, null, [null, null, null, 'N'], ['x', dia(0)]]) assert.deepEqual(novedades('sia', { 14: [8, dia(-1)] }, { 14: a }, new Set(['est-humaita']), dia(0) + 9 * H, {}, '').list, []);
  assert.equal(avisa('ina', 21, [[6.8, dia(1)]], { antes: { 21: [6.4, dia(0)] } })[0].pri, 3, 'al estrenar esto ya hay mediciones guardadas: se compara con ellas');
  assert.equal(medidor(MED['est-humaita'], undefined, dia(0)), '🌊 No hay una medición reciente.');
  assert.match(medidor(MED['est-humaita'], [8.96, dia(-4), 0], dia(0)), /Sin cambios en 24 horas\. Es el último dato que encontramos\.$/);
  for (const m of MEDIDORES) assert.doesNotMatch(textoNivel(m, [1, dia(0)]), /Río Río|Río Canal|undefined|NaN/);
});

// --- Con base: de la lectura al mensaje
const sql = new DatabaseSync(':memory:'); sql.exec(readFileSync('schema.sql', 'utf8'));
let cola = Promise.resolve();
const DB = { prepare: q => { const s = sql.prepare(q), api = a => ({ bind: (...v) => api(v), first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), run: async () => /^\s*(SELECT|WITH)|RETURNING/.test(q) ? { results: s.all(...a) } : { results: [], meta: { changes: Number(s.run(...a).changes) } } }); return api([]); },
  // De a uno, como D1: dos corridas a la vez no mezclan sus lotes.
  batch: l => { const p = cola.then(async () => { const o = []; sql.exec('BEGIN'); try { for (const s of l) o.push(await s.run()); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; } return o; }); cola = p.catch(() => {}); return p; } };
const env = { DB, TELEGRAM_BOT_TOKEN: '1:prueba', ASSETS: { fetch: async () => new Response('no', { status: 404 }) } }, sent = [];
const tele = async (u, o) => { const b = JSON.parse(o.body); if (u.endsWith('/sendMessage')) sent.push(b); return Response.json({ ok: true, result: { username: 'Prueba_bot' } }); };
const kv = k => JSON.parse(sql.prepare('SELECT v FROM kv WHERE k = ?').get(k)?.v ?? 'null');
test('de una lectura del INA al aviso en Telegram, con la historia guardada', async () => {
  const T = Date.parse('2026-12-31T04:04:00Z'), ids = JSON.parse(readFileSync('config/estaciones.json', 'utf8')).l.filter(x => x[0].startsWith('ina:')).map(x => x[0].slice(4));
  const csv = f => async () => ({ ok: true, text: async () => 'id,tipo,series_id,timestart,valor\n' + ids.flatMap(i => f(i).map(([t, v]) => `1,p,${i},${new Date(t).toISOString()},${v}`)).join('\n') });
  for (const k of ['est:sgb', 'est:ina', 'est:sat', 'est:ideam', 'est:sia', 'of:ops', 'of:gob', 'of:ifrc']) sql.prepare('INSERT INTO kv VALUES (?, ?)').run(k, '{}');
  assert.equal(await connect({ fetch: tele, now: () => new Date(T) }, env), 'Prueba_bot');
  const key = kv('tg').secret, say = async (text, id = 7) => (await webhook(new Request('https://x.test/api/telegram', { method: 'POST', body: JSON.stringify({ message: { chat: { id, type: 'private' }, text, date: T / 1000 } }), headers: { 'x-telegram-bot-api-secret-token': key } }), env, SITE, T)).json();
  const botones = r => r.reply_markup.keyboard.flat().map(k => k.text), subs = id => sql.prepare('SELECT reg FROM tg_subs WHERE chat = ? ORDER BY reg').all(id).map(r => r.reg);

  let r = await say('/start est-empedrado'); assert.deepEqual(subs(7), ['est-empedrado']);
  assert.match(r.text, /^✅ Listo: vas a recibir avisos del medidor Empedrado \(Corrientes\)\.[^]*cambia la altura del río \(como mucho, un aviso por día\)[^]*nivel de alerta o de evacuación[^]*No hay una medición reciente\.[^]*\/es\/estacion\/empedrado\/[^]*la más cercana es Corrientes \(54 km\)\.[^]*llamá: 911/);
  assert.equal(await lineC(DB, { now: () => new Date(T), fetch: csv(i => i === '21' ? [[dia(-1), 6.5], [dia(0), 6.6]] : [[dia(-1), 2.5], [dia(0), 2.6]]) }), 'ina');
  assert.equal(sql.prepare('SELECT count(*) n FROM tg_out').get().n, 0, 'la primera lectura no avisa'); assert.ok(kv('c:av')['est-empedrado']);
  assert.equal(sql.prepare("SELECT v FROM nivel WHERE slug = 'est-empedrado' AND dia = '2026-12-30'").get().v, 6.6);
  assert.equal(sql.prepare("SELECT count(*) n FROM nivel WHERE slug NOT LIKE 'est-%'").get().n, 0, 'las ciudades tienen su propio archivo');

  r = await say('Corrientes ›'); assert.ok(botones(r).includes('➖ 📏 Empedrado (Corrientes)') && botones(r).includes('➕ Goya') && botones(r).includes('➕ 📏 Santo Tomé (Corrientes)')); assert.match(r.text, /Los que tienen 📏 son medidores, no ciudades: avisan solo sobre la altura del río, sin alertas del tiempo ni noticias/);
  await say('➕ 📏 Santo Tomé (Corrientes)', 8); assert.deepEqual(subs(8), ['est-santo-tome']); await say('santo tomé (santa fe)', 8); assert.deepEqual(subs(8), ['est-santo-tome', 'est-santo-tome-santa-fe']);
  await say('Humaitá', 8);
  // Con el mismo nombre se pregunta cuál: ciudad y medidor, o dos medidores.
  const tenia = subs(8); assert.deepEqual(botones(await say('rosario', 8)), ['➕ Rosario', '➕ 📏 Rosario (San Pedro)', '↩️ Volver']); assert.deepEqual(botones(await say('Santo Tomé', 8)), ['➕ 📏 Santo Tomé (Corrientes)', '➕ 📏 Santo Tomé (Santa Fe)', '↩️ Volver']);
  assert.deepEqual(botones(await say('buenos aires', 8)), ['➕ Buenos Aires', '➕ 📏 Buenos Aires (Buenos Aires)', 'Buenos Aires ›', '↩️ Volver']); assert.deepEqual(subs(8), tenia, 'preguntar no suscribe');
  // Escrito con 📏 es siempre el medidor.
  for (const [x, s] of [['📏 Rosario', 'est-rosario'], ['📏 Buenos Aires', 'est-buenos-aires'], ['➕ 📏 Rosario (San Pedro)', 'est-rosario']]) { await say(x, 11); assert.deepEqual(subs(11), [s], x); await say('➖ 📏 ' + nombreDe(MED[s]), 11); assert.deepEqual(subs(11), []); }
  assert.deepEqual(botones(await say('📏 Santo Tomé', 11)), ['➕ 📏 Santo Tomé (Corrientes)', '➕ 📏 Santo Tomé (Santa Fe)', '↩️ Volver']); await say('📏 Formosa', 11); await say('📏 Corrientes', 11); assert.deepEqual(subs(11), [], 'no hay un medidor con ese nombre: no se suscribe a la ciudad');
  await say('➕ Rosario', 8); assert.deepEqual(subs(8), ['est-humaita', 'est-santo-tome', 'est-santo-tome-santa-fe', 'rosario']); assert.match((await say('📋 Mis zonas', 8)).text, /📏 Humaitá[^]*Rosario\.[^]*son medidores, no ciudades/); await say('/baja', 8);
  await say('/start est-san-isidro', 8); await say('/start formosa', 7);

  const T2 = T + DAY; assert.equal(await lineC(DB, { now: () => new Date(T2), fetch: csv(i => i === '21' ? [[dia(0), 6.6], [dia(1), 6.75]] : [[dia(0), 2.6], [dia(1), 2.6]]) }), 'ina');
  assert.deepEqual(sql.prepare('SELECT chat, regs FROM tg_to').all().map(x => ({ ...x })), [{ chat: 7, regs: 'est-empedrado' }], 'cada uno recibe solo lo suyo');
  await deliver({ fetch: tele, now: () => new Date(T2 + 6e4) }, env, SITE, 20); assert.equal(sent.length, 1); assert.equal(sent[0].chat_id, 7); assert.equal(sent[0].disable_notification, false);
  assert.match(sent[0].text, /^🔴 SUBIÓ DE NIVEL: 📏 Medidor Empedrado \(Corrientes\)\. Río Paraná: 6,75 m, nivel de EVACUACIÓN\. Dato del 31\/12, INA\. Subió 15 cm desde el 30\/12\.\nhttps:\/\/[^\n]*\/es\/estacion\/empedrado\/\n\nAviso automático, no es una orden oficial\. Emergencias: 911/);
  assert.equal(sql.prepare('SELECT count(*) n FROM tg_to').get().n, 0);

  // Cómo está ahora: con y sin ciudades, y con los datos de las ciudades rotos.
  sql.prepare("INSERT INTO kv VALUES ('latest', ?)").run(JSON.stringify({ regions: { formosa: { lv: { v: 10.9, at: '2026-12-30T21:00:00-03:00', st: 'evacuacion' } } } }));
  assert.match((await say('📈 Cómo está ahora')).text, /^📏 Medidor Empedrado \(Corrientes\)\n🌊 Río Paraná: 6,75 m, nivel de EVACUACIÓN\. Dato del 31\/12, INA\. Subió 15 cm en 24 horas\.\nhttps:[^\n]*\/es\/estacion\/empedrado\/\n\n📍 Formosa\n🌊 Río Paraguay en Formosa: 10,90 m/);
  sql.exec("UPDATE kv SET v = '{' WHERE k = 'latest'"); assert.match((await say('📈 Cómo está ahora')).text, /^No pudimos leer[^]*📏 Medidor Empedrado \(Corrientes\)\n🌊 Río Paraná: 6,75 m[^]*📍 Formosa: https/); assert.match((await say('📈 Cómo está ahora', 8)).text, /^📏 Medidor San Isidro \(Buenos Aires\)\n🌊 Río de la Plata: 2,60 m/);
  assert.match((await say('📋 Mis zonas')).text, /📏 Empedrado \(Corrientes\), Formosa/); r = await say('➖ 📏 Empedrado (Corrientes)'); assert.match(r.text, /^Quitamos 📏 Empedrado \(Corrientes\)\. Seguís con: Formosa\./); assert.deepEqual(subs(7), ['formosa']);
  for (const x of ['/start est-nada', '/start est-', '/start est-__proto__']) await say(x, 9); assert.deepEqual(subs(9), []);

  // La historia pública y lo que no existe.
  const h = JSON.parse(await historial(DB, 'est-empedrado', T2)); assert.deepEqual([h.desde, h.obs], ['2026-12-30', [6.6, 6.75]]); assert.deepEqual(JSON.parse(await historial(DB, 'est-humaita', T2)).obs, []);
  globalThis.caches ??= { default: { match: async () => undefined, put: async () => {} } };
  const pide = p => worker.fetch(new Request('https://x.test' + p), env, { waitUntil: () => {} }); assert.equal((await pide('/data/niveles/est-humaita.js')).status, 200); assert.equal((await pide('/data/niveles/est-nada.js')).status, 404); assert.equal((await pide('/data/niveles/constructor.js')).status, 404);

  sql.exec("UPDATE kv SET v = '{\"regions\":{}}' WHERE k = 'latest'");
  // Lo que ya no vale no se reparte: subió, el envío se demoró y mientras tanto bajó.
  sql.prepare("INSERT INTO tg_subs VALUES (7, 'est-empedrado'), (6, 'est-humaita')").run(); sent.length = 0; let T3 = T2 + DAY; const lee = (t, v) => lineC(DB, { now: () => new Date(t), fetch: csv(i => i === '21' ? v : [[Math.max(dia(1), t - 5 * DAY), 2.6]]) });
  await lee(T3, [[dia(1), 6.75], [dia(2), 6.4]]); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; await lee(T3, [[dia(2), 6.4], [dia(3), 6.8]]); T3 += DAY; await lee(T3, [[dia(3), 6.8], [dia(4), 6.45]]); assert.equal(sql.prepare('SELECT count(*) n FROM tg_to').get().n, 2);
  sql.exec(`UPDATE tg_out SET at = ${T3}`); await deliver({ fetch: tele, now: () => new Date(T3 + 6e4) }, env, SITE, 40); assert.deepEqual(sent.map(m => m.text.split('.')[0].slice(0, 20)), ['🟢 BAJÓ DE NIVEL: 📏']);

  // La fuente corrige esa misma medición antes del reparto: el aviso equivocado no sale.
  sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); sent.length = 0; T3 += DAY; await lee(T3, [[dia(5), 6.9]]); assert.equal(sql.prepare('SELECT max(pri) p FROM tg_out').get().p, 3); await lee(T3 + 2 * H, [[dia(5), 6.4]]);
  await deliver({ fetch: tele, now: () => new Date(T3 + 2 * H + 6e4) }, env, SITE, 40); assert.equal(sent.length, 1); assert.match(sent[0].text, /^🟢 BAJÓ DE NIVEL: [^]*6,40 m[^]*La fuente corrigió este dato\./); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to');
  // Si corrige la altura pero el nivel es el mismo, sale una sola vez y con la altura corregida.
  sent.length = 0; T3 += DAY; await lee(T3, [[dia(6), 10]]); await lee(T3 + 2 * H, [[dia(5), 6.4], [dia(6), 6.75]]); await deliver({ fetch: tele, now: () => new Date(T3 + 2 * H + 6e4) }, env, SITE, 40);
  assert.equal(sent.length, 1); assert.match(sent[0].text, /^🔴 SUBIÓ DE NIVEL: 📏 Medidor Empedrado \(Corrientes\)\. Río Paraná: 6,75 m, nivel de EVACUACIÓN\. Dato del [^ ]+, INA\. La fuente corrigió este dato\.\nhttps/); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to');
  // Con marea: un pico que ya bajó sale igual; si la fuente desmintió la que cruzó, la reemplaza la corrección. Ante la duda, una evacuación sale.
  sql.prepare("INSERT INTO tg_subs VALUES (5, 'est-buenos-aires')").run(); const plata = (t, l) => lineC(DB, { now: () => new Date(t), fetch: csv(i => i === '85' ? l : [[t - DAY, 2.6]]) }), reparte = async t => { sent.length = 0; await deliver({ fetch: tele, now: () => new Date(t) }, env, SITE, 40); return sent.filter(m => m.chat_id === 5).map(m => m.text.slice(0, 16)); };
  T3 += DAY; const c = T3 - 3 * H; await plata(T3, [[c - 2 * H, 2.6], [c, 4]]); await plata(T3 + 2 * H, [[c - 2 * H, 2.6], [c, 4], [c + 3 * H, 3]]); assert.deepEqual(await reparte(T3 + 2 * H + 6e4), ['🔴 SUBIÓ DE NIVEL'.slice(0, 16)], 'un pico que ya bajó sale igual');
  T3 += 3 * DAY; const c2 = T3 - 3 * H; await plata(T3, [[c2 - 2 * H, 2.6]]); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); await plata(T3 + 2 * H, [[c2 - 2 * H, 2.6], [c2, 4]]); await plata(T3 + 4 * H, [[c2 - 2 * H, 2.6], [c2, 3.1]]);
  assert.deepEqual(await reparte(T3 + 4 * H + 6e4), ['🟢 BAJÓ DE NIVEL'], 'el que la fuente desmintió, no');
  // Lo mismo si la corrección llega junto con mediciones más nuevas, o si no era la última.
  const caso = async (t1, t2) => { T3 += 3 * DAY; const c = T3 - 3 * H, p = l => l.map(([h, v]) => [c + h * H, v]); await plata(T3, p([[-2, 2.6]])); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); await plata(T3 + 2 * H, p([[-2, 2.6], ...t1])); await plata(T3 + 4 * H, p([[-2, 2.6], ...t2])); sent.length = 0; await reparte(T3 + 4 * H + 6e4); return sent.filter(m => m.chat_id === 5).map(m => m.text.match(/^(.) .*?: (\d,\d\d) m/u).slice(1).join(' ')); };
  assert.deepEqual(await caso([[0, 4]], [[0, 3.1], [2, 3]]), ['🟢 3,10']);
  assert.deepEqual(await caso([[0, 4]], [[0, 3.1], [2, 3.95]]), ['🔴 3,95'], 'sale el pico verdadero y no el desmentido');
  assert.deepEqual(await caso([[0, 4], [1, 3.2]], [[0, 3.1], [1, 3.2]]), ['🔴 4,00'], 'corrección de una que no era la última: no se retira');
  assert.deepEqual(await caso([[0, 4], [1, 3.2]], [[0, 4], [1, 3.2], [2, 3]]), ['🔴 4,00'], 'sin corrección, sale');
  assert.deepEqual(await caso([[0, 4], [1, 3.95]], [[0, 3.1], [1, 3.95]]), ['🔴 4,00'], 'otra de la misma marea también llegó: el aviso de evacuación no se pierde');
  assert.deepEqual(await caso([[0, 3.95], [1, 4]], [[0, 3.95], [1, 3.1]]), ['🔴 4,00'], 'corrigen el pico y la anterior también llegó: la evacuación sale');
  sql.exec("DELETE FROM tg_out; DELETE FROM tg_to; DELETE FROM tg_subs WHERE chat = 5");

  // Va y vuelve antes del reparto: un solo aviso, el último. Y nadie marca vencido lo que anotó otra corrida.
  sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); sent.length = 0; T3 += DAY; const d0 = Date.parse(new Date(T3).toISOString().slice(0, 10) + 'T03:00:00Z') - DAY; await lee(T3, [[d0, 6.9]]); await lee(T3 + 2 * H, [[d0, 6.4]]); await lee(T3 + 4 * H, [[d0, 6.9]]); assert.equal(sql.prepare('SELECT count(*) n FROM tg_out').get().n, 3);
  await deliver({ fetch: tele, now: () => new Date(T3 + 4 * H + 6e4) }, env, SITE, 40); assert.deepEqual(sent.map(m => m.text.slice(0, 2)), ['🔴']); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to');
  sql.prepare('INSERT INTO tg_out (at, pri, body) VALUES (?, 3, ?)').run(T3, JSON.stringify([{ regs: ['x'], of: 'x', at: 5, n: '2' }, { regs: ['y'], of: 'y', at: 5, n: '2' }])); const cuerpo = () => JSON.parse(sql.prepare('SELECT body FROM tg_out').get().body).map(p => p.until);
  await vencer(DB, [{ of: 'x', paso: 1 }], 'c:av', 'de otra').run(); assert.deepEqual(cuerpo(), [undefined, undefined]); const av = sql.prepare("SELECT v FROM kv WHERE k = 'c:av'").get().v; await vencer(DB, [{ of: 'x', st: '' }, { of: 'z', paso: 1 }], 'c:av', av).run(); assert.deepEqual(cuerpo(), [undefined, undefined]);
  await vencer(DB, [{ of: 'x', paso: 1 }], 'c:av', av).run(); assert.deepEqual(cuerpo(), [0, undefined], 'se marca y no se quita: el orden de las partes no cambia'); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to');

  // Dos corridas a la vez: el aviso se encola una sola vez.
  T3 += DAY; await lee(T3, [[T3 - DAY, 6.3]]); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; const doble = csv(i => i === '21' ? [[T3 - DAY, 6.9]] : [[T3 - DAY, 2.6]]); let suelta; const juntas = new Promise(r => suelta = r); let n = 0;
  const io2 = { now: () => new Date(T3), fetch: async (...a) => { if (++n === 2) suelta(); await juntas; return doble(...a); } };
  await Promise.all([lineC(DB, io2), lineC(DB, io2)]); assert.deepEqual(['tg_out WHERE at = ' + T3, 'tg_to'].map(x => sql.prepare('SELECT count(*) n FROM ' + x).get().n), [1, 1]);

  // Dos corridas a la vez con datos distintos: queda guardado lo que se comparó, y el aviso verdadero sale.
  sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; await lee(T3, [[T3 - DAY, 6.3]]); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; let m = 0, abre; const espera = new Promise(r => abre = r), hora = T3 - 2 * H;
  const otra = v => ({ now: () => new Date(T3), fetch: async (...a) => { if (++m === 2) abre(); await espera; return csv(i => i === '21' ? [[hora, v]] : [[hora, 2.6]])(...a); } }); await Promise.all([lineC(DB, otra(6.9)), lineC(DB, otra(6.2))]);
  assert.equal(kv('est:ina').v[21][0], kv('c:av')['est-empedrado'].w, 'mediciones y memoria son de la misma corrida'); await lee(T3 + 2 * H, [[hora, 6.9]]); sent.length = 0; await deliver({ fetch: tele, now: () => new Date(T3 + 2 * H + 6e4) }, env, SITE, 40);
  assert.deepEqual(sent.filter(x => x.chat_id === 7).map(x => x.text.slice(0, 2)), ['🔴']); await lee(T3 + 4 * H, [[hora, 6.9], [T3, 6.9]]);

  // Una corrida lee bien y la otra falla después: la que falla no repone la lectura vieja, y el aviso sale.
  sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; await lee(T3, [[T3 - DAY, 6.3]]); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; { let suelta, llego; const freno = new Promise(r => suelta = r), listo = new Promise(r => llego = r), t = T3;
    const mala = lineC(DB, { now: () => new Date(t), fetch: async () => { llego(); await freno; throw new Error('se cortó'); } }); await listo; await lee(t, [[t - 2 * H, 6.9]]); suelta(); await mala; }
  assert.equal(kv('est:ina').v[21][0], 6.9); assert.equal(kv('est:ina').err, undefined); sent.length = 0; await deliver({ fetch: tele, now: () => new Date(T3 + 6e4) }, env, SITE, 40); assert.deepEqual(sent.filter(x => x.chat_id === 7).map(x => x.text.slice(0, 2)), ['🔴']);
  // Una corrida que no pudo leer a los suscriptos guarda igual lo suyo; otra atrasada no lo pisa, y la siguiente avisa.
  sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; await lee(T3, [[T3 - DAY, 6.3]]); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; { let suelta, llego; const freno = new Promise(r => suelta = r), listo = new Promise(r => llego = r), t = T3, datosDe = v => csv(i => i === '21' ? [[t - 2 * H, v]] : [[t - DAY, 2.6]]);
    const tarde = lineC(DB, { now: () => new Date(t), fetch: async (...a) => { llego(); await freno; return datosDe(6.2)(...a); } }); await listo; const mute = console.error; console.error = () => {};
    let n = 0; const floja = { prepare: q => DB.prepare(q), batch: l => { if (!n++) throw new Error('D1'); return DB.batch(l); } }; await lineC(floja, { now: () => new Date(t), fetch: datosDe(6.9) }); console.error = mute; suelta(); await tarde; }
  assert.equal(kv('est:ina').v[21][0], 6.9); await lee(T3 + 2 * H, [[T3 - 2 * H, 6.9]]); assert.equal(sql.prepare('SELECT max(pri) p FROM tg_out').get().p, 3);
  // Un aviso demorado sale con la altura más nueva si el nivel es el mismo, sin repetir una que la fuente corrigió.
  sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; await lee(T3, [[T3 - DAY, 6.3]]); sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; const q0 = T3 - 9 * H; await lee(T3, [[q0, 9]]); await lee(T3 + 2 * H, [[q0, 8.6]]); await lee(T3 + 4 * H, [[q0, 8.6], [q0 + 8 * H, 8.7]]);
  sql.exec(`UPDATE tg_out SET at = ${T3 + 4 * H}`); sent.length = 0; await deliver({ fetch: tele, now: () => new Date(T3 + 4 * H + 6e4) }, env, SITE, 40); const dicho = sent.filter(x => x.chat_id === 7).map(x => x.text).join('\n'); assert.match(dicho, /🔴 SUBIÓ DE NIVEL: [^\n]*8,70 m/); assert.doesNotMatch(dicho, /9,00 m|8,60 m/);

  // Lo urgente no espera a la rutina: van en envíos distintos.
  sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); sql.prepare("INSERT INTO tg_subs VALUES (6, 'est-la-cruz')").run(); T3 += DAY; await lineC(DB, { now: () => new Date(T3), fetch: csv(i => i === '21' ? [[T3 - 2 * H, 6.3]] : [[T3 - 2 * H, 2.7]]) });
  assert.deepEqual(sql.prepare('SELECT o.pri, t.chat FROM tg_out o JOIN tg_to t ON t.msg = o.id ORDER BY o.pri DESC').all().map(x => [x.pri, x.chat]), [[1, 7], [0, 6]]);

  // Si falla lo de Telegram o la historia, la medición se guarda igual; y si falla solo la historia, el aviso sale.
  const roto = (que, t, v) => lineC({ ...DB, prepare: q => q.includes(que) ? { bind: () => ({ run: async () => { throw Error(que); } }), run: async () => { throw Error(que); } } : DB.prepare(q) }, { now: () => new Date(t), fetch: csv(i => [[t - H - 4 * 6e4, i === '21' ? v : 2.7]]) });
  sql.exec('DELETE FROM tg_out; DELETE FROM tg_to'); T3 += DAY; await roto('INTO nivel', T3, 6.9); assert.equal(kv('est:ina').v[21][0], 6.9); assert.equal(sql.prepare('SELECT max(pri) p FROM tg_out').get().p, 3);
  for (const [q, v] of [['FROM tg_subs', 6.2], ['INTO tg_out', 6.95], ["'c:av'", 6.1]]) { T3 += DAY; await roto(q, T3, v); assert.equal(kv('est:ina').v[21][0], v, q); }
  // También si lo que falla es leer la memoria, que va como parámetro.
  T3 += DAY; let cayo = 0; const falla = { run: async () => { cayo++; throw Error('c:av'); } }; await lineC({ ...DB, prepare: q => { const p = DB.prepare(q); return q.startsWith('SELECT v FROM kv WHERE k = ?') ? { ...p, bind: k => k === 'c:av' ? falla : p.bind(k) } : p; } }, { now: () => new Date(T3), fetch: csv(i => [[T3 - H, i === '21' ? 6.05 : 2.7]]) });
  assert.deepEqual([cayo, kv('est:ina').v[21][0]], [1, 6.05]);
});
