# Cómo dar continuidad al sitio

Una persona o institución puede seguir de dos maneras.

- **Montar una copia propia.** No hace falta pedir permiso. Seguí el [README](README.md) y revisá las [condiciones de uso de los datos](DATOS.md). Quien monta una copia responde por ella.
- **Recibir el sitio original.** Hace falta un acuerdo con quien lo mantiene. Hasta el traspaso, solo su autor mantiene el original mientras esté en línea. Esta guía no promete nada en su nombre ni fija plazos.

## Orden del traspaso

1. **Código.** Entregá el repositorio sin secretos.
2. **Base D1.** Creá la base en la cuenta nueva y aplicá `schema.sql`. Exportá de la base original solo los datos públicos de `nivel`, `lectura`, `pron` y `avisos`. Revisá que los avisos no incluyan datos personales e importá los datos públicos en la base nueva.
   - Los datos de personas no se entregan en ningún caso. Antes del traspaso, borralos o avisá a las personas afectadas.
   - Excluí las suscripciones (`tg_subs`), los mensajes del muro (`posts`), las denuncias (`reports`), los errores informados (`errores`), los bloqueos (`bloqueos`) y los intentos de acceso (`admin_attempts`).
   - Dejá fuera también la cola del bot (`tg_out` y `tg_to`) y la tabla `kv`.
3. **Pages y Worker.** En la cuenta nueva, creá el proyecto de Pages y vinculá ambos a la misma D1 como `DB` en `wrangler.toml` y `wrangler.cron.toml`.
4. **Secretos.** Generá una `ADMIN_KEY` nueva y guardala en Pages antes de publicar, porque un secreto de Pages vale recién desde la publicación siguiente. Después publicá la página y el Worker según el [README](README.md). Cuando el bot esté listo, guardá un `TELEGRAM_BOT_TOKEN` nuevo en el Worker programado. Nunca pases los secretos anteriores.
5. **Bot de Telegram.** Creá uno nuevo con BotFather e invitá a la gente a suscribirse otra vez. Si ambas partes están de acuerdo, pueden transferir el bot con BotFather. Justo antes, quitá el token del Worker anterior para que no vuelva a registrarse y llamá a `deleteWebhook` con `drop_pending_updates=true`, que descarta los mensajes sin leer. Lo que la gente escriba después le llega a quien reciba el bot. También en ese caso, usá un token nuevo y dejá fuera las suscripciones.
6. **Dominio, al final.** Bajá el TTL de los registros DNS con antelación. Quitá el bloqueo de transferencia y pedí el código de autorización al registrador. Transferí el dominio y apuntalo al sitio nuevo. Mantené el sitio anterior en línea hasta comprobar que el nuevo funciona.

## Después del traspaso

- [ ] Comprobá que las tareas programadas del Worker se ejecuten cada minuto.
- [ ] Revisá la fecha y hora del último dato de cada fuente según su frecuencia de actualización.
- [ ] Enviá un aviso de prueba solo a tu propio chat.
- [ ] Abrí la página de cada país y comprobá que muestre los datos.

## Mantenimiento de rutina

Corré `node tools/salud.mjs`. Lee dos archivos públicos del sitio y lista los datos atrasados, los errores y los valores raros. Un valor raro no siempre es un error: comparalo con la fuente.

Si una fuente cambia de formato, compará los campos, las unidades y la hora del dato original con lo que muestra el sitio.

## Si se detiene la recolección

1. Abrí `/data/latest.js` en tu sitio. `checked` da la hora de la última corrida buena de cada tarea, aunque le haya faltado alguna fuente. `errors` muestra las tareas que fallaron. `down`, `miss`, `partial` e `inaPart` dan detalles de lo que faltó en una corrida que igual terminó. En `/data/rios.js` y `/data/oficial.js`, mirá `err`.
2. Si falla una sola fuente, abrila en el navegador. Puede estar caída o haber cambiado de formato. El sitio sigue mostrando el último dato con su hora hasta que queda viejo.
3. Las alturas de los puertos argentinos se leen cada 10 minutos con otro Worker (`src/pna.js`), y RíoAlert cubre mientras esa lectura falla. Si `pna` aparece en ese archivo, hay algo que explicar: `v` dice que se leyó con el certificado vencido, `d` es la última lectura directa `r`, el último dato que recibió RíoAlert, y `c`, que ninguna de las dos está al día. Si falta `d` o es vieja, mirá los registros de ese Worker con `npx wrangler tail -c wrangler.pna.toml`. Mientras el certificado de Prefectura esté vencido, solo se acepta el que figura en `src/pna.js`. Cuando lo renueven, la lectura vuelve sola a la manera normal.
4. Si se detuvieron todas, revisá en el panel de Cloudflare las ejecuciones programadas y los registros del Worker. También podés verlos en vivo con `npx wrangler tail -c wrangler.cron.toml`.
5. Mirá las cuotas de Workers y de D1. En el plan gratuito, al agotarse la cuota diaria hay que esperar a que se renueve, a las 00:00 UTC.

## Si una publicación sale mal

- **Página.** En el panel de Cloudflare, abrí el proyecto de Pages, buscá la publicación anterior en la lista y elegí volver a ella.
- **Worker.** Corré `npx wrangler rollback -c wrangler.cron.toml`.
- **Base D1.** Volver atrás el código no cambia los datos. Antes de tocar las tablas, anotá la hora UTC y el marcador que da `npx wrangler d1 time-travel info mi-base`. En el plan gratuito se puede volver hasta 7 días. Se pierde lo que se guardó después y reaparece lo que se había borrado, como las suscripciones dadas de baja y los avisos ya enviados. Para volver a ese punto:
  1. Quitá el disparador programado del Worker en el panel de Cloudflare, para que no envíe nada mientras tanto. Esperá 15 minutos, que es lo que puede tardar en aplicarse.
  2. Guardá las suscripciones de ese momento con `npx wrangler d1 export mi-base --remote --table tg_subs --no-schema --output suscripciones.sql`.
  3. Corré `npx wrangler d1 time-travel restore mi-base --bookmark=<marcador>`.
  4. Vaciá la cola del bot, las suscripciones viejas y el vínculo del administrador con `npx wrangler d1 execute mi-base --remote --command "DELETE FROM tg_to; DELETE FROM tg_out; DELETE FROM tg_subs; DELETE FROM kv WHERE k IN ('adminTg','adminTgLink')"`.
  5. Reponé las suscripciones con `npx wrangler d1 execute mi-base --remote --file suscripciones.sql` y borrá ese archivo, porque tiene datos de personas.
  6. Volvé a agregar el disparador `* * * * *` en el panel. No publiques el Worker para eso si lo volviste atrás: subirías otra vez la versión que falló.

Después de volver atrás, repetí las comprobaciones de «Después del traspaso».

## Si nadie lo continúa

1. Avisá con tiempo en la página, con un anuncio del panel o en «Sobre esta página», y por Telegram a quienes reciben avisos. Decí la fecha de cierre y enlazá los sitios oficiales.
2. Ese día, publicá en Pages una carpeta aparte que solo tenga un `index.html` con el texto de cierre y los enlaces oficiales: `npx wrangler pages deploy cierre --branch main`. Sin `_worker.js`, el muro, los avisos de error y el bot dejan de recibir datos. Sin `404.html`, las direcciones viejas muestran ese mismo texto.
3. Desactivá el bot como explica el [README](README.md) y después borrá el Worker programado para que deje de consultar las fuentes.
4. Si querés conservar la historia de los niveles, corré `npx wrangler d1 export mi-base --remote --table nivel --table lectura --table pron --output historia.sql` y comprobá que el archivo tenga los datos. Después borrá la base entera, que tiene datos de personas.
5. Borrá las publicaciones anteriores del proyecto de Pages. Cada una sigue en línea en su propia dirección, con datos viejos que parecen actuales.
6. Dejá el texto de cierre hasta que venza el dominio.

## English summary

You can [run your own copy](README.md) without asking permission. You’re responsible for it. Check the [data terms](DATOS.md).
Taking over the original requires the maintainer’s agreement. Until then, only the author maintains it while it is online. This guide makes no promises on the author’s behalf and sets no deadlines.

1. Hand over the repository without secrets.
2. Apply `schema.sql` to a new D1 database. Export only public data from `nivel`, `lectura`, `pron` and `avisos`. Check that the warnings in `avisos` contain no personal data before importing them. Never hand over personal data. Delete it or notify those affected before the handover. Exclude all other tables.
3. In the new account, create the Pages project and bind Pages and the Worker to the same D1 database.
4. Use fresh secrets and never share the old ones. Store `ADMIN_KEY` in Pages before deploying, because a Pages secret only takes effect from the next deployment. Then deploy both.
5. Use BotFather to create a new bot and invite people to subscribe again, or transfer the bot through BotFather with both parties’ agreement. Right before a transfer, remove the token from the old Worker so it can’t register again, and call `deleteWebhook` with `drop_pending_updates=true` to discard unread messages. Anything people write after that reaches the new owner. Use a new token either way.
6. Transfer the domain last. Lower the DNS TTL in advance, unlock the domain and request the registrar’s authorization code. Keep the old site online until the new one works.

Afterwards, check the scheduled Worker tasks, each source’s latest timestamp and every country page. Send a test alert only to yourself.
For routine checks, run `node tools/salud.mjs`. It lists late data, errors and unusual values. An unusual value is not always wrong, so compare it with the source.

**If data collection stops.** Open `/data/latest.js` on your site. `checked` shows the last successful run of each task, even if one of its sources was missing. `errors` lists failed tasks, while `down`, `miss`, `partial` and `inaPart` give details of what was missing from runs that still finished. In `/data/rios.js` and `/data/oficial.js`, look at `err`. If only one source fails, it may be down or may have changed its format. Levels at Argentine ports are read every 10 minutes through another Worker (`src/pna.js`), and RíoAlert covers while that reading fails. If `pna` appears there, there is something to explain: `v` means it was read with the expired certificate, `d` is the last direct reading `r` is the last data RíoAlert got and `c` means neither of them is up to date. If `d` is missing or old, run `npx wrangler tail -c wrangler.pna.toml`. While the Prefectura certificate is expired, only the one listed in `src/pna.js` is accepted. Once it is renewed, reading goes back to normal by itself. If all of them stopped, check the scheduled runs and logs in the Cloudflare dashboard, or run `npx wrangler tail -c wrangler.cron.toml`. Then check the Workers and D1 quotas. On the free plan, daily quotas reset at 00:00 UTC.

**If a release goes wrong.** For the site, go back to an earlier deployment in the Pages project of the Cloudflare dashboard. For the Worker, run `npx wrangler rollback -c wrangler.cron.toml`. Rolling back code does not change the data. Before touching D1 tables, note the UTC time and the bookmark from `npx wrangler d1 time-travel info mi-base`. The free plan keeps 7 days. Going back loses anything saved after that point and brings back deleted rows, such as cancelled subscriptions and alerts already sent. So first remove the Worker’s cron trigger in the dashboard and wait 15 minutes for the change to apply. Save the current subscriptions with `npx wrangler d1 export mi-base --remote --table tg_subs --no-schema --output suscripciones.sql`. Run `npx wrangler d1 time-travel restore mi-base --bookmark=<bookmark>`. Clear the bot queue, the old subscriptions and the admin link with the `DELETE` command in step 4 of the Spanish section, then run `npx wrangler d1 execute mi-base --remote --file suscripciones.sql` and delete that file, which holds personal data. Add the `* * * * *` trigger again in the dashboard. Don’t redeploy the Worker for this if you rolled it back, because that would bring back the faulty version. Then repeat the checks listed after the handover steps.

**If no one carries it on.** Announce the closing date on the site and on Telegram, with links to official sites. On that day, deploy a separate folder to Pages that holds only an `index.html` with the closing notice and official links: `npx wrangler pages deploy cierre --branch main`. Without `_worker.js`, the board, error reports and bot stop taking in data. Without `404.html`, old addresses show the same notice. Disable the bot as described in the [README](README.md), then delete the scheduled Worker. To keep the river history, run `npx wrangler d1 export mi-base --remote --table nivel --table lectura --table pron --output historia.sql` and check that the file has the data. Then delete the whole D1 database, which holds personal data, and the earlier Pages deployments, which stay online at their own addresses with old readings. Leave the notice up until the domain expires.
