// Estado guardado ('latest', unos 170 KB). Leerlo y escribirlo entero en cada corrida se llevaba más que los 10 ms de CPU del plan gratuito.
// Cada tarea trae solo las partes que usa y la base cambia solo esas: el resto no pasa por el Worker.
import { emptyState } from './collect.js';

// top y reg: lectura y escritura. read: solo lectura. set: solo escritura (null borra el valor, si falta se conserva).
const USES = {
  dmhfc: { top: ['dmhfc'] }, salto: { top: ['sg'] },
  levels: { top: ['pna'], reg: ['lv'] }, sgb: { reg: ['lv', 'ser', 'hist'] }, sg: { reg: ['lv', 'ser', 'hist'] }, dmh: { reg: ['lv', 'ser', 'hist'], set: ['tr', 'cal'] }, details: { top: ['partial'], reg: ['ser', 'fc', 'q'] },
  ina: { top: ['inaPart'], reg: ['fc'] }, calc: { read: ['lv', 'ser', 'rain', 'wx'], set: ['tr', 'cal'] },
  flow: { reg: ['lv', 'ser', 'q'] }, weather: { set: ['wx'] }, dry: { set: ['dry', 'rain'] },
  alertsSmn: { top: ['alerts', 'miss'] }, alertsWmo: { top: ['alerts', 'miss'] }, news: { top: ['news', 'down'] }, news2: { top: ['news', 'down'] },
  social: { top: ['social'] }, roads: { top: ['roads'] }, quakes: { top: ['quakes'] }, gdacs: { top: ['gdacs'] },
};
const ALWAYS = ['checked', 'errors', 'bot'], REG = ['lv', 'ser', 'fc', 'tr', 'cal', 'q', 'hist', 'wx', 'dry', 'rain'];
// Tareas cuyos datos pueden terminar en un aviso de Telegram. El pronóstico de lluvia se revisa solo cuando llega uno nuevo (cada 30 minutos).
export const NOTIFY = new Set(['levels', 'dmh', 'details', 'weather', 'alertsSmn', 'alertsWmo', 'news', 'news2', 'roads']);
const uses = task => ({ top: [], reg: [], read: [], set: [], ...USES[task] }), path = f => `'$.${f}'`;

// Las consultas se arman acá y las corre el Worker, juntas en un solo viaje a la base: cada viaje cuesta CPU.
const GOOD = "k = 'latest' AND EXISTS (SELECT 1 FROM kv WHERE k = 'turno' AND v = ?1) AND iif(json_valid(v), json_type(v, '$.checked'), '') = 'object'"; // una fila rota cuenta como si no estuviera
// Lo mínimo para decidir qué toca.
export const headQuery = (db, owner) => db.prepare(`SELECT ${ALWAYS.map(f => `v -> ${path(f)} ${f}`).join()} FROM kv WHERE ${GOOD}`).bind(owner);
// null: todavía no hay nada guardado, o está roto y hay que empezar de nuevo.
export const head = row => row ? { ...emptyState(), ...parts(row, ALWAYS) } : null;
const parts = (row, names) => Object.fromEntries(names.filter(f => row[f] != null).map(f => [f, JSON.parse(row[f])]));

// Las partes de la tarea, con su historial y la memoria de los avisos.
export function loadQuery(db, owner, task, key) {
  const { top, reg, read } = uses(task), fields = reg.concat(read), skip = REG.filter(f => !fields.includes(f));
  const cols = [...top.map(f => `v -> ${path(f)} ${f}`), "(SELECT v FROM kv WHERE k = ?2) seen", "(SELECT v FROM kv WHERE k = 'tgMem') mem",
    ...fields.length ? [`(SELECT json_group_object(key, json(iif(type = 'object', json_remove(value, ${skip.map(path)}), '{}'))) FROM json_each(v, '$.regions')) regions`] : []];
  return db.prepare(`SELECT ${cols.join()} FROM kv WHERE ${GOOD}`).bind(owner, key || '');
}
// Las agrega a st.
export function load(st, task, row) {
  const { top, reg, read } = uses(task), r = row || {};
  Object.assign(st, parts(r, reg.length || read.length ? [...top, 'regions'] : top));
  return { seen: r.seen, mem: r.mem, was: r.regions };
}

// Escribe en 'latest' las partes de la tarea, si la corrida todavía tiene el turno.
export function store(db, owner, st, task, was) {
  const { top, reg, read, set } = uses(task), names = [...ALWAYS, ...top], args = [owner], arg = v => '?' + args.push(v);
  const has = names.filter(f => st[f] !== undefined), gone = [...names.filter(f => st[f] === undefined), 'feeds']; // feeds: estados anteriores al historial separado
  let v = `json_remove(json_set(v, ${has.map(f => `${path(f)}, json(${arg(JSON.stringify(st[f]))})`)}), ${gone.map(path)})`;
  const all = [...reg, ...set], data = read.length ? {} : st.regions;
  if (read.length) for (const [s, r] of Object.entries(st.regions)) {
    if (reg.length || set.some(f => r[f] !== undefined)) data[s] = Object.fromEntries(all.map(f => [f, r[f]]));
  }
  const regions = all.length ? JSON.stringify(data) : was;
  if (regions !== was && Object.keys(data).length) {
    // n: lo nuevo de la zona; o: lo que había. '->' da NULL si el campo no está, y entonces se quita.
    const n = arg(regions), value = f => reg.includes(f) ? `n -> ${path(f)}` : `json(coalesce(n -> ${path(f)}, o -> ${path(f)}))`;
    v = `json_set(${v}, '$.regions', json((SELECT json_group_object(s, json(json_remove(json_set(o, ${all.map(f => `${path(f)}, ${value(f)}`)}), ${all.map(f => `iif(${value(f)} IS NULL, ${path(f)}, '$.-')`)})))
      FROM (SELECT s, coalesce(max(o), '{}') o, coalesce(max(n), '{}') n FROM (SELECT key s, iif(type = 'object', value, '{}') o, NULL n FROM json_each(v, '$.regions') UNION ALL SELECT key, NULL, value FROM json_each(${n})) GROUP BY s))))`;
  }
  return db.prepare(`UPDATE kv SET v = ${v} WHERE k = 'latest' AND EXISTS (SELECT 1 FROM kv WHERE k = 'turno' AND v = ?1)`).bind(...args);
}
// La primera vez no hay fila que actualizar (o la que hay no sirve).
export const create = (db, owner) => db.prepare("INSERT INTO kv (k, v) SELECT 'latest', ?1 FROM kv WHERE k = 'turno' AND v = ?2 ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(emptyState()), owner);
