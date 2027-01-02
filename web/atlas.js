// Mapa de toda Sudamérica: todas las estaciones con dato público y todas las zonas, con un panel que sigue lo que se ve.
// Se carga solo en esa página. Usa lo común de app.js (window.U) y los textos de config/paginas.js.
{
const { C, L, T, feed, keep, t, $, $$, h, f, n, M, cm, day, dh, dk, ago, url, A, I, D, lv, state, cur, isOld, aged, srcA, srcTx, at, row, pill, alOf, risksOf, wxOf, deg, item, sevOf, evT, put, wait, late, lateP, avisoSalto, golpe, saltosP, corteBox, PRE, shr, tzlOf, mapLib, FONDO, afinar, plegar, floodUrl, GFM, fixed, bySlug, stN, srcZ, srcZt } = window.U;
const HR = 36e5, DAY = 864e5, SIT = window.SIT;
let E = null, V = null, badE = false, badV = false, map = null, pts = [], byId = {}, sel = null, flt = '', tab = 'rios', more = 25, pop = null, flood = false;
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

// --- Puntos
// Página de cada fuente. Donde se puede, la de la estación.
const FU = {
  ina: ['INA', p => `https://alerta.ina.gob.ar/a5/secciones?seriesId=${p.k}`], sat: ['INA, Red Hidrológica Nacional', p => `https://alerta.ina.gob.ar/a5/secciones?seriesId=${p.k}`],
  ideam: ['IDEAM Colombia', () => 'https://www.datos.gov.co/d/bdmn-sqnh'], sgb: ['SGB Brasil', p => p.q ? `https://sace.sgb.gov.br/niveis/relatorio.php?${new URLSearchParams(p.q)}` : 'https://sace.sgb.gov.br/'],
  sia: ['SIAGUAPY, Paraguay', () => 'https://siaguapy.mades.gov.py/monitoreo-cuencas-y-acuiferos/mapa'],
};
// Estados: los mismos de las zonas, más T (atención, SGB). El color nunca va solo: siempre hay texto.
const RK = { E: 5, A: 4, R: 4, T: 3, B: 2, D: 2, N: 0 }, CO = { E: '#c3161c', A: '#f2b134', R: '#f2b134', T: '#e8d44d', B: '#2f8f4e', D: '#006d96', N: '#7b8a8f' };
const over = (p, k) => p[k] != null && p.v >= p[k];
const stOf = p => p.off ? { E: 'E', A: 'A', T: 'T', N: 'B' }[p.off] : p.v == null ? 'N' : over(p, 'e') || over(p, 'd') ? 'E' : over(p, 'a') ? 'A' : p.a != null || p.e != null || p.d != null ? 'B' : 'D';
const nameSt = p => p.src === 'sgb' ? t['sg' + (p.off || 'X')] : p.s === 'E' && over(p, 'd') ? t.siD : p.src === 'sia' && p.s === 'E' ? t.siE : p.x && !p.zona ? stN(p.s, p.x) : t['st' + p.s];
// Una ciudad y un medidor pueden llamarse igual (Rosario, Buenos Aires): en cada lista se dice cuál es.
const tipo = p => p.r ? t.ciudad : t.medidor;
const pillOf = p => `<span class="pill p${p.s}">${'EART'.includes(p.s) ? I.warn : p.s === 'B' ? I.down : I.dash}${h(nameSt(p))}</span>`;
// Con un estado oficial vigente el punto es actual aunque su nivel sea viejo; donde no entra la fecha, un nivel viejo no se escribe.
const oldV = p => p.at != null && Date.now() - p.at > (p.day ? 4 : 2) * DAY, oldP = p => !p.off && oldV(p), mv = p => p.v == null || oldV(p) ? '' : M(p.v), now12 = ms => Date.now() - ms < 12 * HR;
// El INA y SIAGUAPY fechan por día, a la medianoche argentina: esas mediciones se muestran sin hora.
const DIA = { ina: 1, sia: 1 }, AR = { cc: 'AR' }, dia = ms => dk(ms, AR);
// Hora local del punto: la de su zona o, en Brasil, según la longitud (Acre, oeste, resto).
const place = p => p.r || { cc: p.cc, tz: p.cc !== 'BR' ? undefined : p.lon < -66.6 && p.lat < -7 ? 'America/Rio_Branco' : p.lon < -58.5 || (p.lon < -53.3 && p.lat < -7.5 && p.lat > -24) ? 'America/Campo_Grande' : 'America/Sao_Paulo' };
const whenP = p => p.at == null ? '' : p.day ? day(dk(p.at, DIA[p.src] ? AR : place(p))) : dh(p.at, place(p));
function build() {
  pts = []; const taken = {};
  for (const [id, name, river, cc, lat, lon, a, e, x] of E?.l || []) {
    const src = id.slice(0, id.indexOf(':')), k = id.slice(src.length + 1), q = V?.[src]?.v?.[k] || [];
    const p = { id, k, src, name, river, cc, lat, lon, a, e, d: x?.d, q: x?.q, v: q[0] == null ? null : PURE.r2(q[0]), at: q[1] ?? null, d24: q[2] ?? null, off: now12(q[4]) ? q[3] ?? null : null, seen: q[4], day: V?.[src]?.day || (DIA[src] && (q[1] - 108e5) % DAY === 0) };
    p.s = stOf(p); // el estado oficial del SGB (off) vence a las 12 horas de leído
    // Mismo puerto que una zona nuestra: queda un solo punto, el de la zona. Del INA se encarga lv(), con la misma regla que las demás páginas.
    if (x?.z && bySlug[x.z]) { if (src !== 'ina' && p.v != null && (taken[x.z]?.at ?? 0) < p.at) taken[x.z] = p; continue; }
    pts.push(p);
  }
  for (const r of C.regions) {
    const b = { id: 'z:' + r.slug, r, name: r.name, river: r.river, cc: r.cc, lat: r.lat, lon: r.lon };
    if (!r.hasLevel) { const k = risksOf(r), al = alOf(r); pts.push({ ...b, zona: 1, s: k.length || al.length ? 'A' : 'N', v: null }); continue; }
    const x = lv(r), own = x.k === 'own', o = taken[r.slug];
    // SIAGUAPY repite la medición diaria de DMH y publica los umbrales: el mismo día vale la suya.
    if (o && (!own || dia(o.at) > dia(T(x.at)) || (dia(o.at) === dia(T(x.at)) && x.a == null && o.a != null))) pts.push({ ...o, ...b, src: o.src });
    else pts.push({ ...b, x, a: own ? x.a ?? null : null, e: own ? x.e ?? null : null, v: own ? x.v : null, at: own ? T(x.at) : null, d24: own ? x.d24 ?? null : null, day: x.day, s: own ? state(x) : 'N' });
  }
  byId = Object.fromEntries(pts.map(p => [p.id, p]));
}
const FL = { '': () => true, E: p => p.s === 'E' && !oldP(p), A: p => 'AT'.includes(p.s) && !p.zona && !oldP(p), up: p => p.d24 >= .05 && !oldV(p) };
const okF = p => FL[flt](p);
const geo = () => ({ type: 'FeatureCollection', features: pts.filter(okF).map(p => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { id: p.id, s: p.s, k: RK[p.s] + (p.zona ? -1 : 0), z: p.r ? 1 : 0, w: p.zona ? 1 : 0, o: oldP(p) ? 1 : 0, l: p.v == null || oldV(p) ? '' : n(p.v) + ' m' } })) });

// --- Panel
let badD = false;
const faltaD = () => !D() && !badD, cargando = () => (!E && !badE) || (!V && !badV) || faltaD();
const incompleto = g => badE || badV || !D() || g.length > 0;
const cuenta = (n, espera, duda) => espera ? ` <span aria-hidden="true">(…)</span><span class="vh">${t.loading}</span>` : n || !duda ? ` (${n})` : '';
const srcP = p => p.r && !FU[p.src] ? p.v == null ? srcZ(p.r) : srcA(p.x) : A(FU[p.src][1](p), FU[p.src][0]);
const srcT = p => p.r && !FU[p.src] ? p.v == null ? srcZt(p.r) : srcTx(p.x) : FU[p.src][0];
// Fuentes que faltan o que hace más de 8 horas no se pueden leer: los totales de arriba no las incluyen o muestran lo último que hubo.
const gaps = () => V ? Object.keys(FU).filter(k => !V[k]?.v || !(Date.now() - new Date(V[k].at) < 8 * HR) || (k === 'sgb' && !Object.values(V.sgb.v).some(q => now12(q[4])))).map(k => FU[k][0]) : [];
const dl = p => (p.d24 == null ? '' : `${cm(p.d24 * 100)} ${t.in24}`) + (p.x ? golpe(p.x) : '');
const li = p => `<li><button class="est" data-p="${h(p.id)}"${sel === p.id ? ' aria-current="true"' : ''}><span><b>${h(p.name)}</b> · ${tipo(p)} <span class="mut sm">${h([p.river, C.country[p.cc]].filter(Boolean).join(', '))}</span></span><span class="num">${p.v == null ? '' : M(p.v)}</span><span>${pillOf(p)}</span><span class="r mut">${dl(p)}</span><span class="src w">${p.at == null ? h(srcT(p)) : `${whenP(p)}${p.day ? '' : ` (${ago(p.at)})`}, ${h(srcT(p))}`}</span></button></li>`;
const inView = () => { const b = map?.getBounds(); return b ? pts.filter(p => p.lon >= b.getWest() && p.lon <= b.getEast() && p.lat >= b.getSouth() && p.lat <= b.getNorth()) : pts; };
const dist = p => { const c = map?.getCenter(); return c ? (p.lat - c.lat) ** 2 + ((p.lon - c.lng) * Math.cos(c.lat * Math.PI / 180)) ** 2 : 0; };
function views() {
  const all = inView(), rios = all.filter(p => !p.zona && okF(p)).sort((a, b) => oldP(a) - oldP(b) || RK[b.s] - RK[a.s] || (b.d24 ?? -9) - (a.d24 ?? -9) || dist(a) - dist(b));
  const zonas = all.filter(p => p.r).sort((a, b) => dist(a) - dist(b)).map(p => p.r), set = new Set(zonas.map(r => r.slug));
  const av = zonas.map(r => [r, alOf(r)]).filter(x => x[1].length), ccs = new Set(all.map(p => p.cc));
  const nw = (D()?.news || []).filter(x => x.regs?.length ? x.regs.some(s => set.has(s)) : ccs.has(x.cc) && ccs.size < 4).slice(0, 8);
  // El país del centro del mapa: el de la estación o zona más cercana.
  const c = pts.length ? pts.reduce((a, b) => dist(b) < dist(a) ? b : a).cc : null;
  return { all, rios, zonas, av, nw, c };
}
function panel() {
  const e = $('#apan'); if (!e) return; const w = views(), d = D(), carga = `<p class="mut">${t.loading}</p>`, sinDatos = !d ? faltaD() ? carga : lateP(t.noData) : '';
  // En Paraguay la lista de la OMM no alcanza para ubicar el aviso.
  const faltaDMH = d?.miss?.dmhCap && w.zonas.some(r => r.cc === 'PY');
  const doubt = sinDatos || [w.zonas.some(r => r.cc === 'AR') && 'alertsSmn', w.zonas.some(r => r.cc !== 'AR') && 'alertsWmo'].filter(Boolean).map(k => late(k) || (d.miss?.[k] || d.errors?.[k] || k === 'alertsWmo' && faltaDMH ? lateP(w.av.length ? t.alertsMiss : t.alertsPart) : '')).filter((x, i, l) => x && l.indexOf(x) === i).join('');
  const g = gaps(), falta = incompleto(g);
  const cnt = { rios: cuenta(w.rios.length, cargando(), falta), zonas: cuenta(w.zonas.length), avisos: cuenta(w.av.length, faltaD(), doubt), noticias: cuenta(w.nw.length, faltaD(), !d) };
  const name = { rios: t.aRios, zonas: t.aZonas, avisos: t.offAlerts, noticias: t.news, pais: w.c ? C.country[w.c] : t.aPais };
  let b = '';
  if (tab === 'rios') {
    b = (badV ? lateP(t.aNoVal) : '') + (badE ? lateP(t.aNoEst) : '');
    if (cargando()) b += carga;
    else {
      const l = w.rios.slice(0, more), c0 = k => w.rios.filter(FL[k]).length || (falta ? '–' : 0);
      b += sinDatos + (g.length ? lateP(f(t.aGaps, { l: h(g.join(', ')) })) : '');
      b += `<p class="mut sm">${w.rios.length ? f(t.aSum, { n: w.rios.length, e: c0('E'), a: c0('A'), u: c0('up') }) : falta ? '' : t.aNone}</p>${saltosP(w.rios.filter(p => p.x).map(p => p.x))}<ul class="rows ests">${l.map(li).join('')}</ul>${w.rios.length > l.length ? `<button class="btn" id="amas">${f(t.aMore, { n: w.rios.length - l.length })}</button>` : ''}`;
    }
  } else if (tab === 'zonas') b = `<p class="mut sm">${t.aZonaSay}</p>${saltosP(w.zonas.slice(0, 20).map(lv))}<ul class="rows">${w.zonas.slice(0, 20).map(r => row(r, r.prov === r.name ? C.country[r.cc] : `${r.prov}, ${C.country[r.cc]}`)).join('')}</ul>${w.zonas.length ? '' : `<p>${t.aNone}</p>`}`;
  else if (tab === 'avisos') {
    b = `${doubt}<ul class="list">${w.av.slice(0, 20).map(([r, l]) => `<li><b>${h(r.name)}</b> <span class="mut sm">${h(C.country[r.cc])}</span>${l.slice(0, 3).map(a => `<p>${h(evT(a))}${sevOf(a) ? `, ${h(sevOf(a).toLowerCase())}` : ''}. ${f(t.aUntil, { d: dh(a.ex, r) })} <span class="src">${t.source}: ${A(a.u, a.src)}</span></p>`).join('')}<a href="${url(r.slug, 'rain')}">${t.seeAll}</a></li>`).join('')}</ul>${w.av.length || doubt ? '' : `<p>${t.aNoAl}</p>`}`;
  }
  else if (tab === 'noticias') b = sinDatos || `<ul class="news">${w.nw.map(x => item(x)).join('')}</ul>${w.nw.length ? '' : `<p>${t.noNews}</p>`}`;
  else b = w.c ? `<h2 class="h2s">${h(C.country[w.c])}</h2>${window.PAIS.brief(w.c)}` : `<p>${t.aNone}</p>`;
  const html = `<div class="chips atabs" role="group" aria-label="${h(t.aView)}">${Object.keys(name).map(k => `<button data-atab="${k}" aria-pressed="${tab === k}">${h(name[k])}${cnt[k] || ''}</button>`).join('')}</div>${b}`;
  if (e._h === html) return; const key = e.contains(document.activeElement) ? ['data-atab', 'data-p', 'id'].map(k => [k, document.activeElement.getAttribute(k)]).find(x => x[1]) : null, y = e.scrollTop;
  e.innerHTML = e._h = html; e.scrollTop = y; if (key) $(`[${key[0]}="${CSS.escape(key[1])}"]`, e)?.focus({ preventScroll: true });
}
const chips = () => { const falta = incompleto(gaps()), c = k => cuenta(pts.filter(p => !p.zona && FL[k](p)).length, cargando(), falta); return `${['', 'E', 'A', 'up'].map(k => `<button data-aflt="${k}" aria-pressed="${flt === k}">${{ '': t.fltAll, E: t.aFE, A: t.aFA, up: t.fltUp }[k]}${c(k)}</button>`).join('')}<button data-aflood aria-pressed="${flood}" class="sep">${t.flT}</button>`; };
const fill = (id, x) => { const e = $(id); if (e && e._h !== x) { const k = e.contains(document.activeElement) && [...document.activeElement.attributes].find(a => a.name.startsWith('data-')); e.innerHTML = e._h = x; if (k) $(`[${k.name}="${CSS.escape(k.value)}"]`, e)?.focus({ preventScroll: true }); } };
const srcAll = () => { const c = !cargando() && E?.l ? pts.filter(p => !p.zona).length : 0; return `${c ? f(t.aSrc, { n: n(c, 0) }) + ' ' : ''}${t.source}: ${A('https://www.argentina.gob.ar/ina', 'INA')}, ${PRE()}, ${A('https://sace.sgb.gov.br/', 'SGB Brasil')}, ${A('https://www.datos.gov.co/d/bdmn-sqnh', 'IDEAM Colombia')} (CC BY-SA 4.0), ${A('https://siaguapy.mades.gov.py/monitoreo-cuencas-y-acuiferos/mapa', 'SIAGUAPY')}, ${A('https://www.meteorologia.gov.py/nivel-rio/', 'DMH Paraguay')}, ${A('https://www.saltogrande.org/', 'Salto Grande (CTM)')}. ${t.aGap}`; };

// --- Punto elegido
function card(p) {
  const b = document.createElement('div'); b.className = 'apop';
  const near = p.r ? null : C.regions.reduce((a, r) => { const d = PURE.km(p, r); return !a || d < a[1] ? [r, d] : a; }, null);
  const lim = [[p.a, p.src === 'sia' ? t.siA : t.stA], [p.e, p.src === 'sia' ? t.siE : stN('E', p.x)], [p.d, t.siD]].filter(x => x[0] != null).map(([v, s]) => `${s}: ${M(v)}`).join(' · ');
  const med = C.med?.find(m => m.id === p.id);
  const aviso = p.v == null ? '' : avisoSalto(p.d24, med?.limiteSalto ?? p.r?.limiteSalto ?? 6, srcP(p), p.x);
  b.innerHTML = `<b>${h(p.name)}</b> · ${tipo(p)}<div class="sm">${h([p.river, C.country[p.cc]].filter(Boolean).join(', '))}</div>${p.zona ? zona(p.r) : `<div class="apv">${p.v == null ? '' : `<span class="num">${M(p.v)}</span>`}${pillOf(p)}</div>${aviso}${p.v == null && p.off == null ? `<div>${t.aNoLv}</div>` : p.v == null ? `<div>${t.aOnlySt}</div>` : ''}${dl(p) ? `<div>${dl(p)}</div>` : ''}${lim ? `<div class="sm">${h(lim)}</div>` : ''}${p.at ? `<div class="sm">${p.day && p.src === 'ideam' ? t.aMean : t.measured}: ${whenP(p)}${p.day ? '' : ` (${ago(p.at)})`}</div>` : ''}${oldV(p) ? `<div class="sm"><b>${p.off ? t.aOldV : t.aOld}</b></div>` : ''}${p.off != null && p.seen ? `<div class="sm">${t.aStAt}: ${dh(p.seen, place(p))}</div>` : ''}<div class="sm">${t.source}: ${srcP(p)}</div>`}${p.r ? `<a class="btn pri" href="${url(p.r.slug)}">${t.tabHome}: ${h(p.name)}</a>` : near && near[1] < 400 ? `<div class="sm">${t.aNear}: <a href="${url(near[0].slug)}">${h(near[0].name)}</a> (${n(near[1], 0)} km)</div>` : ''}`;
  if (med) b.innerHTML += `<a class="btn pri" href="${h(med.href)}">${t.aEst}</a>`;
  return b;
}
const zona = r => { const w = wxOf(r), k = risksOf(r), al = alOf(r); return `${w ? `<div>${w.ap == null ? t.tmp : t.feels}: <b>${deg(w.ap ?? w.t)}</b> <span class="sm">(${dh(w.at, r)}, Open-Meteo)</span></div>` : ''}${k.length ? `<div>${k.map(q => h(t[{ heat: 'rHeat', rain: 'rRain', dry: 'rDry' }[q.k]])).join(', ')} <span class="sm">(${t.estim.toLowerCase()})</span></div>` : ''}${al.length ? `<div>${t.offAlerts}: ${al.length}</div>` : ''}`; };
// Sin mapa (no cargó), la ficha se abre debajo del buscador.
const flat = p => { const e = $('#acard'), c = p && card(p); if (!e) return; e.hidden = !p; if (e.firstChild?.innerHTML !== c?.innerHTML) e.replaceChildren(...(c ? [c] : [])); };
function choose(id, fly) {
  const p = byId[id]; if (!p) return; sel = id;
  if (!map) { flat(p); $('#acard').focus({ preventScroll: true }); $('#acard').scrollIntoView({ block: 'center' }); return panel(); }
  const open = () => { const q = pop; pop = null; q?.remove(); const me = pop = new maplibregl.Popup({ offset: 10, maxWidth: '290px', focusAfterOpen: false }).setLngLat([p.lon, p.lat]).setDOMContent(card(p)).addTo(map); me._id = id; me.on('close', () => { if (pop === me) { pop = sel = null; panel(); } }); };
  // El punto queda arriba y el cuadro entra entero debajo.
  const H = map.getContainer().clientHeight, low = H < 620; open(); if (fly || low) map.easeTo({ center: [p.lon, p.lat], zoom: fly ? Math.max(map.getZoom(), 8) : map.getZoom(), offset: low ? [0, 46 - H / 2] : [0, 0], animate: !calm() }); panel();
}
function several(l, at) {
  const b = document.createElement('div'); b.className = 'areas';
  for (const p of l) { const x = document.createElement('button'); x.className = 'est1'; x.dataset.p = p.id; x.textContent = `${p.name} · ${tipo(p)}${mv(p) && ': ' + mv(p)}${p.zona ? '' : ` (${srcT(p)})`}`; b.append(x); }
  pop?.remove(); pop = new maplibregl.Popup({ offset: 10, maxWidth: '290px', focusAfterOpen: false }).setLngLat(at).setDOMContent(b).addTo(map);
}

// --- Mapa
const box0 = [[-82, -56], [-34, 13]];
const fromUrl = () => { const m = /^#(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/.exec(location.hash); if (m) { const [z, a, o] = m.slice(1).map(Number); if (z <= 16 && Math.abs(a) < 60 && Math.abs(o) < 130) return { center: [o, a], zoom: z }; } const r = bySlug[new URLSearchParams(location.search).get('z')]; return r ? { center: [r.lon, r.lat], zoom: 7 } : null; };
async function open() {
  const box = $('#mapbox'); if (!box || map) return; box.textContent = t.loading;
  try {
    await mapLib(); box.textContent = ''; box.className = 'on';
    map = new maplibregl.Map({ container: box, style: FONDO, ...(fromUrl() || { bounds: box0, fitBoundsOptions: { padding: 10 } }), minZoom: 1.5, maxZoom: 16, dragRotate: false, attributionControl: { compact: true } });
    flat(null); map.touchZoomRotate.disableRotation(); map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    map.addControl(new maplibregl.GeolocateControl({ positionOptions: { timeout: 12000, maximumAge: 6e5 }, fitBoundsOptions: { maxZoom: 9 }, showAccuracyCircle: false })); map.addControl(new maplibregl.FullscreenControl());
    await new Promise((ok, no) => { map.once('style.load', ok); map.once('error', no); wait(20000).addEventListener('abort', no); });
    const top = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
    try { afinar(map); } catch { /* el estilo puede cambiar */ }
    sat = floodUrl(); map.addSource('agua', { type: 'raster', tileSize: 256, minzoom: 6, tiles: [sat], attribution: 'Copernicus GFM' });
    map.addLayer({ id: 'agua', type: 'raster', source: 'agua', paint: { 'raster-opacity': .75 }, layout: { visibility: flood ? 'visible' : 'none' } }, top);
    map.addSource('pts', { type: 'geojson', data: geo() });
    const grow = k => ['interpolate', ['linear'], ['zoom'], 2, ['+', k, ['case', ['>=', ['get', 'k'], 4], 3.2, 2.2]], 6, ['+', k, ['case', ['>=', ['get', 'k'], 4], 6.5, 5]], 11, ['+', k, 9]];
    const color = ['match', ['get', 's'], ...Object.entries(CO).flat(), CO.N], op = ['case', ['==', ['get', 'o'], 1], .4, 1];
    map.addLayer({ id: 'pts', type: 'circle', source: 'pts', layout: { 'circle-sort-key': ['get', 'k'] }, paint: { 'circle-radius': grow(0), 'circle-color': ['case', ['==', ['get', 'w'], 1], '#fff', color], 'circle-stroke-color': ['case', ['==', ['get', 'w'], 1], color, '#fff'], 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 2, ['case', ['==', ['get', 'w'], 1], 1.6, .8], 8, ['case', ['==', ['get', 'w'], 1], 3.5, 2]], 'circle-opacity': op, 'circle-stroke-opacity': op } });
    map.addLayer({ id: 'num', type: 'symbol', source: 'pts', minzoom: 6.5, filter: ['!=', ['get', 'l'], ''], layout: { 'text-field': ['get', 'l'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'symbol-sort-key': ['-', 0, ['get', 'k']], 'text-optional': true }, paint: { 'text-color': '#10262d', 'text-halo-color': '#fff', 'text-halo-width': 2 } });
    map.on('click', e => {
      const { x, y } = e.point, l = [...new Set(map.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: ['pts'] }).map(q => q.properties.id))].map(id => byId[id]).filter(Boolean);
      const s = p => { const q = map.project([p.lon, p.lat]); return Math.hypot(q.x - x, q.y - y); }; l.sort((a, b) => s(a) - s(b));
      if (l.length === 1 || (l.length && s(l[0]) < 7 && s(l[1]) > 13)) choose(l[0].id); else if (l.length) several(l.slice(0, 8), e.lngLat);
    });
    for (const q of ['mouseenter', 'mouseleave']) map.on(q, 'pts', () => { map.getCanvas().style.cursor = q === 'mouseenter' ? 'pointer' : ''; });
    map.on('moveend', () => { more = 25; panel(); const c = map.getCenter(); history.replaceState(null, '', `${location.pathname}#${map.getZoom().toFixed(1)}/${c.lat.toFixed(3)}/${c.lng.toFixed(3)}`); });
    plegar(map, box);
    refresh();
  } catch {
    try { map?.remove(); } catch { /* a medio armar */ } map = null; box.className = ''; box.innerHTML = `<p>${t.mapFail}</p><button class="btn" id="aagain">${t.mapLoad}</button>`; panel();
  }
}
// La ficha abierta sigue a los datos nuevos; si el punto ya no está, se cierra.
function follow() {
  const p = sel && byId[sel]; if (!sel) return; if (!map) return flat(p); if (pop?._id !== sel) return; if (!p) return pop.remove();
  const c = card(p); if (c.innerHTML !== pop.getElement()?.querySelector('.apop')?.innerHTML) pop.setDOMContent(c);
}
let sat = ''; // los días de imágenes que se piden: cambian si la página queda abierta de un día para otro
function refresh() { build(); follow(); map?.getSource?.('pts')?.setData(geo()); if (sat && sat !== floodUrl()) { sat = floodUrl(); map?.getSource?.('agua')?.setTiles([sat]); } fill('#achips', chips()); fill('#asrc', srcAll()); fill('#acorte', corteBox(null, 1)); panel(); search(); }

// --- Buscador: estaciones, ríos y zonas
const nz = x => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function search() {
  const i = $('#aq'), e = $('#afound'); if (!i || !e) return; const q = nz(i.value).trim(); e.hidden = q.length < 2; if (e.hidden) { fill('#afound', ''); return; }
  const l = pts.filter(p => nz(`${p.name} ${p.river || ''} ${p.r ? p.r.prov + ' ' + C.country[p.cc] : ''}`).includes(q)).sort((a, b) => !!b.r - !!a.r || nz(b.name).startsWith(q) - nz(a.name).startsWith(q) || RK[b.s] - RK[a.s]);
  fill('#afound', l.length ? l.slice(0, 7).map(p => `<li><button class="est" data-p="${h(p.id)}" data-go><span><b>${h(p.name)}</b> · ${tipo(p)} <span class="mut sm">${h([p.river, C.country[p.cc]].filter(Boolean).join(', '))}</span></span><span class="num">${mv(p)}</span></button></li>`).join('') : `<li class="mut">${t.noMatch}</li>`);
}
const frame = () => put('atlas', 's band atlas', `<div class="wrap"><div class="sh"><h1 class="h1">${t.atlas}</h1>${shr('top', t.atlas)}</div><p class="src tzl">${h(tzlOf())}</p><p class="mut" style="max-width:70ch">${t.aIntro}</p><div id="acorte"></div><div class="agrid"><div class="amap"><div class="abar"><input id="aq" type="search" placeholder="${h(t.aSearch)}" aria-label="${h(t.aSearch)}" autocomplete="off"><select id="acc" aria-label="${h(t.aGo)}"><option value="">${t.aGo}</option><option value="*">${t.aAll}</option>${Object.entries(C.country).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select><ul class="rows" id="afound" hidden></ul></div><div id="acard" tabindex="-1" hidden></div><div class="chips" id="achips" role="group" aria-label="${h(t.fltT)}">${chips()}</div><div id="mapbox"><button class="btn" id="aagain">${t.mapLoad}</button></div><div class="legend aleg">${['E', 'A', 'T', 'B', 'D', 'N'].map(k => `<span><i style="background:${CO[k]}"></i>${t['le' + k]}</span>`).join('')}<span><i class="hue"></i>${t.leZ}</span></div><p class="src">${t.aHow}</p></div><div class="apan" id="apan"></div></div><p class="src" id="asrc"></p><p class="src">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, OpenFreeMap. ${t.flT}: ${A(GFM, 'Copernicus GFM')}. ${t.flNote}</p></div>`);
const get = async (u, o) => { const r = await fetch(u, { signal: wait(20000), ...o }); if (!r.ok) throw 0; const j = await r.json(); if (!j || typeof j !== 'object' || (u === C.est && !Array.isArray(j.l))) throw 0; return j; };
const HOLD = 24e4; let valAt = 0;
const values = () => { valAt = Date.now(); return get('/data/rios.js', { cache: 'no-cache' }).then(j => { V = keep(V, j); feed(V); badV = false; }, () => { badV = true; }); };
const catalog = () => get(C.est).then(j => { E = j; badE = false; }, () => { badE = true; });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.p) { if ('go' in d) { $('#aq').value = ''; search(); } choose(d.p, true); if (map && innerWidth < 900 && b.closest('#apan')) $('#mapbox').scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); }
  else if (d.atab) { tab = d.atab; panel(); } else if (d.aflt !== undefined) { flt = d.aflt; more = 25; tab = 'rios'; refresh(); }
  else if ('aflood' in d) { flood = !flood; map?.getLayer('agua') && map.setLayoutProperty('agua', 'visibility', flood ? 'visible' : 'none'); if (flood && map?.getZoom() < 6) map.easeTo({ zoom: 6, animate: !calm() }); fill('#achips', chips()); }
  else if (b.id === 'amas') { more += 50; panel(); } else if (b.id === 'aagain') open();
});
document.addEventListener('input', e => { if (e.target.id === 'aq') search(); });
document.addEventListener('change', e => {
  if (e.target.id !== 'acc' || !map) return; const k = e.target.value; if (!k) return; const l = k === '*' ? [] : pts.filter(p => p.cc === k); e.target.value = '';
  const b = l.length ? [[Math.min(...l.map(p => p.lon)), Math.min(...l.map(p => p.lat))], [Math.max(...l.map(p => p.lon)), Math.max(...l.map(p => p.lat))]] : box0; map.fitBounds(b, { padding: 24, maxZoom: 9, animate: !calm() });
});
// U no distingue la espera del fallo. app.js marca data-ready al terminar, incluso sin datos.
// Si la marca no llega, damos tiempo a latest.js y al respaldo (15 s cada uno).
function esperarZonas() {
  if (D()) return;
  const raiz = document.documentElement, fin = () => {
    obs?.disconnect();
    if (!D() && !badD) { badD = true; refresh(); }
  };
  const obs = typeof MutationObserver === 'function' ? new MutationObserver(fin) : null;
  if (raiz?.dataset?.ready) return fin();
  obs?.observe(raiz, { attributes: true, attributeFilter: ['data-ready'] });
  wait(31000).addEventListener('abort', fin);
}
let started = false;
window.EXT = { render() { if (!started) { started = true; frame(); refresh(); esperarZonas(); this.first = Promise.all([catalog().then(refresh), values().then(refresh), window.PAIS.load(panel)]); open(); return; }
  // app.js vuelve a llamar cada pocos minutos, al volver a la pestaña y con el botón de actualizar.
  refresh(); if (Date.now() - valAt > HOLD) { values().then(refresh); if (!E) catalog().then(refresh); } window.PAIS.load(panel); } };
window.EXT.render();
}
