// Boletín de la DMH con el pronóstico del río Paraguay, y la cuenta propia cuando la DMH mide de nuevo. node test/dmhpronostico.test.mjs
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { emptyState, run } from '../src/collect.js';
import { elegidos } from '../src/dmh-pronostico.js';

const UP = 'https://www.meteorologia.gov.py/wp-content/uploads/', url = (f, d = '2026/12/') => UP + d + 'Boletin_Pronostico_RioParaguay_' + f + '.pdf', enlace = u => `<div class="media-body"><a href="${u}" class="media-heading" target="_blank">Tendencia Hidrológica del Río Paraguay</a> <small>28 de diciembre de 2026</small></div>`;
const html = (...l) => '<!DOCTYPE html><html><body>' + enlace(UP + '2026/12/Boletin_hidrologico_21dic2026-3.pdf') + l.join('') + '</body></html>';
const corre = async (st, body, now = '2026-12-31T01:00:00Z') => { const seen = []; await run('dmhfc', { now: () => new Date(now), fetch: async u => (seen.push(u), new Response(body)) }, st); return seen; };
const lee = async (body, now) => { const st = emptyState(); await corre(st, body, now); assert.deepEqual(st.errors, {}); return st.dmhfc?.em ?? null; };

{
  const st = emptyState(); assert.deepEqual(await corre(st, html(enlace(url('20261228')))), ['https://www.meteorologia.gov.py/publicaciones/']);
  assert.deepEqual(st.dmhfc, { em: '2026-12-28', u: url('20261228') });
  const v = st.dmhfc.v = Object.fromEntries(Object.keys(elegidos).map(z => [z, []])); // con los valores ya leídos, solo mira la página
  // Se queda con el más nuevo y no pierde el que tenía si la página no lo trae, llega cortada o falla.
  await corre(st, html(enlace(url('20261221')))); await corre(st, html()); assert.deepEqual(st.dmhfc, { em: '2026-12-28', u: url('20261228'), v }); assert.deepEqual(st.errors, {});
  for (const mala of ['<html>502 Bad Gateway</html>', html(enlace(url('20261230'))).slice(0, -20), html('x'.repeat(700000), enlace(url('20261230')))]) { await corre(st, mala); assert.ok(st.errors.dmhfc); assert.equal(st.dmhfc.em, '2026-12-28'); }
  // Uno nuevo (u otro archivo del mismo día) espera a que se lea su PDF: mientras tanto se sigue mostrando el anterior.
  for (const n of ['20261228-1', '20261230', '20261230-2']) {
    const p = { em: `2026-12-${n.slice(6, 8)}`, u: url(n) }, { em, u } = st.dmhfc;
    await corre(st, html(enlace(url(n)))); assert.deepEqual([st.dmhfc, st.errors], [{ em, u, v, n: p }, {}]);
    assert.deepEqual(await corre(st, '<html>error</html>'), [p.u]); assert.ok(st.errors.dmhfc); assert.deepEqual(st.dmhfc, { em, u, v, n: p, x: 1 }, 'si no se puede leer, queda el anterior');
    assert.deepEqual(await corre(st, html(enlace(url(n)))), ['https://www.meteorologia.gov.py/publicaciones/']); assert.deepEqual([st.dmhfc, st.errors], [{ em, u, v, n: p }, {}]);
    st.dmhfc = { ...p, v };
  }
  // El anterior venció y el nuevo sigue sin leerse: pasa a mostrarse el enlace del nuevo.
  st.dmhfc = { em: '2026-12-22', u: url('20261222'), v, n: { em: '2026-12-30', u: url('20261230') }, x: 1 };
  assert.deepEqual(await corre(st, html(enlace(url('20261230')))), ['https://www.meteorologia.gov.py/publicaciones/']); assert.deepEqual(st.dmhfc, { em: '2026-12-30', u: url('20261230') });
}
assert.equal(await lee(html(enlace(url('20261228')), enlace(url('20261230')), enlace(url('20261229')))), '2026-12-30');
// Fechas imposibles o futuras (en hora de Paraguay), otros sitios y otros documentos no cuentan.
for (const u of [url('20260231'), url('20261331'), url('20261231'), url('2026122'), url('20261228_anexo'), url('20261228').replace('www.meteorologia.gov.py', 'www.meteorologia.gov.py.otra.org'), url('20261228').replace('RioParaguay', 'RioParana'), url('20261228') + '.exe', 'http' + url('20261228').slice(5)]) assert.equal(await lee(html(enlace(u))), null, u);
assert.equal(await lee(html(enlace(url('20261231'))), '2026-12-31T03:00:00Z'), '2026-12-31'); assert.equal(await lee(html(enlace(url('20270104', '2027/01/'))), '2027-01-04T12:00:00Z'), '2027-01-04');

// La corrida siguiente lee los valores del PDF. Si no se puede leer, queda el enlace, se avisa y se prueba de nuevo más tarde.
{
  const bin = s => Buffer.from(s, 'latin1'), cm = (x, y, s) => `q 1 0 -0 1 ${x} ${y} cm BT /F3 8 Tf 0 0 Td [ (${s}) ] TJ ET Q\n`, P = ['Bahía Negra', 'Fuerte Olimpo', 'Vallemí', 'Concepción', 'Puerto Rosario', 'Asunción', 'Villeta', 'Alberdi', 'Pilar'];
  const dia = d => new Date(Date.UTC(2026, 11, 28 + d)).toISOString(), dm = d => dia(d).slice(8, 10) + '/' + dia(d).slice(5, 7);
  let a = cm(10, 790, 'Emisión 28/12/2026') + cm(100, 760, 'Nivel actual') + cm(160, 760, '+7d') + cm(230, 760, 'Rango +7d'), b = '';
  for (let d = 1; d <= 7; d++) b += cm(60 + 50 * d, 760, dm(d)) + cm(60 + 50 * d, 410, dm(d));
  P.forEach((n, i) => { const y = 730 - 20 * i; a += cm(10, y, n) + cm(100, y, i) + cm(160, y, i + .7) + cm(220, y, i + .5) + cm(240, y, i + .9); b += cm(10, y, n) + cm(10, y - 350, n); for (let d = 1; d <= 7; d++) b += cm(60 + 50 * d, y, i + d / 10) + cm(60 + 50 * d, y - 350, d / 10); });
  const pdf = Buffer.concat([bin('%PDF-1.5\n'), ...[a, b].flatMap((p, i) => { const z = deflateSync(bin(p)); return [bin(`${i + 1} 0 obj\n<< /Filter /FlateDecode /Length ${z.length} >>\nstream\r\n`), z, bin('\r\nendstream\nendobj\n')]; }), bin('%%EOF\n')]);
  const st = emptyState(), pag = html(enlace(url('20261228'))); await corre(st, pag);
  assert.deepEqual(await corre(st, '<html>error</html>'), [url('20261228')]); assert.ok(st.errors.dmhfc); assert.deepEqual(st.dmhfc, { em: '2026-12-28', u: url('20261228'), x: 1 });
  assert.deepEqual(await corre(st, pag), ['https://www.meteorologia.gov.py/publicaciones/']); assert.deepEqual([st.dmhfc, st.errors], [{ em: '2026-12-28', u: url('20261228') }, {}]);
  assert.deepEqual(await corre(st, pdf), [url('20261228')]); assert.deepEqual(st.errors, {});
  assert.deepEqual(Object.keys(st.dmhfc.v).sort(), ['alberdi', 'asuncion', 'concepcion', 'pilar', 'villeta']);
  assert.deepEqual(st.dmhfc.v.asuncion, Array.from({ length: 7 }, (_, d) => [dia(d + 1).slice(0, 10), Math.round((5 + (d + 1) / 10) * 100) / 100, ...(d === 6 ? [5.5, 5.9] : [null, null])]));
  const antes = structuredClone(st.dmhfc); await corre(st, pag); assert.deepEqual(st.dmhfc, antes, 'leído una vez, no se vuelve a bajar');
  // Leído antes de sumar Villeta: se baja otra vez, y mientras falle se sigue mostrando lo que había.
  { const viejo = structuredClone(antes); delete viejo.v.villeta; st.dmhfc = structuredClone(viejo); assert.deepEqual(await corre(st, '<html>error</html>'), [url('20261228')]); assert.deepEqual(st.dmhfc, { ...viejo, x: 1 });
    await corre(st, pag); assert.deepEqual(st.dmhfc, viejo); assert.deepEqual(await corre(st, pdf), [url('20261228')]); assert.deepEqual(st.dmhfc, antes); }
  // Si vuelven a enlazar el que ya leímos, el pendiente se descarta.
  st.dmhfc = { ...antes, n: { em: '2026-12-28', u: url('20261228-1') }, x: 1 }; await corre(st, pag); assert.deepEqual(st.dmhfc, antes);
  // El último día previsto (a los 7 de emitido) se sigue mostrando mientras el nuevo no se pueda leer; al otro día, ya no.
  const n = { em: '2027-01-01', u: url('20270101') }; st.dmhfc = { ...antes, n, x: 1 }; await corre(st, html(enlace(n.u)), '2027-01-04T15:00:00Z'); assert.deepEqual(st.dmhfc, { ...antes, n }); st.dmhfc.x = 1; await corre(st, html(enlace(n.u)), '2027-01-05T15:00:00Z'); assert.deepEqual(st.dmhfc, n); st.dmhfc = structuredClone(antes);
  // El pendiente falló y la página ahora enlaza otro, también más nuevo que el que se muestra: se prueba con ese.
  { const n = { em: '2026-12-29', u: url('20261229') }, s3 = emptyState(); s3.dmhfc = { ...antes, n: { em: '2026-12-30', u: url('20261230') }, x: 1 }; await corre(s3, html(enlace(n.u))); assert.deepEqual(s3.dmhfc, { ...antes, n });
    s3.dmhfc = { em: '2026-12-30', u: url('20261230'), x: 1 }; await corre(s3, html(enlace(n.u))); assert.deepEqual(s3.dmhfc, n); s3.dmhfc = { em: '2026-12-30', u: url('20261230'), x: 1 }; await corre(s3, html(enlace(url('20261223')))); assert.deepEqual(s3.dmhfc, { em: '2026-12-30', u: url('20261230') }, 'uno vencido no lo reemplaza'); s3.dmhfc = { ...antes, n, x: 1 }; await corre(s3, html()); assert.deepEqual(s3.dmhfc, { ...antes, n }); }
  // El nuevo reemplaza al anterior recién cuando se leyó.
  st.dmhfc = { em: '2026-12-26', u: url('20261226'), v: antes.v }; await corre(st, pag); assert.equal(st.dmhfc.em, '2026-12-26'); assert.deepEqual(await corre(st, pdf), [url('20261228')]); assert.deepEqual(st.dmhfc, antes);
  // Uno vencido no se baja.
  const s2 = emptyState(); s2.dmhfc = { em: '2026-12-20', u: url('20261220') }; assert.deepEqual(await corre(s2, html()), ['https://www.meteorologia.gov.py/publicaciones/']);
}

// Con otra medición, la cuenta hecha con la anterior se borra en la misma escritura; sin cambios, se conserva.
{
  const { REGIONS } = await import('../config/regions.js'), fila = v => REGIONS.filter(r => r.dmh).map(r => `<tr><span>Puerto</span><span>30-12-2026</span><span>${v} m</span><span>3 cm</span><a href="?code=${r.dmh}">`).join('');
  const st = emptyState(), dmh = async v => { await run('dmh', { now: () => new Date('2026-12-30T15:12:00Z'), fetch: async () => new Response(fila(v)) }, st); assert.deepEqual(st.errors, {}); return st.regions.asuncion; };
  const tr = [['2026-12-31', 9.4, 9.2, 9.6]], cal = { d: '2026-12-30', v: 9.33 }; await dmh('9.33');
  Object.assign(st.regions.asuncion, { tr, cal }); let R = await dmh('9.33'); assert.deepEqual([R.lv.v, R.tr, R.cal], [9.33, tr, cal]);
  R = await dmh('9.35'); assert.deepEqual([R.lv.v, R.tr, R.cal], [9.35, null, null]);
}
// Dos puertos cuya historia no responde no dejan sin historia a los demás.
{
  const { REGIONS } = await import('../config/regions.js'), l = REGIONS.filter(r => r.dmh), malos = ['villeta', 'ciudad-del-este'].map(s => l.find(r => r.slug === s).dmh), st = emptyState(), hoy = '2026-12-30', es = n => new Date(Date.parse(hoy) - n * 864e5).toISOString().slice(0, 10).split('-').reverse().join('-');
  let h = 0; const fetch = async u => { const c = /code=(\d+)&page=(\d)/.exec(u); if (!c) return new Response(l.map(r => `<tr><span>Puerto</span><span>30-12-2026</span><span>5 m</span><span>3 cm</span><a href="?code=${r.dmh}">`).join('')); if (malos.includes(c[1])) return new Response('', { status: 500 });
    return new Response('<table id="theDataTable">' + Array.from({ length: 15 }, (_, i) => `<tr><td><span>${es((c[2] - 1) * 15 + i)}</span></td><td><span>5 m</span></td></tr>`).join('') + '</table>'); };
  for (; h < 24; h++) await run('dmh', { now: () => new Date(Date.parse(hoy + 'T00:12:00Z') + h * 36e5 / 2), fetch }, st);
  for (const r of l) assert.equal(st.regions[r.slug].ser.vals.filter(v => v != null).length, malos.includes(r.dmh) ? 1 : 45, r.slug);
}
console.log('boletín de la DMH: bien');
