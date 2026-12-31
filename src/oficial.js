import { get, dec, useful, offTopic, tagsOf, regsOf } from './collect.js';

const DAY = 864e5, go = 'https://goadmin.ifrc.org/api/v2/';
const countries = { PY: 134, AR: 20, BR: 35, BO: 33, CL: 46, CO: 48, EC: 60, PE: 135, UY: 5, VE: 8 };
export const pairs = Array.from({ length: 5 }, (_, i) => Object.keys(countries).slice(2 * i, 2 * i + 2));
const types = [
  ['Flood', /\bflood(s|ing)?\b|inundaci|inundaç/i], ['Storm', /\b(thunder|rain|wind|hail)?storms?\b|tormenta|tempestade/i],
  ['Cyclone', /cyclone|hurricane|typhoon|tornado|cicl[oó]n|hurac[aá]n/i], ['Landslide', /landslide|mudslide|deslizamiento|deslizamento/i],
  ['Drought', /drought|sequ[ií]a/i], ['Fire', /\b(wild)?fires?\b|inc[eê]ndio/i],
  ['Cold Wave', /cold ?wave|extreme cold|ola de fr[ií]o/i], ['Heat Wave', /heat ?wave|extreme heat|ola de calor/i]
];
function hazard(ty, title) {
  // GO clasificó "Severe Storm Py" como Other. Solo en ese caso consultar el título.
  if (ty === 'Other') return types.find(([, re]) => re.test(title))?.[0];
  if (types.some(([, re]) => re.test(ty)) || /^Extreme Temperatures?$/i.test(ty)) return ty;
}
const recent = (d, now, days) => Date.parse(d) >= now - days * DAY && Date.parse(d) <= +now;
function results(data, field) {
  const a = data.results;
  if (!Array.isArray(a) || a.filter(x => x?.[field]).length * 2 < a.length) throw Error('Formato GO desconocido');
  return a;
}
export function parseIfrc(data, now, cc) {
  const list = [];
  for (const x of results(data, 'created_at')) {
    const ty = hazard(x.dtype_details?.name, x.title), d = x.report_date || x.created_at;
    if (!ty || !recent(d, now, 60) || !Number.isInteger(x.id) || typeof x.title !== 'string') continue;
    if (cc && !x.countries?.includes(countries[cc])) continue;
    // Lista cerrada: ni los contactos ni el texto libre del informe salen de acá.
    const a = { id: x.id, d, ty, s: x.title, g: {}, c: {}, o: {} };
    for (const [key, prefix] of [['g', 'gov_num_'], ['c', 'num_'], ['o', 'other_num_']]) {
      for (const k of ['dead', 'missing', 'injured', 'displaced', 'affected', 'assisted']) {
        const n = x[prefix + k];
        if (Number.isSafeInteger(n) && n >= 0) a[key][k] = n;
      }
    }
    if (Object.keys(a.g).length || Object.keys(a.c).length || Object.keys(a.o).length) list.push(a);
  }
  list.sort((a, b) => Date.parse(b.d) - Date.parse(a.d));
  return list.filter((a, i) => list.findIndex(b => b.ty === a.ty) === i).slice(0, 2);
}
export async function ifrc(io, row, index) {
  const now = io.now(), v = {};
  for (const cc in row.v) v[cc] = row.v[cc].filter(x => recent(x.d, now, 60));
  await Promise.all(pairs[index].map(async cc => {
    const data = await get(io, go + 'field-report/?limit=6&ordering=-created_at&countries__in=' + countries[cc], 'json');
    v[cc] = parseIfrc(data, now, cc);
  }));
  return { at: now.toISOString(), v };
}
export function parseOps(data, now) {
  const v = [];
  for (const x of results(data, 'code')) {
    const cc = x.country?.iso, ty = x.atype_display;
    if (!Object.hasOwn(countries, cc) || !hazard(x.dtype?.name, x.name) || !(Date.parse(x.end_date) > now) ||
        !['DREF', 'Emergency Appeal'].includes(ty)) continue;
    v.push({ cc, code: x.code, name: x.name, ty, from: x.start_date, to: x.end_date,
      ask: x.amount_requested, got: x.amount_funded, ppl: x.num_beneficiaries });
  }
  return v;
}
export async function ops(io) {
  const data = await get(io, go + 'appeal/?limit=60&region=1&ordering=-start_date', 'json');
  return { at: io.now().toISOString(), v: parseOps(data, io.now()) };
}

export const feeds = [
  ['PY', 'Presidencia', 'https://www.presidencia.gov.py/feed/'],
  ['AR', 'AGENFOR', 'https://agenfor.com.ar/feed/'],
  ['PE', 'INDECI', 'https://www.gob.pe/institucion/indeci/noticias', 'pe'],
  ['UY', 'SINAE', 'https://www.gub.uy/sistema-nacional-emergencias/comunicacion/noticias', 'uy'],
  ['CL', 'SENAPRED', 'https://senapred.cl/informate/', 'cl'],
  ['CO', 'UNGRD', 'https://portal.gestiondelriesgo.gov.co/', 'co'],
  ['BR', 'MIDR', 'https://www.gov.br/mdr/pt-br/RSS'],
  ['BR', 'Cemaden', 'https://www.gov.br/cemaden/pt-br/RSS'],
  ['PY', 'SEN', 'https://www.sen.gov.py/feed/'],
  ['EC', 'Gestión de Riesgos', 'https://www.gestionderiesgos.gob.ec/feed/']
];
// Países sin un solo sitio que se haya podido leer en las últimas 6 horas (errors: la fila c:err de src/linea.js).
export const mute = (errors, min) => [...new Set(feeds.map(f => f[0]))].filter(cc => feeds.every(([c], i) => c !== cc || min - errors['gob' + i]?.first >= 360));
const months = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
function spanish(d, month, y, time, offset) {
  const m = String(months.indexOf(month.toLowerCase()) + 1).padStart(2, '0');
  return y + '-' + m + '-' + d.padStart(2, '0') + 'T' + time + offset;
}
function* items(s, type) {
  if (!type) {
    for (const [, body] of s.matchAll(/<(?:item|entry)\b[^>]*>([^]*?)<\/(?:item|entry)>/gi)) {
      const t = /<title\b[^>]*>([^]*?)<\/title>/i.exec(body)?.[1];
      const u = /<link>([^]*?)<\/link>/i.exec(body)?.[1] || /<link\b[^>]*href="([^"]+)"/i.exec(body)?.[1];
      const d = /<(?:pubDate|dc:date|published|updated)>\s*(?:<!\[CDATA\[)?([^<\]]+)/i.exec(body)?.[1].trim();
      yield [t, u, d, body];
    }
  } else if (type === 'co') {
    for (const [, month, d, y, u, t] of s.matchAll(/class="dateTime"><span>[^<]*<\/span>\s*(\w+) (\d+), (\d{4})<\/div>\s*<div class="link-item"><a href="([^"]+)"[^>]*>([^<]+)</g))
      yield [t, u, spanish(d, month, y, '00:00', '-05:00')];
  } else {
    for (const [, u, t, rest] of s.matchAll(/<h3\b[^>]*>\s*<a\b[^>]*href="([^"]+)"[^>]*>([^]*?)<\/a>\s*<\/h3>([^]*?)(?:<\/li>|<\/article>)/gi)) {
      let date;
      if (type === 'pe') date = rest.match(/datetime="([^"]+)"/)?.[1].replace(' ', 'T') + '-05:00';
      if (type === 'uy') date = rest.match(/Box-info">(\d\d\/\d\d\/\d{4})/)?.[1].split('/').reverse().join('-') + 'T00:00-03:00';
      if (type === 'cl') {
        const a = rest.match(/elementor-post-date">\s*(\d+) de (\w+) de (\d{4})/i);
        const time = rest.match(/elementor-post-time">\s*(\d\d:\d\d)/)?.[1] || '00:00';
        if (a) date = spanish(a[1], a[2], a[3], time, '-03:00');
      }
      if (date) yield [t, u, date];
    }
  }
}
const skip = /:\s*[«"“‘']|^[«"“‘']|capacita|simulacro|taller|seminario|curso de|deport|f[uú]tbol|campeon|partid[oa] pol|elecci|oposici|critic[óo]|elogia|destac[óa]|agradec|felicit|celebr|inaugur|ceremonia|acto de|homenaje|reuni[oó]n|visit[óa]|pol[eé]mica/i;
const kinds = [
  ['decl', /declar|decret|reconhece.*emerg/i], ['refu', /refugi|alberg|abrigo|centros? de evacu/i],
  ['evac', /evacu|desaloj|retirada/i], ['ayuda', /asist|assist|ayuda|ajuda|dona|entrega|entregó|aux[ií]lio|socorro|distribu|humanit/i],
  ['recu', /recuper|obras?|reconstru|rehabilit|reparaci|restabelec|trabajos/i]
];
// Hay organismos que en el título solo hablan de la gente ("atención a la población afectada en Manabí"): el peligro se busca entonces en el texto de la noticia.
const people = /(?:famil|poblaci|persona|comunidad|viviend)[^.:]{0,25}(?:afectad|damnific|aislad)|damnificad|b[uú]squeda.{0,5}rescate/i;
const water = /inunda|desbord|crecida|lluvias(?! de (?:meteor|estrella))|chuvas|enchente|alagament|fen[oó]meno (?:de )?el ni[nñ]o/i;
const help = /despliega|moviliza|aten(?:der|ci[oó]n) a (?:las? )?(?:famil|poblaci|persona|damnific)/i;
const report = /\bsitrep\b|(?:informe|reporte) de situaci[oó]n/i;
function text(body = '') {
  // Se corta antes de buscar el cierre: un texto enorme no debe gastar el tiempo del Worker.
  const part = open => { const i = body.search(open); return i < 0 || /^[^>]*\/>/.test(body.slice(i, i + 200)) ? '' : dec(body.slice(i, i + 4000).replace(/^[^>]*>/, '').split(/<\/(?:description|summary|content)/i, 1)[0]); };
  return part(/<(?:description|summary)\b/i) + ' ' + part(/<content\b/i);
}
function kind(t, body) {
  if (skip.test(t) || /(?:jefe|presidente|ministro|gobernador).{0,35}(?:se traslad|recorri|encabez|particip|prometi|cuestion|viaj)/i.test(t)) return;
  let k = kinds.find(([, re]) => re.test(t))?.[0];
  const wet = !offTopic(t) && (report.test(t) || people.test(t) || help.test(t)) && (water.test(t) || (people.test(t) && water.test(text(body))));
  if (wet && !k && help.test(t)) k = 'ayuda';
  const hazard = useful(t) || /catástrofe clim|emergencia (por|en)|situação de emerg|assistência humanitária|riscos geo-hidrol|sistema frontal|El Niño.*emergencias/i.test(t) || wet;
  if (!hazard && !(tagsOf(t).length && /alerta|aviso|riesgo|emergencia/i.test(t))) return;
  return k || (/\d|alert|avis|riesgo|riscos|prev[ie]|recomiend|pron[oó]st|cierre|corte|aislad|afectad|damnific|muert|fallec|rescat|traslad/i.test(t) ? 'info' : null);
}
function latest(list) {
  const urls = new Set(), titles = new Set(), counts = {};
  return list.sort((a, b) => b.at.localeCompare(a.at)).filter(({ n, t, u }) => {
    if (/\.[a-z][a-z0-9]{1,7}$/i.test(t)) return false;
    const key = n + ':' + t.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim();
    if (urls.has(u) || titles.has(key) || counts[n] >= 12) return false;
    urls.add(u); titles.add(key);
    counts[n] = (counts[n] || 0) + 1;
    return true;
  });
}
const host = (link, base) => { try { return new URL(dec(link), base).host; } catch { return '?'; } };
const bare = u => u.host.replace(/^www\./, '');
export function parseGob(html, feed, now, previous = [], seen = {}) {
  const [cc, n, url, type] = feed, base = new URL(url), list = [];
  let good = 0, total = 0;
  for (const [title, link, date, body] of items(html, type)) {
    total++;
    const ms = Date.parse(date);
    if (!title || !link || !Number.isFinite(ms)) continue;
    good++; if (!(ms <= seen.last)) { seen.last = ms; seen.host = host(link, base); }
    if (ms < now - 14 * DAY || ms > +now) continue;
    const t = dec(title), k = kind(t, body);
    if (!k) {
      if (seen.rejected?.length < 6) {
        const sample = t.replace(/(?:(?:\b\w+:)?\/\/|www\.)\S+/gi, '').replace(/\s+/g, ' ').trim();
        if (sample) seen.rejected.push(sample.slice(0, 110));
      }
      continue;
    }
    let u;
    try { u = new URL(dec(link), base); } catch { continue; }
    // El mismo sitio puede escribir sus enlaces con o sin "www", y en http.
    if (!/^https?:$/.test(u.protocol) || bare(u) !== bare(base) || u.username || u.password || (cc === 'BR' && u.pathname.split('/')[1] !== base.pathname.split('/')[1])) continue;
    u.hash = ''; u.protocol = 'https:';
    list.push({ cc, regs: regsOf(t, cc), n, t, u: u.href, at: new Date(ms).toISOString(), k });
  }
  if (!good || good * 2 < total) throw Error('Sin noticias fechadas');
  if (!type && seen.last < now - 60 * DAY) throw Error('Fuente detenida');
  const keep = previous.filter(x => recent(x.at, now, 14) && feeds.some(([cc, n]) => cc === x.cc && n === x.n));
  return latest(list.concat(keep));
}
export async function gob(io, row, index) {
  const feed = feeds[index], now = io.now(), seen = { rejected: [] };
  const v = parseGob(await get(io, feed[2]), feed, now, row.v, seen);
  const count = v.filter(x => x.n === feed[1] && !row.v?.includes(x)).length;
  // Para saber por qué un sitio no suma nada: se ve con wrangler tail.
  console.log('anuncios', feed[1], count, 'última', new Date(seen.last).toISOString(), seen.host, ...(count ? [] : seen.rejected));
  return { at: now.toISOString(), v };
}
