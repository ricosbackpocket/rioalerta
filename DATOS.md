# Datos y licencias · Data and licences

La licencia MIT de [LICENSE](LICENSE) cubre el código. Cada fuente fija las condiciones de sus datos y servicios. Cuando el código no indica una licencia, consultala con la fuente antes de reutilizar los datos.

The MIT licence covers the code. Each source sets its own terms for data and services. If the code gives no licence, check with the source before reuse.

## Uso no comercial · Non-commercial use

- El mapa de inundación de Formosa (`config/agua/formosa*`) se basa en [mapa-rio-formosa](https://santidkk-adkx.github.io/rio-formosa/mapa/) de **santidkk-adkx**. La licencia [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) exige reconocer la autoría y limita el uso a fines no comerciales. Si compartís obras derivadas de esos archivos, mantené la misma licencia. Para uso comercial, excluí esos archivos y la entrada de Formosa en `config/agua.js`, o conseguí permiso.
- La API gratuita de **Open-Meteo** es para uso no comercial. Para uso comercial, contratá un servicio que lo permita o cambiá de fuente. Esto afecta las consultas de tiempo, lluvia y caudal. Consultá por separado las condiciones de los datos guardados.

- The Formosa flood map (`config/agua/formosa*`) is based on [mapa-rio-formosa](https://santidkk-adkx.github.io/rio-formosa/mapa/) by **santidkk-adkx**. The [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) licence requires attribution and permits only non-commercial use. Share any adaptations of these files under the same licence. For commercial use, omit the map files and the Formosa entry in `config/agua.js` or obtain permission.
- The free **Open-Meteo** API is for non-commercial use. For commercial weather, rain and flow queries, choose a suitable plan or another provider. Check the terms for stored data separately.

## Fuentes · Sources

Al usar datos de INA, SGB, IDEAM, NASA POWER, IGN, INDEC o Vialidad Nacional, citá cada fuente y consultá sus condiciones de uso. Los niveles en vivo de los puertos argentinos se leen cada 10 minutos en la [página de la Prefectura Naval Argentina](https://contenidosweb.prefecturanaval.gob.ar/alturas/). Mientras esa lectura falla, o si falta un puerto, llegan a través de [RíoAlert](https://rioalert.com.ar/), de donde también sale la historia de 45 días. Si un puerto lleva 30 horas o más sin medición nueva y el INA publica una más reciente de una estación vinculada a ese puerto, se muestra la del INA. Algunos puertos no tienen estación vinculada. Las páginas de medidores usan INA y SIAGUAPY.

El IDEAM (Colombia) publica sus datos con licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Citá al IDEAM, indicá qué cambiaste y compartí las adaptaciones de esos datos con la misma licencia. Vale para las mediciones en vivo y para las estaciones de Colombia guardadas en `config/estaciones.json`.

IDEAM (Colombia) publishes its data under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Credit IDEAM, say what you changed and share adaptations of that data under the same licence. This covers live readings and the Colombian stations saved in `config/estaciones.json`.

When using data from INA, SGB, IDEAM, NASA POWER, IGN, INDEC or Vialidad Nacional, cite each source and check its terms of use. Live levels at Argentine ports are read every 10 minutes from the [Prefectura Naval Argentina page](https://contenidosweb.prefecturanaval.gob.ar/alturas/). While that reading fails, or if a port is missing, they come via [RíoAlert](https://rioalert.com.ar/), which also provides the 45-day history. If a port has had no new reading for 30 hours or more and INA publishes a more recent one from a station linked to that port, the INA reading is shown. Some ports have no linked station. Gauge pages use INA and SIAGUAPY.

| Archivo · File | Origen y condiciones · Source and terms |
|---|---|
| `config/agua/formosa*` | Terreno y defensas de `mapa-rio-formosa`, FABDEM, ICESat-2 de la NASA y planos municipales. Barrios y frontera de OpenStreetMap (ODbL) y ReNaBaP (CC BY 4.0). Información modificada de Copernicus EMS, 2026. Ver [créditos](config/agua.js) y [enlaces](web/agua.js). · Terrain and flood defences from `mapa-rio-formosa`, FABDEM, NASA ICESat-2 and municipal plans. Neighbourhoods and border from OpenStreetMap (ODbL) and ReNaBaP (CC BY 4.0). Contains modified Copernicus EMS information, 2026. |
| `config/roads.js` | IGN, INDEC y Vialidad Nacional (Argentina). El código cita la Ley 27.275. Consultá las condiciones de cada fuente. · The code cites Argentina’s Law 27,275 on access to public information. Check each source’s terms. |
| `config/estaciones.json`, `config/medidores.js`, `.data/ina-*.json` | INA, SIAGUAPY (CC BY 4.0), SGB e IDEAM (CC BY-SA 4.0). Consultá las licencias de INA y SGB. · Check the licences of INA and SGB. |
| `config/normals.js` | NASA POWER. Consultá su licencia. · Check its licence. |
| `config/local.js`, `config/situacion.js` | Datos y enlaces de los organismos y medios citados en cada entrada. Consultá sus condiciones. · Data and links from the agencies and media named in each entry. Check their terms. |
| `test/datos-calculo.json` | Captura del 29 de diciembre de 2026. Para los siete puertos agregados el 30, `test/calculo.test.mjs` indica series del INA y lluvia de Open-Meteo. Consultá las condiciones de las fuentes. · Snapshot of 29 December 2026; details below. Check the terms of the sources. |

Para los niveles diarios, `tools/formula.mjs` cita a Prefectura vía RíoAlert o INA y a la DMH de Paraguay. Para la lluvia diaria cita a Open-Meteo. La prueba no identifica la fuente de cada lectura de la captura.

For daily levels, `tools/formula.mjs` credits Prefectura via RíoAlert or INA, and Paraguay’s DMH. It credits Open-Meteo for daily rain. The test describes a 29 December 2026 snapshot and identifies INA series and Open-Meteo rain for the seven ports added on 30 December. It does not identify the source of each reading.

## Íconos · Icons

Los dibujos `warn`, `down`, `dash` y `phone` de `web/app.js` son adaptaciones de [Material Icons](https://github.com/google/material-design-icons), de Google, con licencia [Apache 2.0](licencias/Apache-2.0.txt). Se cambiaron algunos trazos. · The `warn`, `down`, `dash` and `phone` drawings in `web/app.js` are adapted from Google’s Material Icons, licensed under [Apache 2.0](licencias/Apache-2.0.txt). Some of the paths were changed.

## Servicios en vivo · Live services

La página «Fuentes» enumera los servicios en vivo. Respetá sus límites de consulta. · See the Sources page for live services and respect their request limits.
