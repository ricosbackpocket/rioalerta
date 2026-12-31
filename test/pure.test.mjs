import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BY_SLUG, REGIONS } from '../config/regions.js';
import { BOT } from '../config/bot.js';
import { RIVERS, upstream, downstream } from '../config/rivers.js';
import { provinces } from '../src/roads.js';
import { LANGS, strings } from '../config/i18n.js';
const src = readFileSync(new URL('../web/pure.js', import.meta.url), 'utf8');
const { ahead, score, todayIdx, risks, nearest, barrioNear, quakesNear, km, mapGroups } = new Function(src + ';return PURE')();
{
  const points = Array.from({ length: 75 }, (_, id) => ({ id, x: id * 37 % 280, y: id * 17 % 180, weight: id % 4 + 1, fixed: id === 0 }));
  points[1].x = points[2].x = points[1].y = points[2].y = 0;
  const groups = mapGroups(points);
  assert.deepEqual(mapGroups([]), []);
  const [shifted] = mapGroups(points.slice(0, 2));
  assert.equal(Math.hypot(shifted.x - points[1].x, shifted.y - points[1].y), 26);
  assert.deepEqual(mapGroups([...points].reverse()), groups);
  assert.deepEqual(mapGroups([...points].sort((a, b) => a.weight - b.weight)), groups);
  assert.deepEqual(groups.flatMap(g => g.items).sort((a, b) => a.id - b.id), points);
  assert.deepEqual(groups.find(g => g.items.includes(points[0])).items, [points[0]]);
  assert.ok(groups.some(g => g.items.length > 1));
  for (const g of groups) {
    const [p] = g.items;
    if (g.items.length === 1) assert.ok(Math.hypot(g.x - p.x, g.y - p.y) <= 26 + 1e-9);
    assert.equal(g.weight, Math.max(...g.items.map(p => p.weight)));
    for (const q of groups) if (q !== g) assert.ok(Math.hypot(q.x - g.x, q.y - g.y) >= q.radius + g.radius);
  }
  const start = performance.now();
  for (let i = 0; i < 500; i++) mapGroups(points);
  const ms = (performance.now() - start) / 500;
  console.log('75 puntos:', ms.toFixed(3), 'ms'); assert.ok(ms < 3);
}
const today = '2026-12-28', day = (d, rain, heat) => ['2026-12-' + d, rain, null, null, null, null, null, heat];
const run = (days, r90, n90) => risks({ wx: { days }, dry: { r90, n90 } }, today);
assert.equal(todayIdx([null, day(28)], today), 1);
assert.equal(todayIdx(null, today), -1);
assert.deepEqual(risks(null, today), []);
assert.deepEqual(run([day(27, 200, 50)], null, 100), []);
assert.deepEqual(run([day(28, null, null), null, day(30, 99.9, 40.9), day(31, 200, 50)], 0, 59.9), []);
assert.deepEqual(run([day(27, 200, 50), day(28, 40, null), day(29, 50, 40), day(30, 10, 41)], 29.9, 60), [
  { k: 'heat', v: 41, d: '2026-12-30' }, { k: 'rain', v: 100 }, { k: 'dry', v: 50, r: 29.9, n: 60 }
]);
assert.deepEqual(run([day(28, 100.6, 43), day(29, null, 42)], 31, 62), [{ k: 'heat', v: 43, d: today }, { k: 'rain', v: 101 }]);
assert.deepEqual(run(null, 32, 62), []);
assert.deepEqual(run([day(27, 103, 50)], 0, 80), [{ k: 'dry', v: 0, r: 0, n: 80 }]);
const { formosa: f, asuncion: a } = BY_SLUG, d = km(f, a);
assert.ok(Math.abs(d - 114) < 1 && !Number.isInteger(d));
assert.ok(km({ lat: 0, lon: 179 }, { lat: 0, lon: -179 }) < 223);
assert.ok(nearest(REGIONS, 37.56, 126.98).km > 1500);
assert.equal(nearest([null, { lat: null, lon: 0 }, { lat: '0', lon: 0 }], 0, 0), null);
assert.equal(barrioNear(undefined, 0, 0), null);
assert.equal(barrioNear([a], f.lat, f.lon), null);
assert.deepEqual(barrioNear([{}, a, f], f.lat, f.lon), { item: f, km: 0 });
assert.deepEqual(barrioNear([a], f.lat, f.lon, d), { item: a, km: d });
const x = { ...f, m: 4, at: today }, y = { ...a, m: 5, at: '2026-12-29' };
assert.deepEqual(quakesNear(undefined, f), []);
assert.deepEqual(quakesNear([x, y, BY_SLUG.lima], f), [{ ...y, km: Math.round(d) }, { ...x, km: 0 }]);
assert.deepEqual(quakesNear([y], f, d - 0.001), []);
assert.ok(!('km' in y));
// Río arriba, en el orden del cauce: por el brazo de San Javier hay menos pasos hasta Reconquista, pero Esquina queda antes.
{
  const lejos = (a, b) => km(BY_SLUG[a], BY_SLUG[b]), orden = RIVERS[1];
  assert.deepEqual(upstream('diamante', lejos), ['santa-fe', 'san-javier', 'la-paz', 'esquina', 'reconquista', 'goya', 'bella-vista', 'resistencia']);
  for (const z of orden) for (const [l, s] of [[upstream(z, lejos), -1], [downstream(z, lejos), 1]]) { const p = l.map(x => orden.indexOf(x)).filter(i => i >= 0); assert.deepEqual(p, [...p].sort((a, b) => s * (a - b)), z); }
  assert.ok(!REGIONS.some(r => upstream(r.slug, lejos).includes('tigre') || downstream(r.slug, lejos).includes('tigre')));
}
const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const box = new Function('R', 't', 'D', 'botReady', 'h', 'f', app.match(/function botHtml\(\) \{[^]*?\n\}/)[0] + ';return botHtml()');
for (const lang of LANGS) {
  const { botRiverPY, botNewsPY } = strings(lang);
  for (const message of [botRiverPY, botNewsPY]) {
    assert.doesNotMatch(message, /rutas nacionales|national roads|rodovias nacionais|국도/i);
    if (lang === 'es') {
      assert.match(message, /alertas oficiales/i);
      assert.doesNotMatch(message, /\b(rio|dia|Recibi)\b/i);
    }
    if (lang === 'pt') {
      assert.match(message, /previsão/);
      assert.match(message, /notícias/);
    }
  }
  if (lang === 'es') assert.match(botRiverPY, /río .*día/);
  if (lang === 'pt') assert.match(botRiverPY, /Nível do rio .*O que é rotina/);
}
for (const r of REGIONS.filter(r => BOT.cc.includes(r.cc) || r.cc === 'PY')) for (const lang of LANGS) {
  const t = strings(lang), vial = provinces.includes(r.prov), zone = { ...r, vial, bot: true, hasLevel: !!(r.gauge || r.ref || r.dmh) };
  const html = box(zone, t, { bot: 'test' }, () => true, s => s, s => s);
  assert.equal(/rutas nacionales|national roads|rodovias nacionais|국도/i.test(html), r.cc === 'AR' && vial, r.slug + ' ' + lang);
  if (r.cc === 'AR') { const todo = r.gauge || r.ref ? t.botRiver : t.botNews; assert.ok(todo.includes(t.botRut)); assert.ok(html.includes(vial ? todo : todo.replace(t.botRut, ''))); }
  if (r.cc === 'PY') assert.ok(html.includes(r.dmh ? t.botRiverPY : t.botNewsPY));
}
// Los días que la fuente todavía no publicó salen de sus variaciones de 24, 48 y 72 horas; los publicados no se tocan.
{
  const src = app.match(/const DAY = 864e5, T = [^\n]*/)[0] + '\n' + app.match(/plus = \(s, k\) => \{.*?\};/)[0].replace(/^/, 'const ') + '\n' + app.match(/const serie = [^\n]*/)[0] + '\n' + app.match(/function obsOf\(d, hist\) \{[^]*?\n\}/)[0] + '\n' + app.match(/const seguido = [^\n]*/)[0];
  const get = (name, days = 14) => new Function('days', 'dk', src + ';return ' + name)(days, () => '2026-12-28'), obs = (d, days) => get('obsOf', days)(d), cortes = o => o.filter((p, i) => i && !get('seguido')(o[i - 1], p)).map(p => p.k.slice(8)).join(), ks = o => o.map(p => p.k.slice(8) + ':' + p.v).join(' ');
  const lv = { v: 10.39, at: '2026-12-28T18:00:00-03:00', d24: .14, d48: .25, d72: .47 }, ser = vals => ({ from: '2026-12-24', vals });
  const o = obs({ lv, ser: ser([9.76, 9.94, 10.11, null]) });
  assert.equal(ks(o), '24:9.76 25:9.94 26:10.11 27:10.25 28:10.39');
  assert.equal(new Date(o[3].x).toISOString(), '2026-12-27T21:00:00.000Z');
  assert.ok(o.every((p, i) => !i || p.x > o[i - 1].x)); assert.equal(cortes(o), '');
  assert.equal(ks(obs({ lv, ser: ser([9.76, 9.94, 10.11, 10.2]) })), '24:9.76 25:9.94 26:10.11 27:10.2 28:10.39');
  assert.equal(ks(obs({ lv, ser: ser([9.76, null, null, null]) })), '24:9.76 25:9.92 26:10.14 27:10.25 28:10.39');
  assert.equal(ks(obs({ lv: { ...lv, d24: null, d48: undefined, d72: null }, ser: ser([9.76, null, null, null]) })), '24:9.76 28:10.39');
  assert.equal(ks(obs({ lv })), '25:9.92 26:10.14 27:10.25 28:10.39'); assert.equal(ks(obs({ lv }, 2)), '26:10.14 27:10.25 28:10.39');
  // Medición de medianoche y falta la variación de 48 horas: el 26 sigue faltando y ahí la línea se corta, aunque pasen solo 36 horas.
  const night = obs({ lv: { v: 10.3, at: '2026-12-28T00:00:00-03:00', d24: .1, d48: null, d72: .4 }, ser: ser([9.76, 9.94, null, null]) });
  assert.equal(ks(night), '24:9.76 25:9.94 27:10.2 28:10.3'); assert.equal(cortes(night), '27');
  assert.equal(cortes(obs({ lv: { v: 10.3, at: '2026-12-28T00:00:00-03:00' }, ser: ser([9.76, 9.94, 10.1, null]) })), '28');
  // DMH de Paraguay: una medición por día, al mediodía.
  assert.equal(ks(obs({ lv: { src: 'dmh', day: 1, v: 9.23, at: '2026-12-28T12:00:00-03:00', d24: .06, d48: null, d72: null }, ser: ser([9.01, 9.09, 9.17, null, 9.23]) })), '24:9.01 25:9.09 26:9.17 27:9.17 28:9.23');
}
console.log('cálculos: pruebas correctas');
// Lo que se decía n días antes y cuánto erró: solo los días con medición
{
  const iss = [['2026-12-20', [['2026-12-21', 5, 4.8, 5.2], ['2026-12-23', 6, 5.5, 6.5]], 1], ['2026-12-19', [['2026-12-22', 5.5, 5, 5.4], ['2026-12-20', null, 1, 2]]], ['2026-12-28', [['2026-12-31', 7, 6, 8]], 0], ['2026-12-30', null]];
  const l = ahead(iss, 3); assert.deepEqual(l.map(p => [p.k, p.v, p.em, p.re]), [['2026-12-22', 5.5, '2026-12-19', 0], ['2026-12-23', 6, '2026-12-20', 1], ['2026-12-31', 7, '2026-12-28', 0]]);
  assert.deepEqual(ahead(null, 3), []); const r = score(l, { '2026-12-22': 5.7, '2026-12-23': 5.9 });
  assert.equal(r.n, 2); assert.equal(r.inside, 1); assert.equal(r.rated, 2);
  const sinMargen = score([...l, { k: '2026-12-24', v: 6, lo: 5.8, hi: null }], { '2026-12-22': 5.7, '2026-12-23': 5.9, '2026-12-24': 6 }); assert.equal(sinMargen.n, 3); assert.equal(sinMargen.rated, 2); assert.ok(Math.abs(r.mae - .15) < 1e-9 && Math.abs(r.bias + .05) < 1e-9);
  assert.deepEqual(score([], {}), { n: 0, mae: null, bias: null, inside: 0, rated: 0 });
}
