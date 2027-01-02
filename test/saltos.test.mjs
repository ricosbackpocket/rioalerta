// Ejecuta los scripts del build con lecturas locales y sin conexión.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { LANGS, SECTIONS } from '../config/i18n.js';
import { CORRECCIONES } from '../config/correcciones.js';
import { MED, rutaDe, limiteSalto } from '../config/medidores.js';
import { BY_SLUG } from '../config/regions.js';
import { X, TE } from '../config/paginas.js';

const dir = mkdtempSync('dist-saltos-'), leer = ruta => readFileSync(dir + ruta, 'utf8');
before(async () => {
  const previo = process.env.DIST;
  process.env.DIST = dir;
  try { await import('../build.mjs?saltos'); }
  finally { if (previo == null) delete process.env.DIST; else process.env.DIST = previo; }
});
after(() => rmSync(dir, { recursive: true, force: true }));

const hoy = Date.parse('2026-12-30T03:00Z'), aviso = 'El valor cambió de golpe y no sabemos si es un error. Confirmalo en la fuente.';
async function abrir(ruta, dataset, { rios = {}, obs = [], d24, g, ahora = hoy + 12 * 36e5 } = {}) {
  const html = leer(ruta + 'index.html'), slug = dataset.est;
  const datos = {
    '/data/latest.js': { checked: { levels: ahora }, regions: { formosa: { lv: { at: new Date(ahora).toISOString(), v: 7, d24, g } } }, alerts: [], news: [], social: [], errors: {} },
    '/data/rios.js': { t: ahora, ...rios },
    [`/data/niveles/${slug}.js`]: { slug, desde: new Date(hoy - obs.length * 864e5).toISOString().slice(0, 10), obs },
  };
  const bloques = {}, clicks = [];
  const nodo = () => ({
    querySelectorAll: () => [], contains: () => false, classList: { add() {}, remove() {}, toggle() {} },
    append(e) { bloques[e.id] = e; }, replaceChildren(e) { this.firstChild = e; }, focus() {}, scrollIntoView() {},
  });
  const main = nodo(), ficha = nodo(), document = {
    body: { ...nodo(), dataset }, head: nodo(), documentElement: { dataset: {} }, createElement: nodo,
    getElementById: id => bloques[id], querySelectorAll: () => [],
    querySelector: s => s === 'main' ? main : s === '#acard' ? ficha : null,
    addEventListener(k, fn) { if (k === 'click') clicks.push(fn); },
  };
  const ctx = createContext({
    document, innerWidth: 360, history: { replaceState() {} }, location: { pathname: ruta, search: '', hash: '' }, navigator: {}, URL, URLSearchParams, AbortSignal,
    Date: class extends Date { static now() { return ahora; } }, setTimeout() {}, clearTimeout() {}, setInterval() {}, addEventListener() {},
    async fetch(p) {
      const j = p === ctx.C.est ? { l: ['ina:174', 'ina:85', 'sat:1', 'sat:2'].map(id => [id, id, 'Río', 'AR', -28, -58]) } : datos[p];
      return { ok: !!j, json: async () => j };
    },
  });
  ctx.window = ctx;
  for (const [, p] of html.matchAll(/<script src="([^"]+)"/g)) runInContext(leer(p), ctx, { filename: p });
  await ctx.EXT?.first;
  await new Promise(setImmediate);
  const click = dataset => clicks.forEach(fn => fn({ target: { closest: () => ({ dataset }) } }));
  return {
    C: ctx.C, hero: bloques['s-hero']?.innerHTML, historia: () => bloques['s-historia'].innerHTML,
    periodo: n => click({ periodo: n }), ficha(p) { click({ p }); return ficha.firstChild.innerHTML; },
  };
}
const estacion = (est, obs, v, cambio = null, l = 'es') => {
  const m = MED[est], [src, id] = m.id.split(':');
  return abrir(rutaDe(m, l), { sec: 'est', est }, { obs, rios: { [src]: { v: { [id]: [v, hoy, cambio] } } } });
};
const tabla = html => html.match(/<tbody>(.*?)<\/tbody>/s)[1];
const grafico = html => html.match(/<svg class="estGraf".*?<\/svg>/s)[0];
const marcas = html => [...grafico(html).matchAll(/<title>[^<]* · (.*?)<\/title>/g)].map(m => m[1]);

test('78,91 entre alturas de 8 m queda en el borde, sin cambiar la tabla ni el máximo accesible', async () => {
  const pagina = await estacion('est-san-justo', [8, 8.1, 78.91, ...Array(15).fill(8)], 8.2);
  const html = pagina.historia();
  assert.deepEqual(marcas(html), ['78,91 m']);
  assert.match(grafico(html), /máxima de 78,91 m/);
  assert.match(grafico(html), />78,91 m<\/text>/);
  assert.match(tabla(html), /8,00 m ⚠️.*78,91 m ⚠️/);
  assert.equal(tabla(html).match(/⚠️/g).length, 2);
  assert.ok(html.includes(aviso) && html.includes(TE.estBorde[0]));
  assert.ok(!pagina.hero.includes(aviso));
  pagina.periodo(14);
  assert.doesNotMatch(pagina.historia(), /⚠️|78,91|de golpe/);
});

test('San Justo conserva ambas escalas aunque la primera lectura del tramo nuevo lleve aviso', async () => {
  const { historia } = await estacion('est-san-justo', [1.5, 1.6, 8.3, 8, 8, 8], 8);
  assert.match(tabla(historia()), /8,30 m ⚠️/);
  assert.deepEqual(marcas(historia()), []);
  assert.match(grafico(historia()), />[01],\d+ m<\/text>.*>[89],\d+ m<\/text>/);
});

test('la primera fila visible se compara con el dato anterior y se respeta el límite decimal', async () => {
  const p = await estacion('est-san-justo', [1.1, ...Array(13).fill(4.1)], 4.1);
  p.periodo(14);
  assert.match(tabla(p.historia()), /4,10 m ⚠️<\/td><\/tr>$/);
  assert.deepEqual(marcas(p.historia()), []);
  const corta = await estacion('est-san-justo', [8, 78.91], 8.2);
  assert.deepEqual(marcas(corta.historia()), ['78,91 m']);
});

test('ceros sueltos y huecos de tres y cuatro días', async () => {
  const { historia } = await estacion('est-san-justo', [8, 8, 0, 8, 8, null, null, 0, 8, 8, null, null, null], 0);
  assert.deepEqual(marcas(historia()), []); // El último cero está separado por más de tres días y entra en la escala.
  assert.equal(tabla(historia()).match(/0,00 m ⚠️/g).length, 2);
  assert.equal(tabla(historia()).match(/⚠️/g).length, 4);
  const ceros = await estacion('est-san-justo', [8, 8, 0, 8, 8, 0, 8], 8);
  assert.deepEqual(marcas(ceros.historia()), ['0,00 m', '0,00 m']);
  assert.equal(tabla(ceros.historia()).match(/0,00 m ⚠️/g).length, 2);
});

test('marea, límite inclusivo, cambio cero y comparación solo con ayer si falta d24', async () => {
  // Buenos Aires publica varias por día y se guarda la más alta: sin d24 no se compara con el máximo de ayer, y la bajada del día en curso no se marca.
  for (const [slug, serie, casos] of [['est-san-isidro', 53, [[[4], 0, null, true], [[4, null], 0, null, false], [[4], 0, 0, false]]], ['est-buenos-aires', 85, [[[4], 0, null, false], [[4], 0, 0, false]]]])
  for (const [obs, v, cambio, salto] of [
    ...casos, [[0], 4, 4, true], [[0], 3.99, 3.99, false], [[], 0, -4, true],
  ]) {
    const { hero, historia } = await estacion(slug, obs, v, cambio);
    assert.equal(hero.includes(aviso), salto);
    if (salto) assert.match(hero, /Confirmalo en la fuente\. <a [^>]*seriesId=/); if (salto) assert.ok(hero.includes('seriesId=' + serie));
    if (cambio === 0) assert.match(hero, /Sin cambios en 24 horas/);
    assert.equal(hero.includes(TE.estSinCambio[0]), cambio == null);
    if (obs.length === 1) assert.equal(tabla(historia()).includes('⚠️'), (serie === 85 ? v - obs[0] : Math.abs(obs[0] - v)) >= 4);
  }
});

test('con varias mediciones por día, una caída de ayer se marca aunque hoy no haya datos', async () => {
  const est = 'est-buenos-aires', { historia } = await abrir(rutaDe(MED[est], 'es'), { sec: 'est', est }, { obs: [4.1, 0], rios: { ina: { v: { 85: [0, hoy - 864e5, null] } } } });
  assert.match(tabla(historia()), /0,00 m ⚠️/);
});

test('Bahía Negra en los cuatro idiomas muestra desastre desde 6,50, con umbral y línea propia', async () => {
  const slug = 'est-bahia-negra';
  for (const [i, l] of LANGS.entries()) {
    const { hero, historia, C } = await estacion(slug, [5, 5.5], 6.5, 1, l);
    assert.equal(hero.split(X.siD[i]).length - 1, 2);
    assert.ok(historia().includes(X.siD[i]));
    assert.match(grafico(historia()), /stroke="var\(--evacT\)" stroke-width="2"/);
    for (const m of C.med) assert.equal(m.limiteSalto, limiteSalto(MED[m.slug]));
    for (const r of C.regions) assert.equal(r.limiteSalto, limiteSalto(BY_SLUG[r.slug]));
  }
  assert.match((await estacion(slug, [6], 6.49)).hero, /pill pE.*Nivel crítico/);
});

test('mapa con medidor, marea, ciudad y estaciones sin página propia', async () => {
  const { ficha } = await abrir('/es/mapa/', { sec: 'atlas' }, { d24: -3, rios: {
    ina: { v: { 174: [8, hoy, 3], 85: [2, hoy, -3.99] } },
    sat: { v: { 1: [1, hoy, -6], 2: [1, hoy, 5.99] } },
  } });
  for (const [id, salto] of [['ina:174', true], ['ina:85', false], ['z:formosa', true], ['sat:1', true], ['sat:2', false]]) {
    const html = ficha(id);
    assert.equal(html.includes(aviso), salto, id);
    if (salto) assert.match(html, /Confirmalo en la fuente\..*?<a href=/);
  }
});

test('el mapa avisa del salto de una zona aunque falte la medición de ayer', async () => {
  const { ficha } = await abrir('/es/mapa/', { sec: 'atlas' }, { d24: null, g: 1 });
  assert.ok(ficha('z:formosa').includes(aviso));
});

test('el inicio y el nivel de Formosa aplican el límite de la ciudad', async () => {
  for (const sec of ['home', 'level']) {
    for (const d24 of [-3, 2.99]) {
      const { hero } = await abrir('/es/formosa/' + (sec === 'home' ? '' : 'nivel/'), { sec, reg: 'formosa' }, { d24 });
      assert.match(hero, /7,00<small>m/);
      assert.equal(hero.includes(aviso), d24 === -3);
    }
  }
});

const correccion = CORRECCIONES.find(c => c.slug === 'formosa' && c.v === 10.79), medida = Date.parse(correccion.at);
test('la ficha de nivel de Formosa muestra la corrección y la nota en los cuatro idiomas', async () => {
  for (const [i, l] of LANGS.entries()) {
    const { hero, C } = await abrir(`/${l}/formosa/${SECTIONS.level[i]}/`, { sec: 'level', reg: 'formosa' }, { ahora: medida + 864e5 });
    const p = hero.match(/<p class="when">Prefectura.*?<\/p>/)?.[0];
    assert.ok(p, l);
    assert.match(p, [/corrigió.*10,79 m.*10,90 m/, /corrected.*10\.90 m.*10\.79 m/, /corrigiu.*10,79 m.*10,90 m/, /10\.90 m에서 10\.79 m로 정정했습니다/][i]);
    assert.match(p, /30.*21:00/);
    assert.ok(p.includes(`${C.t.source}: <a href="${correccion.src.u}"`));
    assert.match(p, />El Comercial .*<\/a>, [^<]*31/);
    for (const r of C.regions) assert.equal('corr' in r, CORRECCIONES.some(c => c.slug === r.slug), r.slug);
  }
});

test('la corrección queda fuera del resumen y de Herradura, que usa el nivel de Formosa', async () => {
  for (const [ruta, reg, sec] of [['/es/formosa/', 'formosa', 'home'], ['/es/herradura/nivel/', 'herradura', 'level']]) {
    const { hero } = await abrir(ruta, { reg, sec }, { ahora: medida + 864e5 });
    assert.match(hero, /7,00<small>m/);
    assert.doesNotMatch(hero, /corrigió/);
    assert.ok(!hero.includes(correccion.src.u));
  }
});

test('los 31 días se cuentan desde la medición y no desde la nota', async () => {
  for (const [edad, visible] of [[-1, false], [31 * 864e5 - 1, true], [31 * 864e5 + 1, false]]) {
    const { hero } = await abrir('/es/formosa/nivel/', { reg: 'formosa', sec: 'level' }, { ahora: medida + edad });
    assert.equal(hero.includes('corrigió'), visible);
    assert.equal(hero.includes(correccion.src.u), visible);
  }
});
