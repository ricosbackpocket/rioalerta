// node normals.mjs — se corre una sola vez: lluvia normal por mes (mm/día) de cada zona, NASA POWER.
import { writeFileSync, existsSync } from 'node:fs';
import { REGIONS } from './config/regions.js';
const old = existsSync('config/normals.js') ? (await import('./config/normals.js')).NORMALS : {}, out = { ...old }, q = REGIONS.filter(r => !old[r.slug]); let per = '';
const meses = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const valida = a => Array.isArray(a) && a.length === 12 && a.every(Number.isFinite);
if (q.length) {
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (q.length) {
      const r = q.shift();
      for (let k = 0; k < 2 && !out[r.slug]; k++) try {
        const j = await (await fetch(`https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=PRECTOTCORR&community=AG&longitude=${r.lon}&latitude=${r.lat}&format=JSON`, { signal: AbortSignal.timeout(15000) })).json();
        const a = meses.map(m => j.properties.parameter.PRECTOTCORR[m]);
        if (!valida(a)) continue;
        per = [j.header?.title, j.header?.range].join(' ').replace(/\s+/g, ' ').trim();
        out[r.slug] = a;
      } catch { /* reintento */ }
      if (!out[r.slug]) throw Error(`Sin datos válidos de NASA POWER para ${r.slug}`);
    }
  }));
  if (!Object.values(out).every(valida)) throw Error('Lluvia mensual inválida');
  writeFileSync('config/normals.js', `// Lluvia normal, mm por día, enero a diciembre. Fuente: NASA POWER, climatología (${per}).\nexport const NORMALS = ${JSON.stringify(out)};\n`);
}
console.log(Object.keys(out).length, 'de', REGIONS.length, '|', per);
