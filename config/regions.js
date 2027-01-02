// Regiones cubiertas. `slug` es la parte de la dirección (/es/<slug>/).
// `gauge`: estación en RíoAlert/Prefectura. `manual`: se carga a mano en config/local.js.
// `marea`: el nivel lo mueven la marea y el viento del Río de la Plata más que el río: sin estimación propia ni tiempos de llegada.
// `sgb`: estación del Servicio Geológico del Brasil. `sgbId`: respaldo de la DMH en estaciones.json. `sg`: estación de Salto Grande. `seg`: cota de seguridad de esa ciudad, en metros (SINAE, 14/11/2023).
// `up`: puertos aguas arriba, del más cercano al más lejano (orden del río).
export const REGIONS = [
  // Río Paraguay
  { slug: 'concepcion', name: 'Concepción', cc: 'PY', prov: 'Concepción', river: 'Paraguay', lat: -23.406, lon: -57.434, dmh: '2000086134', up: ['porto-murtinho'] },
  { slug: 'asuncion', name: 'Asunción', cc: 'PY', prov: 'Capital', river: 'Paraguay', lat: -25.282, lon: -57.635, dmh: '2000086218', up: ['concepcion'] },
  { slug: 'clorinda', name: 'Clorinda', cc: 'AR', prov: 'Formosa', river: 'Paraguay', lat: -25.29, lon: -57.72, gauge: 'pilcomayo_paraguay', gaugeName: 'Puerto Pilcomayo', up: ['asuncion', 'concepcion'] },
  { slug: 'villeta', name: 'Villeta', cc: 'PY', prov: 'Central', river: 'Paraguay', lat: -25.509, lon: -57.562, dmh: '2000086211', up: ['clorinda', 'asuncion', 'concepcion'] },
  { slug: 'alberdi', name: 'Alberdi', cc: 'PY', prov: 'Ñeembucú', river: 'Paraguay', lat: -26.188, lon: -58.145, dmh: '2000086254', up: ['clorinda', 'asuncion', 'concepcion'] },
  { slug: 'formosa', name: 'Formosa', cc: 'AR', prov: 'Formosa', river: 'Paraguay', lat: -26.183, lon: -58.175, gauge: 'formosa_paraguay', up: ['clorinda', 'asuncion', 'concepcion'] },
  { slug: 'herradura', name: 'Herradura', cc: 'AR', prov: 'Formosa', river: 'Paraguay', lat: -26.487, lon: -58.312, ref: 'formosa', up: ['formosa', 'clorinda', 'asuncion'] },
  { slug: 'pilar', name: 'Pilar', cc: 'PY', prov: 'Ñeembucú', river: 'Paraguay', lat: -26.858, lon: -58.303, dmh: '2000086255', up: ['formosa', 'clorinda', 'asuncion'] },
  { slug: 'puerto-bermejo', name: 'Puerto Bermejo', cc: 'AR', prov: 'Chaco', river: 'Paraguay', lat: -26.926, lon: -58.506, gauge: 'bermejo_paraguay', up: ['pilar', 'formosa', 'clorinda'] },
  { slug: 'las-palmas', name: 'Las Palmas', cc: 'AR', prov: 'Chaco', river: 'Paraguay', lat: -27.118, lon: -58.642, gauge: 'las_palmas_paraguay', up: ['puerto-bermejo', 'pilar', 'formosa'] },
  { slug: 'isla-del-cerrito', name: 'Isla del Cerrito', cc: 'AR', prov: 'Chaco', river: 'Paraguay', lat: -27.289, lon: -58.61, gauge: 'isla_del_cerrito_paraguay', up: ['las-palmas', 'puerto-bermejo', 'formosa'] },
  // Río Iguazú y Paraná
  { slug: 'puerto-iguazu', name: 'Puerto Iguazú', cc: 'AR', prov: 'Misiones', river: 'Iguazú', lat: -25.593, lon: -54.58, gauge: 'iguazu_iguazu', up: [] },
  { slug: 'posadas', name: 'Posadas', cc: 'AR', prov: 'Misiones', river: 'Paraná', lat: -27.367, lon: -55.896, gauge: 'posadas_parana', up: ['puerto-iguazu'] },
  { slug: 'encarnacion', name: 'Encarnación', cc: 'PY', prov: 'Itapúa', river: 'Paraná', lat: -27.336, lon: -55.866, dmh: '2000086297', up: ['puerto-iguazu'] },
  { slug: 'ituzaingo', name: 'Ituzaingó', cc: 'AR', prov: 'Corrientes', river: 'Paraná', lat: -27.608, lon: -56.835, gauge: 'ituzaingo_parana', up: ['posadas', 'puerto-iguazu'] },
  { slug: 'itati', name: 'Itatí', cc: 'AR', prov: 'Corrientes', river: 'Paraná', lat: -27.27, lon: -58.24, gauge: 'itati_parana', up: ['ituzaingo', 'posadas'] },
  { slug: 'paso-de-la-patria', name: 'Paso de la Patria', cc: 'AR', prov: 'Corrientes', river: 'Paraná', lat: -27.316, lon: -58.577, gauge: 'paso_de_la_patria_parana', up: ['itati', 'ituzaingo', 'isla-del-cerrito'] },
  { slug: 'corrientes', name: 'Corrientes', cc: 'AR', prov: 'Corrientes', river: 'Paraná', lat: -27.47, lon: -58.84, gauge: 'corrientes', up: ['paso-de-la-patria', 'isla-del-cerrito', 'itati'] },
  { slug: 'resistencia', name: 'Resistencia', cc: 'AR', prov: 'Chaco', river: 'Paraná', lat: -27.451, lon: -58.987, gauge: 'barranqueras', gaugeName: 'Barranqueras', up: ['corrientes', 'paso-de-la-patria', 'isla-del-cerrito'] },
  { slug: 'bella-vista', name: 'Bella Vista', cc: 'AR', prov: 'Corrientes', river: 'Paraná', lat: -28.506, lon: -59.05, gauge: 'bella_vista_parana', up: ['corrientes', 'resistencia'] },
  { slug: 'goya', name: 'Goya', cc: 'AR', prov: 'Corrientes', river: 'Paraná', lat: -29.14, lon: -59.27, gauge: 'goya', up: ['bella-vista', 'corrientes'] },
  { slug: 'reconquista', name: 'Reconquista', cc: 'AR', prov: 'Santa Fe', river: 'Paraná', lat: -29.24, lon: -59.58, gauge: 'reconquista', up: ['goya', 'bella-vista', 'corrientes'] },
  { slug: 'esquina', name: 'Esquina', cc: 'AR', prov: 'Corrientes', river: 'Paraná', lat: -30.014, lon: -59.527, gauge: 'esquina', up: ['reconquista', 'goya', 'corrientes'] },
  { slug: 'la-paz', name: 'La Paz', cc: 'AR', prov: 'Entre Ríos', river: 'Paraná', lat: -30.74, lon: -59.65, gauge: 'la_paz', up: ['esquina', 'reconquista', 'goya', 'corrientes'] },
  { slug: 'san-javier', name: 'San Javier', cc: 'AR', prov: 'Santa Fe', river: 'San Javier', lat: -30.58, lon: -59.93, gauge: 'san_javier', up: ['reconquista', 'goya'] },
  { slug: 'santa-fe', name: 'Santa Fe', cc: 'AR', prov: 'Santa Fe', river: 'Paraná', lat: -31.633, lon: -60.7, gauge: 'santa_fe_parana', up: ['la-paz', 'san-javier', 'reconquista'] },
  { slug: 'parana', name: 'Paraná', cc: 'AR', prov: 'Entre Ríos', river: 'Paraná', lat: -31.731, lon: -60.529, gauge: 'parana_parana', up: ['la-paz', 'reconquista'] },
  { slug: 'diamante', name: 'Diamante', cc: 'AR', prov: 'Entre Ríos', river: 'Paraná', lat: -32.067, lon: -60.638, gauge: 'diamante_parana', up: ['parana', 'santa-fe', 'la-paz'] },
  { slug: 'victoria', name: 'Victoria', cc: 'AR', prov: 'Entre Ríos', river: 'Paraná', lat: -32.62, lon: -60.155, gauge: 'victoria_parana', up: ['diamante', 'parana', 'santa-fe'] },
  { slug: 'rosario', name: 'Rosario', cc: 'AR', prov: 'Santa Fe', river: 'Paraná', lat: -32.951, lon: -60.639, gauge: 'rosario_parana', up: ['diamante', 'parana', 'santa-fe', 'victoria'] },
  { slug: 'san-nicolas', name: 'San Nicolás', cc: 'AR', prov: 'Buenos Aires', river: 'Paraná', lat: -33.334, lon: -60.211, gauge: 'san_nicolas_parana', up: ['rosario', 'victoria', 'diamante'] },
  { slug: 'ramallo', name: 'Ramallo', cc: 'AR', prov: 'Buenos Aires', river: 'Paraná', lat: -33.485, lon: -60.006, gauge: 'ramallo_parana', up: ['san-nicolas', 'rosario', 'diamante'] },
  { slug: 'san-pedro', name: 'San Pedro', cc: 'AR', prov: 'Buenos Aires', river: 'Paraná', lat: -33.679, lon: -59.666, gauge: 'san_pedro_delta_parana', up: ['ramallo', 'san-nicolas', 'rosario'] },
  { slug: 'zarate', name: 'Zárate', cc: 'AR', prov: 'Buenos Aires', river: 'Paraná de las Palmas', lat: -34.098, lon: -59.029, gauge: 'zarate_delta_parana', marea: 1, up: ['san-pedro', 'ramallo', 'san-nicolas'] },
  { slug: 'tigre', name: 'Tigre', cc: 'AR', prov: 'Buenos Aires', river: 'Luján', lat: -34.425, lon: -58.579, gauge: 'tigre_delta_parana', marea: 1, up: [] },
  // Río Uruguay
  { slug: 'concordia', name: 'Concordia', cc: 'AR', prov: 'Entre Ríos', river: 'Uruguay', lat: -31.393, lon: -58.02, gauge: 'concordia_uruguay', up: [] },
  { slug: 'colon', name: 'Colón', cc: 'AR', prov: 'Entre Ríos', river: 'Uruguay', lat: -32.224, lon: -58.143, gauge: 'colon_uruguay', up: ['concordia'] },
  { slug: 'concepcion-del-uruguay', name: 'Concepción del Uruguay', cc: 'AR', prov: 'Entre Ríos', river: 'Uruguay', lat: -32.484, lon: -58.233, gauge: 'concepcion_del_uruguay_uruguay', up: ['colon', 'paysandu', 'concordia'] },
  { slug: 'gualeguaychu', name: 'Gualeguaychú', cc: 'AR', prov: 'Entre Ríos', river: 'Gualeguaychú', lat: -33.009, lon: -58.517, gauge: 'gualeguaychu_gualeguaychu', up: [] },
  { slug: 'salto', name: 'Salto', cc: 'UY', prov: 'Salto', river: 'Uruguay', lat: -31.383, lon: -57.967, sg: 'A501258E', seg: 12.2, ref: 'concordia', up: [] },
  { slug: 'paysandu', name: 'Paysandú', cc: 'UY', prov: 'Paysandú', river: 'Uruguay', lat: -32.321, lon: -58.076, ref: 'colon', up: ['salto', 'concordia'] },
  { slug: 'artigas', name: 'Artigas', cc: 'UY', prov: 'Artigas', river: 'Cuareim', lat: -30.4, lon: -56.467, sg: 'A50C65E2', seg: 10.2, up: [] },
  // Brasil: Rio Grande do Sul, sobre el Uruguay y dos afluentes
  { slug: 'sao-borja', name: 'São Borja', cc: 'BR', prov: 'Rio Grande do Sul', river: 'Uruguay', lat: -28.66, lon: -56.004, area: 'Sudoeste Rio-grandense', tz: 'America/Sao_Paulo', sgb: 'bacia=uruguai&pm=33&s=202&sr=203', up: [] },
  { slug: 'itaqui', name: 'Itaqui', cc: 'BR', prov: 'Rio Grande do Sul', river: 'Uruguay', lat: -29.125, lon: -56.553, area: 'Sudoeste Rio-grandense', tz: 'America/Sao_Paulo', sgb: 'bacia=uruguai&pm=32&s=190&sr=191', up: ['sao-borja'] },
  { slug: 'uruguaiana', name: 'Uruguaiana', cc: 'BR', prov: 'Rio Grande do Sul', river: 'Uruguay', lat: -29.755, lon: -57.088, area: 'Sudoeste Rio-grandense', tz: 'America/Sao_Paulo', sgb: 'bacia=uruguai&pm=29&s=381&sr=380', up: ['itaqui', 'alegrete', 'sao-borja'] },
  { slug: 'alegrete', name: 'Alegrete', cc: 'BR', prov: 'Rio Grande do Sul', river: 'Ibirapuitã', lat: -29.783, lon: -55.792, area: 'Sudoeste Rio-grandense', tz: 'America/Sao_Paulo', sgb: 'bacia=uruguai&pm=28&s=321&sr=322', up: [] },
  { slug: 'quarai', name: 'Quaraí', cc: 'BR', prov: 'Rio Grande do Sul', river: 'Quaraí', lat: -30.388, lon: -56.451, area: 'Sudoeste Rio-grandense', tz: 'America/Sao_Paulo', sgb: 'bacia=uruguai&pm=27&s=174&sr=175', up: [] },
  // Brasil: Mato Grosso do Sul. `area`: nombre de la zona en los avisos oficiales (INMET).
  { slug: 'corumba', name: 'Corumbá', cc: 'BR', prov: 'Mato Grosso do Sul', river: 'Paraguay', lat: -19.009, lon: -57.653, area: 'Pantanais Sul Mato-grossense', dmh: '2000082001', sgbId: 'sgb:paraguai_pm3_s8_sr', gaugeName: 'Puerto Ladario', up: [] },
  { slug: 'porto-murtinho', name: 'Porto Murtinho', cc: 'BR', prov: 'Mato Grosso do Sul', river: 'Paraguay', lat: -21.699, lon: -57.883, area: 'Pantanais Sul Mato-grossense', dmh: '2000082002', sgbId: 'sgb:paraguai_pm7_s38_sr', up: ['corumba'] },
  { slug: 'ponta-pora', name: 'Ponta Porã', cc: 'BR', prov: 'Mato Grosso do Sul', lat: -22.536, lon: -55.726, area: 'Sudoeste de Mato Grosso do Sul', up: [] },
  { slug: 'dourados', name: 'Dourados', cc: 'BR', prov: 'Mato Grosso do Sul', lat: -22.221, lon: -54.806, area: 'Sudoeste de Mato Grosso do Sul', up: [] },
  // Otros países con inundaciones registradas por GDACS en diciembre de 2026
  { slug: 'cochabamba', name: 'Cochabamba', cc: 'BO', prov: 'Cochabamba', lat: -17.394, lon: -66.157, area: 'Cochabamba', up: [] },
  { slug: 'puno', name: 'Puno', cc: 'PE', prov: 'Puno', lat: -15.84, lon: -70.02, area: 'Puno', up: [] },
  { slug: 'esmeraldas', name: 'Esmeraldas', cc: 'EC', prov: 'Esmeraldas', lat: 0.968, lon: -79.652, area: 'Esmeraldas|Litoral', up: [] },
  // Sin medición de río: lluvia, calor, sequía, alertas oficiales, noticias y muro
  { slug: 'lima', name: 'Lima', cc: 'PE', prov: 'Lima', lat: -12.046, lon: -77.043, area: 'Lima', up: [] },
  { slug: 'piura', name: 'Piura', cc: 'PE', prov: 'Piura', lat: -5.194, lon: -80.633, area: 'Piura', up: [] },
  { slug: 'chiclayo', name: 'Chiclayo', cc: 'PE', prov: 'Lambayeque', lat: -6.771, lon: -79.841, area: 'Lambayeque', up: [] },
  { slug: 'iquitos', name: 'Iquitos', cc: 'PE', prov: 'Loreto', lat: -3.749, lon: -73.254, area: 'Loreto', up: [] },
  { slug: 'tarija', name: 'Tarija', cc: 'BO', prov: 'Tarija', lat: -21.535, lon: -64.73, up: [] },
  { slug: 'santa-cruz-bolivia', name: 'Santa Cruz de la Sierra', cc: 'BO', prov: 'Santa Cruz', lat: -17.784, lon: -63.182, up: [] },
  { slug: 'la-paz-bolivia', name: 'La Paz (Bolivia)', cc: 'BO', prov: 'La Paz', lat: -16.49, lon: -68.119, up: [] },
  { slug: 'trinidad-bolivia', name: 'Trinidad (Beni)', cc: 'BO', prov: 'Beni', lat: -14.834, lon: -64.9, up: [] },
  { slug: 'guayaquil', name: 'Guayaquil', cc: 'EC', prov: 'Guayas', lat: -2.19, lon: -79.888, area: 'Litoral', up: [] },
  { slug: 'quito', name: 'Quito', cc: 'EC', prov: 'Pichincha', lat: -0.181, lon: -78.468, area: 'Sierra', up: [] },
  { slug: 'santiago-de-chile', name: 'Santiago de Chile', cc: 'CL', prov: 'Región Metropolitana', lat: -33.449, lon: -70.669, area: 'politana', up: [] },
  { slug: 'valparaiso', name: 'Valparaíso', cc: 'CL', prov: 'Valparaíso', lat: -33.047, lon: -71.613, area: 'Valparaíso', up: [] },
  { slug: 'concepcion-chile', name: 'Concepción (Chile)', cc: 'CL', prov: 'Biobío', lat: -36.827, lon: -73.05, area: 'Biobío', up: [] },
  { slug: 'arica', name: 'Arica', cc: 'CL', prov: 'Arica y Parinacota', lat: -18.478, lon: -70.321, area: 'Arica', up: [] },
  { slug: 'bogota', name: 'Bogotá', cc: 'CO', prov: 'Cundinamarca', lat: 4.711, lon: -74.072, up: [] },
  { slug: 'medellin', name: 'Medellín', cc: 'CO', prov: 'Antioquia', lat: 6.244, lon: -75.581, up: [] },
  { slug: 'cali', name: 'Cali', cc: 'CO', prov: 'Valle del Cauca', lat: 3.452, lon: -76.532, up: [] },
  { slug: 'barranquilla', name: 'Barranquilla', cc: 'CO', prov: 'Atlántico', lat: 10.964, lon: -74.796, up: [] },
  { slug: 'riohacha', name: 'Riohacha', cc: 'CO', prov: 'La Guajira', lat: 11.544, lon: -72.907, up: [] },
  { slug: 'caracas', name: 'Caracas', cc: 'VE', prov: 'Distrito Capital', lat: 10.48, lon: -66.904, up: [] },
  { slug: 'maracaibo', name: 'Maracaibo', cc: 'VE', prov: 'Zulia', lat: 10.643, lon: -71.612, up: [] },
  { slug: 'merida-venezuela', name: 'Mérida (Venezuela)', cc: 'VE', prov: 'Mérida', lat: 8.589, lon: -71.156, up: [] },
  { slug: 'ciudad-guayana', name: 'Ciudad Guayana', cc: 'VE', prov: 'Bolívar', lat: 8.297, lon: -62.711, up: [] },
  { slug: 'manaus', name: 'Manaus', cc: 'BR', prov: 'Amazonas', lat: -3.119, lon: -60.022, area: 'Centro Amazonense', tz: 'America/Manaus', up: [] },
  { slug: 'fortaleza', name: 'Fortaleza', cc: 'BR', prov: 'Ceará', lat: -3.732, lon: -38.527, area: 'Metropolitana de Fortaleza', tz: 'America/Fortaleza', up: [] },
  { slug: 'sao-paulo', name: 'São Paulo', cc: 'BR', prov: 'São Paulo', lat: -23.551, lon: -46.633, area: 'Metropolitana de São Paulo', tz: 'America/Sao_Paulo', up: [] },
  { slug: 'porto-alegre', name: 'Porto Alegre', cc: 'BR', prov: 'Rio Grande do Sul', lat: -30.035, lon: -51.218, area: 'Metropolitana de Porto Alegre', tz: 'America/Sao_Paulo', up: [] },
  { slug: 'montevideo', name: 'Montevideo', cc: 'UY', prov: 'Montevideo', lat: -34.901, lon: -56.165, up: [] },
  { slug: 'ciudad-del-este', name: 'Ciudad del Este', cc: 'PY', prov: 'Alto Paraná', lat: -25.51, lon: -54.611, dmh: '2000086248', river: 'Paraná', up: [] },
  { slug: 'filadelfia', name: 'Filadelfia', cc: 'PY', prov: 'Boquerón', lat: -22.345, lon: -60.031, up: [] },
  { slug: 'buenos-aires', name: 'Buenos Aires', cc: 'AR', prov: 'Buenos Aires', lat: -34.604, lon: -58.382, up: [] },
  { slug: 'cordoba', name: 'Córdoba', cc: 'AR', prov: 'Córdoba', lat: -31.42, lon: -64.189, up: [] },
  { slug: 'santiago-del-estero', name: 'Santiago del Estero', cc: 'AR', prov: 'Santiago del Estero', lat: -27.783, lon: -64.264, up: [] },
  { slug: 'salta', name: 'Salta', cc: 'AR', prov: 'Salta', lat: -24.789, lon: -65.41, up: [] },
];

// Zonas con un medidor propio que leemos solos.
export const mide = r => !!(r.gauge || r.dmh || r.sgb || r.sg);
export const BY_SLUG = Object.fromEntries(REGIONS.map(r => [r.slug, r]));

export function km(a, b) {
  const t = Math.PI / 180, x = (b.lon - a.lon) * t * Math.cos((a.lat + b.lat) / 2 * t), y = (b.lat - a.lat) * t;
  return Math.round(Math.hypot(x, y) * 6371);
}
// Zonas cercanas: las de aguas arriba (hasta 300 km) y las que están a menos de 130 km (máximo 6). El río arriba completo va aparte, en config/rivers.js.
export function nearby(r) {
  const up = r.up.map(s => ({ slug: s, rel: 'up', km: km(r, BY_SLUG[s]) })).filter(o => o.km <= 300);
  const near = REGIONS.filter(o => o !== r && !r.up.includes(o.slug)).map(o => ({ slug: o.slug, rel: 'near', km: km(r, o) }))
    .filter(o => o.km <= 130).sort((a, b) => a.km - b.km);
  // Donde no hay nada cerca, las tres zonas más próximas del mismo país, si queda a menos de 300 km: más lejos ya no es "cerca".
  const far = up.length + near.length ? [] : REGIONS.filter(o => o !== r && o.cc === r.cc).map(o => ({ slug: o.slug, rel: 'near', km: km(r, o) })).filter(o => o.km <= 300).sort((a, b) => a.km - b.km).slice(0, 3);
  return [...up, ...near, ...far].slice(0, 6);
}
