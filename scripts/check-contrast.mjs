// Text contrast on dark bands (added 2026-11-30 after Suhen: "its hard to read this layer" — grey .prose text and purple
// links sat on the dark purple band of /seo-packages-malaysia/). Run by `npm test` after check-site.mjs.
//
// It opens every built page in headless Chrome (through the DevTools protocol: no npm package), and checks every piece of
// visible text inside a dark surface (.dark bands, the .pshort and .bshort answer boxes) against that surface's LIGHTEST colour, so it
// passes everywhere on the gradient. WCAG AA: 4.5:1 for normal text, 3:1 for large text (24px+, or 18.66px+ bold).
// Text that sits on its own background inside the band (cards, buttons, chips) is skipped: it is not on the band.
//
// Chrome is found from CHROME_PATH, the usual Windows / Linux places, or Playwright's browser cache.
// No Chrome found: it fails on CI (GitHub Actions) and only warns on a PC, so a build never silently skips it in CI.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';

const dist = 'dist';
// The lightest point of each dark surface (site.css .dark: the radial glow rgba(176,108,255,.22) over #3d0a66; page.css .pshort and blog.css .bshort end at #3d0a66).
const SURFACES = { '.dark': [86, 31, 136], '.pshort': [61, 10, 102], '.bshort': [61, 10, 102], '.xb-pin .slist li.on': [143, 43, 217], '.xb-pin .clist li.on': [143, 43, 217] };
// Home FAQ: the light end of the gradient is --plum2. Desktop adds an 8% white bubble.
const FAQ = { '.chatlog .bub.ai': [59, 32, 86], '.qlist .qa': [42, 13, 71] };

function findChrome() {
  const list = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'];
  const pw = path.join(os.homedir(), process.platform === 'win32' ? 'AppData/Local/ms-playwright' : '.cache/ms-playwright');
  if (fs.existsSync(pw)) for (const d of fs.readdirSync(pw).filter((x) => /^chromium-\d+$/.test(x)).sort().reverse())
    list.push(path.join(pw, d, 'chrome-win64', 'chrome.exe'), path.join(pw, d, 'chrome-win', 'chrome.exe'), path.join(pw, d, 'chrome-linux', 'chrome'), path.join(pw, d, 'chrome-linux64', 'chrome'));
  return list.find((p) => p && fs.existsSync(p));
}

const chrome = findChrome();
if (!chrome) {
  console.log(`${process.env.CI ? 'FAIL' : 'WARN'} contrast check: no Chrome found (set CHROME_PATH).`);
  process.exit(process.env.CI ? 1 : 0);
}

// A tiny static server for dist/ (pages are folder/index.html).
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.xml': 'application/xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(dist, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(path.normalize(dist)) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const pages = [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (f.name === 'index.html') pages.push('/' + path.relative(dist, d).split(path.sep).join('/') + (d === dist ? '' : '/')); } })(dist);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sx-contrast-'));
// Only the local build may load. A slow page must never record an Analytics visit.
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--disable-gpu',
  '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((resolve, reject) => {
  let buf = ''; const t = setTimeout(() => reject(new Error('Chrome did not start')), 20000);
  proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
});
const port = new URL(wsUrl).port;
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const wait = new Map(); const events = [];
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } else if (m.method) events.push(m.method); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Page.enable');
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });

// Runs inside the page: returns every text on a dark surface that is below AA.
const probe = (surfaces) => {
  const rgba = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; };
  const lum = ([r, g, b]) => { const c = [r, g, b].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const out = [];
  const sel = Object.keys(surfaces).join(',');
  for (const band of document.querySelectorAll(sel)) {
    const bg = surfaces[Object.keys(surfaces).find((k) => band.matches(k))];
    for (const el of band.querySelectorAll('*')) {
      if (el.closest('[aria-hidden="true"], script, style, noscript, svg')) continue;
      if (el.closest(sel) !== band) continue; // checked as part of the inner surface instead
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own || !el.getClientRects().length) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      // Skip text that sits on its own surface inside the band (a card, button or chip).
      let onOwn = false;
      for (let a = el; a && a !== band; a = a.parentElement) { const s = getComputedStyle(a); const c = rgba(s.backgroundColor); if ((c && c[3] > 0.3) || s.backgroundImage !== 'none') { onOwn = true; break; } }
      if (onOwn) continue;
      const fg = rgba(cs.color); if (!fg || fg[3] === 0) continue;
      const mix = fg.slice(0, 3).map((v, i) => v * fg[3] + bg[i] * (1 - fg[3]));
      const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
      const large = size >= 24 || (size >= 18.66 && bold);
      const need = large && !el.closest('.faqbox a') ? 3 : 4.5;
      const r = ratio(mix, bg);
      if (r < need) out.push({ el: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''), text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60), ratio: Math.round(r * 100) / 100, need, color: cs.color });
    }
  }
  return out;
};

let errors = 0;
async function checkSurfaces(page, surfaces) {
  const r = await send('Runtime.evaluate', { expression: `(${probe})(${JSON.stringify(surfaces)})`, returnByValue: true });
  const bad = r.result?.result?.value;
  if (!Array.isArray(bad)) { errors++; console.log(`FAIL ${page}: contrast check could not run (${JSON.stringify(r.result?.exceptionDetails?.text || r.result)})`); return; }
  for (const b of bad) { errors++; console.log(`FAIL ${page}: low contrast on a dark band ${b.ratio}:1 (want ${b.need}:1) ${b.el} "${b.text}" ${b.color}`); }
}
for (const p of pages) {
  events.length = 0;
  await send('Page.navigate', { url: base + p });
  for (let i = 0; i < 100 && !events.includes('Page.loadEventFired'); i++) await sleep(50);
  await sleep(150);
  // Measure the actual foreground colours against the lightest active-card gradient
  // with motion disabled, just as the main sweep measures each named dark surface.
  if (p === '/website-security/') {
    // Reduced motion leaves all twelve cards visible on their light surfaces.
    const stacked = await send('Runtime.evaluate', { expression: "!document.documentElement.classList.contains('xb-pin') && [...document.querySelectorAll('.slist .d p, .clist p')].filter(el => el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility === 'visible').length === 12", returnByValue: true });
    if (!stacked.result?.result?.value) { errors++; console.log('FAIL XpertBastion: stacked card text unavailable'); }
    await checkSurfaces(p + ' (stacked)', { ...SURFACES, '.slist li': [249, 244, 253], '.clist li': [249, 244, 253] });
    const active = await send('Runtime.evaluate', { expression: `(() => {
      document.documentElement.classList.add('xb-pin');
      const cards = [...document.querySelectorAll('.xb-story')].map(story => {
        const steps = story.querySelector('.steps');
        if (steps) { steps.style.visibility = 'visible'; steps.style.opacity = '1'; }
        const card = story.querySelector('li');
        card.classList.add('in', 'on');
        return card;
      });
      return cards.length === 2 && cards.every(card =>
        getComputedStyle(card.querySelector('h3')).color === 'rgb(255, 255, 255)' &&
        ['h3', 'p'].every(selector => {
          const label = card.querySelector(selector);
          return getComputedStyle(label).visibility === 'visible' && label.getBoundingClientRect().height > 0;
        }));
    })()`, returnByValue: true });
    if (!active.result?.result?.value) { errors++; console.log('FAIL XpertBastion: active card colours unavailable'); }
  }
  await checkSurfaces(p, SURFACES);
  if (p === '/') {
    // The desktop bubble appears after the typing dots. Both layouts must show the real answer.
    await send('Runtime.evaluate', { expression: `document.querySelector('.qlist button[data-q="6"]').click()` });
    for (const [selector, width] of [['.chatlog .bub.ai', 1366], ['.qlist .qa', 360]]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      const ready = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
        for (let i = 0; i < 50; i++) {
          const links = [...document.querySelectorAll('${selector} a')];
          if (links.length >= 2 && links.every(a => a.checkVisibility({ visibilityProperty: true }))) return true;
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        return false;
      })()` });
      if (!ready.result?.result?.value) { errors++; console.log(`FAIL home FAQ ${width}px: answer links unavailable`); }
      await checkSurfaces(`home FAQ ${width}px`, { [selector]: FAQ[selector] });
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  }
}
ws.close(); proc.kill(); server.close();
try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
console.log(`${pages.length} page(s) checked for dark-band contrast, ${errors} problem(s).`);
process.exit(errors ? 1 : 0);
