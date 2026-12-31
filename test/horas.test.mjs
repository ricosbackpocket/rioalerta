// Qué se revisó y cuándo: al pie de cada página y en la lista de fuentes. También, marcadores que no se pisan.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANGS, strings } from '../config/i18n.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8'), app = read('web/app.js');
const entre = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return app.slice(i, j); };
const A = '2026-12-30T07:00:00Z', B = '2026-12-30T07:20:00Z', C = '2026-12-30T07:30:00Z';
const checked = { levels: C, dmh: A, sgb: B, sg: A, weather: A, alertsSmn: B, alertsWmo: C, roads: B, news: C, news2: B, social: A };
// Al pie
// asuncion la publica DMH, una vez por día; las demás, Prefectura.
const REG = [{ slug: 'alegrete', cc: 'BR', hasLevel: true }, { slug: 'corumba', cc: 'BR', hasLevel: true }, { slug: 'rio', cc: 'BR', hasLevel: false }, { slug: 'salto', cc: 'UY', hasLevel: true }];
const Z = { x: { slug: 'x', hasLevel: true }, corrientes: { slug: 'corrientes', hasLevel: true }, asuncion: { slug: 'asuncion', hasLevel: true }, lima: { slug: 'lima', hasLevel: false } };
const pie = ({ sec, r = null, dia = false, c = checked, l = 'es', stale = false, sel = [], fail = false, ahora = '2026-12-30T07:31:00Z', sin = false }) => {
  const t = strings(l), clases = {}, e = { classList: { toggle: (k, v) => { clases[k] = v; } } }, D = sin ? null : { checked: c, regions: { x: { lv: { day: dia } } } }, arriba = [];
  const nivel = q => ({ k: 'own', src: { alegrete: 'sgb', corumba: 'dmh', salto: 'sg' }[q.slug] || 'pna', day: q.slug === 'asuncion' || (q.slug === 'x' && dia) });
  new Function('D', 'R', 'SEC', 't', 'stale', 'pre', '$', 'lv', 'ago', 'f', 'inaOk', 'chkL', 'main', 'document', 'I', 'h', 'sel', 'bySlug', 'C', 'fail', 'kZ', 'Date', entre('function piePartes', 'const stamp =') + entre('const stamp =', '// Datos en vivo.') + ';bar()')(
    D, r && { slug: 'x', ...r }, sec, t, stale, false, s => s === '#chk' ? e : null, nivel, s => s.slice(11, 16), (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => o[k] ?? m), () => true, q => c[q.src === 'pna' ? q.day ? 'dmh' : 'levels' : q.src], { before(w) { arriba.push(w); } }, { createElement: () => ({ setAttribute() {} }) }, {}, s => s, sel, Z, { regions: REG, country: { AR: 'Argentina', PY: 'Paraguay', BR: 'Brasil', UY: 'Uruguay' } }, fail, r => r.slug === 'asuncion' || (r.slug === 'x' && dia) ? 'dmh' : 'levels',
    class extends Date { static now() { return Date.parse(ahora); } });
  return { s: e.textContent, mal: !!clases.bad, ...(arriba.length && { arriba: arriba[0].innerHTML }) };
};
const ar = { hasLevel: true, cc: 'AR' }, py = { hasLevel: true, cc: 'PY' }, pe = { hasLevel: false, cc: 'PE' };
assert.equal(pie({ sec: 'home', r: ar }).s, 'Nivel del río: revisado 07:30 · Lluvia y tiempo: revisado 07:00 · Alertas oficiales: revisado 07:20');
assert.equal(pie({ sec: 'level', r: ar }).s, 'Nivel del río: revisado 07:30 · Lluvia y tiempo: revisado 07:00');
assert.equal(pie({ sec: 'level', r: py, dia: true }).s, 'Nivel del río: revisado 07:00 · Lluvia y tiempo: revisado 07:00');
assert.equal(pie({ sec: 'rain', r: ar }).s, 'Lluvia y tiempo: revisado 07:00 · Alertas oficiales: revisado 07:20');
assert.equal(pie({ sec: 'rain', r: pe }).s, 'Lluvia y tiempo: revisado 07:00 · Alertas oficiales: revisado 07:30');
assert.equal(pie({ sec: 'heat', r: ar }).s, 'Lluvia y tiempo: revisado 07:00');
assert.equal(pie({ sec: 'map', r: ar }).s, 'Nivel del río: revisado 07:30 · Rutas nacionales cerca: revisado 07:20');
assert.equal(pie({ sec: 'map', r: pe }).s, 'Lluvia y tiempo: revisado 07:00');
assert.equal(pie({ sec: 'news', r: ar }).s, 'Noticias y redes: revisado 07:00', 'de varias fuentes vale la más atrasada');
assert.match(pie({ sec: 'evac', r: ar }).s, /^Nivel del río: revisado 07:30\. Los teléfonos/);
assert.match(pie({ sec: 'evac', r: pe }).s, /^Lluvia y tiempo: revisado 07:00\. Los teléfonos/);
assert.equal(pie({ sec: 'atlas' }).s, 'Alertas oficiales: revisado 07:20', 'cada estación lleva su hora');
assert.equal(pie({ sec: 'home' }).s, 'Nivel del río (Argentina): revisado 07:30 · Nivel del río (Paraguay): revisado 07:00 · Nivel del río (Brasil): revisado 07:00 · Nivel del río (Uruguay): revisado 07:00 · Lluvia y tiempo: revisado 07:00 · Alertas oficiales: revisado 07:20', 'en Brasil algunas ciudades las publica la DMH: vale la más atrasada');
assert.equal(pie({ sec: 'compare', sel: ['corrientes'] }).s, 'Nivel del río: revisado 07:30 · Lluvia y tiempo: revisado 07:00');
assert.equal(pie({ sec: 'compare', sel: ['asuncion'] }).s, 'Nivel del río: revisado 07:00 · Lluvia y tiempo: revisado 07:00', 'Asunción no la lee Prefectura');
assert.equal(pie({ sec: 'compare', sel: ['corrientes', 'asuncion', 'lima'] }).s, 'Nivel del río: revisado 07:00 · Lluvia y tiempo: revisado 07:00');
assert.equal(pie({ sec: 'compare', sel: ['lima'] }).s, 'Lluvia y tiempo: revisado 07:00', 'sin puerto elegido no hay nivel que revisar');
assert.equal(pie({ sec: 'level', r: ar, sel: ['x', 'asuncion'] }).s, 'Nivel del río: revisado 07:00 · Lluvia y tiempo: revisado 07:00');
for (const sec of ['board', 'sit', 'don', 'versions', 'sources']) assert.deepEqual(pie({ sec }), { s: '', mal: false }, sec);
{ // una fuente que nunca se leyó se dice y se marca, sin tapar a las demás
  const { weather, ...c } = checked, q = pie({ sec: 'home', r: ar, c });
  assert.equal(q.s, 'Nivel del río: revisado 07:30 · Lluvia y tiempo: Todavía no pudimos leer esta fuente. · Alertas oficiales: revisado 07:20'); assert.ok(q.mal);
  const { social, ...d } = checked; assert.match(pie({ sec: 'news', r: ar, c: d }).s, /Todavía no pudimos/);
}
// Con los datos generales atrasados tres horas se avisa donde se ven, y no en las páginas que muestran otra cosa.
const tarde = '2026-12-30T10:31:00Z', q3 = pie({ sec: 'home', r: ar, ahora: tarde }); assert.ok(q3.mal && /3 h/.test(q3.s) && /3 h/.test(q3.arriba));
for (const sec of ['board', 'sit', 'don', 'versions']) for (const o of [{}, { sin: true }]) assert.deepEqual(pie({ sec, ahora: tarde, ...o }), { s: '', mal: false }, sec);
assert.deepEqual(pie({ sec: 'board', stale: true, sin: true }), { s: '', mal: false }, 'el muro funciona aunque fallen los datos generales'); assert.ok(pie({ sec: 'board', fail: true }).mal && pie({ sec: 'board', fail: true }).s.length > 5);
assert.ok(pie({ sec: 'don', stale: true }).s.length > 5 && pie({ sec: 'don', stale: true }).mal, 'sin conexión se avisa en todas');
for (const l of LANGS) assert.ok(!/[{}]|undefined/.test(pie({ sec: 'home', r: ar, l }).s) && !/[{}]|undefined/.test(pie({ sec: 'evac', r: ar, l }).s));

// Lista de fuentes: ninguna queda sin decir cuándo se revisó o por qué no se revisa sola.
const lista = entre('  const r = [[t.level', '  return `<div id="acerca"');
for (const m of lista.matchAll(/, null, ''/g)) assert.ok(lista.slice(m.index - 40, m.index).includes('t.stP'), 'fuente sin hora: ' + lista.slice(m.index - 60, m.index)); // la prensa lleva su fecha junto al dato
const rev = (otras, ...l) => new Function('OTRAS', 't', 'dh', 'l', entre('const revOtras', 'function srcHtml') + ';return revOtras(...l)')(otras, strings('es'), a => new Date(a).toISOString().slice(11, 16), l);
assert.equal(rev(null, ['ina', 'INA']), 'Cargando datos…');
assert.equal(rev({ ina: { at: A }, sgb: { at: B } }, ['ina', 'INA'], ['sgb', 'SGB']), 'Última revisión: INA, 07:00; SGB, 07:20.');
assert.equal(rev({ ina: { at: A }, sgb: null }, ['ina', 'INA'], ['sgb', 'SGB']), 'Última revisión: INA, 07:00. SGB: No pudimos leer la hora de la última revisión.');
assert.equal(rev({ ifrc: { at: B }, ops: { at: A } }, ['ifrc+ops', 'IFRC GO']), 'Última revisión: IFRC GO, 07:00.');
assert.equal(rev({ ifrc: { at: B } }, ['ifrc+ops', 'IFRC GO']), 'No pudimos leer la hora de la última revisión.');
assert.equal(rev({}, ['ina', 'INA']), 'No pudimos leer la hora de la última revisión.');

// Cada actualización vuelve a pedir esas horas; un fallo no borra las que ya se veían.
{
  const src = entre('const keep =', '// Toma las mediciones') + entre('let OTRAS = null;', 'const revOtras'), resp = [{ t: 1, ina: { at: A } }, { t: 1, gob: { at: A } }, null, null, { t: 2, ina: { at: B } }, null];
  const { pedir, ver } = new Function('fetch', 'wait', 'render', src + ';return { pedir: otrasFuentes, ver: () => { const { t, ...o } = OTRAS; return o; } }')(async () => { const j = resp.shift(); return { ok: !!j, json: async () => j }; }, () => {}, () => {});
  await pedir(); assert.deepEqual(ver(), { ina: { at: A }, gob: { at: A } }); await pedir(); assert.deepEqual(ver(), { ina: { at: A }, gob: { at: A } }); await pedir(); assert.deepEqual(ver(), { ina: { at: B }, gob: { at: A } });
  // Dos pedidos a la vez: la respuesta vieja llega última y no pisa a la nueva ni borra el aviso de Paraguay.
  const cola = [], g = new Function('fetch', 'wait', 'render', src + ';return { pedir: otrasFuentes, ver: () => OTRAS }')(() => new Promise(ok => cola.push(j => ok({ ok: true, json: async () => j }))), () => {}, () => {});
  const p1 = g.pedir(), p2 = g.pedir(); cola[2]({ t: 9, ina: { at: B } }); cola[3]({ t: 9, gob: { at: B }, mute: ['PY'] }); await p2; cola[0]({ t: 5, ina: { at: A } }); cola[1]({ t: 5, gob: { at: A }, mute: [] }); await p1;
  assert.equal(g.ver().ina.at, B); assert.equal(g.ver().gob.at, B); assert.deepEqual(g.ver().mute, ['PY']);
  assert.match(entre('async function loadData()', 'offline();'), /if \(SEC === 'sources'\) otrasFuentes\(\)/);
}
// El foco vuelve al mismo enlace aunque su dirección esté varias veces en la sección.
{
  const enlaces = [0, 1, 2].map(i => ({ i, tagName: 'A', attributes: [{ name: 'href', value: '/ina' }], closest: () => null, focus() { foco = i; } })); let foco = -1;
  const e = { contains: q => enlaces.includes(q), querySelector: () => enlaces[0], querySelectorAll: s => /href/.test(s) ? enlaces : [], set innerHTML(_) {} };
  const poner = new Function('$', '$$', 'document', 'main', 'cache', 'folds', 'draw', 'CSS', entre('function put(id, cls, html)', 'const sec =') + ';return put')((s, q) => q ? q.querySelector(s) : null, (s, q) => q.querySelectorAll(s), { activeElement: enlaces[2], getElementById: () => e }, {}, {}, () => {}, () => {}, { escape: s => s });
  poner('src', '', '<p>nuevo</p>'); assert.equal(foco, 2);
}

// Marcadores
const { separar } = new Function(read('web/pure.js') + ';return PURE')(), P = (x, y, r = 12, fijo) => ({ x, y, w: r, h: r, fijo });
const pisa = (l, s) => l.some((a, i) => l.some((b, j) => j > i && Math.abs(a.x + s[i][0] - b.x - s[j][0]) < a.w + b.w - .5 && Math.abs(a.y + s[i][1] - b.y - s[j][1]) < a.h + b.h - .5));
assert.deepEqual(separar([]), { pisados: false, sobra: [], l: [] });
assert.deepEqual(separar([P(0, 0), P(100, 0)]), { pisados: false, sobra: [false, false], l: [[0, 0], [0, 0]] }, 'los que no se pisan no se mueven');
{
  const nivel = { x: 270, y: 419, w: 22, h: 12, fijo: true }, l = [nivel, P(283, 397), P(259, 447), P(283, 439), P(198, 441), P(197, 460), P(171, 450)], s = separar(l);
  assert.ok(pisa(l, l.map(() => [0, 0])) && !s.pisados && !pisa(l, s.l) && !s.sobra.includes(true)); assert.deepEqual(s.l[0], [0, 0], 'el nivel no se corre');
  for (const d of s.l) assert.ok(Math.hypot(...d) <= 14.1);
}
{ // tres apilados contra la etiqueta del puerto: ninguno queda debajo de ella sin avisar
  const l = [{ x: 0, y: 0, w: 20, h: 12, fijo: true }, P(0, 15, 8), P(0, 18, 8), P(0, 21, 8)], s = separar(l);
  const tapa = i => 28 - Math.abs(l[i].x + s.l[i][0]) > 5 && 20 - Math.abs(l[i].y + s.l[i][1]) > 5; for (const i of [1, 2, 3]) assert.ok(!tapa(i) || s.sobra[i], 'marcador ' + i); assert.ok(!s.sobra[1], 'el primero tiene prioridad');
}
{ const l = Array.from({ length: 12 }, () => P(50, 50)), s = separar(l); assert.ok(s.pisados, 'si no entran, avisa'); assert.ok(s.sobra.includes(true) && s.sobra.includes(false), 'sobran algunos, nunca todos'); for (const d of s.l) assert.ok(d.every(Number.isFinite) && Math.hypot(...d) <= 14.1); }
{ const l = Array.from({ length: 60 }, (_, i) => P(i * 37 % 300, i * 53 % 200)), veces = [1, 2, 3].map(() => { const t0 = performance.now(); separar(l); return performance.now() - t0; }); assert.ok(Math.min(...veces) < 60, 'la mejor de tres: la computadora puede estar ocupada'); }
console.log('OK horas');
