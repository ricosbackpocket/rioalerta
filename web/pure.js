const PURE = (() => {
  const rad = Math.PI / 180, valid = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon);
  function km(a, b) {
    const h = Math.sin((a.lat - b.lat) * rad / 2) ** 2 +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((a.lon - b.lon) * rad / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
  }
  const todayIdx = (days, today) => (days || []).findIndex(d => d && d[0] === today);
  function risks(D, today) {
    const out = [], days = D?.wx?.days, i = todayIdx(days, today);
    if (i >= 0) {
      let heat, rain = 0;
      for (const d of days.slice(i, i + 3)) {
        if (!d || Date.parse(d[0]) - Date.parse(today) >= 3 * 864e5) continue;
        if (Number.isFinite(d[7]) && (!heat || d[7] > heat.v)) heat = { k: 'heat', v: d[7], d: d[0] };
        if (Number.isFinite(d[1])) rain += d[1];
      }
      if (heat?.v >= 41) out.push(heat);
      if (rain >= 100) out.push({ k: 'rain', v: Math.round(rain) });
    }
    const { r90: r, n90: n } = D?.dry || {};
    if (Number.isFinite(r) && n >= 60 && r < n * 0.5) out.push({ k: 'dry', v: Math.round(100 * r / n), r, n });
    return out;
  }
  function nearest(list, lat, lon) {
    const p = { lat, lon };
    let best = null;
    if (valid(p)) for (const item of list || []) if (valid(item)) {
      const d = km(p, item);
      if (!best || d < best.km) best = { item, km: d };
    }
    return best;
  }
  function barrioNear(barrios, lat, lon, max = 3) {
    const best = nearest(barrios, lat, lon);
    return best?.km <= max ? best : null;
  }
  function quakesNear(quakes, r, max = 300) {
    const out = [];
    if (valid(r)) for (const q of quakes || []) if (valid(q)) {
      const d = km(q, r);
      if (d <= max) out.push({ ...q, km: Math.round(d) });
    }
    return out.sort((a, b) => new Date(b.at) - new Date(a.at));
  }
  // En píxeles. Al juntar dos círculos cambian el centro y el radio: revisar de nuevo.
  function mapGroups(points) {
    const fixed = points.find(p => p.fixed), out = [];
    for (const p of [...points].sort((a, b) => a.x - b.x || a.y - b.y || b.weight - a.weight || String(a.id).localeCompare(String(b.id)))) {
      if (p === fixed) continue;
      const items = [p]; let x = p.x, y = p.y, radius = 12, weight = p.weight;
      for (;;) {
        if (fixed) {
          const dx = x - fixed.x, dy = y - fixed.y, d = Math.hypot(dx, dy);
          if (d < radius + 14) { x = fixed.x + (d ? dx / d : 1) * (radius + 14); y = fixed.y + (d ? dy / d : 0) * (radius + 14); }
        }
        const i = out.findIndex(g => (x - g.x) ** 2 + (y - g.y) ** 2 < (radius + g.radius + 2) ** 2);
        if (i < 0) break;
        const [g] = out.splice(i, 1);
        items.push(...g.items); weight = Math.max(weight, g.weight); radius = 20;
        x = items.reduce((s, q) => s + q.x, 0) / items.length;
        y = items.reduce((s, q) => s + q.y, 0) / items.length;
      }
      out.push({ x, y, radius, weight, items });
    }
    if (fixed) out.push({ x: fixed.x, y: fixed.y, radius: 12, weight: fixed.weight, items: [fixed] });
    return out;
  }
  // Lo que cada pronóstico decía n días antes. iss: [[día en que salió, [[día, nivel, mínimo, máximo], ...], cómo se guardó], ...]
  function ahead(iss, n) {
    const out = [];
    for (const [em, pts, re] of iss || []) {
      const p = (pts || []).find(p => Math.round((Date.parse(p[0]) - Date.parse(em)) / 864e5) === n);
      if (p && Number.isFinite(p[1])) out.push({ k: p[0], v: p[1], lo: p[2], hi: p[3], em, re: re || 0 });
    }
    return out.sort((a, b) => a.k < b.k ? -1 : 1);
  }
  // Error medio, para qué lado (negativo: el río vino más alto), en metros, y cuántas veces quedó dentro del margen (rated: días con margen). obs: { día: nivel medido }
  function score(list, obs) {
    let n = 0, abs = 0, sum = 0, inside = 0, rated = 0;
    for (const p of list) if (Number.isFinite(obs[p.k])) { const e = p.v - obs[p.k]; n++; abs += Math.abs(e); sum += e; if (Number.isFinite(p.lo) && Number.isFinite(p.hi)) { rated++; if (obs[p.k] >= p.lo - .005 && obs[p.k] <= p.hi + .005) inside++; } }
    return { n, mae: n ? abs / n : null, bias: n ? sum / n : null, inside, rated };
  }
  // Corre los marcadores que se pisan, lo justo para verlos enteros. w y h: medio ancho y medio alto. Los fijos no se mueven y nadie se aleja más de `tope` píxeles de su lugar.
  function separar(marcas, tope = 14, aire = 2) {
    const p = marcas.map(m => ({ x: m.x, y: m.y, w: m.w, h: m.h, fijo: m.fijo })), mover = (q, m, eje, d) => {
      q[eje] += d; const a = q.x - m.x, b = q.y - m.y, r = Math.hypot(a, b); if (r > tope) { q.x = m.x + a * tope / r; q.y = m.y + b * tope / r; }
    };
    let pisados = false;
    for (let vuelta = 0; vuelta < 60; vuelta++) {
      pisados = false;
      for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
        const a = p[i], b = p[j]; if (a.fijo && b.fijo) continue;
        const dx = b.x - a.x, dy = b.y - a.y, sx = a.w + b.w + aire - Math.abs(dx), sy = a.h + b.h + aire - Math.abs(dy); if (sx < .5 || sy < .5) continue;
        pisados = true; const eje = sx < sy ? 'x' : 'y', s = (eje === 'x' ? dx : dy) < 0 ? -1 : 1, d = s * Math.min(sx, sy), k = a.fijo ? 0 : b.fijo ? 1 : .5;
        if (k) mover(a, marcas[i], eje, -d * k); if (k < 1) mover(b, marcas[j], eje, d * (1 - k));
      }
      if (!pisados) break;
    }
    // Empujar no siempre alcanza: al que quedó pisado se le busca, alrededor de su lugar, el hueco libre más cercano. Se va en orden: los primeros de la lista eligen antes.
    if (pisados) {
      const libre = (a, i) => p.every((b, j) => j === i || (!b.fijo && j > i) || a.w + b.w + aire - Math.abs(b.x - a.x) < .5 || a.h + b.h + aire - Math.abs(b.y - a.y) < .5);
      p.forEach((a, i) => {
        if (a.fijo || libre(a, i)) return;
        for (let r = 0; r <= tope; r += 2) for (let g = 0; g < 16; g++) { const q = { ...a, x: marcas[i].x + r * Math.cos(g * Math.PI / 8), y: marcas[i].y + r * Math.sin(g * Math.PI / 8) }; if (libre(q, i)) { a.x = q.x; a.y = q.y; return; } }
      });
      pisados = p.some((a, i) => !a.fijo && !libre(a, i));
    }
    // Los que ni así tienen lugar: quedarían en buena parte debajo de un fijo o de otro que ya entró.
    const sobra = []; p.forEach((a, i) => { sobra[i] = !a.fijo && p.some((b, j) => (b.fijo || (j < i && !sobra[j])) && a.w + b.w - Math.abs(b.x - a.x) > a.w * .6 && a.h + b.h - Math.abs(b.y - a.y) > a.h * .6); });
    return { pisados, sobra, l: p.map((q, i) => [Math.round((q.x - marcas[i].x) * 10) / 10, Math.round((q.y - marcas[i].y) * 10) / 10]) };
  }
  // Dos decimales, como se muestra y como compara el bot. Primero a milímetros: 9.995 × 100 da 999,4999.
  const r2 = v => Math.round(Math.round(v * 1000) / 10) / 100;
  return { r2, ahead, score, todayIdx, risks, nearest, barrioNear, quakesNear, km, mapGroups, separar };
})();
