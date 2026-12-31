# Cómo colaborar · Contributing

**¿Viste un dato equivocado?** No hace falta saber programar ni tener cuenta en GitHub. Usá el botón «Avisar un error» al pie de cada página del sitio, enlazado en el [README](README.md). · **Seen wrong information?** You don’t need to code or have a GitHub account. Use the “Report an error” button at the bottom of each page of the site, linked from the [README](README.md).

Recibimos cambios por pull request. Los revisamos uno por uno y no prometemos plazos ni aceptar todo.

1. Hacé un fork, cambiá lo que haga falta y abrí un pull request que explique qué cambia y por qué.
2. Lo leemos y lo probamos. Si va, lo pasamos al código original del sitio y lo publicamos con la versión siguiente.
3. Esa versión también llega a este repositorio. Entonces cerramos tu pull request con un enlace al cambio: no usamos el botón de fusionar, porque acá solo hay una copia del código.

We take changes through pull requests. We review each one and make no promises about timing or acceptance.

1. Fork the repository, make your change and open a pull request that says what changes and why.
2. We read it and test it. If it fits, we move it into the site’s original code and release it with the next version.
3. That version also reaches this repository. We then close your pull request with a link to the change. We don’t use the merge button, because this is only a copy of the code.

## Reglas · Rules

- Avisá de las vulnerabilidades por el [canal privado de GitHub](SECURITY.md). Nunca en un pull request. · Report vulnerabilities through [GitHub’s private channel](SECURITY.md). Never in a pull request.
- No incluyas datos reales de usuarios ni secretos en el código, las pruebas, las capturas o los informes. · Keep real user data and secrets out of code, tests, screenshots and reports.
- Para un cambio grande, abrí primero un pull request en borrador con un cambio inicial y explicá la idea. Los issues están cerrados. · For a large change, open a draft pull request with an initial change and explain the idea. Issues are turned off.
- Todo dato nuevo lleva fuente, fecha y enlace. Primero organismos públicos. · Give the source, date and link for each new item. Prefer public agencies.
- Para cambiar teléfonos de emergencia, centros de evacuados, rutas o consejos de evacuación, incluí un enlace a un organismo oficial del mismo país, a la Cruz Roja o a la ONU y la fecha en que comprobaste el dato. Otra persona debe revisar el cambio antes de publicarlo. Nunca copies estos datos de un país a otro. · Changes to emergency numbers, evacuation centres, routes or evacuation advice require a link to an official agency in the same country, the Red Cross or the UN, plus the date you verified the information. Someone else must review the change before publication. Never copy this information from one country to another.
- Si un valor cambia de golpe, mostralo y pedí confirmación a la fuente. · Show sudden changes and ask the source to confirm them.
- Sin dependencias nuevas ni pedidos más seguidos a las fuentes. · No new dependencies, no faster polling.
- Solo quien mantiene el proyecto aprueba cambios. Enviar un cambio no modifica ningún sitio en funcionamiento. · Only the maintainer approves changes. A pull request leaves the live site untouched.

## Antes de enviar · Before you submit

- [ ] Con Node 24 o posterior, pasan `node build.mjs` y `node --test "test/*.test.mjs"`. · Both commands pass with Node 24 or later.
- [ ] Miré el cambio en una pantalla de teléfono y en una de computadora. · I checked the change on a phone-sized and a desktop screen.
- [ ] Los textos nuevos están en español, inglés y portugués. Si no pude traducir alguno, lo digo en el pull request. · New text is in Spanish, English and Portuguese. If I couldn’t translate something, I say so in the pull request.
- [ ] Los teléfonos, rutas, refugios y consejos son del mismo país que la zona donde aparecen. · Phone numbers, roads, shelters and advice belong to the same country as the area where they appear.
- [ ] Los ejemplos de las pruebas son inventados. · Examples in tests are made up.
