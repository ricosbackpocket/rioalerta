// node og.mjs — imágenes para compartir e iconos de instalación, sin fuentes externas.
import { writeFileSync, readFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { LANGS, strings } from './config/i18n.js';
import { NAME, SHORT, SITE } from './config/site.js';

const browser = process.env.BROWSER || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
let ticks = '';
for (let i = 0; i < 47; i++) {
  const y = 60 + i * 13, c = Math.floor(i / 10) % 2 ? '#c3161c' : '#10262d';
  ticks += `<rect y="${y}" width="${i % 10 === 0 ? 150 : i % 5 === 0 ? 62 : 32}" height="6" fill="${c}"/>`;
  if (i % 10 === 0) ticks += `<text x="138" y="${y - 10}" text-anchor="end" font-weight="700" font-size="64" fill="${c}">${11 - i / 10}</text>`;
}
function card(l) {
  return `<!doctype html><html lang="${l}"><meta charset="utf-8"><style>
  body{margin:0;background:#0a4a5c;color:white;font-family:"Segoe UI","Malgun Gothic",sans-serif}
  main{position:absolute;left:68px;top:60px;width:694px;height:510px;display:grid;grid-template-rows:50px 246px 118px 36px;gap:20px}
  main>*{margin:0;min-width:0;min-height:0;line-height:1.16;overflow-wrap:anywhere;text-wrap:balance;word-break:keep-all}
  b{color:#f2b134;font-size:36px}h1{font-size:88px;line-height:1.06;align-content:center}p{font-size:36px}footer{font-size:26px;color:#dcebe6;white-space:nowrap}
  svg{position:absolute;right:0;top:0}
  </style><main><b>${esc(SHORT[l])}</b><h1>${esc(NAME[l])}</h1><p>${esc(strings(l).tagline)}</p><footer>${esc(new URL(SITE).host)}</footer></main>
  <svg width="370" height="630"><rect width="370" height="630" fill="#dcebe6"/><rect x="70" width="150" height="630" fill="#fff"/><g transform="translate(70 0)">${ticks}</g><path fill="#0f6277" fill-opacity=".72" d="M0 250q46 -16 92 0t92 0 92 0 92 0 92 0V630H0z"/></svg>
  <script>
  for (const el of document.querySelector('main').children) {
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (size > 1 && (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)) el.style.fontSize = --size + 'px';
  }
  </script>`;
}
// El dibujo del favicon, sin esquinas redondeadas. La regla cabe en el círculo seguro.
const icon = `<!doctype html><style>body{margin:0;background:#0a4a5c}svg{display:block}</style>
<svg width="512" height="512" viewBox="0 0 32 32"><path d="M12 4h8v24h-8z" fill="#fff"/><path d="M12 8h5v2h-5zm0 5h5v2h-5zm0 10h5v2h-5z" fill="#c3161c"/><path d="M0 18q4-3 8 0t8 0 8 0 8 0v14H0z" fill="#f2b134" opacity=".9"/></svg>`;
const jobs = [...LANGS.map(l => ['og', l, card(l), 1200, 630]), ...[192, 512, 180].map(n => ['icon', n, icon, n, n])];
const tmp = mkdtempSync(join(tmpdir(), 'og-'));
async function render([dir, id, html, w, h]) {
  const file = join(tmp, id + '.html'), png = join(tmp, id + '.png');
  writeFileSync(file, html);
  await promisify(execFile)(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + join(tmp, 'p-' + id), '--window-size=' + (dir === 'icon' ? '512,512' : '1200,630'),
    '--force-device-scale-factor=' + (dir === 'icon' ? w / 512 : 1), '--screenshot=' + png, pathToFileURL(file).href], { timeout: 30000, windowsHide: true });
  const data = readFileSync(png), x = data.readUInt32BE(16), y = data.readUInt32BE(20);
  if (data.toString('ascii', 1, 4) !== 'PNG' || x !== w || y !== h) throw Error(`${id}: ${x}×${y}, se esperaba ${w}×${h}`);
  mkdirSync('web/' + dir, { recursive: true });
  writeFileSync(`web/${dir}/${id}.png`, data);
}
try {
  // Esperar también a los demás navegadores si falla uno, antes de borrar los perfiles.
  const results = await Promise.allSettled(Array.from({ length: 4 }, async () => { while (jobs.length) await render(jobs.shift()); }));
  for (const r of results) if (r.status === 'rejected') throw r.reason;
} finally { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
console.log('imágenes listas');
