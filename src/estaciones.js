import { MEDIDORES } from '../config/medidores.js';
import catalog from '../config/estaciones.json' with { type: 'json' };
import { get } from './collect.js';
import { markers, tables } from './mapas.js';

const H = 36e5, DAY = 24 * H, ids = {}, query = {};
for (const [key, , , , , , , , extra] of catalog.l) {
  const [src, id] = key.split(':');
  (ids[src] ??= new Set()).add(id);
  if (src === 'sgb') query[id] = extra.q;
}
const satIds = [...ids.sat], batches = Math.max(1, Math.round(satIds.length / 60));
export const groups = Array.from({ length: batches }, (_, i) => new Set(satIds.slice(i * satIds.length / batches, (i + 1) * satIds.length / batches)));
const valid = (t, now) => t >= now - 7 * DAY && t <= +now + H;
const round = x => Math.round(x * 1000) / 1000;
const jump = change => Math.abs(change) > 8;
const number = x => typeof x === 'number' || typeof x === 'string' && /^[+-]?\d+(?:\.\d+)?$/.test(x) ? +x : NaN;
function check(n, expected) {
  if (!n || n * 2 < expected) throw Error('Formato incompleto');
}
function merge(row, now, changes, source) {
  const v = {};
  for (const id in row.v) {
    let a = row.v[id];
    if (jump(a[2])) {
      if (source === 'sat' || source === 'ideam') continue;
    }
    if (valid(a[1], now)) v[id] = source === 'sgb' && a.length === 4 ? [...a, null] : a;
    else if (source === 'sgb' && (a[3] || a[4] != null)) v[id] = [null, null, null, a[3], a[4] ?? null];
  }
  for (const id in changes) if (!v[id]?.[1] || changes[id][1] >= v[id][1]) v[id] = changes[id];
  return { at: now.toISOString(), v };
}
// El último y el dato más próximo al mismo horario del día anterior, aunque lleguen desordenados.
function series(now, wanted, source) {
  const all = new Map(), end = +now + H, start = now - 7 * DAY, tolerance = source === 'ina' ? 6 : 3;
  return {
    add(id, t, m) {
      if (!(t >= start && t <= end && Math.abs(m) <= 60)) return;
      let a = all.get(id);
      if (!a) {
        if (wanted ? !wanted.has(id) : !/^\d+$/.test(id)) return;
        all.set(id, a = []);
      }
      a.push(t, m);
    },
    values() {
      const v = {};
      for (const [id, a] of all) {
        let last = 0, diff = tolerance * H, change = null;
        for (let i = 2; i < a.length; i += 2) if (a[i] > a[last]) last = i;
        for (let i = 0; i < a.length; i += 2) {
          const d = Math.abs(a[last] - DAY - a[i]);
          if (d <= diff) { diff = d; change = a[last + 1] - a[i + 1]; }
        }
        if (jump(change)) {
          if (source !== 'ina') continue; // los oficiales se muestran como vienen; la página pide confirmarlos
        }
        v[id] = [round(a[last + 1]), a[last], change == null ? null : round(change), null];
      }
      return v;
    },
    muestras: id => { const a = all.get(id) || []; return a.flatMap((t, i) => i % 2 ? [] : [[round(a[i + 1]), t]]).sort((x, y) => x[1] - y[1]); }
  };
}
// todas: { id: null } de los medidores de los que se quieren todas las mediciones; vuelven ahí.
export function parseIna(csv, now, sat = false, wanted, todas) {
  const a = series(now, wanted, sat ? 'sat' : 'ina'), times = new Map();
  const lines = csv.trim().split('\n'), head = lines[0].trim().split(',');
  const id = head.indexOf('series_id'), t = head.indexOf('timestart'), m = head.indexOf('valor');
  if (Math.min(id, t, m) < 0) throw Error('CSV desconocido');
  let good = 0;
  // SAT repite el mismo instante en decenas de series. No separar las columnas de texto.
  const fast = id === 2 && t === 3 && m === head.length - 1;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    let key, stamp, raw;
    if (fast) {
      const start = line.indexOf(',', line.indexOf(',') + 1) + 1;
      const sep = line.indexOf(',', start), stop = line.indexOf(',', sep + 1), last = line.lastIndexOf(',');
      if (!start || sep < start || stop <= sep || last < stop) continue;
      key = line.slice(start, sep); stamp = line.slice(sep + 1, stop); raw = line.slice(last + 1);
    } else {
      const cols = line.split(',');
      key = cols[id]; stamp = cols[t]; raw = cols[m];
    }
    if (!key || !stamp || !raw) continue;
    let time = times.get(stamp);
    if (time === undefined) {
      time = Date.parse(stamp.endsWith('Z') || /[+-]\d\d:?\d\d$/.test(stamp) ? stamp : stamp + 'Z');
      times.set(stamp, time);
    }
    const value = number(raw.endsWith('\r') ? raw.slice(0, -1) : raw);
    if (Number.isFinite(time) && Number.isFinite(value)) good++;
    a.add(key, time, value);
  }
  check(good, lines.length - 1);
  for (const id in todas) todas[id] = a.muestras(id);
  return a.values();
}
export async function ina(io, row, batch) {
  const now = io.now(), sat = batch != null, wanted = sat ? groups[batch] : ids.ina;
  const url = 'https://alerta.ina.gob.ar/a5/obs/puntual/observaciones?format=csv&series_id=' + [...wanted].join() +
    '&timestart=' + new Date(now - (sat ? 36 : 96) * H).toISOString() + '&timeend=' + now.toISOString();
  const muestras = sat ? undefined : Object.fromEntries(MEDIDORES.filter(m => m.horas).map(m => [m.id.slice(4), null]));
  const v = parseIna(await get(io, url, 'text', 25000), now, sat, wanted, muestras);
  check(Object.keys(v).length, wanted.size);
  return { ...merge(row, now, v, sat ? 'sat' : 'ina'), ...muestras && { muestras } }; // muestras no se guarda: la usa linea.js
}
export function parseIdeam(list, now, wanted) {
  const a = series(now, wanted, 'ideam');
  let good = 0;
  for (const x of list) {
    const t = Date.parse(x.f + '-05:00'), m = number(x.v); // mt, promedio diario
    if (!/^\d+$/.test(x.codigoestacion) || !Number.isFinite(t) || !Number.isFinite(m)) continue;
    good++;
    a.add(x.codigoestacion, t, m);
  }
  check(good, list.length);
  return a.values();
}
export async function ideam(io, row) {
  const now = io.now(), since = new Date(now - 4 * DAY - 5 * H).toISOString().slice(0, 19);
  const url = 'https://www.datos.gov.co/resource/bdmn-sqnh.json?$select=codigoestacion,date_trunc_ymd(fechaobservacion) as d,avg(valorobservado) as v,max(fechaobservacion) as f' +
    "&$where=fechaobservacion > '" + since + "'&$group=codigoestacion,d&$limit=2000";
  const v = parseIdeam(await get(io, url, 'json'), now, ids.ideam);
  check(Object.keys(v).length, ids.ideam.size);
  return { ...merge(row, now, v, 'ideam'), day: true };
}
const root = 'https://sace.sgb.gov.br/niveis/';
const colors = { '#00ff33': 'N', '#ffff00': 'T', '#ff9933': 'A', '#ff6600': 'A', '#cc0000': 'E' };
export function parseMap(html) {
  const states = {};
  for (const { id, color } of markers(html)) states[id] = colors[color.toLowerCase()] ?? null;
  return states;
}
export async function map(io, row) {
  const states = parseMap(await get(io, root + 'estacoes_mapa.php?bacia=brasil'));
  const now = io.now(), read = +now, out = merge(row, now, {}, 'sgb');
  let n = 0;
  for (const id of ids.sgb) {
    const a = out.v[id];
    if (states[id] !== undefined) {
      out.v[id] = [a?.[0] ?? null, a?.[1] ?? null, a?.[2] ?? null, states[id], read];
      n++;
    } else if (a?.[4] != null && read - a[4] > DAY) {
      out.v[id] = [a[0], a[1], a[2], null, null];
    }
  }
  check(n, ids.sgb.size);
  return out;
}
// El informe no especifica huso. Se usa UTC-3, como en Paraguay.
function local(date, hour = '00:00') {
  const [d, m, y] = date.split('/');
  return Date.parse(y + '-' + m + '-' + d + 'T' + hour + '-03:00');
}
export function parseReport(html, now) {
  const cm = />\s*([+-]?\d+(?:[.,]\d+)?)\s+Cota \(cm\)/i.exec(html);
  const date = /Última medição:\s*<b>(\d\d\/\d\d\/\d{4}) (\d\d:\d\d)/i.exec(html);
  if (!cm || !date) throw Error('Informe sin nivel');
  // «1.313» son 1313 cm: el punto separa los miles.
  const t = local(date[1], date[2]), m = +cm[1].replace(/\.(?=\d{3}(?!\d))/g, '').replace(',', '.') / 100;
  return valid(t, now) && Math.abs(m) <= 60 ? [round(m), t] : null;
}
export async function reports(io, row, r) {
  const now = io.now(), out = merge(row, now, {}, 'sgb'), minute = Math.floor(now / 60000);
  const normal = id => row.v?.[id]?.[3] === 'N';
  const todo = [...ids.sgb].filter(id => minute - (r[id] || 0) >= (normal(id) ? 720 : 60))
    .sort((a, b) => normal(a) - normal(b) || (r[a] || 0) - (r[b] || 0)).slice(0, 8);
  let good = 0;
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(async id => {
    r[id] = minute; // También rotan las estaciones sin datos.
    try {
      const a = parseReport(await get(io, root + 'relatorio.php?apenas_grafico=sim&' + query[id]), now);
      const old = out.v[id];
      if (a && a[1] >= (old?.[1] || 0)) out.v[id] = [...a, null, old?.[3] ?? null, old?.[4] ?? null];
      good++;
    } catch { /* conservar la lectura de esta estación */ }
  }));
  if (todo.length) check(good, todo.length);
  else out.at = row.at;
  return out;
}
export function parseSia(html, now, previous = {}, expected = 0) {
  const v = {};
  let good = 0, total = 0;
  for (const { id, cells } of tables(html)) {
    total++;
    const [, , date, level, delta] = cells;
    const match = /^([+-]?\d+(?:[.,]\d+)?)\s*m(?:ts)?$/i.exec(level);
    if (!match || !/^\d\d\/\d\d\/\d{4}$/.test(date)) continue;
    const t = local(date), m = +match[1].replace(',', '.');
    good++;
    if (!valid(t, now) || Math.abs(m) > 60) continue;
    const old = previous[id], d = /^([+-]?\d+(?:[.,]\d+)?)\s*(cm|m|mts)$/i.exec(delta);
    // Las tablas actuales solo dan el día. No confundir la variación con la última corrida.
    const change = d ? round(+d[1].replace(',', '.') / (d[2] === 'cm' ? 100 : 1)) :
      old?.[1] === t - DAY ? round(m - old[0]) : old?.[1] === t && old[0] === m ? old[2] : null;
    v[id] = [m, t, change, null];
  }
  check(good, Math.max(expected, total));
  return v;
}
export async function sia(io, row) {
  const now = io.now(), v = {};
  await Promise.all(['convencional', 'automatica'].map(async type => {
    const html = await get(io, 'https://siaguapy.mades.gov.py/monitoreo-cuencas-y-acuiferos?tipo=' + type);
    // Contar también las filas bien formadas que solo tienen una fecha vieja.
    const data = parseSia(html, now, row.v, type === 'convencional' ? 31 : 14);
    for (const id in data) if (ids.sia.has(id)) v[id] = data[id];
  }));
  check(Object.keys(v).length, ids.sia.size);
  return merge(row, now, v);
}
