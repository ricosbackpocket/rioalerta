// Niveles de Brasil (SGB) y de Uruguay (Salto Grande). node test/vecinos.test.mjs
import assert from 'node:assert/strict';
import { emptyState, run } from '../src/collect.js';
import { leerSgb, leerSg } from '../src/vecinos.js';
import { REGIONS } from '../config/regions.js';

const H = 36e5, DAY = 24 * H, NOW = Date.parse('2026-12-30T16:30:00Z'), BR = REGIONS.filter(r => r.sgb), UY = REGIONS.filter(r => r.sg);
const loc = t => new Date(t - 3 * H).toISOString().slice(0, 19).replace('T', ' '), plus = (d, k) => new Date(Date.parse(d) + k * DAY).toISOString().slice(0, 10);
// Página del SGB: un mes cada 15 minutos. v(t) en centímetros; null deja un hueco.
function sgb({ n = 2880, fin = NOW - 15 * 6e4, v = t => 1313 - (NOW - t) / H, nombre = 'Alegrete', cm, ultima, extra = '' } = {}) {
  const T = Array.from({ length: n }, (_, i) => fin - (n - 1 - i) * 9e5), f = loc(ultima ?? fin), x = v(fin);
  return `<h1>${nombre}</h1><b>${cm ?? Math.round(x).toLocaleString('de-DE')} Cota (cm)</b> Última medição: <b>${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)} ${f.slice(11, 16)}</b>
    <div>Cota de atenção &gt;= 750.0 </div><div>Cota de alerta &gt;= 850.0 </div><div>Cota de inundação &gt;= 970.0 </div>
    const labels = [${T.map(t => `'${loc(t)}'`).join(', ')}];const valoresChuva = [1, 2];const valoresCota = [${T.map(t => { const y = v(t); return y == null ? '' : y.toFixed(2); }).join(', ')}];${extra}`;
}
const sg = (id, a, b, v = () => 8) => { let l = []; for (let t = a; t <= b; t += 9e5) l.push(`["${loc(t)}",${v(t).toFixed(2)}]`); return `<a href="datos_estacion_csv.php?estacion=${id}">x</a><script>$.jqplot('charthidro', [[${l.join(',')}]], {axes:1});$.jqplot('chartlluvia', [[["2026-12-30 00:00:00",55.5]]]);</script>`; };

{ // El punto separa los miles y las cotas salen de la página.
  const x = leerSgb(sgb({ cm: '1.313', v: t => 1313 - (NOW - 9e5 - t) / H }), 'Alegrete', false), z = x.pts.at(-1);
  assert.deepEqual([z, x.a, x.e], [[NOW - 9e5, 13.13], 8.5, 9.7]); assert.ok(x.pts.length > 340 && x.pts.length <= 400, 'sin `todo` lee solo la cola');
  assert.equal(leerSgb(sgb(), 'Alegrete', true).pts.length, 2880);
  assert.equal(leerSgb(sgb({ v: t => t % H ? 500 : null, fin: NOW - 15 * 6e4 }), 'Alegrete', true).pts.length, 2160, 'los huecos no son ceros');
  for (const o of [{ nombre: 'Otra' }, { cm: '900' }, { ultima: NOW - 5 * H }, { n: 0, v: () => 5 }]) assert.throws(() => leerSgb(sgb(o), 'Alegrete', false), /SGB/, JSON.stringify(o));
  assert.throws(() => leerSgb('<html>502</html>', 'Alegrete', false), /SGB/);
  const largo = sgb().replace("const labels = ['", "const labels = ['2026-01-01 00:00:00', '"); assert.throws(() => leerSgb(largo, 'Alegrete', true), /SGB/, 'listas de distinto largo');
}
{ // Salto Grande: solo el gráfico de altura, en hora local.
  assert.deepEqual(leerSg(sg('A1', NOW - H, NOW), 'A1').pts[0], [NOW - H, 8]); assert.equal(leerSg(sg('A1', NOW - H, NOW), 'A1').pts.length, 5);
  assert.throws(() => leerSg(sg('A1', NOW - H, NOW), 'A2'), /Salto Grande/, 'otra estación'); assert.deepEqual(leerSg('datos_estacion_csv.php?estacion=A1', 'A1').pts, [], 'sin datos en esas fechas');
}

const quien = u => { const q = new URL(u); return q.searchParams.get('estacion') ? UY.find(r => r.sg === q.searchParams.get('estacion')) : BR.find(r => u.endsWith(r.sgb)); };
{ // Todas las estaciones de Brasil: una lee el mes entero por corrida, y a la quinta ya están todas.
  const st = emptyState(), pedidos = [], io = { now: () => new Date(NOW), fetch: async u => { pedidos.push(u); return new Response(sgb({ nombre: quien(u).name, v: t => 700 + (t - NOW) / DAY * 10 })); } };
  await run('sgb', io, st); assert.deepEqual(st.errors, {}); assert.equal(pedidos.length, BR.length); assert.ok(pedidos.every(u => u.startsWith('https://sace.sgb.gov.br/niveis/relatorio.php?apenas_grafico=sim&bacia=uruguai&')));
  const dias = (s, r) => s.regions[r.slug]?.ser?.vals.filter(v => v != null).length || 0, llenos = (s = st) => BR.filter(r => dias(s, r) > 25).length; assert.equal(llenos(), 1);
  // La lectura corta empieza por la mitad de un día: ese día queda vacío, no con el promedio de unas horas.
  { const r = BR.find(r => dias(st, r) <= 25), v = st.regions[r.slug].ser.vals.filter(v => v != null); assert.equal(v.length, 3); assert.ok(v.every((x, i) => Math.abs(x - (6.89 - .1 * (2 - i))) < .02), v.join()); }
  for (let i = 2; i <= 5; i++) { await run('sgb', io, st); assert.equal(llenos(), i); }
  // Un día con pocas mediciones no reemplaza al promedio que había, y sin promedio queda vacío.
  { const ayer = Date.parse('2026-12-29T03:00:00Z'), hueco = t => t >= ayer && t < ayer + DAY && t !== ayer + 12 * H ? null : 760, s4 = emptyState(), leer = async v => run('sgb', { now: () => new Date(NOW), fetch: async u => new Response(sgb({ nombre: quien(u).name, v })) }, s4);
    await leer(hueco); assert.ok(BR.every(r => s4.regions[r.slug].ser.vals.at(-1) === null)); await leer(() => 700); assert.ok(BR.every(r => s4.regions[r.slug].ser.vals.at(-1) === 7)); await leer(hueco); assert.ok(BR.every(r => s4.regions[r.slug].ser.vals.at(-1) === 7)); }
  // Una que siempre falla no deja sin historia a las otras cuatro.
  { const s3 = emptyState(); let t = NOW; for (let i = 0; i < 16; i++, t += H / 2) await run('sgb', { now: () => new Date(t), fetch: async u => quien(u) === BR[0] ? new Response('x', { status: 500 }) : new Response(sgb({ nombre: quien(u).name, fin: t - 9e5, v: () => 700 })) }, s3); assert.equal(llenos(s3), 4); assert.equal(s3.regions[BR[0].slug], undefined); }
  const R = st.regions.alegrete; assert.deepEqual({ ...R.lv }, { src: 'sgb', v: 7, at: '2026-12-30T13:15:00-03:00', prev: null, d24: .1, d48: .2, d72: .3, a: 8.5, e: 9.7, st: null });
  assert.equal(R.ser.from, '2026-11-15'); assert.equal(R.ser.vals.length, 45); assert.ok(Math.abs(R.ser.vals.at(-1) - 6.89) < .02, 'el día de hoy no entra en los promedios');
  // Una medición nueva deja la anterior en prev; una más vieja no la pisa.
  io.now = () => new Date(NOW + H); io.fetch = async u => new Response(sgb({ nombre: quien(u).name, fin: NOW + H / 2, v: () => 720 })); await run('sgb', io, st);
  assert.deepEqual([R === st.regions.alegrete, st.regions.alegrete.lv.v, st.regions.alegrete.lv.prev], [false, 7.2, { v: 7, at: '2026-12-30T13:15:00-03:00' }]);
  io.fetch = async u => new Response(sgb({ nombre: quien(u).name, fin: NOW - H, v: () => 600 })); await run('sgb', io, st); assert.equal(st.regions.alegrete.lv.v, 7.2);
  // Dos que fallan no frenan a las otras tres; si fallan tres, se avisa y queda lo anterior.
  const falla = n => async u => BR.indexOf(quien(u)) < n ? new Response('x', { status: 500 }) : new Response(sgb({ nombre: quien(u).name, fin: NOW + 45 * 6e4, v: () => 730 + n }));
  io.fetch = falla(2); await run('sgb', io, st); assert.deepEqual(st.errors, {}); assert.deepEqual(BR.map(r => st.regions[r.slug].lv.v), [7.2, 7.2, 7.32, 7.32, 7.32]);
  io.fetch = falla(3); await run('sgb', io, st); assert.match(st.errors.sgb, /500/); assert.equal(st.regions[BR[0].slug].lv.v, 7.2);
  // Muy vieja o del futuro: no se toma.
  for (const fin of [NOW - 8 * DAY, NOW + 3 * H]) { const s2 = emptyState(); await run('sgb', { now: () => new Date(NOW), fetch: async u => new Response(sgb({ nombre: quien(u).name, fin, v: () => 500 })) }, s2); assert.ok(s2.errors.sgb); assert.deepEqual(s2.regions, {}); }
}
{ // Uruguay: cuatro días por corrida más una semana vieja, hasta completar 45 días. El nivel de inundación es la cota del SINAE.
  const st = emptyState(), rangos = [], io = { now: () => new Date(NOW), fetch: async u => {
    const q = new URL(u).searchParams, iso = s => s.split('/').reverse().join('-'), a = iso(q.get('desde')), b = iso(q.get('hasta')); rangos.push([quien(u).slug, a, b]); assert.ok(a <= b);
    return new Response(sg(q.get('estacion'), Date.parse(a + 'T00:00:00-03:00'), Math.min(NOW - 9e5, Date.parse(b + 'T23:45:00-03:00')), t => 8 + (t - NOW) / DAY / 10)); } };
  for (let i = 0; i < 14; i++) await run('sg', io, st); assert.deepEqual(st.errors, {});
  for (const [s, seg] of [['artigas', 10.2], ['salto', 12.2]]) {
    const R = st.regions[s]; assert.deepEqual([R.lv.src, R.lv.v, R.lv.d24, R.lv.a, R.lv.e], ['sg', 8, .1, null, seg]);
    assert.deepEqual([R.ser.vals.length, R.ser.vals.filter(v => v != null).length], [45, 45], s); assert.ok(R.ser.vals.every((v, i) => !i || v >= R.ser.vals[i - 1]), 'los días quedan en orden');
  }
  const antes = rangos.length; await run('sg', io, st); assert.equal(rangos.length - antes, 2, 'con todo completo no pide más');
  // Una semana sin datos se pide una sola vez por día y no borra lo que hay.
  delete st.regions.salto.ser; delete st.regions.salto.hist; const f0 = io.fetch; io.fetch = async u => { const q = new URL(u).searchParams; return q.get('hasta') === '30/12/2026' ? f0(u) : (rangos.push([q.get('desde')]), new Response(sg(q.get('estacion'), 1, 0))); };
  const n0 = rangos.length; for (let i = 0; i < 9; i++) await run('sg', io, st); const viejas = rangos.slice(n0).filter(r => r.length === 1).map(r => r[0]); assert.equal(new Set(viejas).size, viejas.length); assert.ok(st.regions.salto.lv.v === 8 && viejas.length <= 7);
  // Lo mismo si la que falla es la historia de una de las dos.
  const s2 = emptyState(); io.fetch = async u => { const q = new URL(u).searchParams; return quien(u) === UY[0] && q.get('hasta') !== '30/12/2026' ? new Response('x', { status: 500 }) : f0(u); };
  for (let i = 0; i < 16; i++) await run('sg', io, s2); assert.equal(s2.regions[UY[1].slug].ser.vals.filter(v => v != null).length, 45); assert.ok(s2.regions[UY[0].slug].ser.vals.filter(v => v != null).length < 6); assert.deepEqual(s2.errors, {});
}
console.log('niveles de Brasil y Uruguay: bien');
