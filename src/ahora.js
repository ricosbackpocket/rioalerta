import { BY_SLUG } from '../config/regions.js';
import { levelText, when, day, num, short } from './telegram.js';

const H = 36e5, DAY = 24 * H, VIALIDAD = 'https://www.argentina.gob.ar/transporte/vialidad-nacional/estado-de-rutas', SHN = 'https://www.hidro.gov.ar/oceanografia/';
const list = x => Array.isArray(x) ? x : [];
const time = s => typeof s === 'string' ? Date.parse(s.length === 10 ? s + 'T12:00:00-03:00' : s) : Number.isFinite(s) ? +new Date(s) : NaN;
const checked = (D, key, now, hours) => !D.errors?.[key] && now - time(D.checked?.[key]) < hours * H;

function river(r, D, now) {
  const gauge = r.ref || r.slug, lv = D.regions?.[gauge]?.lv, at = time(lv?.at);
  if (!BY_SLUG[gauge]?.river || !Number.isFinite(lv?.v) || !Number.isFinite(at)) return '🌊 No hay medición del río en esta zona.';
  let line = '🌊 ' + (r.ref ? r.name + ', referencia: ' : '') + levelText(BY_SLUG[gauge], lv);
  if (Number.isFinite(lv.d24)) {
    const cm = Math.abs(lv.d24) * 100;
    line += cm < 1 ? ' Sin cambios en 24 horas.' : ` ${lv.d24 > 0 ? 'Subió' : 'Bajó'} ${num(cm, 0)} cm en 24 horas.`;
  }
  if (now - at > (lv.src === 'dmh' ? 48 : 12) * H) line += ' Es el último dato que encontramos.';
  return line;
}

// Hacia dónde va el río: el pronóstico oficial del INA y, donde no hay, nuestra cuenta, dicha como tal.
// El de la DMH es un boletín en PDF a 7 días: se dice el valor del último día, con su margen, y se enlaza mientras le queden días. En estas ciudades del Paraguay sirve además el de un puerto argentino a menos de 10 km.
const NEAR = { alberdi: 'formosa', asuncion: 'clorinda', encarnacion: 'posadas' };
function dmhPdf(r, D, now) {
  const p = r.dmh && r.cc === 'PY' && r.river === 'Paraguay' && D.dmhfc, hace = (time(new Date(now - 3 * H).toISOString().slice(0, 10)) - time(p?.em)) / DAY;
  if (!(hace >= 0 && hace <= 7 && /^https:/.test(p.u))) return [];
  const [d, v, lo, hi] = list(p.v?.[r.slug]).at(-1) || [];
  if ([v, lo, hi].every(Number.isFinite) && time(d) > now) return [`📄 Pronóstico oficial de la DMH: ${num(v, 2)} m el ${day(d)} (entre ${num(lo, 2)} y ${num(hi, 2)}). Emitido el ${when(time(p.em)).slice(0, 5)}. Día por día: ${p.u}`];
  return [`📄 Boletín de la DMH con el pronóstico oficial del río Paraguay, día por día. Emitido el ${when(time(p.em)).slice(0, 5)}, llega hasta el ${when(time(p.em) + 7 * DAY).slice(0, 5)}: ${p.u}`];
}
// Represa Salto Grande: lo que anuncia para el Uruguay medio y bajo, mientras el comunicado esté vigente.
function represa(r, D, now) {
  const p = r.cc === 'AR' && r.river === 'Uruguay' && D.sg; if (!p || !(time(p.hasta) > now) || !/^https:/.test(p.u)) return [];
  const c = Number.isFinite(p.concordia) && `el río no pasaría de ${num(p.concordia, 2)} m en Concordia`, [a, b] = list(p.q), mil = v => num(v, 0).replace(/\B(?=(\d{3})+$)/g, '.'), q = Number.isFinite(b) && `la represa soltaría un caudal medio diario de ${a == null ? 'hasta' : a === b ? 'unos' : `entre ${mil(a)} y`} ${mil(b)} m³/s`;
  return c || q ? [`📄 Represa Salto Grande, hasta el ${when(p.hasta)}: ${[c, q].filter(Boolean).join('; ')}. Comunicado del ${when(time(p.at)).slice(0, 5)}: ${p.u}`] : [];
}
const forecasts = (r, D, now) => [...dmhPdf(r, D, now), ...(NEAR[r.slug] ? forecast(r, D, now, NEAR[r.slug]) : []), ...forecast(r, D, now), ...represa(r, D, now)];
function forecast(r, D, now, near) {
  const slug = near || r.ref || r.slug, g = BY_SLUG[slug], R = D.regions?.[slug], v = R?.lv?.v, today = new Date(now - 3 * H).toISOString().slice(0, 10);
  // Donde mandan la marea y el viento no hay cuenta: se dice siempre, aunque falte la medición.
  if (g.marea) return [`📈 Acá el nivel cambia con la marea y el viento (sudestada): no hacemos estimación. Pronóstico oficial de marea: ${SHN}pronostico.asp Avisos de crecida: ${SHN}AACRIOPLA.asp`];
  if (!Number.isFinite(v) || !(now - time(R.lv.at) <= 3 * DAY)) return [];
  const next = l => list(l).filter(p => Array.isArray(p) && p[0] > today && Number.isFinite(time(p[0])) && p.length > 3 && p.slice(1, 4).every(Number.isFinite)), m = x => num(x, 2) + ' m';
  // Un pronóstico que dejó de renovarse no se muestra; nuestra cuenta pide además una medición de menos de 36 horas (72 donde hay una por día).
  const ina = now - time(R.fc?.at) <= (R.fc?.kind === 'semanal' ? 10 : 4) * DAY ? next(R.fc.pts) : [], own = now - time(R.cal?.d) <= 3 * DAY && now - time(R.lv.at) <= (R.lv.day ? 72 : 36) * H ? next(R.tr) : [], last = own.at(-1);
  if (!ina.length && !last) return [];
  const top = ina.reduce((a, p) => p[1] > a[1] ? p : a, ina[0]), end = ina.at(-1), pick = R.fc?.kind === 'semanal' ? ina[0] : top;
  const says = !ina.length ? `${m(last[1])} el ${day(last[0])} (entre ${num(last[2], 2)} y ${num(last[3], 2)})`
    : R.fc.kind === 'semanal' ? ina.slice(0, 2).map(p => `${m(p[1])} el ${day(p[0])}`).join(' y ')
    : top[1] > v ? `hasta ${m(top[1])} el ${day(top[0])}` : `${m(end[1])} el ${day(end[0])}`;
  const from = ina.length ? ` Emitido ${when(R.fc.at).slice(0, 5)}.${v > pick[3] ? ' El río ya está por encima de lo previsto.' : ''}` : '';
  if (near) return [`📈 Puerto argentino cercano, ${g.gaugeName || g.name}: ${m(v)} (${when(R.lv.at)}); ${ina.length ? 'pronóstico del INA' : 'nuestra estimación, no oficial'}: ${says}.${from} Cada puerto tiene su propia escala.`];
  return [`📈 ${ina.length ? 'Pronóstico del INA' : 'Nuestra estimación, no oficial'}${r.ref || NEAR[r.slug] || g.gaugeName ? ' en ' + (g.gaugeName || g.name) : ''}: ${says}.${from}${Number.isFinite(R.lv.e) ? ` Nivel de evacuación: ${m(R.lv.e)}.` : ''}`];
}

const colors = ['🟡 Alerta amarilla', '🟠 Alerta NARANJA', '🔴 Alerta ROJA'];

export function vigentes(slug, D, now) {
  return reviewAlerts(slug, D, now).lines;
}

function reviewAlerts(slug, D, now) {
  const groups = new Map();
  let unreadable = false;
  for (const a of list(D?.alerts)) {
    if (!a || typeof a !== 'object' || !Array.isArray(a.regs)) {
      unreadable = true;
      continue;
    }
    if (a.sev === 'Minor' || !a.regs.includes(slug)) continue;
    const on = time(a.on), ex = time(a.ex);
    if (!Number.isFinite(on) || !Number.isFinite(ex) || on > ex) {
      unreadable = true;
      continue;
    }
    if (ex <= now) continue;
    const src = a.src || (BY_SLUG[slug]?.cc === 'PY' ? 'DMH vía OMM' : 'SMN');
    const ev = a.ev || 'aviso oficial', key = JSON.stringify([src, ev, a.sev]);
    const rank = a.sev === 'Extreme' ? 2 : a.sev === 'Severe' ? 1 : 0;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ src, ev, rank, on, ex });
  }
  const periods = [];
  for (const group of groups.values()) {
    let last;
    for (const a of group.sort((a, b) => a.on - b.on)) {
      // Algunos períodos terminan en :59 sin segundos.
      if (last && a.on <= last.ex + 60000) last.ex = Math.max(last.ex, a.ex);
      else { periods.push(a); last = a; }
    }
  }
  periods.sort((a, b) => b.rank - a.rank || a.on - b.on);
  const lines = periods.slice(0, 3).map(a =>
    `${colors[a.rank]} (${short(a.src, 18)}): ${short(a.ev, 48)}. Desde ${when(a.on)} hasta ${when(a.ex)}.`);
  const more = periods.length - 3;
  if (more > 0) lines.push(`Hay ${more} ${more === 1 ? 'alerta' : 'alertas'} más.`);
  return { lines, unreadable };
}

function noAlerts(py, D, now) {
  const key = py ? 'alertsWmo' : 'alertsSmn';
  if (!Array.isArray(D.alerts) || D.miss?.[key] || !checked(D, key, now, py ? 2 : 1))
    return `⚠️ No pudimos revisar las alertas oficiales; mirá la página del ${py ? 'DMH' : 'SMN'}.`;
  return `${py ? 'ℹ️' : '✅'} No encontramos alertas oficiales. ${py ? 'DMH vía OMM' : 'SMN'}, revisado ${when(D.checked[key])}.`;
}

function rain(wx, now) {
  const missing = '⚠️ No hay pronóstico de lluvia actualizado.';
  if (!(now - time(wx?.at) <= 6 * H)) return missing;
  const days = [];
  let dry = true;
  for (let i = 0; i < 3; i++) {
    const date = new Date(now - 3 * H + i * DAY).toISOString().slice(0, 10);
    const mm = list(wx.days).find(d => d?.[0] === date)?.[1];
    if (!Number.isFinite(mm)) return missing;
    if (mm >= 1) dry = false;
    days.push(`${i ? day(date) : 'hoy'} ${num(mm, 0)} mm`);
  }
  return (dry ? '🌤 Casi sin lluvia prevista por 3 días' : '🌧 Lluvia prevista: ' + days.join(', ')) +
    `. Open-Meteo, ${when(wx.at)}.`;
}

// Una noticia de las últimas 24 horas que diga qué pasa: primero las que nombran la zona, después las de la provincia y, si no hay, cualquiera de la zona.
const FACTS = ['evacuacion', 'nivel', 'defensa', 'ruta', 'lluvia'];
function latest(r, D, now) {
  const mine = list(D.news).filter(x => typeof x?.t === 'string' && list(x.regs).includes(r.slug) && now >= time(x.at) && now - time(x.at) < DAY).sort((a, b) => time(b.at) - time(a.at));
  const facts = mine.filter(x => list(x.tags).some(k => FACTS.includes(k))), x = facts.find(x => x.regs.length <= 3 && x.t.includes(r.name)) || facts[0] || mine[0];
  return x ? [`📰 ${short(x.t, 140)} (${short(String(x.by), 30)}, ${when(x.at)}) ${x.u}`] : [];
}

// Un puente cerrado o agua en la calzada no es una ruta cortada entera.
const roadIs = x => x.s === 'cut' ? x.b ? 'con un puente cerrado' : 'cortada' : x.s === 'water' ? 'con agua o daños por el agua' : 'con restricciones';
const OLD = ' El dato es viejo: averiguá antes de viajar.';
function roads(r, D, now) {
  const data = D.roads, p = data?.provs?.[r.prov], py = r.cc === 'PY';
  const cuts = [], partial = [], lost = [];
  let unknown = false;
  for (const x of list(data?.list)) {
    if (!list(x?.regs).includes(r.slug)) {
      if (!x) unknown = true; else if (x.p === r.prov && x.z) lost.push(x);
      continue;
    }
    if (x.s === 'cut') cuts.push(x);
    else partial.push(x);
  }
  const nearby = cuts.length ? cuts : partial;
  if (nearby.length) {
    const icon = cuts.length ? '⛔' : '⚠️';
    const lines = nearby.slice(0, 2).map(x => {
      const place = py ? ` (${short(x.p || 'Formosa', 18)}, Argentina)` : '';
      const at = time(x.up ?? data.provs?.[x.p]?.up);
      return `${icon} Ruta nacional ${short(String(x.r ?? 's/n'), 8)} ${roadIs(x)}: ${short(x.t || 'tramo sin precisar', 64)}${place}. Vialidad Nacional, ${Number.isFinite(at) ? when(at) : 'sin horario'}.${now - at > 3 * DAY ? OLD : ''}`;
    });
    const more = nearby.length - 2;
    if (more > 0) lines.push(cuts.length
      ? `Hay ${more} ${more === 1 ? 'corte' : 'cortes'} más cerca.`
      : `Hay ${more} ${more === 1 ? 'tramo' : 'tramos'} más con restricciones.`);
    return lines;
  }
  if (py) return [];
  // Vialidad informa todas las provincias, pero leemos solo las del Litoral.
  if (!p && Object.keys(data?.provs || {}).length) return [`ℹ️ No seguimos las rutas de ${r.prov}. Miralas en Vialidad Nacional: ${VIALIDAD}`];
  // roadsOf y rdClear de web/app.js. Un tramo sin ubicar puede afectar la zona.
  if (Array.isArray(data?.list) && now - time(data.at) <= 2 * DAY && p?.n && checked(D, 'roads', now, 4) && Number.isFinite(time(p.up)) && !p.x && !unknown) {
    const x = lost.find(x => x.s === 'cut') || lost[0], old = now - time(p.up) > 3 * DAY;
    if (old && x?.s !== 'cut') return [`⚠️ Vialidad Nacional no actualiza las rutas de ${r.prov} desde el ${when(p.up).slice(0, 5)}. Averiguá antes de viajar.`];
    if (!x) return [`✅ Sin cortes informados en rutas nacionales cercanas. Vialidad Nacional, ${when(p.up)}.`];
    return [`⚠️ En ${r.prov}, ruta nacional ${short(String(x.r ?? 's/n'), 8)} ${roadIs(x)}: ${short(x.t || 'tramo sin precisar', 64)}. No sabemos a qué distancia está. Vialidad Nacional, ${when(x.up ?? p.up)}.${now - time(x.up ?? p.up) > 3 * DAY ? OLD : ''}`];
  }
  return ['⚠️ No pudimos confirmar el estado de las rutas nacionales.'];
}

export function ahora(slug, D, now) {
  const r = BY_SLUG[slug];
  if (!r?.name) return [];
  D ??= {};
  const { lines: alerts, unreadable } = reviewAlerts(slug, D, now), py = r.cc === 'PY';
  if (unreadable || py && D.miss?.dmhCap) alerts.push(`⚠️ No pudimos revisar todas las alertas oficiales; mirá la página del ${py ? 'DMH' : 'SMN'}.`);
  else if (!alerts.length) alerts.push(noAlerts(py, D, now));
  return ['📍 ' + r.name, river(r, D, now), ...forecasts(r, D, now), ...alerts, rain(D.regions?.[slug]?.wx, now), ...roads(r, D, now), ...latest(r, D, now)];
}
