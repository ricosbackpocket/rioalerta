// Medidores del INA y de SIAGUAPY. Las tres respuestas pueden llegar en cualquier orden.
{
const { C, t, $, h, f, n, M, d24, dk, day, dh, plus, T, tzlOf, url, A, put, sec, wait, store, keep, state, pill, lateP, esSalto, avisoSalto, botHtml, medidor: m, mide, lv, srcA, at } = window.U;
const DAY = 864e5;
const distancia = r => PURE.km(m, r), cerca = (a, b) => distancia(a) - distancia(b);
const ciudades = [...C.regions].sort(cerca), ciudad = ciudades.find(r => r.cc === m.cc && distancia(r) < 150) || ciudades[0];
const otros = [...C.med, ...ciudades.filter(mide)].filter(r => r !== m && r.river === m.river).sort(cerca).slice(0, 6);
const py = m.id.startsWith('sia:'), limites = [
  [m.a, py ? t.siA : t.stA, 'alertT', '2 4'],
  [m.e, py ? t.siE : t.stE, 'evacT', '8 4'],
  [m.d, t.siD, 'evacT', ''],
].filter(([v]) => v != null);

let dias = 45, rios, historia, falloR = false, falloH = false, pendiente;
function lectura(id) {
  const [src, k] = id.split(':'), q = rios?.[src]?.v?.[k], [v, ms, cambio] = Array.isArray(q) ? q : [];
  const fuente = src === 'ina' ? A(`https://alerta.ina.gob.ar/a5/secciones?seriesId=${k}`, 'INA') : A('https://siaguapy.mades.gov.py/monitoreo-cuencas-y-acuiferos/mapa', 'SIAGUAPY, Paraguay');
  // Las 03:00 UTC marcan el día, no la hora de la medición.
  if (!Number.isFinite(v) || !Number.isFinite(ms) || ms > Date.now() + 36e5) return { fuente };
  const fecha = dk(ms), cuando = (ms - 108e5) % DAY === 0 ? day(fecha, null, true) : dh(ms);
  // Dos decimales, como se muestra y como lo compara el bot: 3,298 figura como 3,30 y ya es alerta.
  return { src, v: PURE.r2(v), ms, fecha, cuando, fuente, d24: cambio };
}
const viejo = x => Date.now() - x.ms > 2 * DAY;
function portada(x, obs) {
  let b = `<h1>${h(document.title)}</h1><p class="when">${h(m.prov)}, ${h(C.country[m.cc])}</p>`;
  if (x.v != null) {
    const q = { ...x, a: m.a, e: m.e, d: m.d };
    const cambio = Number.isFinite(x.d24) ? x.d24 : m.horas ? null : x.v - obs.get(plus(x.fecha, -1));
    b += `${pill(state(q), q)}<p class="big">${n(x.v)}<small>m</small></p>${viejo(x) ? lateP(t.aOld) : ''}
      ${avisoSalto(cambio, m.limiteSalto, x.fuente)}
      <p class="chg">${x.d24 === 0 ? t.nFlat : d24({ ...x, r: m }) || t.estSinCambio}</p><p class="when">${t.measured} ${x.cuando}</p>`;
  } else b += `<p role="status">${rios || falloR ? t.aNoLv : t.loading}</p>`;
  if (falloR) b += lateP(rios ? t.offline : t.noData);
  const datos = rios?.[py ? 'sia' : 'ina'];
  const umbrales = limites.map(([v, nombre]) => `<div><dt>${nombre}</dt><dd class="num">${M(v)}</dd></div>`).join('');
  return `<div class="wrap"><div class="txt">${b}</div><div class="stack">${umbrales ? `<dl class="hs">${umbrales}</dl>` : ''}
    <p class="when">${t.source}: ${x.fuente}${datos?.at ? ` · ${t.checked}: ${dh(datos.at)}` : ''}</p>
    <p class="when">${h(tzlOf())}</p></div></div>`;
}

// Para una ciudad solo vale su propio medidor, aunque su página también muestre el de otro puerto.
function otra(r) {
  const id = r.id || C.sia[r.slug] || (r.ina && 'ina:' + r.ina);
  let x = id ? lectura(id) : {};
  if (!r.id) {
    const z = lv(r);
    if (z.k === 'own' && (x.v == null || T(z.at) >= x.ms)) x = { ...z, ms: T(z.at), cuando: at(z), fuente: srcA(z) };
  }
  const cambio = d24({ ...x, r }), valor = x.v == null ? `<span class="mut sm">${t.aNoLv}</span>` : `<span class="num">${M(x.v)}</span>`;
  return `<li><a class="row" href="${r.href || url(r.slug, 'level')}"><span><b>${h(r.name)}</b> · ${r.id ? t.medidor : t.ciudad} <span class="sm mut">${h(C.country[r.cc])}</span></span>${valor}</a>
    ${x.v == null ? '' : `<p class="src">${cambio ? cambio + ' · ' : ''}${x.cuando} · ${x.fuente} ${viejo(x) ? `<b>${t.aOld}</b>` : ''}</p>`}</li>`;
}
function enlaces() {
  return `<div class="two"><div><h2 class="h2s">${t.estCiudad}</h2>
    <a class="btn" href="${url(ciudad.slug)}">${h(ciudad.name)}, ${h(C.country[ciudad.cc])} · ${n(distancia(ciudad), 0)} km</a></div>
    ${otros.length ? `<div><h2 class="h2s">${t.estOtros}</h2><ul class="rows">${otros.map(otra).join('')}</ul></div>` : ''}</div>`;
}

// La tabla compara hacia atrás, incluso en el primer día visible. Para la escala
// también cuenta el día que inicia un tramo estable después de un salto.
function filasDe(obs) {
  const hoy = dk(Date.now()), filas = [];
  let anterior;
  for (let i = -3; i < dias; i++) {
    const fecha = plus(hoy, i - dias + 1), v = obs.get(fecha), fila = { i, fecha, v };
    if (v != null) {
      if (anterior && i - anterior.i <= 3) {
        // Con varias mediciones por día se guarda la más alta: la del día en curso todavía puede subir.
        fila.salto = esSalto(v - anterior.v, m.limiteSalto) && !(m.horas && fecha === hoy && v < anterior.v);
        anterior.siguienteSalta = fila.salto;
      }
      anterior = fila;
    }
    if (i >= 0) filas.push(fila);
  }
  return filas;
}

// El eje horizontal reserva un lugar para cada día, aun si no hubo medición.
function grafico(filas) {
  const W = $('#s-hero .wrap')?.clientWidth || 288, H = W < 600 ? 236 : 300, izq = 64, fin = W - 12;
  const datos = filas.filter(p => p.v != null), todos = datos.map(p => p.v);
  const vs = datos.filter(p => p.salto === false || p.siguienteSalta === false ||
    (p.salto == null && p.siguienteSalta == null)).map(p => p.v);
  // Si todos saltan, tomamos como referencia la primera medición del período.
  if (!vs.length) vs.push(...todos.filter(v => !esSalto(v - todos[0], m.limiteSalto)));
  const min = Math.min(...vs), max = Math.max(...vs), rango = max - min;
  const refs = limites.filter(([v]) => v > min - Math.max(rango * 1.2, 1.5) && v < max + Math.max(rango * .8, 1));
  const valores = [...vs, ...refs.map(([v]) => v)], bajo = Math.min(...valores), alto = Math.max(...valores);
  const margen = Math.max(.05, (alto - bajo) / 10), lo = Math.floor((bajo - margen) * 100) / 100;
  const hi = lo + Math.ceil((alto + margen - lo) * 25) / 25;
  const X = i => (izq + i * (fin - izq) / (dias - 1)).toFixed(1), Y = v => +(16 + H * (hi - v) / (hi - lo)).toFixed(1);
  const alt = f(t.estAlt, { n: m.name, d: day(filas[0].fecha, null, true), f: day(filas[dias - 1].fecha, null, true), a: M(Math.min(...todos)), b: M(Math.max(...todos)) });
  // Las etiquetas van fuera del área de trazado. Si quedan juntas se apilan.
  const arriba = [], abajo = [];
  let marcas = '';
  for (const { i, v, fecha } of datos) {
    if (v >= lo && v <= hi) continue;
    const superior = v > hi, filasTexto = superior ? arriba : abajo;
    const x = +X(i), y = superior ? 16 : H + 16, centro = Math.min(fin - 30, Math.max(izq + 30, x));
    let j = 0;
    while (j < filasTexto.length && centro - filasTexto[j] < 70) j++;
    filasTexto[j] = centro;
    marcas += `<g fill="var(--alertT)"><title>${day(fecha, null, true)} · ${M(v)}</title><path d="M${x} ${y}l-5 ${superior ? 9 : -9}h10Z"/><text x="${centro}" y="${superior ? y - 6 - j * 18 : y + 16 + j * 18}" text-anchor="middle">${M(v)}</text></g>`;
  }
  const sup = arriba.length * 18, inf = abajo.length * 18;
  let s = '', linea = '';
  for (let i = 0; i <= 4; i++) {
    const v = lo + (hi - lo) * i / 4, y = Y(v);
    s += `<path d="M${izq} ${y}H${fin}" stroke="var(--line)"/><text x="${izq - 6}" y="${y + 4}" text-anchor="end">${M(Math.round(v * 100) / 100)}</text>`;
  }
  const pasos = Math.max(1, Math.floor((fin - izq) / 110));
  for (let i = 0; i <= pasos; i++) {
    const j = Math.round((dias - 1) * i / pasos), x = X(j);
    s += `<path d="M${x} 16v${H}" stroke="var(--line)" opacity=".6"/><text x="${x}" y="${H + inf + 36}" text-anchor="${i === 0 ? 'start' : i === pasos ? 'end' : 'middle'}">${day(filas[j].fecha)}</text>`;
  }
  for (const [v, , color, trazo] of refs) s += `<path d="M${izq} ${Y(v)}H${fin}" stroke="var(--${color})"${trazo ? ` stroke-dasharray="${trazo}"` : ''} stroke-width="2"/>`;
  filas.forEach(({ v }, i) => {
    if (v == null) return;
    const xy = `${X(i)} ${Y(Math.max(lo, Math.min(hi, v)))}`;
    linea += filas[i - 1]?.v == null ? 'M' + xy + 'h.01' : 'L' + xy;
  });
  const leyenda = refs.map(([v, nombre, color, trazo]) => `<span><i style="border-top:3px ${!trazo ? 'solid' : color === 'alertT' ? 'dotted' : 'dashed'} var(--${color})"></i>${nombre} ${M(v)}</span>`).join('');
  const aviso = filas.some(p => p.salto) ? f(t.estSalto, { m: M(m.limiteSalto) }) + ' ' + t.salto : '';
  const nota = [aviso, marcas && t.estBorde].filter(Boolean).join(' ');
  return `<svg class="estGraf" viewBox="0 ${-sup} ${W} ${H + 44 + sup + inf}" role="img" aria-label="${h(alt)}">${s}<path d="${linea}" stroke="var(--ink)" fill="none" stroke-width="${dias > 45 ? 2 : 3.5}" stroke-linecap="round" stroke-linejoin="round"/>${marcas}</svg><div class="legend">${leyenda}</div>${nota ? `<p class="nota">${nota}</p>` : ''}`;
}
function serie(x, obs) {
  const opciones = obs.size > 90 ? [14, 45, 365] : [14, 45];
  if (!opciones.includes(dias)) dias = 45;
  const filas = filasDe(obs);
  const cantidad = filas.filter(p => p.v != null).length;
  const botones = opciones.map(d => `<button data-periodo="${d}" aria-pressed="${dias === d}">${f(t.days, { n: d })}</button>`).join('');
  let b = `<h2 class="h2s">${t.estGraf}</h2><div class="chips" role="group" aria-label="${t.estGraf}">${botones}</div>`;
  if (falloH) b += lateP(t.estFalla);
  if (!historia && !falloH) b += `<p>${t.loading}</p>`;
  else if (historia && cantidad < 2) b += `<p class="mut">${t.estVacio}</p>`;
  if (cantidad) {
    b += grafico(filas);
    b += `<details><summary>${t.table}</summary><table><thead><tr><th scope="col">${t.date}</th><th scope="col">${t.height}</th></tr></thead>
      <tbody>${filas.reverse().map(({ fecha, v, salto }) => `<tr><th scope="row">${day(fecha, null, true)}</th><td>${v == null ? '–' : M(v)}${salto ? ' ⚠️' : ''}</td></tr>`).join('')}</tbody></table></details>`;
  }
  return b + `<p class="src">${t.source}: ${x.fuente}${historia?.t ? ` · ${t.checked}: ${dh(historia.t)}` : ''}</p>`;
}
function render() {
  const x = lectura(m.id), obs = new Map();
  historia?.obs.forEach((v, i) => { if (Number.isFinite(v)) obs.set(plus(historia.desde, i), v); });
  if (x.v != null) obs.set(x.fecha, m.horas ? Math.max(x.v, obs.get(x.fecha) ?? -Infinity) : x.v);
  put('hero', 'hero band', portada(x, obs));
  sec('historia', serie(x, obs) + `<p class="nota">${t.estCero}${m.marea ? ' ' + t.estMarea : ''}${m.horas ? ' ' + t.estMax : ''}</p>` + botHtml());
  sec('otros', enlaces());
}

// El servicio sin conexión guarda la página y sus programas. Acá se guardan solo las series que usamos.
const clave = 'niveles/' + m.slug;
const valida = j => j?.slug === m.slug && Array.isArray(j.obs) && (!j.obs.length || /^\d{4}-\d\d-\d\d$/.test(j.desde) && Number.isFinite(Date.parse(j.desde)));
const leer = k => { try { return JSON.parse(store.get(k)); } catch { return null; } };
const guardado = leer(clave);
if (valida(guardado)) historia = guardado;
rios = leer('est/rios');
async function pedir(u) {
  const r = await fetch(u, { cache: 'no-cache', signal: wait(15000) });
  if (!r.ok) throw 0;
  return r.json();
}
async function actuales() {
  try {
    const j = await pedir('/data/rios.js');
    if (!j?.ina?.v && !j?.sia?.v) throw 0;
    rios = keep(rios, { t: j.t, ina: j.ina, sia: j.sia });
    store.set('est/rios', JSON.stringify(rios)); falloR = false;
  } catch { falloR = true; }
  render();
}
async function historial() {
  try {
    const j = await pedir(`/data/niveles/${m.slug}.js`);
    if (!valida(j)) throw 0;
    historia = keep(historia, j);
    store.set(clave, JSON.stringify(historia)); falloH = false;
  } catch { falloH = true; }
  render();
}
function refresh() {
  return pendiente ??= Promise.all([actuales(), historial()]).finally(() => { pendiente = null; });
}
document.addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset.periodo;
  if (d) { dias = +d; render(); }
});
addEventListener('resize', render);
window.EXT = { render, refreshStation: refresh, first: refresh() };
render();
}
