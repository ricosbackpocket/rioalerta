// Una fila sirve para los nombres de ambas agencias, aunque cambien las mayúsculas.
const rows = [
  ['Tormenta', 'Storm', 'Tempestade', '폭풍'],
  ['Tormentas', 'Storms', 'Tempestades', '폭풍'],
  ['Tormenta fuerte', 'Strong storm', 'Tempestade forte', '강한 폭풍'],
  ['Tormentas fuertes', 'Strong storms', 'Tempestades fortes', '강한 폭풍'],
  ['Tormentas severas', 'Severe storms', 'Tempestades severas', '극심한 폭풍'],
  ['Tormenta eléctrica', 'Thunderstorm', 'Tempestade elétrica', '뇌우'],
  ['Tormentas eléctricas', 'Thunderstorms', 'Tempestades elétricas', '뇌우'],
  ['Tormentas eléctricas fuertes', 'Strong thunderstorms', 'Tempestades elétricas fortes', '강한 뇌우'],
  ['Probables tormentas eléctricas', 'Likely thunderstorms', 'Prováveis tempestades elétricas', '뇌우 가능성 높음'],
  ['Actividad eléctrica', 'Lightning activity', 'Atividade elétrica', '번개'],
  ['Rayos', 'Lightning', 'Raios', '낙뢰'],
  ['Lluvia', 'Rain', 'Chuva', '비'],
  ['Lluvias', 'Rain', 'Chuvas', '비'],
  ['Lluvia intensa', 'Heavy rain', 'Chuva intensa', '호우'],
  ['Lluvias intensas', 'Heavy rain', 'Chuvas intensas', '호우'],
  ['Lluvias fuertes', 'Heavy rain', 'Chuvas fortes', '강한 비'],
  ['Lluvias abundantes', 'Abundant rainfall', 'Chuvas volumosas', '많은 비'],
  ['Lluvias persistentes', 'Persistent rain', 'Chuvas persistentes', '지속되는 비'],
  ['Lluvia acumulada', 'Accumulated rainfall', 'Acumulado de chuva', '누적 강수량'],
  ['Lluvia y tormenta', 'Rain and storm', 'Chuva e tempestade', '비와 폭풍'],
  ['Lluvias y tormentas', 'Rain and storms', 'Chuvas e tempestades', '비와 폭풍'],
  ['Lluvias y tormentas fuertes', 'Rain and strong storms', 'Chuvas e tempestades fortes', '비와 강한 폭풍'],
  ['Lluvia y tormenta eléctrica', 'Rain and thunderstorm', 'Chuva e tempestade elétrica', '비와 뇌우'],
  ['Lluvia, granizo y tormentas eléctricas', 'Rain, hail and thunderstorms', 'Chuva, granizo e tempestades elétricas', '비, 우박, 뇌우'],
  ['Precipitaciones', 'Precipitation', 'Precipitações', '강수'],
  ['Precipitaciones moderadas', 'Moderate precipitation', 'Precipitações moderadas', '보통 강도의 강수'],
  ['Precipitaciones intensas', 'Heavy precipitation', 'Precipitações intensas', '강한 강수'],
  ['Chubascos', 'Showers', 'Pancadas de chuva', '소나기'],
  ['Viento', 'Wind', 'Vento', '바람'],
  ['Vientos', 'Winds', 'Ventos', '바람'],
  ['Viento fuerte', 'Strong wind', 'Vento forte', '강풍'],
  ['Vientos fuertes', 'Strong winds', 'Ventos fortes', '강풍'],
  ['Vientos intensos', 'Intense winds', 'Ventos intensos', '강한 바람'],
  ['Viento Zonda', 'Zonda wind', 'Vento Zonda', '손다 바람'],
  ['Vendaval', 'Gale', 'Vendaval', '강풍'],
  ['Vientos costeros', 'Coastal winds', 'Ventos costeiros', '해안 바람'],
  ['Ráfagas', 'Wind gusts', 'Rajadas', '돌풍'],
  ['Ráfaga de viento', 'Wind gust', 'Rajada de vento', '돌풍'],
  ['Ráfagas de viento', 'Wind gusts', 'Rajadas de vento', '돌풍'],
  ['Ráfagas fuertes', 'Strong gusts', 'Rajadas fortes', '강한 돌풍'],
  ['Tornado', 'Tornado', 'Tornado', '토네이도'],
  ['Ciclón', 'Cyclone', 'Ciclone', '사이클론'],
  ['Granizo', 'Hail', 'Granizo', '우박'],
  ['Caída de granizo', 'Hailfall', 'Queda de granizo', '우박'],
  ['Nieve', 'Snow', 'Neve', '눈'],
  ['Nevada', 'Snowfall', 'Nevada', '강설'],
  ['Tormenta de nieve', 'Snowstorm', 'Nevasca', '눈보라'],
  ['Nevadas', 'Snowfall', 'Nevadas', '강설'],
  ['Nevadas fuertes', 'Heavy snowfall', 'Nevadas fortes', '폭설'],
  ['Aguanieve', 'Rain and snow', 'Chuva e neve', '진눈깨비'],
  ['Helada', 'Frost', 'Geada', '서리'],
  ['Heladas', 'Frost', 'Geadas', '서리'],
  ['Niebla', 'Fog', 'Nevoeiro', '안개'],
  ['Nieblas', 'Fog', 'Nevoeiros', '안개'],
  ['Niebla densa', 'Dense fog', 'Nevoeiro denso', '짙은 안개'],
  ['Neblina', 'Mist', 'Neblina', '옅은 안개'],
  ['Temperaturas extremas', 'Extreme temperatures', 'Temperaturas extremas', '극한 기온'],
  ['Temperaturas extremas - calor', 'Extreme heat', 'Calor extremo', '극심한 더위'],
  ['Temperaturas extremas - frío', 'Extreme cold', 'Frio extremo', '극심한 추위'],
  ['Altas temperaturas', 'High temperatures', 'Altas temperaturas', '높은 기온'],
  ['Temperaturas máximas elevadas', 'High maximum temperatures', 'Temperaturas máximas elevadas', '높은 최고기온'],
  ['Altas temperaturas extremas', 'Extremely high temperatures', 'Temperaturas extremamente altas', '매우 높은 기온'],
  ['Bajas temperaturas', 'Low temperatures', 'Baixas temperaturas', '낮은 기온'],
  ['Ola de calor', 'Heat wave', 'Onda de calor', '폭염'],
  ['Ola de frío', 'Cold wave', 'Onda de frio', '한파'],
  ['Frente frío', 'Cold front', 'Frente fria', '한랭 전선'],
  ['Frío intenso', 'Intense cold', 'Frio intenso', '강한 추위'],
  ['Entrada de aire frío', 'Cold air incursion', 'Friagem', '찬 공기 유입'],
  ['Descenso de temperatura', 'Temperature drop', 'Declínio de temperatura', '기온 하락'],
  ['Aumento de temperatura', 'Temperature rise', 'Aumento de temperatura', '기온 상승'],
  ['Humedad baja', 'Low humidity', 'Baixa umidade', '낮은 습도'],
  ['Radiación UV', 'UV radiation', 'Radiação UV', '자외선'],
  ['Crecida', 'Rising water level', 'Cheia', '수위 상승'],
  ['Crecidas', 'Rising water levels', 'Cheias', '수위 상승'],
  ['Crecidas repentinas', 'Flash floods', 'Enxurradas', '돌발 홍수'],
  ['Inundación', 'Flooding', 'Inundação', '홍수'],
  ['Inundaciones', 'Flooding', 'Inundações', '홍수'],
  ['Deslizamientos', 'Landslides', 'Deslizamentos', '산사태'],
  ['Deslizamiento', 'Landslide', 'Deslizamento', '산사태'],
  ['Oleaje', 'Waves', 'Ondulação', '파도'],
  ['Marejadas', 'Sea swells', 'Ressacas', '너울'],
  ['Marejada', 'Sea swell', 'Ressaca', '너울'],
  ['Polvo', 'Dust', 'Poeira', '먼지'],
  ['Tormenta de polvo', 'Dust storm', 'Tempestade de poeira', '먼지 폭풍'],
  ['Incendios forestales', 'Forest fires', 'Incêndios florestais', '산불'],
  ['Incendio forestal', 'Forest fire', 'Incêndio florestal', '산불'],
  ['Período seco', 'Dry spell', 'Estiagem', '건조한 기간'],
  ['Sequía', 'Drought', 'Seca', '가뭄']
];
const key = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ');
export const EVENTOS = Object.fromEntries(rows.flatMap(r => [0, 2].map(i => [key(r[i]), r])));
for (const [alias, base] of Object.entries({
  'lluvia, granizo y tormentas electricas tormenta electrica': 'lluvia, granizo y tormentas electricas',
  'temperaturas maximas elevadas calor': 'temperaturas maximas elevadas',
  'lluvia tormenta electrica': 'lluvia y tormenta electrica', 'baja humedad': 'humedad baja',
  'descenso de la temperatura': 'descenso de temperatura', 'declinio da temperatura': 'descenso de temperatura',
  'chuva de granizo': 'granizo', 'queda de temperatura': 'descenso de temperatura',
  'baixa umidade do ar': 'baixa umidade', 'acumulado de chuvas': 'acumulado de chuva',
  'tempestade de raios': 'tormenta electrica', 'descenso de temperaturas': 'descenso de temperatura',
  'radiacion ultravioleta': 'radiacion uv', 'precipitacion': 'precipitaciones'
})) EVENTOS[alias] = EVENTOS[base];
for (const k of ['calor', 'frio']) for (const s of [' (' + k + ')', ' por ' + k, ' ' + k, ': ' + k])
  EVENTOS['temperaturas extremas' + s] = EVENTOS['temperaturas extremas - ' + k];

export const porIdioma = i => Object.fromEntries(Object.entries(EVENTOS).map(([k, r]) => [k, r[i]]));
const dict = Object.fromEntries(['es', 'en', 'pt', 'ko'].map((l, i) => [l, porIdioma(i)]));
export function evento(name, lang) {
  return Object.prototype.hasOwnProperty.call(dict, lang) ? textoEvento(name, dict[lang], lang) : null;
}

// También se inserta sola en el navegador. Un término desconocido obliga a conservar el aviso entero.
export function textoEvento(name, table, lang) {
  if (typeof name !== 'string') return null;
  const s = name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ');
  const get = k => Object.prototype.hasOwnProperty.call(table, k) ? table[k] : null;
  if (get(s)) return get(s);
  const parts = s.split(/( [ye] | co[nm] | *, *| *\/ *)/), out = [];
  for (let i = 0; i < parts.length; i += 2) {
    const t = get(parts[i]);
    if (!t) return null;
    if (i) {
      const sep = parts[i - 1].trim();
      if (lang === 'ko' && sep.length === 3) { out.push('(', t, ' 동반)'); continue; }
      out.push(sep === '/' ? ' / ' : sep === ',' ? ', ' : sep.length === 3 ?
        ({ es: ' con ', en: ' with ', pt: ' com ' })[lang] :
        ({ es: ' y ', en: ' and ', pt: ' e ', ko: ' 및 ' })[lang]);
    }
    out.push(i && !/^[A-Z]{2}/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
  }
  return out.join('');
}
export function esRepetida(desc) {
  return typeof desc === 'string' && /^Aviso de \p{L}+(?: \p{L}+)*\. Severidade Grau: (?:Minor|Moderate|Severe|Extreme|Unknown)$/u.test(desc);
}
