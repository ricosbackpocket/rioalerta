import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { EVENTOS, evento, porIdioma, textoEvento, esRepetida } from '../config/eventos.js';

const langs = ['es', 'en', 'pt', 'ko'];
test('claves normalizadas, cuatro columnas y función independiente para el navegador', () => {
  const fn = vm.runInNewContext('Object.hasOwn = undefined; (' + textoEvento + ')');
  for (const [k, row] of Object.entries(EVENTOS)) {
    assert.equal(k, k.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/\s+/g, ' '));
    assert.doesNotMatch(k, /\p{Script=Hangul}/u);
    assert.equal(row.length, 4);
    for (const [i, t] of row.entries()) {
      assert.ok(t.trim());
      assert.equal(/\p{Script=Hangul}/u.test(t), i === 3);
    }
  }
  for (const [i, l] of langs.entries()) {
    const table = porIdioma(i);
    for (const [k, r] of Object.entries(EVENTOS)) {
      assert.equal(table[k], r[i]);
      assert.equal(fn(k, table, l), r[i]);
      assert.equal(evento(k, l), r[i]);
    }
  }
});
test('nombres oficiales, mayúsculas y acentos', () => {
  assert.equal(evento('  DECLI\u0301NIO  DE\tTemperatura ', 'ko'), '기온 하락');
  assert.equal(evento('Tempestade', 'es'), 'Tormenta');
  assert.equal(evento('TEMPESTADE', 'pt'), 'Tempestade');
  assert.equal(evento('  LLUVIAS   INTENSAS ', 'es'), 'Lluvias intensas');
  assert.equal(evento('Temperaturas extremas (frío)', 'en'), 'Extreme cold');
  assert.equal(evento('lluvia tormenta eléctrica', 'ko'), '비와 뇌우');
  assert.equal(evento('Probables Tormentas Eléctricas', 'en'), 'Likely thunderstorms');
  for (const s of ['Tempestade', 'Onda de Calor', 'Onda de Frio', 'Chuvas Intensas', 'Acumulado de Chuva',
    'Baixa Umidade', 'Vendaval', 'Declínio de Temperatura', 'Geada', 'Ventos Costeiros', 'Granizo',
    'Nevadas', 'Nevoeiro', 'Tormentas', 'Altas Temperaturas', 'Altas Temperaturas Extremas', 'Precipitaciones Moderadas'])
    assert.ok(evento(s, 'en'), s);
});
test('nombres de la DMH en el CAP y en la lista de la OMM', () => {
  const lluvia = ['Lluvia, granizo y tormentas eléctricas', 'Rain, hail and thunderstorms', 'Chuva, granizo e tempestades elétricas', '비, 우박, 뇌우'];
  const calor = ['Temperaturas máximas elevadas', 'High maximum temperatures', 'Temperaturas máximas elevadas', '높은 최고기온'];
  for (const [nombre, textos] of [
    ['Lluvia, granizo y tormentas electricas tormenta eléctrica', lluvia],
    ['Lluvia, granizo y tormentas electricas', lluvia],
    ['Temperaturas máximas elevadas', calor],
    ['Temperaturas maximas elevadas', calor],
    ['Temperaturas maximas elevadas calor', calor],
    ['Ola de calor', ['Ola de calor', 'Heat wave', 'Onda de calor', '폭염']],
    ['Temperaturas maximas elevadas / ola de calor', ['Temperaturas máximas elevadas / ola de calor', 'High maximum temperatures / heat wave', 'Temperaturas máximas elevadas / onda de calor', '높은 최고기온 / 폭염']]
  ]) assert.deepEqual(langs.map(l => evento(nombre, l)), textos, nombre);
});
test('primero la expresión completa, luego todos los componentes o ninguno', () => {
  assert.equal(evento('lluvias y tormentas', 'ko'), '비와 폭풍');
  assert.equal(evento('viento y granizo', 'en'), 'Wind and hail');
  assert.equal(evento('geada e nevoeiro', 'es'), 'Helada y niebla');
  assert.equal(evento('lluvia, viento/granizo', 'en'), 'Rain, wind / hail');
  assert.equal(evento('tormentas con granizo', 'pt'), 'Tempestades com granizo');
  assert.equal(evento('Tempestade com Granizo', 'en'), 'Storm with hail');
  for (const s of [null, '', 'constructor', '__proto__', 'lluvia y algo', 'lluvia/', 'no con viento', 'geada e x, granizo', 'posible lluvia'])
    assert.equal(evento(s, 'en'), null);
  assert.equal(evento('viento', 'fr'), null);
});
test('solo la fórmula de INMET sin información adicional', () => {
  const d = 'Aviso de Tempestade. Severidade Grau: Severe';
  assert.ok(esRepetida(d));
  assert.ok(esRepetida('Aviso de Declínio de Temperatura. Severidade Grau: Moderate'));
  for (const s of [null, d + ' Evacuar', 'Texto. ' + d, d.replace('Severe', 'Alta'), d.replace('Tempestade', ''), d.replace('Tempestade', 'Chuva. Risco de queda')])
    assert.equal(esRepetida(s), false);
});
