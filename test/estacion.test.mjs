import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { LANGS, PAGES, SECTIONS } from '../config/i18n.js';
import { MEDIDORES, MED, rutaDe } from '../config/medidores.js';
import { REGIONS, km } from '../config/regions.js';
import { TE, ENLACES } from '../config/paginas.js';

const cwd = fileURLToPath(new URL('../', import.meta.url)), dist = mkdtempSync(join(cwd, 'dist-est-'));
const leer = p => readFileSync(dist + p, 'utf8'), pagina = p => leer(p + 'index.html');
before(async () => {
  const previa = process.env.DIST;
  process.env.DIST = basename(dist);
  try { await import('../build.mjs?estacion'); }
  finally { if (previa == null) delete process.env.DIST; else process.env.DIST = previa; }
});
after(() => rmSync(dist, { recursive: true, force: true }));

function enlaces(html) {
  for (const [, p] of html.matchAll(/(?:href|src)="(\/[^"?#]*)/g)) {
    assert.ok(existsSync(dist + p + (p.endsWith('/') ? 'index.html' : '')), p);
  }
}
test('68 medidores en cuatro idiomas, separados de las ciudades', () => {
  const sitemap = leer('/sitemap.xml'), rutas = new Set();
  assert.doesNotMatch(sitemap, /\/ko\//);
  for (const [i, lang] of LANGS.entries()) {
    const areas = pagina(`\/${lang}/${PAGES.areas[i]}/`);
    enlaces(areas);
    assert.ok(areas.includes(`<summary>${ENLACES.todos[i]}</summary>`));
    for (const m of MEDIDORES) {
      const p = rutaDe(m, lang), html = pagina(p);
      rutas.add(p);
      assert.ok(html.includes(`<body data-sec="est" data-est="${m.slug}">`));
      assert.ok(areas.includes(`href="${p}"`));
      assert.match(html, /\/a\/estacion\.\w+\.js/);
      assert.match(html, /<noscript>/);
      assert.match(html, /property="og:description" content="[^"]+"/);
      assert.equal(JSON.parse(leer(html.match(/rel="manifest" href="([^"]+)"/)[1])).start_url, p);
      enlaces(html);
      assert.equal(sitemap.includes(p + '</loc>'), lang !== 'ko');
      if (lang === 'ko') assert.match(html, /noindex/);
      else {
        assert.ok(html.match(/rel="canonical" href="([^"]+)"/)[1].endsWith(p));
        for (const l of ['es', 'en', 'pt']) assert.ok(html.match(new RegExp(`rel="alternate" hreflang="${l}" href="([^"]+)"`))[1].endsWith(rutaDe(m, l)));
      }
    }
    for (const r of REGIONS) {
      const home = `/${lang}/${r.slug}/`, nivel = home + SECTIONS.level[i] + '/';
      const cerca = ['AR', 'PY'].includes(r.cc) ? MEDIDORES.filter(m => km(r, m) < 80).sort((a, b) => km(r, a) - km(r, b)).slice(0, 4) : [];
      for (const p of existsSync(dist + nivel) ? [home, nivel] : [home]) {
        const html = pagina(p);
        assert.ok(html.includes(`data-reg="${r.slug}"`));
        assert.doesNotMatch(html, /data-est=|\/a\/(?:te-|med-|estacion\.)/);
        const bloque = html.match(/<section class="band medidores">.*?<\/section>/)?.[0] || '';
        assert.deepEqual([...bloque.matchAll(/href="([^"]+)"/g)].map(x => x[1]), cerca.map(m => rutaDe(m, lang)), p);
      }
    }
  }
  assert.equal(rutas.size, 68 * 4);
  assert.match(pagina('/es/estacion/humaita/'), /<title>Medidor Humaitá: altura del río Paraguay hoy<\/title>/);
  assert.match(pagina('/pt/estacao/humaita/'), /Estação Humaitá: nível do rio Paraguai/);
});

// Ejecuta los programas publicados en orden, con reloj, almacenamiento y respuestas locales.
const hoy = Date.parse('2026-12-30T03:00Z'), dia = 864e5, ahora = hoy + 12 * 36e5;
async function abrir(slug, { lang = 'es', bot, datos = [4.25, hoy, -.12], obs = [], sinRed, memoria = new Map(), zona = {} } = {}) {
  const m = MED[slug], [fuente, k] = m.id.split(':'), ruta = rutaDe(m, lang), html = pagina(ruta);
  const respuestas = {
    '/data/latest.js': { checked: { levels: ahora }, bot, regions: zona },
    '/data/rios.js': { t: ahora, [fuente]: { at: ahora, v: { [k]: datos } } },
    [`/data/niveles/${slug}.js`]: { t: ahora, slug, desde: obs.length ? new Date(hoy - obs.length * dia).toISOString().slice(0, 10) : null, obs, ina: [], calc: [], lec: [] },
  };
  const componentes = {}, eventos = {}, pedidos = [];
  const elemento = () => ({
    append(e) { componentes[e.id] = e; }, contains: () => false, querySelectorAll: () => [], classList: { remove() {}, toggle() {} },
  });
  const main = elemento(), document = {
    title: html.match(/<title>([^<]+)<\/title>/)[1], head: elemento(), body: { ...elemento(), dataset: { sec: 'est', est: slug } },
    documentElement: { dataset: {} }, createElement: elemento, getElementById: id => componentes[id],
    querySelector: s => s === 'main' ? main : null, querySelectorAll: () => [],
    addEventListener(k, fn) { (eventos[k] ??= []).push(fn); },
  };
  const ctx = createContext({
    document, location: { pathname: ruta, search: '' }, navigator: {}, URL, URLSearchParams, AbortSignal,
    localStorage: { getItem: k => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v) },
    Date: class extends Date { static now() { return ahora; } }, setTimeout() {}, clearTimeout() {}, setInterval() {}, addEventListener() {},
    async fetch(p) { pedidos.push(p); return { ok: !sinRed && !!respuestas[p], json: async () => respuestas[p] }; },
  });
  ctx.window = ctx;
  for (const [, p] of html.matchAll(/<script src="([^"]+)"/g)) runInContext(leer(p), ctx, { filename: p });
  await ctx.EXT.first;
  await new Promise(setImmediate);
  assert.equal(document.documentElement.dataset.ready, '1');
  if (!sinRed) assert.deepEqual(pedidos.sort(), Object.keys(respuestas).sort());
  const parte = id => componentes['s-' + id].innerHTML;
  const ver = () => ['hero', 'historia', 'otros'].map(parte).join('');
  enlaces(ver());
  assert.doesNotMatch(ver(), /NaN|undefined|Invalid Date/);
  return { ver, parte, pulsar: d => eventos.click.forEach(fn => fn({ target: { closest: () => ({ dataset: { periodo: d } }) } })) };
}

test('sin historia agrega la medición diaria, sin inventar la hora ni el bot', async () => {
  const { parte, ver } = await abrir('est-humaita', { zona: { pilar: { lv: { src: 'dmh', day: true, at: '2026-12-30', v: 3.82, d24: .05 } } } });
  assert.match(parte('hero'), /4,25<small>m/);
  assert.match(parte('hero'), /−12 cm en 24 horas/);
  assert.doesNotMatch(parte('hero'), /00:00/);
  assert.match(parte('hero'), /siaguapy\.mades\.gov\.py/);
  assert.match(parte('historia'), /<td>4,25 m<\/td>/);
  assert.ok(ver().includes(TE.estVacio[0]));
  assert.doesNotMatch(ver(), /t\.me\/|data-periodo="365"/);
  assert.match(parte('otros'), /\/es\/pilar\/nivel\/.*3,82 m/);
  assert.match(parte('otros'), /\+5 cm en 24 horas/);
  assert.ok(!ver().includes('/herradura/'));
});

test('Telegram solo con bot, aviso por marea y hora local en los cuatro idiomas', async () => {
  for (const [i, lang] of LANGS.entries()) {
    const bot = 'ejemplo_bot', datos = [3.5, hoy + 9 * 36e5, 0];
    const mareas = await abrir('est-buenos-aires', { bot, datos, lang });
    assert.match(mareas.ver(), /https:\/\/t\.me\/ejemplo_bot\?start=est-buenos-aires/);
    assert.match(mareas.parte('hero'), /09:00/);
    assert.match(mareas.parte('hero'), /seriesId=85/);
    assert.match(mareas.parte('hero'), /pill pA/);
    assert.ok(mareas.ver().includes(TE.estBotMarea[i]) && mareas.ver().includes(TE.estMarea[i]));
    const normal = await abrir('est-humaita', { bot, lang });
    assert.ok(normal.ver().includes(TE.estBot[i]));
    assert.match(normal.ver(), /start=est-humaita/);
  }
});

test('cortes, períodos, umbrales y valores nulos en el gráfico y la tabla', async () => {
  const obs = [...Array(90).fill(4.9), 5.1, null, 5.4];
  const { parte, pulsar } = await abrir('est-bahia-negra', { datos: [5.51, hoy, .11], obs });
  assert.match(parte('hero'), /pill pE.*?Nivel crítico/);
  const graf = () => parte('historia');
  assert.match(graf(), /role="img" aria-label="[^"]+"/);
  assert.equal(graf().match(/stroke-dasharray/g).length, 2);
  assert.equal(graf().match(/<path d="([^"]+)" stroke="var\(--ink\)"/)[1].match(/M/g).length, 2);
  const filas = () => graf().match(/<th scope="row"/g).length;
  assert.equal(filas(), 45);
  pulsar('14'); assert.equal(filas(), 14);
  pulsar('365'); assert.equal(filas(), 365);
  assert.match(graf(), /<td>5,51 m<\/td>/);
  const corta = await abrir('est-bahia-negra', { obs: [...Array(89).fill(4), null, null] });
  assert.doesNotMatch(corta.ver(), /data-periodo="365"/);
});

test('medición vieja, falta de datos y recuperación sin conexión', async () => {
  const memoria = new Map();
  const previa = await abrir('est-empedrado', { memoria, datos: [0, hoy - 2 * dia, null], obs: [1, null, null] });
  assert.ok(previa.parte('hero').includes(TE.aOld[0]));
  assert.match(previa.parte('hero'), /pill pB/);
  const copia = await abrir('est-empedrado', { memoria, sinRed: true });
  assert.match(copia.parte('hero'), /0,00<small>m/);
  assert.match(copia.parte('historia'), /<td>1,00 m/);
  assert.match(copia.ver(), /Sin conexión/);
  const sin = await abrir('est-humaita', { sinRed: true });
  assert.match(sin.ver(), /No pudimos cargar los datos/);
  assert.doesNotMatch(sin.ver(), /class="big"|t\.me\//);
  const vacio = await abrir('est-humaita', { datos: [null, null, null] });
  assert.ok(vacio.ver().includes(TE.aNoLv[0]));
  assert.doesNotMatch(vacio.ver(), /class="big"|<table>/);
});
