// Genera todas las páginas en dist/: una por idioma, zona y tema, con su propia dirección y vista previa.
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, cpSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { REGIONS, BY_SLUG, mide, nearby, km } from './config/regions.js';
import { MEDIDORES, nombreDe, rutaDe, rioDe, limiteSalto } from './config/medidores.js';
import { upstream, downstream, CELLS } from './config/rivers.js';
import { LAG, LAG_YEARS } from './config/lag.js';
import { ROADS } from './config/roads.js';
import * as X from './config/local.js';
import { CORRECCIONES } from './config/correcciones.js';
import { BOT } from './config/bot.js';
import { LANGS, MENU, LOCALE, SECTIONS, PAGES, strings, STEPS, KIT, HEAT, PT, COUNTRY } from './config/i18n.js';
import { SITE, NAME, SHORT, CONTACT, ADMIN_PATH } from './config/site.js';
import { AGENCIES, WMO_NINO, WHO_HEAT } from './config/agencies.js';
import { VERSIONES } from './config/versiones.js';
import { porIdioma, textoEvento, esRepetida } from './config/eventos.js';
import { SEO } from './config/seo.js';
import { salidaValida } from './tools/salida.mjs';
import { X as TX, ENLACES, TE, REPO } from './config/paginas.js';
import { NOEXISTE } from './config/noexiste.js';
import { SIT } from './config/situacion.js';
import { AGUA, SOLO_SAT, TA } from './config/agua.js';
import { CON_INA } from './src/ina.js';
import { provinces as VIAL } from './src/roads.js';
import { publicable } from './src/collect.js';

const PORT = { corrientes: 'corrientes', pilcomayo_paraguay: 'pilcomayo-clorinda', formosa_paraguay: 'formosa', bermejo_paraguay: 'puerto-bermejo', iguazu_iguazu: 'puerto-iguazu' };
const page = g => `https://rioalert.com.ar/puertos/${PORT[g] || g.replace(/(_delta)?_(parana|paraguay|uruguay|iguazu|gualeguaychu)$/, '').replace(/_/g, '-')}`;
// El navegador calcula la huella con saltos de línea \n, aunque el archivo tenga \r\n.
const own = new Set(), hashes = s => [...s.matchAll(/<script(?: type="module")?>([^]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1].replace(/\r\n?/g, '\n')).digest('base64')}'`);
const DIST = process.env.DIST || 'dist'; // tiene que estar al lado de src/: _worker.js lo busca ahí
if (!salidaValida(DIST, existsSync(DIST) ? readdirSync(DIST) : [])) throw Error('DIST no es una carpeta de compilación: ' + DIST); // se borra entera antes de compilar
const out = (p, s) => { const f = DIST + p; mkdirSync(f.slice(0, f.lastIndexOf('/')), { recursive: true }); writeFileSync(f, s); if (p.endsWith('.html') && !p.startsWith(`/${ADMIN_PATH}/`)) hashes(s).forEach(k => own.add(k)); };
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const enlaceRepo = texto => `<a href="${esc(REPO)}" target="_blank" rel="noopener">${esc(texto)}</a>`;
if (existsSync(DIST)) rmSync(DIST, { recursive: true, force: true }); mkdirSync(DIST + '/data', { recursive: true });

// Nombre del ícono al agregar la página al inicio: el de un medidor lleva 📏 y, si se repite, su provincia.
const corto = r => !r.id ? r.name : '📏 ' + ([...REGIONS, ...MEDIDORES].filter(o => o.name === r.name).length > 1 ? nombreDe(r) : r.name);
// Los comentarios quedan en el código fuente, no en lo que se publica.
const sw = readFileSync('web/sw.js', 'utf8'), COM = /^[ \t]*\/\/.*\r?\n/gm;
// Las dos funciones de config/eventos.js van tal cual al navegador: así la prueba y la página usan el mismo código.
// Cada grilla se puede conservar aunque cambien la página, los textos o la otra grilla.
const agua = {};
for (const z of Object.keys(AGUA)) {
  const asset = (ext, suf = '') => {
    const datos = readFileSync(`config/agua/${z}${suf}.${ext}`), huella = createHash('sha256').update(datos).digest('hex').slice(0, 12), ruta = `/a/agua-${z}${suf}.${huella}.${ext}`;
    out(ruta, datos); return ruta;
  };
  agua[z] = { meta: asset('json'), grid: asset('txt'), sin: asset('txt', '-sin') };
}
const js = [readFileSync('web/pure.js', 'utf8'), textoEvento, esRepetida, readFileSync('web/app.js', 'utf8'), readFileSync('web/offline.js', 'utf8')].join('\n').replace(COM, ''), css = readFileSync('web/style.css', 'utf8'), ext = Object.fromEntries(['situacion', 'atlas', 'agua', 'estacion'].map(k => [k, ((k === 'agua' ? readFileSync('web/linea.js', 'utf8') : '') + readFileSync(`web/${k}.js`, 'utf8')).replace(COM, '')])), ver = createHash('md5').update(js + css + sw + Object.values(ext).join('') + JSON.stringify(agua) + readFileSync('build.mjs') + readdirSync('config', { withFileTypes: true }).filter(f => f.isFile()).map(f => f.name).sort().map(f => readFileSync('config/' + f)).join('')).digest('hex').slice(0, 8);
out('/sw.js', sw.replaceAll('%VER%', ver)); out(`/a/app.${ver}.js`, js); out(`/a/style.${ver}.css`, css); out(`/a/rutas.${ver}.json`, JSON.stringify(ROADS));
for (const k in ext) out(`/a/${k}.${ver}.js`, ext[k]);
const EST = JSON.parse(readFileSync('config/estaciones.json', 'utf8')); out(`/a/est.${ver}.json`, JSON.stringify(EST));
// En orden de preferencia. Solo el INA aporta umbrales para las zonas.
function respaldos(r) {
  const l = [], buscar = src => EST.l.find(x => x[8]?.z === r.slug && x[0].startsWith(src + ':'));
  const ina = r.gauge && buscar('ina'), sia = r.dmh && buscar('sia');
  if (ina) l.push({ src: 'ina', id: ina[0].slice(4), a: ina[6], e: ina[7] });
  if (r.sgbId) l.push({ src: 'sgb', id: r.sgbId.slice(4), q: EST.l.find(x => x[0] === r.sgbId)[8].q });
  if (sia) l.push({ src: 'sia', id: sia[0].slice(4) });
  return l.length ? { resp: l, ina: ina ? l[0].id : undefined } : {}; // estacion.js también consulta r.ina
}
if (existsSync('.data/latest.json')) { const D = JSON.parse(readFileSync('.data/latest.json', 'utf8')); D.social = (D.social || []).filter(x => publicable(x.t)); out('/data/snapshot.json', JSON.stringify(D)); } else out('/data/snapshot.json', '{"v":1,"regions":{},"alerts":[],"news":[],"social":[],"checked":{},"errors":{}}');
// Ícono para buscadores y pestañas: el mismo dibujo, en un .ico (con el PNG adentro) y en SVG.
out('/icon/icono.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0a4a5c"/><path d="M12 4h8v24h-8z" fill="#fff"/><path d="M12 8h5v2h-5zm0 5h5v2h-5zm0 10h5v2h-5z" fill="#c3161c"/><path d="M0 18q4-3 8 0t8 0 8 0 8 0v14H0z" fill="#f2b134" opacity=".9"/></svg>`);
{ const p = readFileSync('web/icon/192.png'), c = Buffer.alloc(22); c.writeUInt16LE(1, 2); c.writeUInt16LE(1, 4); c[6] = c[7] = 192; c.writeUInt16LE(1, 10); c.writeUInt16LE(32, 12); c.writeUInt32LE(p.length, 14); c.writeUInt32LE(22, 18); out('/favicon.ico', Buffer.concat([c, p])); }
for (const d of ['og', 'icon']) if (existsSync('web/' + d)) cpSync('web/' + d, `${DIST}/${d}`, { recursive: true });

const far = (a, b) => km(BY_SLUG[a], BY_SLUG[b]), line = (fn, s) => { const l = fn(s, far).map(o => [o, far(s, o), ...(fn === upstream && LAG[`${o}>${s}`] || [])]); return l.length ? l : undefined; };
const corr = Object.groupBy(CORRECCIONES.toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at)), c => c.slug);
const regions = REGIONS.map(r => ({ ...r, limiteSalto: limiteSalto(r), bol: r.dmh && r.cc === 'PY' && r.river === 'Paraguay' ? 1 : undefined, vial: r.cc === 'AR' && VIAL.includes(r.prov) || undefined, hasLevel: !!(mide(r) || r.ref || X.MANUAL_LEVELS[r.slug]) || undefined, page: r.gauge && page(r.gauge), refKm: r.ref && km(r, BY_SLUG[r.ref]), near: nearby(r), cell: r.slug in CELLS || undefined, ups: line(upstream, r.slug), downs: line(downstream, r.slug), manual: X.MANUAL_LEVELS[r.slug], phones: X.PHONES[r.cc].filter(p => !p.check), phNo: X.PHONES[r.cc].filter(p => p.check).map(({ es, en, ko }) => ({ es, en, ko })).find(Boolean), local: X.LOCAL_PHONES[r.slug], shelters: X.SHELTERS[r.slug], donate: X.DONATE[r.slug], barrios: X.BARRIOS[r.slug], cross: (l => l.length ? l : undefined)(X.CROSSINGS.filter(c => c.regs.includes(r.slug))), record: X.RECORDS[r.slug], corr: corr[r.slug], bot: BOT.cc.includes(r.cc) || undefined, fcIna: CON_INA[r.slug], ...respaldos(r) }));
const rioPt = s => ({ Uruguay: 'Uruguai', Paraguay: 'Paraguai' })[s] || s;
const sia = Object.fromEntries(EST.l.filter(x => x[8]?.z && x[0].startsWith('sia:')).map(x => [x[8].z, x[0]]));
let count = 0; const urls = [], faltan = {};
// Las estadísticas no cuentan como visita la página que llega desde el propio sitio. Si la persona venía de afuera, los saltos automáticos no mandan el origen y la página siguiente se cuenta como entrada directa.
const ENTRADA = `if(document.referrer.indexOf(location.origin+'/')!==0){var m=document.createElement('meta');m.name='referrer';m.content='no-referrer';document.head.appendChild(m)}`;
for (const [i, L] of LANGS.entries()) {
  const t = strings(L), sec = Object.fromEntries(Object.entries({ ...SECTIONS, ...PAGES }).map(([k, v]) => [k, v[i]])), country = Object.fromEntries(Object.entries(COUNTRY).map(([k, v]) => [k, v[i]]));
  t.repoT = ENLACES.repoT[i];
  t.repoF = ENLACES.repoF[i];
  out(`/a/c-${L}.${ver}.js`, 'window.C=' + JSON.stringify({ lang: L, sitSlug: SIT.slug, eventos: porIdioma(i), locale: LOCALE[L], t, sec, country, regions: L === 'pt' ? regions.map(r => ({ ...r, river: rioPt(r.river) })) : regions, steps: STEPS[L], kit: KIT[L], heatTips: HEAT[L], agencies: AGENCIES, nino: WMO_NINO, who: WHO_HEAT[L === 'es' || L === 'pt' ? 'es' : 'en'], name: NAME[L], pt: L === 'pt' ? PT : {}, mail: CONTACT, repo: REPO, lagY: LAG_YEARS, rutas: `/a/rutas.${ver}.json`, est: `/a/est.${ver}.json`, social: X.SOCIAL, tipSrc: X.TIPS, networkSrc: X.LOCAL_PHONES.formosa[0].src }, (k, v) => k === 'ko' && L !== 'ko' ? undefined : v));
  // Textos y datos de esas páginas, cada uno solo en su idioma.
  out(`/a/ta-${L}.${ver}.js`, `Object.assign(window.C.t,${JSON.stringify(Object.fromEntries(Object.entries(TA).map(([k, v]) => [k, v[i]])))});`);
  out(`/a/x-${L}.${ver}.js`, `Object.assign(window.C.t,${JSON.stringify(Object.fromEntries(Object.entries(TX).map(([k, v]) => [k, v[i]])))});window.SIT=${JSON.stringify(SIT, (k, v) => v && typeof v === 'object' && v.es && v.ko ? v[L] : v)}`);
  const med = MEDIDORES.map(m => ({ ...m, limiteSalto: limiteSalto(m), river: L === 'pt' ? rioPt(m.river) : m.river, href: rutaDe(m, L) }));
  const tipos = { medidor: ENLACES.medidor[i], ciudad: ENLACES.ciudad[i] }, textos = { ...Object.fromEntries(Object.entries(TE).map(([k, v]) => [k, v[i]])), ...tipos };
  out(`/a/te-${L}.${ver}.js`, `Object.assign(window.C.t,${JSON.stringify(textos)});Object.assign(window.C,${JSON.stringify({ med, sia })});`);
  // El buscador y el mapa solo necesitan el índice de enlaces.
  const indice = med.map(({ id, name, river, cc, prov, href, limiteSalto }) => ({ id, name, river, cc, prov, href, limiteSalto }));
  out(`/a/med-${L}.${ver}.js`, `window.C.med=${JSON.stringify(indice)};Object.assign(window.C.t,${JSON.stringify(tipos)});`);
  const path = (l, r, s, cc) => s === 'est' ? rutaDe(r, l) : `/${l}/${r ? r.slug + '/' : ''}${s === 'home' ? '' : (PAGES[s] || SECTIONS[s])[LANGS.indexOf(l)] + '/'}${cc ? SIT.slug[cc] + '/' : ''}`;
  const fill = (x, o) => x[i].replace(/\{(\w)\}/g, (_, k) => o[k]);
  // Archivo de aplicación web: agregada a la pantalla de inicio, cada página abre su propia zona.
  const manifest = (r, start) => { const f = `/m/${L}${r ? '-' + r.slug : ''}.webmanifest`; out(f, JSON.stringify({ name: r ? `${r.name}${r.href ? ` (${tipos.medidor})` : ''} | ${NAME[L]}` : NAME[L], short_name: r ? r.href ? corto(r) : r.name : SHORT[L], lang: L, start_url: start, scope: '/', id: start, display: 'standalone', background_color: '#ffffff', theme_color: '#0a4a5c', icons: [192, 512].map(n => ({ src: `/icon/${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })) })); return f; };
  const man = Object.fromEntries([[null, manifest(null, `/${L}/`)], ...regions.map(r => [r.slug, manifest(r, `/${L}/${r.slug}/`)])]);
  for (const m of med) man[m.slug] = manifest(m, m.href);
  const tabs = r => ['home', ...Object.keys(SECTIONS)].filter(k => k !== 'level' || r.hasLevel);
  // Quien ya eligió su zona entra directo a ella, sin esperar que cargue la portada. Los enlaces a la portada llevan ?todo=1, así "Inicio" siempre la abre.
  const jump = `<script>try{var z=localStorage.getItem('zona'),b=localStorage.getItem('zonaBy');if(z&&/^[a-z-]+$/.test(z)&&(b==='geo'||b==='list')&&location.pathname==='/${L}/'&&!/[?&]todo(=|&|$)/.test(location.search)){window.J=1;${ENTRADA}location.replace('/${L}/'+z+'/')}}catch(e){}</script>`;
  // Los datos se piden apenas llega la página, a la par del estilo y los programas: con mala señal ahorra varios segundos.
  // Si a los 8 segundos no hay nada dibujado (los programas no llegaron), se muestran los teléfonos. app.js quita ese bloque al dibujar.
  const early = `<script>setTimeout(function f(){var e=document.getElementById('nojs');if(e){e.hidden=false;if(location.hash&&(e=document.getElementById(location.hash.slice(1))))e.scrollIntoView()}else if(document.readyState==='loading')setTimeout(f,1e3)},8e3);if(!window.J&&window.fetch){window.P=fetch('/data/latest.js',{cache:'no-cache'}).then(function(r){if(!r.ok)throw 0;return r.json()});P.catch(function(){})}</script>`;
  // Versiones: texto fijo, sin programa. El nombre de la última va al pie de todas las páginas.
  const when = (v, o) => new Intl.DateTimeFormat(LOCALE[L], { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', ...o }).format(new Date(v.at)), vn = v => t.verN.replace('{v}', v.v), last = VERSIONES[0];
  const versions = () => `<section class="s band"><div class="wrap"><h1 class="h1">${t.versions}</h1><p class="mut" style="max-width:62ch;margin-top:10px">${t.verIntro}</p><ol class="vers">${VERSIONES.map(v => `<li id="v${v.v.replace('.', '-')}"><h2>${vn(v)}${v === last ? ` <span>${t.verNow}</span>` : ''}</h2><p class="mut"><time datetime="${v.at}">${when(v, { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</time></p><ul>${v.l.map(x => `<li>${esc(x[i])}</li>`).join('')}</ul></li>`).join('')}</ol></div></section>`;
  const telefonos = c => X.PHONES[c].filter(p => !p.check).map(p => ({ n: p.n, texto: L === 'pt' ? PT[p.es] || p.es : p[L] || p.es, src: p.src }));
  const tels = (c, full) => telefonos(c).map(p => `<a href="tel:${p.n}">${p.n}</a> ${esc(p.texto)}${full && p.src ? ` (<a href="${p.src.u}">${esc(p.src.n)}</a>)` : ''}`).join(' · ');
  // Menú de arriba: cinco enlaces a la vista y el resto en "Más" (en el teléfono, todo en "Menú").
  const HOME = `/${L}/?todo=1`;
  const cabecera = (r, s, cc, menu) => `<header class="band"><div class="wrap top"><a class="brand" href="${HOME}"><span class="nl">${NAME[L]}</span><span class="ns" aria-hidden="true">${SHORT[L]}</span></a>${menu}<div class="langs">${Object.entries(MENU).map(([l, n]) => `<a href="${path(l, r, s, cc)}${!r && s === 'home' ? '?todo=1' : ''}" hreflang="${l}" lang="${l}" title="${n}"${l === L ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`).join('')}</div></div></header>`;
  const [titulo, frase] = NOEXISTE[L];
  const botones = [['home', t.navHome], ['areas', t.allAreas], ['atlas', t.navMap], ['sit', t.sit]].map(([k, n]) => `<a class="btn${k === 'home' ? ' pri' : ''}" href="${k === 'home' ? HOME : path(L, null, k)}">${esc(n)}</a>`).join('');
  const paises = Object.keys(SIT.slug).map(c => `<li><h3><a href="${path(L, null, 'sit', c)}">${esc(country[c])}</a></h3>${telefonos(c).map(p => `<a href="tel:${p.n}"><b>${p.n}</b> ${esc(p.texto)}</a>`).join('')}</li>`).join('');
  faltan[L] = { titulo: `${titulo} | ${NAME[L]}`, html: `${cabecera(null, 'home', null, '')}<main><section class="hero band"><div class="wrap"><h1>${esc(titulo)}</h1><p>${esc(frase)}</p><nav class="btns" aria-label="${t.navMain}">${botones}</nav></div></section><section class="s band"><div class="wrap"><h2>${t.call}</h2><p class="mut">${t.callTap}</p><ul>${paises}</ul></div></section></main>` };
  const go = (s, name, cur, x = '') => `<a href="${s === 'home' ? HOME : path(L, null, s) + x}"${cur ? ' aria-current="page"' : ''}>${name}</a>`;
  const top = (r, s, cc) => {
    const on = k => !r && !cc && s === k, five = [['home', t.navHome], ['atlas', t.navMap], ['areas', t.areas], ['sit', t.sit], ['don', t.don]];
    const all = [['home', t.navHome], ['atlas', t.atlas], ['areas', t.allAreas], ['sit', t.sitAll], ['don', t.don], ['compare', t.compare], ['board', t.board]], site = [['sources', t.sources], ['sources', t.abT, '#acerca'], ...(CONTACT ? [['sources', t.ctT, '#contacto']] : []), ['versions', t.versions]];
    return `<nav class="gn" aria-label="${t.navSA}">${five.map(([k, n]) => go(k, n, on(k))).join('')}</nav><nav aria-label="${t.navMain}"><details class="gm"><summary><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span class="m1">${t.navMenu}</span><span class="m2">${t.navMore}</span></summary><div class="gp"><div><b>${t.navSA}</b>${all.map(([k, n], i) => go(k, n, on(k)).replace('<a', i < 5 ? '<a class="p"' : '<a')).join('')}</div><div><b>${t.navSite}</b>${site.map(([k, n, x]) => go(k, n, on(k) && !x, x)).join('')}</div></div></details></nav>`;
  };
  // Camino desde la portada: Inicio › Argentina › Formosa › Nivel del río. El último es la página abierta.
  const crumbs = (r, s, cc) => {
    if (!r && s === 'home') return '';
    const l = [[HOME, t.navHome]];
    if (s === 'est') l.push([path(L, null, 'atlas'), t.map], [r.href, `${r.name} (${tipos.medidor})`]);
    else if (r) { l.push([path(L, null, 'sit', r.cc), country[r.cc]], [path(L, r, 'home'), r.name]); if (s !== 'home') l.push([path(L, r, s), t[s]]); } else { l.push([path(L, null, s), t[s] || t.sources]); if (cc) l.push([path(L, null, s, cc), country[cc]]); }
    return `<nav class="crumbs band" aria-label="${t.navWhere}"><div class="wrap"><ol>${l.map(([u, n], i) => `<li>${i === l.length - 1 ? `<span aria-current="page">${esc(n)}</span>` : `<a href="${u}">${esc(n)}</a>`}</li>`).join('')}</ol>${r ? `<a class="ch" href="${path(L, null, 'areas')}">${t.navCh}</a>` : ''}</div></nav>`;
  };
  // Lo que dibuja srcHtml() en web/app.js, sin la lista de otros sitios, para quien abre la página sin programas. email_off: Cloudflare no debe cambiar la dirección, eso necesita un programa.
  const about = `<h2 id="acerca">${t.abT}</h2>${[[t.abWhyT, t.abWhy], [t.abHasT, t.abHas], [t.abEndT, t.abEnd]].map(x => `<h3>${x[0]}</h3><p>${x[1]}</p>`).join('')}${REPO ? `<p>${enlaceRepo(t.repoT)}</p>` : ''}<p><b>${t.abSafe}</b></p>${CONTACT ? `<h2 id="contacto">${t.ctT}</h2><p><!--email_off-->${t.ctSay.replace('{m}', `<a href="mailto:${CONTACT}">${CONTACT}</a>`)}<!--/email_off--></p>` : ''}`;
  // Enlaces fijos, también disponibles sin programas y sin pedir las mediciones.
  const fila = (m, d) => `<li><a class="row" href="${m.href}"><span><b>${esc(m.name)}</b> <span class="sm mut">${esc(m.river)}</span></span>${d == null ? '' : `<span>${d} km</span>`}</a></li>`;
  const cerca = r => {
    const l = med.map(m => [m, km(r, m)]).filter(([, d]) => d < 80).sort((a, b) => a[1] - b[1]).slice(0, 4);
    return l.length ? `<section class="band medidores"><div class="wrap"><h2 class="h2s">${ENLACES.cerca[i]}</h2><ul class="rows">${l.map(([m, d]) => fila(m, d)).join('')}</ul></div></section>` : '';
  };
  const grupos = {};
  for (const m of med) (grupos[country[m.cc] + ' · ' + m.prov] ??= []).push(m);
  const orden = (a, b) => a.localeCompare(b, LOCALE[L]);
  const todos = `<section class="band medidores"><details class="wrap"><summary>${ENLACES.todos[i]}</summary><div class="groups">${Object.keys(grupos).sort(orden).map(k => `<div><h3>${esc(k)}</h3><ul class="rows">${grupos[k].sort((a, b) => orden(a.name, b.name)).map(m => fila(m)).join('')}</ul></div>`).join('')}</div></details></section>`;
  const make = (r, s, cc) => {
    const est = s === 'est', ciudad = r && !est, indiceMed = s === 'atlas' || !r && ['home', 'areas', 'board'].includes(s);
    const o = r ? { n: r.name, r: L === 'pt' ? rioPt(r.river) : r.river, f: r.ref && BY_SLUG[r.ref].name, p: `${r.prov === r.name ? '' : r.prov + ', '}${country[r.cc]}` } : { n: country[cc] }, P = SEO.P[cc ? 'sitN' : s];
    const k = est && rioDe(r) === r.river ? 'estNombre' : s + (['home', 'level'].includes(s) && r ? !r.hasLevel ? 'N' : r.ref && !mide(r) ? 'R' : '' : ''), title = r ? fill(SEO.T[k], o) : P ? fill(P[0], o) : s === 'home' ? NAME[L] : s === 'areas' ? t.allAreas : t[s], me = path(L, r, s, cc), desc = r ? fill(SEO.D[k], o) : P ? fill(P[1], o) : t.tagline + '.', big = ['atlas', 'sit', 'don'].includes(s);
    const archivos = agua[r?.slug] || (SOLO_SAT.includes(r?.cc) && {}), conAgua = s === 'map' && archivos;
    const dato = conAgua ? ` data-agua="${esc(JSON.stringify(archivos))}"` : s === 'level' && archivos ? ` data-agua-title="${esc(archivos.grid ? TA.aH[i] : TA.aHS[i])}"` : '';
    out(me + 'index.html', `<!doctype html><html lang="${L}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${r || s !== 'home' ? esc(est || title.length > 48 ? title : `${title} | ${NAME[L]}`) : `${NAME[L]}: ${esc(t.tagline)}`}</title>${s === 'home' && !r ? jump : ''}${early}<meta name="description" content="${esc(desc)}">${L === 'ko' ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${SITE}${me}">` + Object.keys(MENU).map(l => `<link rel="alternate" hreflang="${l}" href="${SITE}${path(l, r, s, cc)}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${SITE}${path('es', r, s, cc)}">`}<meta property="og:type" content="website"><meta property="og:site_name" content="${NAME[L]}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${me}"><meta property="og:image" content="${SITE}/og/${L}.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#0a4a5c"><link rel="manifest" href="${man[r ? r.slug : null]}"><link rel="apple-touch-icon" href="/icon/180.png"><meta name="apple-mobile-web-app-title" content="${esc(r ? est ? corto(r) : r.name : SHORT[L])}"><link rel="icon" href="/favicon.ico" sizes="192x192"><link rel="icon" href="/icon/icono.svg" type="image/svg+xml"><link rel="stylesheet" href="/a/style.${ver}.css"></head>
<body data-sec="${s}"${dato}${r ? ` data-${est ? 'est' : 'reg'}="${r.slug}"` : ''}${cc ? ` data-cc="${cc}"` : ''}>${cabecera(r, s, cc, top(r, s, cc))}
${crumbs(r, s, cc)}${ciudad ? `<nav class="tabs band" aria-label="${esc(r.name)}"><div class="wrap">${tabs(r).map(k => `<a href="${path(L, r, k)}"${k === s ? ' aria-current="page"' : ''}>${k === 'home' ? t.tabHome : t[k]}</a>`).join('')}</div></nav>` : ''}
${s === 'versions' ? '' : `<div id="nojs" class="band" hidden><div class="wrap"><p><b>${esc(title)}</b></p><p>${t.noJs}</p>${r || cc ? `<p><b>${t.call}</b>: ${tels(r?.cc || cc, 1)}</p>` : `<p><b>${t.call}</b></p><ul>${Object.keys(SIT.slug).map(c => `<li><a href="${path(L, null, 'sit', c)}">${country[c]}</a>: ${tels(c)}</li>`).join('')}</ul>`}${s === 'sources' ? about : ''}</div></div>`}<noscript><style>.status{display:none}main:empty{min-height:0!important}#nojs[hidden]{display:block!important}</style></noscript>
<main>${s === 'versions' ? versions() : ''}</main>${s === 'areas' ? todos : ciudad && ['AR', 'PY'].includes(r.cc) && ['home', 'level'].includes(s) ? cerca(r) : ''}
<div class="status band"><div class="wrap"><span id="chk" role="status">${t.loading}</span><button id="err">${t.erBtn}</button><button id="upd">${t.refresh}</button></div></div>
<footer class="band"><div class="wrap"><p>${t.indep}</p><p>${t.priv}</p><p><a href="${HOME}">${t.navHome}</a> · <a href="${path(L, null, 'areas')}">${t.allAreas}</a> · <a href="${path(L, null, 'atlas')}">${t.atlas}</a> · <a href="${path(L, null, 'sit')}">${t.sitAll}</a> · <a href="${path(L, null, 'don')}">${t.don}</a> · <a href="${path(L, null, 'compare')}">${t.compare}</a> · <a href="${path(L, null, 'board')}">${t.board}</a> · <a href="${path(L, null, 'sources')}">${t.sources}</a> · <a href="${path(L, null, 'sources')}#acerca">${t.abT}</a>${CONTACT ? ` · <a href="${path(L, null, 'sources')}#contacto">${t.ctT}</a>` : ''}${REPO ? ` · ${enlaceRepo(t.repoF)}` : ''}</p><p><a class="ver" href="${path(L, null, 'versions')}">${vn(last)} (${when(last, { month: 'short', day: 'numeric' }).replace(/\.? de /g, " ")}): ${t.verSee}</a></p><p class="ai">${t.ai}</p></div></footer>
${ciudad ? `<div class="dock"><a class="btn" href="${path(L, r, 'evac')}">${t.call}</a><button class="btn pri" data-share="top">${t.share}</button></div>` : ''}
<script src="/a/c-${L}.${ver}.js"></script>${est || indiceMed ? `<script src="/a/${est ? 'te' : 'med'}-${L}.${ver}.js"></script>` : ''}${conAgua ? `<script src="/a/ta-${L}.${ver}.js"></script>` : ''}${big ? `<script src="/a/x-${L}.${ver}.js"></script>` : ''}<script src="/a/app.${ver}.js"></script>${big ? `<script src="/a/situacion.${ver}.js"></script>` : ''}${est ? `<script src="/a/estacion.${ver}.js"></script>` : ''}${s === 'atlas' ? `<script src="/a/atlas.${ver}.js"></script>` : ''}${conAgua ? `<script src="/a/agua.${ver}.js"></script>` : ''}</body></html>`);
    count++; if (L !== 'ko') urls.push(me);
  };
  make(null, 'home'); make(null, 'areas'); make(null, 'sources'); make(null, 'compare'); make(null, 'board'); make(null, 'versions'); make(null, 'atlas'); make(null, 'sit'); make(null, 'don'); for (const cc in SIT.slug) make(null, 'sit', cc);
  for (const r of regions) for (const s of tabs(r)) make(r, s);
  for (const m of med) make(m, 'est');
}
// Elige el idioma y pasa a esa portada.
out('/index.html', `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${NAME.es}</title><meta property="og:title" content="${NAME.es}"><meta property="og:description" content="${esc(strings('es').tagline)}"><meta property="og:image" content="${SITE}/og/es.png"><script>let l='es';try{l=localStorage.getItem('lang')||(navigator.language||'').slice(0,2)}catch(e){}${ENTRADA}location.replace('/'+(['es','en','pt'].includes(l)?l:'es')+'/')</script><p><a href="/es/">Español</a> · <a href="/en/">English</a> · <a href="/pt/">Português</a></p></html>`);
// Una sola 404 para cualquier ruta. Sin programa queda la versión en español.
const { es, ...otros } = faltan;
out('/404.html', `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(es.titulo)}</title><meta name="theme-color" content="#0a4a5c"><link rel="apple-touch-icon" href="/icon/180.png"><link rel="icon" href="/favicon.ico" sizes="192x192"><link rel="icon" href="/icon/icono.svg" type="image/svg+xml"><link rel="stylesheet" href="/a/style.${ver}.css"></head>
<body class="noexiste">${es.html}<script>const ruta=location.pathname.split('/'),l=ruta[1],paginas=${JSON.stringify(otros).replaceAll('<', '\\u003c')};
try{const z=localStorage.getItem('zona');if(z&&ruta.indexOf(z)>0){localStorage.removeItem('zona');localStorage.removeItem('zonaBy')}}catch(e){}
if(Object.prototype.hasOwnProperty.call(paginas,l)){document.documentElement.lang=l;document.title=paginas[l].titulo;document.body.innerHTML=paginas[l].html}</script></body></html>`);
// Direcciones cortas para compartir o dictar: /formosa → /es/formosa/ (en Brasil, al portugués)
out('/_redirects', regions.map(r => `/${r.slug} /${r.cc === 'BR' ? 'pt' : 'es'}/${r.slug}/ 302`).join('\n') + '\n/kr /ko/ 302\n/kr/* /ko/:splat 302\n' + LANGS.flatMap(l => ['avisos', 'alerts'].map(k => `/${l}/:z/${k}/* /${l}/:z/ 302\n`)).join(''));
out('/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
out('/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${SITE}${u}</loc><lastmod>${VERSIONES[0].at.slice(0, 10)}</lastmod></url>`).join('')}</urlset>`);
// Cloudflare Pages: solo los datos y el muro pasan por el Worker; las páginas se sirven directo y no gastan consultas.
out('/_worker.js', "import w from '../src/worker.js';\nexport default { fetch: w.fetch };\n");
out('/_routes.json', JSON.stringify({ version: 1, include: ['/data/rios.js', '/data/oficial.js', '/data/niveles/*', '/data/latest.js', '/data/latest.json', '/api/*', '/admin', '/admin/*'], exclude: [] }));
const adminPage = readFileSync('web/admin.html', 'utf8').replace('%ADMIN%', ADMIN_PATH).replace('/*ZONAS*/', () =>
  JSON.stringify(REGIONS.map(r => [COUNTRY[r.cc][LANGS.indexOf('ko')], r.slug, r.name])).replaceAll('<', '\\u003c'));
out(`/${ADMIN_PATH}/index.html`, adminPage);
// cloudflareinsights: las estadísticas de visitas (Web Analytics) que Cloudflare agrega solo a las páginas al pasar por example.org.
// Solo corre el código propio (y MapLibre, con su huella en web/app.js): si un texto ajeno llegara a colarse en la página, el navegador no lo ejecuta.
const UNPKG = 'https://unpkg.com/maplibre-gl@4.7.1/dist/', MAPS = 'https://tiles.openfreemap.org https://geoserver.gfm.eodc.eu', base = "default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'self'; form-action 'self'";
const CSP = `${base}; script-src 'self' ${UNPKG} https://static.cloudflareinsights.com ${[...own].join(' ')}; style-src 'self' 'unsafe-inline' ${UNPKG} https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: ${MAPS}; connect-src 'self' https://cloudflareinsights.com ${MAPS}; worker-src 'self' blob:; frame-src https://embed.waze.com; manifest-src 'self'`;
const CSP_ADMIN = `${base}; script-src ${hashes(adminPage).join(' ')}; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'`;
out('/_headers', `/*\n  Content-Security-Policy: ${CSP}\n  Strict-Transport-Security: max-age=31536000\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: geolocation=(self), camera=(), microphone=()\n/${ADMIN_PATH}/*\n  ! Content-Security-Policy\n  Content-Security-Policy: ${CSP_ADMIN}\n  X-Robots-Tag: noindex\n  Cache-Control: no-store\n/a/*\n  Cache-Control: public, max-age=31536000, immutable\n/icon/*\n  Cache-Control: public, max-age=604800\n/favicon.ico\n  Cache-Control: public, max-age=604800\n/og/*\n  Cache-Control: public, max-age=604800\n/sw.js\n  Cache-Control: no-cache\n`);
console.log(`${count} páginas, ${regions.length} zonas, versión ${ver}`);
