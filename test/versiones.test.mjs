import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSIONES } from '../config/versiones.js';
import { LOCALE, PAGES, strings } from '../config/i18n.js';
import { SITE } from '../config/site.js';

const idiomas = ['es', 'en', 'pt', 'ko'], vistos = new Set();
const privado = /admin|contrase[ñn]a|password|passcode|senha|clave|chave|llave|(?:^|[^a-z])keys?\b|api_?key|correo|correio|e-?mail|\bmails?\b|@|관리|운영자|비밀\s*번호|암호|패스워드|(?:^|[^가-힣]|인증|접근|보안|비밀)키|메일|전자\s*우편/i;
const coreano = /[ck]orean|corei[ao]|korea|\/(?:ko|kr)\b|\bko\b/i;
assert(Array.isArray(VERSIONES) && VERSIONES.length, 'VERSIONES debe tener al menos una entrada');
for (const [n, entrada] of VERSIONES.entries()) {
  const { v, at, l } = entrada ?? {};
  assert(typeof v === 'string' && /^\d+\.\d+$/.test(v), 'VERSIONES[' + n + '].v debe ser número.número');
  const [a, b] = v.split('.').map(BigInt), numero = a + '.' + b;
  assert(!vistos.has(numero), 'Versión repetida: ' + v);
  vistos.add(numero);
  if (n) {
    const anterior = VERSIONES[n - 1].v, [x, y] = anterior.split('.').map(BigInt);
    assert(x > a || (x === a && y > b), anterior + ' debe ser mayor que ' + v);
  }
  // Date.parse acepta incluso el 30 de febrero y las 24:00.
  const ms = Date.parse(at);
  assert(typeof at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(at) &&
    Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 16) === at.slice(0, 16), v + ': at inválido, se espera una fecha UTC con Z');
  assert(ms <= Date.now() + 86400000, v + ': at está más de 24 h en el futuro');
  if (n) assert(ms < Date.parse(VERSIONES[n - 1].at), v + ': at debe ser anterior al de ' + VERSIONES[n - 1].v);
  assert(Array.isArray(l) && l.length, v + ': falta al menos un cambio');
  for (const [j, fila] of l.entries()) {
    const cambio = v + ', cambio ' + (j + 1);
    assert(Array.isArray(fila) && fila.length === 4, cambio + ': se esperan cuatro textos [es, en, pt, ko]');
    for (const [i, s] of fila.entries()) {
      const donde = cambio + ' (' + idiomas[i] + '): ';
      assert(typeof s === 'string' && s && s.trim() === s && !/\s{2}|[\t\r\n]/.test(s), donde + 'texto vacío o con espacios sobrantes');
      assert(fila.indexOf(s) === i, donde + 'texto repetido entre idiomas');
      assert.equal(/\p{Script=Hangul}/u.test(s), i === 3, donde + (i === 3 ? 'falta coreano' : 'hay letras coreanas'));
      assert(!privado.test(s), donde + 'menciona administración, contraseñas, claves o correo');
      if (i < 3) assert(!coreano.test(s), donde + 'menciona la versión coreana');
    }
  }
}

// Reservamos un nombre propio junto a src, incluso si hay otras pruebas en marcha.
const cwd = fileURLToPath(new URL('../', import.meta.url)), DIST = mkdtempSync(join(cwd, 'dist-versiones-'));
const leer = ruta => readFileSync(DIST + ruta, 'utf8');
const esc = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
try {
  execFileSync(process.execPath, ['build.mjs'], { cwd, env: { ...process.env, DIST: basename(DIST), TZ: 'Asia/Seoul' } });
  const mapa = leer('/sitemap.xml');
  for (const [i, idioma] of idiomas.entries()) {
    const inicio = '/' + idioma + '/', ruta = inicio + PAGES.versions[i] + '/', html = leer(ruta + 'index.html');
    assert.equal((html.match(/<h1\b/gi) || []).length, 1, ruta + ': debe haber un solo h1');
    assert.equal(mapa.includes('<loc>' + SITE + ruta + '</loc>'), idioma !== 'ko', ruta + ': presencia incorrecta en sitemap.xml');
    const nombre = v => strings(idioma).verN.replace('{v}', v);
    const fecha = new Intl.DateTimeFormat(LOCALE[idioma], { timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const bloques = html.match(/<h2\b[^>]*>[^]*?<\/ul>/g) || [];
    assert.equal(bloques.length, VERSIONES.length, ruta + ': cantidad de versiones incorrecta');
    for (const [n, { v, at, l }] of VERSIONES.entries()) {
      const bloque = bloques[n], donde = ruta + ' ' + v;
      assert.equal(bloque.match(/<h2\b[^>]*>([^<]*)/)?.[1].trim(), nombre(v), donde + ': título u orden incorrecto');
      assert.equal(bloque.match(/<time\b[^>]*>([^<]*)<\/time>/)?.[1], fecha.format(new Date(at)), donde + ': fecha u hora argentina incorrecta');
      assert.deepEqual([...bloque.matchAll(/<li>([^]*?)<\/li>/g)].map(m => m[1]), l.map(f => esc(f[i])), donde + ': cambios incorrectos');
    }
    for (const pagina of [inicio, inicio + 'formosa/', ruta]) {
      const pie = leer(pagina + 'index.html').match(/<footer\b[^>]*>([^]*?)<\/footer>/)?.[1] || '';
      const enlace = [...pie.matchAll(/<a\b[^>]* href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].find(m => m[1] === ruta);
      const ultima = nombre(VERSIONES[0].v);
      assert(enlace?.[2].startsWith(ultima + ' '), pagina + ': falta el enlace del pie a ' + ruta + ' con ' + ultima);
    }
  }
} finally {
  await rm(DIST, { recursive: true, force: true });
}
console.log('Versiones y páginas en cuatro idiomas: OK');
