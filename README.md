# Río, lluvia y alertas · River, rain and alerts

**Español** · [English](#english)

Página y bot de Telegram de [rioalerta.info](https://rioalerta.info). Reúnen niveles de ríos, pronósticos oficiales, lluvia, avisos, cortes de rutas y noticias de Sudamérica. **No es un servicio oficial.** En una emergencia, llamá al número oficial de tu país.

## Qué muestra

- El nivel medido de los ríos, cuánto cambió y los niveles oficiales de alerta y evacuación donde existen.
- Los pronósticos oficiales del INA (Argentina) y de la DMH (Paraguay) y, aparte, una estimación propia marcada como tal.
- La lluvia, los avisos meteorológicos y los cortes de rutas.
- Los centros de evacuados y los teléfonos de emergencia, solo del país de cada zona.
- Un mapa de agua de Formosa con imágenes satelitales y una estimación según la altura del río.
- Las noticias de los medios y, marcadas como no verificadas, las publicaciones de redes sociales.
- Los avisos por Telegram para zonas y estaciones de Argentina y Paraguay.

Cada dato se muestra con su fuente y la fecha u hora disponible. No todas las zonas tienen todos los datos.

## Buscamos quien lo continúe

El sitio se hizo para la inundación de fines de 2026. Si querés mantenerlo o recibirlo, leé la [guía de traspaso](TRASPASO.md) y escribí al correo de contacto que figura en «Fuentes y aclaraciones» del sitio.

Para avisar de un dato equivocado, usá el botón «Avisar un error» del sitio. Para proponer un cambio en el código, leé [cómo colaborar](CONTRIBUTING.md).

## Cómo funciona

El proyecto usa JavaScript y se compila sin instalar paquetes. En el navegador, los mapas cargan MapLibre desde unpkg. `build.mjs` genera las páginas en varios idiomas. Pages sirve el sitio, el muro y el bot. El Worker de `src/cron.js` consulta las fuentes por turnos y guarda los datos en D1. `src/calculo.js` estima niveles con mediciones río arriba y lluvia.

El objetivo es usar el plan gratuito de Cloudflare. El consumo depende del tráfico y de las consultas a D1. Revisá las cuotas antes de publicar.

Cada versión publicada tiene su etiqueta en git a partir de la 1.26. Los cambios de todas las versiones están en `config/versiones.js`.

## Probar en tu computadora

Usá Node 24 o posterior. Para compilar y correr las pruebas sin consultar las fuentes, ejecutá estos dos comandos.

```sh
node build.mjs
node --test "test/*.test.mjs"
```

Para ver datos actuales, corré `node dev.mjs` y abrí http://localhost:4173/es/. **Hace consultas reales** al arrancar y después cada minuto. Respetá los límites y los intervalos de cada fuente. La vista local no trae los medidores sueltos ni los comunicados oficiales, que en producción junta `src/linea.js`. Para una sola pasada sin servidor está `node collect-once.mjs`, que reúne solo una parte. Omite rutas, sismos, caudales, los niveles de Brasil y Uruguay, el comunicado de Salto Grande y el pronóstico de la DMH.

## Publicar tu copia

1. Leé [SECURITY.md](SECURITY.md) y [DATOS.md](DATOS.md). Definí nombre, dominio, contacto y `ADMIN_PATH` en `config/site.js`. Para `ADMIN_PATH` elegí una palabra difícil de adivinar. No uses `admin`, porque el sitio bloquea esa dirección. Si tu repositorio es público, no subas el valor real. El panel está en coreano. Editá la presentación en `config/i18n.js`. En `config/paginas.js`, poné la URL de tu repositorio en `REPO` o dejalo vacío.
2. Creá un proyecto de Pages y una base con `npx wrangler d1 create mi-base`. Ajustá los nombres y el identificador de D1 en los dos `wrangler*.toml`. Aplicá `schema.sql` a esa base.
3. Guardá `ADMIN_KEY` en Pages. Si usás Telegram, apuntá `hook` en `config/bot.js` a la URL HTTPS de tu copia con la ruta `/api/telegram`. El Worker programado registra el webhook cuando tiene `TELEGRAM_BOT_TOKEN`.
4. Probá primero con un sitio, una base y un bot separados de producción. Para generar las imágenes de las redes con tu dominio, corré `node og.mjs` con Chrome instalado antes de compilar.
5. Compilá con `node build.mjs`. Publicá el sitio con `npx wrangler pages deploy --branch main` y los Workers con `npx wrangler deploy -c wrangler.pna.toml` y `npx wrangler deploy -c wrangler.cron.toml`, en ese orden: el segundo llama al primero, que lee la tabla de Prefectura desde San Pablo cada 10 minutos. RíoAlert es el respaldo.

Para dar de baja el bot, quitá el token del Worker para evitar que vuelva a registrar el webhook. Llamá a `deleteWebhook` en la API de Telegram con el token del bot y `drop_pending_updates=true`, que descarta los mensajes sin leer, y, en tu D1, ejecutá `DELETE FROM kv WHERE k = 'tg';`.

El [código](LICENSE) tiene licencia MIT. Algunos [datos y servicios](DATOS.md) solo admiten uso no comercial.

## English

This is the website and Telegram bot behind [rioalerta.info](https://rioalerta.info). They bring together river levels, official forecasts, rainfall, warnings, road closures and news across South America. **This is not an official service.** In an emergency, call your country’s official number.

### What it shows

- Measured river levels, how much they changed, and the official warning and evacuation levels where they exist.
- Official forecasts from INA (Argentina) and DMH (Paraguay) and, separately, our own estimate, labelled as such.
- Rainfall, weather warnings and road closures.
- Evacuation centres and emergency numbers, only for the country each area belongs to.
- A water map of Formosa with satellite images and an estimate based on the river level.
- News from media outlets and social media posts marked as unverified.
- Telegram alerts for areas and gauging stations in Argentina and Paraguay.

Every item is shown with its source and the available date or time. Not every area has every type of data.

### We are looking for someone to carry it on

The site was made for the flood of late 2026. If you would like to maintain it or take it over, read the [handover guide](TRASPASO.md) and write to the contact address under “Sources and notes” on the site.

To report wrong information, use the “Report an error” button on the site. To propose a code change, see [how to contribute](CONTRIBUTING.md).

### How it works

The project uses plain JavaScript and builds without installing packages. In the browser, maps load MapLibre from unpkg. `build.mjs` generates pages in several languages. Pages serves the site, community board and bot. The Worker in `src/cron.js` polls sources in turn and stores data in D1. `src/calculo.js` estimates river levels from upstream readings and rain.

We aim to stay within Cloudflare’s free plan. Traffic and D1 queries affect usage. Check your quotas before launch.

From version 1.26, every release has a git tag. `config/versiones.js` lists the changes in all versions.

### Run locally

Use Node 24 or later. The two commands above build the site and run the tests offline. For current data, run `node dev.mjs` and open http://localhost:4173/en/. **It makes live requests** at startup and then every minute. Respect each source’s limits and polling intervals. The local view leaves out the standalone gauges and official releases that `src/linea.js` collects in production. For a single pass without a server, use `node collect-once.mjs`, which collects only part of the data. It leaves out roads, earthquakes, river flow, levels in Brazil and Uruguay, the Salto Grande release and the DMH forecast.

### Deploy your copy

1. Read [SECURITY.md](SECURITY.md) and [DATOS.md](DATOS.md). Set your own name, domain, contact and `ADMIN_PATH` in `config/site.js`. Choose a hard-to-guess word for `ADMIN_PATH`. Don’t use `admin`, because the site blocks that address. If your repository is public, don’t commit the real value. The admin panel is in Korean. Edit the About text in `config/i18n.js`. In `config/paginas.js`, set `REPO` to your repository URL or leave it empty.
2. Create a Pages project and run `npx wrangler d1 create mi-base`. Set the names and D1 database ID in both `wrangler*.toml` files. Apply `schema.sql` to that database.
3. Store `ADMIN_KEY` in Pages. For Telegram, set `hook` in `config/bot.js` to your HTTPS site URL followed by `/api/telegram`. The scheduled Worker registers the webhook once it has `TELEGRAM_BOT_TOKEN`.
4. Test with a site, database and bot separate from production. To generate sharing images with your domain, run `node og.mjs` with Chrome installed before building.
5. Run `node build.mjs`. Deploy the site with `npx wrangler pages deploy --branch main` and the Workers with `npx wrangler deploy -c wrangler.pna.toml` and `npx wrangler deploy -c wrangler.cron.toml`, in that order: the second calls the first, which reads the Prefectura table from São Paulo every 10 minutes. RíoAlert is the backup.

To disable the bot, remove the token from the Worker to prevent re-registration. Call the Telegram API’s `deleteWebhook` with the bot token and `drop_pending_updates=true`, which discards unread messages, then run `DELETE FROM kv WHERE k = 'tg';` in your D1 database.

The [code](LICENSE) uses the MIT licence. Some [data and services](DATOS.md) are for non-commercial use only.

## Medios que se leen · News feeds

La página muestra solo el título, la fecha y el enlace. El resumen se lee para ubicar la zona y no se guarda. · The site shows only the headline, date and link. The summary is read to find the area and is not stored.

[El Comercial](https://www.elcomercial.com.ar/rss) · [Diario Opinión](https://www.diariopinion.com.ar/rss) · [Diario Exprés](https://www.expresdiario.com.ar/feed/) · [Diario Norte](https://www.diarionorte.com/rss) · [Norte de Corrientes](https://www.nortecorrientes.com/rss) · [Noticias Argentinas](https://noticiasargentinas.com/rss) · [La Nación (Paraguay)](https://www.lanacion.com.py/arc/outboundfeeds/rss/?outputType=xml) · [NEA HOY](https://neahoy.com/wp-json/wp/v2/posts?per_page=30&_fields=date_gmt,link,title) · [Gestión](https://gestion.pe/arc/outboundfeeds/rss/?outputType=xml) · [Cba24n](https://cba24n.com.ar/rss) · [La Tercera](https://www.latercera.com/arc/outboundfeeds/rss/?outputType=xml) · [La Calle](https://www.lacalle.com.ar/feed/) · [Infobae Colombia](https://www.infobae.com/arc/outboundfeeds/rss/category/colombia/?outputType=xml) · [Clarín](https://www.clarin.com/rss/sociedad/) · [RPP](https://rpp.pe/rss) · [Diario Panorama](https://www.diariopanorama.com/rss) · [TalCual](https://talcualdigital.com/feed/) · [Rosario3](https://www.rosario3.com/rss.html) · [El Universo](https://www.eluniverso.com/arc/outboundfeeds/rss/?outputType=xml) · [Hoy Día Córdoba](https://hoydia.com.ar/feed/) · [eju.tv](https://eju.tv/feed/) · [El Diario (Paraná)](https://www.eldiario.com.ar/feed/) · [El Tiempo](https://www.eltiempo.com/rss/colombia.xml) · [Primera Edición](https://www.primeraedicion.com.ar/feed/) · [Efecto Cocuyo](https://efectococuyo.com/feed/) · [Informate Salta](https://informatesalta.com.ar/rss) · [Agência Brasil](https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml) · [7Páginas](https://7paginas.com.ar/feed/) · [Infobae](https://www.infobae.com/arc/outboundfeeds/rss/category/sociedad/?outputType=xml) · [RCC](https://rcc.com.py/feed/) · [Sin Mordaza](https://www.sinmordaza.com/feed/) · [El Libertador](https://www.diarioellibertador.com.ar/feed/) · [El Territorio](https://www.elterritorio.com.ar/rss/noticias) · [El Litoral (Corrientes)](https://www.ellitoral.com.ar/feed/) · [APF Digital](https://www.apfdigital.com.ar/rss/noticias) · [Itapúa Noticias](https://itapuanoticias.tv/feed/) · [Conclusión](https://www.conclusion.com.ar/feed/) · [ADN Digital](https://www.adndigital.com.py/feed/) · [Chaco Día por Día](https://www.chacodiapordia.com/feed/) · [Diamante FM](https://diamantefm.com.ar/feed/) · [El Debate (Zárate)](https://www.eldebate.com.ar/feed/) · [Ramallo Noticias](https://www.ramallonoticias.com.ar/feed/) · [InfoBAN](https://www.infoban.com.ar/feed/) · [Zona Norte Diario](https://www.zonanortediario.com.ar/feed/)
