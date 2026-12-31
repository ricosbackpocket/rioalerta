// Los textos de "Zonas cercanas" (near130, near300, near0) dicen distancias: acá se comprueba que la regla las cumpla en todas las zonas.
import assert from 'node:assert/strict';
import { REGIONS, BY_SLUG, nearby, km } from '../config/regions.js';
import { strings } from '../config/i18n.js';

for (const r of REGIONS) {
  const l = nearby(r), near = l.filter(o => o.rel === 'near'), close = REGIONS.filter(o => o !== r && km(r, o) <= 130);
  assert.ok(l.length <= 6 && !l.some(o => o.slug === r.slug), r.slug);
  for (const o of l) assert.equal(o.km, km(r, BY_SLUG[o.slug]), r.slug + ' ' + o.slug);
  if (near.some(o => o.km > 130)) {
    assert.equal(close.length, 0, r.slug + ': hay una zona a menos de 130 km y no se muestra');
    assert.ok(near.every(o => o.km <= 300 && BY_SLUG[o.slug].cc === r.cc), r.slug);
  }
  if (!l.length) assert.equal(close.length, 0, r.slug);
  assert.deepEqual(near.map(o => o.km), near.map(o => o.km).sort((a, b) => a - b), r.slug + ': de la más próxima a la más lejana');
}
for (const L of ['es', 'en', 'pt', 'ko']) {
  const t = strings(L);
  for (const k of ['near130', 'near300', 'near0']) assert.match(t[k], /130 ?km/, L + ' ' + k);
  assert.match(t.near300, /300 ?km/); for (const k of ['oldSay', 'oldN']) assert.match(t[k], /\{[an]\}/, L + ' ' + k);
}
console.log('zonas cercanas: bien');
