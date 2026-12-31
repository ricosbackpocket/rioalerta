// Abre las páginas de cada zona sin conexión: rutas, organismos y consejos de evacuación son siempre los del propio país.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { REGIONS } from '../config/regions.js';
import { LANGS, SECTIONS, strings } from '../config/i18n.js';
import { TIPS } from '../config/local.js';
import { duro, run, emptyState } from '../src/collect.js';

const dir = mkdtempSync('dist-pais-'), leer = ruta => readFileSync(dir + ruta, 'utf8'), ahora = Date.parse('2026-12-31T03:00Z'), at = new Date(ahora - 36e5).toISOString();
before(async () => { const previo = process.env.DIST; process.env.DIST = dir; try { await import('../build.mjs?pais'); } finally { if (previo == null) delete process.env.DIST; else process.env.DIST = previo; } });
after(() => rmSync(dir, { recursive: true, force: true }));
const todas = REGIONS.map(r => r.slug), ruta = { k: 'x', r: '11', p: 'Formosa', t: 'Lucio Mansilla - Pte. San Ignacio de Loyola', o: 'Puente cerrado', s: 'cut', b: 1, up: at, regs: todas };
const datos = { checked: Object.fromEntries(['roads', 'news', 'social', 'levels'].map(k => [k, at])), regions: {}, alerts: [], news: [], errors: {}, quakes: [], gdacs: [], roads: { at, u: 'https://www.argentina.gob.ar/x', provs: { Formosa: { n: 9, up: at } }, list: [ruta] },
  social: [{ net: 'Bluesky', by: '@vecina', at, t: 'El agua llegó a la calle principal', u: 'https://bsky.app/profile/a/post/1', regs: todas, cc: 'AR' }] };
async function abrir(l, slug, sec) {
  const p = `/${l}/${slug}/${sec ? SECTIONS[sec][LANGS.indexOf(l)] + '/' : ''}`, html = leer(p + 'index.html'), dataset = {}; for (const [, k, v] of html.match(/<body[^>]*>/)[0].matchAll(/data-([\w-]+)="([^"]*)"/g)) dataset[k] = v.replaceAll('&quot;', '"').replaceAll('&amp;', '&');
  const bloques = {}, nodo = () => ({ dataset: {}, style: {}, querySelector: () => null, querySelectorAll: () => [], contains: () => false, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append(e) { if (e?.id) bloques[e.id] = e; }, replaceChildren() {}, setAttribute() {}, addEventListener() {}, focus() {}, scrollIntoView() {} }), main = nodo();
  const document = { body: { ...nodo(), dataset }, head: nodo(), documentElement: nodo(), createElement: nodo, getElementById: id => bloques[id], querySelectorAll: () => [], querySelector: s => s === 'main' ? main : s === '#maplg' ? (bloques.maplg ??= nodo()) : s[0] === '#' && bloques[s.slice(1)] || null, addEventListener() {} };
  const ctx = createContext({ document, innerWidth: 390, history: { replaceState() {} }, location: { pathname: p, search: '', hash: '' }, navigator: {}, URL, URLSearchParams, AbortSignal, Intl, matchMedia: () => ({ matches: false, addEventListener() {} }), IntersectionObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, Date: class extends Date { constructor(...a) { super(...a.length ? a : [ahora]); } static now() { return ahora; } }, setTimeout() {}, clearTimeout() {}, setInterval() {}, addEventListener() {},
    async fetch(u) { return { ok: u === '/data/latest.js', json: async () => structuredClone(datos), text: async () => '' }; } });
  ctx.window = ctx; for (const [, s] of html.matchAll(/<script src="([^"]+)"/g)) if (!/\/agua\./.test(s)) runInContext(leer(s), ctx, { filename: s }); // el dibujo del mapa de agua no hace falta
  await new Promise(setImmediate); await new Promise(setImmediate); return Object.fromEntries(Object.entries(bloques).map(([k, b]) => [k, b.innerHTML || '']));
}
const todo = o => Object.values(o).join('\n'), AR = /SINAGIR|Vialidad|argentina\.gob\.ar|Lucio Mansilla|\bRN 11\b/;

test('la página de evacuación de cada zona de afuera no trae rutas ni organismos de Argentina', async () => {
  for (const r of REGIONS.filter(r => r.cc !== 'AR')) {
    const h = todo(await abrir('es', r.slug, 'evac')); assert.ok(h.includes('Antes de salir de tu casa') && h.includes('Qué llevar'), r.slug); assert.doesNotMatch(h, AR, r.slug); assert.match(h, /Cruz Roja \(IFRC\)/, r.slug); assert.equal(/Defesa Civil Nacional/.test(h), r.cc === 'BR', r.slug);
    assert.match(h, r.cc === 'UY' ? /SINAE/ : /No tenemos una tabla oficial de las rutas de/, r.slug); assert.ok(h.includes(`si el camino está abierto`), r.slug);
  }
  const ar = todo(await abrir('es', 'formosa', 'evac')); assert.match(ar, /SINAGIR: qué hacer/); assert.match(ar, /Lucio Mansilla/); assert.doesNotMatch(ar, /IFRC/);
});

test('en el resumen y en el mapa, una ruta del otro lado de la frontera dice que es de Argentina, en los cuatro idiomas', async () => {
  for (const l of LANGS) {
    const t = strings(l), h = (await abrir(l, 'villeta', 'map'))['s-roads']; assert.ok(h.includes(t.rdTAr) && !h.includes(`>${t.rdT}<`), l); assert.ok(h.includes(t.rdArNo.split('{c}')[0] || t.rdArNo.split('{c}')[1]), l);
    const f = (await abrir(l, 'formosa', 'map'))['s-roads']; assert.ok(f.includes(t.rdT) && !f.includes(t.rdTAr), l);
  }
  const casa = todo(await abrir('es', 'villeta')); assert.match(casa, /Argentina: Rutas nacionales cortadas cerca: 1/); assert.doesNotMatch(todo(await abrir('es', 'formosa')), /Argentina: Rutas/);
});

test('las publicaciones dicen primero que no están verificadas', async () => assert.match(todo(await abrir('es', 'formosa', 'news')), /rel="noopener"><span class="uv">sin verificar<\/span> El agua llegó/));

test('las publicaciones que hablan de muertos o insultan no se guardan, ni quedan las de antes', async () => {
  for (const s of ['Ola de calor en Jujuy: 34 personas murieron', 'Onda de calor deixa ao menos 37 mortos', 'Ecuador eleva a 106 los fallecidos', 'Two people died in the flood', 'Hay tres desaparecidos en el río', 'Desaparecieron dos chicos en la crecida', 'Un vecino se ahogó en el arroyo', 'Inundación en Formosa: el temporal mató a dos vecinos del barrio San Agustín', 'La crecida mato a tres personas', 'O temporal matou duas pessoas', 'La tormenta se cobró otras tres vidas', 'Encontraron sin vida a un pescador', 'La inundación en Formosa se llevó la vida de dos vecinos', 'Se perdieron vidas en la inundación', 'La crecida se llevó una vida', 'El temporal se llevó otras dos vidas', 'La crecida se llevó seis vidas', 'La inundación se llevó al menos diez vidas', 'Dos hombres perdieron la vida en la ruta', 'el perro faldero de un pedófilo']) assert.ok(duro(s), s);
  for (const s of ['Morón bajo el agua', 'O muro de contenção cedeu', 'La crecida del río Paraguay mantiene en vilo a Formosa', 'Animales sueltos en la ruta', 'Chuva forte em Mato Grosso do Sul', 'Fogo no mato perto da cidade', 'Perdieron todo en la inundación', 'Los bomberos ayudan a salvar vidas', 'Los bomberos llevan agua para salvar vidas', 'Quitan escombros para salvar vidas']) assert.ok(!duro(s), s);
  // Lo guardado antes de esta regla se limpia una vez, aunque ninguna red conteste; después no se vuelve a revisar.
  { const st = { ...emptyState(), social: [{ u: 'https://bsky.app/a', by: '@a', at: '2026-12-30T10:00:00Z', t: 'La crecida dejó 28 muertos', regs: [] }, { u: 'https://bsky.app/b', by: '@b', at: '2026-12-30T10:00:00Z', t: 'El agua llegó a la plaza', regs: [] }] }, seen = {}, caido = { now: () => new Date('2026-12-30T12:00:00Z'), fetch: async () => { throw new Error('caída'); }, signal: () => undefined };
    await run('social', caido, st, seen); assert.ok(st.errors.social); assert.deepEqual(st.social.map(p => p.by), ['@b']); assert.equal(seen.publicable, 1);
    await run('news', caido, st, seen); assert.equal(seen.publicable, 1, 'las noticias usan el mismo historial y no borran la marca'); }
  const post = (n, text) => ({ uri: 'at://x/app.bsky.feed.post/' + n, author: { handle: 'a' + n + '.test' }, record: { createdAt: at, text } }), st = emptyState(); st.social = [{ net: 'Bluesky', by: '@v', at, t: 'Inundaciones en Formosa dejan 3 muertos', u: 'https://bsky.app/profile/v/post/9', regs: ['formosa'], cc: 'AR' }];
  const posts = [post(1, 'Inundación en Formosa: evacuaron a familias del barrio San Agustín esta tarde'), post(2, 'Inundación en Formosa: murieron dos personas en el barrio San Agustín'), post(3, 'Inundación en Formosa: evacuaron familias y el intendente es un hijo de puta')];
  await run('social', { now: () => new Date(ahora), fetch: async u => ({ ok: true, status: 200, json: async () => String(u).includes('bsky') ? { posts } : [], text: async () => '' }) }, st, {}); assert.deepEqual(st.social.map(p => p.by), ['@a1.test']);
});

test('los consejos salen de organismos oficiales o de la Cruz Roja', () => { for (const l of Object.values(TIPS)) for (const o of l) assert.match(new URL(o.u).hostname, /(^|\.)(argentina\.gob\.ar|gov\.br|ifrc\.org)$/); });
