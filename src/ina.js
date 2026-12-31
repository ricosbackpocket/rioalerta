// Pronósticos del INA. El día del puerto empieza a las 03 UTC.
const ports = {
  312: { 1525: 'clorinda', 3127: 'formosa' },
  289: { 1540: 'corrientes', 3523: 'resistencia', 3524: 'goya', 3526: 'reconquista', 3527: 'la-paz', 3408: 'parana', 1542: 'santa-fe', 3412: 'rosario' }
};
// 1: todos los días (río Paraguay); 2: hasta dos veces por semana (Paraná)
export const CON_INA = Object.fromEntries(Object.entries(ports).flatMap(([cal, o]) => Object.values(o).map(s => [s, cal === '312' ? 1 : 2])));
export const dia = t => new Date(t - 108e5).toISOString().slice(0, 10);
export const vigente = (fc, today) => Array.isArray(fc?.pts) && fc.pts.some(p => p?.[0] >= today);
function time(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(s)) return NaN;
  const date = s.slice(0, 10), t = Date.parse(date);
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== date || s.slice(11, 13) > '23') return NaN;
  return Date.parse(/[Z+-]/.test(s.slice(10)) ? s : s + 'Z');
}
function points(rows) {
  const days = new Map();
  for (const p of rows) {
    const q = p?.qualifier, i = q === 'main' || q === 'medio' ? 1 : q === 'inferior' ? 2 : q === 'superior' ? 3 : 0;
    if (!i) continue;
    const t = time(p.timestart);
    if (!Number.isFinite(t) || !Number.isFinite(p.valor)) return;
    const d = dia(t), row = days.get(d) || [d];
    if (row[i] !== undefined && row[i] !== p.valor) return;
    row[i] = p.valor;
    days.set(d, row);
  }
  const pts = [...days.values()].sort((a, b) => a[0] < b[0] ? -1 : 1);
  if (pts.length && pts.every(([, v, lo, hi]) => Math.abs(v) < 60 && lo <= v && v <= hi)) return pts;
}
export function parseRun(j, cal, now) {
  const t = time(j?.forecast_date);
  if (!Number.isFinite(t) || t > +now + 864e5 || (j.cal_id != null && j.cal_id !== cal) || !Array.isArray(j.series)) throw Error('INA: corrida inválida');
  const out = {}, at = new Date(t).toISOString(), kind = cal === 312 ? 'diario' : 'semanal';
  for (const s of j.series) {
    const slug = ports[cal][s?.series_id];
    if (typeof slug !== 'string' || !Array.isArray(s.pronosticos)) continue;
    // El día en que sale trae el nivel de partida, no un pronóstico.
    const pts = points(s.pronosticos)?.filter(p => p[0] > dia(t));
    if (pts?.length) out[slug] = { kind, at, pts, src: 'ina' };
  }
  if (!Object.keys(out).length) throw Error('INA: sin series válidas');
  return out;
}
