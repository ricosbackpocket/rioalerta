// node test/pages.mjs --sample=3 --lang=es --width=360 --tabs=8 --shard=1/2 --json=informe.json
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { BY_SLUG } from '../config/regions.js';

const { values: opt } = parseArgs({ options: Object.fromEntries(['shard', 'width', 'sample', 'lang', 'tabs', 'json'].map(k => [k, { type: 'string' }])) });
const base = new URL(process.env.BASE || 'http://localhost:4173');
const browser = process.env.BROWSER || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const widths = opt.width ? [+opt.width] : [360, 1280], tabs = +(opt.tabs ?? 8), sample = +(opt.sample ?? Infinity);
const [part, parts] = (opt.shard ?? '1/1').split('/').map(Number);
if (!widths.every(w => [360, 1280].includes(w)) || ![tabs, part, parts, ...(opt.sample == null ? [] : [sample])].every(n => Number.isSafeInteger(n) && n > 0)
  || part > parts || (opt.shard && !/^\d+\/\d+$/.test(opt.shard))) throw Error('Opciones inválidas');

function pages() {
  const paths = readdirSync(process.env.DIST || 'dist', { recursive: true }).map(p => p.replaceAll('\\', '/'))
    .filter(p => p.endsWith('/index.html') && (!opt.lang || p.split('/')[0] === opt.lang))
    .map(p => '/' + p.slice(0, -10)).sort();
  const slug = p => p.split('/')[2], regional = p => Object.hasOwn(BY_SLUG, slug(p));
  const regs = [...new Set(paths.filter(regional).map(slug))], n = Math.min(sample, regs.length);
  const chosen = new Set(Array.from({ length: n }, (_, i) => regs[Math.round(i * (regs.length - 1) / Math.max(1, n - 1))]));
  return paths.filter(p => !regional(p) || chosen.has(slug(p))).filter((_, i) => i % parts === part - 1);
}

// Se ejecuta dentro de la página.
function inspect(korean, zoneHome) {
  const root = document.documentElement, errors = [], hangul = /[\u3131-\uD79D]/;
  const selector = e => e.localName + (e.id ? '#' + e.id : [...e.classList].slice(0, 2).map(c => '.' + c).join(''));
  const add = (type, detail) => errors.push({ type, detail: detail.slice(0, 140) });
  if (root.scrollWidth > innerWidth) add('desborde', root.scrollWidth + ' px');
  const count = document.querySelectorAll('h1').length;
  if (count !== 1) add('cantidad h1', String(count));
  const lost = document.querySelector('main [class*="undefined"]');
  if (lost) add('estado sin definir', selector(lost));
  const text = document.body.innerText;
  for (const m of text.matchAll(/\b(?:undefined|NaN|null)\b|\[object\b|\{[\w.-]+\}/g)) add('texto', m[0]);
  if (!korean && hangul.test(text + document.title)) add('coreano', 'texto o título');
  const ups = document.querySelector('#s-near .ups');
  if (ups) {
    const marked = ups.querySelectorAll('li.me').length;
    if (marked !== 1) add('río arriba', marked + ' puertos con clase me');
    for (const li of ups.querySelectorAll('li:has(.uh)')) {
      const value = li.querySelector('.uv3 b')?.textContent, when = li.querySelector('.uv3 .ut')?.textContent;
      if (!li.querySelector('svg')) add('río arriba', 'sin gráfico: ' + li.innerText.slice(0, 40));
      if (/\d/.test(value) && !/\d/.test(when)) add('río arriba', 'sin fecha: ' + li.innerText.slice(0, 40));
    }
  }
  if (zoneHome) {
    const datos = JSON.parse(localStorage.getItem('datos2'));
    if (datos && !datos.bot && document.querySelector('a[href^="https://t.me/"][href*="?start="]')) add('Telegram', 'aviso sin bot');
    const height = root.scrollHeight;
    if (height > (innerWidth === 360 ? 5400 : 4500)) add('largo', height + ' px');
    for (const id of ['s-now', 's-level', 's-near', 's-rain', 's-call', 's-news']) {
      const section = document.getElementById(id);
      if (!section || !section.checkVisibility() || !/\d/.test(section.innerText)) continue;
      if (!section.querySelector('a[target=_blank]') && ![...section.querySelectorAll('.src')].some(e => e.textContent.trim())) add('sin fuente', '#' + id);
    }
    // Lo principal, arriba: cada renglón con su fuente. Río arriba: cada puerto con gráfico, y el nivel siempre con su fecha.
    const now = document.querySelectorAll('.now>li');
    if (!now.length) add('resumen', 'vacío');
    for (const li of now) if (!li.querySelector('.src')?.textContent.trim()) add('resumen', 'sin fuente: ' + li.textContent.trim().slice(0, 60));
    const ids = new Set(), titles = new Map();
    for (const e of document.querySelectorAll('[id]')) {
      if (ids.has(e.id)) add('repetido', '#' + e.id);
      ids.add(e.id);
    }
    for (const h of document.querySelectorAll('section h2')) {
      const title = h.textContent.trim().replace(/\s+/g, ' '), section = h.closest('section');
      if (title && titles.has(title) && titles.get(title) !== section) add('repetido', 'Título de sección: ' + title);
      titles.set(title, section);
    }
  }
  for (const e of document.querySelectorAll('*')) {
    if (!korean) for (const a of ['title', 'aria-label', 'alt', 'placeholder']) {
      if (hangul.test(e.getAttribute(a))) add('coreano', selector(e) + ' [' + a + ']');
    }
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (e.matches('h1,h2,h3,a,button') && !(e.innerText ?? e.textContent).trim() && !e.getAttribute('aria-label')?.trim()) add('vacío', selector(e));
    const box = e.getBoundingClientRect();
    if (!box.width || !box.height || box.right <= innerWidth + 1) continue;
    let p = e.parentElement;
    while (p && p !== document.body && p !== root && !/^(auto|scroll|hidden|clip)$/.test(getComputedStyle(p).overflowX)) p = p.parentElement;
    if (!p || p === document.body || p === root) add('fuera de pantalla', selector(e));
  }
  return errors;
}

async function connect(child, dir) {
  let port, path;
  for (let i = 0; i < 200 && !path; i++) {
    if (child.exitCode != null) throw Error('Chrome terminó antes de iniciar CDP');
    await sleep(50);
    try { [port, path] = readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').trim().split(/\r?\n/); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  if (!path) throw Error('Chrome no publicó DevToolsActivePort');
  const ws = new WebSocket('ws://127.0.0.1:' + port + path), pending = new Map(), listeners = new Map();
  let id = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return listeners.get(m.sessionId)?.(m.method, m.params);
    pending.get(m.id)?.(m);
  };
  ws.onclose = () => { for (const done of pending.values()) done({ error: { message: 'Chrome desconectado' } }); };
  await new Promise((resolve, reject) => {
    const timer = setTimeout(fail, 5000);
    function fail() { clearTimeout(timer); reject(Error('No se pudo conectar a Chrome')); }
    ws.onerror = fail;
    ws.onopen = () => { clearTimeout(timer); ws.onerror = null; resolve(); };
  });
  function call(method, params = {}, sessionId, timeout = 10000) {
    return new Promise((resolve, reject) => {
      if (ws.readyState !== WebSocket.OPEN) return reject(Error('Chrome desconectado'));
      const key = ++id, timer = setTimeout(() => done({ error: { message: 'tiempo agotado' } }), timeout);
      function done({ result, error }) {
        clearTimeout(timer); pending.delete(key);
        if (error) reject(Error(method + ': ' + error.message)); else resolve(result);
      }
      pending.set(key, done);
      ws.send(JSON.stringify({ id: key, method, params, sessionId }));
    });
  }
  return { call, listeners, ws };
}

const paths = pages(), jobs = widths.flatMap(width => paths.map(page => ({ page, width }))), failures = [];
if (!jobs.length) throw Error('No hay páginas para revisar');
let next = 0;
async function runTab({ call, listeners }) {
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  const cmd = (method, params, timeout) => call(method, params, sessionId, timeout);
  await Promise.all(['Page', 'Runtime', 'Log'].map(d => cmd(d + '.enable')));
  let width;
  while (next < jobs.length) {
    const job = jobs[next++], errors = [];
    const zoneHome = /^\/[^/]+\/[^/]+\/$/.test(job.page) && Object.hasOwn(BY_SLUG, job.page.split('/')[2]);
    if (job.width !== width) {
      width = job.width;
      await cmd('Emulation.setDeviceMetricsOverride', { width, height: width === 360 ? 800 : 900, mobile: false, deviceScaleFactor: 1 });
    }
    let loaded = false, ready = false;
    listeners.set(sessionId, (event, p) => {
      if (event === 'Page.frameNavigated' && !p.frame.parentId) loaded = true;
      if (event === 'Runtime.exceptionThrown') errors.push({ type: 'excepción', detail: p.exceptionDetails.exception?.description || p.exceptionDetails.text });
      if (event === 'Runtime.consoleAPICalled' && p.type === 'error') errors.push({ type: 'console.error', detail: p.args.map(a => a.description ?? a.value).join(' ') });
      if (event === 'Log.entryAdded' && p.entry.level === 'error') {
        const e = p.entry;
        if (e.source === 'network' && e.url && URL.canParse(e.url) && new URL(e.url).host !== base.host) return;
        errors.push({ type: 'registro', detail: e.text + ' ' + (e.url || '') });
      }
    });
    const end = Date.now() + 8000;
    try {
      const nav = await cmd('Page.navigate', { url: new URL(job.page, base).href }, 8000);
      if (nav.errorText) throw Error(nav.errorText);
      while (Date.now() < end) {
        if (loaded) {
          const expression = "document.documentElement?.dataset.ready === '1' && (" + inspect + ')(' + job.page.startsWith('/ko/') + ',' + zoneHome + ')';
          const res = await cmd('Runtime.evaluate', { expression, returnByValue: true }, end - Date.now());
          if (res.exceptionDetails) throw Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
          if (Array.isArray(res.result.value)) { errors.push(...res.result.value); ready = true; break; }
        }
        await sleep(40);
      }
    } catch (e) { errors.push({ type: 'navegación', detail: e.message }); }
    if (!ready) {
      errors.push({ type: 'sin listo', detail: '' });
      await cmd('Page.stopLoading');
    }
    if (errors.length) failures.push({ ...job, errors });
  }
}

const dir = mkdtempSync(join(tmpdir(), 'auditoria-'));
let chrome, cdp;
async function cleanup() {
  if (chrome?.pid && chrome.exitCode == null && chrome.signalCode == null) {
    const exited = once(chrome, 'exit');
    if (cdp) await cdp.call('Browser.close', {}, undefined, 1000).catch(() => {});
    if (chrome.exitCode == null && chrome.signalCode == null) {
      const timer = setTimeout(() => chrome.kill('SIGKILL'), 1500);
      await exited; clearTimeout(timer);
    }
  }
  cdp?.ws.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
}
let stop;
const interrupted = new Promise((_, reject) => { stop = () => reject(Error('Interrumpido')); });
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, stop);
try {
  chrome = spawn(browser, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--disable-background-networking'], { windowsHide: true, stdio: 'ignore' });
  await once(chrome, 'spawn');
  cdp = await Promise.race([connect(chrome, dir), interrupted]);
  await Promise.race([Promise.all(Array.from({ length: Math.min(tabs, jobs.length) }, () => runTab(cdp))), interrupted]);
} finally {
  await cleanup();
}

const groups = new Map();
for (const f of failures) for (const { type, detail } of f.errors) {
  if (!groups.has(type)) groups.set(type, new Map());
  const key = f.page + ' (' + f.width + ')', examples = groups.get(type);
  if (!examples.has(key)) examples.set(key, detail);
}
for (const [type, examples] of groups) {
  console.log(type, examples.size);
  for (const [page, detail] of [...examples].slice(0, 5)) console.log(' ', page, detail.slice(0, 160));
}
console.log('Total:', paths.length, 'páginas,', jobs.length, 'revisiones,', failures.length, 'con fallos');
if (opt.json) writeFileSync(opt.json, JSON.stringify({ total: jobs.length, failures }, null, 2));
if (failures.length) process.exitCode = 1;
