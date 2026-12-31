# Seguridad · Security

Avisá por el canal privado de GitHub de este repositorio, en **Security → Report a vulnerability**. Nunca lo cuentes en un pull request ni en otro lugar público. Explicá cómo reproducir la falla y qué permite ver o cambiar. Usá datos ficticios y omití los secretos.

No hagas pruebas contra el sitio real. Hay gente que lo usa durante las inundaciones. Probá en una copia aislada.

Si vas a publicar tu propia copia:

- Generá una clave larga, aleatoria y única con un gestor de contraseñas. Guardala como secreto `ADMIN_KEY` de **Pages** con `npx wrangler pages secret put ADMIN_KEY`.
- Si usás Telegram, guardá `TELEGRAM_BOT_TOKEN` como secreto del **Worker programado** con `npx wrangler secret put TELEGRAM_BOT_TOKEN -c wrangler.cron.toml`.
- Mantené los secretos fuera del repositorio. Cambiá `ADMIN_PATH` y protegé el acceso con la clave. Activá la verificación en dos pasos en GitHub y Cloudflare.

## English

Report vulnerabilities privately on GitHub under **Security → Report a vulnerability** in this repository. Never describe them in a pull request or any other public place. Describe how to reproduce the problem and what it exposes or lets someone change. Use dummy data and leave out secrets.

Never test against the live site. People rely on it during floods. Use an isolated copy.

If you’re deploying your own copy:

- Generate a long, random, unique key with a password manager. Store `ADMIN_KEY` as a **Pages** secret.
- If you use Telegram, store `TELEGRAM_BOT_TOKEN` as a **scheduled Worker** secret. The commands above set each secret in the right service.
- Keep secrets out of the repository. Change `ADMIN_PATH` and protect access with the key. Enable two-step verification on GitHub and Cloudflare.
