import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('el panel completa los huecos desde el primer registro hasta hoy en Corea, con un máximo de 14 días', () => {
  const html = readFileSync(new URL('../web/admin.html', import.meta.url), 'utf8');
  const codigo = html.match(/function drawVisitas\(filas\) \{[^]*?\n\}/)[0];
  const el = (tag, texto) => ({ texto, hijos: [], append(...nodos) { this.hijos.push(...nodos); },
    get childElementCount() { return this.hijos.length; } });
  let filas;
  const box = { replaceChildren(tabla) { filas = tabla.hijos[1].hijos; } };
  const draw = runInNewContext('Date.now = () => Date.UTC(2026, 11, 31, 15); ' + codigo + '; drawVisitas', { el, $: () => box });
  const registro = dia => ({ dia, pais: 'KR', personas: 1, veces: 1, nuevas: 0 });
  draw([registro('2026-12-30'), registro('2027-01-01')]);
  assert.deepEqual(filas.map(({ hijos }) => [hijos[0].texto, hijos[1].texto]), [['01-01', '1'], ['12-31', '0'], ['12-30', '1']]);
  draw([registro('2026-12-01')]);
  assert.equal(filas.length, 14);
});
