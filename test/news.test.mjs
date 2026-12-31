// Qué noticias y publicaciones entran. Los titulares están escritos para estas pruebas y los hechos son inventados. Quedan los nombres de figuras públicas que el filtro reconoce.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tagsOf, useful, regsOf, smnLinks, tidy, storm, delResumen } from '../src/collect.js';
import { urgent, changes } from '../src/telegram.js';

// Los límites de palabra con /iu incluyen la ese larga y el signo Kelvin.
assert.equal(useful('Kinundación'), false);
assert.equal(useful('crecidaſ'), true);
assert.deepEqual(tagsOf('paſo internacional'), ['ruta']);
assert.deepEqual(regsOf('𐐀Formosa y FORMOSA𐐀'), []);
assert.deepEqual(regsOf('𐐀Formosa y FORMOSA'), ['formosa']);

const yes = [
  'En Formosa faltan 53 centímetros para igualar el récord de 1983 con el río Paraguay en 10,20 metros',
  'La rotura de una barrera inundó el patio común y varias familias del barrio Fachini amanecieron con las cocinas anegadas',
  'Qué hace el Paraná en las curvas donde se inundan Paso de la Patria e Itatí',
  'La vía Puyo-Macas queda sin paso por deslizamientos de tierra',
  'Bolivia registra 13 muertos por la ola de calor en pleno episodio de El Niño',
  'Doce días de combate contra un incendio forestal entre Mérida y Táchira',
  'El gobernador Valdés informó de 2.000 evacuados en Corrientes: qué incluye el viaje de Milei',
  'Por inundaciones Paraguay ordena evacuar un distrito con 7.500 habitantes',
  'Asunción: desvían los camiones de Cateura al Bajo Chaco por el avance del río Paraguay',
  'En Asunción el muelle quedó a oscuras cuando las aguas del río Paraguay pasaron la marca de 9,17 m',
  'Valparaíso despide el 2026 con 36°C: rige una alerta amarilla por calor en los cerros',
  'Em 133 municípios da Bahia a onda de calor deve durar até terça-feira (29) segundo o Inmet',
];
const no = [
  'Cuatro finalistas disputan el premio al mejor DT con Scaloni entre los elegidos',
  'La peña rifa una camiseta de Messi a beneficio de los inundados que pidieron ayuda',
  'El paseo del río Paraná será la sede de la Noche Blanca de Encarnación en 2027',
  'Paseos gratuitos en tranvía: una asociación quiteña reúne ayuda para los damnificados por El Niño',
  'CLORINDA, SEDE DEL ENCUENTRO DE LA CÁMARA DE COMERCIO',
  'Aprehendieron a un sospechoso al hallar una bicicleta robada en el local "Dos Ruedas"',
  'Ana Prueba: "En Formosa los salones están vacíos, falta organizar los turnos"',
  'El Vocero: "Los concejales llaman ‘mesa abierta’ a la reunión, cualquiera puede llevar ideas"',
  '«Para frenar la crecida del río hará falta una batalla descomunal en la costa»',
  'Durante la visita de Milei a Corrientes, la comitiva sobrevoló chacras inundadas y prometió asistencia técnica',
  'El recorrido de Romero Feris por Paso de la Patria incluyó varias calles inundadas',
  'Ante la creciente se reúnen en Corrientes los equipos de Zdero y Milei',
  'Los damnificados reclamaban bombas en la puerta,cuando llegó la delegada defendiendo el reparto de equipos',
  '¿Quién va a ayudar a los damnificados por El Niño si se retira el sector privado? (O)',
  'La feria de Manabí reúne ayuda para damnificados mientras Noboa entrega tractores',
  'Altas temperaturas y deporte al aire libre ponen el foco en cómo cuidar la piel',
  'La creciente del río Paraguay motiva un llamado de la parroquia a la serenidad y la solidaridad',
  'Tras las inundaciones en Paraguay el presidente de Taiwán expresa su solidaridad y anuncia ayuda',
  'Creciente exposición a inundaciones en el litoral español. Cómo afectan los temporales a los puertos del Mediterráneo',
  'Na onda de calor do litoral de SP até a biblioteca virou ponto de encontro por ter ar-condicionado',
  'São Silvestre 2026 prevê duas horas extras de hidratação por causa da onda de calor',
  'Les apuesto que en 🇵🇪 nadie cuenta cuánta gente se está muriendo con esta ola de calor....',
  'Así vota el que ignora los alertas, sin mirar el mapa. En Paraguay perdieron la vida 28 personas durante las inundaciones',
  'Brasil en cifras: salario mínimo de R$ 1.743 y alerta roja por calor en varias capitales',
  'El lunes arrancan las clases de música en los colegios de Formosa',
  'Corte Suprema y caso $LIBRA: los damnificados piden sumar “otra prueba” al expediente',
];
for (const t of yes) assert.ok(useful(t), 'debe entrar: ' + t);
for (const t of no) assert.ok(!useful(t), 'no debe entrar: ' + t);
// Diario de la zona: el título habla de los efectos y el resumen nombra la crecida
assert.ok(useful('Aislamiento en Mojón de Fierro: el agua cortó ambos accesos al puerto', 'Ya se nota en el muelle la crecida del río Paraguay'));
assert.ok(!useful('Aprehendieron a un sospechoso por una bicicleta robada en "Dos Ruedas"', 'Las inundaciones complicaron la búsqueda'));

for (const t of ['Cortaron el Paseo del Puerto porque el agua ya cubre dos cuadras de la avenida del Parque', 'La ruta 11 amaneció sin colectivos, bajo el agua desde ayer', 'Al amanecer el agua cortó ambos accesos al muelle', 'Quedó cortado el tránsito frente al mercado', 'Hay accesos cortados desde la última crecida', 'Hubo cortes de luz y cortaron la avenida del puerto', 'Cortan varias calles para drenar el agua', 'Tras el corte de agua desvían el tránsito en la ruta 11', 'Tras un corte de luz quedó la ruta 11 cortada', 'Reportan un corte de agua en la avenida cortada tras la inundación', 'Reportan un corte de agua en la avenida cerrada tras la inundación', 'Al mediodía habilitaron el puente peatonal']) assert.ok(tagsOf(t).includes('ruta'), t);
for (const t of ['Apagón en el NEA: la ola de calor trajo más cortes de luz al Norte', 'Clorinda anuncia un corte del suministro eléctrico', 'El calor obliga a repetir los cortes programados de energía', 'Formosa tendrá un corte de agua potable', 'Adelantan el corte de agua en la avenida San Martín', 'Avisan de un corte de luz programado en la ruta 11', 'Corte de luz en la ruta 11: dos escuelas siguen cerradas', 'Sigue el corte de energía eléctrica programado en la ruta 11 hasta mañana', 'Persisten los cortes en el suministro eléctrico en calles del casco viejo', 'Anuncian cortes del suministro de agua en las calles del puerto y avenida Colón', 'Vuelven los cortes rotativos de luz en calles del oeste', 'Se extiende el corte total del servicio de agua en el acceso al club', 'Corrientes: el recuento del lunes arroja 2.000 evacuados']) assert.ok(!tagsOf(t).includes('ruta'), t);
assert.deepEqual(regsOf('En Concepción (Chile) las precipitaciones dejaron inundaciones en los patios'), ['concepcion-chile']);
assert.deepEqual(regsOf('Son nueve los muertos por inundaciones en La Paz, Bolivia, según el parte'), ['la-paz-bolivia']);
assert.deepEqual(regsOf('La escala del río marca 6,30 metros en La Paz, Entre Ríos', 'AR'), ['la-paz']);
assert.deepEqual(regsOf('Por la crecida del río Paraguay evacúan Alberdi desde temprano', 'AR'), ['alberdi']);
assert.deepEqual(regsOf('Paso de la Patria e Itatí, con las plazas bajo el agua', 'AR').sort(), ['itati', 'paso-de-la-patria']);
// Pueblos del Paraguay con nombres que también existen en otros países
for (const [t, cc, want] of [
  ...['PY', 'AR', 'UY', 'BR'].flatMap(c => [
    ['Ordenan evacuar Villeta', c, 'villeta'], ['POR LA CRECIDA CIERRAN LOS MUELLES DEL PUERTO DE VILLETA', c, 'villeta'],
    ['Cundinamarca: de madrugada evacúan a varias familias de Villeta', c, ''], ['La creciente dejó 20 damnificados en Villeta, Colombia, según el censo', c, ''],
    ['Por inundaciones evacúan a las familias del mercado en la localidad colombiana de Villeta', c, ''],
    ['Tras las lluvias evacúan a varias familias de Villeta (Cund.)', c, ''],
    ['En Villeta (Cundinamarca) reparten la ayuda de Paraguay', c, ''],
    ['En dos turnos trasladan a los evacuados de Alberdi a Villeta', c, 'alberdi,villeta'],
    ['En Paraguay evacúan por completo el barrio Villeta', c, ''], ['CORTAN LA CALLE VILLETA', c, ''], ['Los evacuados dormirán en el club Villeta', c, ''],
  ]),
  ['Ordenan evacuar Villeta', 'CO', ''], ['De madrugada evacúan a las familias de Villeta y Asunción', 'CO', ''], ['PARAGUAY: TRAS EL CIERRE DEL PUERTO ORDENAN EVACUAR VILLETA', 'CO', 'villeta'],
  ['Evacúan familias en Villeta', undefined, ''], ['En dos turnos trasladan a los evacuados de Alberdi a Villeta', undefined, 'alberdi,villeta'],
  ['Asunción y Villeta comparten una alerta por tormentas', undefined, 'asuncion,villeta'], ['Villeta: el club reparte ayuda desde Formosa', undefined, 'formosa,villeta'],
  ['Al amanecer evacúan a varias familias en Villeta, departamento Central', undefined, 'villeta'], ['Desde el puerto trasladan a las familias de Ñeembucú a Villeta', undefined, 'villeta'],
  ['Hoy evacúan Villeta y parte del barrio Alberdi', undefined, ''], ['Por derrumbes cortan un tramo de la vía entre Villeta y Guaduas', 'AR', ''],
  ['Honda preocupación por la crecida del río entre los comerciantes de Villeta', 'PY', 'villeta'], ['Una moto Honda ganó el concurso de clásicos en Villeta', 'PY', 'villeta'],
  ['En Villeta ya ayudan los rescatistas colombianos', 'PY', 'villeta'], ['SIGUE EL CIERRE DE LA VÍA HONDA–VILLETA', 'PY', ''],
  ...['AR', 'PY'].flatMap(c => [
    ['Cundinamarca: tras las inundaciones evacúan a más familias de Villeta y reparten ayuda desde Paraguay', c, ''],
    ['Por la crecida evacúan familias en Villeta, departamento Central, al amanecer: envían ayuda humanitaria desde Colombia', c, 'villeta'],
  ]),
  ['En Villeta evacúan a las familias del puerto: el club reúne donaciones de Colombia', 'PY', 'villeta'],
  ['En Villeta prestan ayuda los rescatistas de Colombia', 'PY', 'villeta'],
  ['En Pilar y Villeta evacúan a más familias: el puerto recibe donaciones de Colombia', 'AR', 'pilar,villeta'],
  ['Cundinamarca: mientras evacúan a las familias de Pilar y Villeta distribuyen ayuda desde Paraguay', 'AR', ''],
  ['Al anochecer evacúan todo el municipio colombiano de Villeta', 'AR', ''], ['La ciudad colombiana de Villeta registra inundaciones en el casco viejo', 'PY', ''],
  ['EVACÚAN TODA LA POBLACIÓN COLOMBIANA DE VILLETA ANTES DEL ANOCHECER', 'PY', ''], ['Reparten en la Villeta colombiana la ayuda de Paraguay', 'AR', ''],
  ['Por inundaciones evacúan a varias familias en Villeta, Paraguay, al mediodía: esperan ayuda de Colombia', 'PY', 'villeta'],
  ['Tras las inundaciones evacúan a las familias del puerto en Pilar y Villeta: envían ayuda desde Colombia', 'AR', 'pilar,villeta'],
  ['En Villeta evacúan familias al amanecer: el puerto recibe ayuda de Colombia', 'PY', 'villeta'],
  ['Paraguay: hoy evacúan parte de Villeta tras las lluvias en Bogotá', 'AR', 'villeta'],
  ['En Villeta (Cund.) reparten la ayuda de Paraguay', 'PY', ''],
  ['En Villeta, Colombia, reparten la ayuda de Paraguay', 'AR', ''],
  ['De madrugada evacúan a más familias en Pilar y la localidad colombiana de Villeta', 'AR', ''],
  ['Alerta nocturna para Honda y Villeta', 'PY', ''], ['Sigue lloviendo en Honda y ya graniza en Villeta', 'PY', ''], ['Hoy cortan el único paso de Villeta a Honda', 'PY', ''],
  ['SIGUE EL CIERRE DE LA VÍA HONDA–VILLETA', 'UY', ''], ['Sasaima y Villeta registran nuevos derrumbes', 'BR', ''], ['Útica y Villeta reportan inundaciones', 'PY', ''],
  ['Hoy habrá otro cierre vial entre La Vega y Villeta', 'AR', ''], ['Nocaima y Villeta mantienen la alerta', 'UY', ''], ['Cortan un tramo de la vía Bogotá-Villeta', 'PY', ''],
  ['DERRUMBE A LA ALTURA DE VILLETA BLOQUEA LA AUTOPISTA MEDELLÍN', 'AR', ''], ['En Villeta (Cundinamarca) reparten la ayuda de Paraguay', 'CO', ''],
  ['En Pilar y Villeta evacúan a varias familias', 'AR', 'pilar,villeta'], ['Cundinamarca: en Pilar y Villeta evacúan a varias familias', 'AR', ''],
  ['Por la tarde evacúan a varias familias en Concepción y Villeta', 'UY', 'concepcion,villeta'], ['Por la tarde evacúan a varias familias en Concepción y Villeta, Colombia', undefined, ''],
  ['Tucumán: alojan evacuados en Alberdi y reportan derrumbes en Villeta, Colombia', 'AR', ''],
  ['Alojan evacuados en San Pedro (Buenos Aires) y otros en Villeta (Cundinamarca)', 'AR', 'san-pedro'],
  ['Por inundaciones ordenan evacuar Pilar, provincia de Buenos Aires, al amanecer', 'AR', ''], ['Por la crecida del río Luján ordenan evacuar Pilar', 'AR', ''], ['En Pilar evacuaron a 40 familias durante la noche', 'AR', ''], ['Evacúan las naves de la Basílica del Pilar', 'PY', ''],
  ['Por inundaciones en Córdoba ordenan evacuar el barrio Alberdi', 'AR', 'cordoba'], ['Por la crecida en Tucumán evacúan Alberdi', 'AR', ''], ['De madrugada evacúan a los vecinos de Juan Bautista Alberdi', 'AR', ''], ['Formosa registra agua en la avenida Alberdi', 'AR', 'formosa'],
  ['En Resistencia evacuaron a varios vecinos del barrio Asunción', 'AR', 'resistencia'], ['Hoy evacúan a varias familias en Concepción, Tucumán', 'PY', ''], ['En Concepción de la Sierra evacuaron a 40 familias', 'PY', ''],
  ['Ordenan evacuar Pilar', 'PY', 'pilar'], ['Evacúan de noche a varias familias en Pilar, Ñeembucú', 'AR', 'pilar'], ['El río Paraguay sube a la vez en Pilar y Alberdi', 'AR', 'alberdi,pilar'], ['Ordenan evacuar Alberdi', 'AR', 'alberdi'], ['Ordenan evacuar ALBERDI', 'PY', 'alberdi'],
  // El lugar que nombra el título vale más que el país del diario, en cualquier orden y con mayúsculas.
  ...['AR', 'PY', undefined].flatMap(c => [
    ['Buenos Aires: por inundaciones evacúan a varias familias en Pilar', c, 'buenos-aires'], ['Tucumán: por inundaciones evacúan a varias familias en Alberdi', c, ''], ['En Concepción evacúan a más familias tras las inundaciones en Tucumán', c, ''], ['Al mediodía evacúan a varias familias en Concepción del Uruguay', c, 'concepcion-del-uruguay'],
    ['Por inundaciones evacúan a familias del BARRIO ASUNCIÓN de Formosa', c, 'formosa'], ['En Posadas evacúan a las familias de la AVENIDA ENCARNACIÓN', c, 'posadas'], ['Por inundaciones evacúan a familias del BARRIO ALBERDI', c, ''], ['En Paraguay colapsó un pilar del puente nuevo', c, ''],
    ['Por inundaciones el Gobierno paraguayo ordena evacuar Pilar', c, 'pilar'], ['ANTE LA CRECIDA DEL RÍO PARAGUAY EVACÚAN A VARIAS FAMILIAS EN CONCEPCIÓN', c, 'concepcion'], ['Por la crecida del río Paraguay evacúan a varias familias en Pilar y las trasladan al barrio Luján', c, 'pilar'], ['Esta noche evacúan el barrio Alberdi y el casco de Alberdi, en Paraguay', c, 'alberdi'],
    ['Ante la crecida del arroyo Ñeembucú evacúan a más familias en Pilar', c, 'pilar'],
    ['Por inundaciones evacúan a las familias de la Avda. Alberdi de Resistencia', c, 'resistencia'], ['Resistencia: por precaución evacúan a varias familias de la avenida Juan B. Alberdi', c, 'resistencia'], ['Por inundaciones evacúan a más familias en B° Alberdi', c, ''], ['En Bº Alberdi evacúan a más familias', c, ''], ['En Villa Alberdi evacúan a más familias', c, ''], ['Evacúan por turnos los barrios Alberdi y San Martín', c, ''],
    ['Por inundaciones evacúan a varias familias en Pilar y Asunción', c, 'asuncion,pilar'], ['En Concepción y Encarnación evacúan a más familias', c, 'concepcion,encarnacion'], ['Tras las inundaciones evacúan a varias familias en Pilar (PY)', c, 'pilar'], ['En Pilar evacúan a varias familias por inundaciones en la ruta PY04', c, 'pilar'], ['Evacúan parte de Pilar y el barrio Asunción', c, c === 'PY' ? 'pilar' : ''],
    ['Por inundaciones evacúan a varias familias en Alberdi, Tucumán, al amanecer #Paraguay', c, ''], ['Esta noche evacúan Pilar (Buenos Aires), mientras en Paraguay continúan las lluvias', c, 'buenos-aires'], ['Evacúan todo el barrio Inmaculada Concepción', c, ''], ['Tras la crecida del Luján evacúan a más familias en Pilar', c, ''], ['Resistencia y Alberdi, en Paraguay, tienen varias plazas bajo el agua', c, 'alberdi,resistencia'],
  ]),
  ['Frente a Formosa, las brigadas evacúan la ciudad de Alberdi', 'AR', 'alberdi,formosa'], ['Esta noche evacúan varios barrios de Concepción', 'PY', 'concepcion'], ['Evacúan sectores de Asunción y Encarnación', 'AR', 'asuncion,encarnacion'],
]) assert.equal(regsOf(t, cc).sort().join(), want, t);
assert.deepEqual(regsOf('En el Gran Concepción las inundaciones por precipitaciones obligan al cierre de una calzada', 'CL'), ['concepcion-chile']);
assert.deepEqual(regsOf('Sigue alto el caudal del río Paraná'), []);
assert.deepEqual(regsOf('En el Gran Concepción las inundaciones por precipitaciones obligan al cierre de una calzada'), []);
assert.deepEqual(regsOf('En plena crecida del río Paraguay deciden evacuar barrios de Concepción'), ['concepcion']);
assert.equal(tidy('📰 Por inundaciones Paraguay ordena evacuar un distrito con 7.500 habitantes 🔗 2026/12/26/inundaciones-en-un-distrito/ # inundaciones'), 'Por inundaciones Paraguay ordena evacuar un distrito con 7.500 habitantes');
assert.equal(tidy('🖲️ #Noticia #News El saldo de la ola de calor es de 13 muertos #clima #bolivia'), 'El saldo de la ola de calor es de 13 muertos');
const cap = 'https://ssl.smn.gob.ar/feeds/CAP/xml_generados/CAP_2026_Tormenta_Llanura_alertas_1.xml';
assert.deepEqual(smnLinks('<?xml version="1.0"?><rss><channel><item><link>' + cap + '</link></item></channel></rss>'), [cap]);
assert.deepEqual(smnLinks('<!DOCTYPE html><title>RSS CAP SMN</title><a href="' + cap + '" target="_blank">Ver XML CAP</a><a href="' + cap + '">'), [cap]);
assert.throws(() => smnLinks('<html><h1>502 Bad Gateway</h1></html>'));
// Tormentas. Ejemplos inventados con lenguaje de prensa y usos ajenos al tiempo.
for (const t of ['Córdoba capital registró un diluvio con caída de granizo en los patios', 'En la ciudad de Córdoba hubo una fuerte tormenta con granizo y ráfagas de viento', 'La provincia de Córdoba recibió una alerta por tormentas para la siesta', 'Fuerte tormenta azotó Puerto Iguazú: cayeron postes, árboles y carteles del puerto', 'En Gualeguaychú el río se mantiene por encima del nivel de alerta', 'Sigue vigente la alerta meteorológica para el norte de Corrientes']) assert.ok(useful(t), 'debe entrar: ' + t);
for (const t of ['El Ministerio de Trabajo abre consultas sobre la suspensión temporal de contratos', 'Ocho clubes en el ojo de la tormenta: discuten quién paga la transmisión de TV', 'El presupuesto abre otra tormenta política en el recinto', 'Unos 200 operarios sin turno por el cierre temporal de la planta', 'El cambio de horario recibe una lluvia de críticas', 'Volcán en observación: sigue vigente el nivel de alerta amarilla', 'Qué arbustos soportan el viento del mar en un balcón', 'Las casas inundadas del afiche eran una imagen de IA']) assert.ok(!useful(t), 'no debe entrar: ' + t);
assert.deepEqual(regsOf('Iguazú: reabren el mercado tras la tormenta', 'AR'), ['puerto-iguazu']);
assert.deepEqual(regsOf('El río Iguazú crece frente a Foz do Iguazú y activan la alerta', 'AR'), []);
assert.deepEqual(regsOf('FOZ DO IGUAZÚ: ordenan evacuar a los vecinos del muelle', 'AR'), []);
assert.deepEqual(regsOf('Evacúan a varias familias del mercado en Rosario de Lerma, Salta', 'AR'), ['salta']);
assert.deepEqual(regsOf('En Rosario se inundó otra cuadra de la avenida Corrientes', 'AR'), ['rosario']);
assert.deepEqual(regsOf('Los evacuados rezan el rosario en la plaza', 'AR'), []);
assert.deepEqual(regsOf('Salta el alerta al confirmarse la crecida', 'AR'), []);
assert.deepEqual(regsOf('Evacúan todo el barrio Córdoba', 'AR'), []);
for (const t of ['En Córdoba granizó justo antes del partido', 'Rosario registra voladura de techos en galpones', 'Anuncian la suspensión temporal de clases ante la alerta por tormentas']) assert.ok(useful(t), 'debe entrar: ' + t);
for (const t of ['En el norte del Chaco evacúan a varias familias', 'Al anochecer evacúan a varias familias en MENDOZA', 'Foz do Iguazú: las brigadas ordenan evacuar el mercado', 'En Tucuman evacuan a varias familias']) for (const z of ['cordoba', 'posadas']) assert.deepEqual(porOmision(t, [z]), [], t);
assert.deepEqual(porOmision('La crecida del Uruguay preocupa a los clubes', ['concordia']), ['concordia']);
// La zona del diario vale solo si el título no habla de otra parte.
assert.deepEqual(porOmision('Por el temporal evacuaron a 200 personas en Mendoza', ['formosa']), []);
assert.deepEqual(porOmision('Todavía preocupa la crecida del río Paraguay', ['formosa']), ['formosa']);
assert.deepEqual(porOmision('En la avenida Chaco cayeron varios árboles', ['formosa']), ['formosa']);
assert.deepEqual(porOmision('Crecida en Entre Ríos y Santa Fe: el nivel de evacuación quedó atrás en siete puertos', ['parana']), ['parana']);
assert.deepEqual(porOmision('Cualquier título', undefined), []);
// Todas las zonas por omisión existen y ningún medio se repite.
assert.ok(FEEDS2.flat().every(f => !f.def || f.def.every(x => BY_SLUG[x]?.cc === f.cc)));
assert.equal(new Set(FEEDS2.flat().map(f => f.n)).size, 36);
const costa = [
  ['Diamante FM', 'https://diamantefm.com.ar/feed/', 'diamante'], ['Ramallo Noticias', 'https://www.ramallonoticias.com.ar/feed/', 'ramallo'],
  ['El Debate (Zárate)', 'https://www.eldebate.com.ar/feed/', 'zarate'], ['Zona Norte Diario', 'https://www.zonanortediario.com.ar/feed/', 'tigre'],
  ['InfoBAN', 'https://www.infoban.com.ar/feed/', 'tigre']
];
for (const [n, u, slug] of costa) {
  const f = FEEDS2.flat().find(f => f.n === n);
  assert.deepEqual([f.u, f.cc, f.def, f.sup], [u, 'AR', [slug], 1]);
}
for (const grupo of FEEDS2.slice(15)) assert.ok(grupo.reduce((n, f) => n + (f.bytes ?? 200000), 0) <= 200000);
const nuevos = ['El Territorio', 'APF Digital', 'El Litoral (Corrientes)', 'Chaco Día por Día', 'Conclusión', 'ADN Digital', 'Itapúa Noticias'];
assert.deepEqual(nuevos.map(n => FEEDS2.flat().find(f => f.n === n)).map(f => [f.cc, f.def?.[0], f.sup]), [
  ['AR', 'posadas', 1], ['AR', 'parana', 1], ['AR', 'corrientes', 1], ['AR', 'resistencia', 1], ['AR', 'rosario', 1], ['PY', undefined, undefined], ['PY', 'encarnacion', 1]
]);
assert.ok(FEEDS2.every(l => l.filter(f => f.u.endsWith('/rss/noticias')).length <= 1));
console.log(`noticias: ${yes.length + no.length + 2} títulos y lugares, bien`);

import { dec, emptyState, run, due, rotation, FEEDS2, porOmision } from '../src/collect.js';
import { BY_SLUG } from '../config/regions.js';
// Este bloque de diez minutos arranca en la primera tanda de news2.
const now = () => new Date('2026-12-28T13:30:00Z'), at = now().toISOString();
const mock = fn => ({ now, fetch: async u => ({ ok: true, text: () => fn(u), json: () => fn(u) }) });
// Una fecha para cada tanda, en el orden de FEEDS2.
const turnos = []; for (const d of rotation('news2', new Date('2026-12-30T12:49:00Z'))) turnos[(Math.floor(d / 6e5) * 4 + [3, 4, 8, 9].indexOf(d.getUTCMinutes() % 10)) % FEEDS2.length] = d;
const fecha = 'Wed, 30 Dec 2026 08:22:00 GMT-03:00';
const nota = (t, i = 0, d = fecha, resumen = '') => '<item><title>' + t + '</title><link>https://a.org/' + i + '</link><pubDate>' + d + '</pubDate><description>' + resumen + '</description></item>';
async function diario(n, items, vistos = {}, state = emptyState()) {
  const i = FEEDS2.findIndex(l => l.some(f => f.n === n)), medio = FEEDS2[i].find(f => f.n === n);
  await run('news2', { now: () => turnos[i], fetch: async u => new Response(u === medio.u ? '<rss>' + items + '</rss>' : '<rss/>') }, state, vistos);
  assert.deepEqual(state.errors, {}); assert.deepEqual(state.down, {});
  return state.news;
}
// El diario puede suplir la provincia, pero nunca convierte una calle, un apellido o un santo en una localidad.
for (const [t, zona, esperada = ''] of [
  ['Temporal en Corrientes: en Esquina evacuaron a 20 personas del club', null, 'esquina'],
  ['ESQUINA: ANTE LA CRECIDA ORDENAN EVACUAR EL PUERTO', 'corrientes', 'esquina'],
  ['La esquina de San Martín y Belgrano se inundó de madrugada', 'corrientes'],
  ['EVACÚAN UN LOCAL EN LA ESQUINA DE SAN MARTÍN Y SARMIENTO', 'corrientes'],
  ['Esquina de Mitre y Rivadavia con los cordones bajo el agua', 'corrientes'],
  ['Ordenan evacuar el mercado en Diamante, Entre Ríos', null, 'diamante'],
  ['Punta Diamante registra nuevas inundaciones', 'parana'], ['Evacúan la sede del Club Atlético Diamante', 'diamante'],
  ['Subastan un Diamante rescatado de las casas inundadas', 'parana'], ['Evacúan Los Diamantes', 'diamante'],
  ['San Nicolás de los Arroyos: el parte indica evacuación inmediata', null, 'san-nicolas'],
  ['Evacúan el mercado en San Nicolás (provincia de Buenos Aires)', null, 'san-nicolas'],
  ['Ordenan evacuar parte del barrio San Nicolás', 'ramallo'], ['Evacúan el salón de la parroquia San Nicolás', 'ramallo'],
  ['Los evacuados se reúnen a rezar a la Virgen del Rosario de San Nicolás', 'ramallo'],
  ['La llegada de San Nicolás con regalos de Navidad alegra a los evacuados', 'tigre'],
  ['Al mediodía evacúan a varias familias en San Nicolás, Córdoba', 'ramallo', 'cordoba'],
  ['San Nicolás: reportan inundaciones en Chile', 'ramallo'], ['La calle San Nicolás se inundó en minutos', 'ramallo'],
  ['Evacúan la feria en San Pedro, Buenos Aires', null, 'san-pedro'],
  ['Ante la crecida ordenan evacuar San Pedro', null], ['Abren un salón para evacuados en San Pedro (Misiones)', 'tigre'],
  ['SAN PEDRO: NUEVO PARTE DE INUNDACIONES EN JUJUY', 'ramallo'], ['San Pedro de Jujuy recibe una alerta por tormentas', 'ramallo'],
  ['El departamento de San Pedro registra inundaciones', 'ramallo'], ['San Pedro: alojan a los evacuados por el río Paraguay', 'tigre'],
  ['San Pedro del Ycuamandiyú reporta inundaciones', 'zarate'], ['Abren un comedor para evacuados en San Pedro de Atacama', 'tigre'],
  ['San Pedro Sula: al amanecer ordenan evacuar', 'ramallo'], ['Al cierre evacúan la basílica de San Pedro', 'tigre'],
  ['En la plaza piden a San Pedro una tregua en la lluvia', 'ramallo'], ['Hoy evacúan a varios vecinos de la avenida San Pedro', 'ramallo'],
  ['Villa Ramallo registra nuevas inundaciones', null, 'ramallo'], ['La intendenta Ana Prueba Ramallo detalla los turnos de la evacuación', 'ramallo'],
  ['Ana Prueba Zárate organiza turnos para los evacuados', 'zarate'], ['Ana Prueba Zárate: ya alojamos a 20 evacuados', 'zarate'],
  ['Ordenan evacuar el mercado en Zárate, Buenos Aires', null, 'zarate'],
  ['ZARATE: RIGE UNA ALERTA POR LA CRECIDA DEL PARANÁ DE LAS PALMAS', null, 'zarate'],
  ['Sudestada en Tigre', null, 'tigre'], ['Tigre: renuevan la alerta ante la crecida del río Luján', null, 'tigre'],
  ['El Delta de Tigre vuelve a registrar inundaciones', null, 'tigre'], ['Evacúan El Tigre', 'tigre'],
  ['En Uruguay evacúan parte del Delta del Tigre', 'tigre'], ['Un Tigre salió a salvo de la inundación', 'tigre'],
  ['Bajo la lluvia Tigre venció al puntero del torneo', 'tigre'], ['Evacúan una tribuna del estadio de Tigre', 'tigre'],
  ['Evacúan un mercado en la ciudad de Buenos Aires', null, 'buenos-aires'],
  ['La provincia de Buenos Aires recibe otra alerta por tormentas', null]
]) assert.equal(regsOf(t, 'AR', zona ? [zona] : undefined).join(), esperada, t);
assert.deepEqual(regsOf('San Pedro: por inundaciones ordenan evacuar el muelle', 'PY'), []);

const sudestada = 'Alerta por sudestada en Zona Norte: para Año Nuevo prevén un río de más de tres metros';
for (const t of [sudestada, 'Sudestada en Tigre', 'Nuevo aviso por crecidas del Servicio de Hidrografía Naval',
  'Sigue el aviso por crecida del Río de la Plata', 'La escala del río Luján ya marca tres metros', 'El Río de la Plata se mantiene en el nivel de alerta']) {
  assert.ok(useful(t), t); assert.ok(tagsOf(t).includes('nivel'), t);
}
for (const t of ['Una torre de 100 metros corona la basílica de Luján', 'En el último acto Ana Prueba Luján subió a cantar', 'Tras varios días de búsqueda en el río Luján, hallaron el cuerpo de una persona que cayó del muelle']) assert.ok(!useful(t), t);
for (const rio of ['Río de la Plata', 'río Luján', 'Paraná de las Palmas']) {
  assert.deepEqual(porOmision('Alerta por crecida del ' + rio, ['formosa']), []);
  assert.deepEqual(porOmision('Alerta por crecida del ' + rio, ['tigre']), ['tigre']);
}
const ba = ['san-nicolas', 'ramallo', 'san-pedro', 'zarate', 'tigre', 'buenos-aires'];
const delta = 'La sudestada dejó a varios isleños a la espera de rescate en el Delta del Tigre';
assert.deepEqual(regsOf(delta, 'UY'), []);
for (const lugar of ['Uruguay', 'San José', 'Ciudad del Plata', 'río Santa Lucía']) {
  const t = delta + ' en ' + lugar;
  for (const medio of ['InfoBAN', 'Clarín']) assert.deepEqual((await diario(medio, nota(t))).map(x => x.regs), [[]], t);
}
// Un apellido puede bastar para dudar de la zona por omisión, nunca para borrar el lugar del título.
for (const nombre of ['Lima', 'Campana', 'Moreno', 'Merlo', 'Pilar', 'Quilmes', 'la campana de donaciones']) {
  const t = 'Tigre: ante la sudestada el club solicita ayuda a ' + nombre;
  assert.deepEqual((await diario('InfoBAN', nota(t))).map(x => [x.regs, x.na]), [[['tigre'], undefined]], t);
}
for (const t of ['Crecida del Paraná: habilitan camas para evacuados en San Pedro, Misiones', 'Sigue la alerta en San Pedro (Jujuy) por el Paraná',
  'Por la crecida del Paraná evacúan San Pedro, Paraguay, al amanecer', 'Alojan a los evacuados en Diamante y Paraná, Brasil',
  'Crecida del Paraná: de madrugada evacúan la basílica de San Pedro', 'Crecida del Paraná: en el centro se inundó la esquina de Mitre y Belgrano',
  'Registran inundaciones en San Pedro y parte de la calle Ramallo', 'Otra noche de sudestada en Buenos Aires province']) assert.deepEqual(regsOf(t, 'AR'), [], t);
for (const [medio, t, regs, na] of [
  ['Clarín', 'Crecida del Paraná: al alba evacúan a más familias en San Nicolás, Ramallo y San Pedro', ['san-nicolas', 'ramallo', 'san-pedro']],
  ['Clarín', 'Hay muelles sin uso por la crecida del Paraná en Rosario, San Nicolás y Ramallo', ['rosario', 'san-nicolas', 'ramallo']],
  ['Clarín', 'Tras la crecida del Paraná alojan a los evacuados en Diamante, Victoria y Rosario', ['diamante', 'rosario']],
  ['Clarín', 'En Diamante y La Paz el Paraná pasó el nivel de evacuación', ['diamante']],
  ['Clarín', 'Crecida: preparan camas para evacuados en Goya y Esquina', ['goya', 'esquina']],
  ['Clarín', 'POR LA CRECIDA DEL PARANÁ RECIBEN EVACUADOS EN SAN PEDRO', ['san-pedro']],
  ['Clarín', 'En Paraná y Diamante alojaron a los evacuados', ['parana', 'diamante']],
  ['Clarín', 'En Diamante y Paraná alojaron a los evacuados', ['parana', 'diamante']],
  ['Clarín', 'En San Pedro y San Nicolás alojaron a los evacuados', ['san-nicolas', 'san-pedro']],
  ['Rosario3', 'Crecida del Paraná: mantienen a San Nicolás en alerta', ['san-nicolas']],
  ['Clarín', 'Sudestada: comparten la alerta la Ciudad de Buenos Aires y la provincia de Buenos Aires', ['buenos-aires']],
  ['Clarín', 'La sudestada afecta tanto a Buenos Aires province como a la ciudad de Buenos Aires', ['buenos-aires']],
  ['InfoBAN', delta, ['tigre']], ['Clarín', delta, ['tigre']],
  ['Diamante FM', 'Dos familias autoevacuadas en Diamante mientras el Paraná permanece en nivel de evacuación', ['diamante']],
  ['Diamante FM', 'Alerta naranja por tormentas en Diamante, también alcanza a otros nueve departamentos', ['diamante']],
  ['Ramallo Noticias', 'En Ramallo el río Paraná marca 3,54 metros y aún está por encima del nivel de alerta', ['ramallo']],
  ['Ramallo Noticias', 'Al amanecer evacúan a varias familias en San Pedro', ['san-pedro']],
  ['El Debate (Zárate)', 'SAN NICOLAS: AL MEDIODÍA ORDENAN EVACUAR', ['san-nicolas']],
  ['InfoBAN', 'Ordenan evacuar en Tigre', ['tigre']], ['Zona Norte Diario', sudestada, ['tigre'], 1],
  ['Clarín', 'El Niño en Santa Fe: ya movieron el 95% del ganado isleño y registran 723 evacuados', ['santa-fe']],
  ['InfoBAN', 'La provincia de Buenos Aires recibe otra alerta por tormentas', ba, 1],
  ['Clarín', 'Ordenan evacuar varios predios en la provincia de Buenos Aires', []],
  ['InfoBAN', 'Ordenan evacuar varios predios en la provincia de Buenos Aires', ba, 1],
  ['InfoBAN', 'Ordenan evacuar el mercado en San Pedro del Ycuamandiyú', [], 1]
]) assert.deepEqual((await diario(medio, nota(t))).map(x => [x.regs, x.na]), [[regs, na]], t);
// Una nota detrás del límite de su diario no se procesa aunque entre en 200 kB.
assert.deepEqual(await diario('Diamante FM', ' '.repeat(30000) + nota('Crecida en Diamante')), []);
for (const medio of ['Zona Norte Diario', 'InfoBAN', 'El Debate (Zárate)', 'Ramallo Noticias']) {
  for (const sitio of ['Pilar', 'San Miguel', 'José C. Paz', 'Malvinas Argentinas', 'Morón', 'La Plata', 'la ciudad de La Plata', 'Mar del Plata', 'Luján']) {
    const [x] = await diario(medio, nota('Ordenan evacuar en ' + sitio, 0, fecha, 'La ayuda sale del cuartel de bomberos de Tigre'));
    assert.deepEqual(x.regs, [], medio + ' ' + sitio);
  }
}
for (const [medio, slug, sitios] of [
  ['Zona Norte Diario', 'tigre', ['San Fernando', 'San Isidro', 'Escobar', 'Vicente López', 'el Delta']],
  ['El Debate (Zárate)', 'zarate', ['Campana', 'Baradero', 'Lima']], ['Ramallo Noticias', 'ramallo', ['Villa Constitución']]
]) for (const sitio of sitios) assert.deepEqual((await diario(medio, nota('Evacúan en ' + sitio))).map(x => [x.regs, x.na]), [[[slug], 1]], sitio);
// Rosario3 publica con el huso local dentro de CDATA.
for (const d of [fecha, ' ' + fecha + ' ', '<![CDATA[' + fecha + ']]>', '  <![CDATA[ ' + fecha + ' ]]>' + '\n', '<![CDATA[ayer]]>', '<![CDATA[2026-12-01]]>']) {
  const notas = await diario('Rosario3', nota('El puerto de Rosario registra una fuerte tormenta', 1, d));
  assert.deepEqual(notas.map(x => x.at), d.includes(fecha) ? ['2026-12-30T11:22:00.000Z'] : []);
}
// Las listas largas vienen de más reciente a más antigua: 40 nuevas por lectura, el resto en la siguiente, y lo que quedó fuera del corte no se marca como leído.
for (const n of ['El Territorio', 'APF Digital']) {
  const vistos = {}, items = Array.from({ length: 200 }, (_, i) => nota([0, 39, 40, 199].includes(i) ? 'Alerta por tormentas ' + i : 'Local', i, new Date(Date.parse(fecha) - i * 6e4).toUTCString(), 'a'.repeat(1650)));
  const notas = await diario(n, items.join(''), vistos);
  assert.deepEqual(notas.map(x => x.u), ['https://a.org/0', 'https://a.org/39']);
  assert.equal(vistos[n].ids.length, 40);
  assert.deepEqual((await diario(n, items.join(''), vistos)).map(x => x.u), ['https://a.org/40']);
  await diario(n, items.join(''), vistos);
  let bytes = 5, completas = 0;
  for (const item of items) if ((bytes += Buffer.byteLength(item)) <= 200000) completas++;
  assert.ok(completas > 100 && completas < 128);
  assert.equal(vistos[n].ids.length, completas);
  assert.deepEqual(await diario(n, items.join(''), vistos), []);
}
// Al cambiar las reglas, lo ya visto no avisa de nuevo aunque se lea recién en la segunda vuelta.
{
  const vistos = {}, items = Array.from({ length: 50 }, (_, i) => nota('Local ' + i, i)).join('');
  await diario('Rosario3', items, vistos); await diario('Rosario3', items, vistos); assert.equal(vistos.Rosario3.ids.length, 50); assert.equal(vistos.Rosario3.a, undefined);
  vistos.Rosario3.v--;
  const otra = Array.from({ length: 50 }, (_, i) => nota(i === 45 ? 'Por la crecida ordenan evacuar en Rosario' : 'Local ' + i, i)).join('');
  assert.deepEqual(await diario('Rosario3', otra, vistos), []); assert.equal(vistos.Rosario3.a.length, 50);
  assert.deepEqual((await diario('Rosario3', otra, vistos)).map(x => [x.regs, x.na]), [[['rosario'], 1]]); assert.equal(vistos.Rosario3.a, undefined);
}
// Dónde pasa: el lugar que encabeza o que va con su provincia, no el que se nombra de paso.
for (const [medio, t, regs, resumen] of [
  ['El Litoral (Corrientes)', 'Goya: tras las lluvias en Salta ordenan evacuar el barrio del puerto', ['goya']], ['El Litoral (Corrientes)', 'Ante la crecida ordenan evacuar Goya, Corrientes, esta noche', ['goya']], ['El Litoral (Corrientes)', 'Goya: por la tarde evacúan a varias familias procedentes de Chaco', ['goya']],
  ['Chaco Día por Día', 'En simultáneo evacúan a varias familias en Resistencia, Corrientes y Formosa', ['corrientes', 'formosa', 'resistencia']],
  ['El Litoral (Corrientes)', 'La Provincia ordena evacuar el mercado', ['goya'], 'El operativo empieza en Goya'], ['El Litoral (Corrientes)', 'Ordenan evacuar varios predios en la provincia de Corrientes', ['goya'], 'Los primeros turnos serán en Goya'], ['Clarín', 'Ordenan evacuar un predio en Bella Vista, Buenos Aires', ['buenos-aires']],
  ['ADN Digital', 'Asunción: al cierre del puerto ordenan evacuar en Asunción y Concepción', ['asuncion', 'concepcion']], ['El Litoral (Corrientes)', 'Goya: de madrugada ordenan evacuar en Goya y Corrientes', ['corrientes', 'goya']], ['Sin Mordaza', 'San Javier: tras las lluvias en Corrientes ordenan evacuar el muelle', ['san-javier']],
  ['El Litoral (Corrientes)', 'GOYA: tras las lluvias en Salta evacúan todo un barrio', ['goya']], ['APF Digital', 'Paraná, Entre Ríos: al anochecer ordenan evacuar el puerto', ['parana']], ['Itapúa Noticias', 'Encarnación: el municipio evacuó a varias familias del mercado', ['encarnacion']], ['Chaco Día por Día', 'Ante la crecida del Paraná en Resistencia evacúan a varias familias', ['resistencia']], ['Chaco Día por Día', 'Isla del Cerrito: piden a los vecinos del muelle que evacúen', ['isla-del-cerrito']],
  ['APF Digital', 'Corrientes: según el relevamiento en Paso de la Patria el 85% está bajo el agua', ['corrientes', 'paso-de-la-patria']], ['El Litoral (Corrientes)', 'Ante la crecida la Provincia ordena evacuar el barrio 25 de Mayo', ['goya'], 'Defensa Civil de Goya explicó el operativo']
]) {
  const [x] = await diario(medio, nota(t, 0, fecha, resumen));
  assert.deepEqual([[...x.regs].sort(), x.na], [regs, undefined], t); assert.ok(urgent(t), t);
}
// El resumen habla de otra provincia: vale si la nombra; si no, la nota queda en la ciudad del diario, sin aviso.
{
  const norte = async (t, resumen) => { const s = emptyState(); await run('news', { now: () => new Date('2026-12-30T12:07:00Z'), fetch: async u => new Response(u.includes('diarionorte') ? '<rss>' + nota(t, 0, fecha, resumen) + '</rss>' : '[]') }, s); return s.news.map(x => [x.regs, x.na]); };
  assert.deepEqual(await norte('Ante la crecida ordenan evacuar el muelle', 'El primer turno es en Goya, Corrientes'), [[['goya'], undefined]]);
  assert.deepEqual(await norte('El vicegobernador dio detalles de la asistencia durante la crecida', 'El operativo incluye las defensas de Formosa'), [[['formosa'], undefined]]);
  assert.deepEqual(await norte('Ante la crecida ordenan evacuar el muelle', 'El primer turno es en Bella Vista'), [[['resistencia'], 1]]);
}
// El nombre alcanza solo en un medio de la provincia y si es una localidad.
for (const [medio, t, slug] of [
  ['Sin Mordaza', 'San Javier obtuvo un préstamo nacional para la obra de defensa costera', 'san-javier'],
  ['Conclusión', 'SAN JAVIER: ANTE LA CRECIDA ORDENAN EVACUAR EL PUERTO', 'san-javier'],
  ['APF Digital', 'Por la crecida ordenan evacuar en La Paz', 'la-paz'],
  ['APF Digital', 'Colón: ante la crecida del río Uruguay deciden evacuar el muelle', 'colon'],
  ['7Páginas', 'Tras el temporal evacúan a varias familias en Victoria', 'victoria'],
  ['El Litoral (Corrientes)', 'Ordenan evacuar en Itati', 'itati'],
  ['Chaco Día por Día', 'Sigue la alerta por tormentas en Isla del Cerrito', 'isla-del-cerrito'],
  ['El Territorio', 'Anoche el temporal golpeó de lleno a Puerto Iguazu', 'puerto-iguazu'],
  ['Itapúa Noticias', 'El mercado de Encarnación registra inundaciones', 'encarnacion']
]) assert.deepEqual((await diario(medio, nota(t))).map(x => [x.regs, x.na]), [[[slug], undefined]], t);
for (const [medio, lugar, slug] of [
  ['El Territorio', 'San Javier', 'san-javier'], ['Sin Mordaza', 'San Javier, Misiones', 'san-javier'], ['Sin Mordaza', 'el barrio San Javier', 'san-javier'],
  ['APF Digital', 'La Paz, Bolivia', 'la-paz'], ['APF Digital', 'la paz', 'la-paz'], ['APF Digital', 'la avenida La Paz', 'la-paz'],
  ['APF Digital', 'la victoria de los vecinos', 'victoria'], ['APF Digital', 'Victoria Prueba', 'victoria'], ['APF Digital', 'VICTORIA PRUEBA', 'victoria'], ['APF Digital', 'victoria', 'victoria'],
  ['APF Digital', 'el Teatro Colón', 'colon'], ['APF Digital', 'Cristóbal Colón', 'colon'], ['APF Digital', 'la calle Colón', 'colon'],
  ['El Litoral (Corrientes)', 'Bella Vista, Buenos Aires', 'bella-vista'], ['Chaco Día por Día', 'el barrio Las Palmas', 'las-palmas'],
  ['El Territorio', 'Foz do Iguazú', 'puerto-iguazu'], ['El Territorio', 'la avenida Iguazú', 'puerto-iguazu'], ['ADN Digital', 'San Javier', 'san-javier']
]) {
  const [x] = await diario(medio, nota('Ordenan evacuar en ' + lugar + ' por la crecida'));
  assert.ok(!x.regs.includes(slug), lugar);
}
// Ni la recupera por el resumen cuando el título nombra al Paraguay solo como origen de la ayuda.
{
  const state = emptyState(), t = 'Cundinamarca: tras las inundaciones evacúan a más familias en Villeta y llega ayuda desde Paraguay';
  await run('news', mock(u => u.includes('elcomercial') ? '<rss><item><link>https://a.org/9</link><pubDate>' + at + '</pubDate><title>' + t + '</title><description>En Villeta el desborde del río dejó bajo agua el mercado del puerto</description></item></rss>' : '<rss/>'), state);
  assert.deepEqual(state.news.map(x => x.regs), [[]], t);
}
// La Villeta colombiana tampoco toma la zona por omisión de El Comercial.
for (const t of [
  'Por inundaciones evacúan a varias familias en Villeta (Cund.)',
  'Por inundaciones evacúan a las familias del mercado en la localidad colombiana de Villeta',
  'Por inundaciones evacúan a varias familias en Villeta (Cundinamarca)',
]) {
  const state = emptyState();
  await run('news', mock(u => u.includes('elcomercial') ? '<rss>' + nota(t, 0, at) + '</rss>' : '<rss/>'), state);
  assert.deepEqual(state.news.map(x => x.regs), [[]], t);
}
// Nombrar al país vecino no le quita la noticia a la ciudad.
{
  const state = emptyState();
  await run('news', mock(u => u.includes('elcomercial') ? '<rss>' + nota('Clorinda: aún está inundado el paso internacional que lleva a Paraguay', 0, at) + '</rss>' : '<rss/>'), state);
  assert.deepEqual(state.news.map(x => [x.regs, x.na]), [[['clorinda'], undefined]]);
}
// Una capital homónima conserva los avisos locales, incluso si también se menciona una alerta.
const fachini = 'En Formosa se rompió la defensa que protege al barrio Fachini';
for (const t of [fachini, 'Ordenan evacuar Formosa', 'Por la crecida activó su plan de emergencia Aguas de Formosa', 'Los inundados tendrán un espacio en la Cámara de Industria y Comercio de Formosa']) {
  const state = emptyState();
  await run('news', mock(u => u.includes('elcomercial') ? '<rss>' + nota(t, 0, at) + '</rss>' : '<rss/>'), state);
  assert.deepEqual(state.news.map(x => [x.by, x.regs, x.na]), [['El Comercial', ['formosa'], undefined]], t);
  if (t === fachini) {
    assert.equal(urgent(t).topic, 'defensa');
    assert.deepEqual(changes({ checked: { news: at } }, state, +now()).list.map(x => [x.regs, x.pri]), [[['formosa'], 3]]);
  }
}
const corrientes = ['ituzaingo', 'itati', 'paso-de-la-patria', 'corrientes', 'bella-vista', 'goya', 'esquina'];
for (const [t, regs, na, resumen] of [
  ['Corrientes: de madrugada evacúan a más familias del barrio Quilmes', ['corrientes']],
  ['Alerta por tormentas en Corrientes: esta noche ordenan evacuar todo el barrio Quilmes', ['corrientes']],
  ['El parte provincial detalla el curso de la crecida en Corrientes', ['corrientes']],
  ['Sigue vigente la alerta meteorológica para el norte de Corrientes', corrientes, 1],
  ['Corrientes recibe otra alerta por tormentas', corrientes, 1],
  ['Según el Inta Corrientes el agua ocupa el 31,4 % de la provincia', corrientes, 1, 'Avanza la crecida del río Paraná'],
  ['El interior de Corrientes registra nuevas inundaciones', corrientes, 1],
  ['Hay tres municipios de Corrientes con inundaciones', corrientes, 1]
]) assert.deepEqual((await diario('El Litoral (Corrientes)', nota(t, 0, fecha, resumen))).map(x => [x.regs, x.na]), [[regs, na]], t);
assert.deepEqual((await diario('Informate Salta', nota('Salta sigue bajo alerta amarilla por tormentas fuertes'))).map(x => [x.regs, x.na]), [[['salta'], 1]]);
{
  const t = 'En Corpus el río Paraná bajó más de 30 centímetros, aunque todavía hay tres pasos fronterizos cerrados';
  const notas = await diario('El Territorio', nota(t, 0, fecha, 'Aún no se puede cruzar por el paso a Bella Vista'));
  assert.deepEqual(notas.map(x => [x.regs, x.na]), [[['posadas'], 1]]);
  assert.deepEqual((await diario('El Territorio', nota(t, 0, fecha, 'Verifican los pasos de Bella Vista y Puerto Iguazú')))[0].regs, ['puerto-iguazu']);
}
const er = ['la-paz', 'parana', 'diamante', 'victoria', 'concordia', 'colon', 'concepcion-del-uruguay', 'gualeguaychu'];
for (const [t, regs] of [
  ['Rige una alerta naranja por tormentas en Entre Ríos', er], ['En buena parte de la provincia rigen alertas amarillas y naranjas por tormentas', er],
  ['Crecida en Entre Ríos: siete estaciones miden valores por encima del nivel de evacuación', er], ['Ordenan evacuar varios predios en toda la provincia', er],
  ['La región recibe otra alerta por tormentas', ['parana']], ['La avenida Entre Ríos se inundó de madrugada', ['parana']], ['La provincia de Mendoza reporta inundaciones', []]
]) assert.deepEqual((await diario('APF Digital', nota(t))).map(x => [x.regs, x.na]), [[regs, 1]], t);
assert.deepEqual((await diario('APF Digital', nota('Emiten otra alerta por tormentas para Colón, Entre Ríos')))[0].regs, ['colon']);
assert.deepEqual((await diario('APF Digital', nota('Entre Ríos afronta una nueva crecida', 0, fecha, 'En Concordia vuelve a subir el río')))[0].regs, er);
assert.deepEqual((await diario('Sin Mordaza', nota('La provincia de Santa Fe recibe otra alerta por tormentas'))).map(x => [x.regs, x.na]), [[['reconquista', 'san-javier', 'santa-fe', 'rosario'], 1]]);
assert.deepEqual((await diario('Sin Mordaza', nota('La ciudad de Santa Fe recibe otra alerta por tormentas')))[0].regs, ['santa-fe']);
assert.deepEqual((await diario('Chaco Día por Día', nota('Crecida en Chaco')))[0].regs, ['puerto-bermejo', 'las-palmas', 'isla-del-cerrito', 'resistencia']);
assert.deepEqual((await diario('El Territorio', nota('El departamento Iguazú registra nuevas inundaciones')))[0].regs, ['posadas']);
assert.deepEqual((await diario('APF Digital', nota('En Concepción del Uruguay evacúan familias del casco viejo')))[0].regs, ['concepcion-del-uruguay']);
{
  const state = emptyState();
  await run('news', { now: () => new Date('2026-12-30T12:07:00Z'), fetch: async u => new Response(u.includes('diarionorte') ? '<rss>' + nota('Ante la crecida ordenan evacuar en Chaco') + '</rss>' : '[]') }, state);
  assert.deepEqual(state.news.map(x => [x.regs, x.na]), [[['puerto-bermejo', 'las-palmas', 'isla-del-cerrito', 'resistencia'], 1]]);
}
// Fuera de las 100 nacionales, una nota provincial ocupa un lugar en cada zona y se guarda una sola vez.
{
  const s = emptyState();
  s.news = Array.from({ length: 100 }, (_, i) => ({ u: 'https://a.org/c' + i, at: '2026-12-30T12:00:00.000Z', cc: 'AR', regs: ['cordoba'], t: 'Granizo ' + i }));
  const items = Array.from({ length: 12 }, (_, i) => nota('Crecida en Entre Ríos ' + i, i, fecha, 'x'.repeat(1000))).join('');
  const notas = (await diario('APF Digital', items, {}, s)).filter(x => x.by === 'APF Digital');
  assert.equal(notas.length, 10);
  for (const x of notas) {
    assert.deepEqual(x.regs, er);
    assert.ok(Buffer.byteLength(JSON.stringify(x)) < 400);
  }
}
// Un temporal en una provincia no borra las noticias de las demás.
{
  const st = emptyState(), rio = i => new Date(+now() - 48 * 36e5 - i * 6e4).toISOString(), hoy = i => new Date(+now() - i * 6e4).toISOString();
  st.news = [...Array(120).keys()].map(i => ({ t: 'Temporal en Córdoba ' + (1000 + i), u: 'https://a.org/c' + i, at: hoy(i), by: 'x', cc: 'AR', regs: ['cordoba'], tags: [] })).concat([...Array(20).keys()].map(i => ({ t: 'Crecida en Formosa ' + (2000 + i), u: 'https://a.org/f' + i, at: rio(i), by: 'y', cc: 'AR', regs: ['formosa'], tags: [] })));
  const io = mock(() => '<rss><item><title>Inundaciones en Formosa</title><link>https://a.org/nuevo</link><pubDate>' + now().toUTCString() + '</pubDate></item></rss>'); io.now = now;
  await run('news', io, st);
  assert.equal(st.news.filter(x => x.regs.includes('formosa')).length, 10);
  assert.equal(st.news.filter(x => x.regs.includes('cordoba')).length, 99);
}
// La misma orden en dos ciudades son dos noticias. Un diario provincial que no dice el lugar no avisa, y lo ya visto con reglas anteriores, tampoco.
{
  const rss = l => '<rss>' + l.map(([t, u]) => '<item><title>' + t + '</title><link>' + u + '</link><pubDate>' + now().toUTCString() + '</pubDate></item>').join('') + '</rss>';
  const st = emptyState(), io = mock(u => u.includes('cba24n') ? rss([['Tras las inundaciones ordenan evacuar tres barrios junto al puerto de Rosario', 'https://a.org/1'], ['Tras las inundaciones ordenan evacuar tres barrios junto al puerto de Corrientes', 'https://a.org/2'], ['Ante el desborde del arroyo evacúan a varias familias', 'https://a.org/3']]) : '<rss/>');
  io.now = () => new Date(+now() + 3 * 6e4); await run('news2', io, st);
  assert.deepEqual(st.news.map(x => [x.regs.join(), x.na]).sort(), [['cordoba', 1], ['corrientes', undefined], ['rosario', undefined]]);
}
{
  const st = emptyState(), vistos = {}, io = mock(u => u.includes('elcomercial') ? '<rss><item><title>El puerto de Formosa registra una fuerte tormenta</title><link>https://a.org/t</link><pubDate>' + now().toUTCString() + '</pubDate></item></rss>' : '<rss/>'); io.now = now;
  await run('news', io, emptyState(), vistos); vistos['El Comercial'].v = 1;
  await run('news', io, st, vistos); assert.deepEqual(st.news.map(x => x.na), [1]);
}

// Límites y entradas hostiles
for (const x of ['.', '-', '/', 'defensa ', 'a-']) {
  const s = x.repeat(1200 / x.length);
  for (const fn of [tidy, useful]) {
    fn(s, s);
    const start = performance.now();
    fn(s, s);
    assert.ok(performance.now() - start < 3, fn.name + ' ' + x);
  }
}
assert.ok(!useful('x'.repeat(300) + ' inundación'));
assert.ok(!useful('agua', 'x'.repeat(1200) + ' inundación'));
assert.ok(useful('La defensa contiene el agua'));

// Acentos
assert.deepEqual(regsOf('Inundaciones en Paraná', 'AR'), ['parana']);
assert.deepEqual(regsOf('Inundaciones en Paranáense', 'AR'), []);
assert.deepEqual(regsOf('Inundaciones en Lima, Perú', 'AR'), ['lima']);
assert.deepEqual(regsOf('Inundaciones en Lima, Perúano', 'AR'), []);
assert.ok(useful('Durante la noche el río Iguazú subió otros tres metros'));

// Entidades y entradas aisladas
const invalid = '&#x110000; &#999999999999; &#xD800; &#12ab; &#0;';
assert.equal(dec(invalid + ' &#X41; &#65;'), invalid + ' A A');
const st = emptyState(), history = {}, title = 'Inundaciones en Lima, Perú ' + invalid;
const atom = '<feed><entry><title>' + title + '</title><updated>' + at + '</updated><link href="https://a.org/1"/></entry></feed>';
const wp = [null, {}, { title: { rendered: 'Formosa afronta otra ola de calor extremo' }, date_gmt: at.slice(0, -1), link: 'https://a.org/2' }];
await run('news', mock(u => u.includes('wp-json') ? wp : atom), st, history);
await run('news', { ...mock(u => u.includes('wp-json') ? wp : atom), now: () => new Date(+now() + 7 * 60000) }, st, history);
assert.equal(st.news.length, 2);
assert.equal(st.news.find(x => x.t === title).cc, 'PE');
await run('social', mock(u => u.includes('bsky') ? { posts: [null, {}, { record: { createdAt: at, text: title }, author: { handle: 'vecino.ar' }, uri: 'at://vecino/1' }] } : []), st, history);
assert.equal(st.social.length, 1);

{
  const state = emptyState(), content = '<a href="https://a.org/' + 'x'.repeat(300) + '">' + yes[0] + '</a>';
  await run('social', mock(u => u.includes('bsky') ? { posts: [] } :
    [{ account: { acct: 'vecino' }, url: 'https://a.org/3', created_at: at, content }]), state);
  assert.equal(state.social[0].t, yes[0]);
}
{
  const state = emptyState(), summary = '<b class="' + 'x'.repeat(300) + '">Itatí</b> ' + 'a'.repeat(300) + ' Formosa';
  const feed = '<rss><item><title>' + yes[1] + '</title><link>https://a.org/4</link><pubDate>' + at + '</pubDate><description>' + summary + '</description></item></rss>';
  await run('news', mock(u => u.includes('elcomercial') ? feed : u.includes('wp-json') ? [] : '<rss/>'), state);
  assert.deepEqual(state.news[0].regs, ['itati']);
}

// Estado de fuentes
st.news = [];
for (const html of ['<html>error</html>', '<rss></rss>', ' '.repeat(3001) + atom]) {
  const n = st.down['El Comercial'] || 0;
  await run('news', mock(u => u.includes('wp-json') ? [] : html), st, history);
  assert.equal(st.down['El Comercial'], n + 1);
}
await run('news', mock(u => u.includes('wp-json') ? [] : '<rdf:RDF><item><title>Otro</title></item></rdf:RDF>'), st, history);
assert.deepEqual(st.down, {});
await run('news2', mock(() => '<html>error</html>'), st, history);
assert.equal(st.down['Gestión'], 1);
assert.equal(st.checked.news2, at);
console.log('límites, acentos, entidades y fuentes: bien');

// Hasta que se actualice la página, los siete nuevos figuran en la lista del README.
{
  const src = readFileSync(new URL('../src/collect.js', import.meta.url), 'utf8'), app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const doc = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const feeds = [...src.matchAll(/\{ n: '([^']+)', u: '(https:\/\/[^']+)'/g)]; assert.equal(feeds.length, 44);
  for (const [, n, u] of feeds) assert.ok((nuevos.includes(n) ? doc.includes('[' + n + '](' + u + ')') : app.includes("'" + new URL(u).origin + "/")), 'falta en las fuentes: ' + u);
}
// Segunda revisión: lugares en mayúsculas, sin tilde o del resumen, y qué copia queda cuando la noticia se repite.
{
  for (const [t, cc, regs] of [['ANTE LA CRECIDA ORDENAN EVACUAR EN SALTA', 'AR', 'salta'], ['ORDENAN EVACUAR EN CÓRDOBA', 'AR', 'cordoba'], ['EVACUADOS EN CORDOBA', 'AR', 'cordoba'], ['EVACUADOS EN SANTA FE', 'AR', 'santa-fe'],
    ['EVACÚAN EN PARANÁ', 'AR', 'parana'], ['En Rosario evacúan a varias familias de la calle Cordoba', 'AR', 'rosario'], ['Ante la crecida del Iguazú ordenan evacuar en Foz', 'AR', ''], ['Al amanecer evacúan a varios vecinos de Iguazú', 'AR', 'puerto-iguazu'],
    ['PARANÁ: ORDENAN EVACUAR', 'AR', 'parana'], ['En Paraná ordenan evacuar', 'AR', 'parana'], ['Paraná: ordenan evacuar', 'AR', 'parana'], ['Paraná Medio en alerta', 'AR', ''], ['El río Paraná crece frente a los muelles de Rosario', 'AR', 'rosario'], ['Por la tarde evacúan a varias familias en Paraná, Brasil', 'BR', ''], ['Paraná: de madrugada ordenan evacuar varios barrios de Curitiba, Brasil', 'AR', ''], ['Brasil: al cierre del puerto ordenan evacuar en Paraná', 'AR', ''], ['Parten bomberos de Entre Ríos hacia Brasil tras las inundaciones en el estado de Paraná', 'AR', ''], ['En la ciudad de Paraná, Entre Ríos, ordenan evacuar ante la crecida tras las lluvias en Brasil', 'AR', 'parana'], ['Vecinos de Paraná evacuados', 'AR', 'parana']]) assert.equal(regsOf(t, cc).join(), regs, t);
  assert.deepEqual(delResumen('Ordenan evacuar en Mendoza', 'Los bomberos de Formosa salieron rumbo a Mendoza', 'AR'), []);
  assert.deepEqual(delResumen('Ordenan evacuar en Chaco', 'El censo incluye familias de Resistencia; los bomberos de Formosa prestan ayuda', 'AR'), ['resistencia']);
  assert.deepEqual(delResumen('Ordenan evacuar tres barrios', 'En Formosa el agua entró por el patio', 'AR'), ['formosa']);
  assert.deepEqual(delResumen('Ante la crecida del río Paraguay ordenan evacuar en Chaco', 'La ayuda sale del cuartel de bomberos de Asunción', 'AR'), []);
  assert.deepEqual(delResumen('Tras el desborde del Iguazú ordenan evacuar', 'El operativo abarca familias de Puerto Iguazú', 'AR'), ['puerto-iguazu']);
  assert.deepEqual(delResumen('Ante la crecida del Iguazú ordenan evacuar', 'Partió una dotación de bomberos de Formosa', 'AR'), []);
  assert.deepEqual(delResumen('Ante la crecida del Paraguay ordenan evacuar', 'El censo incluye familias de Asunción', 'AR'), ['asuncion']);
  for (const [t, def, r] of [['Ante la crecida del Iguazú ordenan evacuar', 'formosa', []], ['Ante la crecida del Paraguay ordenan evacuar', 'formosa', ['formosa']], ['Crece el río Uruguay y evacúan el muelle', 'formosa', []], ['Ante la crecida del Alto Paraná ordenan evacuar', 'formosa', []], ['De madrugada ordenan evacuar en Foz de Iguazú', 'posadas', []], ['Ordenan evacuar en Iguazú', 'posadas', ['posadas']]]) assert.deepEqual(porOmision(t, [def]), r, t);
  assert.ok(storm('La costa mantiene la alerta por tormenta tropical')); assert.ok(!storm('En el Congreso la votación desata una tormenta política'));
  const item = (id, t, min) => '<item><link>https://a.org/' + id + '</link><pubDate>' + new Date(+now() - min * 6e4).toISOString() + '</pubDate><title>' + t + '</title></item>', none = u => u.includes('wp-json') ? [] : '<rss/>';
  // Cba24n no dice el lugar (na). Otro diario lo dice cinco minutos antes: queda el que puede avisar, llegue antes o después.
  for (const first of ['na', 'lugar']) {
    const s = emptyState(), v = {}; s.news = [first === 'na' ? { t: 'Ante la crecida ordenan evacuar tres barrios del puerto', u: 'https://a.org/1', at: new Date(+now() - 6e4).toISOString(), by: 'Cba24n', cc: 'AR', regs: ['cordoba'], tags: [], na: 1 } : { t: 'Ante la crecida ordenan evacuar tres barrios del puerto de Córdoba', u: 'https://a.org/2', at: new Date(+now() - 36e4).toISOString(), by: 'X', cc: 'AR', regs: ['cordoba'], tags: [] }];
    await run('news', mock(u => u.includes('elcomercial') && first === 'na' ? '<rss>' + item(2, 'Ante la crecida ordenan evacuar tres barrios del puerto de Córdoba', 6) + '</rss>' : none(u)), s, v);
    assert.deepEqual(s.news.map(x => [x.u, x.na]), [['https://a.org/2', undefined]], first);
  }
  // Una nota que suma zonas no se pierde por otra más nueva que nombra menos.
  const s = emptyState();
  await run('news', mock(u => u.includes('elcomercial') ? '<rss>' + item(3, 'Por la crecida del Paraná evacúan a varias familias en Rosario', 1) + item(4, 'Por la crecida del Paraná evacúan a varias familias en Rosario y Corrientes', 5) + '</rss>' : none(u)), s, {});
  assert.deepEqual(s.news.map(x => x.regs.join()), ['rosario', 'corrientes,rosario']);
  // Descartar una evacuación no tapa la orden anterior. Una copia sin zona no se suma a la que la dice.
  for (const verbo of ['Evalúan', 'Descartan']) {
  const n = emptyState();
  await run('news', mock(u => u.includes('elcomercial') ? '<rss>' + item(5, verbo + ' evacuar barrios del puerto de Rosario ante la crecida', 1) + item(6, 'Ordenan evacuar barrios del puerto de Rosario ante la crecida', 5) + '</rss>' : u.includes('noticiasargentinas') ? '<rss>' + item(7, 'Ordenan evacuar barrios del puerto ante la crecida', 0) + '</rss>' : none(u)), n, {});
  assert.deepEqual(n.news.map(x => x.u.at(-1)), ['5', '6'], verbo);
  }
  // Dos urgentes iguales con otras palabras son una sola; si solo cambia el final, no se pierde la urgente.
  const m = emptyState(), igual = 'Ante la crecida del río Paraná en el tramo del puerto de Rosario, ';
  await run('news', mock(u => u.includes('elcomercial') ? '<rss>' + item(8, igual + 'evalúan evacuar', 1) + item(9, igual + 'ordenan evacuar', 5) + item(10, igual + 'ordenan evacuar ya', 9) + '</rss>' : none(u)), m, {});
  assert.deepEqual(m.news.map(x => x.u.split('/').at(-1)), ['8', '9']);
  // Una pregunta o una ruta cortada no tapan la orden de evacuar.
  for (const otra of ['¿Ordenan evacuar los barrios del puerto de Rosario ante la crecida?', 'Rutas cortadas en los barrios del puerto de Rosario ante la crecida']) {
    const q = emptyState();
    await run('news', mock(u => u.includes('elcomercial') ? '<rss>' + item(11, otra, 1) + item(12, 'Ordenan evacuar los barrios del puerto de Rosario ante la crecida', 5) + '</rss>' : none(u)), q, {});
    assert.deepEqual(q.news.map(x => x.u.split('/').at(-1)), ['11', '12'], otra);
  }
  // Redes: lo que ya se había visto con otras reglas entra sin avisar. Lo que sobra del historial se borra, sin tocar lo de otras tareas.
  const v = {}, r = emptyState(), uri = 'at://vecino/9', none2 = mock(u => u.includes('bsky') ? { posts: [] } : []);
  let h = 2166136261; for (const c of uri) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  await run('social', none2, r, v); const usadas = Object.keys(v); assert.ok(usadas.length > 2);
  for (const k of usadas) v[k] = { v: 1, ids: k.startsWith('bsky') ? [h >>> 0] : [], at: 0 };
  Object.assign(v, { 'Medio que ya no está': { v: 2, ids: [1] }, 'El Comercial': { v: 2, ids: [7] }, 'Cba24n': { v: 2, ids: [8] } });
  await run('social', mock(u => u.includes('bsky') ? { posts: [{ record: { createdAt: at, text: 'Rosario bajo una fuerte tormenta: cierran ambos accesos al mercado' }, author: { handle: 'vecino.ar' }, uri }] } : []), r, v);
  assert.deepEqual(r.social.map(x => x.na), [1]); assert.equal('Medio que ya no está' in v, false); assert.deepEqual([v['El Comercial'].ids, v.Cba24n.ids], [[7], [8]]);
}

// Incluso los descartes se recuerdan. Una nota atrasada o con igual fecha sí entra.
for (const [task, source, host] of [['news', 'El Comercial', 'elcomercial'], ['news2', 'Gestión', 'gestion.pe']]) {
  const state = emptyState(), vistos = {};
  const item = (id, t, date = at) => `<item><link>https://a.org/${id}</link><pubDate>${date}</pubDate><title>${t}</title></item>`;
  const collect = body => run(task, mock(u => u.includes(host) ? body : u.includes('wp-json') ? [] : '<rss/>'), state, vistos);
  await collect('<rss>' + item(1, no[0]) + '</rss>');
  const marker = structuredClone(vistos[source]);
  assert.equal('feeds' in state, false);
  assert.equal(marker.ids[0] >>> 0, marker.ids[0]);
  await collect('<html>error</html>');
  assert.deepEqual(vistos[source], marker);
  const feed = '<rss>' + item(1, yes[0]) + item(2, yes[3], '2026-12-28T09:00:00Z') + item(3, yes[4]) + '</rss>';
  await collect(feed);
  assert.deepEqual(state.news.map(p => p.u), ['https://a.org/3', 'https://a.org/2']);
  vistos[source].v--;
  await collect(feed);
  assert.equal(state.news.length, 3);
  await collect('<rss>' + item(4, no[0]) + '</rss>');
  assert.equal(state.news.length, 3);
}
{
  const state = emptyState(), vistos = {};
  let reads = 0;
  const post = { account: { acct: 'vecina' }, url: 'https://a.org/5', created_at: at,
    get content() { reads++; return yes[0]; } };
  const io = mock(u => u.includes('bsky') ? { posts: [] } : u.includes('/inundaciones?') ? [post] : []);
  await run('social', io, state, vistos);
  const first = reads;
  assert.ok(first);
  await run('social', io, state, vistos);
  assert.equal(reads, first);
  assert.equal(state.social.length, 1);
  vistos['mastodon:inundaciones'].v--;
  await run('social', io, state, vistos);
  assert.equal(reads, first * 2);
  assert.equal(state.social.length, 1);
}
{
  const state = emptyState(), vistos = {}, limits = [];
  const posts = Array.from({ length: 11 }, (_, i) => ({
    author: { handle: 'vecina.ar' }, uri: 'at://vecina/' + i,
    record: { createdAt: at, text: i === 10 ? yes[0] : no[0] }
  }));
  let fail = false;
  const io = mock(u => {
    if (!u.includes('bsky')) return [];
    const params = new URL(u).searchParams;
    if (params.get('q') !== 'inundación Formosa') return { posts: [] };
    const limit = +params.get('limit');
    limits.push(limit);
    if (limits.length === 1) return { posts: [] };
    if (fail && limit === 25) throw new Error('503');
    return { posts: posts.slice(0, limit) };
  });
  await run('social', io, state, vistos);
  const key = 'bsky:inundación Formosa', marker = structuredClone(vistos[key]);
  fail = true;
  await run('social', { ...io, now: () => new Date(+now() + 10 * 60000) }, state, vistos);
  assert.deepEqual(vistos[key], marker);
  fail = false;
  await run('social', io, state, vistos);
  assert.deepEqual(limits, [25, 10, 25, 10, 25]);
  await run('social', { ...io, now: () => new Date(+now() + 20 * 60000) }, state, vistos);
  assert.deepEqual(limits.slice(5), [25]);
  assert.equal(state.social[0].t, yes[0]);
}

// Cada fuente vuelve a su hora, incluso al pasar de una hora a otra.
{
  const last = new Map();
  for (let m = 0; m < 120; m++) for (const line of ['A', 'B']) {
    const d = new Date(+now() + m * 6e4), task = due(d, line);
    if (!['news', 'social', 'news2'].includes(task)) continue;
    const io = mock(u => {
      if (last.has(u)) assert.ok((task === 'news2' ? [45] : [10]).includes(m - last.get(u)), u);
      last.set(u, m);
      return u.includes('bsky') ? { posts: [] } : u.includes('wp-json') || u.includes('mastodon') ? [] : '<rss/>';
    });
    io.now = () => d;
    const st = emptyState();
    await run(task, io, st);
    assert.deepEqual(st.errors, {});
    assert.deepEqual(st.down || {}, {});
  }
  assert.equal(last.size, 75);
}

// Una vuelta completa y caídas parciales.
for (const [task, sizes] of [['news', [2, 2, 2, 2]], ['news2', Array(18).fill(2)]]) {
  const state = emptyState(), urls = [];
  const dates = rotation(task, new Date(+now() + (task === 'news' ? 9 : 44) * 6e4));
  assert.equal(dates.length, sizes.length);
  for (const [i, size] of sizes.entries()) {
    const calls = [];
    const io = mock(u => { calls.push(u); throw new Error('503'); });
    io.now = () => dates[i];
    await run(task, io, state);
    assert.equal(calls.length, size);
    if (task === 'news') assert.equal(calls.filter(u => /elcomercial|diariopinion|expresdiario/.test(u)).length, i < 3 ? 1 : 0);
    else assert.deepEqual(calls, FEEDS2[i].map(f => f.u));
    assert.equal(state.errors[task], i === sizes.length - 1 ? 'Sin fuentes disponibles' : undefined);
    urls.push(...calls);
  }
  assert.equal(new Set(urls).size, urls.length);
}

// El corte cae dentro de una letra. La nota completa entra en la visita siguiente.
{
  const state = emptyState(), vistos = {};
  const last = '<entry><link href="https://a.org/last"/><updated>' + at + '</updated><title>Inundaciones en Formosa ';
  const prefix = atom.replace('</feed>', '');
  const pad = ' '.repeat(199999 - Buffer.byteLength(prefix + last));
  const bytes = Buffer.from(prefix + pad + last + '\u00f1</title></entry></feed>');
  let canceled = false;
  const io = { now, fetch: async u => u.includes('elcomercial') ? new Response(new ReadableStream({
    start(c) { c.enqueue(bytes.subarray(0, 100)); c.enqueue(bytes.subarray(100)); },
    cancel() { canceled = true; throw new Error('cancel'); }
  })) : new Response('<rss/>') };
  await run('news', io, state, vistos);
  assert.ok(canceled);
  assert.deepEqual(state.news.map(x => x.u), ['https://a.org/1']);
  await run('news', mock(() => bytes.toString()), state, vistos);
  assert.equal(vistos['El Comercial'].ids.length, 1);
  await run('news', mock(() => bytes.toString().replace(pad, '')), state, vistos);
  assert.equal(vistos['El Comercial'].ids.length, 2);
  assert.ok(state.news.some(x => x.u.endsWith('/last')));
}

// El JSON se lee entero.
{
  const state = emptyState();
  await run('news', {
    now: () => new Date(+now() + 7 * 60000),
    fetch: async u => new Response(u.includes('wp-json') ? ' '.repeat(200001) + JSON.stringify(wp) : '<rss/>')
  }, state);
  assert.deepEqual(state.news.map(x => x.by), ['NEA HOY']);
}

{
  const urls = [];
  for (const i of [0, 1, 2, 3]) {
    const calls = [];
    const io = mock(u => { calls.push(u); return u.includes('bsky') ? { posts: [] } : []; });
    io.now = () => new Date(+now() + [1, 3, 6, 8][i] * 60000);
    await run('social', io, emptyState());
    assert.equal(calls.filter(u => u.includes('mastodon')).length, i < 3 ? 1 : 0);
    assert.equal(calls.length, [8, 8, 8, 7][i]);
    urls.push(...calls);
  }
  assert.equal(new Set(urls).size, 31);
}
