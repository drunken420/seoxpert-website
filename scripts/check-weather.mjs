// Verify the rendered Storm in both modes on a seeded, manually stepped frame clock.
// WX_BASE checks a running preview instead of dist/. WX_SHOTS writes before/after QA pictures at four widths.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';

const dist = 'dist';
const SIZES = [[360, 740], [1280, 800]];
const AA = 4.5, AA_LARGE = 3, FLASH_MIN = 3, HEAVY = 0.015, FINE = 0.2;
const SHOTS = process.env.WX_SHOTS;
const PHOTO_SIZES = [[360, 740], [768, 960], [1280, 800], [1920, 1080]];
const SEED = 20261201;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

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
// Only the site being measured may load. Storm interactions must never reach Analytics.
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required',
  '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE ' + new URL(base).hostname, ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((resolve, reject) => {
  let buf = ''; const t = setTimeout(() => reject(new Error('Chrome did not start')), 20000);
  proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
});
const target = (await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const wait = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
await send('Page.enable');

// Runs in the page before its own scripts: a clock we step by hand, a seeded Math.random, and the measuring helpers.
const inPage = (seed) => {
  const random = Math.random;
  const cbs = new Map(), frames = [], audio = { sources: [], context: null };
  let n = 0, tick = 0, vt = 1000, reads = 0, draws = 0, bolts = 0, hidden = false, mediaChanges = 0;
  const wx = () => document.querySelector('canvas.wx');
  window.requestAnimationFrame = (cb) => { cbs.set(++n, cb); return n; };
  window.cancelAnimationFrame = (i) => { cbs.delete(i); };
  performance.now = () => vt;
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => mediaChanges++);
  Object.defineProperty(document, 'hidden', { get: () => hidden });
  const step = (ms) => {
    vt += ms;
    tick++;
    const run = [...cbs.values()];
    cbs.clear();
    for (const cb of run) {
      // Each callback gets its own copy. Loading other demos cannot advance the weather's random sequence.
      let s = seed + tick;
      Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      const before = draws, layout = reads, lightning = bolts;
      try { cb(vt); } finally { Math.random = random; }
      if (draws > before) frames.push({ tick, reads: reads - layout, bolt: bolts > lightning });
    }
  };
  const wrap = (obj, name, inspect) => {
    const original = obj[name];
    obj[name] = function (...args) { inspect(this, args); return original.apply(this, args); };
  };
  wrap(Element.prototype, 'getBoundingClientRect', () => reads++);
  wrap(window, 'getComputedStyle', () => reads++);
  for (const key of ['clientWidth', 'clientHeight']) {
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, key);
    Object.defineProperty(Element.prototype, key, { ...descriptor, get() { reads++; return descriptor.get.call(this); } });
  }
  wrap(CanvasRenderingContext2D.prototype, 'clearRect', (ctx, args) => {
    if (ctx.canvas === wx() && args[0] === 0 && args[1] === 0) draws++;
  });
  wrap(CanvasRenderingContext2D.prototype, 'drawImage', (ctx, [from]) => {
    if (ctx.canvas === wx() && from.width === ctx.canvas.width && from.height === ctx.canvas.height) bolts++;
  });
  const createSource = AudioContext.prototype.createBufferSource;
  AudioContext.prototype.createBufferSource = function () {
    audio.context = this;
    const node = createSource.call(this);
    const record = { node, immediateStop: false };
    audio.sources.push(record);
    wrap(node, 'start', (_, [at]) => { record.start = at ?? 0; });
    wrap(node, 'stop', (_, [at]) => { if ((at ?? 0) <= this.currentTime) record.immediateStop = true; });
    return node;
  };
  const outputs = new Map();
  wrap(AudioNode.prototype, 'connect', (node, [target]) => outputs.set(node, target));
  wrap(AudioNode.prototype, 'disconnect', (node) => outputs.delete(node));
  const route = (node) => {
    const path = [];
    for (let p = node; p && !path.includes(p); p = outputs.get(p)) path.push(p);
    return path;
  };
  const sound = () => {
    const rain = audio.sources.find((s) => s.node.loop);
    const thunder = audio.sources.filter((s) => !s.node.loop && s.start > 0);
    const rainPath = route(rain?.node), destination = audio.context?.destination, master = rainPath.at(-2);
    return {
      running: audio.context?.state === 'running', scheduled: thunder.length,
      cancelled: thunder.every((s) => s.immediateStop && !route(s.node).includes(destination)),
      shared: thunder.some((s) => route(s.node).includes(master) && route(s.node).includes(destination)) && rainPath.at(-1) === destination,
      gain: master?.gain?.value,
    };
  };
  const small = document.createElement('canvas'); small.width = 32; small.height = 18; const sg = small.getContext('2d', { willReadFrequently: true });
  // how bright the weather picture is right now, 0 to 1 (a flash makes it jump); and how much of it is drawn at all
  const look = () => { const c = document.querySelector('canvas.wx'); if (!c || !c.width) return [0, 0]; sg.clearRect(0, 0, 32, 18); sg.drawImage(c, 0, 0, 32, 18); const d = sg.getImageData(0, 0, 32, 18).data; let b = 0, a = 0; for (let i = 0; i < d.length; i += 4) { b += (d[i] + d[i + 1] + d[i + 2]) / 765 * d[i + 3] / 255; a += d[i + 3] / 255; } return [b / 576, a / 576]; };
  // How much of the rain is drawn with thick strokes. Below the cloud deck, every run of rain pixels along a row is measured: a streak up to
  // 1.5 px wide covers one or two pixels, a thick one three or more. Longer runs are splash ripples along a box edge, not streaks.
  const full = document.createElement('canvas'), fg = full.getContext('2d', { willReadFrequently: true });
  const thick = () => {
    const c = wx(); if (!c || !c.width) return null;
    const w = full.width = c.width, top = Math.round(c.height * 0.2), h = full.height = c.height - top;
    fg.drawImage(c, 0, -top);
    const d = fg.getImageData(0, 0, w, h).data; let fine = 0, wide = 0;
    for (let y = 0; y < h; y += 2) for (let x = 0, run = 0; x <= w; x++) {
      if (x < w && d[(y * w + x) * 4 + 3] > 64) run++;
      else { if (run && run <= 8) { if (run >= 3) wide += run; else fine += run; } run = 0; }
    }
    return fine + wide ? wide / (fine + wide) : null;
  };
  const rgba = (str) => { const m = str.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; };
  const lum = (c) => { const k = Array.from(c, (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__wx = {
    step: (ms, k = 1) => { for (let i = 0; i < k; i++) step(ms); },
    look, sound, thick,
    frames: () => frames.splice(0),
    mediaChanges: () => mediaChanges,
    visibility: (value) => { hidden = value; document.dispatchEvent(new Event('visibilitychange')); },
    nextBolt: () => {
      const before = bolts;
      for (let i = 0; i < 780 && bolts === before; i++) step(1000 / 60);
      return bolts > before;
    },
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
        if (parseFloat(cs.webkitTextStrokeWidth) > 0 && el.closest('.marquee')) continue; // outlined strip words: the fill is the strip's own colour, the line is what you read
        const range = document.createRange(); range.selectNodeContents(node);
        const q = [...range.getClientRects()].find((r) => r.width > 6 && r.height > 6 && r.left >= 0 && r.right <= W && r.top >= 0 && r.bottom <= H); if (!q) continue;
        const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) continue;
        seen.add(el); const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
        out.push({ x: q.left, y: q.top, w: q.width, h: q.height, fg, large: size >= 24 || (size >= 18.66 && bold), text: node.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), el: el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : '') });
      }
      return out;
    },
    flashArea: async (rest, peak) => {
      const c = document.createElement('canvas');
      c.width = 192; c.height = 108;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const pixels = async (shot) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + shot;
        await img.decode();
        ctx.drawImage(img, 0, 0, c.width, c.height);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const [a, b] = await Promise.all([pixels(rest), pixels(peak)]);
      let changed = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (lum(b.subarray(i, i + 3)) - lum(a.subarray(i, i + 3)) >= 0.1) changed++;
      }
      return changed / (c.width * c.height);
    },
    hide: (on) => { let st = document.getElementById('__wxhide'); if (on && !st) { st = document.createElement('style'); st.id = '__wxhide'; st.textContent = '*,*::before,*::after{transition:none!important;color:transparent!important;-webkit-text-fill-color:transparent!important;-webkit-text-stroke-color:transparent!important;text-shadow:none!important}canvas.wx{visibility:hidden!important}'; document.head.appendChild(st); } else if (!on && st) st.remove(); },
    // contrast of every text, without the weather and with it. `shot` is a picture of the page with the text and the weather hidden.
    measure: async (shot, items, peak) => {
      const W = innerWidth, H = innerHeight, img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/png;base64,' + shot; });
      const a = document.createElement('canvas'); a.width = W; a.height = H; const ag = a.getContext('2d', { willReadFrequently: true }); ag.drawImage(img, 0, 0, W, H); const A = ag.getImageData(0, 0, W, H).data;
      const o = document.createElement('canvas'); o.width = W; o.height = H; const og = o.getContext('2d', { willReadFrequently: true }); const c = wx();
      if (c && c.width) {
        const r = c.getBoundingClientRect();
        og.drawImage(c, r.left, r.top, r.width, r.height);
      } const O = og.getImageData(0, 0, W, H).data;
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
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})(${SEED});` });

let errors = 0;
const fail = (m) => { errors++; console.log('FAIL /demos/ weather: ' + m); };
const eventually = async (what, expression, limit = 15000) => {
  const until = Date.now() + limit;
  do {
    if (await ev(expression)) return;
    await sleep(50);
  } while (Date.now() < until);
  throw new Error('Timed out waiting for ' + what);
};
const button = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const click = (selector) => ev(button(selector) + '.click()');
const weather = (kind) => click(`#weather button[data-wx="${kind}"]`);
const placement = (whole) => click(`#weather button[data-whole="${+whole}"]`);
const stage = '.dmstage[data-demo="weather"]';
const motion = (reduce) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
const FT = 1000 / 60;
const advance = (frames) => ev(`__wx.step(${FT}, ${frames})`);
const screenshot = async () => (await send('Page.captureScreenshot', { format: 'png' })).result.data;
const open = async (w, h, { whole = false, top = false, reduce = false, pick = true } = {}) => {
  await motion(reduce);
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
  await send('Page.navigate', { url: base + '/demos/' });
  await eventually('weather canvas, controls and fonts', `document.readyState === 'complete' && document.fonts.status === 'loaded' && !!document.querySelector('canvas.wx') && !!document.querySelector('#weather button[data-wx="storm"]')`);
  await ev(`(() => {
    const st = document.createElement('style');
    st.textContent = '*,*::before,*::after{transition:none!important}';
    document.head.appendChild(st);
    const stage = ${button(stage)};
    scrollTo({ top: stage.getBoundingClientRect().top + scrollY - 105, behavior: 'instant' });
  })()`);
  await eventually('the weather stage to be visible', button(stage) + '.classList.contains("vis")');
  if (!pick) return;
  await weather('storm');
  if (whole) await placement(true);
  if (top) {
    await ev(`scrollTo({ top: 0, behavior: 'instant' })`);
    await eventually('the page to scroll above the weather box', 'scrollY === 0 && !' + button(stage) + '.classList.contains("vis")');
  }
};
const measure = async (peak = false) => {
  const items = await ev('__wx.texts()');
  await ev('__wx.hide(true)');
  let shot;
  try { shot = await screenshot(); }
  finally { await ev('__wx.hide(false)'); }
  return ev(`__wx.measure(${JSON.stringify(shot)}, ${JSON.stringify(items)}, ${peak})`);
};
const r2 = (v) => Math.round(v * 100) / 100;
const readable = (items, label) => {
  for (const it of items) {
    const need = it.large ? AA_LARGE : AA;
    if (it.base >= need && it.seen < need) fail(`${label}: ${it.el} "${it.text}" falls to ${r2(it.seen)}:1 (was ${r2(it.base)}:1, want ${need}:1)`);
    else if (it.base < need && it.seen < it.base - 0.25) fail(`${label}: ${it.el} "${it.text}" falls to ${r2(it.seen)}:1 (was ${r2(it.base)}:1)`);
  }
};
const contrast = (items, label) => {
  const required = ['Contact us', 'See packages', 'Weather', 'Where'];
  const values = [];
  for (const word of required) {
    const it = items.find((item) => item.text === word && item.el === (word.includes(' ') ? 'span.wxbtn' : 'b'));
    if (!it) fail(`${label}: "${word}" was missing from the contrast sample`);
    else {
      values.push(`${word} ${r2(it.seen)}:1`);
      if (it.seen < AA) fail(`${label}: "${word}" ${r2(it.seen)}:1 (want ${AA}:1)`);
    }
  }
  console.log(`weather ${label}: ${values.join(', ')}`);
};
const peakCheck = async (w, label, limit = FLASH_MIN) => {
  const light = (await measure(true)).filter((it) => it.light);
  for (const it of light) if (it.seen < limit) fail(`${w}px ${label}: light text "${it.text}" ${r2(it.seen)}:1 at peak (want ${limit}:1)`);
};
const visual = async (w, h, whole, top, verify) => {
  const label = top ? 'page-top' : whole ? 'page-demo' : 'box';
  await open(w, h, { whole, top });
  const checkArea = verify && w === 360 && label !== 'page-demo';
  await advance(40);
  const before = checkArea ? await screenshot() : null;
  const bolt = await ev('__wx.nextBolt()');
  if (!bolt) { fail(`${w}px ${label}: no lightning reached the canvas`); return; }
  await advance(2);
  const save = SHOTS && label !== 'page-demo';
  const peak = save || checkArea ? await screenshot() : null;
  if (save) fs.writeFileSync(path.join(SHOTS, `${w}-${label}-peak.png`), Buffer.from(peak, 'base64'));
  if (checkArea) {
    const area = await ev(`__wx.flashArea(${JSON.stringify(before)}, ${JSON.stringify(peak)})`);
    if (area < 0.005) fail(`${w}px ${label}: lightning does not brighten the rendered scene`);
    console.log(`weather ${w}px ${label}: ${r2(area * 100)}% of the viewport brightens by at least 0.10 luminance at peak`);
  }
  if (verify && whole) await peakCheck(w, label);
  await advance(100);
  if (SHOTS && label !== 'page-demo') fs.writeFileSync(path.join(SHOTS, `${w}-${label}-rest.png`), Buffer.from(await screenshot(), 'base64'));
  if (verify) {
    const items = await measure();
    readable(items, `${w}px ${label} at rest`);
    if (!whole && w === 768) contrast(items, '768px boxed at rest');
  }
};
const timing = async (w, h, whole) => {
  await open(w, h, { whole, top: whole });
  await advance(20);
  const rain = (await ev('__wx.look()'))[1];
  const thick = whole ? await ev('__wx.thick()') : null;
  await ev('__wx.frames()');
  const brightness = [];
  for (let i = 0; i < 8; i++) brightness.push(...await ev(`__wx.series(${FT}, 300)`));
  const frames = await ev('__wx.frames()');
  const bolts = frames.filter((f) => f.bolt);
  const strikes = bolts.filter((f, i) => !i || f.tick - bolts[i - 1].tick > 45).map((f) => f.tick * FT / 1000);
  // Count every separate pulse that brightens the overlay and then recedes, including distant cloud flashes.
  const peaks = [];
  let up = false, lo = brightness[0], hi = 0, at = 0;
  brightness.forEach((v, i) => {
    if (!up) {
      if (v < lo) lo = v;
      else if (v > lo + 0.02) { up = true; hi = v; at = i; }
    } else if (v > hi) { hi = v; at = i; }
    else if (v < hi - 0.02) { peaks.push(at * FT / 1000); up = false; lo = v; }
  });
  const worst = Math.max(0, ...peaks.map((p) => peaks.filter((q) => q >= p && q - p < 1).length));
  const sorted = [...brightness].sort((p, q) => p - q);
  const lift = sorted.at(-1) - sorted[sorted.length >> 1];
  const label = `${w}px ${whole ? 'whole page' : 'boxed'}`;
  if (rain < HEAVY) fail(`${label}: rain coverage ${r2(rain * 100)}% (want at least ${HEAVY * 100}%)`);
  // Suhen, 2 Dec 2026: "its too thick now". The storm stays heavy with many fine streaks, not a few thick ones.
  if (whole && (thick === null || thick > FINE)) fail(`${label}: ${thick === null ? 'no rain to measure' : r2(thick * 100) + '% of the rain is drawn 3 px wide or more'} (want at most ${FINE * 100}%)`);
  if (lift < 0.08) fail(`${label}: lightning brightness only rises by ${r2(lift)}`);
  if (worst < 1 || worst > 3) fail(`${label}: ${worst} flashes per second (expected 1 to 3)`);
  if (strikes.length < 3 || strikes.slice(1).some((t, i) => t - strikes[i] < 4.95 || t - strikes[i] > 12.05)) fail(`${label}: unexpected strike times ${strikes.map(r2).join(', ')}`);
  if (!whole && frames.some((f) => f.reads)) fail(`${label}: layout reads during boxed rendering (up to ${Math.max(...frames.map((f) => f.reads))} per frame)`);
  if (whole && bolts.some((f) => f.reads)) fail(`${label}: layout reads during a lightning flash`);
  console.log(`weather ${label}: ${strikes.length} strikes in 40 s, ${worst} flashes/s, rain ${r2(rain * 100)}%${whole ? `, ${r2(thick * 100)}% of it thick` : ''}, flash lifts brightness by ${r2(lift)}`);
  return strikes;
};
const motionCheck = async (w, h, whole) => {
  const label = `${w}px ${whole ? 'whole page' : 'boxed'}`;
  await open(w, h, { whole, reduce: true });
  await advance(3);
  if ((await ev('__wx.look()'))[1] < 0.003) fail(`${label}: reduced motion has no still picture`);
  readable(await measure(), `${label} still scene`);

  const change = async (enabled) => {
    const count = await ev('__wx.mediaChanges()');
    await motion(enabled);
    await eventually('the live reduced-motion event', `__wx.mediaChanges() > ${count}`);
  };
  const checkStill = async (reason) => {
    await advance(1);
    const still = await ev('__wx.look()');
    await ev('__wx.frames()');
    await advance(180);
    if ((await ev('__wx.frames()')).length || JSON.stringify(still) !== JSON.stringify(await ev('__wx.look()')) || still[1] < 0.003) fail(`${label}: ${reason} does not immediately switch to one still scene`);
  };
  await change(false);
  if (!(await ev('__wx.nextBolt()'))) fail(`${label}: lightning did not resume after the OS preference was cleared`);
  await open(w, h, { whole });
  if (!(await ev('__wx.nextBolt()'))) fail(`${label}: could not start lightning before changing the OS preference`);
  await change(true);
  await checkStill('live reduced motion');
  await change(false);
  if (!(await ev('__wx.nextBolt()'))) fail(`${label}: lightning did not resume after live reduced motion`);
  await click('.dmpause');
  await checkStill('Pause all motion');
  await click('.dmpause');
  if (!(await ev('__wx.nextBolt()'))) fail(`${label}: lightning did not resume after Play motion`);
};
const loopCheck = async () => {
  await open(768, 960, { pick: false });
  await advance(1000);
  const auto = await ev('__wx.frames()');
  if (new Set(auto.map((f) => f.tick)).size !== auto.length) fail('auto-cycle starts multiple weather draws in one frame');
  if (!(await ev(button(stage) + '.dataset.sky !== "clear"'))) fail('auto-cycle did not start');
  for (const whole of [false, true]) {
    if (whole) await placement(true);
    await weather('snow');
    await advance(90);
    await weather('storm');
    await advance(60);
    const active = await ev('__wx.frames()');
    if (new Set(active.map((f) => f.tick)).size !== active.length) fail(`${whole ? 'whole page' : 'boxed'}: mode changes leave multiple weather draws in one frame`);
    await weather('snow');
    await advance(90);
    await weather('clear');
    await ev('__wx.frames()');
    await advance(120);
    if ((await ev('__wx.frames()')).length || (await ev('__wx.look()'))[1]) fail(`${whole ? 'whole page' : 'boxed'}: Clear keeps drawing or leaves weather on the canvas`);
  }
};
const audioCheck = async () => {
  const cases = [
    ['Sound off', () => click('.wxsnd'), () => click('.wxsnd')],
    ['Turn off', () => click('.wxoff'), async () => { await weather('storm'); await placement(true); }],
    ['Clear', () => weather('clear'), () => weather('storm')],
    ['tab hide', () => ev('__wx.visibility(true)'), () => ev('__wx.visibility(false)')],
    ['page leave', () => ev("dispatchEvent(new PageTransitionEvent('pagehide'))"), () => ev("dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))")],
  ];
  for (const [name, stop, resume] of cases) {
    await open(360, 740, { whole: true });
    await click('.wxsnd');
    await eventually('opted-in audio', '__wx.sound().running');
    if (!(await ev('__wx.nextBolt()'))) { fail(`${name}: could not schedule a strike`); continue; }
    const before = await ev('__wx.sound()');
    if (!before.scheduled || !before.shared) fail(`${name}: rain and delayed thunder lack a shared master gain`);
    await stop();
    const muted = await ev('__wx.sound()');
    if (!muted.cancelled || muted.gain !== 0) fail(`${name}: scheduled thunder survives or master gain is not zero after stopping`);
    await resume();
    const resumed = await ev('__wx.sound()');
    if (!resumed.cancelled || resumed.scheduled !== before.scheduled) fail(`${name}: resuming can replay old thunder`);
    if (name === 'Sound off' && resumed.gain !== 1) fail('Sound on does not restore rain volume');
  }
};
try {
  for (const [w, h] of (SHOTS ? PHOTO_SIZES : [...SIZES, [768, 960]])) {
    await visual(w, h, false, false, true);
    if (SHOTS || w !== 768) await visual(w, h, true, true, true);
    if (w !== 768 && w !== 1920) await visual(w, h, true, false, true);
  }
  for (const [w, h] of SIZES) {
    for (const whole of [false, true]) {
      await motionCheck(w, h, whole);
      const strikes = await timing(w, h, whole);
      if (w === 1280) {
        const again = await timing(w, h, whole);
        if (JSON.stringify(strikes) !== JSON.stringify(again)) fail(`${w}px ${whole ? 'whole page' : 'boxed'}: the same seed gives different strike timing`);
      }
    }
  }
  await loopCheck();
  await audioCheck();
} catch (e) {
  fail(e.stack || String(e));
} finally {
  ws.close(); proc.kill(); if (server) server.close();
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
}
console.log(`Whole-page and boxed Storm checked at ${SIZES.map((s) => s[0]).join(' and ')}px, ${errors} problem(s).`);
process.exit(errors ? 1 : 0);
