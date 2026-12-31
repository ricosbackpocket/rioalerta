// Situación oficial por país, cargada a mano el 29-12-2026: declaraciones, cifras, refugios, contactos, ayuda y dónde donar.
// Cada dato lleva fuente y fecha. Nada de esto pide mantenimiento: lo vencido deja de mostrarse solo (web/situacion.js) y lo nuevo llega por /data/oficial.js.
//   decl: hasta la fecha `to`, o `dur` días desde `d`; sin plazo publicado, 180 días · figs: 45 días · shelters: 21 días · aid: 120 días
// press: 1 = lo leímos en un medio que cita al organismo, no en la página del organismo.
// Donaciones: solo gobiernos, Cruz Roja y organismos de la ONU. Nada privado.
const s4 = (es, en, pt, ko) => ({ es, en, pt, ko });
const src = (n, d, u, press) => ({ n, d, u, ...(press && { press: 1 }) });

const S = {
  presi: src('Presidencia del Paraguay', '2026-12-23', 'https://www.presidencia.gov.py/noticias/gobierno-declara-catastrofe-climatica-en-todo-el-pais-y-activa-coordinacion-de-las-fuerzas-armadas-para-enfrentar-la-emergencia/'),
  hoy: src('Diario HOY', '2026-12-27', 'https://www.hoy.com.py/nacionales/2026/12/27/casi-250000-familias-afectadas-y-mas-de-51000-evacuados-por-la-crecida', 1),
  efe: src('EFE en Infobae', '2026-12-28', 'https://www.infobae.com/america/agencias/2026/12/28/nivel-del-rio-paraguay-sigue-subiendo-en-asuncion-donde-mas-familias-quedan-damnificadas/', 1),
  lnSen: src('La Nación (Paraguay)', '2026-12-27', 'https://www.lanacion.com.py/pais/2026/12/27/la-sen-intensifica-asistencia-ante-inundaciones-que-afectan-a-casi-46000-familias/', 1),
  lnCde: src('La Nación (Paraguay)', '2026-12-22', 'https://www.lanacion.com.py/pais/2026/12/22/cde-nivel-del-rio-parana-llego-a-120-metros-y-sube-a-170-las-familias-en-albergues/', 1),
  asu: src('Portal Municipal de Emergencia, Asunción', '2026-12-28', 'https://emergencia.asuncion.gov.py/'),
  agf: src('AGENFOR, Gobierno de Formosa', '2026-12-28', 'https://agenfor.com.ar/2026/12/el-gobierno-de-formosa-habilito-nuevos-centros-de-evacuacion-para-reforzar-la-asistencia-ante-la-emergencia-hidrica/'),
  agfD: src('AGENFOR, Gobierno de Formosa', '2026-12-28', 'https://agenfor.com.ar/2026/12/el-gobierno-de-formosa-decreto-la-emergencia-hidrica-por-180-dias-en-todo-el-territorio/'),
  perfilCh: src('Perfil', '2026-10-06', 'https://www.perfil.com/noticias/nea/el-gobierno-habilito-compras-por-fuera-del-regimen-habitual-y-1500-millones-por-la-emergencia-climatica.phtml', 1),
  huarpe: src('Diario Huarpe', '2026-12-28', 'https://www.diariohuarpe.com/nota/unas-15-de-las-24-obras-hidricas-estan-paradas-en-medio-de-inundaciones-20261228230000', 1),
  neaCh: src('TODO NEA', '2026-12-28', 'https://www.todonea.com/2026/12/28/%F0%9F%94%B4-provinciales-mas-de-3-200-personas-evacuadas-en-chaco-y-14-centros-de-contencion-permanecen-abiertos/', 1),
  neaSf: src('TODO NEA', '2026-12-29', 'https://www.todonea.com/2026/12/29/crecida-del-rio-parana-supero-el-nivel-de-evacuacion-en-santa-fe-reconquista-y-coronda-y-mantiene-en-alerta-a-rosario/', 1),
  perfilCo: src('Perfil', '2026-12-23', 'https://www.perfil.com/nea/crecida-del-rio-parana-en-corrientes-hay-2.972-desplazados-y-esperan-mejoras-en-10-dias-ayTva1S6kmr6', 1),
  perfilSf: src('Perfil', '2026-12-27', 'https://www.perfil.com/sociedad/la-crecida-de-los-rios-parana-y-uruguay-afecta-a-santa-fe-y-entre-rios-hay-evacuados-y-familias-aisladas-arJGb6X6i8aZ', 1),
  misAgua: src('Gobierno de Misiones', '2026-12-28', 'https://misiones.gob.ar/crecida-del-parana-el-gobierno-de-misiones-repuso-los-equipos-danados-y-avanza-la-normalizacion-del-servicio-de-agua-potable-en-iguazu/'),
  sngr447: src('SNGR Ecuador, Resolución SNGR-447-2026', '2026-12-13', 'https://alertasecuador.gob.ec/el_nino/wp-content/uploads/2026/12/RESOLUCIO%CC%81N-Nro-SNGR-447-2026-f-signed-signed-signed-signed.pdf'),
  sngrDec: src('SNGR Ecuador, declaratorias', '2026-08-29', 'https://alertasecuador.gob.ec/el_nino/declaratorias-de-niveles-de-alertas-emergencias-y-desastres/'),
  sit143: src('SNGR Ecuador, informe 143 (copia archivada)', '2026-12-13', 'https://web.archive.org/web/20261215214453id_/https://www.gestionderiesgos.gob.ec/wp-content/uploads/2026/12/SitRep_No_143_Lluvias_29082026_al_13122026_15h30.pdf'),
  centro: src('Radio Centro', '2026-12-27', 'https://radiocentro.com.ec/el-nino-deja-108-fallecidos-y-187-972-damnificados-en-ecuador/', 1),
  kch: src('KCH FM', '2026-12-27', 'https://kchcomunicacion.com/2026/12/27/el-nino-en-ecuador-deja-108-fallecidos-y-dos-desaparecidos-por-eventos-adversos-asociados-a-las-lluvias/', 1),
  ds149: src('El Peruano, Decreto Supremo 149-2026-PCM', '2026-11-03', 'https://busquedas.elperuano.pe/dispositivo/NL/2571017-4'),
  du022: src('El Peruano, Decreto de Urgencia 022-2026', '2026-12-10', 'https://busquedas.elperuano.pe/dispositivo/EX/2582750-1'),
  ungrd: src('UNGRD Colombia', '2026-07-23', 'https://portal.gestiondelriesgo.gov.co/Paginas/Noticias/2026/Gobierno-declara-situaci%C3%B3n-de-desastre-nacional-para-anticipar-los-efectos-de-El-Ni%C3%B1o-2026-2027.aspx'),
  sinae: src('SINAE Uruguay', '2026-12-28', 'https://www.gub.uy/sistema-nacional-emergencias/comunicacion/publicaciones/informe-situacion-eventos-meteorologicos-adversos-28122026-2015-h'),
  ladiaria: src('la diaria', '2026-12-28', 'https://ladiaria.com.uy/politica/articulo/2026/12/885-personas-se-encuentran-desplazadas-de-sus-hogares-producto-de-las-inundaciones-en-el-centro-y-norte-del-pais-segun-el-sinae/', 1),
  povo: src('Espaço do Povo', '2026-12-25', 'https://espacodopovo.com.br/chuvas-63-cidades-mato-grosso-do-sul/', 1),
  midr5: src('MIDR Brasil', '2026-12-28', 'https://www.gov.br/mdr/pt-br/noticias/reconhecida-emergencia-em-cinco-cidades-afetadas-por-desastres-em-mato-grosso-do-sul'),
  midr11: src('MIDR Brasil', '2026-12-24', 'https://www.gov.br/mdr/pt-br/noticias/reconhecida-emergencia-em-11-cidades-afetadas-por-desastres-3'),
  midr20: src('MIDR Brasil', '2026-12-23', 'https://www.gov.br/mdr/pt-br/noticias/reconhecida-emergencia-em-20-cidades-afetadas-por-desastres-3'),
  planalto: src('Rádio Planalto', '2026-12-27', 'https://rdplanalto.com/tres-rios-do-rs-tem-risco-de-inundacao-e-cidade-decreta-situacao-de-emergencia-devido-a-temporais/', 1),
  agorars: src('Agora RS', '2026-12-28', 'https://agorars.com/agora-no-tempo/sobe-para-tres-numero-de-mortes-temporais-rs/', 1),
  litoral: src('Agora Litoral', '2026-12-28', 'https://agoralitoral.com.br/2026/12/28/fim-de-ano-com-enchente-no-rio-grande-do-sul-veja-a-situacao-por-cidades/', 1),
  alegrete: src('Alegrete Tudo', '2026-12-28', 'https://www.alegretetudo.com.br/enchente-em-alegrete-mais-de-900-pessoas-ja-estao-fora-de-suas-residencias/', 1),
  pana: src('Radio Panamericana', '2026-12-27', 'https://www.panamericana.bo/news/article-34567a19', 1),
  deber: src('El Deber', '2026-12-28', 'https://eldeber.com.bo/pais/bolivia-suma-19-fallecidos-cinco-desaparecidos-emergencias-climaticas_1798478023', 1),
};

// Nombre de la medida
const N = {
  cat: s4('Catástrofe climática', 'Climate catastrophe', 'Catástrofe climática', '기후 재난 선포'),
  eme: s4('Estado de emergencia', 'State of emergency', 'Situação de emergência', '비상사태'),
  hid: s4('Emergencia hídrica', 'Water emergency', 'Emergência hídrica', '홍수 비상사태'),
  nac: s4('Emergencia nacional', 'National emergency', 'Emergência nacional', '국가 비상사태'),
  roja: s4('Alerta roja por El Niño', 'Red alert for El Niño', 'Alerta vermelho pelo El Niño', '엘니뇨 적색경보'),
  dis: s4('Situación de desastre nacional por El Niño', 'National disaster situation for El Niño', 'Situação de desastre nacional pelo El Niño', '엘니뇨 국가 재난 상황'),
  dep: s4('Desastre departamental', 'Departmental disaster', 'Desastre departamental', '주 재난 선포'),
  evac: s4('Evacuación obligatoria en más de 20 sectores', 'Mandatory evacuation in more than 20 sectors', 'Evacuação obrigatória em mais de 20 setores', '20여 구역 의무 대피령'),
  fed: s4('Emergencia reconocida por el Gobierno federal', 'Emergency recognised by the federal government', 'Emergência reconhecida pelo governo federal', '연방정부가 인정한 비상사태'),
};
const ext = s4('Se puede prorrogar.', 'It can be extended.', 'Pode ser prorrogado.', '연장될 수 있습니다.');
const canton = (area, d, to) => ({ cc: 'EC', area, n: N.eme, d, to, src: S.sit143 });

const decl = [
  { cc: 'PY', n: N.cat, act: 'Decreto 7387', d: '2026-12-23', dur: 120, say: ext, src: S.presi },
  { cc: 'PY', area: 'Asunción, Central, Cordillera, Presidente Hayes, Boquerón, Alto Paraguay', n: N.eme, act: 'Decreto 7320', d: '2026-12-09', dur: 30, src: src('Pulso Paraguayo', '2026-12-10', 'https://pulsoparaguayo.com/emergencia-por-el-temporal-que-dice-el-decreto-7320-hasta-cuando-rige-y-a-quien-pedir-ayuda-si-tu-casa-se-dano/', 1) },
  { cc: 'AR', area: 'Formosa', n: N.hid, act: 'Decreto 340/26', d: '2026-12-22', dur: 180, say: ext, src: S.agfD },
  { cc: 'AR', area: 'Chaco', n: s4('Emergencia por lluvias e inundaciones', 'Rain and flood emergency', 'Emergência por chuvas e inundações', '폭우·홍수 비상사태'), act: 'Decreto 2352/26', d: '2026-10-05', to: '2027-01-31', src: S.perfilCh },
  { cc: 'EC', n: N.nac, act: 'Resolución SNGR-447-2026', d: '2026-12-13', dur: 90, src: S.sngr447 },
  { cc: 'EC', n: N.roja, act: 'Resolución SNGR-238-2026', d: '2026-08-29', src: S.sngrDec },
  { cc: 'EC', area: 'Esmeraldas', n: N.evac, act: 'Resolución 012-COE-P-ESM-2026', d: '2026-12-27', dur: 30, src: src('La República EC', '2026-12-27', 'https://www.larepublica.ec/blog/2026/12/27/ordenan-evacuacion-obligatoria-en-mas-de-20-sectores-de-esmeraldas-por-riesgo-ante-el-nino/', 1), dn: 1 },
  { cc: 'EC', area: 'Guayas', n: s4('Alerta roja', 'Red alert', 'Alerta vermelho', '적색경보'), d: '2026-09-04', src: S.sit143 },
  canton(s4('Provincia de Esmeraldas', 'Esmeraldas province', 'Província de Esmeraldas', '에스메랄다스주'), '2026-10-07', '2027-01-05'), canton(s4('Cantón Esmeraldas', 'Esmeraldas canton', 'Cantão Esmeraldas', '에스메랄다스 칸톤'), '2026-09-29', '2027-01-26'), canton('Muisne, Esmeraldas', '2026-10-04', '2027-02-01'),
  canton('Salitre, Guayas', '2026-12-08', '2027-03-09'), canton('Milagro, Guayas', '2026-11-16', '2027-01-17'), canton('Manta, Manabí', '2026-12-07', '2027-03-07'), canton('Chone, Manabí', '2026-12-02', '2027-01-31'), canton('San Vicente, Manabí', '2026-11-29', '2027-01-28'),
  canton('Babahoyo, Los Ríos', '2026-11-23', '2027-02-21'), canton('Ventanas, Los Ríos', '2026-11-23', '2027-01-22'), canton('Mocache, Los Ríos', '2026-11-27', '2027-01-26'), canton('Santa Elena', '2026-11-11', '2027-01-10'), canton('Las Lajas, El Oro', '2026-11-02', '2027-01-01'),
  { cc: 'PE', n: s4('Estado de emergencia por lluvias en distritos de 25 regiones', 'State of emergency for rain in districts of 25 regions', 'Estado de emergência por chuvas em distritos de 25 regiões', '25개 지역 일부 구역 폭우 비상사태'), act: 'Decreto Supremo 149-2026-PCM', d: '2026-11-03', dur: 60, src: S.ds149 },
  { cc: 'CO', n: N.dis, act: 'Decreto 0802 de 2026', d: '2026-07-23', dur: 365, src: S.ungrd },
  { cc: 'UY', area: 'Artigas', n: s4('Emergencia departamental por el río Cuareim', 'Departmental emergency for the Cuareim river', 'Emergência departamental pelo rio Quaraí', '콰레임강 홍수 주 비상사태'), d: '2026-12-28', to: '2026-12-30', dn: 1, src: S.ladiaria },
  { cc: 'BR', area: 'Mato Grosso do Sul', n: N.eme, act: 'Decreto Estadual E 104/2026', d: '2026-12-15', dur: 180, src: S.povo },
  { cc: 'BR', area: 'Mato Grosso do Sul: Amambai, Caracol, Deodápolis, Fátima do Sul, Miranda', n: N.fed, d: '2026-12-28', src: S.midr5 },
  { cc: 'BR', area: 'Rio Grande do Sul: Rosário do Sul', n: N.eme, d: '2026-12-27', dur: 180, src: S.planalto },
  { cc: 'BR', area: 'Rio Grande do Sul: Quaraí', n: N.eme, d: '2026-12-28', dn: 1, src: S.litoral },
  { cc: 'BR', area: 'Paraná: Perobal, Tapejara', n: N.fed, d: '2026-12-24', src: S.midr11 },
  { cc: 'BR', area: 'Santa Catarina: Águas Frias, Caxambu do Sul, Cordilheira Alta', n: N.fed, d: '2026-12-23', src: S.midr20 },
  { cc: 'BO', area: 'La Paz', n: N.dep, d: '2026-12-26', src: S.pana },
];

// Quién da la cifra: nombres propios, sin traducir.
const figs = [
  { cc: 'PY', d: '2026-12-27', by: s4('Gobierno Nacional', 'National government', 'Governo nacional', '중앙정부'), v: { dead: 28, evac: 51000, affected: 249475, fam: 49895, shel: 260 }, src: S.hoy },
  { cc: 'PY', area: 'Asunción', d: '2026-12-28', by: 'Municipalidad de Asunción', v: { insh: 44849, shel: 174 }, src: S.efe },
  { cc: 'PY', area: 'Concepción', d: '2026-12-28', by: 'EFE', v: { insh: 7000, shel: 70 }, src: S.efe },
  { cc: 'AR', d: '2026-12-26', by: 'Agencia Federal de Emergencias', v: { evac: 6391, affected: 18141 }, src: S.huarpe },
  { cc: 'AR', area: 'Formosa', d: '2026-12-26', by: 'Agencia Federal de Emergencias', v: { affected: 11750 }, src: S.huarpe },
  { cc: 'AR', area: 'Chaco', d: '2026-12-28', by: s4('Gobierno del Chaco', 'Chaco government', 'Governo do Chaco', '차코 주정부'), v: { evac: 3238, insh: 478, shel: 14 }, src: S.neaCh },
  { cc: 'AR', area: 'Corrientes', d: '2026-12-23', by: s4('Defensa Civil de Corrientes', 'Corrientes civil defence', 'Defesa Civil de Corrientes', '코리엔테스 민방위'), v: { evac: 2972 }, src: S.perfilCo },
  { cc: 'AR', area: s4('Ciudad de Santa Fe', 'Santa Fe city', 'Cidade de Santa Fe', '산타페시'), d: '2026-12-28', by: 'Municipalidad de Santa Fe', v: { insh: 394, shel: 3 }, src: S.neaSf },
  { cc: 'EC', d: '2026-12-27', by: 'SNGR', v: { dead: 108, missing: 2, injured: 90, affected: 188808, dam: 187972 }, src: S.centro },
  { cc: 'EC', d: '2026-12-26', by: 'SNGR', v: { insh: 2288, shel: 42, home: 92657 }, src: S.kch },
  // Por provincia la SNGR da un solo número, "personas impactadas": suma afectadas y damnificadas, por eso no se compara con las 188.808 afectadas del país.
  ...[['Los Ríos', 117449], ['Guayas', 78808], ['Manabí', 71727], ['Esmeraldas', 52792]].map(([area, hit]) => ({ cc: 'EC', area, d: '2026-12-27', by: 'SNGR', v: { hit }, src: S.centro })),
  ...[['El Oro', 20822], ['Santa Elena', 12200]].map(([area, hit]) => ({ cc: 'EC', area, d: '2026-12-26', by: 'SNGR', v: { hit }, src: S.kch })),
  { cc: 'PE', area: s4('Puno: huaico por las lluvias en San Gabán', 'Puno: landslide after heavy rain in San Gabán', 'Puno: deslizamento causado pelas chuvas em San Gabán', '푸노: 산가반 폭우로 인한 산사태'), d: '2026-12-27', by: s4('Autoridades de Perú', 'Peruvian authorities', 'Autoridades do Peru', '페루 당국'), v: { dead: 79 }, src: src('Infobae', '2026-12-28', 'https://www.infobae.com/peru/2026/12/28/huaico-en-san-gaban-todavia-faltan-encontrar-seis-o-siete-cuerpos-afirmo-keiko-fujimori/', 1) },
  { cc: 'PE', area: s4('Huancavelica: deslizamiento en Ascensión', 'Huancavelica: landslide in Ascensión', 'Huancavelica: deslizamento em Ascensión', '우앙카벨리카: 아센시온 산사태'), d: '2026-12-19', by: 'INDECI', v: { dead: 21, missing: 7, home: 65 }, src: src('INDECI Perú', '2026-12-19', 'https://www.gob.pe/institucion/indeci/noticias/1490344-autoridades-continuan-labores-de-busqueda-y-rescate-tras-deslizamiento-en-el-distrito-de-ascension-huancavelica') },
  { cc: 'PE', area: s4('Provincia de Piura', 'Piura province', 'Província de Piura', '피우라 지방'), d: '2026-12-21', by: 'Municipalidad Provincial de Piura', v: { home: 4452 }, src: src('El Tiempo (Piura)', '2026-12-21', 'https://eltiempo.pe/local/albergues-bajo-filtro-dejan-en-espera-a-familias-damnificadas-en-piura/', 1) },
  { cc: 'PE', area: 'Tumbes, Piura y Lambayeque', d: '2026-12-01', by: 'INDECI', v: { affected: 6192, dam: 781 }, src: S.du022 },
  { cc: 'UY', d: '2026-12-28', by: 'SINAE', v: { evac: 2827, home: 849 }, src: S.sinae },
  ...[['Artigas', 2441, 720], ['Durazno', 144, 48], ['Paysandú', 107, 36], ['Salto', 99, 33], ['Soriano', 36, 12]].map(([area, evac, home]) => ({ cc: 'UY', area, d: '2026-12-28', by: 'SINAE', v: { evac, home }, src: S.sinae })),
  { cc: 'BR', area: 'Rio Grande do Sul', d: '2026-12-28', by: 'Defesa Civil RS', v: { dead: 3, injured: 3, evac: 1143, insh: 243, affected: 34502 }, src: S.agorars },
  { cc: 'BR', area: 'Rio Grande do Sul: Alegrete', d: '2026-12-28', by: 'Defesa Civil de Alegrete', v: { evac: 931, insh: 128 }, src: S.alegrete },
  { cc: 'BR', area: 'Mato Grosso do Sul', d: '2026-12-23', by: 'Defesa Civil MS', v: { dead: 2, evac: 976 }, src: S.povo },
  { cc: 'BO', d: '2026-12-28', by: s4('Viceministerio de Defensa Civil', 'Vice-Ministry of Civil Defence', 'Vice-Ministério de Defesa Civil', '민방위 차관실'), v: { dead: 19, missing: 5 }, src: S.deber },
  { cc: 'BO', area: 'La Paz', d: '2026-12-28', by: s4('Viceministerio de Defensa Civil', 'Vice-Ministry of Civil Defence', 'Vice-Ministério de Defesa Civil', '민방위 차관실'), v: { dead: 10 }, src: S.deber },
];

// Refugios de lugares que no son una zona nuestra, o de toda una provincia. Los de Formosa y Clorinda están en config/local.js.
const conf = s4('Confirmá por teléfono que siga abierto.', 'Call to confirm it is still open.', 'Confirme por telefone se continua aberto.', '아직 열려 있는지 전화로 확인하세요.');
const ale = name => ({ cc: 'BR', area: 'Rio Grande do Sul', town: 'Alegrete', name, by: 'Defesa Civil de Alegrete', tel: '(55) 3120-1065', src: S.alegrete });
const esm = (name, town) => ({ cc: 'EC', area: 'Esmeraldas', town, name, src: S.kch });
const f911 = s4('Llamá antes al 911: te asignan el centro y el traslado.', 'Call 911 first: they assign the centre and transport.', 'Ligue antes para o 911: eles indicam o centro e o transporte.', '먼저 911에 전화하면 대피소와 이동편을 정해 줍니다.');
const shelters = [
  { cc: 'PY', area: 'Asunción', name: s4('Lista y mapa de refugios de Asunción', 'List and map of shelters in Asunción', 'Lista e mapa de abrigos de Assunção', '아순시온 대피소 목록과 지도'), page: 1, by: 'Municipalidad de Asunción', note: s4('Cambia todos los días: mirá la lista de la Municipalidad.', 'It changes every day: check the city’s own list.', 'Muda todos os dias: veja a lista da prefeitura.', '매일 바뀌므로 시청 목록을 확인하세요.'), src: S.asu },
  { cc: 'PY', area: 'Concepción', town: 'Concepción', name: 'Regimiento de Infantería N.º 10 (carpas)', by: 'SEN', src: S.lnSen },
  { cc: 'PY', area: 'Central', town: 'Villeta', name: 'Iglesia La Barca', by: 'SEN', src: S.lnSen },
  { cc: 'PY', area: 'Alto Paraná', town: 'Ciudad del Este', name: 'Capilla San Rafael, parroquias San Agustín e Inmaculada Concepción, barrio Remansito', by: 'COE de Ciudad del Este', note: conf, src: S.lnCde },
  { cc: 'AR', area: 'Formosa', town: 'Tatané', name: 'Centro de evacuación de Tatané', tel: '911', note: f911, src: S.agf },
  { cc: 'AR', area: 'Formosa', town: 'Yataí', name: 'Centro de evacuación del acceso a Yataí', tel: '911', note: f911, src: S.agf },
  { cc: 'AR', area: 'Chaco', town: 'Puerto Vilelas', name: 'Kagiva', by: 'Gobierno del Chaco', src: S.neaCh },
  { cc: 'AR', area: 'Chaco', town: 'Colonia Benítez', name: 'San Pedro Pescador y Antequeras', by: 'Gobierno del Chaco', src: S.neaCh },
  { cc: 'AR', area: 'Santa Fe', town: 'Santa Fe', name: 'Alto Verde, Colastiné Sur y Colastiné Norte', by: 'Municipalidad de Santa Fe', tel: '0800 777 5000', src: S.perfilSf },
  { cc: 'AR', area: 'Corrientes', town: 'Corrientes', name: 'Escuelas N.º 293 y N.º 299', note: conf, src: S.perfilCo },
  { cc: 'AR', area: 'Corrientes', town: 'San Luis del Palmar', name: 'Centro Cultural, Casa Carita, salón del barrio San Miguel, Polideportivo', by: 'Gobierno de Corrientes', note: conf, src: S.perfilCo },
  { cc: 'AR', area: 'Entre Ríos', town: 'Paraná', name: 'Mirador de Bajada Grande', src: S.perfilSf },
  { cc: 'AR', area: 'Entre Ríos', town: 'La Paz, El Quebracho', name: 'Escuela Agrotécnica N.º 151', src: S.perfilSf },
  { cc: 'AR', area: 'Entre Ríos', town: 'Concordia', name: 'Carretera La Cruz y Carriego', src: S.perfilSf },
  esm('Unidad Educativa Margarita Cortés', 'Esmeraldas'), esm('Colegio Tabiazo', 'Tabiazo'), esm('Unidad Educativa Atacames', 'Atacames'), esm('Casa de Acogida de Boca del Sucio', 'Muisne'),
  { cc: 'PE', area: 'Piura', town: 'Tambogrande', name: 'Teatro Municipal y Los Almendros', src: src('INDECI Perú', '2026-12-28', 'https://www.gob.pe/institucion/indeci/noticias/1492603-indeci-entrego-donaciones-alimentarias-a-familias-afectadas-por-lluvias-intensas-en-tambogrande-piura') },
  { cc: 'PE', area: 'Piura', town: 'Piura', name: 'Los Algarrobos (carpas)', src: src('La Razón', '2026-12-24', 'https://larazon.pe/piura-rescatan-a-480-personas-atrapadas-por-inundaciones-tras-intensas-lluvias/', 1) },
  ale('Ginásio da Escola Eurípedes Brasil Milano'), ale('Ginásio da Escola Honório Lemes'), ale('Igreja Quadrangular'), ale('Berçário Industrial'), ale('Exército de Salvação'), ale('Escola de Samba Retimistas'),
  { cc: 'BR', area: 'Rio Grande do Sul', town: 'Rosário do Sul', name: 'Ginásio Oliveira Thaddeo', by: 'Defesa Civil', src: S.litoral },
  { cc: 'BR', area: 'Rio Grande do Sul', town: 'Dom Pedrito', name: 'Parque Juventino Corrêa de Moura', src: S.litoral },
];

// Contactos que no son el número nacional de emergencias (esos están en config/local.js, PHONES).
const cec = (area, tel, slug) => ({ cc: 'UY', area, n: s4('Comité de Emergencias (Cecoed)', 'Emergency committee (Cecoed)', 'Comitê de Emergências (Cecoed)', '주 재난대책본부(Cecoed)'), tel, src: src('SINAE Uruguay', '2026-12-29', `https://www.gub.uy/sistema-nacional-emergencias/sinae-en-el-pais/comite-departamental-${slug}`) });
const dc = s4('Defensa Civil', 'Civil defence', 'Defesa Civil', '민방위(재난 대응)');
const tels = [
  { cc: 'AR', area: 'Formosa', n: s4('Para evacuar: traslado y lugar en un centro', 'To evacuate: transport and a place in a centre', 'Para evacuar: transporte e vaga em um centro', '대피 요청: 이동편과 대피소 배정'), tel: '911', src: S.agf },
  { cc: 'AR', area: s4('Ciudad de Santa Fe', 'Santa Fe city', 'Cidade de Santa Fe', '산타페시'), n: s4('Emergencias de la Municipalidad', 'City emergency line', 'Emergências da prefeitura', '시청 긴급 전화'), tel: '0800 777 5000', src: S.perfilSf },
  { cc: 'AR', area: 'Puerto Iguazú', n: s4('Falta de agua potable (IMAS)', 'No drinking water (IMAS)', 'Falta de água potável (IMAS)', '식수 공급 문제(IMAS)'), tel: '3757 311672', wa: '5493757311672', src: S.misAgua },
  { cc: 'PE', n: s4('INDECI, central de Lima', 'INDECI, Lima switchboard', 'INDECI, central de Lima', 'INDECI 리마 대표전화'), tel: '(01) 225-9898', src: src('INDECI Perú', '2026-12-29', 'https://www.gob.pe/institucion/indeci/contacto-y-numeros-de-emergencias') },
  { cc: 'CO', n: s4('UNGRD, atención de 8 a 17', 'UNGRD, 8:00 to 17:00', 'UNGRD, das 8h às 17h', 'UNGRD, 8~17시'), tel: '01-8000-113200', src: src('UNGRD Colombia', '2026-12-29', 'https://portal.gestiondelriesgo.gov.co/') },
  { cc: 'EC', n: s4('Cruz Roja: buscar a un familiar', 'Red Cross: find a relative', 'Cruz Vermelha: procurar um familiar', '적십자: 가족 찾기'), tel: '+593 985956683', src: src('Cruz Roja Ecuatoriana', '2026-12-29', 'https://cruzroja.org.ec/') },
  cec('Artigas', '4772 4449', 'artigas'), cec('Salto', '4732 7359', 'salto'), cec('Paysandú', '4722 1505', 'paysandu'), cec('Río Negro', '4562 4435', 'rio-negro'), cec('Soriano', '4532 6645', 'soriano'), cec('Durazno', '4363 3693', 'durazno'), cec('Tacuarembó', '4632 4671', 'tacuarembo'), cec('Treinta y Tres', '4452 0758', 'treinta-y-tres'), cec('Cerro Largo', '098 984 797', 'cerro-largo'), cec('Rivera', '4623 1900', 'rivera'), cec('Montevideo', '2487 6877', 'montevideo'), cec('Canelones', '0800 2022', 'canelones'),
  { cc: 'BR', area: 'Rio Grande do Sul', n: s4('Defensa Civil del estado, centro de operaciones', 'State civil defence, operations centre', 'Defesa Civil RS, centro de operações', '주 민방위 상황실'), tel: '(51) 98538-2421', src: src('Defesa Civil RS', '2026-12-29', 'https://www.defesacivil.rs.gov.br/noticias') },
  { cc: 'BR', area: 'Rio Grande do Sul: Alegrete', n: dc, tel: '(55) 3120-1065', src: S.alegrete },
  { cc: 'BR', area: 'Rio Grande do Sul: Quaraí', n: dc, tel: '(55) 3423-1401', src: S.agorars },
  { cc: 'CL', n: s4('CONAF: incendios forestales', 'CONAF: wildfires', 'CONAF: incêndios florestais', 'CONAF: 산불 신고'), tel: '130', src: src('CONAF Chile', '2026-12-29', 'https://www.conaf.cl/') },
];

const aid = [
  { cc: 'PY', area: 'Concepción', d: '2026-12-28', n: s4('Víveres, carpas y materiales de Itaipú', 'Food, tents and materials from Itaipú', 'Alimentos, barracas e materiais de Itaipu', '이타이푸의 식료품·천막·자재'), say: s4('6.000 kits de víveres, 500 colchones y 500 carpas. Prevé chapas y maderas, y reparar las cuatro estaciones de bombeo cuando baje el río.', '6,000 food kits, 500 mattresses and 500 tents. Roofing sheets and timber are planned, and repairs to the four pumping stations once the river drops.', '6.000 kits de alimentos, 500 colchões e 500 barracas. Prevê telhas e madeira, e o conserto das quatro estações de bombeamento quando o rio baixar.', '식료품 6,000세트, 매트리스 500개, 천막 500동. 지붕재와 목재도 보낼 예정이며, 물이 빠지면 펌프장 4곳을 수리합니다.'), src: src('Itaipú Binacional', '2026-12-28', 'https://www.itaipu.gov.py/noticias/responsabilidad-social/itaipu-enviara-mas-viveres-a-concepcion-y-financiara-obras-en-estaciones-de-bombeo') },
  { cc: 'PY', d: '2026-12-11', n: s4('Créditos para pequeñas empresas afectadas', 'Loans for affected small businesses', 'Crédito para pequenas empresas afetadas', '피해 소상공인 대출'), say: s4('Jepytaso Mipymes, del Ministerio de Industria y Comercio con el CAH: hasta 50 millones de guaraníes, a 36 meses.', 'Jepytaso Mipymes, from the Ministry of Industry and Commerce with CAH: up to 50 million guaraníes over 36 months.', 'Jepytaso Mipymes, do Ministério da Indústria e Comércio com o CAH: até 50 milhões de guaranis, em 36 meses.', '산업통상부와 CAH의 Jepytaso Mipymes: 최대 5천만 과라니, 36개월.'), src: src('PymeNoticias', '2026-12-13', 'https://www.pymenoticias.com/post/paraguay-creditos-mipymes-inundaciones-temporal', 1) },
  { cc: 'AR', d: '2026-12-22', n: s4('Fondos nacionales (ATN) para cinco provincias', 'National funds (ATN) for five provinces', 'Recursos nacionais (ATN) para cinco províncias', '5개 주에 국가 지원금(ATN)'), say: s4('19.500 millones de pesos: Córdoba 5.000; Formosa, Misiones y Chaco 4.000 cada una; Corrientes 2.500. Los reciben las provincias, no las familias.', '19.5 billion pesos: Córdoba 5; Formosa, Misiones and Chaco 4 each; Corrientes 2.5. It goes to the provinces, not to families.', '19,5 bilhões de pesos: Córdoba 5; Formosa, Misiones e Chaco 4 cada; Corrientes 2,5. Vai para as províncias, não para as famílias.', '총 195억 페소: 코르도바 50억, 포모사·미시오네스·차코 각 40억, 코리엔테스 25억. 가정이 아니라 주정부가 받습니다.'), src: S.huarpe },
  { cc: 'AR', area: 'Puerto Iguazú', d: '2026-12-28', n: s4('Vuelve el agua potable', 'Drinking water returning', 'Volta da água potável', '식수 공급 복구'), say: s4('Una planta trabaja al 75 % y otra al 100 %. Puede haber cortes en algunos barrios.', 'One plant is running at 75% and another at 100%. Some neighbourhoods may have cuts.', 'Uma estação opera a 75% e outra a 100%. Pode haver cortes em alguns bairros.', '정수장 한 곳은 75%, 다른 한 곳은 100% 가동 중입니다. 일부 동네는 단수될 수 있습니다.'), src: S.misAgua },
  { cc: 'EC', d: '2026-12-26', n: s4('Bono de contingencia', 'Emergency grant', 'Auxílio emergencial', '긴급 지원금'), say: s4('76.540 bonos habilitados en 17 provincias. Se paga una sola vez, después de que la SNGR registra el daño.', '76,540 grants approved in 17 provinces. It is paid once, after SNGR records the damage.', '76.540 auxílios liberados em 17 províncias. É pago uma única vez, depois que a SNGR registra o dano.', '17개 주에서 76,540건 승인. SNGR이 피해를 등록한 뒤 한 번 지급합니다.'), src: S.kch },
  { cc: 'PE', d: '2026-12-22', n: s4('Bono de S/ 500 para familias damnificadas', 'S/ 500 grant for affected families', 'Auxílio de S/ 500 para famílias atingidas', '피해 가정 500솔 지원금'), say: s4('Una sola vez, para familias registradas en la evaluación de daños (EDAN) de los distritos en emergencia. Paga el Midis por medio de Pensión 65.', 'Paid once to families registered in the damage assessment (EDAN) in districts under emergency. Paid by Midis through Pensión 65.', 'Uma única vez, para famílias registradas na avaliação de danos (EDAN) dos distritos em emergência. Paga pelo Midis por meio do Pensión 65.', '비상사태 구역에서 피해조사(EDAN)에 등록된 가정에 한 번 지급합니다. Midis가 Pensión 65를 통해 지급합니다.'), src: src('El Peruano', '2026-12-22', 'https://elperuano.pe/noticia/311633-bono-de-s-500-oficializan-entrega-de-ayuda-para-familias-damnificadas-por-intensas-lluvias') },
  { cc: 'PE', d: '2026-12-20', n: s4('Alquiler de emergencia (BAE)', 'Emergency rent support (BAE)', 'Aluguel de emergência (BAE)', '긴급 임대료 지원(BAE)'), say: s4('S/ 500 por mes, hasta dos años, para viviendas colapsadas o inhabitables.', 'S/ 500 a month for up to two years, for homes that collapsed or cannot be lived in.', 'S/ 500 por mês, por até dois anos, para casas destruídas ou inabitáveis.', '무너지거나 살 수 없게 된 주택에 월 500솔, 최대 2년.'), src: src('Infopress', '2026-12-20', 'https://infopress.pe/economia/bono-de-s-500-para-damnificados-por-lluvias-gobierno-aprueba-284-nuevos-beneficiarios-en-nueve-regiones/', 1) },
  { cc: 'BR', d: '2026-11-25', n: s4('Retiro del FGTS', 'FGTS withdrawal', 'Saque do FGTS', 'FGTS(퇴직기금) 인출'), say: s4('Si el estado o el Gobierno federal reconoce la emergencia de tu municipio, puede habilitarse el retiro del FGTS y créditos para agricultores.', 'If the state or federal government recognises your town’s emergency, FGTS withdrawals and loans for farmers may open.', 'Se o estado ou o governo federal reconhecer a emergência do seu município, o saque do FGTS e o crédito para agricultores podem ser liberados.', '주정부나 연방정부가 해당 시의 비상사태를 인정하면 FGTS 인출과 농민 대출이 가능해질 수 있습니다.'), src: src('Defesa Civil do Paraná', '2026-11-25', 'https://www.defesacivil.pr.gov.br/Noticia/Temporais-Estado-homologa-decretos-de-Situacao-de-Emergencia-de-tres-municipios') },
  { cc: 'BR', area: 'Mato Grosso do Sul', d: '2026-12-24', n: s4('Fondos federales para la respuesta', 'Federal funds for the response', 'Repasse federal para a resposta', '연방정부 대응 자금'), say: s4('R$ 1,75 millones transferidos al estado.', 'R$ 1.75 million transferred to the state.', 'R$ 1,75 milhão transferido ao estado.', '주정부에 175만 헤알을 보냈습니다.'), src: src('MIDR Brasil', '2026-12-24', 'https://www.gov.br/mdr/pt-br/noticias/autorizado-repasse-de-r-1-7-milhao-para-mato-grosso-do-sul') },
  { cc: 'UY', area: 'Paysandú', d: '2026-12-24', n: s4('Materiales para viviendas dañadas', 'Materials for damaged homes', 'Materiais para casas danificadas', '파손 주택 자재 지원'), say: s4('Chapas, tirantes, ladrillos y portland para hogares dañados por el viento.', 'Roofing sheets, beams, bricks and cement for homes damaged by wind.', 'Telhas, vigas, tijolos e cimento para casas danificadas pelo vento.', '강풍 피해 가정에 지붕재, 각목, 벽돌, 시멘트를 지급합니다.'), src: src('Intendencia de Paysandú', '2026-12-24', 'https://www.paysandu.gub.uy/2026/12/24/cecoed-realizo-puesta-a-punto-tras-fuerte-viento-que-azoto-a-paysandu/') },
  { cc: 'BO', area: 'La Paz', d: '2026-12-28', n: s4('Bs 100 millones para atender los daños', 'Bs 100 million for damage response', 'Bs 100 milhões para atender os danos', '피해 대응에 1억 볼리비아노'), say: s4('Bs 78 millones van a los municipios, para maquinaria, combustible y caminos.', 'Bs 78 million goes to municipalities, for machinery, fuel and roads.', 'Bs 78 milhões vão para os municípios, para máquinas, combustível e estradas.', '이 가운데 7,800만 볼리비아노는 장비·연료·도로 복구용으로 시에 보냅니다.'), src: src('eju.tv', '2026-12-28', 'https://eju.tv/2026/12/agenda-informativa-lluvias-golpean-a-cinco-departamentos-y-mantienen-la-emergencia-trump-justifica-ataque-a-objetivos-militares-en-cuba/', 1) },
];

// abroad: true = la página dice que recibe donaciones desde el exterior · false = solo del país · sin dato = la página no lo dice. cosas: 1 = no recibe dinero.
const gen = s4('Fondo general de emergencias; no es solo para estas inundaciones.', 'General emergency fund; not only for these floods.', 'Fundo geral de emergências; não é só para estas inundações.', '일반 긴급구호 기금이며 이번 홍수 전용은 아닙니다.');
const don = [
  { cc: null, n: s4('Federación Internacional de la Cruz Roja (IFRC)', 'International Federation of Red Cross (IFRC)', 'Federação Internacional da Cruz Vermelha (IFRC)', '국제적십자사연맹(IFRC)'), u: 'https://www.ifrc.org/donate', say: s4('Fondo general o una emergencia de su lista. En diciembre de 2026 financiaba operaciones por inundaciones en Paraguay, Argentina y Ecuador.', 'General fund or an emergency on its list. In December 2026 it was funding flood operations in Paraguay, Argentina and Ecuador.', 'Fundo geral ou uma emergência da lista. Em dezembro de 2026 financiava operações por inundações no Paraguai, na Argentina e no Equador.', '일반 기금 또는 목록의 재난을 고를 수 있습니다. 2026년 12월에 파라과이·아르헨티나·에콰도르 홍수 대응을 지원했습니다.'), abroad: true, d: '2026-12-29' },
  { cc: null, n: s4('UN Crisis Relief (OCHA, Naciones Unidas)', 'UN Crisis Relief (OCHA, United Nations)', 'UN Crisis Relief (OCHA, Nações Unidas)', 'UN Crisis Relief(유엔 OCHA)'), u: 'https://crisisrelief.un.org/en/', say: s4('Fondos humanitarios de la ONU para todo el mundo.', 'UN humanitarian funds for the whole world.', 'Fundos humanitários da ONU para o mundo todo.', '전 세계를 대상으로 하는 유엔 인도적 지원 기금입니다.'), d: '2026-12-29' },
  { cc: null, n: s4('Programa Mundial de Alimentos (WFP, Naciones Unidas)', 'World Food Programme (WFP, United Nations)', 'Programa Mundial de Alimentos (WFP, Nações Unidas)', '유엔 세계식량계획(WFP)'), u: 'https://donate.wfp.org/', say: s4('Alimentos para familias en emergencias de todo el mundo.', 'Food for families in emergencies around the world.', 'Alimentos para famílias em emergências no mundo todo.', '전 세계 재난 피해 가정에 식량을 지원합니다.'), abroad: true, d: '2026-12-29' },
  { cc: 'PY', n: 'UNICEF Paraguay', u: 'https://help.unicef.org/lac/paraguay/emergencias', say: s4('Campaña por estas inundaciones, para chicos y familias. Aporte mensual en guaraníes.', 'Campaign for these floods, for children and families. Monthly gift in guaraníes.', 'Campanha por estas inundações, para crianças e famílias. Doação mensal em guaranis.', '이번 홍수 피해 어린이와 가정을 위한 모금입니다. 과라니로 매달 후원합니다.'), d: '2026-12-29' },
  { cc: 'PY', n: 'Municipalidad de Asunción', u: 'https://emergencia.asuncion.gov.py/', say: s4('No recibe dinero: agua, alimentos, abrigo y materiales, en los puntos que publica su portal.', 'It does not take money: water, food, clothing and materials, at the points listed on its site.', 'Não recebe dinheiro: água, alimentos, agasalhos e materiais, nos pontos publicados no portal.', '돈은 받지 않고, 누리집에 나온 장소에서 물·식품·옷·자재를 받습니다.'), cosas: 1, d: '2026-12-28' },
  { cc: 'AR', n: 'Cruz Roja Argentina', u: 'https://www.cruzroja.org.ar/emergencias', say: gen, abroad: true, d: '2026-12-29' },
  { cc: 'EC', n: 'UNICEF Ecuador', u: 'https://unicef.org.ec/', say: s4('Campaña por las inundaciones en Ecuador. Aporte único o mensual en dólares.', 'Campaign for the floods in Ecuador. One-time or monthly gift in US dollars.', 'Campanha pelas inundações no Equador. Doação única ou mensal em dólares.', '에콰도르 홍수 모금입니다. 달러로 한 번 또는 매달 후원합니다.'), d: '2026-12-29' },
  { cc: 'EC', n: 'Cruz Roja Ecuatoriana', u: 'https://cruzroja.org.ec/donaciones/', say: gen, d: '2026-12-29' },
  { cc: 'PE', n: 'UNICEF Perú', u: 'https://help.unicef.org/peru/fen-emergencia-activa', say: s4('Campaña por El Niño 2026. El formulario pide un teléfono de Perú.', 'El Niño 2026 campaign. The form asks for a Peruvian phone number.', 'Campanha pelo El Niño 2026. O formulário pede um telefone do Peru.', '2026년 엘니뇨 모금입니다. 신청서에 페루 전화번호가 필요합니다.'), d: '2026-12-29' },
  { cc: 'CO', n: 'Cruz Roja Colombiana', u: 'https://www.cruzrojacolombiana.org/dona-dinero/', say: gen, d: '2026-12-29' },
  { cc: 'UY', n: 'Cruz Roja Uruguaya', u: 'https://cruzroja.org.uy/colaborar/', say: s4('Campaña por la sequía; la página no menciona las inundaciones.', 'Drought campaign; the page does not mention the floods.', 'Campanha pela seca; a página não menciona as inundações.', '가뭄 모금이며, 페이지에 홍수 언급은 없습니다.'), d: '2026-12-29' },
  { cc: 'CL', n: 'Cruz Roja Chilena', u: 'https://www.cruzroja.cl/donar-aqui/', say: gen, d: '2026-12-29' },
];

// Parte de la dirección de cada país, igual en todos los idiomas. feeds: países cuyos anuncios llegan solos (src/oficial.js).
const slug = { PY: 'paraguay', AR: 'argentina', EC: 'ecuador', PE: 'peru', BR: 'brasil', UY: 'uruguay', BO: 'bolivia', CO: 'colombia', CL: 'chile', VE: 'venezuela' };
const feeds = { PY: 1, AR: 1, PE: 1, UY: 1, CL: 1, CO: 1, BR: 1, EC: 1 };
export const SIT = { decl, figs, shelters, tels, aid, don, slug, feeds };
