// node build.mjs && node --test test/noexiste.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { LANGS, MENU, PAGES, COUNTRY, PT, strings } from '../config/i18n.js';
import { SIT } from '../config/situacion.js';
import { PHONES } from '../config/local.js';

const dist = process.env.DIST || 'dist', leer = p => readFileSync(dist + p, 'utf8'), html = leer('/404.html');
const programa = html.match(/<script>([^]*?)<\/script>/)[1], cuerpo = html.match(/<body[^>]*>([^]*?)<script>/)[1];
function abrir(pathname, zona, js = true) {
  const document = { documentElement: { lang: html.match(/<html lang="(\w+)"/)[1] }, title: html.match(/<title>(.*?)<\/title>/)[1], body: { innerHTML: cuerpo } };
  const borradas = [], localStorage = { getItem: k => k === 'zona' && zona, removeItem: k => borradas.push(k) };
  if (js) runInNewContext(programa, { document, location: { pathname }, localStorage });
  return { lang: document.documentElement.lang, titulo: document.title, pagina: document.body.innerHTML, borradas };
}
test('404 estática, sin consultas y con huella en la política pública', () => {
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /canonical|<script\s|\/data\/|\/api\/|fetch\(|app\.\w+\.js|hreflang=\\?"ko"/);
  assert.equal(html.match(/<script>/g).length, 1);
  const huella = createHash('sha256').update(programa.replace(/\r\n?/g, '\n')).digest('base64');
  const autorizados = leer('/_headers').match(/script-src ([^;]+)/)[1].split(' ');
  assert.ok(autorizados.includes("'sha256-" + huella + "'"));
  const css = /<link rel="stylesheet" href="(\/a\/style\.\w+\.css)">/;
  assert.equal(html.match(css)[1], leer('/es/index.html').match(css)[1]);
  const estilo = leer(html.match(css)[1]);
  assert.match(estilo, /\.noexiste\s*\{[^}]*overflow-wrap:\s*anywhere/);
  assert.match(estilo, /html\[lang=ko\] \.noexiste\s*\{[^}]*word-break:\s*keep-all/);
  assert.match(html, /rel="icon" href="\/icon\//);
  for (const [, ruta] of html.matchAll(/<link [^>]*href="([^"]+)"/g)) assert.ok(ruta.startsWith('/') && existsSync(dist + ruta), ruta);
});
for (const [i, l] of LANGS.entries()) test('404 en ' + l + ' con los teléfonos confirmados de cada país', () => {
  const { lang, titulo, pagina } = abrir('/' + l + '/zona/inexistente/'), t = strings(l);
  assert.equal(lang, l);
  const h1 = pagina.match(/<h1>(.+?)<\/h1>/)[1];
  assert.ok(titulo.startsWith(h1 + ' | ') && titulo.endsWith(pagina.match(/class="nl">([^<]+)/)[1]));
  if (l === 'es') assert.equal(h1, 'Esta página no existe');
  else assert.notEqual(h1, 'Esta página no existe');
  assert.deepEqual([...pagina.matchAll(/hreflang="(\w+)"/g)].map(m => m[1]), Object.keys(MENU));
  if (l !== 'ko') assert.doesNotMatch(pagina, /\/ko\/|[가-힣]/);
  assert.doesNotMatch(pagina, /href="(?!\/|tel:)|undefined/);
  for (const [k, texto] of [['home', t.navHome], ['areas', t.allAreas], ['atlas', t.navMap], ['sit', t.sit]]) {
    const ruta = '/' + l + '/' + (k === 'home' ? '?todo=1' : PAGES[k][i] + '/');
    assert.ok(pagina.includes('href="' + ruta + '">' + texto + '</a>'), ruta);
    assert.ok(existsSync(dist + ruta.split('?')[0] + 'index.html'));
  }
  const filas = pagina.match(/<li>.*?<\/li>/gs);
  assert.equal(filas.length, Object.keys(SIT.slug).length);
  for (const [cc, slug] of Object.entries(SIT.slug)) {
    const ruta = '/' + l + '/' + PAGES.sit[i] + '/' + slug + '/';
    const fila = filas.find(x => x.includes('href="' + ruta + '">' + COUNTRY[cc][i] + '</a>'));
    assert.ok(fila && existsSync(dist + ruta + 'index.html'), ruta);
    const lista = PHONES[cc].filter(p => !p.check);
    assert.deepEqual([...fila.matchAll(/href="tel:([^"]+)"/g)].map(m => m[1]), lista.map(p => p.n), cc);
    for (const p of lista) assert.ok(fila.includes(l === 'pt' ? PT[p.es] || p.es : p[l] || p.es), cc + ' ' + p.n);
  }
});
test('404 en español sin programa o sin prefijo reconocido, y limpieza de la zona', () => {
  const es = abrir('/es/error');
  for (const ruta of ['/404.html', '/otro/ko/', '/enlace/', '/constructor/']) assert.deepEqual(abrir(ruta), es);
  assert.deepEqual(abrir('/pt/error', null, false), es);
  assert.deepEqual(abrir('/en/antigua/map/', 'antigua').borradas, ['zona', 'zonaBy']);
  assert.deepEqual(abrir('/es/otra-antigua/', 'antigua').borradas, []);
});
