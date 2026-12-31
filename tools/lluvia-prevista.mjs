// Lluvia que Open-Meteo preveía de 1 a 6 días antes, por día argentino, para probar la fórmula con lo que se sabía entonces.
// node tools/lluvia-prevista.mjs <carpeta de salida> [desde: 2026-01-01] → un archivo por lugar: { "2024-02-01": [caída, 1 día antes, ..., 6 días antes], ... }
// Va de lo más nuevo a lo más viejo y guarda cada tramo: si se corta, sigue donde quedó. El servicio tarda: un año son unos 30 minutos.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { BY_SLUG } from '../config/regions.js';
import { FORMULA } from '../config/formula.js';
const out = process.argv[2], V = Array.from({ length: 7 }, (_, k) => k ? 'precipitation_previous_day' + k : 'precipitation'), INI = process.argv[3] || '2026-01-01', fin = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10); mkdirSync(out, { recursive: true });
const mas = (d, k) => new Date(Date.parse(d) + k * 864e5).toISOString().slice(0, 10), leer = s => existsSync(`${out}/${s}.json`) ? JSON.parse(readFileSync(`${out}/${s}.json`, 'utf8')) : {};
// De a uno y con pausa. Si el servicio pide esperar (429), se espera un minuto.
async function pedir(u) {
  for (let k = 0; k < 30; k++) {
    await new Promise(r => setTimeout(r, k ? 60000 : 1500)); const r = await fetch(u); if (r.ok) return r.json(); const x = (await r.text()).slice(0, 200); if (r.status !== 429) throw Error(x); console.log('a esperar:', x);
  }
  throw Error('el servicio sigue pidiendo esperar');
}
const lugares = [...new Set(Object.values(FORMULA).flatMap(f => f.ll))];
for (let b = fin; b >= INI; b = mas(b, -92)) for (const s of lugares) {
  const o = leer(s), a = [mas(b, -91), INI].sort()[1], { lat, lon } = BY_SLUG[s], t0 = Date.now(), q = {}; if (o[a] && o[b]) continue;
  const j = await pedir(`https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=${V.join()}&timezone=America%2FArgentina%2FBuenos_Aires&start_date=${a}&end_date=${b}`);
  j.hourly.time.forEach((t, i) => { const d = q[t.slice(0, 10)] ??= V.map(() => [0, 0]); V.forEach((v, k) => { const x = j.hourly[v][i]; if (Number.isFinite(x)) { d[k][0] += x; d[k][1]++; } }); });
  for (const [d, x] of Object.entries(q)) o[d] = x.map(x => x[1] === 24 ? Math.round(x[0] * 10) / 10 : null);
  writeFileSync(`${out}/${s}.json`, JSON.stringify(o)); console.log(a, b, s, Math.round((Date.now() - t0) / 1000) + ' s');
}
console.log('listo');
