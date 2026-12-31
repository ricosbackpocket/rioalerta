// Línea de tiempo del mapa: qué hora es cada paso, qué imagen del satélite corresponde y qué altura tenía o tendría el río. Sin pantalla ni red.
{
const H = 36e5, DIA = 24 * H, LOCAL = -3 * H; // la Argentina y el Paraguay están todo el año en UTC−3
const num = v => typeof v === 'number' && Number.isFinite(v) && v > -10 && v < 30, r2 = v => Math.round(v * 100) / 100;
const mediodia = d => Date.parse(d + 'T12:00:00-03:00'), fechaDe = t => new Date(t + LOCAL).toISOString().slice(0, 10), horaDe = t => new Date(t + LOCAL).toISOString().slice(11, 16);

// Alturas conocidas, en orden. med: medición con su hora; dia: valor de todo el día (promedio del INA o la única medición de la DMH), puesto al mediodía.
// Las diferencias de 24, 48 y 72 horas que publica la fuente también son mediciones de esas horas.
function alturas({ lec, lv, ser, desde, obs } = {}, ahora) {
  const med = new Map(), dia = new Map(), pon = (t, v) => { if (Number.isFinite(t) && num(v) && t <= ahora + 3e5) med.set(t, r2(v)); };
  const hoy = fechaDe(ahora), diario = (d, l) => { const t0 = typeof d === 'string' ? mediodia(d) : NaN; if (Number.isFinite(t0) && Array.isArray(l)) l.forEach((v, i) => { const t = t0 + i * DIA; if (num(v) && fechaDe(t) < hoy) dia.set(t, v); }); }; // el promedio de hoy no vale: el día no terminó
  diario(desde, obs); diario(ser?.from, ser?.vals);
  if (lv && lv.day) { // la única medición del día: la de hoy también, aunque todavía no sea mediodía
    const t = typeof lv.at === 'string' ? mediodia(lv.at.slice(0, 10)) : NaN; if (num(lv.v) && Number.isFinite(t) && fechaDe(t) <= hoy) dia.set(t, lv.v);
  }
  else if (lv) {
    const t = Date.parse(lv.at);
    for (const [k, h] of [['d72', 72], ['d48', 48], ['d24', 24]]) if (num(lv[k])) pon(t - h * H, lv.v - lv[k]);
    pon(Date.parse(lv.prev?.at), lv.prev?.v);
  }
  for (const x of Array.isArray(lec) ? lec : []) if (Array.isArray(x)) pon(Date.parse(x[0]), x[1]);
  if (lv && !lv.day) pon(Date.parse(lv.at), lv.v);
  // Un promedio del día sobra si hay mediciones a 12 horas o menos de cada lado.
  const ts = [...med.keys()], cerca = (t, s) => ts.some(x => (x - t) * s >= 0 && (x - t) * s <= 12 * H);
  return [...[...med].map(([t, v]) => ({ t, v, k: 'med' })), ...[...dia].filter(([t]) => !(cerca(t, 1) && cerca(t, -1))).map(([t, v]) => ({ t, v, k: 'dia' }))].sort((a, b) => a.t - b.t);
}
// Pronóstico [[día, valor, mínimo, máximo]] a futuro, al mediodía de cada día.
const futuras = (pron, ahora) => (Array.isArray(pron) ? pron : []).filter(p => Array.isArray(p) && p.length === 4 && p.slice(1).every(num) && p[2] <= p[1] && p[1] <= p[3])
  .map(([d, v, a, b]) => ({ t: mediodia(d), v, a, b })).filter(p => p.t > ahora).sort((a, b) => a.t - b.t);
const entre = (p, q, t, k) => r2(p[k] + (q[k] - p[k]) * (t - p.t) / (q.t - p.t));

// Altura en el momento t. k: med (medida en la hora anterior), dia (valor de ese día), entre (entre dos valores), ult (la última que hay), fut (esperada, con mínimo y máximo).
function alturaEn(l, fut, t, ahora) {
  let i = l.length - 1; while (i >= 0 && l[i].t > t) i--;
  const p = l[i], q = l[i + 1];
  if (t <= ahora) {
    const c = l.slice(0, i + 1).reverse().find(x => x.k === 'med' && t - x.t < H);
    if (c) return { v: c.v, k: 'med', t: c.t };
    if (p?.t === t) return { v: p.v, k: p.k, t };
    if (t === ahora && q?.k === 'dia' && fechaDe(q.t) === fechaDe(t)) return { v: q.v, k: 'dia', t: q.t }; // ya se publicó el valor de hoy
    if (p && q && q.t - p.t <= 3 * DIA) return { v: entre(p, q, t, 'v'), k: 'entre', p, q };
    if (p && !q && t - p.t <= 1.5 * DIA) return { v: p.v, k: 'ult', t: p.t, de: p.k };
    const d = [p, q].find(x => x?.k === 'dia' && fechaDe(x.t) === fechaDe(t)); // junto a un hueco largo solo vale para su día
    return d ? { v: d.v, k: 'dia', t: d.t } : null;
  }
  // Se parte de la última medición solo si es reciente y el pronóstico empieza hoy o mañana.
  const u = l[l.length - 1], base = u && ahora - u.t <= 1.5 * DIA && fut.length && fechaDe(fut[0].t) <= fechaDe(ahora + DIA) ? { t: Math.min(u.t, ahora), v: u.v, a: u.v, b: u.v } : null;
  const s = base ? [base, ...fut] : fut; let j = s.length - 1; while (j >= 0 && s[j].t > t) j--;
  if (j < 0) return null;
  if (s[j].t === t) return { v: s[j].v, a: s[j].a, b: s[j].b, k: 'fut' };
  // Si faltan días en el pronóstico, no se inventan.
  if (j === s.length - 1 || s[j] !== base && s[j + 1].t - s[j].t > 1.1 * DIA) return null;
  return { v: entre(s[j], s[j + 1], t, 'v'), a: entre(s[j], s[j + 1], t, 'a'), b: entre(s[j], s[j + 1], t, 'b'), k: 'fut' };
}
// Pasos de una hora, desde la primera imagen hasta el último pronóstico (o hasta ahora). Sin imágenes, desde hace siete días.
function linea({ ahora, tomas = [], fut = [] }) {
  const ts = [...new Set(tomas)].filter(t => Number.isFinite(t) && t <= ahora).sort((a, b) => a - b), piso = t => Math.floor(t / H) * H;
  const ini = piso(ts[0] ?? ahora - 7 * DIA), hoy = Math.floor((ahora - ini) / H), fin = fut.length ? Math.floor((fut[fut.length - 1].t - ini) / H) : hoy;
  const marcas = ts.map(t => ({ t, i: Math.floor((t - ini) / H) })), dias = [];
  // Medianoches de acá, para las rayas de la barra.
  for (let d = Math.ceil((ini + LOCAL) / DIA) * DIA - LOCAL; d <= ini + Math.max(hoy, fin) * H; d += DIA) dias.push({ i: Math.round((d - ini) / H), d: fechaDe(d) });
  return { ini, ahora, hoy, max: Math.max(hoy, fin), marcas, dias };
}
// Qué se muestra en el paso i. El de ahora y los que tienen imagen usan la hora exacta. Si en la hora de ahora hay una imagen, el paso es el de la imagen salvo que se pida «ahora».
function paso(L, i, ahora = false) {
  i = Math.min(L.max, Math.max(0, Math.round(i) || 0));
  let toma = null; for (const m of L.marcas) if (m.i <= i) toma = m;
  const justo = toma?.i === i && !(ahora && i === L.hoy), ya = i === L.hoy && !justo, t = justo ? toma.t : ya ? L.ahora : L.ini + i * H;
  return { i, t, toma, justo, ahora: ya, fut: i > L.hoy };
}
const vecina = (L, i, s, ahora = false) => (s < 0 ? [...L.marcas].reverse().find(m => m.i < i || ahora && m.i === i) : L.marcas.find(m => m.i > i)) ?? null;
// Paso de una fecha (con o sin hora). Una fecha sola lleva a la imagen de ese día y, si no hay, al mediodía.
function pasoDe(L, s) {
  const m = /^(\d{4}-\d\d-\d\d)(?:T([01]\d|2[0-3])(?::?[0-5]\d)?)?$/.exec(s || ''); if (!m || fechaDe(mediodia(m[1]) || 0) !== m[1]) return null;
  const t = m[2] ? Date.parse(`${m[1]}T${m[2]}:00:00-03:00`) : (L.marcas.filter(x => fechaDe(x.t) === m[1]).pop()?.t ?? mediodia(m[1]));
  const i = Math.floor((t - L.ini) / H); return Number.isFinite(i) && i >= 0 && i <= L.max ? i : null;
}
const LINEA = { alturas, futuras, alturaEn, linea, paso, vecina, pasoDe, fechaDe, horaDe, H };
if (typeof window === 'undefined') globalThis.LINEA = LINEA; else window.LINEA = LINEA;
}
