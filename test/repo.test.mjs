import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { PAGES, strings } from '../config/i18n.js';
import { REPO } from '../config/paginas.js';

const textos = [
  ['es', 'Ver el código en GitHub', 'Código en GitHub'],
  ['en', 'See the code on GitHub', 'Code on GitHub'],
  ['pt', 'Ver o código no GitHub', 'Código no GitHub'],
  ['ko', 'GitHub에서 코드 보기', 'GitHub 코드'],
];
function enlace(html, texto, ruta) {
  const href = REPO.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const enlaces = [...html.matchAll(/<a\b([^>]*)>([^]*?)<\/a>/g)].filter(m => m[1].includes(` href="${href}"`));
  assert.equal(enlaces.length, REPO ? 1 : 0, ruta);
  if (!REPO) {
    assert(!html.includes(texto), ruta);
    return;
  }
  const [etiqueta, atributos, contenido] = enlaces[0];
  assert.equal(contenido, texto, ruta);
  assert.match(atributos, /\starget="_blank"/, ruta);
  assert.match(atributos, /\srel="noopener"/, ruta);
  return etiqueta;
}

const cwd = fileURLToPath(new URL('../', import.meta.url)), DIST = mkdtempSync(join(cwd, 'dist-repo-'));
const leer = ruta => readFileSync(DIST + ruta, 'utf8');
try {
  execFileSync(process.execPath, ['build.mjs'], { cwd, env: { ...process.env, DIST: basename(DIST) } });
  for (const [i, [idioma, repoT, repoF]] of textos.entries()) {
    const inicio = '/' + idioma + '/', ruta = inicio + PAGES.sources[i] + '/';
    for (const pagina of [inicio, inicio + 'formosa/']) {
      const pie = leer(pagina + 'index.html').match(/<footer\b[^>]*>([^]*?)<\/footer>/)?.[1];
      assert(pie, pagina);
      const link = enlace(pie, repoF, pagina);
      if (REPO) assert(pie.includes(` · ${link}</p>`), pagina);
    }
    const fuentes = leer(ruta + 'index.html'), t = strings(idioma);
    const sinJS = fuentes.match(/<div id="nojs"[^>]*>([^]*?)<\/div>/)?.[1];
    assert(sinJS, ruta);
    const link = enlace(sinJS, repoT, ruta);
    if (REPO) assert(sinJS.includes(`<p>${t.abEnd}</p><p>${link}</p><p><b>${t.abSafe}</b></p>`), ruta);

    const script = fuentes.match(/<script src="(\/a\/c-\w+\.\w+\.js)"/)?.[1], window = {};
    assert(script, ruta);
    runInNewContext(leer(script), { window });
    assert.equal(window.C.repo, REPO, ruta);
    assert.equal(window.C.t.repoT, repoT, ruta);
    assert.equal(window.C.t.repoF, repoF, ruta);
  }
} finally {
  await rm(DIST, { recursive: true, force: true });
}
console.log('Repositorio en el pie y en Fuentes en cuatro idiomas: OK');
