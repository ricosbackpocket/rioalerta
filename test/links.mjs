// node test/links.mjs — revisa que abran todas las fuentes cargadas a mano (de a 6, para no provocar rechazos).
import * as X from '../config/local.js';
import { readFileSync, readdirSync } from 'node:fs';
const u = new Set(), w = o => { if (typeof o === 'string') { if (/^https:/.test(o)) u.add(o); } else if (o && typeof o === 'object') Object.values(o).forEach(w); }; w({ ...X });
const dir = new URL('../dist/a/', import.meta.url), cfg = JSON.parse(readFileSync(new URL(readdirSync(dir).find(f => /^c-es/.test(f)), dir), 'utf8').replace(/^window.C=/, '')); for (const r of cfg.regions) if (r.page) u.add(r.page);
const l = [...u], out = []; await Promise.all(Array.from({ length: 6 }, async () => { while (l.length) { const x = l.shift(); try { const r = await fetch(x, { signal: AbortSignal.timeout(12000), headers: { 'user-agent': 'Mozilla/5.0' } }); out.push([r.status, x]); r.body?.cancel(); } catch (e) { out.push([e.cause?.code || e.name, x]); } } }));
console.log(`${out.length} enlaces, ${out.filter(r => r[0] === 200).length} abren`); out.filter(r => r[0] !== 200).forEach(r => console.log(' ', r[0], r[1]));
