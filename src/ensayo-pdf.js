import { pagina } from './pdf.js';
import { interpretarBoletin } from './dmh-pronostico.js';
import { interpretarComunicado } from './saltogrande.js';

const puertos = ['Bahía Negra', 'Fuerte Olimpo', 'Vallemí', 'Concepción', 'Puerto Rosario', 'Asunción', 'Villeta', 'Alberdi', 'Pilar'];
const celda = (x, y, s) => 'q 1 0 -0 1 ' + x + ' ' + y + ' cm BT /F1 8 Tf 0 0 Td [ (' + s + ') ] TJ ET Q\n';

function boletin() {
  let a = celda(10, 790, 'Emisión 10/03/2026') + celda(100, 760, 'Nivel actual') + celda(160, 760, '+7d') + celda(230, 760, 'Rango +7d');
  let b = '';
  for (const [i, nombre] of puertos.entries()) {
    const y = 730 - 20 * i;
    a += celda(10, y, nombre) + celda(100, y, i) + celda(160, y, i + .7) + celda(220, y, i + .5) + celda(240, y, i + .9);
    b += celda(10, y, nombre) + celda(10, y - 350, nombre);
    for (let d = 1; d <= 7; d++) {
      const x = 60 + 50 * d;
      b += celda(x, y, i + d / 10) + celda(x, y - 350, d / 10);
    }
  }
  for (let d = 1; d <= 7; d++) {
    const x = 60 + 50 * d, fecha = (10 + d) + '/03';
    b += celda(x, 760, fecha) + celda(x, 410, fecha);
  }
  return [a, b];
}

function comunicado() {
  // En este texto cada carácter cabe en un byte, así que el primero de cada par UTF-16BE es cero.
  const linea = (y, s) => 'BT 20 ' + y + ' Td (' + s.replace(/./g, '\0$&').replace(/[()\\]/g, '\\$&') + ') Tj ET\n';
  return linea(800, 'COMUNICADO FECHA: 10/03/2026') + linea(760, 'Aporte últimas 24hs (m³/s) 10.500') +
    linea(740, 'Evacuado a la hora 07:00 (m³/s) 9.800') + linea(720, 'Nivel del embalse hora 07:00 (m) 33,20') +
    linea(680, 'Hasta la hora 12:00 de mañana, el caudal medio diario evacuado no superará los 11.000 m³/s.') +
    linea(660, 'Las cotas máximas en los puertos de Concordia y Salto no superarán los valores de 8,25 y 9,35 metros, respectivamente.') +
    linea(640, 'El nivel del embalse tenderá a 33,40 m.');
}

export function ensayo() {
  const [a, b] = boletin(), c = comunicado(), ahora = Date.parse('2026-03-10T15:00:00Z');
  let dmh, sg;
  for (let i = 0; i < 2; i++) {
    dmh = interpretarBoletin(pagina(a), pagina(b), '2026-03-10');
    sg = interpretarComunicado(pagina(c), ahora);
  }
  return { dmh, sg };
}
