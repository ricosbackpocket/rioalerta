// El identificador del marcador incluye la cuenca. Hay códigos de estación repetidos.
export function* markers(html) {
  const re = /relatorio\.php\?(?:apenas_grafico=sim&)?(bacia=([\w-]+)&pm=(\d+)&s=(\d*)&sr=(\d*))"[^]*?circleMarker\(\[([-\d.]+),\s*([-\d.]+)\][^]*?fillColor:\s*"([^"]*)"[^]*?bindTooltip\("([^"]+)"/g;
  for (const [, q, b, pm, s, sr, lat, lon, color, title] of html.matchAll(re))
    yield { id: b + '_pm' + pm + '_s' + s + '_sr' + sr, q, lat, lon, color, title };
}
export function* tables(html) {
  for (const [, row] of html.matchAll(/<tr\b[^>]*>([^]*?)<\/tr>/gi)) {
    const link = /historico-datos\/(\d+)\/([\w-]+)/.exec(row);
    if (!link) continue;
    const cells = [...row.matchAll(/<td\b[^>]*>([^]*?)<\/td>/gi)].map(m => m[1].replace(/<[^>]+>/g, '').trim());
    yield { id: link[1], slug: link[2], cells };
  }
}
