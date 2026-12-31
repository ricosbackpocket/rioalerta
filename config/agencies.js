// Organismos oficiales de cada país: [sigla o nombre, dirección, qué hace: 'met' tiempo · 'dis' emergencias · 'hid' ríos y sequía]
export const AGENCIES = {
  AR: [['SMN', 'https://www.smn.gob.ar/alertas', 'met'], ['INA', 'https://www.ina.gob.ar/alerta/', 'hid'], ['argentina.gob.ar', 'https://www.argentina.gob.ar/tema/emergencias', 'dis']],
  PY: [['DMH', 'https://www.meteorologia.gov.py/', 'met'], ['SEN', 'https://www.sen.gov.py/', 'dis']],
  BR: [['INMET', 'https://alertas2.inmet.gov.br/', 'met'], ['ANA', 'https://www.gov.br/ana/pt-br', 'hid'], ['Cemaden', 'https://www.gov.br/cemaden/pt-br', 'dis']],
  UY: [['INUMET', 'https://www.inumet.gub.uy/', 'met'], ['SINAE', 'https://www.gub.uy/sistema-nacional-emergencias/', 'dis']],
  BO: [['SENAMHI', 'https://senamhi.gob.bo/', 'met'], ['VIDECI', 'https://www.defensacivil.gob.bo/', 'dis']],
  PE: [['SENAMHI', 'https://www.gob.pe/senamhi', 'met'], ['INDECI', 'https://www.gob.pe/indeci', 'dis']],
  EC: [['INAMHI', 'https://www.inamhi.gob.ec/', 'met'], ['SNGR', 'https://www.gestionderiesgos.gob.ec/', 'dis']],
  CL: [['DMC', 'https://www.meteochile.gob.cl/', 'met'], ['SENAPRED', 'https://senapred.cl/', 'dis']],
  CO: [['IDEAM', 'https://www.ideam.gov.co/', 'met'], ['UNGRD', 'https://portal.gestiondelriesgo.gov.co/', 'dis']],
  VE: [['INAMEH', 'http://www.inameh.gob.ve/', 'met']],
};
export const WMO_NINO = 'https://wmo.int/media/news/exceptional-el-nino-nears-its-peak-impacts-will-persist-2027';
export const WHO_HEAT = { es: 'https://www.who.int/es/news-room/fact-sheets/detail/climate-change-heat-and-health', en: 'https://www.who.int/news-room/fact-sheets/detail/climate-change-heat-and-health' };
