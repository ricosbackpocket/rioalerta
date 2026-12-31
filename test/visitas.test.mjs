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
