// Arma cada página con la configuración del idioma (window.C) y los datos en vivo.
{
const C = window.C, L = C.lang, t = C.t, B = document.body.dataset, SEC = B.sec, R = C.regions.find(r => r.slug === B.reg), PCC = B.cc; // PCC: página de un país
const bySlug = Object.fromEntries(C.regions.map(r => [r.slug, r]));
const Q = new URLSearchParams(location.search);
let D = null, stale = false, days = [7, 14, 45, 365].includes(+Q.get('d')) ? +Q.get('d') : 14, mode = Q.get('m') === 'r' ? 'r' : 'e', sel = [], scope = 'near', topic = Q.get('t') || '';
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => o[k] ?? m);
const tx = o => L === 'pt' ? (C.pt[o.es] || o.es) : o[L] || o.es;
// Lo que no es un número se muestra como "–", nunca como cero.
const n = (v, d = 2) => Number.isFinite(v) ? v.toLocaleString(C.locale, { minimumFractionDigits: d, maximumFractionDigits: d }) : '–';
const M = v => n(v) + ' m', cm = v => (v > 0 ? '+' : v < 0 ? '−' : '') + n(Number.isFinite(v) ? Math.abs(v) : v, 0) + ' cm';
const TZ = { AR: 'America/Argentina/Cordoba', PY: 'America/Argentina/Cordoba', UY: 'America/Montevideo', BR: 'America/Campo_Grande', BO: 'America/La_Paz', PE: 'America/Lima', EC: 'America/Guayaquil', CL: 'America/Santiago', CO: 'America/Bogota', VE: 'America/Caracas' }, tzOf = r => r?.tz || TZ[r?.cc] || TZ.AR, PZ = PCC && { cc: PCC, tz: PCC === 'BR' ? 'America/Sao_Paulo' : undefined }, tz = tzOf(R || PZ);
// Horas y días en la hora local de la zona que se muestra (r) o, si no se indica, de la página.
const dt = (s, o, r) => new Date(s).toLocaleString(C.locale, { timeZone: r ? tzOf(r) : tz, hour12: false, ...o });
const hm = (s, r) => dt(s, { hour: '2-digit', minute: '2-digit' }, r), day = (s, r, y) => dt(s.length === 10 ? s + 'T12:00:00-03:00' : s, { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) }, r), dh = (s, r) => (z => `${day(s, r)}, ${hm(s, r)}${z !== utcOf(Date.now(), tz) ? ` (${z})` : ''}`)(utcOf(s, r ? tzOf(r) : tz));
// Diferencia con UTC ("UTC−3") en esa fecha: se calcula, porque los teléfonos viejos no saben escribirla.
const utcK = {}, utcOf = (s, z) => utcK[z + Math.floor(+new Date(s) / 36e5)] ??= (p => { const k = Math.round((p(z) - p('UTC')) / 9e5) / 4; return `UTC${k < 0 ? '−' : '+'}${Math.abs(k)}`; })(q => +new Date(new Date(s).toLocaleString('sv-SE', { timeZone: q }).replace(' ', 'T') + 'Z'));
const tzl = () => `${R || PCC ? f(t.tzZ, { n: R ? R.name : C.country[PCC] }) : t.tzAr} (${utcOf(Date.now(), tz)})`, tzP = c => `<p class="${c || 'src'} tzl">${h(tzl())}</p>`;
const issued = c => c?.at ? `${t.issued} ${day(String(c.at))}` : '';
const ago = s => { const m = Math.max(0, Math.round((Date.now() - new Date(s)) / 6e4)); return m < 2 ? t.agoNow : m < 90 ? f(t.ago, { n: m }) : f(t.agoH, { n: Math.round(m / 60) }); };
const url = (r, s) => `/${L}/${r ? r + '/' : ''}${s ? C.sec[s] + '/' : ''}`;
const host = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.host.replace(/^www\./, '') : ''; } catch { return ''; } };
const BRIEF = !!R && SEC === 'home'; // portada de una zona: resumen
const adr = u => { const p = new URL(u).pathname.replace(/\/$/, ''); return host(u) + (!BRIEF && p.length > 1 && p.length < 34 ? p : ''); };
const A = (u, name) => !host(u) ? h(name) : `<a href="${h(u)}" target="_blank" rel="noopener">${h(name)} <span class="ad">(${h(adr(u))})</span></a>`;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return localStorage.getItem(k) === String(v); } catch { return false; /* privado o lleno */ } } };
const wait = ms => { if (AbortSignal.timeout) return AbortSignal.timeout(ms); const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
// Zona guardada: 'geo' y 'list' las eligió la persona; 'link' es solo la última que abrió desde un enlace.
const fixed = () => ['geo', 'list'].includes(store.get('zonaBy')) ? bySlug[store.get('zona')] : undefined;
const H1 = (x, id, name) => `<div class="sh"><h1 class="h1">${x}</h1>${id ? shr(id, name) : ''}</div>${tzP()}`;
const S = o => A(o.u, o.n) + (o.d ? ', ' + day(o.d) : '');
// warn, down, dash y phone son adaptaciones de Material Icons, de Google (Apache 2.0, ver DATOS.md). Los demás son propios.
const I = {
  capas: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2.5 8.2 12 13.4l9.5-5.2zM2.5 12.6 12 17.8l9.5-5.2M2.5 16.8 12 22l9.5-5.2"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 1 21h22L12 2Zm-1 7h2v6h-2V9Zm0 8h2v2h-2v-2Z"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>',
  dash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 11h14v2H5z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.400 11.400 0 0 0 3.600.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.500a1 1 0 0 1 1 1c0 1.250.200 2.450.600 3.600a1 1 0 0 1-.250 1z"/></svg>',
};

const DAY = 864e5, T = s => +new Date(s.length === 10 ? s + 'T12:00:00-03:00' : s);
const dk = (x, r) => new Date(x).toLocaleDateString('sv-SE', { timeZone: r ? tzOf(r) : tz }), plus = (s, k) => { const q = new Date(s + 'T12:00:00Z'); q.setUTCDate(q.getUTCDate() + k); return q.toISOString().slice(0, 10); };
// Lo cargado a mano se retira solo cuando envejece: nadie tiene que acordarse de borrarlo.
const old = (d, k) => Date.now() - T(d) > k * DAY;
function expire() { for (const r of C.regions) {
  for (const [k, d] of [['barrios', 14], ['shelters', 21], ['donate', 30], ['cross', 5]]) if (r[k]) { r[k] = r[k].filter(o => !old(o.src.d, d)); if (!r[k].length) delete r[k]; }
  if (r.manual && old(r.manual.at, 3)) delete r.manual;
} C.social = C.social.filter(x => !old(x.at, 14)); }
expire();

// Cada fuente se revisa por su cuenta: si una dejó de responder (horas de tolerancia), se avisa al lado de sus datos.
const LIM = { ina: 10, inaR: 8, siaR: 8, sgbR: 8, calc: 5, roads: 4, flow: 14, levels: 1, sgb: 3, sg: 3, salto: 8, dmh: 8, dmhfc: 14, details: 12, alertsSmn: 1, alertsWmo: 2, weather: 3, dry: 36, quakes: 3, gdacs: 8, news: 3, news2: 4, social: 4 };
const revisado = k => RIOS[k]?.at || D?.checked[k], fresh = k => !!D && Date.now() - new Date(revisado(k) || 0) < LIM[k] * 36e5;
const okk = k => fresh(k) && !RIOS[k]?.err && !D.errors?.[k]; // solo si contestó hace poco y sin error se puede decir que no pasa nada
const lateP = s => `<p class="late">${I.warn}<span>${s}</span></p>`;
// Al restar dos alturas decimales, 4,10 - 1,10 puede dar 2,9999999999999996.
const esSalto = (cambio, limite) => Number.isFinite(cambio) && Math.abs(cambio) + 1e-9 >= limite;
const saltoDe = x => !!x.g || esSalto(x.d24, x.r?.limiteSalto ?? 3);
const golpe = x => saltoDe(x) ? ' ⚠️' : ''; // en las listas va solo la marca; lo que quiere decir va una vez, al lado de la lista
const saltosP = l => { const s = [...new Set(l.filter(x => x.v != null && saltoDe(x)).map(x => h(x.r.name)))]; return s.length ? lateP(`${s.slice(0, 6).join(', ')}${s.length > 6 ? ' ' + f(t.andMore, { n: s.length - 6 }) : ''}: ${t.salto}`) : ''; };
const avisoSalto = (cambio, limite, fuente, x) => (x ? saltoDe(x) : esSalto(cambio, limite)) ? lateP(`${t.salto} ${fuente}`) : '';
const late = (k, r) => !D || fresh(k) ? '' : lateP(revisado(k) ? f(t.late, { d: dh(revisado(k), r) }) : t.lateNo);

// Los datos diarios del INA y SIAGUAPY y los de la DMH se comparan por día en UTC−3.
let RIOS = {}, riosAt = 0, bk = null;
const lag30 = z => !(T(D?.regions[z]?.lv?.at || '2000-01-01') > Date.now() - 30 * 36e5), diaRio = ms => Math.floor((ms - 108e5) / DAY);
function own2(z) {
  const o = D?.regions[z]?.lv, l = bySlug[z]?.resp;
  if (l && lag30(z)) for (const { src, id, a = null, e = null } of l) {
    const res = src + 'R', q = RIOS[res]?.v?.[id], day = src !== 'sgb';
    if (!Number.isFinite(q?.[0]) || !Number.isFinite(q[1]) || q[1] <= 0 || q[1] > Date.now() || Date.now() - q[1] > 5 * DAY) continue;
    if (o?.at && (day || o.day ? diaRio(q[1]) <= diaRio(T(o.at)) : q[1] <= T(o.at))) continue;
    const fecha = new Date(q[1] - 108e5).toISOString();
    return { src, res, day, a, e, mx: o?.mx, mxd: o?.mxd, v: PURE.r2(q[0]), at: src === 'sia' ? fecha.slice(0, 10) : fecha.slice(0, 19) + '-03:00', d24: Number.isFinite(q[2]) ? q[2] : undefined };
  }
  return o;
}
// Entre dos respuestas del mismo archivo vale entera la que el servidor armó después (t): una copia vieja no pisa a la que ya se veía, ni borra un error o un aviso.
const keep = (a, b) => (a?.t || 0) > (b.t || 0) ? a : b;
// Toma las mediciones y la hora de cada lectura de rios.js. Son independientes de las tareas de latest.js.
function feed(j) {
  if (j) RIOS = keep(RIOS, { t: j.t, inaR: j.ina, siaR: j.sia, sgbR: j.sgb });
}
// Los datos de una zona con la medición que se muestra: con el respaldo, el gráfico termina en ella.
const dat = z => { const o = own2(z), d = D.regions[z], b = D.dmhfc, v = b?.v?.[z], e = v && !d?.fc ? { ...d, fc: { src: 'dmh', kind: 'dmh', at: b.em, pts: v } } : d; return o && o !== d?.lv ? { ...e, lv: o, tr: null } : e; };
async function backup() {
  if (!D || SEC === 'atlas' || SEC === 'est' || Date.now() - riosAt < 9e5 || !(R ? [R, ...sel.map(s => bySlug[s]), ...[...(R.ups || []), ...(R.downs || [])].map(o => bySlug[o[0]]), ...(R.near || []).map(o => bySlug[o.slug])] : C.regions).flatMap(r => [r, bySlug[r?.ref]]).some(r => r?.resp?.length && lag30(r.slug))) return; riosAt = Date.now();
  try { const r = await fetch('/data/rios.js', { cache: 'no-cache', signal: wait(12000) }); if (!r.ok) throw 0; feed(await r.json()); render(); bar(); past(); $$('.chart').forEach(c => { if (!c.contains(document.activeElement)) draw(c); }); } catch { /* sigue lo que había */ }
}
// Historial de un puerto: niveles de hasta 400 días y lo que decían el INA y nuestra cuenta cada día. Se pide solo en la página del nivel.
const HI = {}; let lead = 0;
async function past() {
  if (!D || SEC !== 'level' || sel.length !== 1) return; const q = whose(sel[0]); if (!q || HI[q]?.ask > Date.now() - 9e5) return; const old = HI[q]; HI[q] = { ...old, ask: Date.now() };
  try {
    const r = await fetch(`/data/niveles/${q}.js`, { cache: 'no-cache', signal: wait(12000) }); if (!r.ok) throw 0; const j = await r.json(), obs = {}; if (!Array.isArray(j.obs) || !Array.isArray(j.ina) || !Array.isArray(j.calc)) throw 0;
    j.obs.forEach((v, i) => { if (Number.isFinite(v)) obs[plus(j.desde, i)] = v; }); HI[q] = { ask: Date.now(), ok: 1, obs, ina: j.ina, calc: j.calc };
  } catch { HI[q] = { ...old, ask: Date.now() - 6e5, bad: !old?.ok }; }
  render(); $$('.chart').forEach(c => { if (!c.contains(document.activeElement)) draw(c); });
}
// El pronóstico del INA llega directo de él; si no se pudo, por RíoAlert.
const fcBad = d => d?.fc?.src === 'dmh' ? false : d?.fc?.src === 'ina' ? !!D.inaPart || !okk('ina') : !!D.partial || !okk('details');
// Qué nivel mostrar en cada zona: medición propia, dato de prensa, puerto de referencia o nada. Una medición de más de 5 días ya no es "el nivel".
function lv(r) {
  const own = own2(r.slug); if (own && Number.isFinite(own.v) && !old(own.at, 5)) return { k: 'own', r, ...own };
  if (r.manual) return { k: 'press', r, ...r.manual };
  const o = r.ref && own2(r.ref); if (o && !old(o.at, 5)) return { k: 'ref', r: bySlug[r.ref], ...o };
  return { k: 'none', r, old: own?.at };
}
const cur = x => x.k === 'own' && !old(x.at, x.day ? 3 : 1.5);
// Medida, pero ya vencida: conserva su etiqueta de nivel y no entra en las cuentas ni en los filtros. Donde se muestra, se dice.
const fuera = x => x.k === 'own' && !cur(x);
const DMH = 'https://www.meteorologia.gov.py/nivel-rio/indexconvencional.php';
// Estados: E evacuación, A alerta, B debajo de alerta, R máximo histórico y D medición sin umbrales publicados, P prensa, N sin medición
const state = x => x.k === 'press' ? 'P' : x.v == null ? 'N' : x.d != null && x.v >= x.d || x.e != null && x.v >= x.e ? 'E' : x.a != null && x.v >= x.a ? 'A' : x.a != null || flo(x) && (x.e != null || x.d != null) ? 'B' : x.mx != null && x.v >= x.mx ? 'R' : 'D';
// En Brasil y Uruguay el nivel más alto publicado es el de inundación: cada texto dice cuál es.
const flo = x => ['sgb', 'sg'].includes(x?.src), txf = (k, x) => flo(x) && t[k + 'F'] || t[k], stN = (s, x) => s === 'E' && x?.d != null && x.v >= x.d ? t.siD : x?.src === 'sia' && 'AE'.includes(s) ? t['si' + s] : s === 'B' && x?.a != null ? t.stB : txf('st' + s, x);
const pill = (s, x, k = s === 'B' && saltoDe(x) ? 'N' : s) => `<span class="pill p${k}">${'EAR'.includes(k) ? I.warn : k === 'B' ? I.down : I.dash}${stN(s, x)}</span>`; // un valor que saltó no lleva la marca de tranquilo
// De otro puerto: siempre con su nombre adelante. En los gráficos y las tablas, entre paréntesis: «Herradura (Formosa)».
const nmL = m => m.q && m.q !== m.s ? `${m.r.name} (${bySlug[m.q].name})` : m.r.name;
const sayR = x => { const s = say(x); return s && x.k === 'ref' ? `${x.r.name}: ${s}` : s; };
function say(x) {
  if (x.k === 'none') return x.old ? f(t.oldLevel, { d: day(x.old) }) : t.noLevel; if (x.k === 'press') return t.manualSay;
  const s = state(x), r = x.r.river, z = x.mx == null ? '' : { v: M(x.mx), d: x.mxd ? day(x.mxd, null, 1) : '–', x: M(Math.abs(x.v - x.mx)) };
  return s === 'E' ? f(txf('above', x), { r, x: M(x.v - x.e) }) : s === 'A' && x.e != null ? f(txf('inAlert', x), { r, x: M(x.e - x.v) }) : s === 'B' && x.a != null ? f(t.below, { r, x: M(x.a - x.v) }) : s === 'B' && flo(x) ? f(t.belowF, { r, x: M(x.e - x.v) }) : s === 'R' ? (x.v > x.mx ? f(t.recOver, z) : t.recNow) : s === 'D' && z ? f(t.recUnder, z) : '';
}
// Fuente y hora de una medición, en texto (para listas y mapa) y con enlace
// Página de cada organismo que mide: [nombre, dirección de esa estación].
const SGBR = 'https://sace.sgb.gov.br/', SGCT = 'https://www.saltogrande.org/';
const FTE = (k, r) => { const q = r?.sgb || r?.resp?.find(o => o.src === 'sgb')?.q; return { sia: ['SIAGUAPY (Paraguay)', 'https://siaguapy.mades.gov.py/monitoreo-cuencas-y-acuiferos/mapa'], dmh: ['DMH Paraguay', DMH], ina: ['INA', INA], sgb: ['SGB Brasil', q ? `${SGBR}niveis/relatorio.php?${q}` : SGBR], sg: ['Salto Grande (CTM)', r?.sg ? `${SGCT}datos_estacion.php?estacion=${r.sg}` : SGCT] }[k]; };
const kZ = r => r.dmh ? 'dmh' : r.sgb ? 'sgb' : r.sg ? 'sg' : 'levels', mide = r => !!(r.gauge || r.dmh || r.sgb || r.sg), srcZ = r => { const o = FTE(kZ(r), r); return o ? A(o[1], o[0]) : A(PNA, 'Prefectura Naval'); }, srcZt = r => (FTE(kZ(r), r) || ['Prefectura Naval'])[0];
// Lo normal es leer la página de Prefectura, y ahí alcanza con su nombre. Se aclara si fue con el certificado vencido o si llegó por RíoAlert.
const directa = x => x.dir === 1 ? ', ' + t.dirV : '';
const srcTx = x => x.k === 'press' ? x.src.n : x.src ? FTE(x.src)[0] : `Prefectura Naval${x.dir ? directa(x) : `, ${t.via} RíoAlert`}`;
const srcF = x => { const [n, u] = FTE(x.src, x.r); return A(u, n); };
const srcA = x => x.src ? srcF(x) : x.dir ? `${A(PNA, 'Prefectura Naval')}${directa(x)}` : `Prefectura Naval, ${t.via} ${A(x.r.page, 'RíoAlert')}`, srcG = x => x.src || x.dir ? srcA(x) : PRE1();
// Cada respaldo se revisa con la hora de su propia fuente en rios.js (8 horas de tolerancia).
const kL = x => x.res || x.src || 'levels', chkL = x => revisado(kL(x)), okL = x => okk(kL(x)), lateL = (x, r) => late(kL(x), r);
// Para los totales: de dónde salieron las alturas de los puertos argentinos que se están mostrando.
const PRE = () => { const l = (D ? C.regions.filter(r => r.gauge).map(lv) : []).filter(x => x.v != null && !x.src), q = l.filter(x => x.dir); return [A(PNA, 'Prefectura Naval') + directa(q.find(x => x.dir === 1) || {}), ...q.length < l.length ? [`${t.via} ${A('https://rioalert.com.ar/', 'RíoAlert')}`] : []].join(', '); };
const PRE1 = () => `Prefectura Naval, ${t.via} ${A('https://rioalert.com.ar/', 'RíoAlert')}`;
// Una medición vieja no puede parecer actual: la edad va al lado del número. Las diarias no traen hora: se cuentan por día.
function aged(x) {
  if (!['own', 'ref'].includes(x.k) || x.v == null) return ''; const H = (Date.now() - T(x.at)) / 36e5;
  if (!x.day && H < 48) return H > 6 ? f(t.agedH, { n: Math.floor(H) }) : '';
  const k = x.day ? Math.round((T(dk(Date.now(), x.r)) - T(dk(T(x.at), x.r))) / DAY) : Math.floor(H / 24); return k > 1 ? f(t.agedD, { n: k }) : k === 1 ? t.agedY : '';
}
// Con 12 horas o más (dos días si se mide una vez por día) la etiqueta no alcanza: se avisa con una frase.
const isOld = x => !!aged(x) && (x.day ? T(dk(Date.now(), x.r)) - T(dk(T(x.at), x.r)) > 1.5 * DAY : Date.now() - T(x.at) >= 432e5), agedP = x => isOld(x) ? lateP(f(t.oldSay, { a: aged(x) })) : agedB(x);
const agedB = x => (s => s ? `<span class="aged">${I.warn}${s}</span>` : '')(aged(x)), Mo = x => M(x.v) + (s => s ? ` (${s})` : '')(aged(x));
const at = x => x.day || x.k === 'press' ? day(x.at, x.r) : dh(x.at, x.r), d24 = x => Number.isFinite(x.d24) ? `${cm(x.d24 * 100)} ${t.in24}${golpe(x)}` : golpe(x);
const shr = (id, name) => `<button class="shr" data-share="${id}" aria-label="${h(f(t.shareWhat, { s: name }))}">${I.share}<span>${t.share}</span></button>`;
const head = (id, name, link) => `<div class="sh"><h2>${name}</h2>${link && SEC !== id && R ? `<a href="${url(R.slug, id)}">${t.seeAll}</a>` : ''}${BRIEF ? '' : shr(id, name)}</div>`;

// --- Peligros por el tiempo (cuenta propia, ver web/pure.js)
const hoy = r => dk(Date.now(), r), wxIn = (r, k) => { const w = D?.regions[r.slug]?.wx; return w && Date.now() - new Date(w.at) < k * 36e5 ? w : undefined; }, wxOf = r => wxIn(r, 6), wxDays = r => wxIn(r, 24), dryOf = r => { const d = D?.regions[r.slug]?.dry; return d && !old(d.at, 5) ? d : undefined; };
const risksOf = r => PURE.risks({ wx: wxDays(r), dry: dryOf(r) }, hoy(r));
const RN = { heat: 'rHeat', rain: 'rRain', dry: 'rDry' }, riskPill = x => `<span class="pill pA">${I.warn}${t[RN[x.k]]}</span>`, deg = v => (v == null ? '–' : n(v, 0)) + '°';
const riskSay = x => f(t[RN[x.k] + 'Say'], { v: n(x.v, 0), d: x.d && day(x.d) });
// Resumen de hoy y los dos días siguientes; sin datos de hoy no se inventa nada.
function next3(r) {
  const w = wxDays(r), i = PURE.todayIdx(w?.days, hoy(r)); if (i < 0) return null;
  const d = w.days.slice(i, i + 3), a = d.map(x => x[7]).filter(Number.isFinite), p = d.map(x => x[1]).filter(Number.isFinite);
  return { feels: a.length ? Math.max(...a) : null, rain: p.length === 3 ? p.reduce((x, y) => x + y, 0) : null, all: a.length === 3 && p.length === 3 };
}
function risksHtml(brief) {
  const a = risksOf(R), w = wxDays(R), k = next3(R), doubt = !D ? '' : !k ? t.rNoData : k.all && dryOf(R) ? '' : t.rPart, src = `<p class="src">${t.estim}. ${t.source}: ${A(OM, 'Open-Meteo')}, ${A(POWER, 'NASA POWER')}${w ? ', ' + dh(w.at) : ''}${dryOf(R) ? `. ${t.dryT}: ${day(dryOf(R).at)}` : ''}</p>${late('weather')}${a.some(x => x.k === 'dry') ? late('dry') : ''}`;
  const stale = [['weather', 1], ['dry', a.some(x => x.k === 'dry')]].filter(([s, on]) => D && on && !fresh(s)).map(([s]) => D.checked[s] ? f(t.late, { d: dh(D.checked[s]) }) : t.lateNo), no = h([...new Set([doubt, ...stale])].filter(Boolean).join(' '));
  const list = `<ul class="al" data-t="${h(t.risksT)}">${a.map(x => `<li>${I.warn}<b>${t[RN[x.k]]}</b><p>${riskSay(x)}</p></li>`).join('')}</ul>`;
  if (brief) return a.length || no ? `<div class="alw" data-no="${no}" style="margin-top:14px">${a.length ? `<h3 style="margin-bottom:8px">${t.risksT}</h3>${list}` : ''}${doubt ? `<p class="sm" style="margin-top:8px">${doubt}</p>` : ''}${a.length ? src : late('weather')}</div>` : '';
  return `<h3 class="alw" data-no="${no}">${t.risksT}</h3>` + (a.length ? `${list}${doubt ? `<p style="margin-top:8px">${doubt}</p>` : ''}` : `<p>${!D ? t.loading : !k ? t.rNoData : k.all && dryOf(R) ? t.rNone : t.rPart}</p>`)
    + `<details><summary>${t.howCalc}</summary><p class="sm">${t.rHow} ${A('https://www.weather.gov/ama/heatindex', t.heatIdx)}</p><p class="sm" style="margin-top:6px">${t.dryNote}</p></details>${src}`;
}
function heroWx() {
  const w = wxOf(R), k = next3(R), a = risksOf(R);
  let b = `<h1>${h(R.name)}</h1>${a.length ? `<div class="btns" style="margin:0">${a.map(riskPill).join('')}</div>` : ''}`;
  if (w) b += `<p class="big">${deg(w.ap ?? w.t)}</p><p class="chg"><b>${w.ap == null ? t.tmp : t.feelsNow}</b>. ${w.ap == null ? '' : `${t.tmp}: ${deg(w.t)}. `}${wc(w.code)}</p>${k ? `<dl class="hs"><div><dt>${t.feels3}</dt><dd class="num">${deg(k.feels)}</dd></div><div><dt>${t.rain3}</dt><dd class="num">${k.rain == null ? '–' : n(k.rain, 0) + ' mm'}</dd></div></dl>` : ''}<p class="when">${dh(w.at)}. ${t.source}: ${A(OM, 'Open-Meteo')}</p>${late('weather')}`;
  else b += `<p class="say">${D ? t.noInfo : t.loading}</p>${late('weather')}`;
  b += tzP('when');
  return `<div class="wrap solo"><div class="txt">${b}<div class="btns"><button class="btn pri" data-share="top">${I.share}${t.share}</button><a class="btn" href="${url(R.slug, 'evac')}">${t.evac}</a></div></div></div>`;
}

// --- Mi zona: aviso debajo de la portada
function mineHtml() {
  const z = fixed(); let g = null; try { g = JSON.parse(sessionStorage.getItem('cerca')); } catch { /* privado */ }
  let b = ''; if (g?.z === R.slug) b += `<p>${h(f(t.geoNear, { n: R.name, km: g.km }))}${g.b ? ' ' + h(f(t.geoBarrio, { n: g.b, s: (g.st === 'agua' ? t.bAgua : t.bRiesgo).toLowerCase() })) : ''}</p>`;
  if (saved) b += `<p role="status"><b>${saved === 'no' ? t.mineFail : h(f(t.mineOk, { n: R.name }))}</b></p>`;
  else if (!z) b += `<button class="btn" data-mine>${t.mineSave}</button>`;
  else if (z !== R) b += `<p>${h(f(t.mineIs, { n: z.name }))}</p><div class="btns" style="margin:0"><a class="btn" href="${url(z.slug)}">${h(f(t.last, { n: z.name }))}</a><button class="btn" data-mine>${h(f(t.mineSet, { n: R.name }))}</button></div>`;
  return b;
}
let saved = false;

// --- Portada de la zona: la regla del puerto con el agua a la altura medida. Si alerta y evacuación están muy juntas, la letra se achica para que no se pisen.
function scene(x, H = 460) {
  const rec = R.record || (x.mx != null && x.mxd ? { v: x.mx, y: x.mxd.slice(0, 4) } : null), hi = Math.max(x.v, x.e ?? 0, rec?.v ?? 0) + .7, lo = Math.min(x.v, x.a ?? x.v) - 1.300, y = v => H - (v - lo) / (hi - lo) * H;
  const nar = innerWidth < 760, X0 = nar ? 0 : 36, RW = nar ? 38 : 62, LX = X0 + RW + (nar ? 5 : 16), junto = x.e && x.a ? Math.abs(y(x.e) - y(x.a)) / 2.5 : 17, FS = nar ? 11.5 : Math.max(11.5, Math.min(17, junto)), NS = nar ? 23 : 30, font = 'font-family="Encode Sans Condensed,Arial Narrow,sans-serif" font-weight="700"';
  let s = `<rect width="900" height="${H}" fill="var(--sky)"/><path class="wave" fill="var(--river2)" d="M-30 ${y(x.v)}q25 -7 50 0t50 0${' 50 0'.repeat(17)}V${H}H-30z"/><rect y="${y(x.v) + 26}" width="900" height="${H}" fill="var(--river)" opacity=".55"/>`;
  s += `<rect x="${X0}" y="-4" width="${RW}" height="${H + 8}" fill="#fff"/>`;
  const coarse = hi - lo > 5.5;
  for (let d = Math.ceil(lo * 10); d <= hi * 10; d++) {
    if (coarse && d % 5) continue; const Y = y(d / 10), c = Math.floor(d / 10) % 2 ? '#c3161c' : '#10262d', w = d % 10 === 0 ? RW : d % 5 === 0 ? RW * .42 : RW * .22;
    s += `<rect x="${X0}" y="${Y - 1.5}" width="${w}" height="3" fill="${c}"/>`; if (d % 10 === 0) s += `<text x="${X0 + RW - 4}" y="${Y - 6}" text-anchor="end" ${font} font-size="${NS}" fill="${c}">${d / 10}</text>`;
  }
  s += `<path fill="var(--river2)" opacity=".42" d="M${X0} ${y(x.v)}h${RW}V${H}h-${RW}z"/>`;
  for (const [v, name] of [[x.e, txf('evLine', x)], [x.a, t.alLine], [rec?.v, rec && f(t.recLine, { y: rec.y })]]) {
    if (v == null) continue; const over = v > x.v, c = over ? 'var(--ink)' : '#fff', a = over ? -FS * 1.55 : FS * 1.1, b = over ? -FS * .4 : FS * 2.15;
    s += `<path stroke="${c}" stroke-width="2" stroke-dasharray="6 4" d="M${X0 + RW} ${y(v)}H900"/><g font-size="${FS}" fill="${c}" font-family="system-ui,sans-serif"><text x="${LX}" y="${y(v) + a}" ${font}>${h(name)}</text><text x="${LX}" y="${y(v) + b}">${M(v)}</text></g>`;
  }
  return `<svg viewBox="0 0 ${nar ? 104 : 230} ${H}" preserveAspectRatio="xMinYMid slice" role="img" aria-label="${h(`${M(x.v)}, ${at(x)}${aged(x) ? ` (${aged(x)})` : ''}. ${say(x)}`)}">${s}</svg>`;
}
// De dónde sale el nivel de inundación en Uruguay: la estación no lo trae, lo publica el organismo de emergencias.
const SEG = ['2023-11-14', 'https://www.gub.uy/sistema-nacional-emergencias/comunicacion/noticias/informe-situacion-inundaciones-141123-1700-h'];
const segP = x => x.src === 'sg' && x.r?.seg ? `<p class="when">${f(t.segSay, { n: h(x.r.name), v: M(x.r.seg), s: A(SEG[1], f(t.segInf, { d: day(SEG[0], null, 1) })) })}</p>` : '';
function hero() {
  if (!R.hasLevel) return heroWx();
  const x = lv(R), s = state(x), press = x.k === 'press';
  // Sin medición propia, el estado es del puerto de referencia y se dice cuál es. La lista de zonas hace lo mismo.
  let b = `<h1>${h(R.name)}</h1>${pill(x.k === 'ref' ? 'N' : s, x)}`;
  if (x.k === 'ref') b += `<p class="say">${h(f(t.refSay, { n: x.r.name, km: R.refKm }))}</p><p class="say">${h(x.r.name)}: ${pill(s, x)}</p>`;
  if (say(x) && (SEC !== 'home' || x.k !== 'own')) b += `<p class="say">${h(say(x))}</p>`;
  if (x.v != null) {
    b += `<p class="big">${n(x.v)}<small>m</small></p>${agedP(x)}`;
    if (press) b += `<p class="chg"><b>${cm(x.delta)}</b> ${t.sinceReport}</p><p class="when">${t.reported}: ${S({ ...x.src, d: x.at })}</p>`;
    else {
      b += avisoSalto(x.d24, x.r.limiteSalto, srcA(x), x);
      const p = Number.isFinite(x.d24) ? [`<b>${cm(x.d24 * 100)}</b> ${t.in24}`] : []; if (x.d24 && !x.day && SEC !== 'home') p.push(`${n(Math.abs(x.d24) * 100 / 24, 1)} cm ${t.perHour}`);
      if (x.prev && SEC !== 'home') p.push(`${cm(Math.round((x.v - x.prev.v) * 100))} ${t.sincePrev} (${day(x.prev.at) === day(x.at) ? hm(x.prev.at) : dh(x.prev.at)})`);
      // La próxima se anuncia solo si el puerto viene midiendo cada tres o cuatro horas. Si ya pasaron dos turnos, no hay nada más nuevo y se dice así.
      const T0 = +new Date(x.at), nx = T0 + 3 * 36e5, late3 = Date.now() - nx, reg = !x.prev || T0 - new Date(x.prev.at) <= 4 * 36e5;
      const sig = flo(x) ? '' : x.day ? t.daily : late3 >= 3 * 36e5 && (reg || late3 >= 9 * 36e5) ? t.noNewer : !reg ? '' : late3 > 0 ? f(t.nextLate, { h: hm(new Date(nx).toISOString()) }) : f(t.nextDue, { h: hm(new Date(nx).toISOString()) });
      b += `<p class="chg">${p.join(' · ')}</p><p class="when">${t.measured} ${at(x)}. ${SEC === 'home' ? (!x.day && late3 > 54e5 && sig ? sig + '. ' : '') : `${sig && sig + '.'}<br>${x.pub ? `${t.pub} ${dh(x.pub)}. ` : ''}`}${t.source}: ${srcA(x)}</p>${x.e == null && x.a == null ? `<p class="when">${t.noTh}</p>` : ''}${SEC === 'home' ? '' : segP(x)}${isOld(x) ? '' : lateL(x)}`;
    }
    if (R.record && SEC !== 'home') b += `<p class="when">${f(t.recLine, { y: R.record.y })}: ${M(R.record.v)}. ${t.source}: ${S(R.record.src)}</p>`;
  }
  if (SEC === 'level' && x.k !== 'ref') for (const c of R.corr || []) {
    if (T(c.at) <= Date.now() && !old(c.at, 31)) b += `<p class="when">${h(f(t.corr, { o: c.org, d: dh(c.at), v: M(c.v), a: M(c.de) }))} ${t.source}: ${S(c.src)}</p>`;
  }
  if (SEC === 'level' && mide(x.r || {}) && !(D?.pna && x.r.gauge)) { const o = FTE(kZ(x.r), x.r) || ['Prefectura Naval', PNA]; b += `<p class="when">${t.avL} ${A(o[1], o[0])}</p>`; }
  b += tzP('when');
  b += `<div class="btns"><button class="btn pri" data-share="top">${I.share}${t.share}</button><a class="btn" href="${url(R.slug, 'evac')}">${t.evac}</a></div>`;
  return `<div class="wrap${x.v == null ? ' solo' : ''}"><div class="txt">${b}</div>${x.v != null ? `<div class="scene">${scene(x)}</div>` : ''}</div>`;
}

// --- Ahora: lo principal de la zona, un renglón por tema, cada uno con su fuente, su hora y el enlace al detalle
const OMS = w => `${t.estim}. ${t.source}: ${A(OM, 'Open-Meteo')}${w ? ', ' + dh(w.at) : ''}`, sumOf = (d, k) => d.length >= k && d.slice(0, k).every(x => Number.isFinite(x[1])) ? d.slice(0, k).reduce((a, x) => a + x[1], 0) : null, mm0 = v => v == null ? '–' : n(v, 0);
// s: E grave, A atención, B normal, N sin datos. b y p ya vienen con el texto preparado para HTML.
const NOW = {
  river() {
    if (!R.hasLevel) return null; const x = lv(R), u = url(R.slug, 'level'), press = x.k === 'press', near = x.k === 'ref' ? `<p>${h(f(t.refSay, { n: x.r.name, km: R.refKm }))}</p>` : '';
    if (x.v == null || (!press && old(x.at, x.day ? 3 : 1.5))) return { s: 'N', b: t.nRiver0, p: `${near}<p>${h(x.v == null ? say(x) : `${M(x.v)}, ${at(x)}`)}</p>`, src: `${t.source}: ${x.v != null ? srcA(x) : srcZ(R)}`, u, k: x.v != null ? kL(x) : kZ(R) };
    const st = state(x), d = Math.round((x.d24 ?? NaN) * 100), mv = press || !Number.isFinite(d) ? '' : d ? f(d > 0 ? t.nUp : t.nDown, { x: cm(d) }) : t.nFlat, m = x.k === 'own' ? model(R.slug) : null, fc0 = m?.fc?.length && !fcBad(m.d) ? inaPk(m) : null, fc = fc0 && (m.d.fc.src === 'dmh' || x.v <= fc0[3]) ? fc0 : null;
    return { s: x.k === 'ref' ? 'EAR'.includes(st) ? 'A' : 'N' : st === 'E' ? 'E' : 'AR'.includes(st) ? 'A' : st === 'B' && okL(x) && !saltoDe(x) ? 'B' : 'N', b: h((!press && sayR(x)) || f(t.nRiver, { r: x.r.river, v: M(x.v) })), p: `${near}${isOld(x) ? agedP(x) + '<p>' : `<p>${agedB(x)} `}${press ? say(x) : mv}${fc ? ` ${f(fc.say, { v: M(fc[1]), d: day(fc[0]), lo: M(fc[2]), hi: M(fc[3]) })}` : ''}</p>`, src: `${press ? `${t.source}: ${S({ ...x.src, d: x.at })}` : `${t.measured} ${at(x)}. ${t.source}: ${srcA(x)}`}${fc ? `, ${fcA(m.d.fc)}` : ''}`, u, k: press || !x.res && isOld(x) ? null : kL(x) };
  },
  rain() {
    const w = wxDays(R), i = PURE.todayIdx(w?.days, hoy(R)), u = url(R.slug, 'rain'); if (i < 0) return { s: 'N', b: `${t.rain}: ${(D ? t.noInfo : t.loading).toLowerCase()}`, p: '', src: OMS(), u, k: 'weather' };
    const d = w.days.slice(i, i + 7), big = d.find(x => x[1] >= 50), a = sumOf(d, 3), b = sumOf(d, 7), c = mm7(R, -7);
    const top = d.filter(x => Number.isFinite(x[1])).reduce((p, q) => p && p[1] >= q[1] ? p : q, null), mid = !big && !(a >= 100) && (a >= 30 || b >= 50 || top?.[1] >= 20), dd = x => x === d[0] ? t.today.toLowerCase() : day(x[0]);
    return { s: big || a >= 50 ? 'A' : b == null || mid || !okk('weather') ? 'N' : 'B', b: big ? f(big === d[0] ? t.nBigT : t.nBig, { v: n(big[1], 0), d: day(big[0]) }) : a >= 100 ? f(t.nBig3, { v: n(a, 0) }) : mid ? f(t.nMid, { v: n(top[1], 0), d: dd(top) }) : b == null ? `${t.rain}: ${t.noInfo.toLowerCase()}` : t.nBigNo, p: `<p>${f(t.nSum, { a: mm0(a), b: mm0(b), c: mm0(c) })}</p>`, src: `${big ? t.nBigHow + ' ' : ''}${OMS(w)}`, u, k: 'weather' };
  },
  alert() {
    const a = mine().sort((x, y) => /Severe|Extreme/.test(y.sev) - /Severe|Extreme/.test(x.sev) || new Date(x.on) - new Date(y.on)), { k, part, src } = alertInfo(true), u = url(R.slug, 'rain');
    if (!a.length) return { s: R.cc === 'AR' && okk(k) && !part ? 'B' : 'N', b: D && fresh(k) && !part ? t.nAl0 : t.nAlQ, p: !D || (fresh(k) && !part) ? '' : `<p>${fresh(k) ? t.alertsPart : t.alertsNo}</p>`, src, u, k };
    const kinds = [...new Set(a.map(x => evT(x) + (t['sev' + x.sev] ? ', ' + t['sev' + x.sev] : '')))];
    return { s: /Severe|Extreme/.test(a[0].sev) ? 'E' : 'A', b: h(f(t.nAl1, { e: kinds[0] })), p: `<p>${t.from} ${dh(a[0].on)} ${t.to} ${dh(a[0].ex)}${kinds.length > 1 ? `. ${h(kinds.slice(1).join('; '))}` : ''}${part ? `. ${t.alertsMiss}` : ''}</p>`, src, u, k };
  },
  up() {
    const all = (R.ups || []).filter(([s]) => mide(bySlug[s])); if (!all.length) return null;
    const ks = [...new Set(all.map(([s]) => kZ(bySlug[s])))], U = all.map(([s, km, a, b]) => ({ x: lv(bySlug[s]), a, b })).filter(o => cur(o.x)), m = U.filter(o => Number.isFinite(o.x.d24)), u = url(R.slug, 'level') + '#s-near';
    if (!m.length) return { s: 'N', b: t.nUpsQ, p: '', src: `${t.source}: ${[...new Set(all.map(([s]) => { const o = FTE(kZ(bySlug[s])); return o ? A(o[1], o[0]) : A(PNA, 'Prefectura Naval'); }))].join('; ')}`, u, k: ks };
    const up = m.filter(o => o.x.d24 > .005).sort((p, q) => q.x.d24 - p.x.d24), o = up[0], src = [...new Set(m.map(o => srcG(o.x)))].join('; ');
    return { k: [...new Set(m.map(o => kL(o.x)).filter(Boolean))], s: o?.x.d24 >= .05 ? 'A' : !o && m.length === all.length && m.every(o => okL(o.x)) ? 'B' : 'N', b: up.length ? f(t.nUps, { k: up.length, n: m.length }) : t.nUps0, p: `${o ? `<p>${h(f(t.nTop, { n: o.x.r.name, x: cm(o.x.d24 * 100) + golpe(o.x) }))}${o.b == null ? '' : ' ' + f(t.nLag, { t: lagT(o.a, o.b) })}</p>` : ''}`, src: `${t.measured} ${at((o || m[0]).x)}. ${t.source}: ${src}`, u };
  },
  road() {
    const q = roadsOf(); if (!q) return null; const c = q.l.filter(x => x.s === 'cut'), o = c[0] || q.l[0], fuera = R.cc !== 'AR';
    return { s: c.length ? fuera ? 'A' : 'E' : o ? 'A' : rdClear(q) ? 'B' : 'N', b: (fuera ? C.country.AR + ': ' : '') + (c.length ? f(t.nRdCut, { n: c.length }) : o ? f(t.nRdPart, { n: q.l.length }) : rdClear(q) ? t.nRd0 : t.nRdQ), p: o ? `<p>${h(`RN ${o.r}, ${o.t}`)}${o.b ? `: ${t.rdBr.toLowerCase()}` : ''}${o.up ? ` (${day(o.up)})` : ''}${q.l.length > 1 ? ` +${q.l.length - 1}` : ''}</p>${rdGap(q)}` : rdClear(q) ? '' : rdGap(q), src: `${t.nRdHow} ${t.source}: ${A(D.roads.u, 'Vialidad Nacional')}, ${dh(D.roads.at)}${q.up ? `. ${t.rdUp} (${h(R.prov)}): ${dh(q.up)}` : ''}`, u: url(R.slug, 'map') + '#s-roads', k: 'roads' };
  },
  heat() { const a = risksOf(R).filter(x => x.k !== 'rain'); return a.length ? { s: 'A', b: a.map(x => t[RN[x.k]]).join(' · '), p: `<p>${a.map(riskSay).join(' ')}</p>`, src: `${t.estim}. ${t.source}: ${A(OM, 'Open-Meteo')}${a.some(x => x.k === 'dry') ? ', ' + A(POWER, 'NASA POWER') : ''}${wxDays(R) ? ', ' + dh(wxDays(R).at) : ''}`, u: url(R.slug, 'heat') } : null; },
};
const nowHtml = () => `<div class="sh nf"><h2>${h(f(t.nowT, { n: R.name }))}</h2>${shr('now', f(t.nowT, { n: R.name }))}</div>${D ? `<ul class="now">${['river', 'rain', 'alert', 'up', 'road', 'heat'].map(k => NOW[k]?.()).filter(Boolean).map(o => `<li class="n${o.s}">${'EA'.includes(o.s) ? I.warn : o.s === 'B' ? I.down : I.dash}<a href="${o.u}">${o.b.replace(/(\d) (mm?|cm|km)\b/g, '$1\u00a0$2')}</a>${o.p}${o.src ? `<p class="src">${o.src}</p>` : ''}${[o.k || []].flat().map(k => late(k)).filter((x, i, l) => l.indexOf(x) === i).join('')}</li>`).join('')}</ul>` : `<p>${t.loading}</p>`}`;

// Rutas nacionales a menos de 60 km; null si la zona no está en la tabla oficial
let RG = null, rgErr = false, layBad = false; // líneas de las rutas: solo las carga el mapa
const geoOf = x => x.b ? x.pt && [[x.pt, x.pt]] : RG?.[x.k] && (Array.isArray(RG[x.k][0][0]) ? RG[x.k] : [RG[x.k]]), rdTag = x => x.b ? t.rdBr : t['rd' + x.s];
// La tabla es de Argentina: enfrente (Asunción, por ejemplo) solo se muestra si hay algo cerca.
const roadsOf = () => { if (!D?.roads?.list || old(D.roads.at, 2)) return null; const l = D.roads.list.filter(x => x.regs.includes(R.slug)), P = D.roads.provs[R.prov]; const o = D.roads.list.filter(x => x.p === R.prov && !l.includes(x)); return P?.n || l.length ? { l, o, n: P?.n, up: P?.up, un: o.filter(x => x.z).length + (P?.x || 0) } : null; };
const rdClear = q => okk('roads') && q.up && !old(q.up, 3) && !q.un;
// Lo que no se sabe, haya o no algo cerca: consulta fallida, tabla vieja o sin fecha, tramos sin ubicar
const rdGap = q => { const g = [D.errors?.roads ? t.nRdErr : '', q.n ? !q.up ? t.nRdNoUp : old(q.up, 3) ? f(t.nRdOld, { d: day(q.up) }) : '' : '', q.un ? f(t.nRdUn, { n: q.un }) : ''].filter(Boolean); return g.length ? `<p>${g.join(' ')}</p>` : ''; };
const UYR = ['SINAE', 'https://www.gub.uy/sistema-nacional-emergencias/pagina-embebida/visualizador-rutas-nacionales-cortadas'], VIA = ['Vialidad Nacional', 'https://www.argentina.gob.ar/transporte/vialidad-nacional/estado-de-rutas'];
function roadsHtml() {
  const q = roadsOf(), o = { AR: VIA, UY: UYR }[R.cc], nw = (D?.news || []).filter(x => x.tags.includes('ruta') && (!x.tags.includes('luz') || /ruta|puente|ponte/i.test(x.t)) && (inScope(x) || land(x))).slice(0, 5);
  const li = x => `<li><span class="pill p${x.s === 'cut' ? 'E' : 'A'}">${I.warn}${rdTag(x)}</span> <b>${h(`RN ${x.r}, ${x.t}`)}</b><p lang="es">${h(x.o)}</p>${geoOf(x) ? `<div class="acts"><button class="btn" data-road="${h(x.k)}">${t.rdSee}</button></div>` : RG ? `<p class="sm mut">${t.rdNoMap}</p>` : ''}<p class="src">${x.up ? `${t.rdUp}: ${dh(x.up)}. ` : ''}${t.source}: ${A(D.roads.u, 'Vialidad Nacional')}</p></li>`;
  const fuera = R.cc !== 'AR' && q; // del otro lado de la frontera: se dice de qué país son
  return `<div class="two"><div><h2 class="h2s">${fuera ? t.rdTAr : t.rdT}</h2>${fuera ? `<p class="sm mut">${f(t.rdArNo, { c: C.country[R.cc] })}</p>` : ''}${!D ? `<p>${t.loading}</p>` : q ? `${q.l.length ? `<ul class="list">${q.l.map(li).join('')}</ul>` : `<p>${rdClear(q) ? t.rdNone : `<b>${t.nRdQ}</b>`}</p>`}${rdGap(q)}${(layBad || rgErr && !RG) && (q.l.length || q.o.length) ? `<p class="sm mut">${t.rdNoGeo}</p>` : ''}${q.o.length ? `<details><summary>${t.rdMore} (${q.o.length})</summary><ul class="list">${q.o.map(li).join('')}</ul></details>` : ''}<p class="src" style="margin-top:10px">${q.l.some(x => !x.b && geoOf(x)) ? t.rdLine + ' ' : ''}${t.rdWhat} ${t.source}: ${A(D.roads.u, 'Vialidad Nacional')}. ${t.checked}: ${dh(D.roads.at)}${q.up ? `. ${t.rdUp} (${h(R.prov)}): ${dh(q.up)}` : ''}</p>${late('roads')}` : `<p>${o ? f(t.rdOff, { s: A(o[1], o[0]) }) : t.noInfo}</p>`}</div>
  ${nw.length ? `<div><h2 class="h2s">${t.rdNews}</h2><ul class="news" style="margin-top:8px">${nw.map(x => item(x)).join('')}</ul></div>` : ''}</div>`;
}
// Texto fijo: así, al llegar datos nuevos, el mapa de Waze abierto no se vuelve a cargar.
const wazeHtml = () => `<h2 class="h2s">${t.wzT}</h2><p class="sm" style="max-width:68ch">${t.wzNote} ${t.source}: ${A('https://www.waze.com/', 'Waze')}</p><div id="waze" style="margin-top:10px"><button class="btn" data-waze>${t.wzBtn}</button></div>`;

// --- Alertas oficiales
const WMO = ['WMO Severe Weather Information Centre', 'https://severeweather.wmo.int/'];
function alertInfo(home) {
  const v = SVC[R.cc], ar = R.cc === 'AR', py = R.cc === 'PY', k = ar ? 'alertsSmn' : 'alertsWmo', part = D?.miss?.[k] || D?.errors?.[k] || py && D?.miss?.dmhCap;
  const links = [(home || ar || py) && A(v[1], v[0]), !ar && A(WMO[1], 'WMO')].filter(Boolean).join(', ');
  return { v, k, part, src: `${D?.checked[k] ? `${t.checked}: ${dh(D.checked[k])}. ` : ''}${t.source}: ${links}` };
}
const SVC = { AR: ['SMN', 'https://www.smn.gob.ar/alertas'], PY: ['DMH', 'https://www.meteorologia.gov.py/'], UY: ['INUMET', 'https://www.inumet.gub.uy/'], BR: ['INMET', 'https://alertas2.inmet.gov.br/'], BO: ['SENAMHI', 'https://senamhi.gob.bo/'], PE: ['SENAMHI', 'https://www.senamhi.gob.pe/'], EC: ['INAMHI', 'https://www.inamhi.gob.ec/'], CL: ['DMC', 'https://www.meteochile.gob.cl/'], CO: ['IDEAM', 'https://www.ideam.gov.co/'], VE: ['INAMEH', 'http://www.inameh.gob.ve/'] };
// Los nombres conocidos se traducen (config/eventos.js); uno que no está en la tabla queda como lo publicó el servicio.
const evT = x => { const s = String(textoEvento(x.ev, C.eventos, L) || x.ev || t.evAny); return s[0].toUpperCase() + s.slice(1); };
// La descripción es del servicio y no se traduce: se dice en qué idioma está cuando no es el de la página.
const alD = (x, pre = '') => { const l = R.cc === 'BR' ? 'pt' : 'es'; return x.d ? `<p class="sm">${pre}${l === L ? '' : `<span class="mut">${f(t.alOrig, { l: t[l === 'pt' ? 'lPt' : 'lEs'] })}:</span> `}<span lang="${l}"${x.src === 'DMH' ? ' style="display:block;white-space:pre-line"' : ''}>${h(x.d)}</span></p>` : ''; };
const mine = () => alOf(R);
function alertsHtml(brief) {
  const a = mine(), { v, k, part, src } = alertInfo(), chk = D?.checked[k] ? `<p class="src">${src}</p>` : '';
  // Lo que no se pudo leer también se dice cuando la parte está cerrada (ver setFold).
  const doubt = !D ? '' : !fresh(k) ? t.alertsNo : part ? (a.length ? t.alertsMiss : t.alertsPart) : '';
  if (brief && a.length) {
    const g = new Map(); for (const x of a) { const k = [evT(x), x.sev, x.src].join('|'); g.set(k, [...(g.get(k) || []), x]); }
    return `<div class="alw" data-no="${h(doubt)}"><ul class="al" data-t="${h(t.offAlerts)}">${[...g.values()].map(l => `<li data-n="${l.length}" class="${/Severe|Extreme/.test(l[0].sev) ? 'sev' : ''}">${I.warn}<b>${h(evT(l[0]))}${t['sev' + l[0].sev] ? ', ' + t['sev' + l[0].sev] : ''}</b><p>${l.map(x => `${t.from} ${dh(x.on)} ${t.to} ${dh(x.ex)}`).join('<br>')}</p>${l.some(x => x.d) ? `<details data-k="${h([evT(l[0]), l[0].sev, l[0].src].join())}"><summary>${t.alText}</summary>${new Set(l.map(x => x.d)).size === 1 ? alD(l[0]) : l.map(x => alD(x, `<b>${t.from} ${dh(x.on)} ${t.to} ${dh(x.ex)}</b><br>`)).join('')}</details>` : ''}<p class="src">${t.source}: ${A(l[0].u, l[0].src)}</p></li>`).join('')}</ul>${late(k) || (part ? lateP(t.alertsMiss) : '')}</div>`;
  }
  return `<div class="alw" data-no="${h(doubt)}">${a.length ? `<ul class="al" data-t="${h(t.offAlerts)}">${a.map(x => `<li class="${/Severe|Extreme/.test(x.sev) ? 'sev' : ''}">${I.warn}<b>${h(evT(x))}${t['sev' + x.sev] ? ', ' + t['sev' + x.sev] : ''}</b><p>${t.from} ${dh(x.on)} ${t.to} ${dh(x.ex)}</p>${alD(x)}<p class="src">${t.source}: ${A(x.u, x.src)}</p></li>`).join('')}</ul>${late(k) || (part ? lateP(t.alertsMiss) : '')}`
    : `<p>${!D ? t.loading : !fresh(k) ? t.alertsNo : part ? t.alertsPart : t.noAlerts} ${A(v[1], f(t.checkSvc, { s: v[0] }))}.</p>${chk}`}</div>`;
}

// --- Zonas cercanas
function row(r, extra) {
  const go = `<li><a class="row" data-z="${r.slug}" href="${url(r.slug)}"><span><b>${h(r.name)}</b> <span class="mut sm">${h(extra ?? r.prov)}</span></span>`;
  if (!r.hasLevel) { const w = wxOf(r), k = risksOf(r); return `${go}<span class="num">${w ? deg(w.ap ?? w.t) : ''}</span><span>${k.slice(0, 2).map(riskPill).join(' ')}</span><span class="r mut">${w ? (w.ap == null ? t.tmp : t.feels).toLowerCase() : t.noInfo}</span>${w ? `<span class="src w">${dh(w.at, r)}, Open-Meteo</span>` : ''}</a></li>`; }
  const x = lv(r), s = state(x), own = x.k !== 'ref' && x.v != null;
  return `${go}<span class="num">${own ? M(x.v) : ''}</span><span>${pill(x.k === 'ref' ? 'N' : s, x)}${fuera(x) ? ` <span class="aged">${I.warn}${t.oldOut}</span>` : ''}</span><span class="r mut">${own ? (x.k === 'press' ? cm(x.delta) : d24(x)) : ''}</span>${own ? `<span class="src w">${at(x)}, ${h(srcTx(x))}${fuera(x) ? '' : ` ${agedB(x)}`}</span>` : ''}</a></li>`;
}
// --- Río arriba y río abajo: nivel medido, lluvia caída y prevista, y caudal del modelo GloFAS
const mm7 = (r, from) => { const w = wxDays(r), i = PURE.todayIdx(w?.days, hoy(r)); if (i < 0) return null; const p = w.days.slice(Math.max(0, i + from), i + from + 7).map(x => x[1]); return p.length === 7 && p.every(Number.isFinite) ? p.reduce((a, b) => a + b, 0) : null; };
// Caudal: solo si el modelo siguió a lo medido (q.ok, lo decide el recolector) y el cálculo no tiene más de dos días.
// q.from cuenta en hora UTC: a la noche acá todavía es "ayer" (i = 6).
function flowOf(r) {
  const q = D?.regions[r.slug]?.q; if (!q || !r.cell || !fresh('flow')) return null; if (!q.ok) return { bad: 1 };
  const i = Math.round((T(dk(Date.now())) - T(q.from)) / DAY), a = q.vals[i], b = q.vals[i + 5]; if (i < 6 || i > 9 || !Number.isFinite(a) || !Number.isFinite(b) || a <= 0) return null;
  // El caudal se calcula cada seis horas y el nivel llega más seguido: si la última medición ya lo contradice, no se muestra.
  const x = lv(r), j0 = x.at ? Math.round((T(dk(T(x.at), r)) - T(q.from)) / DAY) : -1, against = (d, days, min) => { const z = q.vals[j0], p = q.vals[j0 - days], k = z / p, c = Math.round(d * 100); return Number.isFinite(d) && Number.isFinite(z) && p > 0 && (c >= min && k < .995 - 1e-9 || c <= -min && k > 1.03 + 1e-9); };
  if (against(x.d24, 1, 3) || against(x.d72, 3, 5)) return { bad: 1 };
  let k = i; for (let j = i; j < q.vals.length; j++) if (Number.isFinite(q.vals[j]) && q.vals[j] > q.vals[k]) k = j;
  const near = q.vals.slice(i, i + 6); if (!near.every(Number.isFinite)) return null;
  return { a, b, p: Math.round((b / a - 1) * 100), to: plus(q.from, i + 5), top: q.vals[k] >= a * 1.05 ? { v: q.vals[k], d: plus(q.from, k), p: Math.round((q.vals[k] / a - 1) * 100) } : null };
}
const pct = p => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + ' %';
const tag = (s, x) => `<span class="pill p${s}">${I.warn}${s === 'E' ? txf('evLine', x) : s === 'A' ? t.alLine : t.stR}</span>`;
function streamSay() {
  const U = (R.ups || []).map(([s]) => bySlug[s]), meas = U.map(lv).filter(x => cur(x) && Number.isFinite(x.d24)), rise = meas.length ? f(t.stRise, { k: meas.filter(x => x.d24 > .005).length, n: meas.length }) : '';
  const q = flowOf(R), me = lv(R), up = cur(me) && me.d24 > .005;
  return [rise, !q ? '' : q.bad ? `<p>${t.stBad}</p>` : `<p>${q.top ? f(t.stMore, { z: h(R.name), a: n(q.a, 0), b: n(q.top.v, 0), d: day(q.top.d), p: pct(q.top.p) }) : f(q.p > -5 ? t.stSame : t.stLess, { z: h(R.name), a: n(q.a, 0), b: n(q.b, 0), d: day(q.to), p: pct(q.p) })}</p>${!q.top && cur(me) && 'EA'.includes(state(me)) ? `<p>${pill(state(me), me)} ${say(me)}</p>` : ''}${up && !q.top ? `<p class="warn">${f(t.stBut, { x: d24(me) })}</p>` : ''}`];
}
// Tabla con río arriba y río abajo; cuando hay gráfico (bare), va plegada debajo de él y sin título.
function streamHtml(bare) {
  const U = (R.ups || []).map(([s, k]) => [bySlug[s], k]), W = (R.downs || []).map(([s, k]) => [bySlug[s], k]); if (!U.length && !W.length) return '';
  const [rise, exp] = bare ? [] : streamSay();
  // Caudal: solo si algún puerto de la tabla lo tiene
  const all = [...U, [R], ...W], flow = all.some(([r]) => flowOf(r)?.a), cols = flow ? 4 : 3, src = new Set(), srcOf = x => src.add(srcG(x));
  const item = ([r, k]) => { const x = lv(r), ok = cur(x), st = ok ? state(x) : 'N', q = flow && flowOf(r), own = r === R; if (ok) srcOf(x);
    // Si acá el río sube y el modelo baja, el porcentaje engaña: queda solo el caudal de hoy.
    const qs = !q?.a ? '' : q.top ? f(t.stQt, { p: pct(q.top.p), d: day(q.top.d) }) : ok && x.d24 > .005 && q.p < 0 ? '' : f(t.stQ5, { p: pct(q.p) });
    return `<tr${own ? ' class="me"' : ''}><th scope="row">${own ? `<b>${h(r.name)}</b>` : `<a href="${url(r.slug)}">${h(r.name)}</a>`}${'EAR'.includes(st) ? ' ' + tag(st, x) : ''}<small>${[own ? t.stHere : k + ' km', ok ? at(x) : ''].filter(Boolean).join(' · ')}</small>${ok ? agedB(x) : ''}</th><td class="lv"><b>${ok ? M(x.v) : '–'}</b>${ok && (x.g || Number.isFinite(x.d24)) ? `<small>${Number.isFinite(x.d24) ? cm(x.d24 * 100) : ''}${golpe(x)}</small>` : ''}</td><td>${mm0(mm7(r, -7))} → <b>${mm0(mm7(r, 0))}</b></td>${flow ? `<td>${q?.a ? n(q.a, 0) : '–'}${qs ? `<small>${qs}</small>` : ''}</td>` : ''}</tr>`; };
  // Un grupo por río: los puertos de ríos distintos no están uno detrás del otro.
  const legs = (l, name) => [...new Set(l.map(o => o[0].river))].map(v => `<tbody><tr class="leg"><th colspan="${cols}" scope="rowgroup">${f(name, { r: h(v) })}</th></tr>${l.filter(o => o[0].river === v).map(item).join('')}</tbody>`).join('');
  const body = legs(U.slice().reverse(), t.stUp) + `<tbody>${item([R])}</tbody>` + legs(W, t.stDn), cw = D?.checked || {};
  return `${bare ? '' : `<div class="sh"><h2>${t.stT}</h2></div>${rise || exp ? `<div class="stack" style="max-width:68ch">${rise ? `<p>${rise}</p>` : ''}${exp}</div>` : ''}`}
  <table class="rt"><thead><tr><th scope="col">${t.stP0}</th><th scope="col">${t.height}<small>${t.st24}</small></th><th scope="col">${t.stR0}<small>${t.stR1}</small></th>${flow ? `<th scope="col">${t.stQ}<small>m³/s</small></th>` : ''}</tr></thead>${body}</table>
  <p class="src" style="margin-top:10px">${src.size ? `${t.level}: ${[...src].join('; ')}. ` : ''}${t.rain}: ${A(OM, 'Open-Meteo')}${cw.weather ? ', ' + dh(cw.weather) : ''}.${flow || exp ? ` ${GLO()}` : ''} ${t.stNote}</p>${late('weather')}${late('flow')}`;
}
const GLO = () => `${t.stQ}: ${A('https://global-flood.emergency.copernicus.eu/', 'Copernicus GloFAS')}, ${A('https://open-meteo.com/en/docs/flood-api', 'Open-Meteo')}${D?.checked.flow ? ', ' + dh(D.checked.flow) : ''}.`;
// Los mismos días para todos los puertos de río arriba, del más lejano a esta zona, con lo que tarda el agua en llegar.
const lagT = (a, b) => b < 1 ? t.lag0 : a < 1 ? (b === 1 ? t.lag01 : f(t.lag0N, { b })) : a === b ? (b === 1 ? t.lag1 : f(t.lagN, { b })) : f(t.lagR, { a, b });
function upsHtml(brief) {
  if (!D) return `<h2>${t.upT}</h2><p>${t.loading}</p>`; const [rise, exp] = brief ? [] : streamSay(), L = R.ups.slice(0, brief ? 4 : 9), src = new Set([...L.map(o => bySlug[o[0]]), R].map(lv).filter(cur).map(srcG));
  const Lg = L.some(o => o[3] != null);
  return `<div class="sh"><h2>${t.upT}</h2>${brief ? `<a href="${url(R.slug, 'level')}#s-near">${t.seeAll}</a>` : shr('near', t.upT)}</div>${brief ? '' : `<div class="stack" style="max-width:68ch">${rise ? `<p>${rise}</p>` : ''}${exp}</div>`}${brief ? '' : `<p class="sm mut" style="max-width:68ch;margin-top:8px">${t.upSay}</p>`}
  <div class="chart ups" data-ups="${L.map(o => o[0])}" data-days="${days}"></div><p class="src" style="margin-top:10px">${src.size ? `${t.level}: ${[...src].join('; ')}. ` : ''}${t.rain}: ${A(OM, 'Open-Meteo')}${D.checked.weather ? ', ' + dh(D.checked.weather) : ''}. ${exp ? GLO() + ' ' : ''}${Lg ? f(t.lagHow, { y: C.lagY }) : ''}</p>${[late('weather'), ...[...L.map(o => bySlug[o[0]]), R].filter(mide).map(r => { const x = lv(r); return cur(x) ? lateL(x) : late(kZ(r)); })].filter((x, i, l) => l.indexOf(x) === i).join('')}`;
}
function drawUps(box) {
  const W = box.clientWidth, td = dk(Date.now()); if (W < 50 || !D) return;
  const x0 = T(plus(td, -days)) - DAY * .5, x1 = T(plus(td, 6)) + DAY * .6, X = v => (v - x0) / (x1 - x0) * W, H1 = 42, H2 = 24, H = H1 + H2 + 6, put = R.ups.filter(o => box.dataset.ups.split(',').includes(o[0])).reverse();
  // Río por río, y al final el de esta zona; dentro de cada uno queda el orden del río, de arriba hacia abajo.
  const riv = o => bySlug[o[0]].river, far = {}; for (const o of put) far[riv(o)] = Math.max(far[riv(o)] || 0, o[1]);
  put.sort((p, q) => (riv(p) === R.river) - (riv(q) === R.river) || (riv(p) === riv(q) ? 0 : far[riv(q)] - far[riv(p)]));
  const Z = [...put, [R.slug]].map(([s, km, a, b]) => { const r = bySlug[s], x = lv(r), own = cur(x); return { r, x, km, a, b, own, p: own ? obsOf(dat(s)) : [], w: rainOf(s).filter(o => T(o[0]) >= x0 && T(o[0]) <= x1) }; });
  // Una sola escala para todos: así se compara cuánto subió cada uno.
  const lim = Z.map(z => z.p.length ? [Math.min(...z.p.map(o => o.v)), Math.max(...z.p.map(o => o.v))] : null), span = Math.max(.4, ...lim.map(q => q ? q[1] - q[0] : 0)), mx = Math.max(20, ...Z.flatMap(z => z.w.map(o => o[1]))), nd = days + 7, bw = Math.max(2, Math.min(18, W / nd * .7));
  let last = '';
  box.innerHTML = `<ol>${Z.map((z, i) => {
    const mid = lim[i] && (lim[i][0] + lim[i][1]) / 2, Y = v => 4 + (H1 - 8) / 2 - (v - mid) / span * (H1 - 8), me = z.r === R, base = H - 2, wet = z.w.filter(o => o[0] < td && o[1] >= 1).pop(), a7 = mm7(z.r, -7), b7 = mm7(z.r, 0);
    let s = `<path d="M${X(Date.now())} 0V${H}" stroke="var(--mut)" stroke-width="1.5"/><path d="M0 ${base}H${W}" stroke="var(--line)"/>`;
    for (const o of z.w) if (o[1] >= .5) { const q = Math.max(1.5, o[1] / mx * H2); s += `<rect x="${X(T(o[0])) - bw / 2}" y="${base - q}" width="${bw}" height="${q}" fill="var(--rain)"${o[0] < td ? '' : ' fill-opacity=".2" stroke="var(--rain)"'}/>`; }
    s += `<path d="${z.p.map((o, j) => { const c = X(o.x).toFixed(1) + ' ' + Y(o.v).toFixed(1); return j && seguido(z.p[j - 1], o) ? 'L' + c : `M${c}h.01`; }).join('')}" fill="none" stroke="var(--ref)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    const e = z.p[z.p.length - 1]; if (e) s += `<circle cx="${X(e.x)}" cy="${Y(e.v)}" r="4.500" fill="var(--ref)" stroke="var(--bg)" stroke-width="2"/>`;
    const leg = z.r.river !== last ? `<li class="leg">${f(t.riverIn, { r: h(z.r.river) })}</li>` : ''; last = z.r.river;
    const go = me ? '' : z.b == null ? (BRIEF ? '' : t.lagNo) : `<b>${f(t.lagIs, { t: lagT(z.a, z.b) })}</b> (${z.a === z.b ? f(t.lagTo1, { a: day(plus(td, z.b)) }) : f(t.lagTo, { a: day(plus(td, z.a)), b: day(plus(td, z.b)) })})`;
    return `${leg}<li${me ? ' class="me"' : ''}><div class="uh"><span>${me ? `<b>${h(z.r.name)}</b> <small>${t.stHere}</small>` : `<a href="${url(z.r.slug)}">${h(z.r.name)}</a> <small>${z.km} km</small>`}</span><span class="uv3"><b>${z.own ? M(z.x.v) : '–'}</b> <small>${z.own ? `${Number.isFinite(z.x.d24) ? cm(z.x.d24 * 100) + golpe(z.x) + ' · ' : golpe(z.x) + ' '}<span class="ut">${at(z.x)}</span> ${agedB(z.x)}` : t.stN}</small></span></div>${go ? `<p class="sm">${go}</p>` : ''}<p class="sm mut">${BRIEF ? f(t.upShort, { a: mm0(a7), b: mm0(b7) }) : wet && T(td) - T(wet[0]) < 45 * DAY ? f(t.upRain, { d: day(wet[0]), v: n(wet[1], 0), a: mm0(a7), b: mm0(b7) }) : f(t.upRain0, { a: mm0(a7), b: mm0(b7) })}</p><svg viewBox="0 0 ${W} ${H}" style="height:${H}px" aria-hidden="true">${s}<path class="ch" stroke="var(--ink)" d="" opacity=".55"/></svg></li>`;
  }).join('')}</ol><div class="ux">${[-days, -Math.round(days / 2), 0, 6].map(k => `<span style="left:${X(T(plus(td, k))) / W * 100}%">${k ? day(plus(td, k)) : t.today}</span>`).join('')}</div>`; box._w = W;
  const li = $$('li:not(.leg)', box), rest = li.map(e => $('.uv3', e).innerHTML);
  box.onpointermove = box.onpointerdown = e => { const q = $('svg', box).getBoundingClientRect(), k = dk(Math.min(x1 - DAY * .5, Math.max(x0 + DAY * .5, x0 + (e.clientX - q.left) / W * (x1 - x0)))); if (!e.target.closest('svg')) return; li.forEach((e, i) => { const o = Z[i].p.find(p => p.k === k), w = Z[i].w.find(p => p[0] === k); $('.uv3', e).innerHTML = `<small>${day(k)}</small> <b>${o ? M(o.v) : '–'}</b> <small>${w ? n(w[1], 0) + ' mm' : ''}</small>`; $('.ch', e).setAttribute('d', `M${X(T(k))} 0V${H}`); }); };
  box.onpointerleave = ev => ev.pointerType === 'mouse' && li.forEach((e, i) => { $('.uv3', e).innerHTML = rest[i]; $('.ch', e).setAttribute('d', ''); });
}
// En la portada, el gráfico corto; en la página del nivel, todo y la tabla.
const nearHtml = b => { const s = saltosP((b ? (R.ups || []).slice(0, 4) : [...(R.ups || []), ...(R.downs || [])]).map(o => lv(bySlug[o[0]]))); return b ? (R.ups ? upsHtml(1) + s : '') + nearBy(1) : !R.ups && !R.downs ? nearBy() : (R.ups ? `${upsHtml()}<details><summary>${t.upTab}</summary>${streamHtml(1)}</details>` : streamHtml()) + s + nearBy(); };
// Las que ya salen arriba, río arriba o río abajo, no se repiten. Si no hay ninguna cerca, se dice cuál es la más próxima.
function nearBy(brief) {
  const up = brief ? (R.ups || []).slice(0, 4) : [...(R.ups || []), ...(R.downs || [])], out = r => !up.some(q => q[0] === r.slug), l = R.near.filter(o => out(o) && (o.km <= 130 || o.rel === 'near')).sort((a, b) => a.km - b.km).slice(0, brief ? 4 : 99);
  const q = l.length ? null : PURE.nearest(C.regions.filter(r => r !== R && out(r)), R.lat, R.lon), s = q?.km > 130 ? t.near0 : l.some(o => o.km > 130) ? t.near300 : t.near130;
  const z = q ? [{ slug: q.item.slug, km: Math.round(q.km) }] : l;
  // Debajo del gráfico de río arriba, solo nombre y distancia: la portada de la zona tiene que seguir corta.
  if (brief && up.length) return `<p class="sm cerca"><b>${t.nearT2}</b>${s === t.near130 ? ' (≤ 130 km)' : ''}: ${z.map(o => `<a href="${url(o.slug)}">${h(bySlug[o.slug].name)}</a> (${n(o.km, 0)} km)`).join(', ')}</p>`;
  return `<h2 class="h2s"${up.length ? ' style="margin-top:30px"' : ''}>${t.nearT2}</h2><p class="mut sm">${s}</p><ul class="rows" style="margin-top:10px">${z.map(o => row(bySlug[o.slug], `${n(o.km, 0)} km`)).join('')}</ul>${saltosP(z.map(o => lv(bySlug[o.slug])))}`;
}

// --- Gráfico: nivel y lluvia sobre las mismas fechas, para una zona o hasta cinco
const MAX = 5, slot = {};
const sgn = (v, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + n(Math.abs(v), d);
const serie = d => (d?.ser?.vals || []).map((v, i) => [plus(d.ser.from, i), v]).filter(p => Number.isFinite(p[1]));
const has = s => { const x = own2(s); return x && Number.isFinite(x.v) && !old(x.at, 5) ? s : null; }, whose = s => has(s) || (bySlug[s].ref && has(bySlug[s].ref)) || null;
// La distancia a evacuación solo se compara si todas las zonas elegidas tienen ese nivel publicado.
const canE = () => sel.every(s => { const q = whose(s), o = q && own2(q); return !q || o.e != null && !flo(o); }), modo = () => mode === 'e' && canE() ? 'e' : 'r';
const addSel = s => { if (!bySlug[s] || sel.includes(s) || sel.length >= MAX) return; const used = sel.map(x => slot[x]); slot[s] = [1, 2, 3, 4, 5].find(k => !used.includes(k)); sel.push(s); };
function rainOf(s) { const d = D.regions[s], o = {}, td = hoy(bySlug[s]); (d?.rain?.vals || []).forEach((v, i) => { o[plus(d.rain.from, i)] = v; }); (wxDays(bySlug[s])?.days || []).forEach(w => { if (w[0] >= td || o[w[0]] == null) o[w[0]] = w[1]; }); return Object.entries(o).filter(p => Number.isFinite(p[1])).sort((a, b) => a[0] < b[0] ? -1 : 1); }
// La media diaria se publica con demora. Los últimos días que faltan se completan con lo que midió la misma fuente 24, 48 y 72 horas antes de la última medición.
function obsOf(d, hist) {
  const { at, v, d24, d48, d72 } = d.lv, ld = dk(T(at)), from = plus(dk(Date.now()), -days), o = (hist ? Object.entries({ ...hist, ...Object.fromEntries(serie(d)) }).sort((a, b) => a[0] < b[0] ? -1 : 1) : serie(d)).filter(x => x[0] < ld && x[0] >= from).map(x => ({ k: x[0], x: T(x[0]), v: x[1] }));
  [d24, d48, d72].forEach((q, i) => { const k = plus(ld, -i - 1); if (Number.isFinite(q) && k >= from && !o.some(p => p.k === k)) o.push({ k, x: T(at) - (i + 1) * DAY, v: Math.round((v - q) * 100) / 100 }); });
  return [...o.sort((a, b) => a.x - b.x), { k: ld, x: T(at), v }];
}
// La línea se corta donde falta un día entero.
const seguido = (a, b) => b.k === plus(a.k, 1);
// El INA publica todos los días en el río Paraguay y dos veces por semana en el Paraná, siempre para los martes: 4 o 7 días después.
// Solo se ofrecen los plazos que tienen algo que mostrar en los últimos n días.
const hayEn = (a, k, n) => { const td = dk(Date.now()); return PURE.ahead(a, k).some(o => o.k < td && o.k >= plus(td, -n)); };
const leads = (m, n = days) => { const H = HI[m.q], l = m.week ? [1, 4, 7] : [1, 3, 5, 7]; return H?.ok ? l.filter(k => hayEn(H.ina, k, n) || hayEn(H.calc, k, n)) : l; };
function model(s) {
  const r = bySlug[s], q = whose(s), d = q && dat(q), many = sel.length > 1, m = { s, r, q, d, many, col: many ? `var(--s${slot[s]})` : 'var(--ink)', rc: many ? `var(--s${slot[s]})` : 'var(--rain)', rain: days > 45 ? [] : rainOf(s) };
  if (!d) return m;
  const H = !many && SEC === 'level' ? HI[q] : null, p = obsOf(d, H?.obs), td = dk(Date.now());
  m.first = p[0]; m.base = !many ? 0 : modo() === 'e' ? d.lv.e : p[0].v; if (m.base != null) m.obs = p.map(o => ({ ...o, y: o.v - m.base }));
  if (!many) for (const [k, l] of [['fc', d.fc?.pts], ['tr', cur({ k: 'own', ...d.lv }) && T(d.cal?.d || '2000-01-01') > Date.now() - 3 * DAY ? d.tr : null]]) m[k] = (l || []).filter(o => o[0] >= td && (k === 'tr' || o[0] > dk(T(d.fc.at))) && o.slice(1).every(v => Number.isFinite(v) || v === null && d.fc?.src === 'dmh' && k === 'fc') && Number.isFinite(o[1])).map(o => ({ k: o[0], x: T(o[0]), y: o[1], v: o[1], lo: o[2], hi: o[3] })).filter(o => o.x > Math.max(T(d.lv.at), Date.now()));
  // Antes de hoy: lo que cada uno decía n días antes.
  m.week = bySlug[q].fcIna === 2; { const l = leads(m), pref = m.week ? 7 : 3; m.n = [lead, pref].find(k => l.includes(k)) ?? l[0] ?? pref; }
  if (H?.ok) for (const [k, l] of [['pi', H.ina], ['pc', H.calc]]) m[k] = PURE.ahead(l, m.n).filter(o => o.k < td).map(o => ({ ...o, x: T(o.k), y: o.v }));
  return m;
}
// Un año se ve solo de a una zona y con el archivo cargado.
const tope = () => { if (days > 45 && (SEC !== 'level' || sel.length > 1 || !whose(sel[0]) || HI[whose(sel[0])]?.bad)) days = 45; };
function draw(box) {
  if (box.dataset.ups) return drawUps(box); tope();
  const W = box.clientWidth, ms = sel.map(model), one = ms.length === 1, dry = days > 45, L1 = ms.filter(m => m.obs), td = dk(Date.now()); if (W < 50 || !ms.length) return;
  const l = 46, r = 12, tp = 16, h1 = L1.length ? (W < 600 ? 236 : 300) : 0, hs = one ? 84 : 46, gap = 30, H = tp + h1 + (dry ? 0 : ms.length * (hs + gap)) + 28, base = tp + h1;
  const x0 = T(plus(td, -days)) - DAY * .6, x1 = Math.max(T(plus(td, 6)), ...ms.flatMap(m => [...(m.fc || []), ...(m.tr || [])].map(p => p.x))) + DAY * .5, X = v => l + (v - x0) / (x1 - x0) * (W - l - r);
  let s = '';
  // Fechas y línea de "ahora", comunes a los dos gráficos
  const nd = Math.round((x1 - x0) / DAY), step = Math.max(1, Math.ceil(nd / Math.max(3, Math.floor((W - l) / 78))));
  for (let k = td, i = 0; T(k) >= x0; k = plus(k, -step), i++) if (X(T(k)) > l + 14) s += `<path d="M${X(T(k))} ${tp}V${H - 26}" stroke="var(--line)" opacity=".6"/><text x="${Math.min(X(T(k)), W - 34)}" y="${H - 7}" text-anchor="middle">${day(k)}</text>`;
  for (let k = plus(td, step); T(k) <= x1; k = plus(k, step)) if (X(T(k)) < W - 24) s += `<text x="${X(T(k))}" y="${H - 7}" text-anchor="middle">${day(k)}</text>`;
  const nx = X(Date.now()); s += `<path d="M${nx} ${tp}V${H - 26}" stroke="var(--mut)" stroke-width="1.5"/><text x="${nx + (W - nx < 60 ? -5 : 5)}" y="${tp + 2}"${W - nx < 60 ? ' text-anchor="end"' : ''}>${t.now}</text>`;
  if (L1.length) {
    const old = [m => m.pi, m => m.pc].map(g => one ? (g(L1[0]) || []).filter(p => p.x >= x0) : []), vs = L1.flatMap(m => [...m.obs, ...old.flat().map(p => ({ y: p.y })), ...(m.fc || []), ...(m.tr || [])].flatMap(p => [p.y, p.lo ?? p.y, p.hi ?? p.y])); let lo = Math.min(...vs, ...(one ? [] : [0])), hi = Math.max(...vs, ...(one ? [] : [0]));
    const sp = hi - lo, m0 = L1[0], refs = one ? [[m0.d.lv.e, txf('evLine', m0.d.lv)], [m0.d.lv.a, t.alLine], [m0.d.lv.mxd && m0.d.lv.mx > m0.d.lv.v ? m0.d.lv.mx : null, f(t.recLine, { y: (m0.d.lv.mxd || '').slice(0, 4) })]].filter(q => q[0] != null && q[0] > lo - Math.max(sp * 1.2, 1.5) && q[0] < hi + Math.max(sp * .8, 1)) : [[0, modo() === 'e' ? t.stE : t.start]];
    refs.forEach(q => { lo = Math.min(lo, q[0]); hi = Math.max(hi, q[0]); }); const pad = (hi - lo || 1) * .1; lo -= pad; hi += pad;
    const Y = v => tp + (hi - v) / (hi - lo) * h1, st = [.1, .2, .5, 1, 2, 5].find(k => (hi - lo) / k <= 6) || 10, path = (a, g) => a.map((p, i) => { const c = `${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`; return i && (!g || seguido(a[i - 1], p)) ? 'L' + c : `M${c}h.01`; }).join(''); // con g, la línea se corta donde faltan días
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) { const q = Math.abs(v) < 1e-9 ? 0 : v; s += `<path d="M${l} ${Y(q)}H${W - r}" stroke="var(--line)"/><text x="${l - 7}" y="${Y(q) + 4}" text-anchor="end">${one ? n(q, st < 1 ? 1 : 0) : sgn(q, st < 1 ? 1 : 0)}</text>`; }
    for (const [v, name] of refs) {
      const all = L1.flatMap(m => m.obs), dist = f0 => Math.min(9e9, ...all.filter(f0).map(p => Math.abs(p.y - v))), right = dist(p => p.x > x1 - (x1 - x0) * .4) > dist(p => p.x < x0 + (x1 - x0) * .4);
      s += `<path d="M${l} ${Y(v)}H${W - r}" stroke="var(--mut)" stroke-width="1.25" stroke-dasharray="2 4"/><text x="${right ? W - r - 4 : l + 6}" y="${Y(v) - 6}" text-anchor="${right ? 'end' : 'start'}">${name}${one ? ' ' + M(v) : ''}</text>`;
    }
    old.forEach((a, i) => { if (a.length) s += `<path d="${a.map((p, j) => `${j && T(p.k) - T(a[j - 1].k) <= (i || !m0.week ? 2 : 8) * DAY ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}${a.length < 3 ? 'h.01' : ''}`).join('')}" fill="none" stroke="var(--${i ? 'cal' : 'ina'})" stroke-width="2" ${i ? 'stroke-dasharray="7 4"' : ''} stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>${a.length < 16 ? a.map(p => `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="3" fill="var(--${i ? 'cal' : 'ina'})"/>`).join('') : ''}`; });
    for (const [k, col, dash, op] of [['fc', 'var(--ina)', '', .13], ['tr', 'var(--cal)', '7 4', .15]]) { const a = m0[k], z = m0.obs[m0.obs.length - 1]; if (one && a.length) s += `${a.every(p => p.lo != null) && !(k === 'fc' && m0.d.fc.src === 'dmh') ? `<path d="M${X(z.x)} ${Y(z.y)}${a.map(p => `L${X(p.x)} ${Y(p.hi)}`).join('')}${[...a].reverse().map(p => `L${X(p.x)} ${Y(p.lo)}`).join('')}Z" fill="${col}" opacity="${op}"/>` : a.filter(p => p.lo != null).map(p => `<path d="M${X(p.x) - 5} ${Y(p.hi)}h10m-5 0V${Y(p.lo)}m-5 0h10" fill="none" stroke="${col}" stroke-width="2"/>`).join('')}<path d="${path([z, ...a])}" fill="none" stroke="${col}" stroke-width="2.5" stroke-dasharray="${dash}" stroke-linejoin="round" stroke-linecap="round"/>`; }
    // Nombre de cada línea en su punta; la de arriba lo lleva arriba.
    const tips = one && !dry ? [[fcN(m0), m0.fc], [t.refS, m0.tr]].filter(q => q[1]?.length).map(q => { const p = q[1][q[1].length - 1], raya = p.lo != null && q[1] === m0.fc && m0.d.fc.src === 'dmh'; return { n: q[0], p, x: Math.min(W - r, X(p.x) + (raya ? -9 : 6)) }; }) : []; if (tips[1]) { const [a, b] = tips, near = Math.abs(X(a.p.x) - X(b.p.x)) < 60; b.dn = near ? b.p.y <= a.p.y : b.p.y < a.p.y; a.dn = near && !b.dn; }
    const lab = L1.map(m => { const z = m.obs[m.obs.length - 1]; s += `<path d="${path(m.obs, 1)}" fill="none" stroke="${m.col}" stroke-width="${dry ? 2 : one ? 3.5 : 2.5}" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(z.x)}" cy="${Y(z.y)}" r="5.5" fill="${m.col}" stroke="var(--bg)" stroke-width="2"/>`; return { m, y: Y(z.y), x: X(z.x), z }; });
    for (const q of tips) s += `<text class="v" style="font-size:13px" x="${q.x}" y="${Y(q.p.y) + (q.dn ? 19 : -9)}" text-anchor="end">${q.n}</text>`;
    // El valor va arriba del punto; si ahí está el nombre de una línea, en el primer lugar libre que no pise lo medido.
    if (one) { const q = lab[0], o = m0.obs, libre = d => q.y + d > tp + 12 && tips.every(p => Math.abs(Y(p.p.y) + (p.dn ? 19 : -9) - q.y - d) >= 17 || p.x - p.n.length * 7.5 > q.x - 4), d = [-11, ...((o[o.length - 2]?.y ?? 0) > o[o.length - 1].y ? [24, -28, -44] : [-28, -44, 24])].find(libre), iz = d == null ? Math.min(q.x - 9, ...tips.map(p => p.x - p.n.length * 7.5 - 8)) : q.x - 9; s += `<text class="v" x="${iz}" y="${q.y + (d ?? -11)}" text-anchor="end">${M(q.z.v)}</text>`; }
    else { lab.sort((a, b) => a.y - b.y); lab.forEach((q, i) => { q.two = W < 600 && nmL(q.m) !== q.m.r.name ? 15 : 0; q.t = Math.max(q.y, i ? lab[i - 1].t + 17 + lab[i - 1].two : tp + 18); }); const ult = lab[lab.length - 1], ov = Math.max(0, ult.t + ult.two - (base - 4)); lab.forEach(q => { q.t -= ov; const nom = q.two ? [q.m.r.name, `(${bySlug[q.m.q].name})`] : [nmL(q.m)], izq = q.x + 17 + Math.max(...nom.map(x => x.length)) * 7.4 > W, nx = q.x + (izq ? -10 : 17); // si a la derecha no entra, a la izquierda y con borde del color del fondo
      s += `${izq ? '' : `<path d="M${q.x + 7} ${q.y}L${q.x + 14} ${q.t}" stroke="${q.m.col}" stroke-width="1.5"/>`}<text class="v" style="font-size:13px${izq ? ';paint-order:stroke;stroke:var(--bg);stroke-width:4px' : ''}"${izq ? ' text-anchor="end"' : ''} x="${nx}" y="${q.t + 4}">${q.two ? `${h(q.m.r.name)}<tspan x="${nx}" dy="15">(${h(bySlug[q.m.q].name)})</tspan>` : h(nmL(q.m))}</text>`; }); }
  }
  // Lluvia: una franja por zona, todas con la misma escala
  const inr = p => T(p[0]) >= x0 && T(p[0]) <= x1, mx = Math.max(20, ...ms.flatMap(m => m.rain.filter(inr).map(p => p[1]))), bw = Math.max(2, Math.min(24, (W - l - r) / nd * .72));
  if (!dry) ms.forEach((m, i) => {
    const y0 = base + (i + 1) * (hs + gap), a = m.rain.filter(inr), top = a.reduce((q, p) => p[1] > (q?.[1] ?? .9) ? p : q, null); s += `<path d="M${l} ${y0}H${W - r}" stroke="var(--mut)"/><text x="${l - 7}" y="${y0 + 1}" text-anchor="end">0</text>`;
    for (const p of a) if (p[1] >= .1) { const bh = Math.max(1.5, p[1] / mx * (hs - 16)); s += `<rect x="${X(T(p[0])) - bw / 2}" y="${y0 - bh}" width="${bw}" height="${bh}" rx="${Math.min(3, bw / 3)}" fill="${m.rc}"${p[0] < td ? '' : ` fill-opacity=".2" stroke="${m.rc}" stroke-width="1.5"`}/>`; }
    if (top) s += `<text x="${X(T(top[0]))}" y="${y0 - top[1] / mx * (hs - 16) - 5}" text-anchor="middle">${n(top[1], 0)}</text>`;
    s += `${one ? '' : `<rect x="${l}" y="${y0 - hs - 9}" width="10" height="10" rx="2" fill="${m.col}"/>`}<text class="v" style="font-size:13px" x="${l + (one ? 0 : 15)}" y="${y0 - hs}">${one ? t.rainMm : h(m.r.name) + ', ' + t.rainMm.toLowerCase()}</text>`;
  });
  s += '<path class="ch" stroke="var(--ink)" d="" opacity=".55"/>';
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="height:${H}px" tabindex="0" role="img" aria-label="${h(`${t.lvRain}. ${ms.map(m => nmL(m) + (m.d ? ': ' + Mo({ k: 'own', r: bySlug[m.q], ...m.d.lv }) : '')).join('; ')}`)}">${s}</svg><div class="tip" hidden></div><p class="vh" aria-live="polite"></p>`; box._w = W;
  const tip = $('.tip', box), svg = $('svg', box), voz = $('.vh', box), keys = []; for (let k = dk(x0 + DAY * .6); T(k) <= x1; k = plus(k, 1)) keys.push(k); let cur = keys.indexOf(td);
  const show = i => {
    cur = Math.max(0, Math.min(keys.length - 1, i)); const k = keys[cur], px = Math.min(W - r, Math.max(l, X(T(k)))); $('.ch', box).setAttribute('d', `M${px} ${tp}V${H - 26}`);
    tip.innerHTML = `${day(k)}${ms.map(m => { const o = m.obs?.find(p => p.k === k), c = m.fc?.find(p => p.k === k), q = m.tr?.find(p => p.k === k), w = m.rain.find(p => p[0] === k), a = []; if (o) a.push(`<b>${M(o.v)}</b>${m.many ? ` (${sgn(o.y)})` : ''}`); const k0 = k, e = (p, k) => p && a.push(`<i style="background:var(--${k})"></i>${k === 'ina' ? fcN(m) : t.refS}: <b>${M(p.v)}</b> ${p.em ? `(${ago1(m.n)}${o && k0 < td ? ', ' + sgn(Math.round((p.v - o.v) * 100), 0) + ' cm' : ''})` : p.lo == null ? '' : `(${n(p.lo)}–${n(p.hi)})`}`); e(c || m.pi?.find(p => p.k === k), 'ina'); e(q || m.pc?.find(p => p.k === k), 'cal'); if (w) a.push(`${n(w[1], 0)} mm`); return a.length ? `<div>${m.many ? `<i style="background:${m.col}"></i>${h(nmL(m))}: ` : ''}${a.join(m.many ? ' · ' : '<br>')}</div>` : ''; }).join('')}`;
    tip.hidden = false; tip.style.transform = `translate(${Math.max(0, Math.min(W - tip.offsetWidth, px - tip.offsetWidth / 2))}px,0)`;
  };
  const hide = () => { tip.hidden = true; $('.ch', box).setAttribute('d', ''); };
  svg.onpointermove = svg.onpointerdown = e => { const px = e.clientX - svg.getBoundingClientRect().left; show(Math.round((px - X(T(keys[0]))) / (X(T(keys[1])) - X(T(keys[0]))))); };
  svg.onpointerleave = svg.onblur = hide; svg.onkeydown = e => { if (e.key === 'ArrowLeft') show(cur - 1); else if (e.key === 'ArrowRight') show(cur + 1); else return; e.preventDefault(); voz.textContent = tip.innerText; };
}
// Ficha de cada zona: valores, cuándo se midió, cuándo se publicó y de dónde sale
const PNA = 'https://contenidosweb.prefecturanaval.gob.ar/alturas/', INA = 'https://www.ina.gob.ar/alerta/', OM = 'https://open-meteo.com/', SHN = 'https://www.hidro.gov.ar/oceanografia/', POWER = 'https://power.larc.nasa.gov/';
function facts(m) {
  const { r, d, q } = m, li = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`, w = wxOf(r); let b = '';
  if (d) {
    const x = d.lv, per = x.v - m.first.v, el = Math.round((T(dk(T(x.at))) - T(m.first.k)) / DAY), X = { ...x, k: 'own', r: bySlug[q] };
    b += `<p class="num">${M(x.v)}</p>${agedP(X)}<p>${q !== r.slug ? h(f(t.refGauge, { n: bySlug[q].name, km: r.refKm })) + '. ' : ''}${[d24(X), el > 1 ? `${cm(per * 100)} ${f(t.inPeriod, { n: el })}` : t.noHist, x.e != null ? f(txf(x.v >= x.e ? 'aboveE' : 'belowE', x), { x: M(Math.abs(x.v - x.e)) }) : ''].filter(Boolean).join(', ')}. ${x.e == null ? `${say(X)}${x.a == null ? ' ' + t.noTh : ''}` : ''}</p>${segP(X).replace('"when"', '"sm"')}${isOld(X) ? '' : lateL(x, r)}<dl>${li(t.measured, at(X))}${x.pub ? li(t.pub, `${dh(x.pub, r)} (RíoAlert)`) : ''}${li(t.checked, chkL(x) ? dh(chkL(x), r) : '–')}${li(t.srcLevel, x.src || x.dir ? srcA(X) : `${A(bySlug[q].page, 'RíoAlert')}<br>${A(PNA, 'Prefectura Naval Argentina')}`)}`;
    if (d.fc?.pts?.some(o => o[0] >= dk(Date.now()))) b += li(d.fc.src === 'dmh' ? t.dmhL : t.ina, `${issued(d.fc)}<br>${fcA(d.fc)}`);
  } else if (r.manual) b += `<p class="num">${M(r.manual.v)}</p><p>${cm(r.manual.delta)} ${t.sinceReport}. ${t.noSerie}</p><dl>${li(t.reported, day(r.manual.at))}${li(t.srcLevel, A(r.manual.src.u, r.manual.src.n))}`;
  else b += `<p>${t.noSerie}</p><dl>`;
  if (w) b += li(t.rainW, `${n(w.p24, 0)} mm ${t.last24.toLowerCase()}, ${n(w.n24, 0)} mm ${t.next24.toLowerCase()}. ${dh(w.at, r)}<br>${A(OM, 'Open-Meteo')}`);
  return `<li><h3>${m.many ? `<i class="sw" style="background:${m.col}"></i>` : ''}${R?.slug === r.slug ? h(r.name) : `<a href="${url(r.slug)}">${h(r.name)}</a>`}</h3>${b}</dl></li>`;
}
// Pronóstico del INA: el máximo si es diario; el próximo valor si es semanal
const ago1 = k => k === 1 ? t.ago1 : f(t.agoN, { n: k });
// De quién es el pronóstico oficial que se muestra. El de la DMH trae el margen solo para su último día: se cuenta ese.
const fcN = m => m.d?.fc?.src === 'dmh' ? 'DMH' : 'INA', fcA = c => c.src === 'dmh' ? A(D.dmhfc.u, 'DMH Paraguay (PDF)') : A(INA, 'INA');
// Con una medición vencida no se sabe si el río va a «seguir» subiendo.
const vig = d => cur({ k: 'own', ...d.lv });
const inaPk = m => { const p = m.fc.map(o => [o.k, o.v, o.lo, o.hi]); if (m.d.fc.src === 'dmh') { const q = p[p.length - 1]; return Object.assign([q[0], q[1], q[2] ?? q[1], q[3] ?? q[1]], { say: t.dmhWeek }); } const dia = m.d.fc.kind === 'diario', q = dia ? p.reduce((a, c) => c[1] > a[1] ? c : a) : p.find(c => c[0] >= dk(Date.now())) || p[p.length - 1]; return Object.assign([...q], { say: !dia ? t.inaWeek : p.length > 1 && q === p[p.length - 1] && vig(m.d) && m.d.lv.d24 > .005 && q[1] > m.d.lv.v && p.every((c, i) => c[1] >= (i ? p[i - 1][1] : m.d.lv.v) - .005) ? t.inaUp : t.inaPeak }); };
// Pronóstico oficial del río Paraguay: un boletín en PDF a 7 días. Se enlaza el último mientras le queden días por delante.
const DMHP = 'https://www.meteorologia.gov.py/publicaciones/';
function dmhHtml(r, brief, m) {
  if (!r?.dmh) return ''; if (!r.bol) return brief ? '' : `<div><p>${t.noFc}</p></div>`;
  const p = D?.dmhfc, hace = p?.em ? (T(dk(Date.now())) - T(p.em)) / DAY : -1, ok = hace >= 0 && hace <= 7 && host(p.u);
  if (brief) return ok ? `<p class="sm"><b>${t.dmhT}</b>, ${day(p.em)}: ${A(p.u, t.dmhPdf)}</p>` : '';
  const pk = ok && m?.fc?.length && m.d.fc.src === 'dmh' ? inaPk(m) : null;
  return `<div><h3>${t.dmhT}</h3>${pk ? `<p>${f(pk.say, { v: M(pk[1]), d: day(pk[0]), lo: M(pk[2]), hi: M(pk[3]) })}</p>` : ''}${ok ? `<p>${A(p.u, t.dmhPdf)}</p><p class="sm">${f(t.dmhSay, { d: day(plus(p.em, 7)) })}</p>` : `<p>${okk('dmhfc') ? t.dmhNo : t.noFc}</p>`}<p class="src">${ok ? `${t.issued} ${day(p.em)}. ` : ''}${t.source}: ${A(DMHP, 'DMH Paraguay')}</p>${late('dmhfc')}</div>`;
}
// Represa Salto Grande: lo que anuncia para los puertos de río abajo. Concordia y Salto traen un nivel máximo; a los demás les sirve el caudal. Vencido, no se muestra.
const REP = ['concordia', 'salto', 'colon', 'paysandu', 'concepcion-del-uruguay'];
let vence = 0;
function repHtml(r, brief) {
  if (!REP.includes(r?.slug)) return ''; const p = D?.sg, ok = p && T(p.hasta) > Date.now() && host(p.u); if (!ok) return brief || !D ? '' : `<div><h3>${t.repT}</h3><p>${t.repNo}</p><p class="src">${t.source}: ${A(SGCT, 'Salto Grande (CTM)')}</p></div>`;
  const q = v => n(v, 0), l = ['concordia', 'salto'].filter(z => Number.isFinite(p[z])).map(z => f(t.repEn, { v: M(p[z]), n: bySlug[z].name })).join(', '), s = [l && f(t.repMax, { d: dh(p.hasta), l }), !l && p.q && f(t.repTo, { d: dh(p.hasta) }), p.q && f(p.q[0] == null ? t.repQ0 : p.q[0] === p.q[1] ? t.repQ1 : t.repQ, { a: p.q[0] == null ? '' : q(p.q[0]), b: q(p.q[1]) })].filter(Boolean).join(' '); if (!s) return ''; vence = T(p.hasta);
  const src = `${t.issued} ${day(p.at)}. ${t.source}: ${A(p.u, t.repPdf)}`;
  if (brief) return `<p class="sm"><b>${t.repT}.</b> ${s} <span class="src">${src}.</span></p>`;
  return `<div><h3>${t.repT}</h3><p>${s}</p>${p.entra != null && p.sale != null ? `<p class="sm">${f(t.repNow, { a: q(p.entra), b: q(p.sale) })}</p>` : ''}<p class="src">${src}</p>${late('salto')}</div>`;
}
// El pronóstico oficial se muestra aunque falte la medición de ese puerto.
const dmhSolo = (r, brief) => { const x = dmhHtml(r, brief) + repHtml(r, brief); return x && `<div class="fc">${x}</div>`; };
// Pronóstico oficial y referencia propia, debajo del gráfico; en la portada, el del INA ya está en "Ahora"
// El río pasó el margen del pronóstico: solo con una medición vigente, posterior al pronóstico y más alta que 24 horas antes. Si viene bajando, estar arriba es lo esperable.
// El pronóstico semanal trae la fecha, sin hora: ahí la medición tiene que ser de un día posterior.
const pasado = (d, hi) => vig(d) && (d.fc.kind === 'diario' ? T(d.lv.at) > T(d.fc.at) : dk(T(d.lv.at)) > dk(T(d.fc.at))) && d.lv.d24 > .005 && d.lv.v > hi;
function fcHtml(m0, brief) {
  const d = m0.d, l = [];
  if (m0.fc?.length && fcBad(d)) l.push(`<p class="sm">${t.inaPart}</p>`);
  if (m0.fc?.length && !brief && d.fc.src !== 'dmh') { const pk = inaPk(m0); l.push(`<div><h3>${t.ina}</h3><p>${f(pk.say, { v: M(pk[1]), d: day(pk[0]), lo: M(pk[2]), hi: M(pk[3]) })}</p>${pasado(d, pk[3]) ? `<p class="warn">${t.inaOver}</p>` : ''}<p class="src">${issued(d.fc)}. ${t.source}: ${A(INA, 'INA')}</p></div>`); }
  const dm = dmhHtml(bySlug[m0.q], brief, m0); if (dm) l.push(dm);
  const rp = repHtml(m0.r, brief); if (rp) l.push(rp);
  const lt = m0.tr?.[m0.tr.length - 1], z = lt && { d: day(lt.k), v: M(lt.v), lo: M(lt.lo), hi: M(lt.hi) };
  if (lt) l.push(brief ? `<p class="sm"><b>${t.ref}:</b> ${f(t.refSayT, z)} ${t.refWarn}${d.cal?.raro ? ' ' + t.refRare : ''}</p>${late('calc')}` : `<div><h3>${t.ref}</h3><p>${f(t.refSayT, z)}</p><p class="warn">${t.refWarn}</p>${d.cal?.raro ? `<p>${t.refRare}</p>` : ''}${whyHtml(d)}${late('calc')}</div>`);
  return l.length ? `<div class="fc">${l.join('')}</div>` : '';
}
// Un puerto argentino sin pronóstico del INA: se dice arriba del gráfico, no al final. Donde manda la marea se dice siempre, aunque falte la medición.
const mareaP = l => l.length ? `<p class="nota">${sel.length > 1 ? `<b>${l.map(m => h(m.r.name)).join(', ')}:</b> ` : ''}${t.tideP} ${A(SHN + 'pronostico.asp', t.tideF)}, ${A(SHN + 'AACRIOPLA.asp', t.tideA)}. ${t.source}: Servicio de Hidrografía Naval.</p>` : '';
const noInaP = m => m.r.marea ? mareaP([m]) : m.d && !m.fc?.length && m.d.lv.src !== 'dmh' && bySlug[m.q].cc === 'AR' ? `<p class="nota">${bySlug[m.q].fcIna ? t.inaPart : m.tr?.length ? t.noIna : t.noBoth}</p>` : '';
// Qué aporta cada dato a nuestra cuenta, en centímetros
function whyHtml(d) {
  const c = d.cal, nums = a => Array.isArray(a) && a.every(Number.isFinite); if (!Array.isArray(c?.c) || !c.c.length || !c.c.every(x => nums(x) && x.length === (c.up ? 5 : 2)) || c.up && !(Array.isArray(c.up) && c.up.every(u => Array.isArray(u) && u.length === 3 && nums(u.slice(1))) && Array.isArray(c.ll) && Number.isFinite(c.mm?.[0]) && nums(c.mm[1]) && c.c.every(x => x[0] <= c.mm[1].length))) return ''; const cols = [3, 7].map(k => c.c.find(x => x[0] === k)).filter(Boolean); if (!cols.length) cols.push(c.c[c.c.length - 1]);
  const pl = l => l.map(s => h(bySlug[s]?.name || s)).join(', '), row = (a, i) => `<tr><th scope="row">${a}</th>${cols.map(x => `<td>${cm(x[i] || 0)}</td>`).join('')}</tr>`, m = c.m, en = k => day(plus(c.d, k)); // fechas, no «en 7 días»: la cuenta puede ser de ayer. La lluvia prevista se usa hasta 6 días.
  return `<h4>${t.whyT}</h4><div class="scroll"><table class="why"><thead><tr><th></th>${cols.map(x => `<th>${en(x[0])}</th>`).join('')}</tr></thead><tbody>${row(t.wPace, 1)}${c.up ? row(`${t.wUp}<small>${c.up.map(u => `${h(bySlug[u[0]]?.name || u[0])}: ${M(u[1])} (${f(t.w3d, { x: cm(u[2]) })})`).join('<br>')}</small>`, 2) + row(`${f(t.wRain, { d: en(0) })}<small>${n(c.mm[0], 0)} mm. ${pl(c.ll)}</small>`, 3) + row(`${t.wNext}<small>${cols.map(x => `${f(t.wTo, { d: en(Math.min(x[0], 6)) })}: ${n(c.mm[1][x[0] - 1], 0)} mm`).join('. ')}. ${pl(c.ll)}</small>`, 4) : ''}</tbody><tfoot><tr><th scope="row">${t.wSum}</th>${cols.map(x => `<td>${cm(x.slice(1).reduce((a, b) => a + b, 0))}</td>`).join('')}</tr></tfoot></table></div><details><summary>${t.howCalc}</summary><div class="stack sm"><p>${c.up ? t.refHow : t.refHow0}</p>${nums(m?.[0]) ? `<p>${m[1] ? f(t.refTest, { a: n(m[0][1], 0), b: n(m[1][1], 0), c: n(m[0][0], 0), e: n(m[1][0], 0) }) : f(t.refTest3, { a: n(m[0][1], 0), c: n(m[0][0], 0) })}</p>` : ''}</div></details><p class="src">${t.source}: ${[...new Set([d.lv.src === 'dmh', ...(c.up || []).map(u => !!bySlug[u[0]]?.dmh)])].sort().map(x => x ? A(DMH, 'DMH Paraguay') : A(PNA, 'Prefectura Naval')).concat(c.up ? A(OM, 'Open-Meteo') : []).join(', ')}</p>`;
}
// Cuál se acercó más: error medio de los últimos 30 días. Con los dos, solo cuentan los días en que están ambos
function cmpHtml(m) {
  const H = HI[m.q]; if (!m.d) return ''; if (H?.bad && !H.ok) return `<p class="sm mut">${t.cmpBad}</p>`; if (!H?.ok || !H.calc.length && !H.ina.length) return ''; const ls = leads(m), chips = !ls.length ? '' : `<p class="sm" style="margin-top:14px">${bySlug[m.q].fcIna ? t.cmpSay : t.cmpSay1}</p><div class="chips" style="margin-top:8px">${ls.map(k => `<button data-lead="${k}" aria-pressed="${k === m.n}">${ago1(k)}</button>`).join('')}</div>`;
  const td = dk(Date.now()), in30 = o => o.k < td && o.k >= plus(td, -30) && Number.isFinite(H.obs[o.k]), I0 = bySlug[m.q].fcIna; let some = 0;
  const cell = (s, win) => s.n ? `<td${win ? ' class="win"' : ''}><b>${n(s.mae * 100, 0)} cm</b>${win ? ` <span class="pill pB">${t.cmpNear}</span>` : ''}<small>${Math.abs(s.bias) < .005 ? t.cmp0 : f(s.bias < 0 ? t.cmpLow : t.cmpHigh, { x: n(Math.abs(s.bias) * 100, 0) })}${s.rated ? `<br>${f(t.cmpIn, { a: s.inside, b: s.rated })}` : ''}</small></td>` : '<td>–</td>';
  let falta = 0; const rows = leads(m, 30).map(k => {
    const a = PURE.ahead(H.ina, k).filter(in30), b = PURE.ahead(H.calc, k).filter(in30), both = b.filter(o => a.some(q => q.k === o.k)), A1 = PURE.score(a.filter(o => both.some(q => q.k === o.k)), H.obs), use = A1.n >= 3; if (use) some++;
    const B1 = PURE.score(use ? both : b, H.obs), d = use ? A1.mae - B1.mae : 0; if (I0 && !use && B1.n) falta++; return A1.n || B1.n ? `<tr><th scope="row">${ago1(k)}</th>${I0 ? cell(use ? A1 : { n: 0 }, d < -.005) : ''}${cell(B1, d > .005)}</tr>` : '';
  }).join('');
  // Primer día con datos guardados en el momento; lo anterior se leyó o se calculó después. null si ya no queda nada de eso.
  const live = l => { const z = l.filter(i => i[2]), v = l.find(i => !i[2] && (!z.length || i[0] > z[z.length - 1][0])); return !z.length ? null : [v ? v[0] : plus(z[z.length - 1][0], 1), !!v]; }, since = I0 && live(H.ina), mine = live(H.calc);
  return `${chips}${m.week && m.n < 4 && [4, 7].every(k => hayEn(H.ina, k, days)) ? `<p class="nota">${t.cmpWeek}</p>` : ''}${rows ? `<h3 style="margin-top:20px">${I0 ? t.cmpT : t.cmpT1}</h3><p class="sm mut">${I0 ? t.cmpErr : t.cmpErr1}</p><div class="scroll"><table class="cmp"><thead><tr><th>${t.cmpLead}</th>${I0 ? '<th>INA</th>' : ''}<th>${t.refS}</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}<p class="src">${[rows && falta ? t.cmpDash : '', I0 && rows && !some ? t.cmpFew : '', since ? f(since[1] ? t.cmpRead : t.cmpRead0, { d: day(since[0]) }) : '', mine ? f(t.cmpRe, { d: day(mine[0]) }) : ''].filter(Boolean).join(' ')}</p>`;
}
const legendHtml = m0 => `${noInaP(m0)}<div class="legend cx">${m0.obs ? `<span><i></i>${t.observed}</span>` : ''}${m0.fc?.length || m0.pi?.length ? `<span><i class="f"></i>${fcN(m0) === 'DMH' ? t.dmhL : t.ina}</span>` : ''}${m0.tr?.length || m0.pc?.length ? `<span><i class="r"></i>${t.ref}</span>` : ''}${days > 45 ? '' : `<span><i class="bar p"></i>${t.rainW}: ${t.past.toLowerCase()}</span><span><i class="bar n"></i>${t.ahead.toLowerCase()}</span>`}</div>`;
// Resumen de la portada: el gráfico de esta zona, sus fuentes y lo que se espera
function graphBrief() {
  if (!D) return `<p>${t.loading}</p>`;
  sel.length = 0; addSel(R.slug); const m0 = model(R.slug), x = m0.d?.lv, w = wxOf(R);
  return `${m0.q && m0.q !== R.slug ? `<p style="margin-bottom:8px"><b>${h(f(t.refGauge, { n: bySlug[m0.q].name, km: R.refKm }))}.</b></p>` : ''}${legendHtml(m0)}<div class="chart" data-src="${sel.join()}|${days}|${modo()}"></div><p class="src">${x ? `${t.level}: ${srcA({ ...x, r: bySlug[m0.q] })}, ${at({ ...x, r: bySlug[m0.q] })}. ` : ''}${t.rainW}: ${A(OM, 'Open-Meteo')}${w ? ', ' + dh(w.at) : ''}.${m0.fc?.length ? ` ${fcN(m0) === 'DMH' ? t.dmhL : t.ina}: ${fcA(m0.d.fc)}, ${issued(m0.d.fc).toLowerCase()}.` : ''}</p>${m0.d ? fcHtml(m0, 1) : dmhSolo(R, 1)}`;
}
function graphHtml() {
  if (!D) return `<p>${t.loading}</p>`;
  if (!sel.length) { (new URLSearchParams(location.search).get('z') || (R ? R.slug : 'formosa,clorinda,corrientes')).split(',').forEach(addSel); if (!sel.length) addSel('formosa'); }
  tope(); const ms = sel.map(model), many = ms.length > 1, m0 = ms[0], gr = {};
  for (const r of C.regions) if (!sel.includes(r.slug)) (gr[r.cc === 'AR' ? `${r.prov}, ${C.country.AR}` : C.country[r.cc]] ??= []).push(r);
  let b = `<div class="chips zs">${ms.map(m => `<span class="zone">${many ? `<i class="sw" style="background:${m.col}"></i>` : ''}${h(m.r.name)}${many ? `<button data-rm="${m.s}" aria-label="${h(f(t.remove, { n: m.r.name }))}">×</button>` : ''}</span>`).join('')}${sel.length < MAX ? `<select id="addz" aria-label="${t.addZone}"><option value="">+ ${t.addZone}</option>${Object.entries(gr).map(([k, a]) => `<optgroup label="${h(k)}">${a.map(r => `<option value="${r.slug}">${h(r.name)}${whose(r.slug) ? '' : ` (${t.onlyRain})`}</option>`).join('')}</optgroup>`).join('')}</select>` : `<span class="mut sm">${t.maxZ}</span>`}</div>
  <div class="chips">${[7, 14, 45, ...!many && HI[m0.q]?.ok && Object.keys(HI[m0.q].obs).length > 90 || days > 45 ? [365] : []].map(k => `<button data-days="${k}" aria-pressed="${k === days}">${k > 300 ? t.year1 : f(t.days, { n: k })}</button>`).join('')}${many ? `${canE() ? `<button data-mode="e" aria-pressed="${modo() === 'e'}" class="sep">${t.mE}</button>` : ''}<button data-mode="r" aria-pressed="${modo() === 'r'}">${t.mR}</button>` : ''}</div>`;
  if (!many) b += legendHtml(m0);
  else b += `<p class="sm mut" style="margin-bottom:8px">${t.whyRel}${canE() ? '' : ' ' + t.noCanE}</p>${mareaP(ms.filter(m => m.r.marea))}`;
  b += `<div class="chart" data-src="${sel.join()}|${days}|${modo()}"></div>${many ? '' : cmpHtml(m0)}<details><summary>${t.table}</summary>${tableHtml(ms)}</details><ul class="facts">${ms.map(facts).join('')}</ul><details><summary>${t.howRead}</summary><p class="sm">${sel.some(z => lv(bySlug[z]).pub) ? t.pubNote + ' ' : ''}${t.dailyMean} ${t.wxNote}</p></details>`;
  if (!many) b += m0.d ? fcHtml(m0) : dmhSolo(m0.r);
  return b;
}
function tableHtml(ms) {
  if (ms.length === 1 && ms[0].d) {
    const m = ms[0], td = dk(Date.now()), rows = [], at = (l, k) => l?.find(p => p.k === k), v = p => p ? `${M(p.v)}${p.em || p.lo == null ? '' : `<small>${n(p.lo)}–${n(p.hi)}</small>`}` : '', ks = new Set([...m.obs, ...(m.fc || []), ...(m.tr || []), ...[...(m.pi || []), ...(m.pc || [])].filter(p => p.k >= plus(td, -days))].map(p => p.k)); for (const p of m.rain) if (T(p[0]) >= T(plus(td, -days))) ks.add(p[0]);
    for (const k of [...ks].sort().reverse()) { const o = at(m.obs, k), w = m.rain.find(p => p[0] === k); rows.push(`<tr><th scope="row">${day(k)}${k > td ? ` (${t.ahead.toLowerCase()})` : ''}</th><td>${o ? M(o.v) : ''}</td><td>${v(at(m.fc, k) || at(m.pi, k))}</td><td>${v(at(m.tr, k) || at(m.pc, k))}</td><td>${w ? n(w[1], 0) : ''}</td></tr>`); }
    const viejos = [[m.pi, fcN(m)], [m.pc, t.refS]].filter(([l]) => l?.some(p => p.k >= plus(td, -days))).map(q => q[1]);
    return `<div class="scroll"><table><thead><tr><th>${t.date}</th><th>${t.observed}${m.q !== m.s ? ` (${h(bySlug[m.q].name)})` : ''}</th><th>${fcN(m)}</th><th>${t.refS}</th><th>${t.rainW} (mm)</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>${viejos.length ? `<p class="src">${f(t.tabPast, { n: ago1(m.n), c: viejos.join(', ') })}</p>` : ''}`;
  }
  const td = dk(Date.now()), rows = []; for (let i = 6; i >= -Math.min(days, 45); i--) {
    const k = plus(td, i), c = ms.map(m => { const o = m.obs?.find(p => p.k === k), q = m.fc?.find(p => p.k === k), z = m.tr?.find(p => p.k === k), w = m.rain.find(p => p[0] === k); return `<td>${o ? M(o.v) : q ? `${n(q.lo)}–${n(q.hi)} INA` : z ? `${n(z.lo)}–${n(z.hi)}*` : ''}</td><td>${w ? n(w[1], 0) : ''}</td>`; }).join('');
    if (/\d/.test(c.replace(/<[^>]+>/g, ''))) rows.push(`<tr><th scope="row">${day(k)}${i > 0 ? ` (${t.ahead.toLowerCase()})` : ''}</th>${c}</tr>`);
  }
  return `<div class="scroll"><table><thead>${ms.length > 1 ? `<tr><th></th>${ms.map(m => `<th colspan="2">${h(nmL(m))}</th>`).join('')}</tr>` : ''}<tr><th>${t.date}</th>${ms.map(() => `<th>${t.height}</th><th>${t.rainW} (mm)</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>${ms.some(m => m.tr?.length) ? `<p class="src">* ${t.ref}</p>` : ''}`;
}
// En la portada abierta con "Inicio", la dirección conserva ?todo=1: así, al recargar, no salta a la zona guardada.
const todo = () => SEC === 'home' && Q.has('todo');
function sync() { if (R && SEC === 'home') return; const q = new URLSearchParams(todo() ? 'todo=1' : ''); if (!(R && sel.length === 1 && sel[0] === R.slug)) q.set('z', sel.join()); if (sel.length > 1 && modo() !== 'e') q.set('m', mode); if (days !== 14) q.set('d', days); const s = q.toString().replace(/%2C/g, ','); history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); }

// --- Tiempo
const wc = c => !Number.isFinite(c) ? t.noInfo : t['w' + (c === 0 ? 0 : c <= 3 ? 1 : c <= 48 ? 2 : c <= 57 ? 3 : c <= 67 ? 4 : c <= 77 ? 5 : c <= 82 ? 6 : c <= 86 ? 5 : 7)];
const tiOf = w => { const i = PURE.todayIdx(w.days, hoy(R)); return i < 0 ? w.days.length : i; };
function barsHtml(w) {
  const ti = tiOf(w), mx = Math.max(10, ...w.days.map(d => d[1] || 0));
  return `<h3>${t.rainChart}</h3><div class="legend"><span><i class="bar p"></i>${t.past}</span><span><i class="bar n"></i>${t.ahead}</span></div>
  <div class="bars">${w.days.map((d, i) => `<div class="${i < ti ? 'p' : ''}${i === ti ? ' t' : ''}">${d[1] >= .5 ? n(d[1], 0) : ''}<i style="height:${(d[1] || 0) / mx * 84}%"></i></div>`).join('')}</div><div class="bx">${w.days.map((d, i) => i === ti ? `<b>${+d[0].slice(8)}</b>` : `<span>${+d[0].slice(8)}</span>`).join('')}</div>`;
}
function rainHtml() {
  const w = wxDays(R), now = wxOf(R); if (!w) return `<p>${D ? t.noInfo : t.loading}</p>${late('weather')}`;
  const ti = tiOf(w), mm = v => n(v, v < 10 && v % 1 ? 1 : 0);
  let b = `${now ? `<div class="wx"><div><p class="num">${deg(w.t)}</p><span>${t.tmp}${w.ap == null ? '' : `. ${t.feels}: ${deg(w.ap)}`}. ${wc(w.code)}, ${hm(w.at)}</span></div><div><p class="num">${mm(w.p24)} mm</p><span>${t.last24}</span></div><div><p class="num">${mm(w.n24)} mm</p><span>${t.next24}</span></div><div><p class="num">${mm(w.p)} mm</p><span>${t.rainNow}</span></div><div><p class="num">${n(w.g, 0)} km/h</p><span>${t.gust}</span></div></div>` : ''}${barsHtml(w)}`;
  const list = `<table><thead><tr><th>${t.date}</th><th>${t.rain}</th><th>mm</th><th>%</th><th>${t.tmp} (°C)</th></tr></thead><tbody>${w.days.slice(ti).map((d, i) => `<tr><td>${i ? day(d[0]) : t.today}</td><td>${wc(d[3])}</td><td>${mm(d[1])}</td><td>${n(d[2], 0)}</td><td>${n(d[4], 0)} / ${n(d[5], 0)}</td></tr>`).join('')}</tbody></table>`;
  return `${b}<div style="margin-top:18px">${list}</div>` + `<p class="src" style="margin-top:10px">${t.wxNote} ${t.source}: ${A(OM, 'Open-Meteo')}, ${dh(w.at)}</p>${late('weather')}`;
}

// Portada de una zona sin río medido: la lluvia por día y el calor de la semana
function rainBrief() {
  const w = wxDays(R); if (!w) return `<p>${D ? t.noInfo : t.loading}</p>${late('weather')}`;
  return `${barsHtml(w)}<div style="margin-top:22px">${feelsHtml(1)}</div><p class="src" style="margin-top:10px">${t.source}: ${A(OM, 'Open-Meteo')}, ${dh(w.at)}</p>${late('weather')}`;
}
const callBrief = () => { const k = R.shelters?.length, b = R.barrios?.length; return `${phones(R.phones, 0, 1)}<p class="src" style="margin-top:8px">${t.callTap}${srcs(R.phones) ? ` ${t.source}: ${srcs(R.phones)}` : ''}</p>${k || b ? `<div class="btns" style="margin-top:12px"><a class="btn" href="${url(R.slug, 'evac')}">${[k && t.shelters, b && t.barrios].filter(Boolean).join(' · ')}</a></div>` : ''}`; };
function newsBrief() {
  const near = (D?.news || []).filter(inScope).slice(0, 3), l = near.length ? near : (D?.news || []).filter(land).slice(0, 3);
  return `<ul class="news">${l.map(x => item(x)).join('') || `<li><span>${D ? t.noNews : t.loading}</span></li>`}</ul>${late(['AR', 'PY'].includes(R.cc) ? 'news' : 'news2')}`;
}
const sitU = cc => url('', 'sit') + (C.sitSlug[cc] ? C.sitSlug[cc] + '/' : '');
const moreHtml = () => `<h2 class="h2s">${t.moreT}</h2><div class="btns">${['board', 'map', 'heat'].map(k => `<a class="btn" href="${url(R.slug, k)}">${t[k]}</a>`).join('')}<a class="btn" href="${url('', 'atlas')}?z=${R.slug}">${t.atlas}</a><a class="btn" href="${sitU(R.cc)}">${h(f(t.sitN, { n: C.country[R.cc] }))}</a></div>${fixed() ? '' : `<p class="sm mut" style="margin-top:14px;max-width:62ch">${h(f(t.mineKeep, { n: R.name }))}</p>`}`;

// --- Calor, sequía y otros peligros
function feelsHtml(brief) {
  const w = wxDays(R), i = PURE.todayIdx(w?.days, hoy(R)); if (i < 0) return `<p>${D ? t.rNoData : t.loading}</p>`;
  return `<h3>${t.feels7}</h3><ol class="d7">${w.days.slice(i, i + 7).map((d, k) => `<li class="${d[7] >= 41 ? 'hot' : ''}"><span>${k ? day(d[0]) : t.today}</span><b class="num">${deg(d[7])}</b><small>${n(d[4], 0)}–${n(d[5], 0)}°</small></li>`).join('')}</ol><p class="sm"><i class="sw hotk"></i>${t.danger}. ${t.tmpS}</p>${brief ? '' : `<p class="src">${t.wxNote} ${t.source}: ${A(OM, 'Open-Meteo')}, ${dh(w.at)}</p>${late('weather')}`}`;
}
function dryHtml() {
  const d = dryOf(R); if (!d) return `<h3>${t.dryT}</h3><p>${D ? t.noInfo : t.loading}</p>`;
  return `<h3>${t.dryT}</h3>${[[30, d.r30, d.n30], [90, d.r90, d.n90]].map(([k, r, m]) => { const p = m > 0 ? Math.round(100 * r / m) : null; return `<div class="dry"><p><b>${f(t.dryRow, { n: k })}</b>: ${f(t.drySay, { r: n(r, 0), n: n(m, 0) })}${p == null ? '' : ` (${n(p, 0)} %)`}</p><div class="meter"><i style="width:${Math.min(100, p ?? 0)}%"></i></div></div>`; }).join('')}${d.n90 < 60 ? `<p class="sm">${t.dryLow}</p>` : ''}<p class="src">${t.dryNote} ${t.source}: ${A(OM, 'Open-Meteo')}, ${A(POWER, 'NASA POWER')}, ${day(d.at)}</p>${late('dry')}`;
}
function quakesHtml() {
  const l = D?.quakes && (fresh('quakes') || D.quakes.length) && PURE.quakesNear(D.quakes, R);
  return `<h3>${t.quakeT}</h3>${l ? (l.length ? `<ul class="list">${l.slice(0, 8).map(q => `<li><b>${f(t.quakeSay, { m: n(q.m, 1), km: q.km })}</b><p>${dh(q.at)}${q.z == null ? '' : ', ' + f(t.quakeDeep, { z: n(q.z, 0) })}. ${A(q.u, 'USGS')}</p></li>`).join('')}</ul>` : `<p>${fresh('quakes') ? t.quakeNone : t.noInfo}</p>`) : `<p>${D ? t.noInfo : t.loading}</p>`}<p class="src">${t.source}: ${A('https://earthquake.usgs.gov/', 'USGS')}${D?.checked.quakes ? `. ${t.checked}: ${dh(D.checked.quakes)}` : ''}</p>${late('quakes')}`;
}
const gd = l => `<ul class="list">${l.map(x => `<li><b>${C.country[x.cc]}: ${h(t['g' + x.ty] || '').toLowerCase()}</b> <span class="uv">${t['g' + x.lvl] || h(x.lvl)}</span><p class="mut sm">${t.until}: ${day(String(x.to).slice(0, 10))}. ${A(x.u, 'GDACS')}</p></li>`).join('')}</ul>`;
const gdOk = () => (D?.gdacs || []).filter(x => C.country[x.cc] && t['g' + x.ty] && host(x.u));
const agHtml = () => `<h3>${f(t.agT, { n: C.country[R.cc] })}</h3><ul class="list">${(C.agencies[R.cc] || []).map(([a, u, k]) => `<li>${A(u, a)}<br><span class="mut sm">${t['ag' + k]}</span></li>`).join('')}</ul>`;
const amaruHtml = () => `<h3>${A('https://amaruapp.com/', t.amaru)}</h3><p class="sm mut">${t.amaruSay}</p>`;
function hazards() {
  const HZ = ['calor', 'sequia', 'luz', 'incendio', 'deslizamiento'], nw = (D?.news || []).filter(x => (inScope(x) || land(x)) && x.tags.some(k => HZ.includes(k))).slice(0, 8), g = gdOk().filter(x => x.cc === R.cc);
  return `<div class="two" style="margin-top:28px"><div>${dryHtml()}</div><div>${quakesHtml()}</div><div><h3>${t.hazNews}</h3><ul class="news" style="margin-top:8px">${nw.map(x => item(x)).join('') || `<li><span>${D ? t.noNews : t.loading}</span></li>`}</ul></div><div><h3>${t.others}</h3><p class="sm mut">${t.othersNote}</p>${g.length ? gd(g) : `<p>${!D ? t.loading : fresh('gdacs') ? f(t.gNone, { n: C.country[R.cc] }) : t.noInfo}</p>`}</div><div><h3>${t.tipsHeat}</h3><ul class="ck">${C.heatTips.map(x => `<li>${x}</li>`).join('')}</ul><p class="src">${t.source}: ${A(C.who, L === 'es' || L === 'pt' ? 'OMS' : 'WHO')}</p></div><div>${agHtml()}</div></div>`;
}

// --- Evacuación
const srcs = l => [...new Map(l.filter(o => o.src).map(o => [o.src.u, o.src])).values()].map(S).join('; ');
const tel = s => s.replace(/[^\d+]/g, '');
const phLine = r => r.phones.slice(0, 4).map(p => `<a href="tel:${tel(p.n)}">${h(p.n)}</a> ${h(tx(p).toLowerCase())}`).join(', ');
const phones = (list, loc, mini) => `<div class="phones${loc ? ' loc' : ''}${mini ? ' mini' : ''}">${list.map(p => `<a href="tel:${tel(p.n)}"><span class="num">${h(p.n)}</span><span>${h(tx(p))}</span></a>`).join('')}</div>`;
const callHtml = () => `${phones(R.phones)}${R.phNo ? `<p class="sm" style="margin-top:8px">${h(f(t.phNo, { x: tx(R.phNo), n: R.phones[0].n }))}</p>` : ''}${R.local ? `<div style="margin-top:10px">${phones(R.local, 1)}</div>` : ''}<p class="src" style="margin-top:8px">${t.callTap}${srcs([...R.phones, ...(R.local || [])]) ? ` ${t.source}: ${srcs([...R.phones, ...(R.local || [])])}` : ''}</p>`;
const maps = (la, lo) => `https://www.google.com/maps/search/?api=1&query=${la},${lo}`;
const shelterHtml = () => `<h3>${t.shelters}</h3>` + (R.shelters ? `<ul class="list">${R.shelters.map(s => `<li><b>${h(s.name)}</b><p>${h(tx(s))}</p><div class="acts">${s.lat ? `<a href="${maps(s.lat, s.lon)}" target="_blank" rel="noopener">${t.openMap}</a>` : ''}${s.tel ? `<a href="tel:${tel(s.tel)}">${h(s.tel)}</a>` : ''}</div><p class="src">${t.source}: ${S(s.src)}</p></li>`).join('')}</ul><p class="sm mut">${t.shelterNote}</p>` : `<p>${f(t.noShelters, { p: R.cc === 'AR' ? '103' : R.phones[0].n })}</p>`);
const barrioHtml = () => `<h3>${t.barrios}</h3>` + (R.barrios ? ['agua', 'riesgo'].map(k => { const l = R.barrios.filter(b => b.st === k); return l.length ? `<p style="margin-top:10px"><i class="mk ${k}"></i> ${k === 'agua' ? t.bAgua : t.bRiesgo}</p><ul class="tagb">${l.map(b => `<li><i class="mk ${k}"></i>${h(b.name)}</li>`).join('')}</ul>` : ''; }).join('') + `<p class="src" style="margin-top:10px">${t.barriosNote} ${t.source}: ${[...new Map(R.barrios.map(b => [b.src.u, b.src])).values()].map(S).join('; ')}</p>` : `<p>${t.noBarrios}</p>`);
const crossHtml = () => R.cross ? `<div><h3>${t.crossings}</h3><ul class="list">${R.cross.map(c => `<li><b>${h(c.name)}</b><p><span class="pill p${c.open ? 'B' : 'E'}">${h(tx(c.s))}</span> ${c.note ? h(tx(c.note)) : ''}</p></li>`).join('')}</ul><p class="src">${t.source}: ${S(R.cross[0].src)}</p></div>` : '';
// Rutas nacionales cerca, también acá: antes de salir hay que saber si se puede pasar.
function roadEvac() {
  // Solo rutas del propio país: en Paraguay, las de Argentina confundirían a quien tiene que salir.
  const q = R.cc === 'AR' && roadsOf(), o = { AR: VIA, UY: UYR }[R.cc], l = q ? [...q.l].sort((a, b) => (b.s === 'cut') - (a.s === 'cut')) : [];
  return `<div><h3>${t.rdT}</h3>${!q ? `<p>${o ? f(t.rdOff, { s: A(o[1], o[0]) }) : f(t.rdSin, { c: C.country[R.cc] })}</p>` : `${l.length ? `<ul class="list">${l.map(x => `<li><span class="pill p${x.s === 'cut' ? 'E' : 'A'}">${I.warn}${rdTag(x)}</span> <b>${h(`RN ${x.r}, ${x.t}`)}</b><p lang="es">${h(x.o)}</p>${x.up ? `<p class="src">${t.rdUp}: ${dh(x.up)}</p>` : ''}</li>`).join('')}</ul>` : `<p>${rdClear(q) ? t.rdNone : `<b>${t.nRdQ}</b>`}</p>`}${rdGap(q)}`}
    <p class="sm" style="margin-top:8px"><b>${f(t.rdAsk, { p: `<a href="tel:${R.cc === 'AR' ? 103 : tel(R.phones[0].n)}">${R.cc === 'AR' ? 103 : h(R.phones[0].n)}</a>` })}</b></p>${q ? `<p class="acts"><a href="${url(R.slug, 'map')}#s-roads">${t.rdMap}</a></p><p class="src">${t.nRdHow} ${t.source}: ${A(D.roads.u, 'Vialidad Nacional')}, ${dh(D.roads.at)}</p>${late('roads')}` : ''}</div>`;
}
const evacFull = () => `<div class="two" style="margin-top:26px"><div>${shelterHtml()}</div>${roadEvac()}<div>${barrioHtml()}</div><div><h3>${t.steps}</h3><ol class="st">${C.steps.map(s => `<li>${s}</li>`).join('')}</ol>${`<p class="src">${t.basedOn}: ${srcs((C.tipSrc[R.cc] || C.tipSrc.x).map(src => ({ src })))}</p>`}</div><div><h3>${t.kit}</h3><ul class="ck">${C.kit.map(s => `<li>${s}</li>`).join('')}</ul></div>${crossHtml()}${R.donate ? `<div><h3>${t.donate}</h3><ul class="list">${R.donate.map(s => `<li><b>${h(s.name)}</b><p>${h(tx(s))}</p>${s.tel ? `<a href="tel:${tel(s.tel)}">${h(s.tel)}</a>` : ''}<p class="src">${t.source}: ${S(s.src)}</p></li>`).join('')}</ul></div>` : ''}${(R.slug === 'formosa' || R.slug === 'clorinda') && !old(C.networkSrc.d, 30) ? `<div><h3>${t.network}</h3><p>${t.networkSay}</p><p class="src">${t.source}: ${S(C.networkSrc)}</p></div>` : ''}</div>`;

// --- Noticias y redes
const TP = ['evacuacion', 'defensa', 'nivel', 'ruta', 'lluvia', 'ayuda', 'calor', 'sequia', 'luz', 'incendio', 'deslizamiento'];
// Noticia del país que no nombra ninguna zona
const land = x => !!R && !x.regs?.length && x.cc === R.cc;
const inScope = x => { if (!R) return true; const s = scope === 'only' ? [R.slug] : [R.slug, ...R.near.map(o => o.slug)]; return (x.regs || []).some(r => s.includes(r)); };
const when = s => s.length === 10 ? day(s) : dh(s) + (Math.abs(Date.now() - new Date(s) - DAY / 2) < DAY / 2 ? ` (${ago(s)})` : '');
const item = (x, soc) => !host(x.u) ? '' : `<li><a class="t" href="${h(x.u)}" target="_blank" rel="noopener">${soc ? `<span class="uv">${x.rel === 'medio' ? t.media : t.unver}</span> ` : ''}${h(soc && x.es ? tx(x) : x.t)}</a><span class="m">${soc ? `${h(x.net)}, ` : ''}${h(x.by)} (${h(host(x.u))}), ${when(x.at)}${x.regs?.length ? ', ' + x.regs.filter(s => bySlug[s]).slice(0, 3).map(s => h(bySlug[s].name)).join(', ') : C.country[x.cc] ? ', ' + C.country[x.cc] : ''}</span><button class="ico" data-link="${h(x.u)}" data-t="${h(soc && x.es ? tx(x) : x.t)}" aria-label="${t.share}">${I.share}</button></li>`;
function newsHtml(full) {
  const k = full ? 40 : 4, tp = x => !topic || x.tags.includes(topic), nw = (D?.news || []).filter(x => inScope(x) && tp(x)).slice(0, k), nl = scope === 'only' ? [] : (D?.news || []).filter(x => land(x) && tp(x)).slice(0, full ? 20 : nw.length ? 2 : 5), so = [...C.social, ...(D?.links || []), ...(D?.social || [])].filter(x => inScope(x) || (scope !== 'only' && land(x))).sort((a, b) => a.at.slice(0, 19) < b.at.slice(0, 19) ? 1 : -1).slice(0, k), q = R ? `${R.name.replace(/ \(.*/, '')} ${R.hasLevel ? 'inundación' : R.cc === 'BR' ? 'emergência chuva calor' : 'emergencia'}` : 'El Niño inundaciones', e = encodeURIComponent;
  const nets = [['Instagram', `https://www.instagram.com/explore/search/keyword/?q=${e(q)}`], ['Threads', `https://www.threads.com/search?q=${e(q)}&filter=recent`], ['Facebook', `https://www.facebook.com/search/posts?q=${e(q)}`], ['X', `https://x.com/search?q=${e(q)}&f=live`], ['TikTok', `https://www.tiktok.com/search/video?q=${e(q)}`], ['YouTube', `https://www.youtube.com/results?search_query=${e(q)}&sp=CAI%253D`]];
  return (full ? `<div class="chips">${R?.near.length ? `<button data-scope="near" aria-pressed="${scope === 'near'}">${t.withNear}</button><button data-scope="only" aria-pressed="${scope === 'only'}">${f(t.only, { n: h(R.name) })}</button>` : ''}</div>${R?.near.length && scope === 'near' ? `<p class="sm mut" style="margin-bottom:12px">${t.nearT2}: ${R.near.map(o => `${h(bySlug[o.slug].name)} (${o.km} km)`).join(', ')}</p>` : ''}<div class="chips"><button data-topic="" aria-pressed="${!topic}">${t.anyTopic}</button>${TP.map(x => `<button data-topic="${x}" aria-pressed="${topic === x}">${t['t' + x]}</button>`).join('')}</div>` : '')
    + `<div class="two"><div><h3>${t.latest}</h3><ul class="news" style="margin-top:8px">${nw.map(x => item(x)).join('') || `<li><span>${D ? t.noNews : t.loading}</span></li>`}</ul>${late(R && !['AR', 'PY'].includes(R.cc) ? 'news2' : 'news')}${nl.length ? `<h3 style="margin-top:20px">${f(t.newsLand, { n: C.country[R.cc] })}</h3><ul class="news" style="margin-top:8px">${nl.map(x => item(x)).join('')}</ul>` : ''}</div><div><h3>${t.social}</h3><p class="sm mut">${t.socialNote}</p><ul class="news" style="margin-top:8px">${so.map(x => item(x, 1)).join('') || `<li><span>${D ? t.noNews : t.loading}</span></li>`}</ul>${late('social')}<h3 style="margin-top:20px">${t.liveSearch}</h3><p class="sm mut">${t.liveNote}</p><div class="nets">${nets.map(([a, u]) => `<a class="btn" href="${h(u)}" target="_blank" rel="noopener">${a}</a>`).join('')}</div></div></div>`;
}
const botReady = () => typeof D?.bot === 'string' && /^[A-Za-z0-9_]{5,32}$/.test(D.bot);
const medidor = SEC === 'est' && C.med.find(m => m.slug === B.est);
function botHtml() {
  const r = R || medidor;
  if (!botReady() || (R ? !R.bot : r.marea && r.a == null && r.e == null)) return '';
  const info = !R ? (r.marea ? t.estBotMarea : t.estBot) : R.cc === 'PY' ? (R.hasLevel ? t.botRiverPY : t.botNewsPY) : (R.gauge || R.ref ? t.botRiver : t.botNews).replace(R.vial ? '' : t.botRut, '');
  const link = `https://t.me/${D.bot}?start=${encodeURIComponent(r.slug)}`;
  return `<aside class="box nf" style="margin-top:16px"><h3>${h(f(R ? t.botTitle : t.estBotT, { n: r.name }))}</h3><p>${h(info)}</p>
    <div class="btns"><a class="btn pri" href="${h(link)}" target="_blank" rel="noopener">${h(t.botJoin)}</a></div>
    <p class="sm mut" style="margin-top:8px">${h(t.botWarn)} ${h(t.botPriv)}</p></aside>`;
}

// --- Muro: uno por zona. Sin zona, la página es la entrada para elegirla.
let form0, P = null, pins = [], hrs = 0, more = false, fail = false, shutd = false, Z = null; const own = new Set(), repd = new Set();
const live = p => !p.until || new Date(p.until) > Date.now(), span = () => !hrs ? t.bSome : f(hrs % 24 || hrs < 72 ? t.bHours : t.days, { n: hrs % 24 || hrs < 72 ? hrs : hrs / 24 });
const cnt = k => k === 1 ? t.bCount1 : f(t.bCount, { n: k });
const formHtml = () => `${H1(h(f(t.bOf, { n: R.name })), 'board', t.board)}<p style="max-width:62ch">${t.bIntro}</p><div class="al-l">${I.warn}<span>${f(t.bEmerg, { p: phLine(R) })}</span></div>
  <details class="wr"><summary class="btn pri">${t.bNew}</summary><form id="bf"><label>${t.bText}<textarea name="txt" rows="4" maxlength="500" required></textarea></label><div class="two2"><label>${t.bName}<input name="name" maxlength="40" autocomplete="off" required></label><label>${t.bPlace}<input name="place" maxlength="40" autocomplete="off"></label></div><input name="web" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="sm">${t.bRules}</p><p class="sm mut">${t.bPriv}</p><button class="btn pri">${t.bSend}</button></form></details><p id="bmsg" role="status"></p>`;
const postsHtml = () => `${shutd ? lateP(t.eclosed) : ''}${fail && P ? lateP(t.bFail) : ''}${pins.some(live) ? `<ul class="pins">${pins.filter(live).map(p => `<li><b>${t.bAdmin}</b><p class="tx">${h(p.txt)}</p><p class="sm"><time datetime="${h(p.at)}">${dh(p.at)} (${ago(p.at)})</time></p></li>`).join('')}</ul>` : ''}<ul class="posts">${(P || []).filter(p => !hrs || Date.now() - new Date(p.at) < hrs * 36e5).map(p => `<li><p class="tx">${h(p.txt)}</p><p class="sm mut"><b>${h(p.name || t.bAnon)}</b>${p.place ? ', ' + h(p.place) : ''}, <time datetime="${h(p.at)}">${ago(p.at)}</time> <span class="uv">${t.unver}</span> <button data-rep="${h(p.id)}"${repd.has(p.id) ? ' disabled' : ''}>${repd.has(p.id) ? t.bReported : t.bReport}</button></p></li>`).join('') || `<li>${P ? f(t.bEmpty, { h: span() }) : fail ? t.bFail : t.loading}</li>`}</ul>${more ? `<button class="btn" id="bold">${t.bOlder}</button>` : ''}`;
let depth = 1, revisit = 0, newest = 0;
async function posts(older) {
  const page = async c => { const r = await fetch(c ? `/api/muro?z=${R.slug}&antes=${c}` : `/api/muro/${R.slug}.js`, { cache: 'no-cache', signal: wait(12000) }); if (!r.ok) throw 0; return r.json(); };
  const end = l => +new Date(l[l.length - 1].at);
  let l, next, confirmed = [];
  try {
    if (older && P?.length) {
      const j = await page(end(P)); confirmed = j.posts; l = [...P, ...j.posts]; next = j.more;
      revisit = Date.now() + 3e5;
      depth++;
    } else {
      let j = await page();
      pins = j.avisos || []; shutd = !!j.cerrado; hrs = [6, 12, 24, 48, 72, 168].includes(j.horas) ? j.horas : 0;
      l = confirmed = j.posts; next = j.more;
      // Si cambió toda la primera página, no unir tramos que podrían dejar un hueco.
      const tail = next && depth > 1 && l.length && end(l) <= newest ? P.filter(p => +new Date(p.at) < end(l)) : [];
      newest = l.length ? +new Date(l[0].at) : 0;
      if (!next) depth = 1;
      if (tail.length) { l = [...l, ...tail]; next = more; }
      if (depth > 1 && Date.now() >= revisit) {
        revisit = Date.now() + 3e5;
        const all = [...j.posts];
        for (let i = 1; i < depth && j.more && j.posts.length; i++) {
          j = await page(end(all)); all.push(...j.posts);
        }
        l = confirmed = all; next = j.more;
      }
    }
    fail = false;
  } catch { fail = true; }
  if (l) {
    // Una vez confirmado, el mensaje propio también puede desaparecer por moderación.
    for (const p of confirmed) own.delete(p.id);
    const mine = (P || []).filter(p => own.has(p.id) && Date.now() - new Date(p.at) < 9e4), seen = new Set();
    P = [...mine, ...l].filter(p => !seen.has(p.id) && seen.add(p.id)); more = next;
  }
  sec('posts', postsHtml());
  const w = $('.wr'); if (w) w.hidden = shutd && !$('[name=txt]', w)?.value; // a quien ya escribió algo no se le quita el texto
}
// Antes de publicar se avisa qué se registra; sin el "sí" no se envía nada.
async function askPost(form) {
  if (!hrs) { await wall(); if (!hrs) { const m = $('#bmsg'); m.className = 'bad'; m.textContent = t.eserver; return; } }
  dlg.innerHTML = `<div class="sheet" role="alertdialog" aria-labelledby="askt" aria-describedby="askp"><div class="hd"><h2 id="askt">${t.bAskT}</h2></div><p id="askp">${f(t.bAsk, { h: span() })}</p><div class="g"><button class="btn" data-x>${t.bCancel}</button><button class="btn pri" data-ok>${t.bGo}</button></div></div>`;
  dlg.onclick = e => { const b = e.target.closest('button'); if (e.target === dlg || b) { shut(); if (b?.dataset.ok !== undefined) send(form); } }; pop();
}
async function send(form) {
  const b = $('button', form), m = $('#bmsg'); b.disabled = true; m.textContent = '';
  let j; try { const r = await fetch('/api/muro', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), reg: R.slug, lang: L }), signal: wait(15000) }); j = await r.json(); } catch { j = { err: 'server' }; }
  b.disabled = false; m.className = j.post ? 'ok' : 'bad'; m.textContent = j.post ? t.bSent : t['e' + j.err] || t.eserver;
  if (j.post) { form.txt.value = ''; form.parentNode.open = false; own.add(j.post.id); P = [j.post, ...(P || [])]; sec('posts', postsHtml()); }
}
// Entrada: buscar la zona, usar la ubicación o elegir entre las que tienen mensajes
async function counts() { try { const r = await fetch('/api/muro/zonas.js', { cache: 'no-cache', signal: wait(12000) }); if (!r.ok) throw 0; Z = await r.json(); fail = false; } catch { fail = true; } sec('active', activeHtml()); sec('zones', zonesSec()); }
const activeHtml = () => { const l = Object.entries(Z || {}).filter(([k]) => bySlug[k]).sort((a, b) => b[1] - a[1]); return `<h2 class="h2s">${t.bActive}</h2>${l.length ? `<ul class="rows">${l.slice(0, 12).map(([k, c]) => brow(bySlug[k], C.country[bySlug[k].cc], c)).join('')}</ul>` : `<p>${Z ? t.bNoActive : fail ? t.bFail : t.loading}</p>`}`; };
const brow = (r, extra, c = Z?.[r.slug]) => `<li><a class="row" data-z="${r.slug}" href="${url(r.slug, 'board')}"><span><b>${h(r.name)}</b> <span class="mut sm">${h(extra)}</span></span><span class="r">${+c ? cnt(+c) : ''}</span></a></li>`;
const entryHtml = () => `${H1(t.board, 'board', t.board)}<p style="max-width:62ch">${t.bIntro}</p><h2 class="h2s" style="margin-top:22px">${t.bPick}</h2><div class="finder box">${FIND}<div class="btns" style="margin:0">${fixed() ? `<a class="btn pri" href="${url(fixed().slug, 'board')}">${h(f(t.bOf, { n: fixed().name }))}</a>` : ''}<button class="btn${fixed() ? '' : ' pri'}" id="loc">${t.myLoc}</button></div><p class="sm mut" id="locmsg" role="status">${t.myLocNote}</p></div>`;
if (SEC === 'board') {
  if (!R && bySlug[Q.get('z')]) location.replace(url(Q.get('z'), 'board')); // dirección anterior: /es/muro/?z=formosa
  document.addEventListener('submit', e => { if (e.target.id === 'bf') { e.preventDefault(); askPost(e.target); } });
}

// --- Mapa
const conAgua = SEC === 'map' && !!B.agua, conCalculo = conAgua && !!JSON.parse(B.agua).grid, MB = !!R?.barrios, MS = !!R?.shelters, hand = [];
const legend = () => `${R && SEC === 'map' ? `${conAgua ? '' : `<span><i class="bar" style="background:#ed4f7c"></i>${t.flT}</span>`}${capas.rutas && roadsOf() ? `<span><i style="border-top:5px solid #c3161c"></i>${t.rdcut}</span><span><i style="border-top:5px dashed #d98a00"></i>${t.rdpart}</span>${D.roads.list.some(x => x.b && geoOf(x)) ? `<span><i style="width:14px;height:14px;border:4px solid #c3161c;border-radius:50%;background:#fff"></i>${t.rdBr}</span>` : ''}` : ''}` : ''}${capas.puertos ? `<span><i class="mk port" style="border-top:3px solid var(--obs)"></i>${t.lPort}</span><span><b class="num">31°</b>${t.feels}</span>${D && C.regions.some(r => r.hasLevel && aged(lv(r))) ? `<span><i class="viejo"></i>${t.mapOld}</span>` : ''}${grouped ? `<span><b class="group" aria-hidden="true">12</b>${t.mapCount}</span>` : ''}` : ''}${MB && capas.barrios ? `<span><i class="mk agua" style="border:0;height:13px"></i>${t.bAgua}</span><span><i class="mk riesgo" style="border:0;height:13px"></i>${t.bRiesgo}</span>` : ''}${MS && capas.refugios ? `<span><i class="mk refu" style="border:0;height:13px"></i>${t.lShelter}</span>` : ''}`;
const mapLegend = () => `<div class="legend" id="maplg">${legend()}</div>`;
const vistas = () => `<button data-view="area" aria-pressed="${view === 'area'}">${t.vArea}</button><button data-view="city" aria-pressed="${view === 'city'}">${t.vCity}</button>`;
const mapBox = () => `<div id="mapbox"><button class="btn" id="mapgo">${t.mapLoad}</button></div>`;
// Capas del mapa con barra de tiempo. Las de agua (data-agua) las maneja agua.js; las demás, este archivo.
const capas = { puertos: true, rutas: true, barrios: true, refugios: true };
const capa = (k, i, s) => `<label><input type="checkbox" ${k in capas ? `data-capa="${k}"${capas[k] ? ' checked' : ''}` : `data-agua-capa="${k}"`}><i class="${i}"></i><span>${s}</span></label>`;
const capasHtml = () => `<details id="aCapas"><summary aria-label="${t.aCapas}">${I.capas}<span>${t.aCapas}</span></summary><div><div class="seg" role="group" aria-label="${t.map}">${vistas()}</div>${capa('sat', 'bar aRosa', t.flT)}${conCalculo ? capa('calc', 'bar aAzul', t.aCpCalc) + capa('fail', 'bar aGris', t.aFail) : ''}${capa('puertos', 'mk port', t.aCpPuertos)}${R.cc === 'AR' ? capa('rutas', 'raya', t.rdT) : ''}${MB ? capa('barrios', 'mk agua', t.aCpBarrios) : ''}${MS ? capa('refugios', 'mk refu', t.shelters) : ''}</div></details>`;
const marcoHtml = () => `<div id="agua" class="nf"><div id="aguaHead"></div><div id="marco"><div id="aMapa">${mapBox()}<div id="aCarta"></div>${capasHtml()}</div><div id="aBarra"></div><div id="aLeyenda"><div class="legend" id="aguaLg"></div>${mapLegend()}</div></div><div id="aguaTail"></div></div>`;
const mapHtml = () => `${conAgua ? marcoHtml() : `${R && SEC === 'map' ? `<div class="chips">${vistas()}<button data-lay="flood" aria-pressed="${lay.flood}" class="sep">${t.flT}</button></div>` : ''}${mapLegend()}<div id="mapflt"></div>${mapBox()}`}<p class="src" id="mapsrc" style="margin-top:8px">${mapSrc()}</p><div class="btns" style="margin-top:12px"><a class="btn" href="${url('', 'atlas')}${R ? '?z=' + R.slug : ''}">${t.atlas}</a></div>`;
const mapSrc = () => `${MB ? t.mapNote + ' ' : ''}© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, OpenFreeMap${R && SEC === 'map' && !conAgua ? `. ${t.flNote} ${pass ? f(t.flLast, { d: day(pass) }).replace('..', '.') + ' ' : ''}${t.source}: ${A(GFM, 'Copernicus GFM')}` : ''}`;
const GFM = 'https://global-flood.emergency.copernicus.eu/', WMS = 'https://geoserver.gfm.eodc.eu/geoserver/gfm/wms?service=WMS&version=1.1.1&styles=&'; let view = conAgua ? 'city' : 'area', lay = { flood: !conAgua }, pass = '';
let map; const mk = {};
function verCapas() {
  $('#mapbox').dataset.sin = Object.keys(capas).filter(k => !capas[k]).join(' '); $('#maplg').innerHTML = legend();
  for (const id of ['rutas0', 'rutas', 'rutas2', 'puentes']) if (map?.getLayer(id)) map.setLayoutProperty(id, 'visibility', capas.rutas ? 'visible' : 'none');
  tidy();
}
// Contenido de un marcador: se vuelve a llenar cuando llegan datos nuevos, sin mover el mapa.
function fill(o, [html, title, lines, href]) {
  const content = JSON.stringify([html, title, lines, href]); if (o.content === content) return; o.content = content;
  o.el.className = o.el.className.replace(/\b(mm|w)\b/g, '').trim() + ' mm' + (html.includes('lab') ? ' w' : ''); o.el.innerHTML = html; o.el.setAttribute('aria-label', title); o.p.textContent = '';
  const b = document.createElement('b'); b.textContent = title; o.p.append(b); for (const s of lines.filter(Boolean)) { const d = document.createElement('div'); d.textContent = s; o.p.append(d); }
  o.lab = html.includes('lab') ? o.el.textContent : '';
  if (href) { const a = document.createElement('a'); a.href = href[0]; a.textContent = href[1]; if (/^http/.test(href[0])) { a.target = '_blank'; a.rel = 'noopener'; } o.p.append(a); }
}
const dot = '<i class="mk port" style="background:#fff"></i>';
function markOf(r) {
  if (!r.hasLevel) { const w = wxOf(r), k = risksOf(r); return [w ? `<span class="lab ${k.length ? 'A' : ''}">${deg(w.ap ?? w.t)}</span>` : dot, r.name, [w ? `${w.ap == null ? t.tmp : t.feels}: ${deg(w.ap ?? w.t)}` : t.noInfo, ...k.map(q => `${t[RN[q.k]]} (${t.estim.toLowerCase()})`), w && `${dh(w.at, r)}, Open-Meteo`], [url(r.slug), t.tabHome]]; }
  const x = lv(r), s = state(x), own = x.k === 'own' || x.k === 'press'; return [own ? `<span class="lab ${s}${aged(x) ? ' viejo' : ''}">${n(x.v)}</span>` : dot, r.name, own ? [`${M(x.v)}. ${stN(s, x)}`, `${at(x)}, ${srcTx(x)}`, aged(x)] : [t.stN], [url(r.slug), t.tabHome]];
}
const floodUrl = (d, layer = 'observed_flood_extent') => `${WMS}request=GetMap&layers=${layer}&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png&transparent=true&time=${d || utc(10)}T00:00:00.000Z/${d || utc(0)}T23:59:59.000Z`;
let rpop, day0, passDay = '', passP = false;
const marks = () => {
  const lg = $('#maplg'); if (lg) { const x = legend(); if (lg.innerHTML !== x) lg.innerHTML = x; }
  map?.getSource?.('rutas')?.setData(roadGeo());
  if (rpop) { const x = roadGeo().features.some(o => o.properties.k === rpop.k) && D.roads.list.find(o => o.k === rpop.k); if (!x || !rpop.isOpen()) { rpop.remove(); rpop = null; } else if (sig(x) !== rpop.sig) roadPop(x, rpop.getLngLat()); }
  if (day0 && day0 !== utc(0)) { day0 = utc(0); map?.getSource?.('agua')?.setTiles([floodUrl()]); }
  if (day0 && passDay !== day0) lastPass(); // la página quedó abierta de un día para otro
  const e = $('#mapflt'); if (e && !R && map) { const x = fltHtml(); if (e._h !== x) e.innerHTML = e._h = x; }
  for (const k in mk) fill(mk[k], markOf(bySlug[k]));
  for (const [o, x, k] of hand) if (!(R[k] || []).includes(x)) o.m.remove(); tidy(); };
// El color y la cuenta de un grupo usan la misma regla que los filtros: solo mediciones propias y recientes.
const rank = r => { const s = r.hasLevel ? stOf(r) || 'N' : risksOf(r).length ? 'A' : 'N'; return s === 'E' ? 4 : 'AR'.includes(s) ? 3 : s === 'N' && r.hasLevel ? 1 : 2; };
const groups = new Map();
let grouped = false;
function showGroup(key, g) {
  const l = g.items.map(p => bySlug[p.id]), n = l.length, e4 = g.items.filter(p => p.weight === 4), e = e4.length, i = e4.filter(p => flo(lv(bySlug[p.id]))).length;
  const at = map.unproject([g.x, g.y]), bounds = ends(l), opts = { padding: 44, maxZoom: 14 };
  const list = map.getZoom() >= 13.99 || l.every(r => r.lon === l[0].lon && r.lat === l[0].lat);
  let o = groups.get(key);
  if (!o) {
    const el = document.createElement('button'), lab = document.createElement('span');
    el.className = 'mm group'; lab.textContent = n; el.append(lab);
    const m = new maplibregl.Marker({ element: el }).setLngLat(at).addTo(map);
    groups.set(key, o = { el, lab, m });
    el.onclick = ev => {
      ev.stopPropagation();
      if (!o.list && map.cameraForBounds(bounds, opts)?.zoom > map.getZoom() + .01) {
        map.getCanvas().focus({ preventScroll: true });
        map.fitBounds(bounds, { ...opts, animate: !matchMedia('(prefers-reduced-motion:reduce)').matches }); return;
      }
      const b = document.createElement('div'); b.className = 'areas';
      for (const r of l) { const a = document.createElement('a'); a.href = url(r.slug); a.textContent = r.name; b.append(a); }
      o.popup?.remove(); o.popup = new maplibregl.Popup({ offset: 20, focusAfterOpen: false }).setLngLat(m.getLngLat()).setDOMContent(b).addTo(map);
      b.firstElementChild.focus({ preventScroll: true });
    };
  } else o.m.setLngLat(at);
  o.list = list;
  o.lab.className = 'lab ' + (e ? 'E' : g.weight === 3 ? 'A' : '');
  o.el.setAttribute('aria-label', [f(t.mapGroup, { n }), e - i && f(t.mapEvac, { n: e - i }), i && f(t.mapFlood, { n: i }), list ? t.mapList : t.mapZoom].filter(Boolean).join(' '));
}
function tidy() {
  if (!map) return;
  const far = map.getZoom() < 4.4, { clientWidth: W, clientHeight: H } = map.getContainer();
  const points = [], keep = new Set(), singles = new Set(), box = [];
  for (const id in mk) {
    const r = bySlug[id]; if (!R && !pass1(r)) continue;
    const { x, y } = map.project(mk[id].m.getLngLat());
    points.push({ id, x, y, weight: rank(r), fixed: r === R });
  }
  let visible = false;
  const priority = g => g.weight * 2 + Number(g.items[0].fixed);
  const l = PURE.mapGroups(points).sort((a, b) => priority(b) - priority(a));
  for (const g of l) {
    const { x, y, items } = g;
    if (items.length > 1) {
      const key = items.map(p => p.id).sort().join(',');
      keep.add(key); showGroup(key, g);
      if (x > -20 && x < W + 20 && y > -20 && y < H + 20) visible = true;
      continue;
    }
    const p = items[0], o = mk[p.id], w = o.lab.length * 4 + 8;
    singles.add(p.id);
    const off = o.m.getOffset();
    if (off.x !== x - p.x || off.y !== y - p.y) o.m.setOffset([x - p.x, y - p.y]);
    const ok = o.lab && !far && x > w && y > 13 && x + w < W && y + 13 < H && !(x + w > W - 48 && y < (R ? 190 : 140))
      && !box.some(q => Math.abs(q.x - x) < w + q.w && Math.abs(q.y - y) < 26)
      && !l.some(q => q !== g && (q.items.length > 1 || priority(q) >= priority(g))
        && Math.abs(q.x - x) < w + (q.items.length > 1 ? q.radius : 8)
        && Math.abs(q.y - y) < 13 + (q.items.length > 1 ? q.radius : 8));
    if (ok) box.push({ x, y, w });
    o.el.classList.toggle('dot', !ok); o.el.style.zIndex = priority(g);
  }
  for (const id in mk) {
    const o = mk[id]; o.el.hidden = !singles.has(id);
    if (o.el.hidden && o.m.getPopup().isOpen()) o.m.getPopup().remove();
  }
  for (const [key, o] of groups) if (!keep.has(key)) { o.popup?.remove(); o.m.remove(); groups.delete(key); }
  if (grouped !== visible) { grouped = visible; $('#maplg').innerHTML = legend(); }
  apartar(); tapar(l, singles);
}
// Barrios y refugios se corren unos píxeles cuando se pisan entre sí o con el nivel del puerto. Si ni así entran, van más chicos (los refugios tienen prioridad) y, muy de lejos, los que quedarían debajo de otro no se muestran: vuelven al acercar el mapa.
function apartar() {
  const c = map.getContainer(), en = o => { const { x, y } = map.project(o.m.getLngLat()), d = o.m.getOffset(); return { x, y, d }; };
  for (const [o] of hand) o.el.hidden = false;
  const a = [...hand].sort((x, y) => (y[2] === 'shelters') - (x[2] === 'shelters')).map(q => q[0]).filter(o => o.el.isConnected && o.el.offsetWidth), p = Object.values(mk).filter(o => !o.el.hidden && o.el.isConnected && o.el.offsetWidth).map(o => { const { x, y, d } = en(o), e = o.el.firstElementChild; return { x: x + d.x, y: y + d.y, w: e.offsetWidth / 2, h: e.offsetHeight / 2, fijo: true }; });
  const medir = r => PURE.separar([...p, ...a.map(o => { const { x, y } = en(o); return { x, y, w: r, h: r }; })], 14);
  let s = medir(12); const chico = s.pisados; if (chico) s = medir(8);
  c.classList.toggle('chico', chico); a.forEach((o, i) => { o.m.setOffset(s.l[p.length + i]); o.el.hidden = chico && s.sobra[p.length + i]; if (o.el.hidden && o.m.getPopup().isOpen()) o.m.getPopup().remove(); });
}
// Los nombres del mapa de fondo no saben de nuestros marcadores: una capa invisible les reserva el lugar y el nombre se corre a un costado.
function tapar(l, singles) {
  const s = map.getSource?.('tapas'); if (!s) return;
  const q = (o, t) => { const { x, y } = map.project(o.m.getLngLat()), d = o.m.getOffset(), { lng, lat } = map.unproject([x + d.x, y + d.y]); return { type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { t } }; };
  s.setData({ type: 'FeatureCollection', features: [...[...singles].map(id => mk[id]).filter(o => o.el.offsetWidth).map(o => q(o, o.lab && !o.el.classList.contains('dot') ? o.lab : '0')), ...[...groups.values()].map(o => q(o, '000')), ...hand.map(h => h[0]).filter(o => o.el.isConnected && o.el.offsetWidth).map(o => q(o, '0'))] });
}
function reservar() {
  map.addSource('tapas', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'tapas', type: 'symbol', source: 'tapas', layout: { 'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-padding': 3, 'text-allow-overlap': true }, paint: { 'text-opacity': 0 } });
  // Cada lado va una sola vez: MapLibre recuerda el lado, no la distancia, y con lados repetidos el nombre desaparece.
  for (const id of ['label_city', 'label_city_capital', 'label_town', 'label_village']) if (map.getLayer(id)) map.setLayoutProperty(id, 'text-variable-anchor-offset', ['bottom', [0, -.2], 'top', [0, 1.2], 'left', [1.9, 0], 'right', [-1.9, 0], 'bottom-left', [.6, -1.1], 'bottom-right', [-.6, -1.1], 'top-left', [.6, 1.1], 'top-right', [-.6, 1.1]]);
  tidy();
}
const ends = l => [[Math.min(...l.map(r => r.lon)), Math.min(...l.map(r => r.lat))], [Math.max(...l.map(r => r.lon)), Math.max(...l.map(r => r.lat))]];
const fitAll = () => { const l = C.regions.filter(pass1); if (l.length) map.fitBounds(ends(l), { padding: { top: 34, bottom: 44, left: 34, right: 56 }, maxZoom: 8, animate: !matchMedia('(prefers-reduced-motion:reduce)').matches }); };
// Fondo claro y sobrio: lo que tiene que resaltar es el agua y los avisos. Mismo proveedor y mismos datos de siempre.
const FONDO = 'https://tiles.openfreemap.org/styles/positron';
function afinar(map) {
  const p = { background: ['background-color', '#f5f6f4'], water: ['fill-color', '#a9cfe6'], waterway: ['line-color', '#a9cfe6'], landcover_wood: ['fill-color', '#e3ebe0'], park: ['fill-color', '#e3ebe0'], waterway_line_label: ['text-color', '#3f6f8c'], water_name_line_label: ['text-color', '#3f6f8c'], water_name_point_label: ['text-color', '#3f6f8c'], boundary_2: ['line-color', '#8d989d'], boundary_disputed: ['line-color', '#8d989d'] };
  for (const id in p) try { if (map.getLayer(id)) map.setPaintProperty(id, ...p[id]); } catch { /* el estilo puede cambiar */ }
  for (const l of map.getStyle().layers) {
    const q = JSON.stringify(l.layout?.['text-field']);
    if (l.type === 'symbol' && q && /"name(_en|:latin)"/.test(q) && !q.includes('"ref"')) try { map.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:' + L], ['get', 'name:latin'], ['get', 'name']]); } catch { /* conservar el original */ }
  }
}
// Los créditos se ven al abrir y después quedan en el botón «i»; también están escritos debajo del mapa.
const plegar = (map, box) => map.once('idle', () => setTimeout(() => { const a = $('.maplibregl-ctrl-attrib', box); a?.classList.remove('maplibregl-compact-show'); a?.removeAttribute('open'); }, 5000));
const ZM = { area: 9, city: 11.8 }, utc = k => new Date(Date.now() - k * DAY).toISOString().slice(0, 10);
// Agua vista por satélite (Copernicus GFM) debajo de los nombres, y las rutas con problemas encima
function layers() {
  const top = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
  if (!conAgua) {
    day0 = utc(0); map.addSource('agua', { type: 'raster', tileSize: 256, minzoom: 6, tiles: [floodUrl()], attribution: 'Copernicus GFM' });
    map.addLayer({ id: 'agua', type: 'raster', source: 'agua', paint: { 'raster-opacity': .75 }, layout: { visibility: lay.flood ? 'visible' : 'none' } }, top);
  }
  map.addSource('rutas', { type: 'geojson', data: roadGeo() }); const w = ['interpolate', ['linear'], ['zoom'], 6, 3, 12, 8];
  map.addLayer({ id: 'rutas0', type: 'line', source: 'rutas', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 6, 12, 13] } }, top);
  map.addLayer({ id: 'rutas', type: 'line', source: 'rutas', filter: ['==', 's', 'cut'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#c3161c', 'line-width': w } }, top);
  map.addLayer({ id: 'rutas2', type: 'line', source: 'rutas', filter: ['in', 's', 'part', 'water'], paint: { 'line-color': '#d98a00', 'line-width': w, 'line-dasharray': [2, 1] } }, top);
  map.addLayer({ id: 'puentes', type: 'circle', source: 'rutas', filter: ['==', 's', 'b'], paint: { 'circle-radius': 7, 'circle-color': '#fff', 'circle-stroke-color': '#c3161c', 'circle-stroke-width': 5 } });
  for (const id of ['rutas0', 'puentes']) map.on('click', id, e => { const x = D.roads.list.find(o => o.k === e.features[0].properties.k); if (x) roadPop(x, e.lngLat); });
  for (const id of ['rutas0', 'puentes']) for (const q of ['mouseenter', 'mouseleave']) map.on(q, id, () => { map.getCanvas().style.cursor = q === 'mouseenter' ? 'pointer' : ''; });
}
const roadGeo = () => ({ type: 'FeatureCollection', features: (D?.roads && !old(D.roads.at, 2) ? D.roads.list : []).filter(geoOf).map(x => ({ type: 'Feature', properties: { k: x.k, s: x.b ? 'b' : x.s }, geometry: x.b ? { type: 'Point', coordinates: x.pt } : { type: 'MultiLineString', coordinates: geoOf(x) } })) });
const sig = x => [x.s, x.b, x.o, x.up].join('|');
function roadPop(x, at) {
  const b = document.createElement('div'), add = (tag, s) => { const e = document.createElement(tag); e.textContent = s; b.append(e); return e; };
  add('b', `RN ${x.r}, ${x.t}: ${rdTag(x).toLowerCase()}`); add('div', x.o.length > 180 ? x.o.slice(0, 180).replace(/\S*$/, '') + '…' : x.o).lang = 'es'; const a = add('a', `Vialidad Nacional${x.up ? ', ' + dh(x.up) : ''}`); a.href = D.roads.u; a.target = '_blank'; a.rel = 'noopener';
  rpop?.remove(); rpop = new maplibregl.Popup({ maxWidth: '300px' }).setLngLat(at).setDOMContent(b).addTo(map); rpop.k = x.k; rpop.sig = sig(x);
}
async function seeRoad(k) {
  await openMap(); const x = D?.roads?.list.find(o => o.k === k), g = x && geoOf(x); if (!map || !g) return; const p = g.flat(), lo = p.map(q => q[0]), la = p.map(q => q[1]);
  $('#mapbox').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' }); map.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], { padding: 40, maxZoom: 12 }); roadPop(x, p[Math.floor(p.length / 2)]);
}
async function passInfo(layer, prop, time = '') {
  const r = await fetch(`${WMS}request=GetFeatureInfo&layers=${layer}&query_layers=${layer}&srs=EPSG:4326&bbox=${R.lon - .1},${R.lat - .1},${R.lon + .1},${R.lat + .1}&width=101&height=101&x=50&y=50&info_format=application/json&feature_count=${conAgua ? 100 : 20}&propertyName=${prop}${time}`, { signal: wait(15000) }); if (!r.ok) throw 0;
  return (await r.json()).features.map(o => o?.properties?.[prop]);
}
// Que el satélite haya pasado no alcanza: se cuentan solo las pasadas con mapa de agua hecho.
const rango = (from, to) => `&time=${from}T00:00:00.000Z/${to}T23:59:59.000Z`, passTimes = (from, to) => passInfo('observed_flood_extent_footprint', 'flood_time', rango(from, to));
// Con hora y contorno, a dos grados a la redonda: la ciudad puede estar en una toma y los alrededores en la siguiente.
async function pases(from, to) {
  const l = 'observed_flood_extent_footprint', r = await fetch(`${WMS}request=GetFeatureInfo&layers=${l}&query_layers=${l}&srs=EPSG:4326&bbox=${R.lon - 2},${R.lat - 2},${R.lon + 2},${R.lat + 2}&width=101&height=101&x=50&y=50&buffer=50&info_format=application/json&feature_count=600${rango(from, to)}`, { signal: wait(20000) }); if (!r.ok) throw 0;
  return (await r.json()).features.map(o => [o?.properties?.sensing_date, o?.geometry?.coordinates?.[0]]);
}
// Cuántos puntos de la ciudad salen en la imagen de ese día como agua de siempre o como «no se ve» (edificios, árboles). Casi no cambian de un día a otro; sin imagen, no hay ninguno.
// La inundación no se cuenta: haría parecer que los días sin agua no tienen imagen.
// Con dos fechas, la suma de todas las imágenes de ese tiempo: sirve para saber cuántos puntos tiene la ciudad entera.
async function pintados(d, hasta = d) {
  const r = await fetch(`${WMS}request=GetMap&layers=reference_water_mask,exclusion_mask&srs=EPSG:4326&bbox=${R.lon - .015},${R.lat - .015},${R.lon + .015},${R.lat + .015}&width=48&height=48&format=image/png&transparent=true${rango(d, hasta)}`, { signal: wait(hasta === d ? 12000 : 20000) }); if (!r.ok || !/png/.test(r.headers.get('content-type'))) throw 0;
  const im = await createImageBitmap(await r.blob()), e = document.createElement('canvas'); e.width = im.width; e.height = im.height; const x = e.getContext('2d'); x.drawImage(im, 0, 0);
  let n = 0; const p = x.getImageData(0, 0, e.width, e.height).data; for (let i = 3; i < p.length; i += 4) if (p[i]) n++; return n;
}
// Fecha de la última pasada del satélite sobre la zona
async function lastPass() {
  if (passP) return; passP = true; const d = utc(0);
  try { pass = (await passTimes(utc(20), d)).map(v => String(v).slice(0, 10)).filter(s => /^\d{4}-\d\d-\d\d$/.test(s)).sort().pop() || ''; passDay = d; } catch { pass = ''; /* sin fecha; se vuelve a pedir con los próximos datos */ }
  passP = false; const e = $('#mapsrc'); if (e) e.innerHTML = mapSrc();
}
let mapP = null; // una sola carga, aunque mientras tanto lleguen datos o se toque otro botón
const openMap = () => mapP ??= startMap().then(ok => { if (!ok) mapP = null; });
// integrity: si el archivo de afuera cambiara, el navegador no lo usa. Al cambiar de versión hay que cambiar las dos huellas (y la dirección en build.mjs).
function mapLib() {
  const V = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl', sri = (e, k) => { e.integrity = 'sha384-' + k; e.crossOrigin = 'anonymous'; };
  return Promise.all([new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; sri(l, 'MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V'); l.href = V + '.css'; l.onload = ok; l.onerror = no; document.head.append(l); }), new Promise((ok, no) => { const s = document.createElement('script'); sri(s, 'SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj'); s.src = V + '.js'; s.onload = ok; s.onerror = no; document.head.append(s); })]);
}
async function startMap() {
  const box = $('#mapbox'); if (!box) return false; box.textContent = t.loading;
  try {
    await mapLib();
    box.textContent = ''; box.className = 'on';
    map = new maplibregl.Map({ container: box, style: FONDO, ...(R ? { center: [R.lon, R.lat], zoom: ZM[view] } : { bounds: ends(C.regions.filter(pass1).length ? C.regions.filter(pass1) : C.regions), fitBoundsOptions: { padding: 34, maxZoom: 8 } }), cooperativeGestures: true, attributionControl: { compact: true } });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    map.addControl(new maplibregl.FullscreenControl({ container: $('#marco') || box }));
    if (R) map.addControl(new maplibregl.GeolocateControl({ positionOptions: { timeout: 12000, maximumAge: 6e5 }, fitBoundsOptions: { maxZoom: 14 }, showAccuracyCircle: false }));
    if (conAgua) map.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');
    const add = (la, lo, ...c) => { const o = { el: document.createElement('button'), p: document.createElement('div') }; o.m = new maplibregl.Marker({ element: o.el }).setLngLat([lo, la]).setPopup(new maplibregl.Popup({ offset: 16 }).setDOMContent(o.p)).addTo(map); fill(o, c); return o; };
    // Hasta que llega el estilo no hay mapa: si falla o tarda, se ofrece volver a abrirlo.
    const ready = new Promise((ok, no) => { map.once('style.load', ok); map.once('error', no); wait(20000).addEventListener('abort', no); }); ready.catch(() => {});
    const marca = (c, ...x) => { const o = add(...x); o.el.classList.add(c); return o; };
    for (const r of C.regions) mk[r.slug] = add(r.lat, r.lon, ...markOf(r));
    plegar(map, box); map.on('moveend', tidy); marks(); if (conAgua) verCapas();
    for (const b of R?.barrios || []) if (b.lat) hand.push([marca('hb', b.lat, b.lon, `<i class="mk ${b.st}"></i>`, b.name, [b.st === 'agua' ? t.bAgua : t.bRiesgo], [b.src.u, `${b.src.n}, ${day(b.src.d)}`]), b, 'barrios']);
    for (const s of R?.shelters || []) if (s.lat) hand.push([marca('hr', s.lat, s.lon, '<i class="mk refu"></i>', s.name, [t.lShelter, tx(s)], [maps(s.lat, s.lon), t.openMap]), s, 'shelters']);
    tidy();
    await ready;
    try { afinar(map); } catch { /* el estilo puede cambiar */ }
    try { reservar(); } catch { /* sin esto los nombres quedan donde estaban */ }
    if (R && SEC === 'map') { try { layers(); if (conAgua) verCapas(); layBad = false; } catch { layBad = true; render(); } if (conAgua) window.EXT?.attach(map); else lastPass(); }
    return true;
  } catch {
    try { map?.remove(); } catch { /* a medio armar */ } map = null; hand.length = 0; for (const k in mk) delete mk[k];
    groups.clear(); grouped = false; $('#maplg').innerHTML = legend();
    box.className = ''; box.innerHTML = `<p>${t.mapFail}</p><button class="btn" id="mapgo">${t.mapLoad}</button>`; return false;
  }
}

// --- Portada general
let locm = '';
const setLoc = x => { locm = x; const e = $('#locmsg'); if (e) e.textContent = x; };
function locate() {
  if (!navigator.geolocation) return setLoc(t.locFail); setLoc(t.geoWait);
  navigator.geolocation.getCurrentPosition(p => {
    // La cuenta se hace acá: las coordenadas no se guardan ni se envían, solo la zona elegida.
    const { latitude: a, longitude: o } = p.coords, q = PURE.nearest(C.regions, a, o); if (!q) return setLoc(t.locFail);
    if (q.km > 1500) return setLoc(f(t.geoFar, { km: n(q.km, 0) }));
    const z = q.item, b = PURE.barrioNear(z.barrios, a, o); store.set('zona', z.slug); store.set('zonaBy', 'geo');
    try { sessionStorage.setItem('cerca', JSON.stringify({ z: z.slug, km: n(Math.max(1, q.km), 0), b: b?.item.name, st: b?.item.st })); } catch { /* privado */ }
    location.href = url(z.slug, SEC === 'board' ? 'board' : '');
  }, () => setLoc(t.locFail), { timeout: 12000, maximumAge: 6e5 });
}
// Hay algo que explicar sobre las alturas argentinas (D.pna, src/collect.js): se leen con el certificado vencido, o no se pueden leer. Qué pasó, qué cambió y dónde mirar mientras tanto. Sale y se va sola.
// z: la zona, si es la página de una; sin z, los organismos de todos los países. pleg: plegado, donde las alturas no son lo primero de la página.
// Si se puede leer o no lo dice el recolector (c); las dos horas son por si dejó de andar.
const directo = () => !!D?.pna?.d && !D.pna.c && Date.now() - T(D.pna.d) < 72e5, corteTx = () => directo() ? t.avV : f(t.avC, { d: dh([D.pna.d, D.pna.r].filter(Boolean).sort((a, b) => T(b) - T(a))[0]) });
const OFI = () => [['Prefectura Naval (Argentina)', PNA], ['INA (Argentina)', INA], [`DMH (${C.country.PY})`, DMH], [`SGB (${C.country.BR})`, SGBR], ['Salto Grande (Argentina, Uruguay)', SGCT]];
function corteBox(z, pleg = z) {
  if (!D?.pna || directo() && !D.pna.v || z && !lv(z).r?.gauge) return ''; const b = `<p>${corteTx()}</p><p>${t.avL}</p><ul>${OFI().slice(0, z ? 2 : 5).map(o => `<li>${A(o[1], o[0])}</li>`).join('')}</ul>${D.pna.v ? `<p class="sm mut">${t.avA}</p>` : ''}`;
  return !directo() ? `<div class="box av">${I.warn}<div>${b}</div></div>` : pleg ? `<details class="box av"><summary>${t.avT}</summary>${b}</details>` : `<div class="box av"><div><h2>${t.avT}</h2>${b}</div></div>`;
}
const aviso = z => { const b = corteBox(z); if (!b) return drop('aviso'); put('aviso', 'band aviso', `<div class="wrap">${b}</div>`); const e = $('#s-aviso'), a = $('#s-hero'); if (a && a.nextElementSibling !== e) a.after(e); }; // los datos pueden llegar cuando el resto ya está armado
function homeHero() {
  const lvs = C.regions.filter(r => r.hasLevel).map(lv).filter(cur), th = lvs.filter(x => x.e != null && !flo(x)), e = th.filter(x => state(x) === 'E').length, z = fixed(), vj = th.filter(isOld).map(x => h(x.r.name)), some = (l, k = 3) => l.slice(0, k).join(', ') + (l.length > k ? ' ' + f(t.andMore, { n: l.length - k }) : '');
  // Las que no se cuentan: primero las que llevan la etiqueta de evacuación, que son las que no cierran con el número de arriba.
  const sin = C.regions.filter(r => r.hasLevel).map(lv).filter(x => fuera(x) && x.e != null && !flo(x)).sort((a, b) => (b.v - b.e) - (a.v - a.e)).map(x => h(x.r.name));
  const top = lvs.filter(x => x.d24 > 0).sort((a, b) => b.d24 - a.d24).slice(0, 4);
  return `<div class="wrap"><div class="txt">${th.length ? `<h1 class="risk${e ? ' on' : ''}">${f(t.homeCount, { x: `<b>${f(t.homeN, { n: e, t: th.length })}</b>` })}</h1><p class="when">${t.source}: ${PRE()}${lvs.some(x => x.src === 'ina') ? ', ' + A(INA, 'INA') : ''}. ${D.checked.levels ? `${t.checked}: ${dh(D.checked.levels)}. ` : ''}${h(tzl())}. ${PRE().includes('rioalert.com.ar') ? t.viaNo : ''}</p>${late('levels') || (vj.length ? lateP(f(t.oldN, { n: some(vj) })) : '')}` : `<h1>${h(C.name)}</h1>`}${sin.length ? `<p class="when">${f(t.outN, { n: some(sin, 6) })}</p>` : ''}${saltosP(C.regions.filter(r => r.hasLevel).map(lv))}<div class="finder">${FIND}<div class="btns" style="margin:0">${z ? `<a class="btn pri" href="${url(z.slug)}">${h(f(t.last, { n: z.name }))}</a>` : ''}<button class="btn${z ? '' : ' pri'}" id="loc">${t.myLoc}</button><button class="btn" data-share="top">${I.share}${t.share}</button></div><p class="when" id="locmsg" role="status">${h(locm || t.geoAsk + ' ' + t.myLocNote)}</p></div></div>${top.length ? `<div class="fast"><h2>${t.fastest}</h2><ul class="rows">${top.map(x => `<li><a class="row" href="${url(x.r.slug)}"><b>${h(x.r.name)}</b><span class="num">${cm(x.d24 * 100)}</span><span class="sm">${f(t.riverIn, { r: h(x.r.river) })}, ${M(x.v)}</span><span class="r">${t.in24}</span><span class="src w">${at(x)}, ${h(srcTx(x))} ${agedB(x)}</span></a></li>`).join('')}</ul></div>` : ''}</div>`;
}
// Resumen del continente: cuántas zonas y cuáles
function panoHtml() {
  const niv = C.regions.filter(r => r.hasLevel), L0 = niv.filter(r => !r.sgb && !r.sg).map(lv), L1 = niv.filter(r => r.sgb || r.sg).map(lv), own = L0.filter(cur), own1 = L1.filter(cur), enE = l => l.filter(x => state(x) === 'E').sort((a, b) => (b.v - b.e) - (a.v - a.e)).map(x => ({ r: x.r, s: Mo(x) })), ev = enE(own), rc = own.filter(x => state(x) === 'R').map(x => ({ r: x.r, s: Mo(x) }));
  const all = C.regions.map(r => [r, risksOf(r)]), g = (k, dir, s) => all.map(([r, l]) => ({ r, x: l.find(q => q.k === k) })).filter(o => o.x).sort((a, b) => dir * (a.x.v - b.x.v)).map(o => ({ r: o.r, s: s(o.x) }));
  // Zonas sin datos: se dicen, porque "ninguna" solo vale para las que se pudieron revisar.
  const n3 = C.regions.map(next3), mL = L0.length - own.filter(x => x.e != null).length, mI = L1.length - own1.filter(x => x.e != null).length, mH = n3.filter(x => x?.feels == null).length, mR = n3.filter(x => x?.rain == null).length, mD = C.regions.filter(r => !Number.isFinite(dryOf(r)?.r90)).length, all0 = C.regions.length;
  const ls = (l, sc) => l.map(o => `<a href="${url(o.r.slug, sc)}">${h(o.r.name)}</a> ${o.s}`).join(', ');
  const card = (name, l, miss, tot, sc, k0, src, extra = '', mt = t.missN) => { const ok = D && miss < tot, ks = [].concat(k0), k = ks[0], de = revisado, ch = ks.every(de) && ks.map(q => new Date(de(q)).toISOString()).sort()[0]; return `<li><h3>${name}</h3><p class="num">${ok ? l.length : '–'}</p>${!ok ? `<p>${D ? t.noInfo : t.loading}</p>` : l.length ? `<p>${ls(l.slice(0, 6), sc)}</p>${l.length > 6 ? `<details data-k="${sc}-${k}"><summary>${f(t.andMore, { n: l.length - 6 })}</summary><p>${ls(l.slice(6), sc)}</p></details>` : ''}` : `<p>${t.pNone}</p>`}${extra}${ok && miss ? `<p class="sm mut">${f(mt, { n: miss })}</p>` : ''}<p class="src">${t.source}: ${src}${ch ? `. ${t.checked}: ${dh(ch)}` : ''}</p>${ks.map(q => late(q)).filter((x, i, l) => l.indexOf(x) === i).join('')}</li>`; };
  const om = A(OM, 'Open-Meteo'), est = t.estim + '. ';
  const res = own.filter(x => x.res), fuentes = [...new Set([PRE(), A(DMH, 'DMH Paraguay'), ...res.map(srcG)])];
  return `<p class="mut">${f(t.panoNote, { n: all0 })}</p><ul class="pano">${card(t.pEvac, ev, mL, L0.length, 'level', ['levels', 'dmh', ...new Set(res.map(kL))], fuentes.join('; '), rc.length ? `<p><b>${t.stR}</b>: ${ls(rc, 'level')}</p>` : '', t.missE)}${card(t.pFlood, enE(own1), mI, L1.length, 'level', ['sgb', 'sg'], ['sgb', 'sg'].map(q => { const o = FTE(q); return A(o[1], o[0]); }).join('; '), '', t.missF)}${card(t.pHeat, g('heat', -1, x => deg(x.v)), mH, all0, 'heat', 'weather', om, `<p class="sm mut">${t.feels}</p>`)}${card(t.pRain, g('rain', -1, x => n(x.v, 0) + ' mm'), mR, all0, 'rain', 'weather', om)}${card(t.pDry, g('dry', 1, x => n(x.v, 0) + ' %'), mD, all0, 'heat', 'dry', `${om}, ${A(POWER, 'NASA POWER')}`)}</ul><details><summary>${t.howCalc}</summary><p class="sm">${t.rHow} ${t.dryNote}</p></details><p class="src">${est}</p>`;
}
// El pronóstico de la OMM es de diciembre de 2026: a los 90 días se deja solo el enlace al más nuevo.
const ninoHtml = () => `<div class="stack" style="max-width:68ch">${old('2026-12-22', 90) ? `<p>${t.ninoOld}</p>` : `<p>${t.ninoSay}</p><p>${t.ninoRain}</p>`}<p class="src">${t.source}: ${A(C.nino, L === 'en' || L === 'ko' ? 'WMO' : 'OMM')}, ${day('2026-12-22')}</p></div>`;
const FIND = `<input id="q" type="search" enterkeyhint="search" placeholder="${t.search}" aria-label="${t.search}" autocomplete="off"><p class="sm" id="foundn" role="status" hidden></p><ul class="rows" id="found" hidden></ul>`;
const nz = x => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function find() {
  const e = $('#found'), s = $('#foundn'); if (!e) return; const q = nz($('#q').value).trim(), on = document.body.classList.contains('finding');
  document.body.classList.toggle('finding', !!q); e.hidden = s.hidden = !q; if (!q) { e.innerHTML = s.textContent = ''; return; }
  const match = arr => arr.filter(r => nz(`${r.name} ${r.prov} ${r.river || ''} ${C.country[r.cc]}${r.href ? ' ' + t.medidor : ''}`).includes(q)).sort((a, b) => nz(b.name).startsWith(q) - nz(a.name).startsWith(q));
  const l = [...match(C.regions), ...match(C.med || [])], x = r => `${r.prov === r.name ? '' : r.prov + ', '}${C.country[r.cc]}`;
  const medRow = r => `<li><a class="row" href="${h(r.href)}"><span><b>${h(r.name)}</b> · ${t.medidor} <span class="sm mut">${h(r.river)}, ${h(x(r))}</span></span></a></li>`;
  s.textContent = !l.length ? t.noMatch : f(t.found, { n: l.length }) + (l.length > 8 ? '. ' + f(t.foundMore, { n: l.length - 8 }) : '');
  const html = l.slice(0, 8).map(r => r.href ? medRow(r) : SEC === 'board' ? brow(r, x(r)) : row(r, x(r))).join(''); if (e._h !== html || !e.firstChild) { const a = e.contains(document.activeElement) && document.activeElement.getAttribute('href'); e.innerHTML = e._h = html || `<li><a class="row" href="${url('', 'areas')}"><b>${t.allAreas}</b></a></li>`; if (a) $(`a[href="${a}"]`, e)?.focus({ preventScroll: true }); }
  // En el teléfono el teclado tapa media pantalla: el casillero sube para que se vean los resultados.
  if (!on && innerWidth < 760) $('.finder').scrollIntoView({ block: 'start' });
}
// Filtro de la lista y del mapa: sobre el último dato de cada zona, mientras no esté vencido (ver cur y wxIn)
let flt = '';
// INMET manda como descripción el mismo nombre y nivel que ya se muestran: repetida, no se escribe.
const alOf = r => (D?.alerts || []).filter(a => a.regs.includes(r.slug) && new Date(a.ex) > Date.now()).map(a => a.src === 'INMET' && t['sev' + a.sev] && esRepetida(a.d) ? { ...a, d: '' } : a), stOf = r => { const x = lv(r); return cur(x) ? state(x) : ''; }, rk = k => r => risksOf(r).some(x => x.k === k);
const FLT = { E: [t.fltE, r => stOf(r) === 'E' && !flo(lv(r))], F: [t.fltF, r => stOf(r) === 'E' && flo(lv(r))], A: [t.fltA, r => 'AR'.includes(stOf(r) || '-')], up: [t.fltUp, r => { const x = lv(r); return cur(x) && x.d24 > .005; }], al: [t.fltAl, r => alOf(r).length > 0], heat: [t.fltHeat, rk('heat')], rain: [t.fltRain, rk('rain')], dry: [t.fltDry, rk('dry')] };
const pass1 = r => !flt || FLT[flt][1](r);
const fltHtml = () => !D ? '' : `<div class="chips" role="group" aria-label="${t.fltT}"><button data-flt="" aria-pressed="${!flt}">${t.fltAll} (${C.regions.length})</button>${Object.entries(FLT).map(([k, [name, ok]]) => { const c = C.regions.filter(ok).length; return c || flt === k ? `<button data-flt="${k}" aria-pressed="${flt === k}">${name} (${c})</button>` : ''; }).join('')}</div>${flt ? `<p class="sm mut" style="margin-bottom:12px;max-width:68ch">${t.fltNote}</p>` : ''}`;
const zonesSec = () => `<div class="sh"><h2>${SEC === 'areas' || SEC === 'board' ? t.allAreas : t.chooseArea}</h2></div>${SEC === 'home' ? tzP() : ''}${SEC === 'areas' ? corteBox(null, 1) + saltosP(C.regions.filter(r => r.hasLevel).map(lv)) : ''}${SEC === 'board' ? '' : fltHtml()}<div class="groups">${zones()}</div>`;
function zones() {
  const g = {};
  const ORD = ['Formosa', 'PY', 'Chaco', 'Corrientes', 'Misiones', 'Santa Fe', 'Entre Ríos', 'AR', 'BR', 'UY', 'BO', 'PE', 'EC', 'CO', 'VE', 'CL'], key = r => r.cc === 'AR' && ORD.includes(r.prov) ? r.prov : r.cc;
  for (const r of C.regions.filter(pass1).sort((a, b) => ORD.indexOf(key(a)) - ORD.indexOf(key(b)))) (g[key(r)] ??= []).push(r);
  return Object.entries(g).map(([k, l]) => { const c = l[0].cc, p = k !== c; return `<div><h3>${h(p ? `${k}, ${C.country[c]}` : C.country[c])}</h3><ul class="rows">${l.map(r => { const e = p || r.prov === r.name ? '' : r.prov; return SEC === 'board' ? brow(r, e) : row(r, e); }).join('')}</ul></div>`; }).join('') || `<p>${t.fltNone}</p>`;
}
const othersHtml = () => { const l = gdOk(); return `<p class="mut">${t.othersNote}</p>${l.length ? gd(l) : `<p>${D ? t.noInfo : t.loading}</p>`}${late('gdacs')}`; };
// El mapa de ríos y la situación por país se leen aparte: su hora viene en sus propios archivos, que solo esta página pide para esto.
// Se vuelve a pedir con cada actualización; si falla, queda la hora que ya se veía. De cada archivo vale la respuesta más nueva, aunque llegue antes que una vieja.
let OTRAS = null; const OT = {};
const otrasFuentes = () => Promise.all(['rios', 'oficial'].map(k => fetch(`/data/${k}.js`, { cache: 'no-cache', signal: wait(15000) }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { if (j) OT[k] = keep(OT[k], j); }).catch(() => {}))).then(() => { OTRAS = { ...OT.rios, ...OT.oficial }; render(); });
const revOtras = (...l) => {
  if (!OTRAS) return t.loading;
  // "a+b": dos lecturas de la misma fuente; vale la más atrasada.
  const q = l.map(([k, n]) => [n, Math.min(...k.split('+').map(z => Date.parse(OTRAS[z]?.at)))]), v = q.filter(x => Number.isFinite(x[1])), no = q.filter(x => !Number.isFinite(x[1]));
  return v.length ? `${t.srcLast}: ${v.map(([n, a]) => `${n}, ${dh(a)}`).join('; ')}.${no.length ? ` ${no.map(x => x[0]).join(', ')}: ${t.srcSinHora}` : ''}` : t.srcSinHora;
};
function srcHtml() {
  const c = D?.checked || {}, RA = ['RíoAlert', 'https://rioalert.com.ar/'], mi = k => `${k} ${t.min}`, hr = k => `${k} ${t.hrs}`;
  const press = [...new Map(C.regions.filter(r => r.manual).map(r => [r.manual.src.u, [r.manual.src.n, r.manual.src.u]])).values()];
  const dw = Object.entries(D?.down || {}).filter(x => x[1] > 2).map(x => h(x[0])).join(', ');
  const r = [[t.level, 'levels', mi(10), [['Prefectura Naval Argentina', PNA], ['INA', INA], [`${RA[0]} (${t.respaldo})`, RA[1]]]], [`${t.level}: Paraguay`, 'dmh', hr(1), [['Dirección de Meteorología e Hidrología (DMH)', DMH]]], [t.ina, 'ina', hr(3), [['INA', INA]]], [t.dmhT, 'dmhfc', hr(6), [['DMH Paraguay', DMHP]]], [`${t.level}: ${C.country.BR}`, 'sgb', mi(30), [['Serviço Geológico do Brasil (SGB)', SGBR]]], [`${t.level}: ${C.country.UY}`, 'sg', hr(1), [['Comisión Técnica Mixta de Salto Grande', SGCT], ['SINAE (Uruguay)', SEG[1]]]], [t.repT, 'salto', hr(3), [['Comisión Técnica Mixta de Salto Grande', SGCT]]], [t.ref, 'calc', hr(1), [['Prefectura Naval Argentina', PNA], ['DMH Paraguay', DMH], ['Open-Meteo', OM]]], ...(press.length ? [[`${t.level}: ${t.stP.toLowerCase()}`, null, '', press]] : []), [t.atlas, null, revOtras(['ina', 'INA'], ['sat', 'INA, Red Hidrológica Nacional'], ['sgb', 'SGB'], ['ideam', 'IDEAM'], ['sia', 'SIAGUAPY']) + ' ' + t.srcTurno, [['INA (Argentina)', 'https://www.argentina.gob.ar/ina'], ['SGB (Brasil)', 'https://sace.sgb.gov.br/'], ['IDEAM (Colombia)', 'https://www.datos.gov.co/d/bdmn-sqnh'], ['SIAGUAPY (Paraguay)', 'https://siaguapy.mades.gov.py/monitoreo-cuencas-y-acuiferos/mapa']]], [t.sitAll, null, [revOtras(['ifrc+ops', 'IFRC GO'], ['gob', t.srcGob]), t.srcTurno, OTRAS?.mute?.length && f(t.srcMudo, { l: OTRAS.mute.map(k => h(C.country[k] || k)).join(', ') }), t.srcCifras].filter(Boolean).join(' '), [['IFRC GO', 'https://go.ifrc.org/'], ['Presidencia del Paraguay', 'https://www.presidencia.gov.py/'], ['SEN (Paraguay)', 'https://www.sen.gov.py/'], ['AGENFOR (Formosa)', 'https://agenfor.com.ar/'], ['INDECI (Perú)', 'https://www.gob.pe/indeci'], ['SINAE (Uruguay)', 'https://www.gub.uy/sistema-nacional-emergencias/'], ['SENAPRED (Chile)', 'https://senapred.cl/'], ['UNGRD (Colombia)', 'https://portal.gestiondelriesgo.gov.co/'], ['MIDR (Brasil)', 'https://www.gov.br/mdr/pt-br'], ['Cemaden (Brasil)', 'https://www.gov.br/cemaden/pt-br'], ['Gestión de Riesgos (Ecuador)', 'https://www.gestionderiesgos.gob.ec/']]], [t.hist, 'details', hr(3), [['INA', INA], RA]],
    [`${t.offAlerts} (${C.country.AR})`, 'alertsSmn', mi(5), [['SMN', 'https://www.smn.gob.ar/']]], [`${t.offAlerts} (${C.country.PY})`, 'alertsWmo', mi(5), [['DMH', 'https://cap-sources.s3.amazonaws.com/py-dmh-es/rss.xml'], WMO]], [t.otherCountries, 'alertsWmo', mi(5), [WMO]],
    [`${t.rain}, ${t.feels.toLowerCase()}`, 'weather', mi(30), [['Open-Meteo', OM]]], [t.stQ, 'flow', hr(6), [['Copernicus GloFAS', 'https://global-flood.emergency.copernicus.eu/'], ['Open-Meteo', OM]]], [`${t.rdT} (Argentina)`, 'roads', hr(1), [VIA]], [t.flT, null, t.srcVivo, [['Copernicus GFM', GFM]]], [`${t.map}: Formosa`, null, f(t.srcFijo, { d: day('2026-12-30') }), [['santidkk-adkx, mapa-rio-formosa', 'https://santidkk-adkx.github.io/rio-formosa/mapa/'], ['FABDEM v1-2', 'https://data.bris.ac.uk/data/dataset/s5hqmjcdj8yo2ibzi9b4ew3sn'], ['NASA ICESat-2', 'https://icesat-2.gsfc.nasa.gov/'], ['Municipalidad de Formosa, Ordenanza 6959', 'https://www.formosatuciudad.gob.ar/'], ['ReNaBaP', 'https://www.argentina.gob.ar/obras-publicas/renabap'], ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'], ['Copernicus GFM', GFM], ['Prefectura Naval Argentina', PNA]]], [t.lagT, null, f(t.srcFijo, { d: day('2026-12-28') }), [['INA', INA], ['DMH Paraguay', DMH]]], [t.dryT, 'dry', hr(12), [['Open-Meteo', OM], ['NASA POWER', POWER]]], [t.quakes, 'quakes', hr(1), [['USGS', 'https://earthquake.usgs.gov/']]], [t.others, 'gdacs', hr(1), [['GDACS', 'https://www.gdacs.org/']]],
    [`${t.latest}: ${C.country.AR}, ${C.country.PY}`, 'news', mi(10), [['El Comercial', 'https://www.elcomercial.com.ar/'], ['Diario Opinión', 'https://www.diariopinion.com.ar/'], ['Diario Exprés', 'https://www.expresdiario.com.ar/'], ['Diario Norte', 'https://www.diarionorte.com/'], ['Norte de Corrientes', 'https://www.nortecorrientes.com/'], ['Noticias Argentinas', 'https://noticiasargentinas.com/'], ['La Nación (PY)', 'https://www.lanacion.com.py/'], ['NEA HOY', 'https://neahoy.com/']]],
    [`${t.latest}: ${C.country.AR}, ${C.country.PY}`, 'news2', mi(45), [['ADN Digital', 'https://www.adndigital.com.py/'], ['APF Digital', 'https://www.apfdigital.com.ar/'], ['Cba24n', 'https://cba24n.com.ar/'], ['Chaco Día por Día', 'https://www.chacodiapordia.com/'], ['Clarín', 'https://www.clarin.com/'], ['Conclusión', 'https://www.conclusion.com.ar/'], ['Diamante FM', 'https://diamantefm.com.ar/'], ['Diario Panorama', 'https://www.diariopanorama.com/'], ['El Debate (Zárate)', 'https://www.eldebate.com.ar/'], ['El Diario (Paraná)', 'https://www.eldiario.com.ar/'], ['El Libertador', 'https://www.diarioellibertador.com.ar/'], ['El Litoral (Corrientes)', 'https://www.ellitoral.com.ar/'], ['El Territorio', 'https://www.elterritorio.com.ar/'], ['Hoy Día Córdoba', 'https://hoydia.com.ar/'], ['Infobae', 'https://www.infobae.com/'], ['InfoBAN', 'https://www.infoban.com.ar/'], ['Informate Salta', 'https://informatesalta.com.ar/'], ['Itapúa Noticias', 'https://itapuanoticias.tv/'], ['La Calle', 'https://www.lacalle.com.ar/'], ['Primera Edición', 'https://www.primeraedicion.com.ar/'], ['Ramallo Noticias', 'https://www.ramallonoticias.com.ar/'], ['RCC', 'https://rcc.com.py/'], ['Rosario3', 'https://www.rosario3.com/'], ['7Páginas', 'https://7paginas.com.ar/'], ['Sin Mordaza', 'https://www.sinmordaza.com/'], ['Zona Norte Diario', 'https://www.zonanortediario.com.ar/']]],
    [`${t.latest}: ${['BR', 'BO', 'PE', 'EC', 'CL', 'CO', 'VE'].map(k => C.country[k]).join(', ')}`, 'news2', mi(45), [['Agência Brasil', 'https://agenciabrasil.ebc.com.br/'], ['eju.tv', 'https://eju.tv/'], ['Gestión', 'https://gestion.pe/'], ['RPP', 'https://rpp.pe/'], ['El Universo', 'https://www.eluniverso.com/'], ['La Tercera', 'https://www.latercera.com/'], ['El Tiempo', 'https://www.eltiempo.com/'], ['Infobae Colombia', 'https://www.infobae.com/colombia/'], ['Efecto Cocuyo', 'https://efectococuyo.com/'], ['TalCual', 'https://talcualdigital.com/']]],
    [t.social, 'social', mi(10), [['Bluesky', 'https://bsky.app/'], ['Mastodon', 'https://mastodon.social/']]], [t.ninoT, null, f(t.srcTexto, { d: day('2026-12-22') }), [['WMO', C.nino]]], [t.tipsHeat, null, f(t.srcFijo, { d: day('2026-12-28') }), [['WHO / OMS', C.who]]], [t.map, null, t.srcVivo, [['OpenStreetMap', 'https://www.openstreetmap.org/copyright'], ['OpenFreeMap', 'https://openfreemap.org/'], ['Waze', 'https://www.waze.com/']]]];
  return `<div id="acerca" class="box"><h2 class="h2s">${t.abT}</h2>${[[t.abWhyT, t.abWhy], [t.abHasT, t.abHas], [t.abSeeT, `${t.abSee}<br>${[['Prefectura Naval', PNA], RA, ['INA', INA], ['SMN', 'https://www.smn.gob.ar/'], ['DMH Paraguay', DMH]].map(o => A(o[1], o[0])).join('<br>')}`], [t.abEndT, t.abEnd]].map(x => `<h3>${x[0]}</h3><p>${x[1]}</p>`).join('')}${C.repo ? `<p>${A(C.repo, t.repoT)}</p>` : ''}<p><b>${t.abSafe}</b></p></div><p style="max-width:68ch;margin-top:18px">${t.indep}</p><ul class="list" style="margin-top:16px">${r.map(x => `<li><b>${x[0]}</b><p>${x[3].map(o => A(o[1], o[0])).join('<br>')}</p>${x[1] ? `<p class="src">${t.srcEvery} ${x[2]}. ${t.srcLast}: ${c[x[1]] ? dh(c[x[1]]) : '–'}</p>${late(x[1])}${x[1] === 'levels' && D?.pna ? `<p class="src">${directo() && !D.pna.v ? '' : corteTx()}</p>` : ''}` : x[2] ? `<p class="src">${x[2]}</p>` : ''}</li>`).join('')}</ul>${C.mail ? `<div id="contacto" class="box" style="margin-top:22px"><h2 class="h2s">${t.ctT}</h2><p>${f(t.ctSay, { m: `<a href="mailto:${h(C.mail)}">${h(C.mail)}</a>` })}</p></div>` : ''}${dw ? `<p class="src">${f(t.srcDown, { n: dw })}</p>` : ''}${D?.partial || D?.inaPart ? `<p class="src">${t.inaPart}</p>` : ''}<div style="margin-top:22px">${amaruHtml()}</div><p style="margin-top:18px;max-width:68ch">${t.priv}${botReady() ? ' ' + h(t.botPriv) : ''}</p>`;
}

// --- Compartir
const chg = x => x.k === 'press' ? ` (${cm(x.delta)} ${t.sinceReport})` : Number.isFinite(x.d24) ? ` (${d24(x)})` : golpe(x);
function shareData(id) {
  const goes = id === 'top' ? (SEC === 'home' ? '' : SEC) : id === 'near' || (id === 'level' && !R?.hasLevel) ? '' : id, base = location.origin + (R ? url(R.slug, goes) : SEC === 'home' ? url('', '') : location.pathname), l = [];
  if ((id === 'map' || id === 'top') && conAgua && window.EXT) return window.EXT.share();
  if (id === 'board') { const name = R ? f(t.bOf, { n: R.name }) : t.board; return { title: name, text: name, url: location.origin + url(R?.slug || '', 'board') }; }
  if (id === 'compare' || (id === 'level' && (sel.length !== 1 || sel[0] !== R?.slug)) || (id === 'top' && SEC === 'level' && sel.length > 1)) {
    const l2 = sel.map(z => ({ r: bySlug[z], x: lv(bySlug[z]) })).map(({ r, x }) => x.v == null ? `${r.name}: ${t.stN}` : `${x.k === 'ref' ? x.r.name : r.name}: ${M(x.v)}${chg(x)}, ${(x.k === 'press' ? t.reported : t.measured).toLowerCase()} ${at(x)}, ${srcTx(x)}`);
    return { title: t.compare, text: `${t.compare}\n${l2.join('\n')}`, url: `${location.origin}/${L}/${C.sec.compare}/?z=${sel.join()}${sel.length > 1 && modo() === 'r' ? '&m=r' : ''}${days === 14 ? '' : '&d=' + days}` };
  }
  if (id === 'now') { const T0 = f(t.nowT, { n: R.name }), tx1 = e => e.textContent.replace(/\s+/g, ' ').trim(); return { title: T0, text: `${T0} (${dh(Date.now())})\n${$$('.now>li').map(li => `• ${tx1($('a', li)).replace(/\.$/, '')}. ${[...$$('p:not(.src)', li), ...$$('p.src', li)].map(tx1).join(' ')}`).join('\n')}`, url: location.origin + url(R.slug, '') }; }
  if (!R && ['atlas', 'sit', 'don'].includes(SEC)) { const T0 = document.title.split(' | ')[0]; return { title: T0, text: T0, url: SEC === 'atlas' ? location.href : base }; }
  if (!R) return { title: C.name, text: `${C.name}\n${t.tagline}`, url: base };
  const x = lv(R), k0 = id === 'top' ? (SEC === 'home' ? 'level' : SEC) : id, k = (k0 === 'level' || k0 === 'near') && !R.hasLevel ? 'wx' : k0;
  if (k === 'wx' || k === 'heat') {
    const w = wxOf(R), q = next3(R); l.push(`${R.name}${w ? `: ${(w.ap == null ? t.tmp : t.feelsNow).toLowerCase()} ${deg(w.ap ?? w.t)}` : ''}.${q ? ` ${t.feels3}: ${deg(q.feels)}. ${t.rain3}: ${n(q.rain, 0)} mm.` : ''}`); for (const o of risksOf(R)) l.push(`${t[RN[o.k]]} (${t.estim.toLowerCase()}): ${riskSay(o)}`); if (w) l.push(`${t.source}: Open-Meteo, ${dh(w.at)}.`);
  } else if (k === 'level' || k === 'near') {
    if (x.v != null) { l.push(`${f(t.riverIn, { r: x.r.river })}, ${x.r.name}: ${M(x.v)}${chg(x)}.`); l.push(`${x.k === 'press' ? t.reported : t.measured} ${at(x)}${(s => s ? ` (${s})` : '')(aged(x))}. ${t.source}: ${srcTx(x)}.`); if (x.k !== 'press' && say(x)) l.push(sayR(x)); } else l.push(`${R.name}: ${t.noLevel}`);
  } else if (k === 'rain') { const w = wxOf(R); if (w) l.push(`${R.name}, ${t.next24.toLowerCase()}: ${n(w.n24, 0)} mm. ${t.last24}: ${n(w.p24, 0)} mm. ${t.source}: Open-Meteo, ${dh(w.at)}.`); for (const a of mine().slice(0, 2)) l.push(`${a.src}: ${evT(a)}, ${dh(a.on)} – ${dh(a.ex)}.`); }
  else if (k === 'evac') { l.push(`${R.name}. ${t.call}: ${R.phones.map(p => `${p.n} ${tx(p)}`).join(', ')}.`); if (R.shelters) l.push(`${t.shelters}: ${R.shelters.map(s => s.name).join(', ')}.`); }
  else l.push(`${R.name}: ${t[k] || t.tagline}`);
  return { title: `${R.name}: ${t[k] || t.risksT}`, text: l.join('\n'), url: base + (k === 'level' && id !== 'near' && days !== 14 ? '?d=' + days : '') };
}
const dlg = document.createElement('dialog'); document.body.append(dlg);
const pop = () => dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', ''), shut = () => dlg.close ? dlg.close() : dlg.removeAttribute('open');
function sheet(d) {
  if (/\d\d:\d\d/.test(d.text)) d = { ...d, text: `${d.text}\n(${tzl()})` };
  const e = encodeURIComponent, all = `${d.text}\n${d.url}`;
  dlg.innerHTML = `<div class="sheet"><div class="hd"><h2>${t.share}</h2><button class="shr" data-x aria-label="${t.close}" style="width:auto;padding:0 13px">${t.close}</button></div><pre></pre><div class="g"><a class="btn pri" target="_blank" rel="noopener" href="https://wa.me/?text=${e(all)}">WhatsApp</a><a class="btn" target="_blank" rel="noopener" href="https://t.me/share/url?url=${e(d.url)}&text=${e(d.text)}">Telegram</a><a class="btn" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${e(d.url)}">Facebook</a><a class="btn" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${e(d.text)}&url=${e(d.url)}">X</a><button class="btn" data-c="u">${t.copyLink}</button><button class="btn" data-c="a">${t.copyText}</button>${navigator.share ? `<button class="btn" data-n style="grid-column:1/-1">${t.moreApps}</button>` : ''}</div></div>`;
  $('pre', dlg).textContent = all; pop();
  dlg.onclick = async ev => {
    const b = ev.target.closest('button'); if (ev.target === dlg || b?.dataset.x !== undefined) return shut();
    if (b?.dataset.c) { const s = b.dataset.c === 'u' ? d.url : all; try { await navigator.clipboard.writeText(s); } catch { const a = document.createElement('textarea'); a.value = s; dlg.append(a); a.select(); document.execCommand('copy'); a.remove(); } b.textContent = t.copied; }
    if (b?.dataset.n !== undefined) navigator.share({ title: d.title, text: d.text, url: d.url }).catch(() => {});
  };
}

// --- Avisar un dato equivocado: lo lee solo el administrador
const TEMA = { home: R && !R.hasLevel ? 'lluvia' : 'nivel', est: 'nivel', level: 'nivel', compare: 'nivel', rain: 'lluvia', heat: 'lluvia', map: 'ruta', evac: 'refugio', news: 'noticia' }[SEC] || 'otro';
// El medidor o el país van en el texto: el aviso solo guarda la ciudad. El panel lee de ahí el medidor para enlazar su página.
const LUGAR = medidor ? `${medidor.name} (${B.est})` : PCC ? C.country[PCC] : '';
function askErr() {
  dlg.innerHTML = `<form class="sheet" id="ef" aria-labelledby="ert"><div class="hd"><h2 id="ert">${t.erT}</h2><button type="button" class="shr" data-x style="width:auto;padding:0 13px">${t.close}</button></div>${R ? `<p><b>${h(R.name)}</b></p>` : ''}<p class="sm">${R ? f(t.erNo, { p: phLine(R) }) : t.erNo0}</p><div id="efb"><label>${t.erK}<select name="tema">${['nivel', 'lluvia', 'ruta', 'refugio', 'telefono', 'noticia', 'otro'].map(k => `<option value="${k}"${k === TEMA ? ' selected' : ''}>${t['er_' + k]}</option>`).join('')}</select></label><label>${t.erTx}<textarea name="txt" rows="4" maxlength="500" required></textarea></label><input name="web" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="sm mut">${t.erPriv}</p><button class="btn pri">${t.erGo}</button></div><p id="emsg" role="status"></p></form>`;
  if (LUGAR) $('textarea', dlg).value = LUGAR + '\n';
  dlg.onclick = e => { if (e.target.closest('[data-x]')) shut(); }; pop();
}
document.addEventListener('submit', async e => {
  if (e.target.id !== 'ef') return; e.preventDefault(); const F = e.target, b = $('.pri', F), m = $('#emsg', F); if (b.disabled) return; b.disabled = true; m.textContent = '';
  // El nombre que ya venía puesto no cuenta como texto.
  let j; if (LUGAR && $('textarea', F).value.replace(LUGAR, '').trim().length < 5) j = { err: 'short' }; else try { const r = await fetch('/api/error', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(new FormData(F)), reg: R?.slug || '', sec: SEC === 'est' ? 'level' : SEC, lang: L }), signal: wait(15000) }); j = await r.json(); } catch { j = { err: 'server' }; }
  b.disabled = false; m.className = j.ok ? 'ok' : 'bad'; m.textContent = j.ok ? t.erOk : { fast: t.erFast, closed: t.erShut }[j.err] || t['e' + j.err] || t.eserver;
  if (j.ok) { $('#efb', F).hidden = true; $('[data-x]', F).focus(); }
});

// --- Plegar: en las páginas largas cada título abre o cierra su parte. El teléfono lo recuerda, igual para todas las zonas.
const FP = ['home', 'level', 'rain', 'heat', 'map', 'evac', 'news', 'areas'].includes(SEC), fk = SEC + (R ? '' : '0') + '/';
const shutK = new Set((() => { try { const l = JSON.parse(store.get('plegado')); return Array.isArray(l) ? l.filter(x => typeof x === 'string').slice(-300) : []; } catch { return []; } })());
const DEF = new Set(['home/call', 'home/news', 'home/more']), isShut = k => shutK.has(k) || DEF.has(k) && !shutK.has('+' + k); // en la portada empiezan cerradas
const foldBar = () => FP ? `<div class="fbar"><button class="btn" data-foldall>${t.fAll}</button><span class="sm mut">${t.fHint}</span></div>` : '';
function setFold(b, shut) {
  const body = document.getElementById(b.getAttribute('aria-controls')); if (!body) return;
  b.setAttribute('aria-expanded', !shut); body.hidden = shut; (b.closest('.sh') || b.parentNode).classList.toggle('cl', shut);
  // Cerrar las alertas nunca las esconde del todo: queda a la vista cuántas hay.
  const k = $$('.al', body).map(u => `${u.dataset.t}: ${$$('li', u).reduce((a, x) => a + +(x.dataset.n || 1), 0)}`).join('. '), no = [...new Set([b.closest('.alw'), ...$$('.alw', body)].filter(Boolean).map(x => x.dataset.no).filter(Boolean))].join(' '), prev = body.previousElementSibling;
  const sum = prev?.classList.contains('fsum') ? prev : k || no ? body.insertAdjacentElement('beforebegin', Object.assign(document.createElement('p'), { className: 'fsum' })) : null;
  if (sum) { sum.innerHTML = `${I.warn}<b>${k ? h(k) + '. ' : ''}${h(no || '')}</b>`; sum.hidden = !shut || !(k || no); }
  if (!shut) $$('.chart', body).forEach(draw);
}
function foldLabel() { const b = $('[data-foldall]'), l = $$('[data-fold]'); if (b) b.textContent = l.length && l.every(x => x.getAttribute('aria-expanded') === 'false') ? t.fOpen : t.fAll; }
function folds(e, id) {
  if (!FP) return; let i = 0, two = 0; const open = id === 'zones' && flt;
  for (const H of [...$$('h2', e), ...$$('h3', e)]) {
    if (H.closest('li,summary,.hero,.nf') || $('a', H) || (H.tagName === 'H3' && H.closest('.fb') && id !== 'zones')) continue;
    const top = H.closest('.sh') || H, body = document.createElement('div'); body.className = 'fb'; body.id = `f-${id}-${i++}`;
    for (let n = top.nextSibling, x; n && !(n.nodeType === 1 && (n.matches('h2,.sh') || (n.tagName === 'H3' && H.tagName === 'H3')));) { x = n.nextSibling; body.append(n); n = x; }
    if (!body.children.length) continue; top.after(body);
    const key = fk + (H.tagName === 'H2' ? id + (two++ ? ':' + two : '') : H.textContent), b = document.createElement('button'); b.className = 'fold'; b.dataset.fold = key; b.setAttribute('aria-controls', body.id); b.append(...H.childNodes); b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'); H.append(b);
    setFold(b, !open && isShut(key));
  }
}
function toggle(list, shut) {
  const next = new Set(list.map(b => b.dataset.fold)), rest = [...shutK].filter(k => !next.has(k.replace(/^\+/, ''))); shutK.clear();
  for (const k of [...rest, ...(shut ? next : [...next].filter(k => DEF.has(k)).map(k => '+' + k))]) shutK.add(k);
  for (const b of list) setFold(b, shut); store.set('plegado', JSON.stringify([...shutK])); foldLabel();
}

// --- Armado: solo se reescribe la parte que cambió
const cache = {}, main = $('main'), drop = id => { document.getElementById('s-' + id)?.remove(); delete cache[id]; };
function put(id, cls, html) {
  $('#nojs')?.remove(); let e = document.getElementById('s-' + id); if (!e) { e = document.createElement('section'); e.id = 's-' + id; e.className = cls; main.append(e); }
  html = html.replace(/(\p{L})\.\. /gu, '$1. '); if (cache[id] === html) return; cache[id] = html; // "27 de dez.."
  // Se conservan los desplegables abiertos y el foco del teclado.
  const sk = x => (x.parentNode.dataset.k || '') + '|' + x.textContent, open = new Set($$('details[open]>summary', e).map(sk)), a = e.contains(document.activeElement) ? document.activeElement : null, sm = a?.tagName === 'SUMMARY' ? sk(a) : null, key = a && !sm && (a.id ? '#' + a.id : a.closest('.chart') ? '.chart svg' : a.tagName + [...a.attributes].filter(q => /^(data-|href$|name$)/.test(q.name)).map(q => `[${q.name}="${CSS.escape(q.value)}"]`).join(''));
  let nro = 0; try { if (key) nro = Math.max(0, $$(key, e).indexOf(a)); } catch { /* selector raro */ } // el mismo enlace puede estar varias veces
  e.innerHTML = html; folds(e, id); $$('details', e).forEach(x => { const s = $('summary', x); if (s && open.has(sk(s))) x.open = true; });
  if (sm) $$('summary', e).find(x => sk(x) === sm)?.focus({ preventScroll: true });
  if (key) { if (key === '.chart svg') $$('.chart', e).forEach(draw); try { ($$(key, e)[nro] || $(key, e))?.focus({ preventScroll: true }); } catch { /* sin ese elemento */ } }
}
const sec = (id, html) => put(id, 's band', `<div class="wrap">${html}</div>`);
const title = (name, id) => H1(`${h(R.name)}: ${name.toLowerCase()}`, id, name);
function render() {
  expire(); if (map) marks();
  if (R && SEC === 'home') {
    put('hero', 'hero band', hero()); aviso(R); sec('now', nowHtml() + botHtml()); put('mine', 'mine band', `<div class="wrap">${mineHtml()}<button class="btn" data-foldall>${t.fAll}</button></div>`);
    if (R.hasLevel) { sec('level', head('level', t.lvRain, 1) + graphBrief()); const q = nearHtml(1); q ? sec('near', q) : drop('near'); } else sec('rain', head('rain', t.rain, 1) + rainBrief()); sec('call', head('evac', t.call, 1) + callBrief()); sec('news', head('news', t.news, 1) + newsBrief());
    if (!R.hasLevel) sec('near', nearHtml(1)); sec('more', moreHtml());
  } else if (R) {
    if (SEC === 'level') { put('hero', 'hero band', hero()); aviso(R); sec('level', head('level', t.lvRain) + graphHtml() + (B.aguaTitle ? `<p class="btns"><a class="btn" href="${url(R.slug, 'map')}#agua">${h(B.aguaTitle)}</a></p>` : '')); const q = nearHtml(); q ? sec('near', q) : drop('near'); sec('more', amaruHtml() + botHtml()); }
    if (SEC === 'rain') { sec('rain', `${title(t.rain, 'rain')}<div><h2 class="h2s">${t.offAlerts}</h2>${alertsHtml()}</div><div style="margin-top:28px">${rainHtml()}</div>`); if (!R.hasLevel) sec('chart', `<h2 class="h2s">${t.rainMm}</h2>${graphHtml()}`); sec('more', amaruHtml()); }
    if (SEC === 'heat') sec('heat', title(t.heat, 'heat') + foldBar() + `<div>${risksHtml()}</div>` + `<div style="margin-top:28px">${feelsHtml()}</div>` + hazards());
    if (SEC === 'map') { if (!mapP && (!conAgua || !$('#agua'))) sec('map', title(t.map, 'map') + mapHtml()); if (conAgua) window.EXT?.render(); sec('roads', roadsHtml()); sec('waze', wazeHtml()); sec('places', `<div class="two"><div>${barrioHtml()}</div><div>${shelterHtml()}</div></div>`); }
    if (SEC === 'evac') sec('evac', title(t.evac, 'evac') + callHtml() + foldBar() + evacFull());
    if (SEC === 'news') sec('news', title(t.news, 'news') + foldBar() + newsHtml(1));
    if (SEC === 'board') { sec('form', form0 ??= formHtml()); sec('posts', postsHtml()); }
  } else if (SEC === 'compare') { const g = graphHtml(), l = sel.map(z => lv(bySlug[z])); sec('compare', H1(t.compare, 'compare', t.compare) + (l.some(x => x.r?.gauge) ? corteBox(null, 1) : '') + saltosP(l) + g); } // las zonas elegidas se saben después de armar el gráfico
  else if (SEC === 'board') { sec('form', form0 ??= entryHtml()); sec('active', activeHtml()); sec('zones', zonesSec()); }
  else if (SEC === 'areas') { sec('form', form0 ??= `${H1(t.allAreas, 'top', t.allAreas)}<div class="finder box">${FIND}<div class="btns" style="margin:0"><button class="btn pri" id="loc">${t.myLoc}</button><a class="btn" href="/${L}/?todo=1">${t.allPano}</a></div><p class="sm mut" id="locmsg" role="status">${t.myLocNote}</p></div>${foldBar()}`); sec('zones', zonesSec()); }
  else if (SEC === 'sources') sec('src', H1(t.sources) + srcHtml());
  else if (['atlas', 'sit', 'don', 'est'].includes(SEC)) window.EXT?.render();
  else if (SEC === 'versions') ; // el texto ya viene escrito en la página
  else {
    // Mientras se busca no se toca el casillero, pero el resumen del peligro se actualiza igual.
    const H = homeHero(), box = $('#q')?.value && $('#s-hero .txt'), rest = e => [...e.children].filter(x => !x.matches('.finder'));
    if (!box) put('hero', 'hero homeh band', H);
    else { const d = document.createElement('div'); d.innerHTML = H; rest(box).forEach(x => x.remove()); box.prepend(...rest($('.txt', d))); $('#s-hero .fast')?.remove(); box.after(...$$('.fast', d)); cache.hero = '-'; }
    aviso();
    const hd = (x, id, z) => `<div class="sh"><h2>${x}</h2>${id ? shr(id, x) : ''}</div>${z ? tzP() : ''}`;
    put('folds', 'band', `<div class="wrap"><div class="btns" style="margin:0 0 6px">${['atlas', 'sit', 'don'].map(k => `<a class="btn" href="${url('', k)}">${t[k === 'sit' ? 'sitAll' : k]}</a>`).join('')}</div>${foldBar()}</div>`); sec('pano', hd(t.pano, 'top') + panoHtml()); sec('zones', zonesSec()); sec('nino', hd(t.ninoT) + ninoHtml()); sec('compare', hd(t.compare, 'compare', 1) + graphHtml()); if (!mapP) sec('map', hd(t.map, '', 1) + mapHtml()); sec('news', hd(t.news, '', 1) + newsHtml());
    sec('board', hd(t.board, 'board') + `<p style="max-width:62ch">${t.bIntro}</p><div class="btns"><a class="btn" href="${url('', 'board')}">${t.bPick}</a></div>`); sec('others', hd(t.others) + othersHtml());
  }
  find(); charts(); foldLabel(); if (D) bar();
}
const seenW = new WeakSet(), ro = !window.ResizeObserver ? { observe() {} } : new ResizeObserver(es => es.forEach(e => { if (D && e.target.isConnected && e.target._w !== e.contentRect.width) { e.target._w = e.contentRect.width; draw(e.target); } }));
// La regla ocupa todo el alto del texto. En el celular, si el texto es largo, se dibuja más alta: si no, los carteles quedan cortados a la derecha.
const fit = () => {
  const e = $('.scene'); if (!e) return; const r = e.clientHeight / e.clientWidth || 2, nar = innerWidth < 760, H = Math.round(Math.max(460, nar ? 110 * r : 0)), k = H + ' ' + nar;
  if (e._k !== k) { if (e._k || H > 460) e.innerHTML = scene(lv(R), H); e._k = k; }
  $('svg', e).setAttribute('viewBox', `0 0 ${H / r} ${H}`);
  if (rs && !seenW.has(e)) { seenW.add(e); rs.observe(e); }
};
// La letra definitiva puede llegar después y cambiar el alto del texto. El dibujo no cambia el tamaño de su caja.
const rs = window.ResizeObserver && new ResizeObserver(fit);
addEventListener('resize', () => { fit(); if (!window.ResizeObserver) $$('.chart').forEach(draw); });
const charts = () => fit() || $$('.chart').forEach(c => { if (!c.firstChild) { draw(c); } if (!seenW.has(c)) { seenW.add(c); ro.observe(c); } });
// Qué se revisó y cuándo, según la página. De varias fuentes juntas vale la más atrasada. En fuentes cada una lleva la suya.
function piePartes(k, c) {
  const c0 = D.checked, peor = (...l) => l.some(q => !c0[q]) ? null : l.map(q => c0[q]).sort()[0], ar = R?.cc === 'AR', py = R?.cc === 'PY';
  // Comparar y la página del nivel muestran varios puertos, a veces de fuentes distintas. La portada junta los de los dos países.
  const varios = l => { const v = l.map(r => { const x = lv(r); return ['own', 'ref'].includes(x?.k) ? chkL(x) : c0[kZ(r)]; }); return v.some(q => !q) ? null : v.map(q => new Date(q).toISOString()).sort()[0]; };
  const porPais = q => { const l = C.regions.filter(r => r.cc === q && r.hasLevel); return l.length ? varios(l) : c0[{ AR: 'levels', PY: 'dmh', BR: 'sgb', UY: 'sg' }[q]]; };
  const elegidos = [...new Set([R, ...sel.map(s => bySlug[s])])].filter(r => r?.hasLevel);
  const nivel = k === 'weather' ? [] : R || SEC === 'compare' ? [[t.level, ['level', 'compare'].includes(SEC) && elegidos.length ? varios(elegidos) : c]] : ['AR', 'PY', 'BR', 'UY'].map(q => [`${t.level} (${C.country[q]})`, porPais(q)]), lluvia = [[t.rain, c0.weather]], avisos = [[t.offAlerts, R ? c0[ar ? 'alertsSmn' : 'alertsWmo'] : peor('alertsSmn', 'alertsWmo')]];
  if (SEC === 'sources') return [];
  if (SEC === 'atlas') return avisos; // cada estación dice cuándo se midió y quién la publica
  if (SEC === 'level') return [...nivel, ...lluvia];
  if (SEC === 'compare') return [...(sel.length && !elegidos.length ? [] : nivel), ...lluvia];
  if (SEC === 'rain') return [...lluvia, ...avisos];
  if (SEC === 'heat') return lluvia;
  if (SEC === 'map') return [...nivel, ...(k === 'weather' ? lluvia : []), ...(ar ? [[t.rdT, c0.roads]] : [])];
  if (SEC === 'news') return [[t.news, R ? peor(...(ar || py ? ['news', 'news2'] : ['news2']), 'social') : peor('news', 'news2', 'social')]];
  return [...nivel, ...lluvia, ...avisos];
}
const stamp = d => Math.max(0, ...Object.values(d?.checked || {}).map(s => +new Date(s)));
// Estas páginas no muestran los datos generales: ni su hora ni su atraso dicen nada de lo que se ve ahí. El muro sabe por su cuenta si pudo leerse.
const SOLA = ['board', 'sit', 'don', 'versions', 'est'].includes(SEC);
function bar() {
  const e = $('#chk'); if (!e) return;
  if (SOLA) { const cae = SEC === 'board' ? fail : stale; e.textContent = cae ? t.offline : ''; return void e.classList.toggle('bad', cae); }
  if (!D) return void (e.textContent = t.loading);
  const x = R?.hasLevel && lv(R), seen = ['own', 'ref'].includes(x?.k), k = R && !R.hasLevel ? 'weather' : R ? kZ(R) : 'levels', c = seen ? chkL(x) : D.checked[k], gap = Math.floor((Date.now() - stamp(D)) / 36e5);
  // Cada hora dice de qué es, y en cada página solo va lo que esa página muestra.
  const l = SEC === 'evac' ? [[t[k === 'weather' ? 'rain' : 'level'], c]] : piePartes(k, c);
  e.textContent = `${stale ? t.offline + ' ' : ''}${gap >= 2 ? f(t.lateAll, { n: gap }) + ' ' : ''}${l.map(([n, a]) => a ? f(SEC === 'evac' ? t.chkEv : t.chkK, { a: ago(a), k: n }) : `${n}: ${t.lateNo}`).join(' · ')}`.trim(); e.classList.toggle('bad', stale || gap >= 2 || l.some(q => !q[1]) || (l.some(q => q[0] === t.level) && x?.res && !fresh(x.res)));
  // Lo mismo arriba de todo: que los datos sean viejos importa tanto como los datos.
  const half = Date.now() - stamp(D) > 18e5, m = pre ? half ? f(t.preSaved, { a: ago(stamp(D)) }) : '' : stale && half ? `${t.offline} ${t.checked}: ${ago(stamp(D))}` : gap >= 2 ? f(t.lateAll, { n: gap }) : '';
  let w = $('#net'); if (!w && m) { w = document.createElement('div'); w.id = 'net'; w.className = 'band'; w.setAttribute('role', 'status'); main.before(w); }
  if (w && w._m !== m) { w._m = m; w.innerHTML = m && `<div class="wrap">${I.warn}<span>${h(m)}</span></div>`; w.hidden = !m; }
}

// Datos en vivo. Si fallan, lo más nuevo entre lo que ya se veía, lo guardado en el teléfono y lo que se publicó con la página.
// Líneas de las rutas, aparte: si tardan o fallan, el resto del mapa sigue y se vuelve a pedir con los próximos datos.
const loadRG = () => { if (!RG && R && SEC === 'map') fetch(C.rutas, { signal: wait(10000) }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { RG = j; rgErr = false; }, () => { rgErr = true; }).then(() => { if (D) render(); marks(); }); };
// Un solo pedido en curso y un solo reloj, incluso al volver a la pestaña.
function poll(task, base, failed) {
  let timer, pending, due = 0, delay = base;
  function run(older) {
    if (pending) return older ? pending.then(() => run(true)) : pending;
    clearTimeout(timer);
    pending = task(older).finally(() => {
      pending = null;
      delay = failed() ? Math.min(delay * 2, 6e5) : base;
      due = Date.now() + delay;
      timer = setTimeout(() => { if (!document.hidden) run(); }, delay);
    });
    return pending;
  }
  // early: cuánto antes de la hora se acepta pedir al volver a la pestaña, salvo que venga fallando.
  run.resume = (early = 0) => { if (Date.now() >= due - (failed() ? 0 : early)) return run(); };
  return run;
}
const wall = poll(older => (R ? posts(older) : counts()).finally(bar), 6e4, () => fail);
const load = poll(loadData, 3e5, () => stale);
const okD = j => { if (!j?.regions || !stamp(j)) throw 0; return j; };
let pre = false; // se está mostrando lo guardado mientras llega lo nuevo
async function loadData() {
  window.EXT?.refreshStation?.();
  loadRG();
  const get = async u => { const r = await fetch(u, { cache: 'no-cache', signal: wait(15000) }); if (!r.ok) throw 0; return okD(await r.json()); };
  // El primer pedido sale desde la cabecera de la página, antes de que lleguen los programas (ver build.mjs).
  const first = () => { const p = window.P; window.P = null; return p ? Promise.race([p.then(okD), new Promise((_, no) => wait(15000).addEventListener('abort', no))]) : get('/data/latest.js'); };
  try { const j = await first(); if (stamp(j) >= stamp(D)) D = j; stale = pre = false; store.set('datos2', JSON.stringify(D)); }
  catch {
    const saved = pre; stale = true; pre = false; const c = [D]; try { c.push(okD(JSON.parse(store.get('datos2')))); } catch { /* nada guardado */ }
    if (!D || saved) try { c.push(await get('/data/snapshot.json')); } catch { /* tampoco */ }
    D = c.sort((a, b) => stamp(b) - stamp(a))[0]; if (D) store.set('datos2', JSON.stringify(D));
  }
  render(); $$('.chart').forEach(c => { if (!c.contains(document.activeElement) && $('.tip', c)?.hidden !== false) draw(c); }); marks(); bar(); if (!D && !SOLA) $('#chk').textContent = t.noData;
  document.body.classList.remove('wait'); bk = backup(); past(); if (SEC === 'sources') otrasFuentes(); if (conAgua) window.EXT?.refresh();
}
document.addEventListener('click', e => {
  // Elegir una zona de la lista la deja como propia, salvo que ya hubiera otra elegida.
  const a = e.target.closest('a[data-z]'); if (a && ['home', 'areas', 'board'].includes(SEC) && !R && !fixed()) { store.set('zona', a.dataset.z); store.set('zonaBy', 'list'); }
  const b = e.target.closest('button'); if (!b || dlg.contains(b)) return; const d = b.dataset;
  if (d.fold) return toggle([b], b.getAttribute('aria-expanded') === 'true');
  if (d.foldall !== undefined) { const l = $$('[data-fold]'); return toggle(l, l.some(x => x.getAttribute('aria-expanded') === 'true')); }
  if (d.flt !== undefined) { flt = d.flt; const m = b.closest('#mapflt'); render(); if (map && !R) { marks(); fitAll(); } if (m) $(`#mapflt [data-flt="${flt}"]`)?.focus({ preventScroll: true }); return; }
  if (b.id === 'err') return askErr();
  if (d.share) sheet(shareData(d.share)); else if (d.link) sheet({ title: d.t, text: d.t, url: d.link });
  else if (d.rep) { b.disabled = true; fetch(`/api/muro/${encodeURIComponent(d.rep)}/denuncia`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => { if (!r.ok) throw 0; repd.add(d.rep); b.textContent = t.bReported; }).catch(() => { b.disabled = false; b.textContent = t.bRepFail; }); }
  else if (d.mine !== undefined) { saved = store.set('zona', R.slug) && store.set('zonaBy', 'list') ? 'ok' : 'no'; render(); } else if (b.id === 'bold') wall(true); else if (d.days) { days = +d.days; sync(); render(); } else if (d.lead) { lead = +d.lead; render(); $(`[data-lead="${lead}"]`)?.focus({ preventScroll: true }); } else if (d.mode) { mode = d.mode; sync(); render(); } else if (d.rm) { sel = sel.filter(x => x !== d.rm); sync(); render(); past(); } else if (d.scope) { scope = d.scope; render(); }
  else if (d.topic !== undefined) { topic = d.topic; const q = [todo() && 'todo=1', topic && 't=' + topic].filter(Boolean).join('&'); history.replaceState(null, '', q ? '?' + q : location.pathname); render(); }
  else if (d.road) seeRoad(d.road); else if (d.view && map) { const c = innerWidth < 700 && b.closest('#aCapas'); if (c) { c.open = false; $('summary', c).focus({ preventScroll: true }); } view = d.view; $$('[data-view]').forEach(x => x.setAttribute('aria-pressed', x.dataset.view === view)); if (!(conAgua && view === 'city' && window.EXT?.city())) map.flyTo({ center: [R.lon, R.lat], zoom: ZM[view] }); } else if (d.lay && conAgua) window.EXT?.toggleSat(); else if (d.lay && map) { lay.flood = !lay.flood; b.setAttribute('aria-pressed', lay.flood); map.getLayer('agua') && map.setLayoutProperty('agua', 'visibility', lay.flood ? 'visible' : 'none'); }
  else if (d.waze !== undefined) { const i = document.createElement('iframe'); i.src = `https://embed.waze.com/iframe?zoom=12&lat=${R.lat}&lon=${R.lon}&pin=1`; i.title = 'Waze'; i.allow = 'fullscreen'; b.replaceWith(i); }
  else if (b.id === 'mapgo') openMap(); else if (b.id === 'upd') load();
  else if (b.id === 'loc') locate();
});
document.addEventListener('change', e => { if (e.target.id === 'addz' && e.target.value) { addSel(e.target.value); sync(); render(); backup(); past(); } });
document.addEventListener('input', e => { if (e.target.id === 'q') find(); });
if (conAgua) document.addEventListener('change', e => { const k = e.target.dataset.capa; if (k in capas) { capas[k] = e.target.checked; verCapas(); } });
document.addEventListener('keydown', e => { if (e.target.id === 'q' && e.key === 'Enter' && !e.isComposing) $('#found a')?.click(); });
// Lo común de los programas que se cargan después, cada uno en su página.
if (['atlas', 'sit', 'don', 'est'].includes(SEC)) window.U = { C, L, T, plus, host, store, medidor, botHtml, mide, d24, feed, keep, t, $, $$, h, f, n, M, cm, day, dh, dk, ago, url, A, S, I, H1, Q, tx, old, D: () => D, lv, state, cur, isOld, aged, srcA, srcTx, at, row, pill, alOf, risksOf, wxOf, deg, item, evT, sevOf: a => t['sev' + a.sev] || '', put, sec, wait, late, lateP, esSalto, avisoSalto, golpe, saltosP, corteBox, PRE, shr, tel, maps, phones, srcs, tzlOf: tzl, mapLib, FONDO, afinar, plegar, floodUrl, GFM, fixed, bySlug, stN, srcZ, srcZt };
if (conAgua) window.U = { R, t, $, $$, h, f, M, cm, day, dk, plus, at, lv, cur, dat, srcA, corteBox, D: () => D, A, S, url, Q, wait, openMap, pases, pintados, passInfo, floodUrl, GFM, view: () => view };
if (L !== 'ko') store.set('lang', L);
if (R && !fixed()) { store.set('zona', R.slug); store.set('zonaBy', 'link'); }
try { localStorage.removeItem('datos'); } catch { /* sin permiso */ } // hasta la 1.24: traía publicaciones que ya no mostramos
// Con lo guardado de la visita anterior los números salen enseguida, con su edad a la vista; lo nuevo los reemplaza al llegar.
try { const j = okD(JSON.parse(store.get('datos2'))); if (Date.now() - stamp(j) < DAY) { D = j; pre = true; } } catch { /* primera visita */ }
// Primera visita: hasta que lleguen los datos (a lo sumo 4 s) lo que después se correría de lugar queda reservado y sin mostrarse.
if (!D && (SEC === 'home' || SEC === 'level')) { document.body.classList.add('wait'); setTimeout(() => document.body.classList.remove('wait'), 4000); }
render(); bar();
Promise.all([load(), SEC === 'board' ? wall() : null, document.readyState === 'loading' && new Promise(r => document.addEventListener('DOMContentLoaded', r))]).finally(() => {
  // La letra de los títulos viene de otro sitio: se pide al final, para que con mala señal no demore los datos.
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Encode+Sans+Condensed:wght@700&display=swap'; document.head.append(l);
  offline(); if (SEC === 'map') openMap();
  // data-ready avisa a test/pages.mjs que la página terminó de armarse, también con el respaldo del INA y con lo que piden atlas.js y situacion.js, que vienen después.
  Promise.all([bk, window.EXT?.first]).finally(() => { document.documentElement.dataset.ready = '1'; });
});
// Cuántos navegadores entran por día, sin datos de la persona: cada uno recuerda el último día en que se contó y el servidor (src/visitas.js) solo suma.
// v: llegó desde afuera del sitio. d: primera vez de este navegador en el día (de Corea, como en el servidor). n: primera vez de todas.
// volvio: la página seguía abierta y se la vuelve a mirar; si ya es otro día se cuenta el navegador, pero no otra entrada.
function contar(volvio) { try { // si algo falla no se cuenta, pero la página sigue
  if (window.J || navigator.webdriver) return; // J: esta página está saltando a la zona guardada y allá se cuenta
  const dia = new Date(Date.now() + 324e5).toISOString().slice(0, 10), antes = store.get('visita'), modo = performance.getEntriesByType?.('navigation')[0]?.type ?? ['navigate', 'reload', 'back_forward'][performance.navigation?.type]; // lo segundo, para Safari anterior al 15
  const v = +(volvio !== true && !document.referrer.startsWith(location.origin + '/') && modo !== 'reload' && modo !== 'back_forward'), d = +(antes !== dia && store.set('visita', dia)), n = +(d && !antes);
  if (v || d) fetch('/api/visita', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ v, d, n }), keepalive: true, priority: 'low' }).then(r => { if (!r.ok) throw 0; })
    .catch(() => { if (d && store.get('visita') === dia) try { antes ? localStorage.setItem('visita', antes) : localStorage.removeItem('visita'); } catch { /* sin permiso */ } }); // sin conexión: se cuenta en la próxima página
} catch { /* navegador sin alguna de estas funciones */ } }
if (document.prerendering) document.addEventListener('prerenderingchange', () => contar(), { once: true }); else contar();
// Primera visita: se pide la ubicación para abrir directo la zona propia. Los enlaces "Inicio" llevan ?todo=1: ahí no, se quiere ver la portada. Tampoco cuando, sin conexión, web/sw.js da la portada en lugar de otra página.
if (SEC === 'home' && !R && location.pathname === `/${L}/` && !fixed() && !Q.has('todo')) locate();
// Menú de arriba: se cierra al elegir, al tocar afuera, al salir con el tabulador y con Escape.
const gm = $('.gm');
document.addEventListener('click', e => { if (gm?.open && (!gm.contains(e.target) || e.target.closest('a'))) gm.open = false; });
document.addEventListener('focusin', e => { if (gm?.open && !gm.contains(e.target)) gm.open = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && gm?.open) { gm.open = false; $('summary', gm).focus(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { contar(true); if (!load.resume(18e4)) render(); if (SEC === 'board') wall.resume(); } });
setInterval(() => { if (vence && Date.now() >= vence) { vence = 0; render(); } bar(); }, 30000);
$('nav.tabs [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
