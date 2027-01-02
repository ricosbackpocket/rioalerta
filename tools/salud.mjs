// Revisión de dos archivos públicos del sitio y del vencimiento de los certificados de las fuentes.
// Uso: node tools/salud.mjs [sitio]
import { readFileSync } from 'node:fs';
import { SITE } from '../config/site.js';
import { BY_SLUG, REGIONS } from '../config/regions.js';

const HORA = 36e5, DIA = 24 * HORA, ok = Number.isFinite;
// Horas que puede pasar cada tarea sin una lectura buena (las mismas de la página).
const LIM = { levels: 1, sgb: 3, sg: 3, salto: 8, dmh: 8, dmhfc: 14, ina: 10, calc: 5, roads: 4, flow: 14, details: 12, alertsSmn: 1, alertsWmo: 2, weather: 3, dry: 36, quakes: 3, gdacs: 8, news: 3, news2: 4, social: 4 };

export function certificados(lista, now) {
  const avisos = [];
  for (const { host, hasta } of lista) {
    const dias = (new Date(hasta) - now) / DIA;
    if (hasta == null || !ok(dias) || dias > 10) continue;
    avisos.push(`certificado de ${host}: ${dias < 0 ? 'venció hace ' + Math.floor(-dias) : 'vence en ' + Math.ceil(dias)} días`);
  }
  return avisos;
}

// D: latest.js; V: rios.js; est: config/estaciones.json. Devuelve { bien: [...], revisar: [...] }.
export function salud(D, V, est, now) {
  const bien = [], revisar = [], edad = at => (now - Date.parse(at)) / HORA, n2 = x => x.toFixed(2), nombre = s => BY_SLUG[s]?.name || s;
  for (const [k, max] of Object.entries(LIM)) {
    const h = edad(D.checked?.[k]);
    if (!ok(h)) revisar.push(`${k}: nunca se leyó`);
    else if (h > max) revisar.push(`${k}: última lectura hace ${h.toFixed(1)} h (límite ${max})`);
  }
  for (const [k, e] of Object.entries(D.errors || {})) revisar.push(`${k}: error «${e}»`);
  // Las alturas argentinas salen de la página de Prefectura. D.pna está solo si hay algo que mirar; RíoAlert es el respaldo.
  const porRA = REGIONS.filter(r => { const x = r.gauge && D.regions?.[r.slug]?.lv; return x && !x.src && !x.dir; }).length;
  if (D.pna) {
    const { r, d, v } = D.pna, h = edad(d);
    revisar.push(!D.pna.c && h >= 0 && h < 2 ? 'Prefectura: lectura directa: bien' + (v ? ' (certificado vencido)' : '') : `Prefectura: lectura directa sin respuesta${ok(h) ? ' desde hace ' + Math.round(h) + ' h' : ''}, y RíoAlert no recibe datos desde hace ${ok(edad(r)) ? Math.round(edad(r)) : '?'} h`);
  }
  if (porRA) revisar.push(`Prefectura: ${porRA} puertos llegan por RíoAlert (respaldo)`);
  // La tarea puede andar bien y el documento estar vencido o sin valores.
  const b = D.dmhfc, dias = p => edad(p.em) / 24;
  if (!(dias(b || {}) < 8)) revisar.push(`pronóstico de la DMH: el último boletín es del ${b?.em || '?'}`);
  else if (!Object.keys(b.v || {}).length) revisar.push(`pronóstico de la DMH: el boletín del ${b.em} no se pudo leer`);
  if (b?.n && !(dias(b.n) < 3)) revisar.push(`pronóstico de la DMH: el boletín nuevo del ${b.n.em} no se pudo leer`);
  if (!(edad(D.sg?.hasta) < 12)) revisar.push(`Salto Grande: el último comunicado venció el ${D.sg?.hasta || '?'}`);
  let medidas = 0, directas = 0, cuentas = 0, viejas = 0;
  for (const r of REGIONS) {
    const R = D.regions?.[r.slug], x = R?.lv, di = s => revisar.push(`${r.name}: ${s}`);
    if (!R) { di('sin datos'); continue; }
    const lluvia = R.wx?.p24;
    if (!R.wx || edad(R.wx.at) > 4) di('sin tiempo actual');
    if (ok(lluvia) && (lluvia < 0 || lluvia > 300)) di(`${lluvia} mm en 24 horas`);
    if (!x) { if (r.gauge || r.dmh || r.sgb || r.sg) di('sin medición del río'); continue; }
    const h = edad(x.at);
    if (!ok(h)) { di(`fecha imposible: ${x.at}`); continue; }
    if (!ok(x.v) || Math.abs(x.v) > 40 || h < -13) di(`medición imposible: ${x.v} m, ${x.at}`);
    if (!ok(x.v)) continue;
    medidas++;
    if (x.dir) directas++;
    if (h > (x.day ? 72 : 30)) { viejas++; di(`última medición hace ${Math.round(h)} h`); }
    if (ok(x.d24) && Math.abs(x.d24) > 1.5) di(`cambió ${n2(x.d24)} m en 24 horas (${n2(x.v)} m)`);
    if (ok(x.a) && ok(x.e) && x.a > x.e) di(`alerta ${x.a} mayor que evacuación ${x.e}`);
    const ser = R.ser?.vals?.map((v, i) => [Date.parse(R.ser.from) + i * DIA, v]).filter(p => ok(p[1])) || [], fin = ser.at(-1);
    if (fin && Date.parse(x.at) - fin[0] < 3 * DIA && Math.abs(fin[1] - x.v) > 1.5) di(`${n2(x.v)} m contra ${n2(fin[1])} m del último promedio diario`);
    for (let i = 1; i < ser.length; i++) if (now - ser[i][0] < 4 * DIA && ser[i][0] - ser[i - 1][0] === DIA && Math.abs(ser[i][1] - ser[i - 1][1]) > 4) { di(`salto de ${n2(ser[i][1] - ser[i - 1][1])} m en la historia`); break; }
    if (R.tr?.length) {
      cuentas++;
      if (R.tr.some(p => !p.slice(1).every(ok) || p[2] > p[1] || p[3] < p[1])) di('estimación con valores fuera de su margen');
      else if (h < 30 && Math.abs(R.tr[0][1] - x.v) > .8 + 1.5 * Math.abs(x.d24 || 0)) di(`la estimación empieza en ${n2(R.tr[0][1])} m y se midieron ${n2(x.v)} m`);
    }
    for (const [d, v] of R.fc?.pts || []) if (!ok(v) || Math.abs(v - x.v) > 5) { di(`pronóstico oficial raro: ${d}, ${v} m`); break; }
  }
  // El mismo puerto según dos fuentes: Prefectura (RíoAlert) contra el INA y DMH contra SIAGUAPY, en el mismo día.
  let pares = 0;
  for (const [id, , , , , , , , extra] of est.l) {
    const [src, k] = id.split(':'), z = extra?.z, q = V?.[src]?.v?.[k], x = D.regions?.[z]?.lv;
    if (!z || !q || !ok(q[0]) || !ok(x?.v) || !ok(edad(x.at))) continue;
    if (!ok(q[1]) || Math.abs(q[1]) > 8e15) { revisar.push(`${nombre(z)}: fecha imposible en ${src}: ${q[1]}`); continue; }
    const dia = t => new Date(t - 3 * HORA).toISOString().slice(0, 10);
    if (dia(q[1]) !== dia(Date.parse(x.at))) continue;
    pares++;
    if (Math.abs(q[0] - x.v) > .4) revisar.push(`${nombre(z)}: ${n2(x.v)} m contra ${n2(q[0])} m de ${src} el mismo día`);
  }
  for (const src of ['ina', 'sat', 'ideam', 'sgb', 'sia']) {
    const h = edad(V?.[src]?.at), n = Object.values(V?.[src]?.v || {}).filter(q => ok(q[0])).length;
    if (!(h < 12)) revisar.push(`mapa de ríos, ${src}: última lectura hace ${ok(h) ? h.toFixed(1) + ' h' : '?'}`);
    if (!n) revisar.push(`mapa de ríos, ${src}: sin mediciones`);
  }
  const nueva = Math.max(0, ...(D.news || []).map(x => Date.parse(x.at)));
  if (now - nueva > 6 * HORA) revisar.push('ninguna noticia en 6 horas');
  bien.push(`${medidas} zonas con medición del río (${viejas} atrasadas)`, `${directas} alturas leídas en la página de Prefectura`, `${cuentas} con estimación propia`, `${pares} puertos comparados con otra fuente`, `${D.alerts?.length || 0} avisos oficiales`, `${D.news?.length || 0} noticias`);
  return { bien, revisar };
}

if (process.argv[1] && import.meta.url.endsWith('/tools/salud.mjs') && process.argv[1].replaceAll('\\', '/').endsWith('/tools/salud.mjs')) {
  const { connect } = await import('node:tls'), sitio = process.argv[2] || SITE;
  const hosts = ['rioalert.com.ar', 'contenidosweb.prefecturanaval.gob.ar', 'www.meteorologia.gov.py', 'siaguapy.mades.gov.py', 'sace.sgb.gov.br', 'www.saltogrande.org', 'alerta.ina.gob.ar'];
  // Solo el saludo TLS, incluso si ya venció. El plazo incluye la resolución del nombre.
  const fecha = host => new Promise(resolve => {
    const s = connect({ host, port: 443, servername: host, rejectUnauthorized: false });
    const fin = hasta => { clearTimeout(plazo); s.destroy(); resolve({ host, hasta }); };
    const plazo = setTimeout(fin, 8000);
    s.once('secureConnect', () => fin(s.getPeerCertificate()?.valid_to));
    s.once('error', () => fin());
    s.once('close', () => fin());
  });
  const leer = async u => { const r = await fetch(sitio + u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw Error(`${u}: ${r.status}`); const b = await r.text(); return JSON.parse(b.slice(b.indexOf('{'), b.lastIndexOf('}') + 1)); };
  const [D, V, lista] = await Promise.all([leer('/data/latest.js'), leer('/data/rios.js'), Promise.all(hosts.map(fecha))]);
  const now = Date.now(), { bien, revisar } = salud(D, V, JSON.parse(readFileSync(new URL('../config/estaciones.json', import.meta.url), 'utf8')), now);
  revisar.push(...certificados(lista, now));
  const informe = revisar.length ? `Revisar (${revisar.length}):\n- ` + revisar.join('\n- ') : 'Nada para revisar.';
  process.stdout.write('Bien: ' + bien.join('; ') + '.\n' + informe + '\n', () => process.exit(0)); // no esperar DNS pendientes
}
