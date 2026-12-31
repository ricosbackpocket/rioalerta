// Solo se prueba la decisión: nunca se compila sobre una carpeta que no sea de compilación.
import test from 'node:test';
import assert from 'node:assert/strict';
import { salidaValida } from '../tools/salida.mjs';

test('la carpeta de salida es dist, una compilación anterior o una vacía', () => {
  assert.ok(salidaValida('dist', ['cualquiera'])); assert.ok(salidaValida('dist-est-a1B2', ['es', '_worker.js']));
  for (const n of ['dist', 'dist-0', 'agua-test-x1', 'nueva']) assert.ok(salidaValida(n, []), n);
  for (const n of ['src', 'config', 'distancia', 'dist2025', 'dist-viejo', 'web']) assert.ok(!salidaValida(n, ['fotos']), n);
  for (const n of ['src', 'dist2025']) assert.ok(!salidaValida(n, ['_worker.js']), n);
  for (const n of ['', '.', '..', '.git', '../dist', 'dist/../src', 'C:/Users', '/', 'dist\\..', 'dist/x']) assert.ok(!salidaValida(n, []), n);
});
