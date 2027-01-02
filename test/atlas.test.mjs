// El mapa sin MapLibre. Cada pedido se completa por separado, en el orden de cada prueba.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { strings } from '../config/i18n.js';
import { ENLACES, X } from '../config/paginas.js';

const js = ['pure', 'atlas'].map(k => readFileSync(new URL(`../web/${k}.js`, import.meta.url), 'utf8')).join('\n');
const t = { ...strings('es'), ...Object.fromEntries(Object.entries({ ...ENLACES, ...X }).map(([k, v]) => [k, v[0]])) };
const E = { l: Array.from({ length: 26 }, (_, i) => ['ina:' + i, 'Puerto ' + i, 'Paraná', 'AR', -28, -58, 4, 6]) };
const D = { news: [{ regs: ['sur'] }], checked: { alertsSmn: 1, alertsWmo: 1 } };
const regions = [{ slug: 'sur', name: 'Sur', cc: 'AR', hasLevel: true }, { slug: 'norte', name: 'Norte', cc: 'BR' }];
function mapa(datos = null, zonas = regions) {
  let ahora = Date.now(), listo, plazo;
  const eventos = {}, pedidos = {}, document = { documentElement: { dataset: {} }, addEventListener: (k, fn) => eventos[k] = fn };
  const caja = () => ({
    contains(e) { return e?.padre === this; },
    set innerHTML(s) { this.html = s; if (this.contains(document.activeElement)) document.activeElement = null; },
  });
  const panel = caja(), filtros = caja(), pie = caja(), corte = caja();
  const boton = (padre, k, v) => ({
    padre, attributes: [{ name: 'data-' + k, value: v }], dataset: { [k]: v }, closest() { return this; },
    getAttribute: a => a === 'data-' + k ? v : null, focus() { document.activeElement = this; },
  });
  const $ = (s, padre) => {
    if (!padre) return { '#apan': panel, '#achips': filtros, '#asrc': pie, '#acorte': corte }[s];
    const [, k, v] = s.match(/^\[data-(\w+)="(.*?)"\]$/);
    return padre.html.includes(s.slice(1, -1)) ? boton(padre, k, v) : null;
  };
  const V = (v = 5) => Object.fromEntries(['ina', 'sat', 'sgb', 'sia', 'ideam'].map(k => [k, { at: ahora, v: { 0: [v, ahora, .1, null, ahora] } }]));
  const texto = x => String(x), U = {
    C: { est: 'catalogo', regions: zonas, country: { AR: 'Argentina', BR: 'Brasil', PY: 'Paraguay' } }, t, $, D: () => datos, I: {},
    T: Number, h: texto, M: texto, n: texto, cm: texto, srcTx: texto, day: texto, dk: texto, dh: texto, ago: texto,
    f: (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]), A: (u, s) => s, keep: (_, j) => j, feed() {},
    stN: s => t['st' + s], lv: () => datos ? { k: 'own', v: 1, at: ahora } : { k: 'none' }, state: () => 'B', risksOf: () => [],
    alOf: r => datos?.aviso === r.slug ? [{}] : [], evT: () => 'Aviso', sevOf: () => '', url: texto, item: () => '<li>Noticia</li>',
    golpe: x => x.g ? ' ⚠️' : '', saltosP: l => l.filter(x => x.g).length ? '<p>saltos</p>' : '', corteBox: (z, pleg) => datos?.pna ? `<details data-z="${z}" data-p="${pleg}"></details>` : '', PRE: () => 'Prefectura Naval',
    late: k => datos?.checked[k] ? '' : t.lateNo, lateP: s => '<p>' + s + '</p>', shr() {}, tzlOf() {}, put() {},
    wait: ms => ({ addEventListener(k, fn) { plazo = { ms, fn }; } }),
  };
  const window = { U, PAIS: { load() {} } }, fetch = u => new Promise(ok => pedidos[u] = j => ok({ ok: !!j, json: () => j }));
  class MutationObserver { constructor(fn) { listo = fn; } observe() {} disconnect() {} }
  runInNewContext(js, { window, document, fetch, MutationObserver, Date: class extends Date { static now() { return ahora; } }, CSS: { escape: texto } });
  return {
    panel, filtros, pie, corte, V, plazo, listo, foco: () => document.activeElement?.dataset,
    async enviar(k, j) { pedidos[k === 'E' ? 'catalogo' : '/data/rios.js'](j); await new Promise(setImmediate); },
    actualizar(d, ms = 0) { ahora += ms; datos = d; window.EXT.render(); },
    pulsar(k, v) { const target = boton(k === 'atab' ? panel : filtros, k, v); target.focus(); eventos.click({ target }); },
  };
}
function esperando(m) {
  assert.equal(m.filtros.html.match(/aria-hidden="true">\(…\)/g)?.length, 4);
  assert.match(m.panel.html, /Ríos .*?\(…\)/);
  assert.match(m.panel.html, /Zonas \(2\)/);
  assert.match(m.panel.html, /<p class="mut">Cargando datos…/);
  assert.doesNotMatch(m.panel.html, /A la vista|class="rows ests"|id="amas"/);
  assert.doesNotMatch(m.pie.html, /\d+ estaciones/);
}
for (const falta of ['E', 'V', 'D']) test('sin totales parciales mientras falta ' + falta, async () => {
  const m = mapa();
  esperando(m);
  if (falta !== 'D') m.actualizar(D);
  if (falta !== 'E') await m.enviar('E', E);
  if (falta !== 'V') await m.enviar('V', m.V());
  esperando(m);
  if (falta === 'D') {
    for (const k of ['avisos', 'noticias']) {
      m.pulsar('atab', k);
      assert.equal(m.panel.html.match(/\(…\)/g).length, 3);
      assert.doesNotMatch(m.panel.html, /\(0\)|No recibimos|No encontramos/);
      assert.match(m.panel.html, /<p class="mut">Cargando datos…/);
    }
    m.actualizar(D);
    assert.equal(m.foco().atab, 'noticias');
    m.pulsar('atab', 'rios');
  } else {
    assert.ok(m.panel.html.includes(t.offAlerts + ' (0)') && m.panel.html.includes(t.news + ' (1)'));
    m.pulsar('aflt', 'A');
    assert.match(m.filtros.html, /data-aflt="A" aria-pressed="true"/);
    await m.enviar(falta, falta === 'E' ? E : m.V());
    assert.equal(m.foco().aflt, 'A');
    assert.match(m.panel.html, /Ríos \(1\)/);
    m.pulsar('aflt', '');
  }
  assert.match(m.panel.html, /A la vista: 27 estaciones/);
  assert.match(m.panel.html, /Ver más \(2\)/);
  assert.doesNotMatch(m.panel.html + m.filtros.html, /\(…\)/);
});
for (const falla of ['E', 'V', 'D', 'plazo']) test('datos disponibles tras el fallo de ' + falla, async () => {
  const m = mapa(['E', 'V'].includes(falla) ? D : null);
  await m.enviar('E', falla === 'E' ? null : E);
  await m.enviar('V', falla === 'V' ? null : m.V());
  if (falla === 'D') m.listo();
  if (falla === 'plazo') { assert.ok(m.plazo.ms >= 30000); m.plazo.fn(); }
  assert.doesNotMatch(m.panel.html + m.filtros.html, /\(…\)/);
  assert.doesNotMatch(m.filtros.html, /\(0\)/);
  assert.ok(m.panel.html.includes(({ E: t.aNoEst, V: t.aNoVal })[falla] || t.noData));
  assert.match(m.panel.html, falla === 'E' ? /Ríos \(1\)/ : /Ríos \(27\)/);
  if (falla === 'D' || falla === 'plazo') {
    for (const k of ['avisos', 'noticias']) {
      m.pulsar('atab', k);
      assert.ok(m.panel.html.includes(t.noData));
      assert.doesNotMatch(m.panel.html, /\(0\)|No recibimos|No encontramos/);
    }
    m.actualizar(D);
    assert.ok(m.panel.html.includes(t.news + ' (1)'));
  }
});
test('el mismo aviso de fuente incompleta rige en la pestaña y el panel', () => {
  const m = mapa(D);
  m.pulsar('atab', 'avisos');
  for (const k of ['alertsSmn', 'alertsWmo']) for (const campo of ['miss', 'errors', 'checked']) {
    const d = { ...D, [campo]: campo === 'checked' ? { ...D.checked, [k]: 0 } : { [k]: 1 } };
    m.actualizar(d);
    assert.ok(m.panel.html.includes(t.offAlerts + '</button>'));
    assert.ok(m.panel.html.includes(campo === 'checked' ? t.lateNo : t.alertsPart));
    assert.ok(!m.panel.html.includes(t.aNoAl));
    m.actualizar({ ...d, aviso: 'sur' });
    assert.ok(m.panel.html.includes(t.offAlerts + ' (1)'));
  }
  m.actualizar(D);
  assert.ok(m.panel.html.includes(t.offAlerts + ' (0)') && m.panel.html.includes(t.aNoAl));
});
test('un aviso de la DMH sin leer solo afecta a las vistas con zonas de Paraguay', () => {
  const py = { slug: 'alberdi', name: 'Alberdi', cc: 'PY' }, parcial = { ...D, miss: { dmhCap: 1 } };
  for (const zonas of [[regions[0]], [regions[1]], regions]) {
    const m = mapa(D, zonas);
    m.pulsar('atab', 'avisos');
    const antes = m.panel.html;
    m.actualizar(parcial);
    assert.equal(m.panel.html, antes);
  }
  for (const zonas of [[py], [...regions, py]]) {
    const m = mapa(parcial, zonas);
    m.pulsar('atab', 'avisos');
    assert.ok(m.panel.html.includes(t.alertsPart) && !m.panel.html.includes(t.aNoAl));
    assert.ok(m.panel.html.includes(t.offAlerts + '</button>'));
    m.actualizar({ ...parcial, aviso: py.slug });
    assert.ok(m.panel.html.includes(t.alertsMiss) && m.panel.html.includes(t.offAlerts + ' (1)'));
    m.actualizar(D);
    assert.ok(m.panel.html.includes(t.aNoAl));
  }
});
test('el aviso de las alturas argentinas sale plegado y se va solo; la fuente es la misma que en las zonas', async () => {
  const m = mapa(D); await m.enviar('E', E); await m.enviar('V', m.V());
  m.actualizar({ ...D, pna: { v: 1 } }); assert.equal(m.corte.html, '<details data-z="null" data-p="1"></details>'); assert.match(m.pie.html, /Prefectura Naval/); assert.doesNotMatch(m.pie.html, /RíoAlert/);
  m.actualizar(D); assert.equal(m.corte.html, '');
});
test('una fuente sin lectura no convierte los ceros en una confirmación', async () => {
  const m = mapa(D), v = m.V(); delete v.sia;
  await m.enviar('E', E); await m.enviar('V', v);
  assert.match(m.panel.html, /Sin lectura reciente de: SIAGUAPY/);
  assert.match(m.panel.html, /27 estaciones, – .*?, 1 en alerta/);
  assert.doesNotMatch(m.filtros.html, /\(0\)|\(…\)/);
});
test('al refrescar se conservan las cuentas hasta que llegan valores nuevos', async () => {
  const m = mapa(D);
  await m.enviar('E', E); await m.enviar('V', m.V());
  const antes = m.filtros.html;
  m.actualizar(D, 300000);
  assert.equal(m.filtros.html, antes);
  assert.match(m.panel.html, /27 estaciones, 0 .*?, 1 en alerta/);
  await m.enviar('V', m.V(7));
  assert.notEqual(m.filtros.html, antes);
  assert.match(m.panel.html, /27 estaciones, 1 .*?, 0 en alerta/);
  assert.doesNotMatch(m.panel.html + m.filtros.html, /\(…\)/);
});
