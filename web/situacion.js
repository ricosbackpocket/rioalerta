// Situación oficial por país (declaraciones, cifras, anuncios, refugios, teléfonos, ayuda) y dónde donar. También la usa el panel del mapa.
// Lo confirmado a mano viene de config/situacion.js, con su fecha; las cifras de la Cruz Roja y los anuncios de los gobiernos, de /data/oficial.js.
{
const { C, L, keep, plus, dk, host, t, $, h, f, n, day, dh, url, A, S, I, old, row, phones, srcs, put, sec, H1, wait, shr, tel, maps, tx, Q } = window.U;
const SIT = window.SIT, SEC = document.body.dataset.sec, CC = document.body.dataset.cc, DAY = 864e5;
let O = null, bad = false;
const lang = o => typeof o === 'string' ? o : o?.[L] ?? o?.es ?? '';
const cn = cc => C.country[cc], cu = cc => url('', 'sit') + SIT.slug[cc] + '/', src = o => `<p class="src">${t.source}: ${S(o)}${o.press ? `. ${t.pPress}` : ''}</p>`;
const mine = (l, cc) => (l || []).filter(x => x.cc === cc);

// --- Declaraciones: se muestran hasta que vencen. Sin fecha de fin publicada, hasta 180 días después.
// Primero lo de todo el país, después cada provincia o estado y al final las ciudades ("Estado: ciudad").
const lvl = x => x.rep ? .5 : !x.area ? 0 : /:|, ./.test(x.area) ? 2 : 1, ord = (a, b) => lvl(a) - lvl(b) || (a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
// Se compara el día de hoy en ese país: vale hasta el final del último día. "Por 30 días" llega hasta 30 días después de la fecha.
const inCC = cc => ({ cc, tz: cc === 'BR' ? 'America/Sao_Paulo' : undefined }), live = x => dk(Date.now(), inCC(x.cc)) <= (x.to || plus(x.d, x.dur || 180));
const decls = cc => mine(SIT.decl, cc).filter(live).sort(ord);
const declLi = x => `<li><b>${h(lang(x.n))}</b> ${x.area ? `<span class="mut">${h(x.area)}</span>` : ''}<p>${[x.act && h(x.act), `${x.dn ? t.pInf : t.pFrom} ${day(x.d, null, 1)}`, x.dur ? f(t.pDur, { n: x.dur }) : x.to && `${t.pTo} ${day(x.to, null, 1)}`].filter(Boolean).join(', ')}.${lang(x.say) ? ' ' + h(lang(x.say)) : ''}</p>${src(x.src)}</li>`;

// --- Cifras: cada una con su fecha y quién la da. No se suman ni se mezclan.
const KEY = ['dead', 'missing', 'injured', 'evac', 'insh', 'affected', 'dam', 'hit', 'fam', 'shel', 'home'];
const IF = { dead: 'dead', missing: 'missing', injured: 'injured', displaced: 'evac', affected: 'affected' };
function figs(cc) {
  const a = mine(SIT.figs, cc).filter(x => !old(x.d, 45)), r = O?.ifrc?.v?.[cc] || [];
  for (const x of r) for (const [k, by] of [['g', t.pGovRC], ['c', t.pRC]]) {
    const v = {}; for (const q in IF) if (Number.isFinite(x[k]?.[q])) v[IF[q]] = x[k][q];
    if (Object.keys(v).length) { a.push({ cc, d: x.d, v, by, ty: x.ty, rep: x.s, src: { n: 'IFRC GO', u: `https://go.ifrc.org/field-reports/${x.id}`, d: x.d } }); break; }
  }
  return a.filter(x => !old(x.d, 60)).sort(ord);
}
const nums = v => KEY.filter(k => v[k] != null);
// Los informes de la Cruz Roja son de una emergencia, no siempre de todo el país: llevan el tipo y su título original, en inglés.
const tyT = x => x.ty ? t['ty_' + x.ty.replace(/\W+/g, '')] || x.ty : '';
const figLi = x => `<li>${x.area || x.rep ? `<h3>${x.rep ? `${h(tyT(x))}<small lang="en">${h(x.rep)}</small>` : h(x.area)}</h3>` : ''}<dl class="pf">${nums(x.v).map(k => `<div><dd class="num">${n(x.v[k], 0)}</dd><dt>${t['f_' + k]}</dt></div>`).join('')}</dl><p class="src">${f(t.pAsOf, { d: day(x.d, null, 1) })}, ${h(lang(x.by))}. ${t.source}: ${S(x.src)}${x.src.press ? `. ${t.pPress}` : ''}</p></li>`;

// --- Anuncios de los gobiernos
const anns = cc => mine(O?.gob?.v, cc).filter(x => /^https:/.test(x.u) && host(x.u) && Date.now() - new Date(x.at) < 14 * DAY).sort((a, b) => a.at < b.at ? 1 : -1);
const annLi = x => `<li><a class="t" href="${h(x.u)}" target="_blank" rel="noopener" lang="${x.cc === 'BR' ? 'pt' : 'es'}">${h(x.t)}</a><span class="m">${t['k_' + x.k] ? `<span class="uv">${t['k_' + x.k]}</span> ` : ''}${h(x.n)}, ${x.at.length === 10 ? day(x.at) : dh(x.at)}</span><button class="ico" data-link="${h(x.u)}" data-t="${h(x.t)}" aria-label="${t.share}">${I.share}</button></li>`;

// --- Refugios, teléfonos y ayuda
const sheL = cc => [...C.regions.filter(r => r.cc === cc).flatMap(r => (r.shelters || []).map(s => ({ ...s, area: r.prov, town: r.name, note: tx(s) }))), ...mine(SIT.shelters, cc).filter(x => !old(x.src.d, 21)).map(s => ({ ...s, note: lang(s.note) }))];
const sheLi = s => `<li><b>${h(s.name)}</b><p>${h([s.addr, s.town, s.area !== s.town && s.area].filter(Boolean).join(', '))}${s.by ? `. ${h(s.by)}` : ''}</p>${s.note ? `<p>${h(s.note)}</p>` : ''}<div class="acts">${s.page ? `<a href="${h(s.src.u)}" target="_blank" rel="noopener">${t.pList}</a>` : ''}${s.lat ? `<a href="${maps(s.lat, s.lon)}" target="_blank" rel="noopener">${t.openMap}</a>` : ''}${s.tel ? `<a href="tel:${tel(s.tel)}">${h(s.tel)}</a>` : ''}</div>${src(s.src)}</li>`;
const tels = cc => mine(SIT.tels, cc), telLi = x => `<li><b>${h(lang(x.n))}</b>${x.area ? ` <span class="mut">${h(x.area)}</span>` : ''}<div class="acts"><a href="tel:${tel(x.tel)}">${h(x.tel)}</a>${x.wa ? `<a href="https://wa.me/${x.wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>${src(x.src)}</li>`;
const aid = cc => mine(SIT.aid, cc).filter(x => !old(x.d, 120)), aidLi = x => `<li><b>${h(lang(x.n))}</b>${x.area ? ` <span class="mut">${h(x.area)}</span>` : ''}<p>${h(lang(x.say))}</p>${src(x.src)}</li>`;
const ops = cc => mine(O?.ops?.v, cc), opLi = x => `<li><b>${h(x.name)}</b><p>${h(x.ty)} ${h(x.code)}, ${t.pFrom} ${day(x.from, null, 1)} ${t.to} ${day(x.to, null, 1)}. ${f(t.pOps, { a: n(x.ask, 0), g: n(x.got, 0) })}</p><p class="src">${t.source}: ${A(`https://go.ifrc.org/emergencies/all`, 'IFRC GO')}</p></li>`;

// --- Donar: solo páginas oficiales de gobiernos, la Cruz Roja y organismos de la ONU. Acá no se recibe ni se mueve dinero.
// Sin la fila, con más de 6 horas o con todos los sitios de ese país mudos, no se puede decir "sin anuncios".
const gobLate = cc => !O ? '' : !O.gob?.v || !(Date.now() - new Date(O.gob.at) < 6 * 36e5) || O.mute?.includes(cc) ? `<p class="late">${I.warn}<span>${t.pAnnLate}</span></p>` : '';
const donL = cc => (SIT.don || []).filter(x => (x.cc || null) === cc);
const donLi = x => `<li><b>${h(lang(x.n))}</b><p>${h(lang(x.say))}</p>${x.cosas ? '' : `<p class="sm">${x.abroad ? t.dAbroad : x.abroad === false ? t.dLocal : t.dAsk}</p>`}<a class="btn" href="${h(x.u)}" target="_blank" rel="noopener">${f(x.cosas ? t.dSee : t.dGo, { h: h(new URL(x.u).host.replace(/^www\./, '')) })}</a><p class="src">${f(t.dChecked, { d: day(x.d, null, 1) })}</p></li>`;
const donSafe = `<div class="al-l">${I.warn}<span>${t.dSafe}</span></div>`;

// Resumen de un país, para la lista y para el panel del mapa
function brief(cc, inList) {
  const d = decls(cc), l = figs(cc), g = l.find(x => !x.area && !x.rep) || l[0], a = anns(cc)[0], s = sheL(cc).length;
  const dt = d.length ? `<p>${I.warn}<b>${h(lang(d[0].n))}</b>${d[0].area ? ` (${h(d[0].area)})` : ''}${d[0].dur ? `, ${t.pFrom} ${day(d[0].d, null, 1)}, ${f(t.pDur, { n: d[0].dur })}` : d[0].to ? `, ${t.pTo} ${day(d[0].to, null, 1)}` : ''}${d.length > 1 ? `, ${f(t.andMore, { n: d.length - 1 })}` : ''}</p>` : `<p class="mut">${t.pNoDecl}</p>`;
  const gt = g ? `<p>${nums(g.v).slice(0, 4).map(k => `<b>${n(g.v[k], 0)}</b> ${t['f_' + k].toLowerCase()}`).join(', ')}${g.area ? ` (${h(g.area)})` : g.rep ? ` (<span lang="en">${h(g.rep)}</span>)` : ''}. <span class="src">${f(t.pAsOf, { d: day(g.d, null, 1) })}, ${A(g.src.u, g.src.n)}</span></p>` : '';
  const at = a ? `<p class="sm"><a href="${h(a.u)}" target="_blank" rel="noopener" lang="${cc === 'BR' ? 'pt' : 'es'}">${h(a.t)}</a> <span class="src">${h(a.n)}, ${day(a.at, a.at.length > 10 && inCC(cc))}</span></p>` : '';
  return `<div class="pbr">${dt}${gt}${at}<div class="btns"><a class="btn" href="${cu(cc)}">${inList ? f(t.pSee, { n: h(cn(cc)) }) : t.sit}${s ? `: ${t.shelters.toLowerCase()}` : ''}</a>${inList ? '' : `<a class="btn" href="${url('', 'don')}#${cc}">${t.don}</a>`}</div></div>`;
}
const ORD = ['PY', 'AR', 'EC', 'PE', 'BR', 'UY', 'BO', 'CO', 'CL', 'VE'];
const list = (l, li, no, cls = 'list') => l.length ? `<ul class="${cls}">${l.slice(0, 8).map(li).join('')}</ul>${l.length > 8 ? `<details data-k="${no.length}"><summary>${f(t.andMore, { n: l.length - 8 })}</summary><ul class="${cls}">${l.slice(8).map(li).join('')}</ul></details>` : ''}` : `<p class="mut">${no}</p>`;
function page() {
  const live = bad ? `<p class="late">${I.warn}<span>${t.pLate}</span></p>` : !O ? `<p class="mut">${t.loading}</p>` : '';
  if (SEC === 'don') {
    sec('don', `${H1(t.don, 'top', t.don)}<p style="max-width:68ch;margin-top:10px">${t.dIntro}</p>${donSafe}`);
    const g = [null, ...ORD].map(cc => [cc, donL(cc)]);
    sec('dl', `<div class="two">${g.map(([cc, l]) => `<div id="${cc || 'todos'}"><h2 class="h2s">${cc ? h(cn(cc)) : t.dAll}</h2>${l.length ? `<ul class="list">${l.map(donLi).join('')}</ul>` : `<p class="mut">${t.dNone}</p>`}${cc ? `<p class="sm"><a href="${cu(cc)}">${f(t.pSee, { n: h(cn(cc)) })}</a></p>` : ''}</div>`).join('')}</div>`);
  } else if (!CC) {
    sec('sit', `${H1(t.sit, 'top', t.sit)}<p style="max-width:68ch;margin-top:10px">${t.pIntro}</p><div class="btns" style="margin-top:14px"><a class="btn pri" href="${url('', 'don')}">${t.don}</a><a class="btn" href="${url('', 'atlas')}">${t.atlas}</a></div>`);
    sec('pl', `${live}<div class="two">${ORD.map(cc => `<div><h2 class="h2s"><a href="${cu(cc)}">${h(cn(cc))}</a></h2>${brief(cc, 1)}</div>`).join('')}</div>`);
  } else {
    const a = anns(CC), w = C.regions.filter(r => r.cc === CC), hd = (x, id) => `<div class="sh" id="${id}"><h2>${x}</h2></div>`, s = sheL(CC), o = ops(CC), d = [...donL(CC), ...donL(null)];
    sec('sit', `${H1(`${h(cn(CC))}: ${t.sit.toLowerCase()}`, 'top', t.sit)}<div class="btns" style="margin:12px 0 18px"><a class="btn pri" href="#refugios">${t.shelters}</a><a class="btn" href="#donar">${t.don}</a><a class="btn" href="${url('', 'sit')}">${t.pOther}</a></div>${list(decls(CC), declLi, t.pNoDecl)}`);
    sec('figs', `${hd(t.pFigs, 'cifras')}${live}${list(figs(CC), figLi, bad ? '' : O ? t.pNoFig : t.loading, 'pfs')}<p class="sm mut" style="margin-top:12px;max-width:68ch">${t.pFigSay}</p>`);
    const gl = gobLate(CC);
    sec('anns', `${hd(t.pAnn, 'anuncios')}${live}${SIT.feeds[CC] ? gl + (a.length || !gl ? list(a, annLi, bad ? '' : O ? t.pNoAnn : t.loading, 'news') : '') : `<p class="mut">${t.pNoFeed}</p>`}`);
    sec('she', `${hd(`${t.shelters}, ${t.call.toLowerCase()}`, 'refugios')}${phones(w[0].phones)}<p class="src" style="margin-top:8px">${t.callTap}${srcs(w[0].phones) ? ` ${t.source}: ${srcs(w[0].phones)}` : ''}</p><div class="two" style="margin-top:22px"><div><h3>${t.shelters}</h3>${list(s, sheLi, t.pNoShel)}${s.length ? `<p class="sm mut">${t.shelterNote}</p>` : ''}</div><div><h3>${t.pTels}</h3>${list(tels(CC), telLi, t.pNoTel)}</div></div>`);
    if (aid(CC).length || o.length) sec('aid', `${hd(t.pAid, 'ayuda')}<div class="two">${aid(CC).length ? `<div>${list(aid(CC), aidLi, '')}</div>` : ''}${o.length ? `<div><h3>${t.pRCops}</h3>${list(o, opLi, '')}</div>` : ''}</div>`);
    sec('don', `${hd(t.don, 'donar')}<p style="max-width:68ch">${t.dIntro}</p>${donSafe}<ul class="list" style="max-width:760px">${d.map(donLi).join('')}</ul>`);
    sec('zon', `${hd(f(t.pZones, { n: h(cn(CC)) }), 'zonas')}<ul class="rows">${w.map(r => row(r, r.prov === r.name ? '' : r.prov)).join('')}</ul>`);
  }
}
// Un pedido a la vez y no más de uno cada cuatro minutos: app.js llama con cada actualización, la automática y la del botón.
let asked = null, at = 0;
const load = cb => { if (!asked && Date.now() - at > 24e4) { at = Date.now(); asked = fetch('/data/oficial.js', { cache: 'no-cache', signal: wait(20000) }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { O = keep(O, j); bad = false; }, () => { bad = true; }).finally(() => { asked = null; }); } return asked?.then(cb); };
window.PAIS = { brief, load };
if (SEC !== 'atlas') { window.EXT = { render() { page(); load(page); } }; page(); window.EXT.first = load(() => { page(); if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }); }
}
