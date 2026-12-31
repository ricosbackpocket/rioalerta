// Junta todos los datos una vez y los guarda en .data/latest.json (para probar en la computadora).
import { rotation, run, emptyState } from './src/collect.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const io = { fetch, now: () => new Date() }, st = emptyState(); let seen = {};
const cpu = async (n, f) => { const c = process.cpuUsage(), t = Date.now(); await f(); const u = process.cpuUsage(c); console.log(n.padEnd(10), 'espera', Date.now() - t, 'ms · cpu', Math.round((u.user + u.system) / 1000), 'ms', st.errors[n] || ''); };
await cpu('levels', () => run('levels', io, st));
for (const n of ['dmh', 'ina', 'details', 'weather', 'dry', 'calc', 'gdacs', 'alertsWmo']) await cpu(n, () => run(n, io, st));
const read = {};
for (const n of ['news', 'news2', 'social']) for (const d of rotation(n, new Date())) await cpu(n, () => run(n, { fetch, now: () => d }, st, read));
for (let i = 0; i < 2; i++) await cpu('alertsSmn', async () => { seen = await run('alertsSmn', io, st, seen); });
console.log('parcial', st.partial, st.inaPart, '· alertas leídas', Object.keys(seen).length);
mkdirSync('.data', { recursive: true }); writeFileSync('.data/latest.json', JSON.stringify(st)); writeFileSync('.data/seen.json', JSON.stringify(seen));
