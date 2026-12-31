// Información cargada a mano. Cada dato lleva fuente y fecha: si no hay fuente, no se publica.
// Textos en { es, en, ko }.
const S = {
  exp: { n: 'Diario Exprés', d: '2026-12-26', u: 'https://www.expresdiario.com.ar/la-crecida-del-rio-paraguay-avanza-sobre-los-barrios-de-formosa-y-se-acerca-al-record-historico-de-1983/' },
  nea23: { n: 'NEA HOY', d: '2026-12-23', u: 'https://neahoy.com/2026/12/23/formosa-refuerza-la-respuesta-ante-la-crecida-con-asistencia-sanitaria-social-y-productiva/' },
  nea27: { n: 'NEA HOY', d: '2026-12-27', u: 'https://neahoy.com/2026/12/27/el-rio-paraguay-alcanzo-los-1024-metros-en-formosa-y-refuerzan-las-defensas-en-distintos-barrios/' },
  neaclo: { n: 'NEA HOY', d: '2026-12-27', u: 'https://neahoy.com/2026/12/27/clorinda-ante-un-record-historico-del-rio-paraguay-amplio-operativo-conjunto-del-municipio-y-el-gobierno-provincial/' },
  df: { n: 'Diario Formosa', d: '2026-12-20', u: 'https://www.diarioformosa.net/formosa-bajo-el-agua-el-rio-sigue-subiendo-y-clorinda-vive-la-situacion-mas-critica' },
  com: { n: 'El Comercial', d: '2026-12-27', u: 'https://www.elcomercial.com.ar/59685-herradura-cedio-una-barrera-de-contencion-y-el-agua-ingreso-a-la-zona-sur-de-la-localidad' },
  na: { n: 'Noticias Argentinas', d: '2026-12-27', u: 'https://noticiasargentinas.com/sociedad/emergencia-en-el-litoral--mas-de-10-000-evacuados-y-pasos-cerrados-con-paraguay_a6b30f117030377e86ab5b23d' },
  gob: { n: 'argentina.gob.ar', d: '2026-12-28', u: 'https://www.argentina.gob.ar/tema/emergencias' },
  lnpy: { n: 'La Nación (Paraguay)', d: '2026-12-27', u: 'https://www.lanacion.com.py/pais/2026/12/27/las-aguas-del-rio-paraguay-vuelven-a-romper-su-marca-historica-al-llegar-a-917-m-en-asuncion/' },
  agf: { n: 'AGENFOR, Gobierno de Formosa', d: '2026-12-28', u: 'https://agenfor.com.ar/2026/12/el-gobierno-de-formosa-habilito-nuevos-centros-de-evacuacion-para-reforzar-la-asistencia-ante-la-emergencia-hidrica/' },
  agc: { n: 'AGENFOR, Gobierno de Formosa', d: '2026-12-19', u: 'https://agenfor.com.ar/2026/12/clorinda-el-gobierno-provincial-habilito-un-nuevo-centro-de-evacuados/' },
  monte: { n: 'El Monterizo', d: '2026-12-26', u: 'https://elmonterizo.com/inundaciones-en-clorinda-los-puntos-donde-llevar-ayuda-y-que-se-necesita-con-urgencia' },
};

// Puertos sin lectura automática. d24 en cm respecto del informe anterior.
// Niveles copiados de un diario, por si algún puerto queda sin fuente automática. A los 3 días dejan de mostrarse solos.
// Ejemplo: asuncion: { v: 9.17, delta: 3, at: '2026-12-27', src: S.lnpy },
export const MANUAL_LEVELS = {};

export const PHONES = {
  AR: [
    { n: '911', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: S.gob },
    { n: '106', es: 'Prefectura: rescate en el agua', en: 'Coast guard: water rescue', ko: '해안경비대: 수상 구조', src: S.gob },
    { n: '103', es: 'Defensa Civil', en: 'Civil defence', ko: '민방위(재난 대응)', src: S.gob },
    { n: '107', es: 'Emergencias médicas', en: 'Medical emergencies', ko: '응급 의료', src: S.gob },
    { n: '100', es: 'Bomberos', en: 'Fire service', ko: '소방', src: S.gob },
  ],
  PY: [
    { n: '911', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: { n: 'MOPC, Paraguay', d: '2026-10-09', u: 'https://mopc.gov.py/seguridad-vial-ante-tormentas-que-hacer-si-el-granizo-te-sorprende-y-donde-resguardarte/' } },
    { n: '132', es: 'Bomberos Voluntarios', en: 'Volunteer fire service', ko: '의용 소방대', src: { n: 'MOPC, Paraguay', d: '2026-10-09', u: 'https://mopc.gov.py/seguridad-vial-ante-tormentas-que-hacer-si-el-granizo-te-sorprende-y-donde-resguardarte/' } },
    { n: '141', es: 'SEME: emergencias médicas', en: 'SEME: medical emergencies', ko: 'SEME: 응급 의료', src: { n: 'MOPC, Paraguay', d: '2026-10-09', u: 'https://mopc.gov.py/seguridad-vial-ante-tormentas-que-hacer-si-el-granizo-te-sorprende-y-donde-resguardarte/' } },
  ],
  // En Brasil, Bolivia (119), Chile, Colombia y Ecuador la fecha es la del día en que se comprobó el número en esa página, no la de su publicación.
  // El 115 de Perú no se pudo confirmar en una fuente oficial (se volvió a buscar el 30-12-2026): con check no sale como botón, ni al compartir, ni sin JavaScript; la página dice que falta.
  BR: [{ n: '193', es: 'Bomberos', en: 'Fire service', ko: '소방', src: { n: 'Segurança Pública do DF, Brasil', d: '2026-12-31', u: 'https://www.ssp.df.gov.br/emergencia-190-193-e-199' } }, { n: '199', es: 'Defensa Civil', en: 'Civil defence', ko: '민방위(재난 대응)', src: { n: 'Segurança Pública do DF, Brasil', d: '2026-12-31', u: 'https://www.ssp.df.gov.br/emergencia-190-193-e-199' } }, { n: '192', es: 'Emergencias médicas', en: 'Medical emergencies', ko: '응급 의료', src: { n: 'Segurança Pública do DF, Brasil', d: '2026-12-31', u: 'https://www.ssp.df.gov.br/emergencia-190-193-e-199' } }, { n: '190', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: { n: 'Segurança Pública do DF, Brasil', d: '2026-12-31', u: 'https://www.ssp.df.gov.br/emergencia-190-193-e-199' } }],
  UY: [{ n: '911', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: { n: 'Ministerio del Interior, Uruguay', d: '2026-03-24', u: 'https://www.gub.uy/ministerio-interior/comunicacion/noticias/semana-turismo-tenga-cuenta-siguientes-aspectos' } }, { n: '104', es: 'Bomberos', en: 'Fire service', ko: '소방', src: { n: 'Ministerio del Interior, Uruguay', d: '2026-03-24', u: 'https://www.gub.uy/ministerio-interior/comunicacion/noticias/semana-turismo-tenga-cuenta-siguientes-aspectos' } }],
  BO: [{ n: '110', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: { n: 'ABI, Bolivia', d: '2026-12-11', u: 'https://abi.bo/radio-patrullas-110-distingue-al-ministro-oscar-justiniano-con-el-emblema-de-oro-por-su-apoyo-a-la-labor-policial/' } }, { n: '119', es: 'Bomberos', en: 'Fire service', ko: '소방', src: { n: 'Policía Boliviana', d: '2026-12-31', u: 'https://www.policia.bo/' } }],
  PE: [{ n: '105', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: { n: 'Andina, Perú', d: '2026-04-02', u: 'https://andina.pe/agencia/noticia-semana-santa-siga-estas-recomendaciones-para-su-viaje-feriado-largo-sea-seguro-1069233.aspx' } }, { n: '116', es: 'Bomberos', en: 'Fire service', ko: '소방', src: { n: 'Andina, Perú', d: '2026-04-02', u: 'https://andina.pe/agencia/noticia-semana-santa-siga-estas-recomendaciones-para-su-viaje-feriado-largo-sea-seguro-1069233.aspx' } }, { n: '106', es: 'Emergencias médicas', en: 'Medical emergencies', ko: '응급 의료', src: { n: 'Andina, Perú', d: '2026-04-02', u: 'https://andina.pe/agencia/noticia-semana-santa-siga-estas-recomendaciones-para-su-viaje-feriado-largo-sea-seguro-1069233.aspx' } }, { n: '115', es: 'Defensa Civil', en: 'Civil defence', ko: '민방위(재난 대응)', check: true }],
  EC: [{ n: '911', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: { n: 'ECU 911', d: '2026-12-31', u: 'https://www.ecu911.gob.ec/38-101-emergencias-coordino-el-ecu-911-durante-el-feriado-de-semana-santa/' } }],
  CL: [{ n: '133', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: { n: 'SENAPRED, Chile', d: '2026-12-31', u: 'https://senapred.cl/tornado-trombas-marinas/' } }, { n: '132', es: 'Bomberos', en: 'Fire service', ko: '소방', src: { n: 'SENAPRED, Chile', d: '2026-12-31', u: 'https://senapred.cl/tornado-trombas-marinas/' } }, { n: '131', es: 'Emergencias médicas', en: 'Medical emergencies', ko: '응급 의료', src: { n: 'SENAPRED, Chile', d: '2026-12-31', u: 'https://senapred.cl/tornado-trombas-marinas/' } }],
  CO: [{ n: '123', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: { n: 'CRC, Colombia', d: '2026-12-31', u: 'https://cancilleria.gov.co/sites/default/files/Normograma/docs/resolucion_crc_5937_2020.htm' } }],
  VE: [{ n: '911', es: 'Policía y emergencias', en: 'Police and emergencies', ko: '경찰·긴급', src: { n: 'MIPPCI, Venezuela', d: '2026-08-23', u: 'https://mippci.gob.ve/habilitada-la-atencion-inmediata-via-0800-caracas-y-ven-911/' } }],
};
export const LOCAL_PHONES = {
  formosa: [
    { n: '0800-9999-147', es: 'Municipalidad de Formosa, 24 horas', en: 'Formosa city hall, 24 hours', ko: '포모사 시청, 24시간', src: S.df },
    { n: '102', es: 'Línea 102: traslado de familias', en: 'Line 102: help moving families', ko: '102: 가족 이동 지원', src: S.nea23 },
    { n: '0810-888-3333', es: 'REFSA (electricidad)', en: 'REFSA (electricity)', ko: 'REFSA(전기)', src: S.df },
    { n: '0370-4420032', es: 'Aguas de Formosa', en: 'Aguas de Formosa (water)', ko: '포모사 수도', src: S.df },
  ],
  clorinda: [
    { n: '3718 688787', es: 'Comando de Emergencia de Clorinda', en: 'Clorinda emergency command', ko: '클로린다 비상본부', src: S.df },
    { n: '0810-888-3333', es: 'REFSA (electricidad)', en: 'REFSA (electricity)', ko: 'REFSA(전기)', src: S.df },
  ],
};

// Formosa pide llamar primero al 911: ahí asignan el centro y el traslado.
const F911 = { tel: '911', src: S.agf, es: 'Llamá primero al 911: te asignan el centro y el traslado.', en: 'Call 911 first: they assign the centre and the transport.', ko: '먼저 911에 전화하세요. 대피소와 이동편을 정해 줍니다.' };
export const SHELTERS = {
  formosa: [
    { name: 'Polideportivo Policial', lat: -26.1695, lon: -58.2053, ...F911 },
    { name: 'Albergue Evita', ...F911, es: '150 lugares. Prioridad: personas mayores, con discapacidad o con enfermedades crónicas. Llamá primero al 911.', en: '150 places. Priority: older people, people with disabilities or chronic illness. Call 911 first.', ko: '150명 수용. 고령자, 장애인, 만성질환자 우선. 먼저 911에 전화하세요.' },
    { name: 'Predio de la Sociedad Rural', ...F911 },
    { name: 'Predio de la Federación de Iglesias Evangélicas (barrio República Argentina)', ...F911 },
    { name: 'Anfiteatro de la Juventud', ...F911 },
  ],
  clorinda: [
    { name: 'Polideportivo Municipal', lat: -25.2955, lon: -57.7283, src: S.neaclo, tel: '3718 688787',
      es: 'Llamá antes de ir para pedir lugar.', en: 'Call before you go to ask for a place.', ko: '가기 전에 전화로 자리를 확인하세요.' },
    { name: 'Centro del barrio Cooperativo', src: S.agc, tel: '3718 688787',
      es: 'Abierto por la Provincia y la Municipalidad. Llamá antes de ir para pedir lugar.', en: 'Opened by the province and the city. Call before you go to ask for a place.', ko: '주정부와 시가 함께 개설. 가기 전에 전화로 자리를 확인하세요.' },
  ],
};

export const DONATE = {
  formosa: [
    { name: 'Escuela 179', src: S.monte, es: 'Salta 1150, en horario escolar.', en: 'Salta 1150, during school hours.', ko: 'Salta 1150, 수업 시간.' },
  ],
  clorinda: [
    { name: 'Cruz Roja, filial Clorinda', src: S.monte, tel: '03718-42-4377', es: 'Juan Bautista Alberdi 1271.', en: 'Juan Bautista Alberdi 1271.', ko: 'Juan Bautista Alberdi 1271.' },
  ],
};

// st: 'agua' = se informó agua en calles o viviendas · 'riesgo' = agua cerca o defensa en refuerzo.
// Las coordenadas marcan el centro aproximado del barrio (OpenStreetMap), nunca una casa.
export const BARRIOS = {
  formosa: [
    { name: 'Santa Rosa', st: 'agua', lat: -26.1986, lon: -58.1818, src: S.exp },
    { name: 'San José Obrero', st: 'agua', lat: -26.1941, lon: -58.1674, src: S.exp },
    { name: 'Las Delicias', st: 'agua', lat: -26.1713, lon: -58.168, src: S.exp },
    { name: 'Sagrado Corazón', st: 'agua', lat: -26.2003, lon: -58.236, src: S.exp },
    { name: 'Villa del Carmen', st: 'agua', lat: -26.2514, lon: -58.2558, src: S.exp },
    { name: 'Isla de Oro', st: 'agua', src: S.exp },
    { name: '8 de Octubre', st: 'riesgo', lat: -26.134, lon: -58.1498, src: S.nea27 },
    { name: '6 de Enero', st: 'riesgo', src: S.nea27 },
    { name: 'Laura Vicuña', st: 'riesgo', lat: -26.2055, lon: -58.2202, src: S.exp },
    { name: 'Liborsi', st: 'riesgo', lat: -26.195, lon: -58.2195, src: S.exp },
    { name: 'San Isidro', st: 'riesgo', lat: -26.1462, lon: -58.198, src: S.nea27 },
    { name: 'Virgen del Carmen', st: 'riesgo', src: S.exp },
    { name: 'El Palomar', st: 'agua', lat: -26.1518, lon: -58.1597, src: { n: 'El Monterizo', d: '2026-12-25', u: 'https://elmonterizo.com/el-palomar-casas-bajo-el-agua-y-sin-luz-vecinos-hartos-quemaron-cubiertas' } },
    { name: 'Fachini', st: 'agua', src: { n: 'Diario Exprés', d: '2026-12-27', u: 'https://www.expresdiario.com.ar/la-rotura-de-una-barrera-inundo-el-barrio-fachini-y-dejo-a-decenas-de-familias-con-sus-casas-anegadas/' } },
  ],
  clorinda: [{ name: 'ACA', st: 'agua', src: S.neaclo }],
  herradura: [{ name: '8 de Diciembre', st: 'agua', src: S.com }],
  // Lugares que nombra La Nación (Paraguay) el 21-12-2026. Los puntos son del borde bajo de cada barrio, según OpenStreetMap.
  asuncion: [['Bañado Sur', -25.3207, -57.6554], ['Chacarita', -25.2794, -57.6317], ['Sajonia', -25.2939, -57.6702], ['San Jerónimo', -25.2773, -57.6456], ['Cateura'], ['Costanera Norte (parte)'], ['Puerto de Asunción']].map(([name, lat, lon]) => ({ name, st: 'agua', ...(lat && { lat, lon }), src: { n: 'La Nación (Paraguay)', d: '2026-12-21', u: 'https://www.lanacion.com.py/pais/2026/12/21/el-puerto-de-asuncion-comenzo-a-inundarse-y-ya-empezaron-las-evacuaciones/' } })),
};

const cl = { es: 'Cerrado', en: 'Closed', ko: '폐쇄' }, op = { es: 'Abierto', en: 'Open', ko: '통행 가능' };
const x = (name, s, regs, note) => ({ name, open: s === op, s, regs, note, src: S.na });
export const CROSSINGS = [
  x('Puerto Falcón – Clorinda', cl, ['clorinda', 'asuncion']),
  x('Alberdi – Puerto Formosa', cl, ['formosa', 'alberdi']),
  x('Pilar – Puerto Cano / Puerto Bermejo', cl, ['pilar', 'puerto-bermejo', 'herradura']),
  x('Puerto Itá – Puerto Itatí', cl, ['itati', 'paso-de-la-patria']),
  x('Ita Enramada – Puerto Pilcomayo', cl, ['clorinda', 'asuncion']),
  x('Encarnación – Posadas (puente San Roque González)', op, ['posadas', 'encarnacion']),
  x('Ayolas – Ituzaingó (Yacyretá)', op, ['ituzaingo', 'posadas', 'encarnacion'], { es: 'De 8 a 21, solo autos y minibuses.', en: '8:00–21:00, cars and minibuses only.', ko: '8~21시, 승용차·소형버스만.' }),
];

// Publicaciones elegidas a mano. rel: medio | vecino
export const SOCIAL = [
  { net: 'Instagram', by: 'Televisión Pública Formosa', rel: 'medio', at: '2026-12-27', regs: ['herradura', 'formosa'], u: 'https://www.instagram.com/reel/DhdG-SKpQ8h/',
    es: 'Rotura parcial de una defensa en Herradura: entra agua al barrio 8 de Diciembre.', en: 'Partial levee break in Herradura: water enters the 8 de Diciembre neighbourhood.', ko: '에라두라 제방 일부 파손, 8 de Diciembre 동네로 물 유입.' },
  { net: 'Instagram', by: 'Diario La Mañana', rel: 'medio', at: '2026-12-26', regs: ['formosa'], u: 'https://www.instagram.com/p/Dha3YavGkAq/',
    es: 'Mapa de zonas altas y bajas de la ciudad de Formosa.', en: 'Map of high and low ground in Formosa city.', ko: '포모사시 고지대·저지대 지도.' },
  { net: 'Threads', by: 'Infobae', rel: 'medio', at: '2026-12-25', regs: ['formosa', 'clorinda', 'herradura'], u: 'https://www.threads.com/@infobae/post/DhYbPZGmRuu',
    es: 'Formosa recibió ayuda económica nacional (ATN) por las inundaciones.', en: 'Formosa received national emergency funds (ATN) for the floods.', ko: '포모사주, 홍수로 국가 긴급지원금(ATN) 받음.' },
];

// Récords de referencia: solo con fuente.
export const RECORDS = {
  formosa: { v: 10.73, y: 1983, src: S.nea27 },
  clorinda: { v: 9.22, y: 1983, src: { n: 'Infobae', d: '2026-12-24', u: 'https://www.infobae.com/sociedad/2026/12/24/el-rio-paraguay-alcanzo-una-marca-historica-en-clorinda-y-refuerzan-las-defensas/' } },
  asuncion: { v: 9.01, y: 1983, src: { n: 'Diario HOY', d: '2026-12-26', u: 'https://www.hoy.com.py/nacionales/2026/12/26/paraguay-supera-los-50000-evacuados-ante-una-crecida-historica-del-rio-paraguay' } },
};

// De dónde salen los consejos de "Antes de salir" y "Qué llevar". Cada país, con su organismo; donde no encontramos uno que los publique completos, la Cruz Roja (leídos el 2026-12-31).
const IFRC = [{ n: 'Cruz Roja (IFRC): inundaciones', u: 'https://www.ifrc.org/sites/default/files/2026-06/PAPE_2.0_ES_INUNDACIONES_Key_messages.pdf' }, { n: 'Cruz Roja (IFRC): plan familiar', u: 'https://www.ifrc.org/sites/default/files/2021-08/PAPE-2.0-Spanish_lowres.pdf' }];
export const TIPS = { AR: [{ n: 'SINAGIR: qué hacer', u: 'https://www.argentina.gob.ar/sinagir/riesgos-frecuentes/inundacion/que-hacer' }, { n: 'SINAGIR: kit de emergencias', u: 'https://www.argentina.gob.ar/sinagir/kit-de-emergencias' }],
  BR: [{ n: 'Defesa Civil Nacional (SEDEC)', u: 'https://www.gov.br/mdr/pt-br/assuntos/protecao-e-defesa-civil/informacoes-uteis/centro-nacional-de-gerenciamento-de-riscos-e-desastres-cenad/Inundaes.pdf' }, ...IFRC], x: IFRC };
