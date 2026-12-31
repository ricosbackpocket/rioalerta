// node test/ahora.test.mjs
import assert from 'node:assert/strict';
import { REGIONS } from '../config/regions.js';
import { ahora, vigentes } from '../src/ahora.js';

const H = 36e5, T = Date.parse('2026-12-28T15:00Z');
const at = (h = 0) => new Date(T + h * H).toISOString();
const ar = 'formosa', py = 'alberdi', regs = [ar, py];
const texto = (D, slug = ar, now = T) => ahora(slug, D, now).join('\n');
const lv = { v: 7.12, at: at(), d24: 0.03, st: 'bajo_alerta' };

// Río
{
  const rio = (datos, slug = ar) => ahora(slug, { regions: { [slug === py ? py : ar]: { lv: datos } } }, T)[1];
  assert.match(rio(lv), /Formosa: 7,12 m.*Medido 28\/12 12:00.*Subió 3 cm en 24 horas\./);
  assert.match(rio({ ...lv, d24: -0.12 }), /Bajó 12 cm en 24 horas/);
  assert.match(rio({ ...lv, d24: 0 }), /Sin cambios en 24 horas/);
  assert.doesNotMatch(rio({ v: 2, at: at() }), /24 horas|último dato/);
  assert.match(rio(lv, 'herradura'), /Herradura, referencia: Río Paraguay en Formosa/);
  assert.match(rio({ ...lv, at: at(-13) }), /último dato/);
  const dmh = { src: 'dmh', v: 4, at: at(-24) };
  assert.equal(rio(dmh, py), '🌊 Río Paraguay en Alberdi: 4,00 m. Dato del 27/12, DMH Paraguay.');
  assert.match(rio({ ...dmh, at: at(-49) }, py), /último dato/);
  assert.match(rio(null), /No hay medición/);
}

// Hacia dónde va el río
{
  const pts = [['2026-12-28', 9, 8, 10], ['2026-12-29', 7.3, 7.1, 7.5], ['2026-12-30', 7.5, 7.2, 7.8], ['2026-12-31', 7.4, 7, 7.9]];
  const ver = (R, slug = ar, de = ar) => ahora(slug, { regions: { [de]: { lv: { ...lv, e: 8.3 }, ...R } } }, T).filter(x => x.startsWith('📈')).join('\n');
  const ina = (kind, l = pts) => ({ fc: { kind, src: 'ina', at: at(-24), pts: l } }), propia = { tr: pts, cal: { d: '2026-12-28' } };
  assert.equal(ver(ina('diario')), '📈 Pronóstico del INA: hasta 7,50 m el miércoles 30/12. Emitido 27/12. Nivel de evacuación: 8,30 m.');
  assert.match(ver(ina('diario', pts.map(([d, v]) => [d, v - 3, 1, 9]))), /INA: 4,40 m el jueves 31\/12\./, 'si baja, el último día');
  assert.match(ver(ina('semanal')), /INA: 7,30 m el martes 29\/12 y 7,50 m el miércoles 30\/12\./);
  assert.equal(ver({ ...ina('diario'), ...propia }), ver(ina('diario')), 'lo oficial va solo');
  assert.equal(ver(propia), '📈 Nuestra estimación, no oficial: 7,40 m el jueves 31/12 (entre 7,00 y 7,90). Nivel de evacuación: 8,30 m.');
  assert.match(ver(propia, 'herradura'), /^📈 Nuestra estimación, no oficial en Formosa: /);
  assert.equal(ver(ina('diario'), py), '📈 Puerto argentino cercano, Formosa: 7,12 m (28/12 12:00); pronóstico del INA: hasta 7,50 m el miércoles 30/12. Emitido 27/12. Cada puerto tiene su propia escala.');
  assert.match(ver(propia, 'encarnacion', 'posadas'), /cercano, Posadas: 7,12 m \(28\/12 12:00\); nuestra estimación, no oficial: /);
  assert.match(ver(ina('diario'), 'asuncion', 'clorinda'), /cercano, Puerto Pilcomayo: /);
  // Asunción: el PDF de la DMH, el puerto de enfrente y nuestra cuenta, en ese orden y cada uno con su nombre.
  {
    const dmhfc = { em: '2026-12-23', u: 'https://www.meteorologia.gov.py/a.pdf' }, regions = { clorinda: { lv, ...ina('diario') }, asuncion: { lv: { ...lv, src: 'dmh' }, tr: pts, cal: { d: '2026-12-28', v: lv.v } }, formosa: { lv, ...ina('diario') } };
    const l = (slug, D = {}, now = T) => ahora(slug, { regions, dmhfc, ...D }, now).filter(x => /^(📄|📈)/u.test(x)), pdf = '📄 Boletín de la DMH con el pronóstico oficial del río Paraguay, día por día. Emitido el 23/12, llega hasta el 30/12: https://www.meteorologia.gov.py/a.pdf';
    assert.deepEqual(l('asuncion').map(x => x.split(/[,:]/)[0]), ['📄 Boletín de la DMH con el pronóstico oficial del río Paraguay', '📈 Puerto argentino cercano', '📈 Nuestra estimación']);
    assert.equal(l('asuncion')[0], pdf); assert.equal(l('asuncion')[2], '📈 Nuestra estimación, no oficial en Asunción: 7,40 m el jueves 31/12 (entre 7,00 y 7,90).');
    for (const [day, n] of [[1, 3], [0, 2]]) assert.equal(l('asuncion', { regions: { ...regions, asuncion: { ...regions.asuncion, lv: { ...lv, src: 'dmh', day, at: at(-49) } } } }).length, n, 'una medición por día vale 3 días, como en la página');
    assert.match(ver(propia, 'clorinda', 'clorinda'), /no oficial en Puerto Pilcomayo: /);
    for (const s of ['concepcion', 'pilar']) assert.deepEqual(l(s), [pdf]); assert.equal(l('alberdi').length, 2);
    for (const s of ['encarnacion', 'ciudad-del-este', 'filadelfia', 'corumba', 'porto-murtinho', ar]) assert.ok(!l(s).some(x => x.startsWith('📄')), s + ': no es del río Paraguay o ya tiene el INA');
    for (const x of [null, {}, 'x', { u: dmhfc.u }, { em: 'x', u: dmhfc.u }, { ...dmhfc, u: 'javascript:1' }, { ...dmhfc, em: '2026-12-29' }]) assert.deepEqual(l('pilar', { dmhfc: x }), []);
    const f = s => l('pilar', {}, Date.parse(s)).length; assert.deepEqual([f('2026-12-23T04:00:00Z'), f('2026-12-23T02:00:00Z'), f('2026-12-31T02:00:00Z'), f('2026-12-31T04:00:00Z')], [1, 0, 1, 0], 'desde el día en que sale hasta el último día previsto, con la fecha de Paraguay');
  }
  // Donde mandan la marea y el viento no se estima: se dice por qué y dónde está el pronóstico oficial.
  for (const z of ['tigre', 'zarate']) for (const s of [ver({}, z, z), ahora(z, { regions: {} }, T).join('\n')]) assert.match(s, /📈 Acá el nivel cambia con la marea y el viento \(sudestada\).*https:\/\/www\.hidro\.gov\.ar\/oceanografia\/pronostico\.asp Avisos de crecida: https:\/\/www\.hidro\.gov\.ar\/oceanografia\/AACRIOPLA\.asp/);
  assert.equal(ver({}), '');
  assert.match(ver({ ...ina('diario'), lv: { ...lv, v: 7.9 } }), /Emitido 27\/12\. El río ya está por encima de lo previsto\.$/);
  assert.equal(ver({ ...propia, lv: { ...lv, at: at(-37) } }), '', 'la cuenta propia pide una medición reciente');
  assert.equal(ver({ fc: { ...ina('diario').fc, at: at(-97) } }), '', 'pronóstico que dejó de renovarse'); assert.match(ver({ fc: { ...ina('semanal').fc, at: at(-97) } }), /INA/);
  for (const R of [{}, { tr: pts, cal: { d: '2026-12-24' } }, { tr: pts }, ina('diario', [pts[0]]), ina('diario', [null, ['2026-12-30', NaN, 1, 2], ['2026-12-30', 7], 'xxxx', ['2026-13-34', 7, 7, 7]]), { ...ina('diario'), lv: { ...lv, at: at(-73) } }]) assert.equal(ver(R), '');
}

// La noticia de la zona
{
  const n = (t, h, x) => ({ t, u: 'https://a.org/' + t.length, by: 'Diario', at: at(h), regs: [ar], tags: ['nivel'], ...x });
  const ver = news => ahora(ar, { news }, T).filter(x => x.startsWith('📰')).join('\n');
  assert.equal(ver([n('El río sube', -3)]), '📰 El río sube (Diario, 28/12 09:00) https://a.org/11');
  assert.match(ver([n('Piden donaciones', -1, { tags: ['ayuda'] }), n('El río sube', -3), n('El río subió ayer', -9)]), /^📰 El río sube \(/);
  assert.match(ver([n('Piden donaciones', -1, { tags: ['ayuda'] })]), /Piden donaciones/);
  assert.match(ver([n('Alerta en la provincia', -1, { regs: [ar, 'clorinda', 'herradura', 'goya'], na: 1 }), n('El agua llegó a Formosa', -5)]), /El agua llegó a Formosa/, 'la que nombra la zona va antes');
  assert.match(ver([n('Alerta en la provincia', -1, { regs: [ar, 'clorinda', 'herradura', 'goya'], na: 1 })]), /Alerta en la provincia/);
  assert.equal(ver([null, n('Vieja', -25), n('Del futuro', 0.5), n('De otra', -1, { regs: [py] })]), '');
}

// Alertas
const alerta = (ev, sev = 'Moderate', inicio = -1, fin = 2) => ({ ev, sev, regs, on: at(inicio), ex: at(fin) });
const avisos = [alerta('Viento'), alerta('Tormentas', 'Extreme'), alerta('Lluvia', 'Severe'),
  alerta('Calor'), alerta('Humo')];
{
  const ver = alerts => vigentes(ar, { alerts }, T);
  const tres = ver([...avisos.slice(0, 3), alerta('Frío', 'Minor'), alerta('Granizo', 'Extreme', -2, 0),
    { ...alerta('Niebla'), regs: [py] }]);
  assert.equal(tres.length, 3);
  assert.match(tres[0], /^🔴 Alerta ROJA \(SMN\): Tormentas/);
  assert.match(tres[1], /^🟠 Alerta NARANJA .*Lluvia/);
  assert.match(tres[2], /^🟡 Alerta amarilla .*Viento/);
  const sigue = alerta('Viento', 'Moderate', 2, 5);
  assert.deepEqual(ver([sigue, { ...avisos[0], ex: at(2 - 1 / 60) }]),
    ['🟡 Alerta amarilla (SMN): Viento. Desde 28/12 11:00 hasta 28/12 17:00.']);
  const separados = ver([sigue, alerta('Viento', 'Moderate', -1, 1)]);
  assert.equal(separados.length, 2);
  assert.match(separados[0], /hasta 28\/12 13:00/);
  assert.deepEqual(ver(avisos.slice(0, 4)), [...tres, 'Hay 1 alerta más.']);
  assert.deepEqual(ver(avisos), [...tres, 'Hay 2 alertas más.']);

  for (const alerts of [[], [{ ...alerta('Tormentas'), regs: [py], src: 'DMH' }]]) {
    const D = { alerts, checked: { alertsSmn: at(), alertsWmo: at() } }, parcial = { ...D, miss: { dmhCap: 2 } };
    const msg = texto(parcial, py);
    assert.match(msg, /No pudimos revisar todas las alertas oficiales.*DMH/);
    assert.doesNotMatch(msg, /No encontramos alertas/);
    if (alerts.length) assert.match(msg, /\(DMH\): Tormentas/);
    for (const slug of [ar, 'corumba']) assert.equal(texto(parcial, slug), texto(D, slug));
  }
  for (const [slug, key, fuente, horas] of [[ar, 'alertsSmn', 'SMN', 1], [py, 'alertsWmo', 'DMH vía OMM', 2]]) {
    const D = { alerts: [], checked: { [key]: at() } };
    assert.ok(texto(D, slug).includes(`No encontramos alertas oficiales. ${fuente}, revisado 28/12 12:00.`));
    const aviso = `⚠️ No pudimos revisar todas las alertas oficiales; mirá la página del ${slug === py ? 'DMH' : 'SMN'}.`;
    const rota = { ...avisos[1], ex: 'ayer' };
    for (const mala of [rota, null, { regs: slug }, { ...avisos[1], on: null }, alerta('Viento', 'Severe', 2, 1)]) {
      for (const buenas of [[], [avisos[0]]]) {
        const datos = { ...D, alerts: [mala, ...buenas] };
        const visibles = vigentes(slug, { alerts: buenas }, T);
        assert.deepEqual(vigentes(slug, datos, T), visibles);
        assert.deepEqual(ahora(slug, datos, T).slice(2, slug === py ? -1 : -2), [...visibles, aviso]);
      }
    }
    const omitidas = [alerta('Granizo', 'Extreme', -2, 0), { ...rota, sev: 'Minor' }, { ...rota, regs: [] }];
    assert.equal(texto({ ...D, alerts: omitidas }, slug), texto(D, slug));
    for (const cambio of [{ checked: { [key]: at(-horas) } }, { errors: { [key]: true } },
      { miss: { [key]: 1 } }, { alerts: null }]) {
      const msg = texto({ ...D, ...cambio }, slug);
      assert.match(msg, /No pudimos revisar las alertas oficiales/);
      assert.doesNotMatch(msg, /No encontramos alertas/);
    }
  }
}

// Lluvia
const days = [['2026-12-28', 3], ['2026-12-29', 12], ['2026-12-30', 0], ['2026-12-31', 7]];
const wx = { at: at(), days };
{
  const lluvia = (datos, now) => texto({ regions: { formosa: { wx: datos } } }, ar, now);
  assert.match(lluvia(wx), /Lluvia prevista: hoy 3 mm, martes 29\/12 12 mm, miércoles 30\/12 0 mm\. Open-Meteo, 28\/12 12:00/);
  assert.match(lluvia({ ...wx, days: days.map(([d]) => [d, 0.5]) }), /Casi sin lluvia prevista por 3 días/);
  for (const datos of [null, { ...wx, days: days.slice(1) }, { ...wx, at: at(-7) }])
    assert.match(lluvia(datos), /No hay pronóstico de lluvia actualizado/);
  const noche = { ...wx, at: at(11) };
  assert.match(lluvia(noche, T + 12 * H - 1), /hoy 3 mm/);
  assert.match(lluvia(noche, T + 12 * H), /hoy 12 mm.*jueves 31\/12 7 mm/);
}

// Rutas
const corte = { s: 'cut', r: '11', t: 'Formosa - Clorinda', p: 'Formosa', regs, up: at(-1) };
const parcial = { ...corte, s: 'care' };
const prov = { n: 1, up: at() };
const roads = { list: [], at: at(), provs: { Formosa: prov } };
const base = { roads, checked: { roads: at() } };
{
  const rutas = (list, slug = ar) => ahora(slug, { ...base, roads: { ...roads, list } }, T).slice(4);
  for (const slug of regs) {
    const lugar = slug === py ? ' (Formosa, Argentina)' : '';
    const fin = `Formosa - Clorinda${lugar}. Vialidad Nacional, 28/12 11:00.`;
    const total = '⛔ Ruta nacional 11 cortada: ' + fin;
    const aviso = '⚠️ Ruta nacional 11 con restricciones: ' + fin;
    assert.deepEqual(rutas([parcial, corte], slug), [total]);
    assert.deepEqual(rutas([parcial], slug), [aviso]);
    assert.deepEqual(rutas([corte, corte, corte], slug), [total, total, 'Hay 1 corte más cerca.']);
    assert.deepEqual(rutas(Array(4).fill(corte), slug), [total, total, 'Hay 2 cortes más cerca.']);
    assert.deepEqual(rutas(Array(3).fill(parcial), slug), [aviso, aviso, 'Hay 1 tramo más con restricciones.']);
    assert.deepEqual(rutas(Array(4).fill(parcial), slug), [aviso, aviso, 'Hay 2 tramos más con restricciones.']);
  }
  assert.deepEqual(rutas([], py), []);
  assert.deepEqual(rutas([{ ...corte, regs: [py] }]), [
    '✅ Sin cortes informados en rutas nacionales cercanas. Vialidad Nacional, 28/12 12:00.']);
  const provincia = cambio => ({ roads: { ...roads, provs: { Formosa: { ...prov, ...cambio } } } });
  for (const cambio of [
    { roads: null }, { roads: { ...roads, list: null } }, { roads: { ...roads, at: at(-49) } },
    { roads: { ...roads, provs: {} } }, provincia({ n: 0 }), provincia({ up: null }), provincia({ x: true }),
    { checked: {} }, { checked: { roads: at(-4) } }, { errors: { roads: true } },
    { roads: { ...roads, list: [null] } }
  ]) {
    const msg = texto({ ...base, ...cambio });
    assert.match(msg, /No pudimos confirmar el estado de las rutas nacionales/);
    assert.doesNotMatch(msg, /Sin cortes/);
  }
}

// Cuando no se sabe, dice por qué
{
  const rutas = (x, slug = ar) => ahora(slug, { ...base, roads: { ...roads, ...x } }, T).at(-1);
  assert.equal(rutas({ provs: { Formosa: { ...prov, up: at(-73) } } }), '⚠️ Vialidad Nacional no actualiza las rutas de Formosa desde el 25/12. Averiguá antes de viajar.');
  const lejos = { ...parcial, regs: [], z: 1 };
  assert.equal(rutas({ list: [lejos] }), '⚠️ En Formosa, ruta nacional 11 con restricciones: Formosa - Clorinda. No sabemos a qué distancia está. Vialidad Nacional, 28/12 11:00.');
  assert.match(rutas({ list: [lejos, { ...lejos, s: 'cut' }] }), /ruta nacional 11 cortada/);
  // Un corte viejo se muestra con su fecha; uno sin fecha no toma la hora de la lectura.
  assert.match(rutas({ list: [{ ...lejos, s: 'cut', up: at(-120) }], provs: { Formosa: { n: 1, up: at(-120) } } }), /ruta nacional 11 cortada.*23\/12.*El dato es viejo/);
  assert.match(rutas({ list: [{ ...corte, up: null }], provs: {} }), /sin horario/);
  assert.match(rutas({ list: [{ ...lejos, up: at(-80) }] }), /Vialidad Nacional, 25\/12 04:00\. El dato es viejo: averiguá antes de viajar\.$/);
  assert.match(rutas({ list: [{ ...parcial, up: at(-80) }] }), /^⚠️ Ruta nacional 11 con restricciones: .*El dato es viejo/);
  assert.match(rutas({ list: [{ ...corte, b: 1 }] }), /^⛔ Ruta nacional 11 con un puente cerrado: /);
  assert.match(rutas({ list: [{ ...corte, s: 'water' }] }), /^⚠️ Ruta nacional 11 con agua o daños por el agua: /);
  assert.match(rutas({}, 'salta'), /^ℹ️ No seguimos las rutas de Salta\. Miralas en Vialidad Nacional: https:\/\/www\.argentina\.gob\.ar\//);
}

// Datos ausentes o mal formados
const incompleto = {
  regions: { formosa: { lv: { v: 2, at: 'ayer' }, wx: { at: at(), days: [null, [], ['2026-12-28', NaN]] } } },
  alerts: [null, {}, { regs, on: 'ayer', ex: at(2) }, { ...avisos[0], regs: ar }],
  roads: { ...roads, list: [null, {}, { regs: ar }] }
};
for (const D of [null, {}, incompleto]) {
  const msg = texto(D);
  assert.match(msg, /No hay medición/);
  assert.match(msg, /No pudimos revisar/);
  assert.match(msg, /No hay pronóstico/);
  assert.match(msg, /No pudimos confirmar/);
  assert.doesNotMatch(msg, /undefined|NaN|null|Invalid/);
}

// Parte completo para cada zona
for (const { slug, name, cc, ref } of REGIONS.filter(r => ['AR', 'PY'].includes(r.cc))) {
  const zona = x => ({ ...x, regs: [slug] });
  const msg = texto({
    regions: { [slug]: { wx, lv }, ...(ref && { [ref]: { lv } }) },
    alerts: avisos.map(zona), roads: { ...roads, list: Array(4).fill(zona(parcial)) }
  }, slug);
  assert.ok(msg.startsWith('📍 ' + name), slug);
  assert.doesNotMatch(msg, /undefined|NaN|null|Invalid/, slug);
  assert.ok(msg.length < 1100, slug);
}
console.log('ahora: todas las pruebas pasaron');
