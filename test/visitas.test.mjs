// node build.mjs && node --test test/visitas.test.mjs
// Las estadísticas no cuentan como visita la página que llega desde el propio sitio: los saltos automáticos no pueden mandar el origen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const leer = p => readFileSync((process.env.DIST || 'dist') + p, 'utf8'), origin = 'https://ejemplo.org';
const programas = html => [...html.matchAll(/<script>([^]*?)<\/script>/g)].map(m => m[1]);

const meta = [{ tag: 'meta', name: 'referrer', content: 'no-referrer' }], afuera = ['', 'https://www.google.com/', origin + '.otro.net/'];
// Corre un programa de la página y devuelve a dónde fue y qué agregó antes de irse.
function correr(programa, { referrer, guardado, pathname, search = '' }) {
  const puestas = []; let fue;
  runInNewContext(programa, { window: {}, navigator: { language: 'en-US' }, localStorage: { getItem: k => guardado[k] ?? null },
    document: { referrer, createElement: tag => ({ tag }), head: { appendChild: m => { assert.equal(fue, undefined); puestas.push({ ...m }); } } },
    location: { origin, pathname, search, replace: u => { fue = u; } } });
  return { fue, puestas };
}

test('la dirección principal pasa a la portada como entrada directa', () => {
  const [programa] = programas(leer('/index.html')), abrir = (referrer, lang) => correr(programa, { referrer, guardado: { lang }, pathname: '/' });
  for (const [lang, dir] of [['pt', '/pt/'], ['ko', '/es/'], [undefined, '/en/']]) for (const de of afuera) assert.deepEqual(abrir(de, lang), { fue: dir, puestas: meta });
  assert.deepEqual(abrir(origin + '/es/info/', 'es'), { fue: '/es/', puestas: [] });
});
test('el salto a la zona guardada solo oculta el origen si la persona venía de afuera', () => {
  for (const L of ['es', 'en', 'pt', 'ko']) {
    const salto = programas(leer(`/${L}/index.html`)).find(p => p.includes("'zonaBy'"));
    const abrir = (referrer, zona = 'formosa', search) => correr(salto, { referrer, guardado: { zona, zonaBy: 'list' }, pathname: `/${L}/`, search });
    for (const de of afuera) assert.deepEqual(abrir(de), { fue: `/${L}/formosa/`, puestas: meta }, de);
    assert.deepEqual(abrir(`${origin}/${L}/info/`), { fue: `/${L}/formosa/`, puestas: [] });
    assert.deepEqual(abrir('', null), { fue: undefined, puestas: [] });
    assert.deepEqual(abrir('', 'formosa', '?todo=1'), { fue: undefined, puestas: [] });
  }
});

// La cuenta de navegadores por día: web/app.js, función contar.
const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8'), desde = app.indexOf('function contar('), hasta = app.indexOf('// Primera visita: se pide la ubicación');
async function entrar(guardado, { ahora = '2027-01-01T12:00:00Z', referrer = '', modo = 'navigate', status = 200, J, webdriver, lleno, prerendering, viejo, volvio, alFallar } = {}) {
  const envios = [], oyentes = {}, localStorage = { setItem: (k, v) => { guardado[k] = String(v); }, removeItem: k => { delete guardado[k]; } };
  const store = { get: k => guardado[k] ?? null, set: (k, v) => !lleno && (guardado[k] = String(v), true) };
  runInNewContext(volvio ? app.slice(desde, app.indexOf('if (document.prerendering)', desde)) + 'contar(volvio)' : app.slice(desde, hasta), { window: { J }, navigator: { webdriver }, store, localStorage, performance: viejo === undefined ? { getEntriesByType: () => [{ type: modo }] } : { getEntriesByType: () => [], navigation: { type: viejo } }, volvio, location: { origin },
    document: { referrer, prerendering, addEventListener: (k, f) => { oyentes[k] = f; } }, Date: class extends Date { constructor(...a) { super(...(a.length ? a : [ahora])); } static now() { return Date.parse(ahora); } },
    fetch: async (url, o) => { envios.push({ url, method: o.method, tipo: o.headers['content-type'], ...JSON.parse(o.body) }); if (!status) { alFallar?.(); throw Error('sin red'); } return { ok: status === 200 }; } });
  if (prerendering) { assert.equal(envios.length, 0); oyentes.prerenderingchange(); }
  await new Promise(setImmediate);
  return envios.map(({ url, method, tipo, ...x }) => { assert.deepEqual([url, method, tipo], ['/api/visita', 'POST', 'application/json']); return x; });
}
test('cada navegador se cuenta una vez por día y las entradas, cada vez que llega desde afuera', async () => {
  const g = {}, adentro = { referrer: origin + '/es/' };
  assert.ok(desde > 0 && hasta > desde);
  assert.deepEqual(await entrar(g), [{ v: 1, d: 1, n: 1 }]); assert.deepEqual(g, { visita: '2027-01-01' });
  assert.deepEqual(await entrar(g, adentro), []);
  assert.deepEqual(await entrar(g, { referrer: 'https://www.google.com/' }), [{ v: 1, d: 0, n: 0 }]);
  for (const modo of ['reload', 'back_forward']) assert.deepEqual(await entrar(g, { modo }), []);
  assert.deepEqual(await entrar(g, { ...adentro, ahora: '2027-01-01T14:59:59Z' }), []); // en Corea sigue siendo el mismo día
  assert.deepEqual(await entrar(g, { ...adentro, ahora: '2027-01-01T15:00:00Z' }), [{ v: 0, d: 1, n: 0 }]); assert.deepEqual(g, { visita: '2027-01-02' });
  assert.deepEqual(await entrar(g, { ahora: '2027-01-02T10:00:00Z', volvio: true }), []); // la página seguía abierta
  assert.deepEqual(await entrar(g, { ahora: '2027-01-03T10:00:00Z', volvio: true }), [{ v: 0, d: 1, n: 0 }]);
  for (const [viejo, espera] of [[0, [{ v: 1, d: 0, n: 0 }]], [1, []], [2, []]]) assert.deepEqual(await entrar(g, { ahora: '2027-01-03T10:00:00Z', viejo }), espera); // Safari anterior al 15
  assert.match(app, /visibilitychange', \(\) => \{ if \(!document\.hidden\) \{ contar\(true\);/);
});
test('no se cuenta la página que salta ni un programa automático, y lo que no llegó se vuelve a contar', async () => {
  for (const o of [{ J: 1 }, { webdriver: true }]) { const g = {}; assert.deepEqual(await entrar(g, o), []); assert.deepEqual(g, {}); }
  for (const status of [0, 500]) {
    const g = {}, h = { visita: '2026-12-30' };
    await entrar(g, { status }); assert.deepEqual(g, {});
    await entrar(h, { status }); assert.deepEqual(h, { visita: '2026-12-30' });
    assert.deepEqual(await entrar(h, { referrer: origin + '/es/' }), [{ v: 0, d: 1, n: 0 }]);
  }
  assert.deepEqual(await entrar({}, { lleno: true }), [{ v: 1, d: 0, n: 0 }]); // sin dónde recordarlo no se puede saber si ya entró hoy
  const otro = { visita: '2026-12-31' };
  await entrar(otro, { status: 0, alFallar: () => { otro.visita = '2027-01-02'; } }); assert.deepEqual(otro, { visita: '2027-01-02' }); // falló tarde, con el día siguiente ya contado
  runInNewContext(app.slice(desde, hasta), { window: {}, navigator: {}, document: {}, store: { get: () => null } }); // si falta algo no se cuenta, pero la página no se corta
  assert.deepEqual(await entrar({}, { prerendering: true }), [{ v: 1, d: 1, n: 1 }]);
});
