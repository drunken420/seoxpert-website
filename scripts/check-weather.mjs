// The whole-page storm on /demos/ (added 2026-12-01 after Suhen: "i want the heavy rain and lightining effect i dont want the page
// to be so grey"). A heavy storm sits on top of the page, so this makes sure the page under it stays readable. Run by `npm test`.
//
// It opens /demos/ in headless Chrome (DevTools protocol, no npm package), turns on Storm + Whole page and checks, at 360 and 1280px:
//   1. At rest: no text is pushed below WCAG AA by the storm (4.5:1, large text 3:1). Text is measured as the eye sees it:
//      its colour and the page behind it, both under the weather picture.
//   2. Lightning: never more than 3 flashes in any one second (WCAG 2.3.1), and strikes are at least 5 s apart.
//   3. At the brightest point of a flash: light text on buttons and dark panels still reads (3:1 or more).
//   4. Reduced motion: the storm is one still picture with no flashes, and it is readable too.
//   5. It is still a heavy storm: the rain covers enough of the screen and the flash clearly lights the page (so nobody "fixes"
//      readability by quietly turning the storm down: Suhen rejected a faint version as "so low quality").
// The page's clock is replaced by one this script steps by hand, and Math.random is seeded, so every run sees the same storm.
// WX_BASE=http://127.0.0.1:4321 checks a running preview instead of dist/. Chrome is found the same way as check-contrast.mjs.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';

const dist = 'dist';
const SIZES = [[360, 740], [1280, 800]];
const AA = 4.5, AA_LARGE = 3, FLASH_MIN = 3, HEAVY = 0.015;
const DEBUG = process.env.WX_DEBUG; // a folder: saves the lightning-peak pictures and prints the faintest texts
if (DEBUG) fs.mkdirSync(DEBUG, { recursive: true });

function findChrome() {
  const list = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'];
  const pw = path.join(os.homedir(), process.platform === 'win32' ? 'AppData/Local/ms-playwright' : '.cache/ms-playwright');
  if (fs.existsSync(pw)) for (const d of fs.readdirSync(pw).filter((x) => /^chromium-\d+$/.test(x)).sort().reverse())
    list.push(path.join(pw, d, 'chrome-win64', 'chrome.exe'), path.join(pw, d, 'chrome-win', 'chrome.exe'), path.join(pw, d, 'chrome-linux', 'chrome'), path.join(pw, d, 'chrome-linux64', 'chrome'));
  return list.find((p) => p && fs.existsSync(p));
}
const chrome = findChrome();
if (!chrome) { console.log(`${process.env.CI ? 'FAIL' : 'WARN'} weather check: no Chrome found (set CHROME_PATH).`); process.exit(process.env.CI ? 1 : 0); }

let server = null, base = process.env.WX_BASE;
if (!base) {
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.xml': 'application/xml' };
  server = http.createServer((req, res) => {
    let f = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!f.startsWith(path.normalize(dist)) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}

const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sx-weather-'));
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((resolve, reject) => {
  let buf = ''; const t = setTimeout(() => reject(new Error('Chrome did not start')), 20000);
  proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
});
const target = (await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const wait = new Map(); const events = [];
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } else if (m.method) events.push(m.method); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
await send('Page.enable');

// Runs in the page before its own scripts: a clock we step by hand, a seeded Math.random, and the measuring helpers.
const inPage = () => {
  let s = 20261201; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const cbs = new Map(); let n = 0, vt = 1000;
  window.requestAnimationFrame = (cb) => { cbs.set(++n, cb); return n; };
  window.cancelAnimationFrame = (i) => { cbs.delete(i); };
  performance.now = () => vt;
  const step = (ms) => { vt += ms; const run = [...cbs.values()]; cbs.clear(); for (const cb of run) { try { cb(vt); } catch (e) { console.error(e); } } };
  const small = document.createElement('canvas'); small.width = 32; small.height = 18; const sg = small.getContext('2d', { willReadFrequently: true });
  // how bright the weather picture is right now, 0 to 1 (a flash makes it jump); and how much of it is drawn at all
  const look = () => { const c = document.querySelector('canvas.wx'); if (!c || !c.width) return [0, 0]; sg.clearRect(0, 0, 32, 18); sg.drawImage(c, 0, 0, 32, 18); const d = sg.getImageData(0, 0, 32, 18).data; let b = 0, a = 0; for (let i = 0; i < d.length; i += 4) { b += (d[i] + d[i + 1] + d[i + 2]) / 765 * d[i + 3] / 255; a += d[i + 3] / 255; } return [b / 576, a / 576]; };
  const rgba = (str) => { const m = str.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; };
  const lum = (c) => { const k = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__wx = {
    step: (ms, k = 1) => { for (let i = 0; i < k; i++) step(ms); },
    look,
    series: (ms, k) => { const out = []; for (let i = 0; i < k; i++) { step(ms); out.push(look()[0]); } return out; },
    // every piece of text on screen that a visitor can see, with its colour
    texts: () => {
      const out = [], seen = new Set(), W = innerWidth, H = innerHeight, tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node; (node = tw.nextNode());) {
        if (!node.textContent.trim()) continue; const el = node.parentElement; if (!el || seen.has(el)) continue;
        if (el.closest('script,style,noscript,svg,.wxchip,.chatfab,.chatpanel')) continue; // the pill and the chat sit above the weather
        if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const cs = getComputedStyle(el), fg = rgba(cs.color); if (!fg || fg[3] < 0.6) continue;
        if (/text/.test(cs.backgroundClip + cs.webkitBackgroundClip)) continue; // gradient-filled words have no single colour to measure
        const range = document.createRange(); range.selectNodeContents(node);
        const q = [...range.getClientRects()].find((r) => r.width > 6 && r.height > 6 && r.left >= 0 && r.right <= W && r.top >= 0 && r.bottom <= H); if (!q) continue;
        const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) continue;
        seen.add(el); const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
        out.push({ x: q.left, y: q.top, w: q.width, h: q.height, fg, large: size >= 24 || (size >= 18.66 && bold), text: node.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), el: el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : '') });
      }
      return out;
    },
    hide: (on) => { let st = document.getElementById('__wxhide'); if (on && !st) { st = document.createElement('style'); st.id = '__wxhide'; st.textContent = '*,*::before,*::after{transition:none!important;color:transparent!important;-webkit-text-fill-color:transparent!important;-webkit-text-stroke-color:transparent!important;text-shadow:none!important}canvas.wx{visibility:hidden!important}'; document.head.appendChild(st); } else if (!on && st) st.remove(); },
    // contrast of every text, without the weather and with it. `shot` is a picture of the page with the text and the weather hidden.
    measure: async (shot, items, peak) => {
      const W = innerWidth, H = innerHeight, img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/png;base64,' + shot; });
      const a = document.createElement('canvas'); a.width = W; a.height = H; const ag = a.getContext('2d', { willReadFrequently: true }); ag.drawImage(img, 0, 0, W, H); const A = ag.getImageData(0, 0, W, H).data;
      const o = document.createElement('canvas'); o.width = W; o.height = H; const og = o.getContext('2d', { willReadFrequently: true }); const c = document.querySelector('canvas.wx'); if (c && c.width && c.classList.contains('page')) og.drawImage(c, 0, 0, W, H); const O = og.getImageData(0, 0, W, H).data;
      return items.map((it) => {
        const base = [], seenAs = [];
        for (let ry = 0.2; ry <= 0.81; ry += 0.15) for (let k = 0; k < 24; k++) {
          const x = Math.min(W - 1, Math.max(0, Math.round(it.x + (k + 0.5) / 24 * it.w))), y = Math.min(H - 1, Math.max(0, Math.round(it.y + ry * it.h))), i = (y * W + x) * 4, al = O[i + 3] / 255;
          if (peak && al > 0.8) continue; // the bolt itself crossing a word for a tenth of a second
          const bg = [A[i], A[i + 1], A[i + 2]], fg = it.fg.slice(0, 3).map((v, j) => v * it.fg[3] + bg[j] * (1 - it.fg[3]));
          base.push(ratio(fg, bg)); seenAs.push(ratio(fg.map((v, j) => v * (1 - al) + O[i + j] * al), bg.map((v, j) => v * (1 - al) + O[i + j] * al)));
        }
        if (base.length < 30) return null; // almost all of it is behind the bolt
        base.sort((p, q) => p - q); seenAs.sort((p, q) => p - q);
        // the middle value without weather; with weather, the low quarter (a rain streak crossing a letter for one frame does not count)
        return { ...it, base: base[base.length >> 1], seen: seenAs[base.length >> 2], light: lum(it.fg.slice(0, 3)) > 0.5 };
      }).filter(Boolean);
    },
  };
};
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})();` });

let errors = 0; const notes = [];
const fail = (m) => { errors++; console.log('FAIL /demos/ weather: ' + m); };
const open = async (w, h, reduce) => {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
  events.length = 0; await send('Page.navigate', { url: base + '/demos/' });
  for (let i = 0; i < 600 && !events.includes('Page.loadEventFired'); i++) await sleep(50);
  // CI machines are slow (1 Dec 2026: the GitHub run once missed the buttons after 300 ms): wait up to 10 s for the demo controls.
  for (let i = 0; i < 100 && !(await ev(`!!document.querySelector('.dmctl button[data-wx="storm"]')`)); i++) await sleep(100);
  await sleep(300);
  const ok = await ev(`(() => { const s = document.querySelector('.dmstage[data-demo="weather"]'), a = document.querySelector('.dmctl button[data-wx="storm"]'), b = document.querySelector('.dmctl button[data-whole="1"]'); if (!s || !a || !b) return false; const sec = s.closest('.dm') || s; window.__demoY = sec.getBoundingClientRect().top + scrollY - 84; scrollTo({ top: __demoY, behavior: 'instant' }); return true; })()`);
  if (!ok) { fail('the weather demo or its Storm / Whole page buttons are missing'); return false; }
  // no colour fades during the test: a link fading back in after a measurement would be read at half its colour
  await ev(`(() => { const st = document.createElement('style'); st.textContent = '*,*::before,*::after{transition:none!important}'; document.head.appendChild(st); })()`);
  await sleep(250); await ev(`__wx.step(16.67, 10); document.querySelector('.dmctl button[data-wx="storm"]').click(); document.querySelector('.dmctl button[data-whole="1"]').click(); __wx.step(16.67, 6)`);
  return true;
};
const measure = async (peak) => {
  const items = await ev(`__wx.texts()`);
  await ev(`__wx.hide(true)`); await sleep(120);
  // take the picture until two in a row match, so it is never a frame that still shows the weather or the text
  let shot = '', last = null;
  for (let k = 0; k < 4 && shot !== last; k++) { last = shot; await sleep(80); shot = (await send('Page.captureScreenshot', { format: 'png' })).result.data; }
  await ev(`__wx.hide(false)`);
  return ev(`__wx.measure(${JSON.stringify(shot)}, ${JSON.stringify(items)}, ${!!peak})`);
};
const r2 = (v) => Math.round(v * 100) / 100;
// the rest rule: text that passes AA without the storm must pass with it, and text that was already faint must not get fainter. Returns the lowest contrast seen.
const readable = (items, label) => {
  let min = Infinity;
  for (const it of items) {
    const need = it.large ? AA_LARGE : AA; min = Math.min(min, it.seen);
    if (it.base >= need && it.seen < need) fail(`${label}: the storm pushes text below AA ${r2(it.seen)}:1 (was ${r2(it.base)}:1, want ${need}:1) ${it.el} "${it.text}"`);
    else if (it.base < need && it.seen < it.base - 0.25) fail(`${label}: the storm makes already-faint text fainter ${r2(it.seen)}:1 (was ${r2(it.base)}:1) ${it.el} "${it.text}"`);
  }
  return min;
};

for (const [w, h] of SIZES) {
  let restMin = Infinity, flashMin = Infinity, flashLightMin = Infinity;
  for (const where of ['top', 'demo']) {
    if (!(await open(w, h, false))) continue;
    if (where === 'top') { await ev(`scrollTo({ top: 0, behavior: 'instant' })`); await sleep(200); }
    // step to the first strike and stop at its brightest frame
    let before = 0; for (let k = 0; k < 12; k++) { await ev(`__wx.step(16.67)`); before = Math.max(before, (await ev(`__wx.look()`))[0]); }
    let peak = 0, peakItems = null, since = -1, steps = 0;
    while (steps++ < 1200) {
      await ev(`__wx.step(16.67)`); const b = (await ev(`__wx.look()`))[0];
      if (since < 0 && b > before * 1.35 + 0.02) since = 0;
      if (since >= 0) { if (b > peak) { peak = b; peakItems = await measure(true); if (DEBUG) fs.writeFileSync(path.join(DEBUG, `peak-${w}-${where}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); } if (++since > 8) break; }
    }
    if (!peakItems) { fail(`${w}px: no lightning seen in 20 s of storm`); continue; }
    if (DEBUG) console.log(w, where, 'peak', [...peakItems].sort((p, q) => p.seen - q.seen).slice(0, 6).map((it) => `${r2(it.seen)} (${r2(it.base)}) ${it.el} "${it.text}"`).join(' | '));
    for (const it of peakItems) { flashMin = Math.min(flashMin, it.seen); if (it.light) { flashLightMin = Math.min(flashLightMin, it.seen); if (it.seen < FLASH_MIN) fail(`${w}px ${where}: light text unreadable at the lightning peak ${r2(it.seen)}:1 (want ${FLASH_MIN}:1) ${it.el} "${it.text}"`); } }
    // rest: well after the flash has gone
    await ev(`__wx.step(16.67, 90)`);
    const restItems = await measure();
    if (DEBUG) console.log(w, where, 'rest', [...restItems].sort((p, q) => (p.seen - p.base) - (q.seen - q.base)).slice(0, 6).map((it) => `${r2(it.seen)} (${r2(it.base)}) ${it.el} "${it.text}"`).join(' | '));
    restMin = Math.min(restMin, readable(restItems, `${w}px ${where}`));
  }
  // flashes: 40 s of storm, frame by frame
  if (await open(w, h, false)) {
    await ev(`__wx.step(16.67, 20)`); const rain = (await ev(`__wx.look()`))[1];
    if (rain < HEAVY) fail(`${w}px: the rain is too thin to read as a storm (covers ${r2(rain * 100)}% of the picture, want ${HEAVY * 100}% or more)`);
    const b = await ev(`__wx.series(16.67, 2400)`), sorted = [...b].sort((p, q) => p - q), floor = sorted[b.length >> 1], top = sorted[b.length - 1], tall = floor + (top - floor) * 0.5;
    const peaks = []; // a flash: brightness climbs at least 0.02 above the calm level and comes back down by at least that much
    let up = false, lo = b[0], hi = 0, hiAt = 0;
    b.forEach((v, i) => { if (!up) { if (v < lo) lo = v; else if (v > lo + 0.02) { up = true; hi = v; hiAt = i; } } else if (v > hi) { hi = v; hiAt = i; } else if (v < hi - 0.02) { peaks.push([hiAt * 16.67 / 1000, hi]); up = false; lo = v; } });
    let worst = 0; peaks.forEach((p, i) => { let k = 0; for (let j = i; j < peaks.length && peaks[j][0] - p[0] < 1; j++) k++; worst = Math.max(worst, k); });
    const strikes = []; peaks.filter((p) => p[1] >= tall).forEach((p) => { if (!strikes.length || p[0] - strikes[strikes.length - 1] > 1) strikes.push(p[0]); });
    const gaps = strikes.slice(1).map((t, i) => t - strikes[i]);
    if (top - floor < 0.08) fail(`${w}px: the lightning does not light the page (brightness only moves ${r2(top - floor)})`);
    if (worst > 3) fail(`${w}px: ${worst} flashes inside one second (WCAG 2.3.1 allows 3)`);
    if (strikes.length < 3) fail(`${w}px: only ${strikes.length} lightning strike(s) in 40 s`);
    if (gaps.some((g) => g < 4.9 || g > 12.5)) fail(`${w}px: strikes should be 5 to 12 s apart, saw ${gaps.map(r2).join(', ')}`);
    notes.push(`${w}px: lowest contrast at rest ${r2(restMin)}:1, at a lightning peak ${r2(flashMin)}:1 (light text on buttons and dark panels ${r2(flashLightMin)}:1); ${strikes.length} strikes in 40 s, at most ${worst} flashes in a second; rain covers ${r2(rain * 100)}%, the flash lifts brightness by ${r2(top - floor)}`);
  }
  // reduced motion: one still picture, no flashes
  if (await open(w, h, true)) {
    const b = await ev(`__wx.series(16.67, 900)`), drawn = (await ev(`__wx.look()`))[1];
    if (drawn < 0.003) fail(`${w}px reduced motion: the storm should show as a still picture, but nothing is drawn`);
    if (Math.max(...b) - Math.min(...b) > 0.004) fail(`${w}px reduced motion: the picture still changes (a flash or moving rain)`);
    readable(await measure(), `${w}px reduced motion`); // the frozen drops stay on top of the words, so the still picture must be readable too
  }
}
ws.close(); proc.kill(); if (server) server.close();
try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
for (const n of notes) console.log('weather ' + n);
console.log(`Whole-page storm checked at ${SIZES.map((s) => s[0]).join(' and ')}px, ${errors} problem(s).`);
process.exit(errors ? 1 : 0);
