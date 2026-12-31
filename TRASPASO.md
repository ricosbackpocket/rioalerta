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
3. **Pages y Worker.** En la cuenta nueva, vinculá ambos a la misma D1 como `DB` en `wrangler.toml` y `wrangler.cron.toml`. Publicá ambos según el [README](README.md).
4. **Secretos.** Generá una `ADMIN_KEY` nueva para Pages. Cuando el bot esté listo, guardá un `TELEGRAM_BOT_TOKEN` nuevo en el Worker programado. Nunca pases los secretos anteriores.
5. **Bot de Telegram.** Creá uno nuevo con BotFather e invitá a la gente a suscribirse otra vez. Si ambas partes están de acuerdo, pueden transferir el bot con BotFather. También en ese caso, usá un token nuevo y dejá fuera las suscripciones.
6. **Dominio, al final.** Bajá el TTL de los registros DNS con antelación. Quitá el bloqueo de transferencia y pedí el código de autorización al registrador. Transferí el dominio y apuntalo al sitio nuevo. Mantené el sitio anterior en línea hasta comprobar que el nuevo funciona.

## Después del traspaso

- [ ] Comprobá que las tareas programadas del Worker se ejecuten cada minuto.
- [ ] Revisá la fecha y hora del último dato de cada fuente según su frecuencia de actualización.
- [ ] Enviá un aviso de prueba solo a tu propio chat.
- [ ] Abrí la página de cada país y comprobá que muestre los datos.

## Mantenimiento de rutina

Si una fuente cambia de formato, corré `node tools/salud.mjs`. Compará los campos, las unidades y la hora del dato original con lo que muestra el sitio.

## English summary

You can [run your own copy](README.md) without asking permission. You’re responsible for it. Check the [data terms](DATOS.md).
Taking over the original requires the maintainer’s agreement. Until then, only the author maintains it while it is online. This guide makes no promises on the author’s behalf and sets no deadlines.

1. Hand over the repository without secrets.
2. Apply `schema.sql` to a new D1 database. Export only public data from `nivel`, `lectura`, `pron` and `avisos`. Check that the warnings in `avisos` contain no personal data before importing them. Never hand over personal data. Delete it or notify those affected before the handover. Exclude all other tables.
3. Deploy Pages and the Worker in the new account with the same D1 binding.
4. Use fresh secrets for Pages and the Worker. Never share the old ones.
5. Use BotFather to create a new bot and invite people to subscribe again, or transfer the bot through BotFather with both parties’ agreement. Use a new token either way.
6. Transfer the domain last. Lower the DNS TTL in advance, unlock the domain and request the registrar’s authorization code. Keep the old site online until the new one works.

Afterwards, check the scheduled Worker tasks, each source’s latest timestamp and every country page. Send a test alert only to yourself.
If a source changes format, run `node tools/salud.mjs` and compare fields, units and timestamps with the source.
