// Un número de emergencia sin confirmar no se ofrece en ninguna página: ni como botón, ni en los datos con los que se arma lo que se comparte.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PHONES } from '../config/local.js';
import { REGIONS } from '../config/regions.js';

const falta = Object.entries(PHONES).flatMap(([cc, l]) => l.filter(p => p.check).map(p => ({ cc, n: p.n })));
for (const [cc, l] of Object.entries(PHONES)) { assert.ok(l.some(p => !p.check), cc + ': sin ningún teléfono confirmado'); assert.ok(!l[0].check, cc + ': el primero tiene que estar confirmado'); }
const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter(f => f.isFile() && /\.(html|js)$/.test(f.name)).map(f => join(f.parentPath ?? f.path, f.name));
assert.ok(files.length > 1000, 'falta compilar: node build.mjs');
let paginas = 0;
for (const { cc, n } of falta) {
  const slugs = REGIONS.filter(r => r.cc === cc).map(r => r.slug), re = new RegExp(`tel:${n}(?!\\d)|["']?n["']?:["']${n}["']`);
  for (const f of files) { if (f.endsWith('.html') && !slugs.some(s => f.includes(s)) && !/[\\/]\w\w[\\/]index\.html$/.test(f)) continue; paginas++; assert.ok(!re.test(readFileSync(f, 'utf8')), `${f}: ofrece el ${n} (${cc}), sin confirmar`); }
}
console.log(`teléfonos: ${falta.length} sin confirmar, ${paginas} archivos revisados, bien`);
