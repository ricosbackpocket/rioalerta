// Qué merece un aviso por Telegram. Compara el estado anterior con el nuevo y arma partes; cada parte dice qué zonas la reciben.
// pri: 0 de rutina (llega sin sonido), 1 útil, 2 importante, 3 urgente.
import { REGIONS, BY_SLUG } from '../config/regions.js';
import { RECORDS, PHONES } from '../config/local.js';
import { BOT } from '../config/bot.js';
import { MED, limiteSalto, nombreDe } from '../config/medidores.js';
import { corregida } from '../config/correcciones.js';

export const ZONES = REGIONS.filter(r => BOT.cc.includes(r.cc));
const MINE = new Set(ZONES.map(r => r.slug)), ours = l => (l || []).filter(s => MINE.has(s)), H = 36e5;
const ORDER = { bajo_alerta: 0, alerta: 1, evacuacion: 2 }, STATE = { bajo_alerta: 'por debajo del nivel de alerta', alerta: 'nivel de ALERTA', evacuacion: 'nivel de EVACUACIÓN' };
// La Argentina y el Paraguay usan UTC−3 todo el año. Se escribe a mano porque Intl gasta varios milisegundos del límite de proceso.
export const num = (v, d) => v.toFixed(d).replace('.', ','), local = s => new Date(+new Date(s) - 3 * H);
export const when = s => { const x = local(s).toISOString(); return `${x.slice(8, 10)}/${x.slice(5, 7)} ${x.slice(11, 16)}`; };
export const day = s => `${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(s + 'T12:00:00Z').getUTCDay()]} ${+s.slice(8)}/${+s.slice(5, 7)}`;
// Una suscripción es una ciudad nuestra o un medidor suelto (est-…).
export const nameOf = s => BY_SLUG[s]?.name ?? '📏 ' + nombreDe(MED[s]);
export const names = l => l.map(nameOf).join(', ');
// Mostramos lo que publica cada fuente; si cambia de golpe, no podemos saber si es un error.
export const RARO = ' ⚠️ El valor cambió de golpe y no sabemos si es un error: confirmalo en la fuente.';
// Lo normal es leer la página de Prefectura (src/pna.js) y ahí no hace falta aclarar nada. Sin dir, la altura llegó por el respaldo.
const DE = { 1: ' (leído directo de su página, con el certificado vencido)', 2: '' };
// El dato de la DMH es uno por día y no trae la hora.
const raro = (r, x) => Math.abs(x.d24) >= limiteSalto(r) || !!x.g;
export const levelText = (r, x) => `Río ${r.river} en ${r.gaugeName ? `${r.gaugeName} (${r.name})` : r.name}: ${num(x.v, 2)} m${STATE[x.st] ? ', ' + STATE[x.st] : ''}. ${x.src === 'dmh' ? `Dato del ${when(x.at).slice(0, 5)}, DMH Paraguay` : `Medido ${when(x.at)}, Prefectura Naval${DE[x.dir] ?? ' vía RíoAlert'}`}.${raro(r, x) ? RARO : ''}`;

export const CORRIGE = ' La fuente corrigió este dato.';
const record = r => ` Superó el máximo de ${r.y} (${num(r.v, 2)} m).`;
// Un aviso de una ciudad que esperaba sale con la última altura si el nivel es el mismo; si es de la misma medición, la fuente la corrigió (aunque antes no se supiera el nivel).
export function corregido(p, x) {
  const d = Date.parse(x?.at) - Date.parse(p.at), verde = p.txt.startsWith('🟢'); if (p.v === undefined || !Number.isFinite(x?.v) || !(d >= 0) || !d && x.v === p.v && !(verde && raro(BY_SLUG[p.of], x)) || (x.st || '') !== p.n && (d || p.n)) return p;
  const ini = p.txt.slice(0, p.txt.indexOf('Río '));
  return { ...p, txt: (verde && raro(BY_SLUG[p.of], x) ? '⚠️ ' : ini) + levelText(BY_SLUG[p.of], x) + (d || x.v === p.v ? '' : CORRIGE) + (p.top && x.v > RECORDS[p.of].v ? record(RECORDS[p.of]) : '') };
}

// Las letras del español, el portugués y el guaraní. \p{L} dice lo mismo para estos textos, pero sin distinguir mayúsculas tarda más de 100 ms en compilarse, justo cuando llega una noticia nueva.
const ABC = 'A-Za-zªºÀ-ÖØ-öø-ɏʼḀ-ỿ';
// Noticias y publicaciones: solo un hecho urgente y puntual, no balances, pedidos ni opiniones.
const WALL = '(?:defensas?|terrapl[eé]n(?:es)?|diques?|barreras?|muros?|contenci[oó]n|puentes?|alcantarillas?)(?!\\p{L})', any = (...l) => new RegExp(l.join('|').replaceAll('\\p{L}', `[${ABC}]`).replaceAll('\\P{L}', `[^${ABC}]`), 'iu');
// Una evacuación cuenta solo si alguien la ordena, la pide o ya empezó; nombrarla no alcanza (evalúan, preparan, capacitan, recuerdan).
const DO = 'orden(?:an|a|[oó]|aron)|dispon(?:e|en)|dispus(?:o|ieron)|recomi(?:enda|endan)|recomend(?:[oó]|aron)|comenz(?:[oó]|aron)|empez(?:[oó]|aron)|empieza|arranc(?:[oó]|aron)|inici(?:a|an|[oó]|aron)|hay orden(?:es)? de', ASK = 'pid(?:e|en|i[oó]|ieron)|urg(?:e|en|i[oó]|ieron)|(?:inst|exhort|llam)(?:a|an|[oó]|aron) a|buscan?', GAP = '(?:(?!obras|ayuda|asist|evit(?:ar|en|e |[oó]) ?|plan |protocolo|posible|si |por |tras |v[ií]as )[^.;?]){0,40}';
const ORDERS = any(`(?<!\\p{L})(?:${DO}|${ASK})(?!\\p{L})${GAP}(?<!\\p{L})(?:auto)?evac(?:uar|[uú]en)(?:se|los|las)?(?!\\p{L})`, `(?<!\\p{L})(?:${DO})(?!\\p{L})${GAP}(?<!\\p{L})(?:auto)?evacuaci[oó]n(?!\\p{L})`, `(?<!\\p{L})(?:${ASK}) (?:a )?(?:la |una )?(?:inmediata |urgente )?(?:auto)?evacuaci[oó]n(?!\\p{L})`,
  '^(?:\\P{L}*(?:urgente|ahora|atenci[oó]n|[uú]ltimo momento|alerta)\\P{L}+)?evacuaci(?:[oó]n (?:inmediata|obligatoria|urgente|total|masiva|preventiva)|ones (?:inmediat|obligatori|urgent|masiv|preventiv)[ae]s) (?:en|de|del|para)(?!\\p{L})');
const URGENT = [
  ['defensa', 3, any(`(?<!\\p{L})(?:se (?:rompi[oó]|rompieron|quebr[oó]|desmoron[oó]|abri[oó])|cedi[oó]|cedieron|colaps[oó]|colapsaron|rotura|ruptura|brecha|desmoronamiento)(?!\\p{L})[^.;]{0,45}${WALL}`, `(?<!\\p{L})(?:rompi[oó]|quebr[oó]|destruy[oó]|arras[oó]|derrumb[oó]|se llev[oó]) (?:parte de )?(?:el|la|los|las|un|una) ${WALL}`, `${WALL}[^.;]{0,45}(?<!\\p{L})(?:se (?:rompi[oó]|rompieron|quebr[oó]|desmoron[oó]|derrumb[oó]|vino abajo)|cedi[oó]|cedieron|colaps[oó]|colapsaron)(?!\\p{L})`)],
  ['evacuacion', 3, any('(?<!\\p{L})(?:evac[uú]an|evacuaron|evacuar[aá]n|evacu[oó]|est[aá]n evacuando)(?!\\p{L})[^.;]{0,45}(?:barrio|familias|zona|localidad|vecinos|hospital|pacientes|personas|pobladores)'), 1],
  ['agua', 2, any('(?<!\\p{L})(?:agua|r[ií]o)(?!\\p{L})[^.;]{0,25}(?:entr[oó]|ingres[oó]|ingresa|invadi[oó]|cubri[oó]|cubre|tap[oó])(?!\\p{L})[^.;]{0,45}(?:casas|viviendas|barrios?|calles|avenidas?|hospital|escuelas?|centro)(?!\\p{L})', '(?<!\\p{L})(?:qued(?:[oó]|aron)|dej[oó]) (?:bajo (?:el )?agua|aislad)', '(?<!\\p{L})est[aá]n? bajo (?:el )?agua', 'anegamiento de', '(?<!\\p{L})desbord(?:[oó]|aron) (?:el|los|la|un) (?:r[ií]os?|arroyos?|canal|laguna)(?!\\p{L})', '(?<!\\p{L})(?:r[ií]o|arroyo|canal|laguna) [^.,;:]{0,25}desbord[oó](?!\\p{L})'), 1],
  ['ruta', 1, any('(?<!\\p{L})(?:rutas?|puentes?|accesos?)(?!\\p{L})[^.;]{0,40}(?:cortad[ao]|cerrad[ao]|interrumpid[ao]|intransitable)', '(?<!\\p{L})(?:cortaron|cort[oó]|cerraron|cierran|cortan)(?!\\p{L})[^.;]{0,30}(?:rutas?|puentes?|accesos?)(?!\\p{L})')],
];
const COUNT = /m[aá]s de|\d{1,3}\.\d{3}|miles de|balance|asciende|suman|ya son|en total|provincias/i; // resúmenes, no hechos nuevos
// NEVER: negado, terminado, viejo o ensayo. NOT: además, lo que solo comenta o previene; una orden de evacuar vale igual.
const FEW = '(?:(?:la|las|el|los|una|un|esta|toda|orden|[oó]rdenes|de|del|proceso|operativo|tareas|plan|que|se|tener|corte|cortes) ){0,5}', SAME = '(?:(?! (?:y|e|pero|mientras|tras|por) )[^.;,:])';
const NEVER = any(
  `(?<!\\p{L})(?:no|nunca|tampoco|sin|ni)(?!\\p{L})(?! (?:deja|dejan|para|paran|cesa|cesan) de)${SAME}{0,30}?(?:orden|dispus|pid|evac|entr|ingres|invad|cubri|romp|cedi|colaps|cort|cerr|rotura|inund|anega|desbord)`,
  `(?<!\\p{L})(?:levant|suspend|suspen|cancel|finaliz|termin|conclu|fren|evit|imped|impid|posterg|rechaz|resist(?!encia))\\p{L}* ${FEW}(?:auto)?evac`, '(?<!\\p{L})(?:se niegan|negativa) a',
  `(?<!\\p{L})evac\\p{L}+${SAME}{0,40}(?:sin efecto|(?<!\\p{L})(?:fue|fueron|est[aá]|qued[oó]|se|ya) (?:suspend|cancel|levant|descart|finaliz|termin|posterg))`,
  `(?<!\\p{L})(?:levant|finaliz|termin|suspend)\\p{L}* ${FEW}(?:corte|rutas?|puentes?)`, '(?<!\\p{L})(?:habilit|reabr|reabi|restablec|liber)\\p{L}*(?!\\p{L})[^.;]{0,30}(?:rutas?|puentes?|accesos?|tr[aá]nsito)(?!\\p{L})',
  '(?<!\\p{L})(?:rutas?|puentes?|accesos?)(?!\\p{L})[^.;]{0,40}(?:habilit|reabr|reabi|restablec|liberad)', 'descart(?!\\p{L}* (?:\\p{L}+ )?cortes?(?!\\p{L}))|desmient|desminti|(?<!\\p{L})fals[oa]s?(?!\\p{L})|a[nñ]os? (?:atr|despu|de |pasado)|(?<!\\p{L})(?:hace|cumplen?) (?:\\p{L}+|\\d+) (?:a[nñ]os?|meses|mes)|aniversario|simulacro|record[oó]|\\?');
const NOT = any(String.raw`(?<!\p{L})(limpieza|limpian|vuelven|volvieron|volver|regres\p{L}+|retorn\p{L}+)(?!\p{L})|(?<!\p{L})obras (en|de|del|para)(?!\p{L})|(?<!\p{L})(posibles?|eventual|probable|potencial|temor|temen|peligro)(?!\p{L})[^.;]{0,25}(rotura|ruptura|romp|ced|colaps|desmoron|evac|corte)|(?<!\p{L})(repar(a|an|aron|[oó])|reconstru\p{L}+|arregl\p{L}+|capacit\p{L}+|eval[uú]an?|preparan?|analizan?)(?!\p{L})|(ayuda|asistencia|donaciones) (para|a) |v[ií]ctimas|reclam|critic|cr[ií]ticas? (a|al|de|por)(?!\p{L})|cuestion|denunci|exig|c[oó]mo (prepar|actuar|ayudar)|proyecto|licitaci|financi|donaci|donar|(?<!\p{L})(alias|cbu|cvu)(?!\p{L})|colecta|entrevista|opini[oó]n|an[aá]lisis|por qu[eé]|podr[ií]an?(?!\p{L})|riesgo de|evit\p{L}+[^.;]{0,40}(rotura|romp|ced|colaps|desmoron|evac|inund|anega|corte|agua)|video|fotos?(?!\p{L})`);
export function urgent(text) {
  const t = text.slice(0, 300); // acota también el tiempo de las expresiones
  if (NEVER.test(t)) return null;
  const u = !NOT.test(t) && URGENT.find(([, , re, facts]) => re.test(t) && !(facts && COUNT.test(t)));
  return u && u[0] === 'defensa' ? { topic: u[0], pri: u[1] } : ORDERS.test(t) ? { topic: 'evacuacion', pri: 3 } : u ? { topic: u[0], pri: u[1] } : null;
}

const BARRIO = /(?<!\p{L})barrios? ((?:\d+ de )?\p{Lu}\p{L}+(?: (?:de |del |la )?\p{Lu}\p{L}+)?)/gu;

// before: { regions, alerts, news, roads, checked } de la corrida anterior. mem: lo ya avisado (lluvia y noticias), para no repetir.
export function changes(before, after, now, mem = {}) {
  const out = [], B = before.regions || {}, A = after.regions || {}; mem = { wx: mem.wx, news: { ...mem.news } };
  for (const r of ZONES) {
    let a = B[r.slug]?.lv; const b = A[r.slug]?.lv; if (!a || !b || !Number.isFinite(b.v) || Date.parse(a.at) > now + 6e5) continue; // con fecha del futuro no sirve para comparar (la misma tolerancia que levels)
    // La misma medición con otra altura u otro nivel: la fuente la corrigió. Se avisa solo si cambia el nivel.
    const ord = (x, y) => ORDER[x.st] ?? (y.st === 'evacuacion' && x.e != null && x.v < x.e ? 1 : NaN), paso = ord(b, a) - ord(a, b) || 0, // sin nivel de alerta publicado, igual se sabe si pasó el de evacuación
      corr = Date.parse(a.at) === Date.parse(b.at);
    if (!corr) a = { ...a, v: corregida(r.slug, a.at, a.v) }; // si la anterior se guardó antes de saber que estaba mal, no se cuenta una bajante que no hubo
    const ant = !corr && b.dir && Date.parse(b.prev?.at) < Date.parse(b.at) ? b.prev : a; // la tabla de Prefectura trae la medición anterior, que puede ser más nueva que la última que teníamos
    const step = paso < 0 && b.v >= Math.max(a.v, ant.v) ? 0 : paso; if (corr && !step) continue; // si cambiaron los umbrales y no el río, no se dice que bajó de nivel
    const rec = RECORDS[r.slug], top = rec && a.v <= rec.v && b.v > rec.v; if (!step && !top && a.v === b.v) continue;
    const cm = Math.round((b.v - ant.v) * 100), head = step > 0 ? (b.st === 'evacuacion' ? '🔴 SUBIÓ DE NIVEL: ' : '🟠 SUBIÓ DE NIVEL: ') : step < 0 ? raro(r, b) ? '⚠️ ' : '🟢 BAJÓ DE NIVEL: ' : '🌊 ';
    out.push({ regs: ZONES.filter(z => z === r || z.ref === r.slug).map(z => z.slug), pri: step > 0 ? ORDER[b.st] + 1 : top ? 2 : step < 0 ? 1 : 0, path: 'nivel', of: r.slug, at: new Date(b.at).toISOString(), v: b.v, n: b.st || '', st: step || top ? b.st || '' : undefined, ...step && { paso: 1 }, ...top && { top: 1 },
      txt: head + levelText(r, b) + (corr ? CORRIGE : cm ? ` ${cm > 0 ? 'Subió' : 'Bajó'} ${Math.abs(cm)} cm desde la medición anterior.` : '') + (top ? record(rec) : '') });
  }
  // La misma alerta con otro horario no se repite.
  for (const a of before.alerts ? after.alerts || [] : []) {
    if (a.sev === 'Minor' || !(new Date(a.ex) > now) || !Number.isFinite(Date.parse(a.on))) continue;
    const regs = ours(a.regs).filter(s => !before.alerts.some(o => o.src === a.src && o.ev === a.ev && o.sev === a.sev && o.regs.includes(s) && new Date(o.ex) >= new Date(a.on) && new Date(o.on) <= new Date(a.ex)));
    const pri = { Extreme: 3, Severe: 2 }[a.sev] || 0;
    if (!regs.length) continue;
    const txt = `${pri === 3 ? '🔴 Alerta ROJA' : pri === 2 ? '🟠 Alerta NARANJA' : '🟡 Alerta amarilla'} (${a.src}): ${a.ev || 'aviso oficial'}. Desde ${when(a.on)} hasta ${when(a.ex)}.`, same = out.find(o => o.txt === txt);
    // Dos avisos que solo cambian en la descripción darían el mismo mensaje dos veces.
    if (same) same.regs = [...new Set([...same.regs, ...regs])]; else out.push({ regs, pri, path: 'lluvia', list: 1, until: +new Date(a.ex), txt });
  }
  // Pronóstico a 3 días: avisa una vez que un día tendrá mucha lluvia, y de nuevo si cambia mucho. told: lo último avisado para ese día.
  const wx = {};
  for (const r of ZONES) {
    const w = A[r.slug]?.wx, old = mem.wx?.[r.slug]; if (!Array.isArray(w?.days)) { if (old) wx[r.slug] = old; continue; }
    const today = w.at.slice(0, 10), days = w.days.filter(d => d[0] >= today && Number.isFinite(d[1])).slice(0, 3), told = {}; let at = old?.at || 0;
    for (const [d, mm] of days) {
      const t = old?.told[d] || 0, up = mm >= 40 && mm >= t + 20, down = t >= 40 && mm < 30 && mm <= t / 2; told[d] = t;
      if (!old) { if (up) told[d] = mm; continue; } // zona nueva: lo ya pronosticado no es un cambio
      if (!(up || down) || (now - at < 6 * H && at !== now)) continue;
      told[d] = up ? mm : 0; at = now;
      out.push({ regs: [r.slug], pri: up ? 1 : 0, path: 'lluvia', txt: `${!t ? '🌧 Lluvia fuerte prevista' : up ? '🌧 Subió el pronóstico' : '🌦 Bajó el pronóstico'} en ${r.name}: unos ${num(mm, 0)} mm el ${day(d)}${t ? ` (antes, ${num(t, 0)} mm)` : ''}. Open-Meteo, ${when(w.at)}.` });
    }
    wx[r.slug] = { told, at };
  }
  if (Object.keys(wx).length) mem.wx = wx;
  // Rutas nacionales: solo las que pasan a estar cortadas.
  if (before.roads?.list && after.roads?.list) {
    const cut = new Set(before.roads.list.filter(x => x.s === 'cut').map(x => x.k));
    for (const x of after.roads.list) { const regs = ours(x.regs); if (x.s === 'cut' && !cut.has(x.k) && regs.length) out.push({ regs, pri: 1, path: 'mapa', txt: `⛔ Ruta nacional ${x.r} cortada: ${short(x.t, 200)} (${x.p}${regs.some(s => BY_SLUG[s].cc !== 'AR') ? ', Argentina' : ''}). ${short(x.o || '', 220)} Vialidad Nacional, ${when(x.up)}.`.replace(/ {2,}/g, ' ') }); }
  }
  for (const k in mem.news) if (!(now - mem.news[k].at < 12 * H)) delete mem.news[k];
  // Solo medios. Lo de redes sociales no se avisa: cualquiera puede escribirlo y llegaría a todos sin que nadie lo revise. Se ve en la página, marcado como no verificado.
  if (before.checked?.news) { // en la primera corrida lo ya publicado no es nuevo
    const old = new Set((before.news || []).map(x => x.u)), said = (s, k, where) => { const o = mem.news[s + '|' + k]; return o && now - o.at < 6 * H && !(o.n < 3 && where.some(w => !o.where.includes(w))); };
    for (const x of after.news || []) {
      const age = now - new Date(x.at), zonas = ours(x.regs || []), u = !x.na && !old.has(x.u) && age < 3 * H && age > -H / 4 && zonas.length && urgent(x.t); if (!u) continue;
      const all = u.topic === 'evacuacion' ? sinDestino(x.t, zonas) : zonas; if (all.length > 2) continue;
      // Un solo aviso por zona y tema cada 6 horas, aunque lo publiquen varios; otro barrio cuenta como otro hecho (hasta 3).
      const where = [...x.t.matchAll(BARRIO)].map(m => m[1].toLowerCase()), regs = propias(x, all).filter(s => !said(s, u.topic, where)); if (!regs.length) continue;
      for (const s of regs) { const k = s + '|' + u.topic, o = mem.news[k]; mem.news[k] = o && now - o.at < 6 * H ? { at: o.at, n: o.n + 1, where: [...new Set([...o.where, ...where])] } : { at: now, n: 1, where }; }
      out.push({ regs, pri: u.pri, u: x.u, list: 1, txt: `📰 Noticia de ${x.by}, ${when(x.at)}: ${short(x.t, 300)}` });
    }
  }
  return { list: out.sort((p, q) => q.pri - p.pri), mem };
}
export const short = (s, n) => s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '…' : s;
// Teléfonos de los países de esas zonas; con más de uno, cada lista lleva el nombre del país.
export const phones = (slugs, one, sep) => { const l = BOT.cc.filter(c => slugs.some(s => (BY_SLUG[s] || MED[s]).cc === c)); return l.map(c => (l.length > 1 ? BOT.country[c] + ': ' : '') + PHONES[c].filter(p => !p.check).slice(0, 4).map(one).join(sep)); };
const foot = slugs => 'Aviso automático, no es una orden oficial. Emergencias: ' + phones(slugs, p => p.n, ' · ').join('. ');

// El titular nombra también ciudades sin avisos (Brasil, Uruguay). No es un aviso para la nuestra solo si lo urgente está en la parte que habla de ellas y la nuestra dice con claridad que ahí no pasa ("Concordia sigue sin daños"). Ante la duda, se avisa.
const llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), nombra = (p, s) => llano(p).includes(llano(BY_SLUG[s].name).replace(/^puerto /, ''));
// «Evacúan Alberdi y Pilar y las trasladan a Villeta»: los pueblos que reciben no cuentan para el límite de dos, así el aviso de los que evacúan no se pierde. Con uno o dos pueblos no se quita nada.
function sinDestino(t, l) {
  if (l.length < 3) return l;
  const n = l.map(s => llano(BY_SLUG[s].name)), N = `(?:${n.join('|')})(?![a-z])`, resto = llano(t).replace(new RegExp(`((?<![a-z])(?:traslad|llev|deriv|reubic|aloj)(?:(?! evacu(?:a|e|o|an|en|ar|aron) )[^.;:])*? (?:a|en|hacia) (?:(?:la ciudad|(?:[0-9]+ )?(?:albergues|refugios|escuelas)) de )?)${N}(?:(?:,| y| e)(?: a)? ${N})*`, 'g'), '$1');
  const quedan = l.filter((_, i) => resto.includes(n[i])); return quedan.length ? quedan : l;
}
const CALMA = /(?<![a-z])(?:(?:sin|no hay|no hubo) (?:danos|evacuad|inundac|problemas|novedades|afectad)|(?:sigue|continua|esta|comenzo a|empezo a|empieza a) (?:bajando|en baja|en descenso|estable|normal|tranquil|bajar|descender)|volvio a su cauce|(?:espera|aguarda) (?:el pico|la crecida|la creciente))/;
function propias(x, l) {
  const otras = x.regs.filter(s => !MINE.has(s) && BY_SLUG[s]), partes = otras.length ? x.t.split(/[;.]\s+|,?\s+(?:mientras|pero|y en)\s+/i) : []; if (partes.length < 2) return l;
  const ajena = partes.some(p => urgent(p) && otras.some(s => nombra(p, s)));
  return l.filter(s => { const mias = partes.filter(p => nombra(p, s)); return !ajena || !mias.length || mias.some(p => urgent(p) || !CALMA.test(llano(p))); });
}

// Lo que recibe una persona: solo las partes de sus zonas, juntas en un mensaje (más de uno si no entran; Telegram acepta 4096 letras).
// dead: partes que ya no corresponde mandar. Se quitan después de repartir en mensajes, así el número de cada mensaje no cambia entre un intento y otro ('' = nada que mandar).
export function render(list, regs, site, now, dead = () => false) {
  const mine = list.map(p => ({ ...p, regs: p.regs.filter(s => regs.includes(s)) })).filter(p => p.regs.length); if (!mine.length) return null;
  const top = Math.max(0, ...mine.filter(p => !dead(p)).map(p => p.pri)), h = local(now).getUTCHours(), packs = []; let size = Infinity;
  for (const p of mine) { const s = `${p.txt}${p.list ? `\nZona: ${names(p.regs)}.` : ''}\n${p.u || `${site}/es/${p.of || p.regs[0]}/${p.path}/`}`; if ((size += s.length + 2) > 3800) { packs.push([]); size = s.length; } packs.at(-1).push(dead(p) ? null : [s, p.regs]); }
  return { texts: packs.map(l => l.filter(Boolean)).map(l => l.length ? [...l.map(x => x[0]), foot(l.flatMap(x => x[1]))].join('\n\n') : ''), quiet: top === 0 || (top === 1 && (h >= 23 || h < 7)) };
}
