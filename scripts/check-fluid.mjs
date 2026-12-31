// Check every built HTML page with the same headless Chrome setup as the contrast check.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { plans, planAddress, planButton } from './tool-links.mjs';
import { mock } from 'node:test';
import { createCheckout } from '../functions/api/checkout.js';
import { build, care } from '../src/data/packages.ts';

const widths = [360, 768, 1280, 1920];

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
  console.log(`${process.env.CI ? 'FAIL' : 'WARN'} fluid check: no Chrome found (set CHROME_PATH).`);
  process.exit(process.env.CI ? 1 : 0);
}

const dist = path.resolve('dist');
// Optional path to a built origin/main checkout for the PR desktop comparison.
const baselineDist = process.env.MAINTENANCE_BASELINE_DIST;
let servingDist = dist;
const pages = fs.readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('.html'))
  .map((file) => '/' + file.split(path.sep).join('/').replace(/(^|\/)index\.html$/, '$1')).sort();
if (!pages.length) throw new Error('No HTML pages found in dist/.');

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.json': 'application/json', '.mp4': 'video/mp4', '.webm': 'video/webm',
};
// These pages are served only by this local checker and never written into dist.
function canvasFixture(paint) {
  return '<canvas width="480" height="240" style="width:40%;height:240px"></canvas>' +
    '<script>const ctx = document.querySelector("canvas").getContext("2d");' + paint + '</script>';
}

const fixtures = new Map([
  ['/__fluid-test__/tablet', { expected: 'lone text column' }],
  ['/__fluid-test__/small-art', { art: '<canvas width="50" height="32"></canvas>', expected: 'lone text column' }],
  ['/__fluid-test__/blank-art', { art: '<canvas width="480" height="240" style="width:40%;height:240px"></canvas>', expected: 'lone text column' }],
  ['/__fluid-test__/solid-art', { art: canvasFixture('ctx.fillRect(0, 0, 480, 240);'), expected: 'lone text column' }],
  ['/__fluid-test__/small-mark', { art: canvasFixture('ctx.fillRect(225, 110, 20, 20);'), expected: 'lone text column' }],
  ['/__fluid-test__/solid-with-mark', { art: canvasFixture(
    'ctx.fillRect(0, 0, 480, 240); ctx.fillStyle = "white"; ctx.fillRect(225, 110, 20, 20);'
  ), expected: 'lone text column' }],
  ['/__fluid-test__/painted-canvas', { art: canvasFixture(
    'ctx.fillStyle = "purple"; ctx.fillRect(40, 30, 160, 180); ctx.fillStyle = "orange"; ctx.fillRect(275, 30, 160, 180);'
  ) }],
  ['/__fluid-test__/real-art', { art: '<svg viewBox="0 0 240 240" style="width:40%;height:240px"><circle cx="85" cy="100" r="72" fill="purple"/><path d="M20 210 170 60 235 215Z" fill="orange"/></svg>' }],
  ['/__fluid-test__/drawn-page', { html: '<div class="wrap" style="width:96%;max-width:1200px"><div style="width:64%"><div class="glay-pg" style="padding:16px"><div>Part of a drawn page</div></div></div></div>' }],
  ['/__fluid-test__/narrow-drawn-page', { html: '<div class="wrap" style="width:96%;max-width:1200px"><div style="width:32%"><div class="glay-pg"><div>Part of a drawn page</div></div></div></div>', expected: 'lone text column' }],
  ['/__fluid-test__/stylesheet', { html: '<link rel="stylesheet" href="/__fluid-test__/missing.css">', expected: 'Stylesheet HTTP 404' }],
  ['/__fluid-test__/document', { html: '<p>Missing page</p>', status: 404, expected: 'Document HTTP 404' }],
]);

// The monthly / yearly switch as /packages/ is built with, put above the XpertForesight plan cards of a page that has none (2026-12-25).
const billRow = fs.readFileSync(path.join(dist, 'packages/index.html'), 'utf8').match(/<div\b[^>]*\sdata-pk-bill\b[\s\S]*?<\/div>/)?.[0] ?? '';
const billSwitch = (html) => html.replace(/<div\b[^>]*\sclass="?fsplans\b/, (cards) => billRow + cards);

const server = http.createServer((req, res) => {
  const { pathname: requested, searchParams } = new URL(req.url, 'http://localhost');
  const pathname = decodeURIComponent(requested);
  const fixture = fixtures.get(pathname);
  if (fixture) {
    const html = fixture.html ?? '<div class="wrap" style="display:flex;gap:16px;width:96%;max-width:1200px">' +
      '<div style="width:32%;height:240px">A lone text column</div>' + (fixture.art ?? '') + '</div>';
    res.writeHead(fixture.status ?? 200, { 'content-type': types['.html'] });
    return res.end('<!doctype html><meta charset="utf-8">' + html);
  }
  const file = path.resolve(servingDist, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
  if (!file.startsWith(servingDist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  if (searchParams.get('fluid')?.startsWith('plan-switch')) return res.end(billSwitch(fs.readFileSync(file, 'utf8')));
  fs.createReadStream(file).pipe(res);
});

// Runs in Chrome. Measure rendered text, including wrapped lines, independently of its container.
function probe() {
  const problems = new Set();
  const root = document.documentElement;
  const viewport = window.innerWidth;
  const outside = (start, end, min, max) => start < min - 1 || end > max + 1;
  const selector = (el) => {
    const name = (node) => node.localName + (node.id ? '#' + CSS.escape(node.id) : [...node.classList].map((c) => '.' + CSS.escape(c)).join(''));
    return el.id || !el.parentElement ? name(el) : name(el.parentElement) + ' > ' + name(el);
  };
  const visible = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const excluded = 'script, style, noscript, template, .marquee[aria-hidden="true"], .phfx[aria-hidden="true"]';
  if (root.scrollWidth > viewport + 1) problems.add(`html: document scrolls sideways (${root.scrollWidth}px)`);

  // Every section starts and ends in line with the header (2026-12-27: /website-security/ stood 64px further out than its header).
  const head = document.querySelector('.site-head .wrap');
  if (head && viewport >= 1280) {
    const edges = (el) => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return [box.left + parseFloat(style.paddingLeft), box.right - parseFloat(style.paddingRight)].map(Math.round);
    };
    const [left, right] = edges(head);
    for (const wrap of document.querySelectorAll('main .wrap:not(.btable)')) {
      if (wrap.parentElement.closest('.wrap') || !visible(wrap)) continue;
      const [start, end] = edges(wrap);
      if (Math.abs(start - left) > 1 || Math.abs(end - right) > 1) {
        problems.add(`${selector(wrap)}: not in line with the header (${start} to ${end}px, header ${left} to ${right}px)`);
      }
    }
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const rowContent = [];
  const clip = /^(hidden|clip)$/;
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const el = text.parentElement;
    if (!text.textContent.trim() || el.closest(excluded) || !visible(el)) continue;
    range.selectNodeContents(text);
    const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
    if (!rects.length) continue;
    const insideScroller = (s) => s === 'auto' || s === 'scroll';
    const clips = [];
    let scrollX = false;
    let scrollY = false;
    let hidden = false;
    for (let a = el; a && a !== root; a = a.parentElement) {
      const style = getComputedStyle(a);
      if (style.clipPath !== 'none' || style.clip !== 'auto') {
        // Skip text inside standard visually hidden accessibility helpers.
        if (a.offsetWidth <= 1 && a.offsetHeight <= 1) hidden = true;
      }
      if (style.display === 'inline' || !a.getClientRects().length) continue;
      if (clip.test(style.overflowX) || clip.test(style.overflowY)) {
        const box = a.getBoundingClientRect();
        clips.push({
          x: clip.test(style.overflowX) && !scrollX, y: clip.test(style.overflowY) && !scrollY,
          left: box.left + a.clientLeft, right: box.left + a.clientLeft + a.clientWidth,
          top: box.top + a.clientTop, bottom: box.top + a.clientTop + a.clientHeight,
        });
      }
      scrollX ||= insideScroller(style.overflowX) && a.scrollWidth > a.clientWidth + 1;
      scrollY ||= insideScroller(style.overflowY) && a.scrollHeight > a.clientHeight + 1;
    }
    if (hidden) continue;
    if (!scrollX && rects.some((r) => outside(r.left, r.right, 0, viewport))) {
      problems.add(`${selector(el)}: text overflows the viewport`);
    }
    if (rects.some((r) => clips.some((box) =>
      (box.x && outside(r.left, r.right, box.left, box.right)) ||
      (box.y && outside(r.top, r.bottom, box.top, box.bottom))))) {
      problems.add(`${selector(el)}: text is clipped`);
    }
    rowContent.push(el);
  }

  if (viewport >= 768) {
    const artwork = [...document.querySelectorAll('img, svg, canvas')].filter(visible);
    function realArtwork(el) {
      if (el instanceof HTMLImageElement && (!el.complete || !el.naturalWidth || !el.naturalHeight)) return false;
      if (el instanceof SVGSVGElement) {
        const box = el.getBBox();
        const view = el.viewBox.baseVal;
        const width = view.width || el.clientWidth;
        const height = view.height || el.clientHeight;
        return box.width * box.height >= width * height * 0.12 && width > 0 && height > 0;
      }
      const size = 32;
      const sample = document.createElement('canvas');
      sample.width = sample.height = size;
      const context = sample.getContext('2d');
      let data;
      try {
        context.drawImage(el, 0, 0, size, size);
        data = context.getImageData(0, 0, size, size).data;
      } catch {
        return false;
      }
      // Use the most common sampled colour as the background. Premultiplying RGB
      // makes nearly transparent pixels count only when they visibly differ.
      const pixels = [];
      const colours = new Map();
      let background;
      let highestCount = 0;
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        const pixel = [data[i] * alpha / 255, data[i + 1] * alpha / 255, data[i + 2] * alpha / 255, alpha];
        pixels.push(pixel);
        const key = pixel.map((channel) => Math.floor(channel / 32)).join(',');
        const group = colours.get(key) ?? { count: 0, pixel };
        colours.set(key, group);
        if (++group.count > highestCount) {
          highestCount = group.count;
          background = group.pixel;
        }
      }
      let painted = 0;
      const cells = Array(16).fill(0);
      for (const [i, pixel] of pixels.entries()) {
        if (!pixel.some((channel, j) => Math.abs(channel - background[j]) >= 32)) continue;
        painted++;
        const row = Math.floor(i / size / 8);
        const column = Math.floor((i % size) / 8);
        cells[row * 4 + column]++;
      }
      // Reject a flat fill, tiny mark or detail confined to one part of the artwork.
      return painted >= size * size * 0.08 && cells.filter((count) => count >= 4).length >= 4;
    }
    function artBounds(el, bounds) {
      const rect = el.getBoundingClientRect();
      const shown = {
        left: Math.max(0, bounds.left, rect.left), right: Math.min(viewport, bounds.right, rect.right),
        top: rect.top, bottom: rect.bottom,
      };
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
        const box = parent.getBoundingClientRect();
        if (style.overflowX !== 'visible') {
          shown.left = Math.max(shown.left, box.left);
          shown.right = Math.min(shown.right, box.right);
        }
        if (style.overflowY !== 'visible') {
          shown.top = Math.max(shown.top, box.top);
          shown.bottom = Math.min(shown.bottom, box.bottom);
        }
      }
      return shown;
    }
    const nonContent = 'header, footer, nav, [role="navigation"]';
    for (const wrap of document.querySelectorAll('.wrap')) {
      if (wrap.closest(nonContent)) continue;
      const bounds = wrap.getBoundingClientRect();
      if (bounds.width < Math.min(1000, viewport * 0.85)) continue;
      const contents = rowContent.filter((el) => wrap.contains(el) && !el.closest('header, footer'));
      const media = artwork.filter((el) => !el.closest(nonContent) && wrap.parentElement.contains(el))
        .map((el) => ({ el, rect: artBounds(el, bounds) }))
        .filter(({ rect }) => rect.right - rect.left >= bounds.width * 0.3 && rect.bottom - rect.top >= 200);
      const columns = [];
      for (const el of wrap.querySelectorAll('div, section, article, aside, ul, ol, dl, form, blockquote, p')) {
        if (el.closest(nonContent) || el.matches('[role="group"]') || !visible(el) || columns.some((parent) => parent.contains(el))) continue;
        // 2026-12-23: the parts inside a drawn example page (company website guide) are a picture, not page columns. Its frame is still measured.
        if (el.parentElement.closest('.glay-pg')) continue;
        const box = el.getBoundingClientRect();
        if (box.width <= 0 || box.width >= bounds.width * 0.62 || box.height <= 0) continue;
        const leftGap = box.left - bounds.left;
        const rightGap = bounds.right - box.right;
        if (Math.abs(leftGap - rightGap) <= 48) continue;
        const text = contents.some((item) => el.contains(item));
        if (!text || el.closest('[aria-hidden="true"]')) continue;
        const beside = contents.some((item) => {
          if (el.contains(item) || item.contains(el)) return false;
          // Compare neighbouring columns as a whole, even when their contents start at different heights.
          let sibling = item;
          while (sibling.parentElement !== wrap && sibling.parentElement !== wrap.parentElement &&
            !sibling.parentElement.contains(el) && !sibling.parentElement.contains(wrap)) sibling = sibling.parentElement;
          const other = sibling.getBoundingClientRect();
          if (other.width === 0 || other.height === 0) return false;
          const overlapsRow = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) >= 4;
          const elsewhere = rightGap > leftGap ? other.left >= box.right - 1 : other.right <= box.left + 1;
          return overlapsRow && elsewhere;
        });
        const artBeside = !beside && media.some(({ el: art, rect }) => {
          if (el.contains(art)) return false;
          const elsewhere = rightGap > leftGap ? rect.left >= box.right - 1 : rect.right <= box.left + 1;
          const overlapsRow = Math.min(rect.bottom, box.bottom) - Math.max(rect.top, box.top) >= 4;
          return elsewhere && overlapsRow && realArtwork(art);
        });
        if (beside || artBeside) {
          columns.push(el);
          continue;
        }
        // A short heading or lead-in above wider content is part of that section, not a lone column.
        if (el.matches('p') && contents.some((item) => !el.contains(item) && !item.contains(el))) continue;
        columns.push(el);
        problems.add(`${selector(el)}: lone text column uses ${Math.round(box.width / bounds.width * 100)}% of .wrap`);
      }
    }
  }
  return [...problems];
}

const legalAnchors = {
  '/privacy/': ['short-answer', 'clients', 'contact-us'],
  '/privasi/': ['ringkasan', 'klien', 'hubungi'],
  '/refunds/': ['short-answer', 'subscriptions', 'contact-us'],
  '/terms/': ['who', 'xpertinsight', 'refunds'],
};

function probeHomeTablet() {
  const problems = [];
  const wrap = document.querySelector('.hero .wrap').getBoundingClientRect();
  const lead = document.querySelector('.hero .lede').getBoundingClientRect();
  const prompt = document.querySelector('.hero .prompt').getBoundingClientRect();
  const gapDifference = Math.abs((lead.left - wrap.left) - (wrap.right - lead.right));
  if (gapDifference > 24) problems.push('Home hero lead has uneven side gaps (' + Math.round(gapDifference) + 'px difference)');
  if (prompt.bottom > innerHeight - 40) {
    problems.push('Home hero prompt needs 40px of room below it (bottom ' + Math.round(prompt.bottom) + 'px)');
  }
  return problems;
}

function probeLegal(anchor, compact) {
  const problems = [];
  const copy = document.querySelector('.legal-copy');
  if (!copy) return ['Legal copy is missing'];
  const style = getComputedStyle(copy);
  if (!copy.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || style.opacity !== '1' ||
    style.transform !== 'none' || style.translate !== 'none' || style.animationName !== 'none') {
    problems.push('Legal copy must be visible and stationary');
  }
  if (anchor) {
    const heading = document.getElementById(anchor);
    const header = document.querySelector('.site-head');
    if (!heading || !header) return [...problems, 'Anchor heading or sticky header is missing'];
    const box = heading.getBoundingClientRect();
    const edge = header.getBoundingClientRect().bottom;
    if (box.top < edge || box.bottom > innerHeight) {
      problems.push('Heading outside visible area: top ' + Math.round(box.top) + 'px, header bottom ' + Math.round(edge) + 'px');
    }
    return problems;
  }

  const panel = document.querySelector('.legal-toc');
  const link = panel?.querySelector('a');
  if (!link) return [...problems, 'Contents links are missing'];
  if (compact && panel.getBoundingClientRect().height > 200) {
    problems.push('Phone contents panel is ' + Math.round(panel.getBoundingClientRect().height) + 'px tall (maximum 200px)');
  }
  link.focus({ preventScroll: true });
  const ring = getComputedStyle(link);
  const luminance = (color) => color.match(/[\d.]+/g).slice(0, 3).map((value) => {
    const channel = Number(value) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
  const levels = [luminance(ring.outlineColor), luminance(getComputedStyle(panel).backgroundColor)].sort((a, b) => b - a);
  const ratio = (levels[0] + 0.05) / (levels[1] + 0.05);
  if (!link.matches(':focus-visible') || ring.outlineStyle === 'none' || parseFloat(ring.outlineWidth) === 0 || ratio < 3) {
    problems.push('Contents link needs a visible focus ring with at least 3:1 contrast (measured ' + ratio.toFixed(2) + ':1)');
  }
  return problems;
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sx-fluid-'));
let proc;
let ws;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--disable-gpu', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error('Chrome did not start')), 20000);
    proc.once('error', (error) => { clearTimeout(timer); reject(error); });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk;
      const match = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
  });
  const targets = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/list`)).json();
  ws = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  let loaded;
  let blockUi = false;
  let resourceFailures = new Set();
  const checkedRequests = new Map();
  ws.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Page.loadEventFired') loaded?.();
    const event = message.params;
    if (message.method === 'Network.requestWillBeSent' && (event.type === 'Document' || event.type === 'Stylesheet')) {
      checkedRequests.set(event.requestId, event.request.url);
    }
    if (message.method === 'Network.responseReceived' && (event.type === 'Document' || event.type === 'Stylesheet')) {
      checkedRequests.set(event.requestId, event.response.url);
      if (event.response.status < 200 || event.response.status >= 300) {
        resourceFailures.add(event.type + ' HTTP ' + event.response.status + ' ' + event.response.url);
        checkedRequests.delete(event.requestId);
      }
    }
    if (message.method === 'Network.loadingFailed' && checkedRequests.has(event.requestId)) {
      resourceFailures.add(checkedRequests.get(event.requestId) + ' ' + event.errorText);
    }
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      const local = request.url.startsWith(base + '/') && !(blockUi && new URL(request.url).pathname === '/js/ui.js');
      const method = local ? 'Fetch.continueRequest' : 'Fetch.failRequest';
      const params = local ? { requestId } : { requestId, errorReason: 'BlockedByClient' };
      send(method, params).catch((error) => console.error(error.message));
    }
    pending.get(message.id)?.(message);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const request = ++id;
    const timer = setTimeout(() => {
      pending.delete(request);
      reject(new Error(`${method} timed out`));
    }, 15000);
    pending.set(request, ({ error, result }) => {
      clearTimeout(timer);
      pending.delete(request);
      if (error) reject(new Error(error.message));
      else resolve(result);
    });
    ws.send(JSON.stringify({ id: request, method, params }));
  });

  await send('Page.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  // Run site scripts but keep analytics and third-party embeds off the network.
  await send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  const motion = (value) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });

  const viewport = (width) => send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  const key = async (name, windowsVirtualKeyCode) => {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode });
    }
  };
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || 'Layout check did not run');
    return result.result?.value;
  }
  // A second tab of the same browser: it shares the saved RM / USD choice with the first one, like two tabs of a visitor (2026-12-25).
  async function secondTab() {
    const port = new URL(wsUrl).port;
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    let calls = 0;
    const waiting = new Map();
    const call = (method, params = {}) => new Promise((resolve, reject) => {
      const request = ++calls;
      const timer = setTimeout(() => { waiting.delete(request); reject(new Error(`${method} timed out in the second tab`)); }, 15000);
      waiting.set(request, ({ error, result }) => { clearTimeout(timer); waiting.delete(request); if (error) reject(new Error(error.message)); else resolve(result); });
      socket.send(JSON.stringify({ id: request, method, params }));
    });
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.method === 'Fetch.requestPaused') { // only this checker's own pages, like the first tab
        const { requestId, request } = message.params;
        const local = request.url.startsWith(base + '/');
        call(local ? 'Fetch.continueRequest' : 'Fetch.failRequest', local ? { requestId } : { requestId, errorReason: 'BlockedByClient' }).catch((error) => console.error(error.message));
      }
      waiting.get(message.id)?.(message);
    });
    await call('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
    const run = async (expression) => {
      const result = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || 'The second tab did not run');
      return result.result?.value;
    };
    return {
      run,
      async open(address) {
        await call('Page.navigate', { url: base + address });
        for (let i = 0; i < 200; i++) { // 10 seconds, like every other page here
          if (await run(`location.pathname + location.search === '${address}' && document.readyState === 'complete'`).catch(() => false)) return;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        throw new Error('The second tab did not arrive at ' + address);
      },
      async close() {
        socket.close();
        await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
      },
    };
  }

  let errors = 0;
  async function check(page, width, expression, { keyboard = false, expected } = {}) {
    let timer;
    try {
      resourceFailures = new Set();
      checkedRequests.clear();
      const load = new Promise((resolve) => { loaded = resolve; });
      const navigation = await send('Page.navigate', { url: base + page });
      if (navigation.errorText) throw new Error(navigation.errorText);
      await Promise.race([load, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Page did not load')), 10000);
      })]);
      if (keyboard) await key('Tab', 9);
      const result = typeof expression === 'function' ? await expression() : await evaluate(expression);
      const problems = [...resourceFailures, ...result];
      if (expected && !problems.some((problem) => problem.includes(expected))) {
        throw new Error('Regression fixture did not report ' + expected);
      }
      for (const problem of problems) {
        if (expected && problem.includes(expected)) continue;
        errors++;
        console.log('FAIL ' + page + ' ' + width + 'px ' + problem.replace(base, ''));
      }
    } catch (error) {
      errors++;
      console.log('FAIL ' + page + ' ' + width + 'px: ' + error.message);
    } finally {
      clearTimeout(timer);
      loaded = undefined;
    }
  }

  const layout = '(async () => { await document.fonts.ready; ' +
    'await Promise.allSettled([...document.querySelectorAll("img[loading=lazy]")].map(img => { img.loading = "eager"; return img.decode(); })); ' +
    'await new Promise(requestAnimationFrame); return (' + probe + ')(); })()';

  const maintenance = '/website-maintenance/';
  const state = `(() => {
    const group = document.querySelector('.pkset:not([hidden])');
    const row = group.querySelector('.pkdeck .pkcards');
    const cards = [...row.children];
    const tabs = [...group.querySelectorAll('.pktabs button')];
    const center = (el) => { const r = el.getBoundingClientRect(); return (r.left + r.right) / 2; };
    const visible = cards.reduce((best, card, i) =>
      Math.abs(center(card) - center(row)) < Math.abs(center(cards[best]) - center(row)) ? i : best, 0);
    return { pressed: tabs.flatMap((tab, i) => tab.getAttribute('aria-pressed') === 'true' ? [i] : []),
      visible, focused: cards.indexOf(document.activeElement.closest('.pkcard')), left: row.scrollLeft };
  })()`;
  const settled = (ms = 500) => evaluate('new Promise(resolve => setTimeout(resolve, ' + ms + '))');

  await viewport(390);
  await motion('reduce');
  // Capture the server's return, then read the real picker and intercept the next Pay click in Chrome.
  async function checkoutReturn(selection) {
    let back;
    const stripe = mock.method(globalThis, 'fetch', async (_, { body }) => {
      back = new URL(body.get('cancel_url'));
      return Response.json({ url: 'https://checkout.example/' });
    });
    try {
      await createCheckout({ STRIPE_API: 'https://stripe.example' }, base, selection);
    } finally {
      stripe.mock.restore();
    }
    return back.pathname + back.search + back.hash;
  }
  async function probeReturn() {
    // This local page can remember the currency and whether Pay is available, but no picker choices.
    function checkStorage(stage) {
      if (Object.entries(localStorage).some(([k, v]) => k !== 'sx-cur' || !['RM', 'USD'].includes(v)))
        throw new Error('Unexpected localStorage entry ' + stage);
      if (Object.entries(sessionStorage).some(([k, v]) => k !== 'sx-payon' || !['0', '1'].includes(v)))
        throw new Error('Unexpected sessionStorage entry ' + stage);
      if (document.cookie) throw new Error('Unexpected cookie ' + stage);
    }
    checkStorage('after return');
    const box = document.querySelector('#planpicker');
    const pressed = group => {
      const buttons = box.querySelectorAll(group + ' [aria-pressed="true"]');
      if (buttons.length !== 1) throw new Error('Expected one selection in ' + group);
      return buttons[0].dataset;
    };
    const website = pressed('[data-pick-set=build]');
    const seo = pressed('[data-pick-set=care]');
    const sum = key => box.querySelector('[data-sum=' + key + ']');
    const pick = document.querySelectorAll('[data-set=build] a[data-pick]')[website.i].dataset.pick;
    let sent;
    window.fetch = (path, options) => {
      if (path === '/api/checkout') sent = JSON.parse(options.body);
      return new Promise(() => {});
    };
    sum('pay').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    checkStorage('after Pay');
    return { pick, item: website.id, pay: sum('pay').dataset.pay, care: seo.id || 'none', website: sum('bn').textContent,
      plan: sum('cn').firstChild.textContent, bill: pressed('[data-pk-bill]').b,
      period: sum('cp').querySelector('small')?.textContent, sent };
  }
  const caps = { landing: 0, starter: 0, business: 1, growth: 3 };
  async function checkReturn(tier, index, bill) {
    const choice = index === undefined ? undefined : care.tiers[index]?.id || 'none';
    const page = await checkoutReturn({ item: tier.id, care: choice, bill });
    await check(page, 390, async () => {
      const actual = await evaluate('(' + probeReturn + ')()');
      const usual = tier.id === 'landing' ? -1 : 1; // without a choice of the visitor's own: the website's usual plan, and Pay sends no plan
      const allowed = care.tiers[Math.min(index ?? usual, caps[tier.id])];
      const id = allowed?.id || 'none';
      const suffix = (choice ? ',care:' + (index < 0 ? 'none' : index) : '') + (bill ? ',bill:' + bill : '');
      const term = bill || 'month';
      const problems = [];
      if (page !== '/packages/?plan=' + actual.pick + suffix + '#plan') problems.push('Return does not match picker choices');
      if (actual.item !== tier.id || actual.website !== tier.name) problems.push('Expected ' + tier.name);
      if (actual.pay !== tier.id) problems.push('Pay button must select ' + tier.id);
      if (actual.care !== id || actual.plan !== (allowed?.name || 'No SEO plan')) problems.push('Expected SEO choice ' + id);
      if (actual.bill !== term || actual.period !== (allowed ? 'a ' + term : undefined)) problems.push('Expected billing by ' + term);
      if (actual.sent?.item !== tier.id || actual.sent.care !== (choice && id) || actual.sent.bill !== term) problems.push('Pay sent the wrong selection');
      return problems;
    });
  }
  for (const tier of build.tiers) {
    await checkReturn(tier);
    for (let i = -1; i < care.tiers.length; i++) {
      for (const bill of ['month', 'year']) await checkReturn(tier, i, bill);
    }
  }
  await checkReturn(build.tiers[2], undefined, 'year');
  await checkReturn(build.tiers[2], 0);

  // An unrecognised choice must leave the normal website and SEO plan in place.
  const pickerState = `(() => ({
    build: document.querySelector('[data-pick-set="build"] [aria-pressed="true"]').dataset.id,
    care: document.querySelector('[data-pick-set="care"] [aria-pressed="true"]').dataset.id,
    bill: document.querySelector('#planpicker [data-pk-bill] [aria-pressed="true"]').dataset.b,
    summary: document.querySelector('.pksum').innerText,
    scripts: document.scripts.length
  }))()`;
  let defaults;
  await check('/packages/#plan', 390, async () => {
    defaults = await evaluate(pickerState);
    return defaults.build === 'business' && defaults.care === 'plus' && defaults.bill === 'month' ? [] : ['Unexpected default package'];
  });
  await check('/packages/?plan=build:0&plan=build:2#plan', 390, async () => {
    const state = await evaluate(pickerState);
    return JSON.stringify(state) === JSON.stringify(defaults) ? [] : ['Repeated plan parameters changed the default selection'];
  });
  for (const value of ['build:9', 'build:landing2', '<script>', '', 'build:0,care:4', 'build:2,care:none&x',
    'build:2,care:0,care:1', 'care:none,build:0', 'build:2,care:', 'build:landing,care:<script>', 'build:2,',
    'build:2,bill:weekly', 'build:0,care:none,bill:year,', 'build:2,bill:year,care:0', 'build:2,bill:year,bill:month',
    'build:3,care:none,bill:year', 'build:landing,bill:yеar', 'build:2,care:0,bill:<script>',
    ',care:3', ',care:none,bill:year', ',build:0', 'bill:year', 'care:none', 'care:3,bill:year', 'care:3,']) {
    await check('/packages/?plan=' + encodeURIComponent(value) + '#plan', 390, async () => {
      const state = await evaluate(pickerState);
      const echoed = value && await evaluate(`[...document.querySelectorAll('*')].some(el =>
        [...el.attributes, ...el.childNodes].some(node => node.nodeValue?.includes(${JSON.stringify(value)})))`);
      return !echoed && JSON.stringify(state) === JSON.stringify(defaults) ? [] : ['Invalid plan changed the page'];
    });
  }
  for (const [i, tier] of care.tiers.entries()) {
    await check('/packages/?plan=care:' + i + '#plan', 390, async () => {
      const selected = await evaluate(pickerState);
      return selected.care === tier.id && selected.build === (i > 1 ? 'growth' : 'business')
        ? [] : ['Old SEO link no longer selects ' + tier.name];
    });
  }

  // The tool links in that explanation follow the one switch in src/data/tool-shop.ts (our sign-up pages, or BuySERP when on).
  const { shop: { links: toolLinks, on: buyserpOn } } = await import('../src/data/tool-shop.ts');

  // XpertForesight plan buttons (2026-12-25: every button opened the same place). On every page that has them, each button keeps
  // its own plan; the billing and the currency go along only once the visitor has pressed that switch. BuySERP has one address for all.
  const planPages = pages.filter((page) => page.endsWith('/') && planButton.test(fs.readFileSync(path.join(dist, page, 'index.html'), 'utf8')));
  if (!planPages.length) { errors++; console.log('FAIL no page with XpertForesight plan buttons found'); }
  if (!billRow) { errors++; console.log('FAIL /packages/ has no monthly / yearly switch to test the plan buttons with'); }
  if (!buyserpOn) for (const page of planPages) {
    const press = (selector) => evaluate(`document.querySelector('${selector}').click()`);
    const shown = (cur) => `[data-cur-switch] [data-c="${cur}"]`; // the footer switch is on every page
    const problems = [];
    const expectPlans = async (when, bill, cur = '') => {
      const found = Object.fromEntries(await evaluate(`[...document.querySelectorAll('a[data-track^="foresight-plan-"]')].map(a => [a.dataset.track.slice(15), a.href])`));
      for (const [id, name] of plans) if (found[id] !== planAddress(id, bill, cur)) problems.push(`${when}: the ${name} button leads to ${found[id]}, it must lead to ${planAddress(id, bill, cur)}`);
      if (cur && await evaluate(`document.documentElement.dataset.cur`) !== cur) problems.push(`${when}: the page must show ${cur}`);
    };
    const forget = () => evaluate('localStorage.clear()');
    await check(page + '?fluid=plan-first', 390, async () => { await forget(); return []; });
    await check(page + '?fluid=plan-links', 390, async () => {
      await expectPlans('No choice made', '');
      await press('[data-cur-switch] [aria-pressed="true"]');
      await expectPlans('The currency already shown is pressed', '', await evaluate('document.documentElement.dataset.cur'));
      for (const cur of ['USD', 'RM', 'USD']) { await press(shown(cur)); await expectPlans(cur + ' pressed', '', cur); }
      return problems.splice(0);
    });
    await check(page + '?fluid=plan-switch', 390, async () => {
      await expectPlans('USD chosen on an earlier page', '', 'USD');
      let billed = ''; // nobody has pressed the monthly / yearly switch yet; the first press is on Monthly, which is already on
      for (const cur of ['RM', 'USD']) {
        await press(shown(cur));
        await expectPlans(`${cur} pressed, ${billed || 'no'} billing chosen`, billed, cur);
        for (const bill of ['month', 'year']) { billed = bill; await press(`[data-pk-bill] [data-b="${bill}"]`); await expectPlans(`${bill} and ${cur} pressed`, bill, cur); }
      }
      return problems.splice(0);
    });
    // A currency chosen on another page, then the Back button.
    await check(page + '?fluid=plan-back', 390, async () => {
      await press(shown('RM'));
      const go = async (step, address) => {
        await evaluate(step);
        for (let i = 0; i < 200; i++) { // 10 seconds, like every other page here
          if (await evaluate(`location.pathname + location.search === '${address}' && document.readyState === 'complete'`).catch(() => false)) return;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        throw new Error('Did not arrive at ' + address);
      };
      await go(`void setTimeout(() => location.assign('/packages/?fluid=plan-away'))`, '/packages/?fluid=plan-away');
      await press('[data-pk-cur] [data-c="USD"]');
      await go('void setTimeout(() => history.back())', page + '?fluid=plan-back');
      await expectPlans('Back after USD was chosen on /packages/', '', 'USD');
      // The same when the browser kept the page as it was left (Chrome does not under this checker, so its event is sent by hand).
      await evaluate(`localStorage.setItem('sx-cur', 'RM'); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
      await expectPlans('Back to a kept page after RM was chosen elsewhere', '', 'RM');
      return problems.splice(0);
    });
    // The saved choice changes outside this page (2026-12-25, review of #118: USD stayed on screen and in all four links after RM
    // was chosen in a second tab). The page and its links follow the saved choice at once; a value that is not RM or USD,
    // or no value, leaves the screen alone and takes the currency out of the links.
    const first = plans[0][0];
    const follows = async (when, cur, screen, bill = '') => {
      const want = planAddress(first, bill, cur);
      for (let i = 0; i < 60; i++) { // the other tab's news takes a moment: up to 3 seconds
        if (await evaluate(`document.querySelector('a[data-track="foresight-plan-${first}"]').href === '${want}' && document.documentElement.dataset.cur === '${screen}'`)) break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      await expectPlans(when, bill, cur);
      const seen = await evaluate(`(() => {
        const prices = [...document.querySelectorAll('span[data-rm][data-usd]')].filter((el) => !el.hasAttribute('data-rm-y') && !el.closest('[data-pk],#planpicker'));
        return [document.documentElement.dataset.cur, ...[...document.querySelectorAll('[data-cur-switch] [aria-pressed="true"]')].map((b) => b.dataset.c),
          prices.every((el) => el.textContent === el.getAttribute('data-${screen.toLowerCase()}')) ? '${screen}' : 'other prices'].join(' ');
      })()`);
      if (seen !== [screen, screen, screen].join(' ')) problems.push(`${when}: the page, its footer switch and its prices must show ${screen}, they show ${seen}`);
    };
    const restored = () => evaluate(`void dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
    let tab;
    try {
      await check(page + '?fluid=plan-tabs', 390, async () => {
        await press(shown('USD'));
        await follows('USD pressed', 'USD', 'USD');
        tab = await secondTab();
        await tab.open('/packages/?fluid=plan-other-tab');
        const there = (cur) => tab.run(`document.querySelector('[data-pk-cur] [data-c="${cur}"]').click()`);
        await there('RM');
        await follows('RM chosen on /packages/ in another tab', 'RM', 'RM');
        await there('USD');
        await follows('USD chosen on /packages/ in another tab', 'USD', 'USD');
        await tab.run(`localStorage.setItem('sx-cur', 'EUR')`);
        await follows('A choice that is not RM or USD saved in another tab', '', 'USD');
        await there('USD');
        await follows('The currency already shown here chosen in another tab', 'USD', 'USD');
        await tab.run(`localStorage.removeItem('sx-cur')`);
        await follows('The saved choice removed in another tab', '', 'USD');
        await there('RM');
        await follows('RM chosen in another tab after the choice was removed', 'RM', 'RM');
        await tab.run('localStorage.clear()');
        await follows('Everything saved removed in another tab', '', 'RM');
        return problems.splice(0);
      });
      // A page the browser kept as it was left, after the saved choice was removed (the review: USD stayed in the links).
      await check(page + '?fluid=plan-restored', 390, async () => {
        await press(shown('USD'));
        await follows('USD pressed', 'USD', 'USD');
        await evaluate(`localStorage.removeItem('sx-cur')`); // on this page itself, so only the restore can tell the links
        await restored();
        await follows('A kept page shown again after the saved choice was removed', '', 'USD');
        await press(shown('USD'));
        await follows('USD pressed again', 'USD', 'USD');
        if (tab) {
          await tab.run(`localStorage.removeItem('sx-cur')`);
          await follows('The saved choice removed in another tab', '', 'USD');
          await restored();
          await follows('A kept page shown again after the choice was removed in another tab', '', 'USD');
          await tab.run(`localStorage.setItem('sx-cur', 'RM')`);
          await follows('RM saved in another tab', 'RM', 'RM');
          await restored();
          await follows('A kept page shown again after RM was saved in another tab', 'RM', 'RM');
        } else problems.push('The second tab did not open, so the saved choice could not be changed from it');
        return problems.splice(0);
      });
    } finally {
      await tab?.close().catch(() => {});
    }
    // A browser that cannot keep the choice: a press on this page still counts, also when the page is shown again.
    await forget();
    await check(page + '?fluid=plan-no-store', 390, async () => {
      const start = await evaluate('document.documentElement.dataset.cur'), other = start === 'USD' ? 'RM' : 'USD';
      await expectPlans('No choice made', '');
      await evaluate(`void (Storage.prototype.setItem = () => { throw new Error('The browser refused to save') })`);
      await press(shown(start));
      await follows('The currency already shown is pressed where nothing can be saved', start, start);
      await restored();
      await follows('A kept page shown again where nothing can be saved', start, start);
      await evaluate(`void (Storage.prototype.getItem = () => { throw new Error('The browser refused to read') })`);
      await press(shown(other));
      await follows(other + ' pressed where the saved choice cannot be read', other, other);
      await restored();
      await follows('A kept page shown again where the saved choice cannot be read', other, other);
      return problems.splice(0);
    });
    // A choice is saved and can be read, but the browser refuses to save the next press (2026-12-25, second review of #118: with
    // RM saved, USD pressed showed USD on the page and lost it from all four links). The press counts on this page, on screen
    // and in the links, until the saved choice itself changes.
    const refused = `void (Storage.prototype.setItem = () => { throw new DOMException('The browser refused to save', 'QuotaExceededError') })`;
    let other;
    try {
      other = await secondTab();
      await other.open('/packages/?fluid=plan-other-tab');
    } catch (error) { problems.push('The second tab did not open: ' + error.message); }
    try {
      for (const [saved, pressed] of [['RM', 'USD'], ['USD', 'RM']]) {
        const having = `${saved} saved, saving refused, `;
        // On a fresh page: the page before this one refuses to save.
        await check(page + '?fluid=plan-save-' + saved, 390, async () => { await evaluate(`localStorage.setItem('sx-cur', '${saved}')`); return []; });
        await check(page + '?fluid=plan-switch-refused-' + saved, 390, async () => {
          await follows(saved + ' saved', saved, saved);
          await evaluate(refused);
          await press(shown(pressed));
          await follows(having + pressed + ' pressed', pressed, pressed);
          for (const bill of ['year', 'month']) {
            await press(`[data-pk-bill] [data-b="${bill}"]`);
            await follows(`${having}${pressed} and ${bill} pressed`, pressed, pressed, bill);
          }
          await restored();
          await follows(having + pressed + ' pressed, a kept page shown again', pressed, pressed, 'month');
          for (const cur of [pressed, saved, pressed]) {
            await press(shown(cur));
            await follows(`${having}then ${cur} pressed`, cur, cur, 'month');
          }
          const kept = await evaluate(`localStorage.getItem('sx-cur')`);
          if (kept !== saved) problems.push(`${having}${pressed} pressed: the saved choice must still be ${saved}, it is ${kept}`);
          // Later choices in another tab take effect.
          await other.run(`localStorage.removeItem('sx-cur')`);
          await follows(having + 'the saved choice removed in another tab', '', pressed, 'month');
          await other.run(`localStorage.setItem('sx-cur', '${saved}')`);
          await follows(`${having}${saved} saved in another tab after that`, saved, saved, 'month');
          await press(shown(pressed));
          await follows(`${having}${pressed} pressed once more`, pressed, pressed, 'month');
          await other.run(`localStorage.setItem('sx-cur', '${pressed}'); localStorage.setItem('sx-cur', '${saved}')`);
          await follows(`${having}${pressed} and then ${saved} saved in another tab`, saved, saved, 'month');
          // A change this page was not told about, found when the kept page is shown again.
          await press(shown(pressed));
          await evaluate(`localStorage.removeItem('sx-cur')`);
          await restored();
          await follows(having + 'the choice removed before a kept page is shown again', '', pressed, 'month');
          await other.run(`localStorage.setItem('sx-cur', '${saved}')`);
          await follows(`${having}${saved} saved in another tab at the end`, saved, saved, 'month');
          await press(shown(pressed));
          await follows(having + pressed + ' pressed before the page is loaded again', pressed, pressed, 'month');
          return problems.splice(0);
        });
        await check(page + '?fluid=plan-switch-again-' + saved, 390, async () => {
          await follows(`${having}${pressed} pressed, the page loaded again`, saved, saved);
          return problems.splice(0);
        });
      }
    } finally {
      await other?.close().catch(() => {});
    }
    // A browser that gives the page no storage at all, from the first moment.
    const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('No storage here', 'SecurityError'); } })` });
    await check(page + '?fluid=plan-switch-no-storage', 390, async () => {
      await expectPlans('No storage, no choice made', '');
      for (const cur of ['USD', 'RM', 'USD']) {
        await press(shown(cur));
        await follows(`No storage, ${cur} pressed`, cur, cur);
        await restored();
        await follows(`No storage, ${cur} pressed, a kept page shown again`, cur, cur);
      }
      await press('[data-pk-bill] [data-b="year"]');
      await follows('No storage, USD and year pressed', 'USD', 'USD', 'year');
      return problems.splice(0);
    });
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await check(page + '?fluid=plan-last', 390, async () => { await forget(); return problems.splice(0); }); // a page with storage again, and the checks below start without a saved currency
  }

  await check('/packages/?plan=build:3#plan', 390, `(() => {
    const explanation = document.querySelector('#rebuild-tools');
    return location.hash === '#rebuild-tools' && explanation?.offsetHeight &&
      ${JSON.stringify(toolLinks)}.every((u) => explanation.querySelector('a[href="' + u + '"]')) ? [] : ['Old build bookmark must open the rebuild and tools explanation'];
  })()`);
  await check('/packages/?plan=build:landing#plan', 390, `document.querySelector('[data-sum="pay"]').dataset.pay === 'landing' &&
    document.querySelector('[data-pick="build:landing"]') ? [] : ['Landing bookmark must select the landing package']`);
  // The order step: the landing page starts with "No SEO plan", the other three with their usual plan (decided 2026-12-25). And what goes to the checkout is
  // what the summary shows: the website, the currency, monthly or yearly, and the plan only when the visitor chose it (all for the way back from the payment page; the charge is the website alone). The answer is held back, so nothing opens.
  const orderStep = (build, plan, breakIt = '') => `(async () => {
    const problems = new Set(), box = document.querySelector('#planpicker'), q = (s) => box.querySelector(s), text = (s) => q('[data-sum="' + s + '"]').textContent;
    const pressed = (set) => q('[data-pick-set="' + set + '"] [aria-pressed="true"]'), pause = () => new Promise((done) => setTimeout(done, 0));
    let sent = null, answer; window.fetch = (path, options) => { sent = JSON.parse(options.body); return new Promise((done) => { answer = () => done({ json: async () => ({}) }); }); };
    document.documentElement.classList.add('payon');
    ${breakIt}
    if (pressed('build').dataset.id !== '${build}' || pressed('care').querySelector('b').textContent !== '${plan}') problems.add('The order step must start with ${build} and ${plan}');
    for (const cur of ['USD', 'RM']) for (const bill of ['year', 'month']) {
      document.querySelector('[data-pk-cur] [data-c="' + cur + '"]').click(); document.querySelector('#planpicker [data-pk-bill] [data-b="' + bill + '"]').click();
      const site = pressed('build'), care = pressed('care'), none = care.dataset.i === '-1', price = (button) => button.querySelector(':scope > span').textContent;
      const mail = decodeURIComponent(q('[data-sum="send"]').href), per = bill === 'year' ? ' a year' : ' a month';
      const shown = text('bn') === site.dataset.name && text('bp') === price(site) && (none
        ? text('cn') === 'No SEO plan' && text('cp') === (cur === 'USD' ? '$0' : 'RM0') && mail.includes(', no SEO plan.') && !/XpertRank/.test(text('terms') + text('later')) && !text('list').includes('visibility report') && !/ a (month|year)/.test(text('later'))
        : text('cn').startsWith(care.dataset.name) && text('cp') === price(care) + per && mail.includes(' with ' + care.dataset.name + ' (' + price(care) + per) && text('terms').includes(care.dataset.name));
      const pay = q('[data-sum="pay"]'); sent = null; pay.click(); const got = sent, own = /(^|,)care:/.test(new URLSearchParams(location.search).get('plan')); /* the address names a plan only when the visitor chose it */
      if (!shown || !got || Object.keys(got).sort().join() !== (own ? 'bill,care,cur,item' : 'bill,cur,item') || (own && got.care !== (care.dataset.id || 'none')) || got.item !== site.dataset.id || got.cur !== cur || got.bill !== bill || pay.querySelector('[data-pay-price]').textContent !== price(site)) problems.add('The summary and the data sent must agree: ' + cur + ', ' + bill);
      document.querySelector('[data-pk-cur] [data-c="' + (cur === 'USD' ? 'RM' : 'USD') + '"]').click(); answer?.(); await pause(); await pause(); /* another currency is on screen by now, so the late answer is dropped */
    }
    return [...problems];
  })()`;
  // Switching websites: the landing page takes nothing away from the others, and the visitor's own click stays.
  const orderSwitch = (breakIt = '') => `(() => {
    const problems = [], box = document.querySelector('#planpicker'), care = () => box.querySelector('[data-pick-set="care"] [aria-pressed="true"] b').textContent;
    const site = (id) => box.querySelector('[data-pick-set="build"] [data-id="' + id + '"]').click(), plan = (i) => box.querySelector('[data-pick-set="care"] [data-i="' + i + '"]').click();
    const must = (what, name) => { if (care() !== name) problems.push('Switching websites must keep the right plan: ' + what + ' has ' + care() + ', not ' + name); };
    document.querySelector('a[data-pick="build:landing"]').click(); must('the landing page card', 'No SEO plan');
    ${breakIt}
    site('business'); must('Business after the landing page', 'XpertRank Plus');
    site('starter'); must('Starter after Business', 'XpertRank Basic');
    site('growth'); must('Growth after Starter', 'XpertRank Plus');
    site('landing'); must('the landing page again', 'No SEO plan');
    site('starter'); must('Starter after the landing page', 'XpertRank Basic');
    site('landing'); plan(0); must('the landing page with its own click', 'XpertRank Basic');
    site('starter'); must('Starter after that click', 'XpertRank Basic');
    site('landing'); must('the landing page after that click', 'XpertRank Basic');
    plan(-1); site('growth'); must('Growth after a click on No SEO plan', 'No SEO plan');
    plan(3); site('landing'); must('the landing page after Elite (size rule)', 'XpertRank Basic');
    return problems;
  })()`;
  for (const [query, build, plan] of [['?plan=build:landing&fluid=start#plan', 'landing', 'No SEO plan'], ['?plan=build:0&fluid=start#plan', 'starter', 'XpertRank Basic'], ['?plan=build:1&fluid=start#plan', 'business', 'XpertRank Plus'], ['?plan=build:2&fluid=start#plan', 'growth', 'XpertRank Plus'], ['?fluid=start#plan', 'business', 'XpertRank Plus'],
    // a plan on its own takes a website big enough for it; a website named in the address stays, and the plan is capped to it; anything else is ignored
    ['?plan=care:2&fluid=start#plan', 'growth', 'XpertRank Pro'], ['?plan=build:0,care:2,bill:year&fluid=start#plan', 'starter', 'XpertRank Basic'], ['?plan=build:landing,care:none,bill:month&fluid=start#plan', 'landing', 'No SEO plan'],
    ['?plan=build:0,care:9&fluid=start#plan', 'business', 'XpertRank Plus'], ['?plan=%3Cb%3Ebuild:0&fluid=start#plan', 'business', 'XpertRank Plus'], ['?plan=build:0&plan=build:2&fluid=start#plan', 'business', 'XpertRank Plus']]) {
    await check('/packages/' + query, 390, orderStep(build, plan));
  }
  await check('/packages/?plan=build:landing&fluid=start-bad#plan', 390, orderStep('landing', 'No SEO plan', `q('[data-pick-set="care"] [data-i="0"]').click();`), { expected: 'must start with landing and No SEO plan' });
  await check('/packages/?plan=build:0&fluid=start-bad#plan', 390, orderStep('starter', 'XpertRank Basic', `q('[data-pick-set="care"] [data-i="-1"]').click();`), { expected: 'must start with starter and XpertRank Basic' });
  await check('/packages/?plan=build:landing&fluid=sent-bad#plan', 390, orderStep('landing', 'No SEO plan', `const real = window.fetch; window.fetch = (path, options) => real(path, { body: JSON.stringify({ ...JSON.parse(options.body), item: 'starter' }) });`), { expected: 'The summary and the data sent must agree' });
  await check('/packages/?fluid=order-switch', 390, orderSwitch());
  await check('/packages/?fluid=order-switch-bad', 390, orderSwitch('plan(-1);'), { expected: 'Switching websites must keep the right plan' });
  await check('/packages/?fluid=switch', 390, async () => {
    await evaluate("document.querySelector('button[data-k=care]').click()");
    await settled();
    const selected = await evaluate(state);
    return selected.pressed.length === 1 && selected.pressed[0] === selected.visible
      ? [] : ['Opening XpertRank must show the card selected by its phone tab'];
  });
  await check(maintenance + '?fluid=keyboard', 390, async () => {
    await evaluate("document.querySelector('.pktabs [aria-pressed=true]').focus()");
    await key('ArrowRight', 39);
    await key('ArrowRight', 39);
    const selected = await evaluate(state);
    await key('Tab', 9);
    const afterTab = await evaluate(state);
    const problems = [];
    if (String(selected.pressed) !== '3' || selected.visible !== 3 || afterTab.focused !== 3 ||
        Math.abs(afterTab.left - selected.left) > 1) problems.push('Tab must enter Elite without scrolling back after ArrowRight');
    await viewport(768);
    await settled(100);
    if (await evaluate("document.querySelector('.pkcards .pkcard a').tabIndex") !== 0) {
      problems.push('Desktop must restore Basic card links to the tab order');
    }
    await viewport(390);
    await settled();
    const resized = await evaluate(state);
    if (resized.pressed.length !== 1 || resized.pressed[0] !== resized.visible) {
      problems.push('The pressed plan must match the visible card after crossing 700px');
    }
    return problems;
  });
  await viewport(768);
  await check(maintenance + '?fluid=resize', 768, async () => {
    await viewport(390);
    await settled();
    const resized = await evaluate(state);
    return String(resized.pressed) === '1' && resized.visible === 1 ? [] : ['Entering the phone layout must reveal and select Plus'];
  });
  await check(maintenance + '?fluid=fallback', 390, async () => evaluate(`(() => {
    // Disable the enhancement as an engine without selector() or overflow: clip would.
    function removeStickyEnhancement(rules) {
      for (let i = rules.cssRules.length - 1; i >= 0; i--) {
        const rule = rules.cssRules[i];
        if (rule instanceof CSSSupportsRule && rule.conditionText.includes('overflow:') &&
            rule.conditionText.includes('selector(')) rules.deleteRule(i);
        else if (rule.cssRules) removeStickyEnhancement(rule);
      }
    }
    for (const sheet of document.styleSheets) removeStickyEnhancement(sheet);
    const bar = document.querySelector('.pktabs');
    const row = document.querySelector('.pkdeck .pkcards');
    bar.querySelector('button:last-child').click();
    const position = getComputedStyle(bar).position;
    const pageWidth = document.documentElement.scrollWidth;
    return position === 'static' && row.scrollWidth > row.clientWidth && pageWidth <= innerWidth &&
      bar.querySelector('button:last-child').getAttribute('aria-pressed') === 'true' ? [] :
      ['Unsupported sticky features must leave an in-flow, usable plan bar (position ' + position + ', page ' + pageWidth + 'px)'];
  })()`));
  await motion('no-preference');
  for (const fallback of [false, true]) {
    await check(maintenance + '?fluid=snap-' + fallback, 390, async () => {
      if (fallback) await evaluate("window.addEventListener('scrollend', e => e.stopImmediatePropagation(), true)");
      await evaluate("document.querySelector('.pktabs button:last-child').click()");
      await settled();
      const tapped = await evaluate(state);
      // Move the real horizontal scrollport and let the browser snap to a card.
      await evaluate("document.querySelector('.pkdeck .pkcards').scrollTo({left: 100, behavior: 'smooth'})");
      await settled();
      const snapped = await evaluate(state);
      const problems = [];
      if (String(tapped.pressed) !== '3' || tapped.visible !== 3) problems.push('Tapping Elite must select and reveal Elite');
      if (String(snapped.pressed) !== '0' || snapped.visible !== 0) problems.push('Pressed plan must settle with scroll snap');
      return problems;
    });
  }

  await motion('reduce');
  for (const width of [360, 390]) {
    await viewport(width);
    for (const noScript of [false, true]) {
      if (noScript) await send('Emulation.setScriptExecutionDisabled', { value: true });
      await check(maintenance + '?fluid=sticky-' + noScript, width, async () => {
        await evaluate(`(async () => {
          await document.fonts.ready;
          const link = document.querySelector('.cmpduo a');
          window.scrollBy(0, link.getBoundingClientRect().top - 90);
          const before = document.querySelector('#built-elsewhere h2');
          before.tabIndex = -1;
          before.focus({ preventScroll: true });
        })()`);
        await key('Tab', 9);
        return evaluate(`(() => {
          const header = document.querySelector('.site-head').getBoundingClientRect();
          const tableHead = document.querySelector('.cmpduo thead').getBoundingClientRect();
          const link = document.querySelector('.cmpduo a');
          const problems = [];
          if (Math.abs(tableHead.top - header.bottom) > 0.5) problems.push('Sticky comparison head must meet the site header');
          if (document.activeElement !== link || link.getBoundingClientRect().top < Math.max(tableHead.bottom, header.bottom)) {
            problems.push('Focused comparison link is hidden under the sticky headers');
          }
          return problems;
        })()`);
      });
      if (noScript) await send('Emulation.setScriptExecutionDisabled', { value: false });
    }
  }

  // 2026-12-25 (landing page design, fresh review). "Not refunded" and the order button show on the first screen, in that order, and the order
  // card says it too. Computers: the order card follows and never fades out, it rests clear of the chat button, and that button steps aside while
  // the card rides past and then comes back. Each rule also runs once on a page broken on purpose ("expected"): if the rule no longer sees the fault, the check fails.
  const lp = '/landing-page-design/';
  const sized = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const termsFirst = (breakIt = '') => `(async () => {
    await document.fonts.ready; ${breakIt}
    const box = (el) => el && el.offsetHeight ? el.getBoundingClientRect() : null, problems = [];
    for (const [where, name] of [['.la-hero', 'first screen'], ['#order', 'order card']]) {
      const note = box([...document.querySelectorAll(where + ' .la-full')].find((el) => el.textContent.includes('It is not refunded.')));
      const button = box(document.querySelector(where + ' a[href^="/packages/?plan=build:landing"]'));
      if (!note || !button || note.bottom > button.top) problems.push('"It is not refunded." must show above the order button: ' + name);
      if (where === '.la-hero' && (!button || button.bottom > innerHeight)) problems.push('The order button must show on the first screen');
    }
    return problems;
  })()`;
  const cardAndChat = (breakIt = '') => `(async () => {
    await document.fonts.ready; ${breakIt}
    const card = document.querySelector('#order'), chat = document.querySelector('.chatfab'), problems = new Set();
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const touch = () => { const c = card.getBoundingClientRect(), f = chat.getBoundingClientRect(); return c.left < f.right && c.right > f.left && c.top < f.bottom && c.bottom > f.top; };
    const look = () => {
      if (getComputedStyle(card).opacity !== '1') problems.add('The order card must never fade out');
      if (touch() && getComputedStyle(chat).opacity !== '0') problems.add('The chat button must step aside while the order card passes it');
    };
    for (let y = 0; y <= 900; y += 150) { scrollTo({ top: y, behavior: 'instant' }); await wait(60); look(); }
    scrollTo({ top: document.querySelector('#how').offsetTop + card.closest('.la-shop').offsetTop, behavior: 'instant' }); await wait(350); look(); /* the page looks again every 250 ms */
    const rest = card.getBoundingClientRect();
    if (touch() || rest.bottom > innerHeight) problems.add('The order card must rest inside the window and clear of the chat button');
    if (!rest.height || rest.top < 0) problems.add('The order card must follow the reader');
    if (!touch() && (chat.classList.contains('la-away') || getComputedStyle(chat).opacity !== '1')) problems.add('The chat button must come back once the card rests');
    return [...problems];
  })()`;
  for (const [width, height] of [[360, 740], [1280, 900], [1366, 650]]) { await sized(width, height); await check(lp + '?fluid=terms', width, termsFirst()); }
  await sized(360, 740);
  await check(lp + '?fluid=terms-bad-first', 360, termsFirst("document.querySelector('.la-hero .la-acts').after(document.querySelector('.la-hero .la-full')); document.querySelector('.la-hero .la-full').style.gridArea = 'a2';"), { expected: 'must show above the order button: first screen' });
  await check(lp + '?fluid=terms-bad-card', 360, termsFirst("document.querySelector('#order .la-full').remove();"), { expected: 'must show above the order button: order card' });
  await check(lp + '?fluid=terms-bad-low', 360, termsFirst("document.querySelector('.la-hero h1').style.paddingBottom = '700px';"), { expected: 'must show on the first screen' });
  for (const [width, height] of [[1024, 768], [1280, 620], [1280, 720], [1280, 800], [1280, 834], [1280, 894], [1280, 970], [1366, 768], [1440, 730], [1440, 760], [1440, 810], [1440, 900], [1920, 1080]]) { await sized(width, height); await check(lp + '?fluid=card-' + height, width, cardAndChat()); }
  await sized(1280, 800);
  const breakWith = (css) => `{ const s = document.createElement('style'); s.textContent = ${JSON.stringify(css)}; document.head.append(s); }`;
  for (const [css, expected] of [['.la-card{opacity:0!important}', 'must never fade out'], ['.chatfab{opacity:1!important}', 'must step aside'], ['.la-card{padding-bottom:500px!important}', 'must rest inside the window'],
    ['.chatfab{opacity:0!important}', 'must come back'], ['.la-card{position:relative!important;top:auto!important}', 'must follow the reader'], ['.la-card{display:none!important}', 'must follow the reader']]) {
    await check(lp + '?fluid=card-bad', 1280, cardAndChat(breakWith(css)), { expected });
  }
  // The parts that fold away are checked open too (sideways scrolling, clipped text, columns).
  const openAll = (width, breakIt = '', options) => check(lp + '?fluid=open' + (breakIt && '-bad'), width, async () => {
      const shut = await evaluate("(() => { " + breakIt + " const all = [...document.querySelectorAll('.la-read details')]; const n = all.filter((d) => d.querySelector('summary h3')).length; all.forEach((d) => { d.open = true; }); return n === all.length && n > 4; })()");
      return [...(shut ? [] : ['Every fold must have a real heading in its summary']), ...await evaluate(layout)];
    }, options);
  for (const width of widths) { await viewport(width); await openAll(width); }
  await openAll(1920, "document.querySelector('.la-read summary h3').replaceWith('No heading');", { expected: 'Every fold must have a real heading' });

  // Text enlarged to 200% (the root font size doubled), folds open: no words, price or fold button may run out of the window or out of their own box, and
  // a price stays on one line. Only inside <main>: the menu bar on top is the same on every page. The bad examples take the wrap and the measured boxes away.
  const bigText = (breakIt = '') => `(async () => {
    await document.fonts.ready; document.documentElement.style.fontSize = '200%'; ${breakIt}
    document.querySelectorAll('.la-read details').forEach((d) => { d.open = true; }); document.querySelector('#la-bar').classList.add('on');
    await new Promise((done) => setTimeout(done, 150));
    const problems = new Set(), wide = document.documentElement.clientWidth;
    for (const el of document.querySelectorAll('main *')) {
      const button = el.matches('summary i'), words = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!el.offsetHeight || !button && (!words || el.closest('[aria-hidden=true],.la-stage,thead'))) continue;
      const range = document.createRange(); range.selectNodeContents(el);
      const rects = button ? [el.getBoundingClientRect()] : [...range.getClientRects()], box = el.closest('.la-fold,.la-card,.la-sec,.la-endp,.la-bar,.rcard');
      const edge = box ? Math.min(wide, box.getBoundingClientRect().right) : wide;
      if (rects.some((r) => r.right > edge + 1 || r.left < -1)) problems.add('Enlarged text runs out of its box: ' + (el.textContent.trim().slice(0, 40) || 'fold button'));
      if (el.closest('.la-price,.la-bigp') && new Set(rects.map((r) => Math.round(r.top))).size > 1) problems.add('Enlarged price breaks over two lines');
    }
    return [...problems];
  })()`;
  for (const width of [320, 360, 768, 1000, 1280]) { await sized(width, 800); await check(lp + '?fluid=text-200', width, bigText()); }
  for (const [width, css, expected] of [[320, '.la-card-p{flex-wrap:nowrap!important}.la-card .la-price{font-size:46px!important;white-space:nowrap}', 'Enlarged text runs out'], [768, '.la-sec{container-type:normal!important}', 'Enlarged text runs out'], [320, '.la-bigp{font-size:3.5rem!important}', 'Enlarged price breaks']]) {
    await sized(width, 800); await check(lp + '?fluid=text-200-bad', width, bigText(breakWith(css)), { expected });
  }

  // The order step on /packages/ says next to its pay button that a website build is not refunded: for all four builds, with the pay button on or off
  // (it is off on a preview), without opening anything, and also with text enlarged to 200% (decided 2026-12-25).
  const paidInFull = (breakIt = '', size = '100%') => `(async () => {
    await document.fonts.ready; ${breakIt}
    document.documentElement.style.fontSize = '${size}';
    const problems = new Set(), box = document.querySelector('#planpicker .pksum'), pay = box.querySelector('[data-sum="pay"]');
    for (const id of ['landing', 'starter', 'business', 'growth']) for (const on of [true, false]) {
      document.documentElement.classList.toggle('payon', on);
      document.querySelector('#planpicker [data-pick-set="build"] [data-id="' + id + '"]').click();
      const line = [...box.querySelectorAll('p')].find((p) => p.textContent.trim() === 'Website builds are paid in full and are not refunded.');
      const r = line?.getBoundingClientRect(), b = pay.getBoundingClientRect(), edge = box.getBoundingClientRect(), css = line && getComputedStyle(line);
      const seen = r && line.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.left >= edge.left && r.right <= Math.min(edge.right, innerWidth) && line.scrollWidth <= line.clientWidth + 1 && parseFloat(css.fontSize) >= 13;
      if (!seen || pay.dataset.pay !== id || pay.nextElementSibling !== line || on && !(b.height && r.top >= b.bottom && r.top - b.bottom <= 40)) problems.add('"Not refunded" must stand right under the pay button: ' + id);
    }
    return [...problems];
  })()`;
  for (const [width, size] of [[360, '100%'], [360, '200%'], [1280, '100%']]) { await sized(width, 800); await check('/packages/?fluid=paid-in-full', width, paidInFull('', size)); }
  for (const bad of [breakWith('.pkfull{display:none!important}'), "{ const line = document.querySelector('.pkfull'); line.closest('.pksum').append(line); }"]) {
    await check('/packages/?fluid=paid-in-full-bad', 1280, paidInFull(bad), { expected: 'must stand right under the pay button' });
  }

  // On a 360px phone nothing in the order step reaches past the right edge of the screen (2026-12-25): every box, word and button, for all websites with
  // every plan they allow, monthly and yearly, in RM and in USD, with the pay button on. The page itself cannot scroll sideways, so its width would not
  // show it. The bad example brings back the old column with the promise pill on one line.
  const orderFits = (breakIt = '') => `(async () => {
    await document.fonts.ready; ${breakIt}
    document.documentElement.classList.add('payon');
    const box = document.querySelector('#planpicker'), edge = document.documentElement.clientWidth, problems = new Map(), seen = new Set();
    const measure = (order) => {
      for (const el of [box, ...box.querySelectorAll('*')]) {
        if (!el.checkVisibility({ visibilityProperty: true })) continue;
        const words = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).flatMap((n) => { const range = document.createRange(); range.selectNodeContents(n); return [...range.getClientRects()]; });
        const right = Math.max(...[...el.getClientRects(), ...words].map((r) => r.right));
        if (right > edge + 0.5) { const name = el.localName + (el.classList.length ? '.' + [...el.classList].join('.') : ''); if (!problems.has(name)) problems.set(name, Math.round(right) + 'px of ' + edge + ' with ' + order); }
      }
    };
    for (const cur of ['USD', 'RM']) for (const bill of ['year', 'month']) {
      document.querySelector('[data-pk-cur] [data-c="' + cur + '"]').click(); box.querySelector('[data-pk-bill] [data-b="' + bill + '"]').click();
      for (const site of box.querySelectorAll('[data-pick-set="build"] button')) {
        site.click();
        for (const plan of box.querySelectorAll('[data-pick-set="care"] button:not(.off)')) {
          plan.click();
          const order = [site.dataset.id, plan.querySelector('b').textContent, bill, cur].join(', ');
          if (site.getAttribute('aria-pressed') === 'true' && plan.getAttribute('aria-pressed') === 'true') seen.add(order);
          measure(order);
        }
      }
    }
    const all = [...problems].map(([name, where]) => name + ' ' + where);
    return [...(seen.size === 48 ? [] : ['The 360px check of the order step must see all 48 orders, not ' + seen.size]),
      ...(all.length ? ['The order step reaches past the right edge of the screen (' + all.length + ' parts): ' + all.slice(0, 4).join('; ')] : [])];
  })()`;
  await sized(360, 740);
  await check('/packages/?fluid=order-fits', 360, orderFits());
  await check('/packages/?fluid=order-fits-bad', 360, orderFits(breakWith('.pkbuilder{grid-template-columns:1fr!important}.pkbuilder .pkmbchip{white-space:nowrap!important}')), { expected: 'reaches past the right edge of the screen' });

  // The order step keeps the visitor's choice in the page address (GPT review round 1, 2026-12-25): choose, leave and come back to that address,
  // and the same website, plan and monthly or yearly show again. Nothing new goes into the browser's storage. The bad example comes back without the address.
  const planShown = `(() => { const box = document.querySelector('#planpicker'), t = (k) => box.querySelector('[data-sum="' + k + '"]').textContent.trim();
    return [t('bn'), t('bp'), t('cn'), t('cp'), box.querySelector('[data-pk-bill] [aria-pressed=true]').dataset.b].join(' | '); })()`;
  const choosePlan = (clicks) => `(async () => {
    await document.fonts.ready; const stored = localStorage.length + sessionStorage.length;
    for (const s of ${JSON.stringify(clicks)}) document.querySelector('#planpicker ' + s).click();
    return { search: location.search, shown: ${planShown}, stored: localStorage.length + sessionStorage.length - stored };
  })()`;
  const planCases = [
    [['[data-pick-set="build"] [data-id="landing"]'], 'plan=build:landing&', ['XpertForge Landing page | ', ' | No SEO plan | ', '0 | month']],
    [['[data-pick-set="build"] [data-id="landing"]', '[data-pick-set="care"] [data-i="0"]'], 'plan=build:landing,care:0&', ['XpertForge Landing page | ', ' | XpertRank Basic', ' | month']],
    [['[data-pick-set="build"] [data-id="growth"]', '[data-pick-set="care"] [data-i="2"]', '[data-pk-bill] [data-b="year"]'], 'plan=build:2,care:2,bill:year&', ['XpertForge Growth | ', ' | XpertRank Pro', ' | year']],
    [['[data-pick-set="build"] [data-id="starter"]'], 'plan=build:0&', ['XpertForge Starter | ', ' | XpertRank Basic', ' | month']],
    [['[data-pick-set="build"] [data-id="starter"]', '[data-pick-set="build"] [data-id="growth"]'], 'plan=build:2&', ['XpertForge Growth | ', ' | XpertRank Plus', ' | month']],
    [['[data-pick-set="build"] [data-id="starter"]', '[data-pick-set="care"] [data-i="-1"]'], 'plan=build:0,care:none&', ['XpertForge Starter | ', ' | No SEO plan | ', '0 | month']],
  ];
  await sized(1280, 800);
  let firstPlan;
  for (const [n, [clicks, address, needs]] of planCases.entries()) {
    let left;
    await check('/packages/?fluid=keep-' + n, 1280, async () => {
      left = await evaluate(choosePlan(clicks));
      firstPlan ??= left;
      return [...(left.search.includes(address) && needs.every((part) => left.shown.includes(part)) ? [] : ['The order step must write the choice into the page address: ' + left.search + ' for ' + left.shown]),
        ...(left.stored ? ['The order step must not save anything in the browser storage'] : [])];
    });
    if (left) await check('/packages/' + left.search.replace('fluid=keep', 'fluid=back') + '#plan', 1280, async () => {
      const back = await evaluate(planShown);
      return back === left.shown ? [] : ['Coming back to the order step must show the same choice: ' + left.shown + ' became ' + back];
    });
  }
  if (firstPlan) await check('/packages/?fluid=back-bad#plan', 1280, async () => {
    const back = await evaluate(planShown);
    return back === firstPlan.shown ? [] : ['Coming back to the order step must show the same choice: ' + firstPlan.shown + ' became ' + back];
  }, { expected: 'must show the same choice' });

  // Back and Forward on /packages/ itself (GPT review round 2, 2026-12-25): choosing, following "Build your plan" and choosing again leaves two addresses
  // of the same page. Each one must show its own order again: the address, the summary and the pay button always name the same website, in RM and in USD.
  // These steps are the browser's own Back, Forward and reload. The bad example takes the page's popstate listener away.
  const jump = async (by) => {
    const { currentIndex, entries } = await send('Page.getNavigationHistory');
    await send('Page.navigateToHistoryEntry', { entryId: entries[currentIndex + by].id });
  };
  const until = async (expression, what, tries = 100) => {
    for (let i = 0; i < tries; i++) {
      if (await evaluate(expression).catch(() => false)) return;
      await new Promise((done) => setTimeout(done, 50));
    }
    throw new Error('Timed out: ' + what);
  };
  const orderNow = `(() => {
    const box = document.querySelector('#planpicker'), q = (s) => box.querySelector(s), pay = q('[data-sum="pay"]'), text = (k) => q('[data-sum="' + k + '"]').textContent.trim();
    const site = q('[data-pick-set="build"] [aria-pressed=true]'), price = site.querySelector(':scope > span').textContent, bill = q('[data-pk-bill] [aria-pressed=true]').dataset.b;
    const agree = text('bn') === site.dataset.name && text('bp') === price && pay.dataset.pay === site.dataset.id && pay.textContent === 'Pay ' + price + ' and start';
    const cur = document.querySelector('[data-pk-cur] [aria-pressed=true]').dataset.c, seo = q('[data-pick-set="care"] [aria-pressed=true]').dataset.i !== '-1';
    if ((q('#promise').getClientRects().length > 0) !== seo) return 'money-back promise ' + (seo ? 'missing' : 'shown') + ' with ' + site.dataset.id + ', ' + text('cn');
    return [site.dataset.id, q('[data-pick-set="care"] [aria-pressed=true] b').textContent, bill, cur, price.startsWith(cur === 'USD' ? 'US$' : 'RM') && window.__sxCur === cur ? 'price in ' + cur : 'price ' + price, agree ? 'agree' : 'summary ' + text('bn') + ' ' + text('bp') + ', button ' + pay.dataset.pay + ' ' + pay.textContent].join(' | ');
  })()`;
  // Runs before the page's own scripts, on every page opened until the returned function is called.
  const beforeScripts = async (source) => {
    const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source });
    return () => send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  };
  // A click by the visitor, not by a script. It matters once the browser's history is full (50 pages, long before this point of a full run): to make
  // room, Chrome first drops an address of the page that was left without any click by the visitor, so a scripted click lost the one that Back must reach.
  const press = async (selector) => {
    const { exceptionDetails } = await send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(selector)}).click()`, userGesture: true });
    if (exceptionDetails) throw new Error('Could not click ' + selector);
  };
  const card = 'a[data-pick="build:landing"]', planLink = '[data-pk-planlink]', site = (id) => '#planpicker [data-pick-set="build"] [data-id="' + id + '"]';
  const plan = (i) => '#planpicker [data-pick-set="care"] [data-i="' + i + '"]', inCur = (c) => '[data-pk-cur] [data-c="' + c + '"]', billed = (b) => '#planpicker [data-pk-bill] [data-b="' + b + '"]';
  // Each step: what the visitor does (a click, or a number of steps back or forward), the ?plan= that must follow, and what the order step must show.
  const orderWalk = (steps) => async () => {
    const problems = new Set();
    let shownCur = 'RM';
    for (const [n, [action, address, shows]] of steps.entries()) {
      if (action === 'reload') { await evaluate('window.beforeReload = true'); await send('Page.reload'); await until("!window.beforeReload && document.readyState === 'complete'", 'the reload'); }
      else if (typeof action === 'number') await jump(action);
      else await press(action);
      shownCur = /data-c="(\w+)"/.exec(action)?.[1] ?? shownCur;
      await until(`new URLSearchParams(location.search).get('plan') === ${JSON.stringify(address)}`, 'step ' + (n + 1) + ' must lead to ?plan=' + address);
      await settled(60);
      const now = await evaluate(orderNow), wanted = shows + ' | ' + shownCur + ' | price in ' + shownCur + ' | agree';
      if (now !== wanted) problems.add('Back and Forward must show the order of that address: step ' + (n + 1) + ', ?plan=' + address + ' shows ' + now + ', not ' + wanted);
    }
    return [...problems];
  };
  const walkFrom = (cur) => [
    [inCur(cur), null, 'business | XpertRank Plus | month'], [card, 'build:landing', 'landing | No SEO plan | month'], [planLink, 'build:landing', 'landing | No SEO plan | month'],
    [site('business'), 'build:1', 'business | XpertRank Plus | month'], [-1, 'build:landing', 'landing | No SEO plan | month'], [1, 'build:1', 'business | XpertRank Plus | month'],
  ];
  const otherCur = (cur) => (cur === 'RM' ? 'USD' : 'RM');
  const walks = (cur) => [
    // the order GPT found, then a third address (yearly), Back twice, Forward twice, a reload, and a change of currency before Back
    [...walkFrom(cur), ['a[href="#prices"]', 'build:1', 'business | XpertRank Plus | month'],
      [site('growth'), 'build:2', 'growth | XpertRank Plus | month'], [plan(2), 'build:2,care:2', 'growth | XpertRank Pro | month'], [billed('year'), 'build:2,care:2,bill:year', 'growth | XpertRank Pro | year'],
      [-1, 'build:1', 'business | XpertRank Plus | month'], [-1, 'build:landing', 'landing | No SEO plan | month'], [2, 'build:2,care:2,bill:year', 'growth | XpertRank Pro | year'],
      ['reload', 'build:2,care:2,bill:year', 'growth | XpertRank Pro | year'], [-2, 'build:landing', 'landing | No SEO plan | month'], [1, 'build:1', 'business | XpertRank Plus | month'],
      [inCur(otherCur(cur)), 'build:1', 'business | XpertRank Plus | month'], [-1, 'build:landing', 'landing | No SEO plan | month'], [2, 'build:2,care:2,bill:year', 'growth | XpertRank Pro | year']],
    // back to an address without a choice: the normal start
    [[inCur(cur), null, 'business | XpertRank Plus | month'], [planLink, null, 'business | XpertRank Plus | month'], [site('landing'), 'build:landing', 'landing | No SEO plan | month'], [billed('year'), 'build:landing,bill:year', 'landing | No SEO plan | year'],
      [-1, null, 'business | XpertRank Plus | month'], [1, 'build:landing,bill:year', 'landing | No SEO plan | year']],
  ];
  for (const cur of ['USD', 'RM']) for (const [n, steps] of walks(cur).entries()) await check('/packages/?fluid=back-forward-' + cur + n, 1280, orderWalk(steps));
  const deafToBack = await beforeScripts("addEventListener('popstate', (e) => e.stopImmediatePropagation());");
  await check('/packages/?fluid=back-forward-bad', 1280, orderWalk(walkFrom('RM')), { expected: 'Back and Forward must show the order of that address' });
  await deafToBack();

  // Leaving the page and coming back does not turn the website's usual SEO plan into the visitor's own choice, and it does not forget a real choice
  // (GPT review round 2, 2026-12-25). Each case leaves through "Get a quote" and comes back twice: with the browser's Back, and by loading the address
  // again. The bad example writes the usual plan into the address, as a plan the visitor chose.
  const leaveAndReturn = (steps, address, after, { spoil } = {}) => async () => {
    const problems = new Set();
    await until("document.querySelector('#planpicker [data-sum=bn]').textContent", 'the order step');
    for (const how of ['Back', 'Back, then a reload']) {
      if (how === 'Back') for (const step of steps) await press(step);
      const left = await evaluate("new URLSearchParams(location.search).get('plan')");
      if (!spoil && left !== address) problems.add('Only a plan the visitor chose may stand in the address: ?plan=' + left + ', not ' + address);
      if (spoil) await evaluate("history.replaceState(null, '', location.pathname + '?plan=" + spoil + "')");
      const before = await evaluate(orderNow);
      await press('.pkquote a[href="/contact/"]');
      await until("location.pathname === '/contact/' && document.readyState === 'complete'", 'the contact page');
      await jump(-1);
      await until("location.pathname === '/packages/' && document.readyState === 'complete' && document.querySelector('#planpicker [data-sum=bn]').textContent", 'the order step after Back');
      if (how !== 'Back') { await evaluate('window.beforeReload = true'); await send('Page.reload'); await until("!window.beforeReload && document.readyState === 'complete'", 'the reload'); }
      await settled(60);
      const back = await evaluate(orderNow);
      if (back !== before) problems.add('Coming back must show the same order: ' + before + ' became ' + back);
      for (const [selector, shows] of after) {
        await press(selector);
        const now = await evaluate(orderNow);
        if (!now.startsWith(shows + ' | ') || !now.endsWith('| agree')) problems.add('An automatic SEO plan must stay automatic, and a chosen one must stay chosen (' + how + '): ' + now + ', not ' + shows);
      }
      if (how === 'Back') for (const step of steps) await press(step);
    }
    return [...problems];
  };
  for (const cur of ['USD', 'RM']) {
    // GPT's sequence: Starter, no click on a plan
    await check('/packages/?fluid=usual-plan-' + cur + '#plan', 1280, leaveAndReturn([inCur(cur), site('starter')], 'build:0', [[site('landing'), 'landing | No SEO plan | month'], [site('growth'), 'growth | XpertRank Plus | month']]));
    // the opposite: a real click on Basic, then the landing page
    await check('/packages/?fluid=own-plan-' + cur + '#plan', 1280, leaveAndReturn([inCur(cur), site('starter'), plan(0)], 'build:0,care:0', [[site('landing'), 'landing | XpertRank Basic | month'], [site('growth'), 'growth | XpertRank Basic | month']]));
    await check('/packages/?fluid=own-none-' + cur + '#plan', 1280, leaveAndReturn([inCur(cur), site('starter'), plan(-1)], 'build:0,care:none', [[site('growth'), 'growth | No SEO plan | month'], [site('landing'), 'landing | No SEO plan | month']]));
  }
  await check('/packages/?fluid=usual-plan-bad#plan', 1280, leaveAndReturn([site('starter')], 'build:0', [[site('landing'), 'landing | No SEO plan | month']], { spoil: 'build:0,care:0' }), { expected: 'An automatic SEO plan must stay automatic' });

  // The money-back promise in the summary is about XpertRank: it shows with every XpertRank plan and is gone with "No SEO plan" (decided 2026-12-25), for all
  // four websites, after a click and when the page opens at that address (orderNow above looks at it after every Back, Forward and reload). "Gone" counts for
  // everyone: nothing drawn, nothing for a screen reader, nothing for the Tab key. The bad examples ignore the hidden mark, and hide it for the eye only.
  const sealProblems = async (order) => {
    const { result } = await send('Runtime.evaluate', { expression: "document.querySelector('#planpicker #promise')" });
    const read = (await send('Accessibility.queryAXTree', { objectId: result.objectId })).nodes.some((node) => !node.ignored);
    const { seo, drawn, focus } = await evaluate(`(() => { const box = document.querySelector('#planpicker'), seal = box.querySelector('#promise');
      return { seo: box.querySelector('[data-pick-set="care"] [aria-pressed=true]').dataset.i !== '-1', drawn: seal.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && seal.offsetHeight > 40,
        focus: [seal, ...seal.querySelectorAll('*')].some((el) => { el.focus(); return document.activeElement === el; }) }; })()`);
    if (seo ? drawn && read : !drawn && !read && !focus) return [];
    return ['The money-back promise must show with an XpertRank plan and be gone without one: ' + order + ', ' + (drawn ? 'drawn' : 'not drawn') + ', ' + (read ? 'read out' : 'not read out')];
  };
  const sealAfterClicks = (breakIt = '') => async () => {
    await evaluate(`(async () => { await document.fonts.ready; ${breakIt} })()`);
    const problems = [];
    let orders = 0;
    for (const [id, biggest] of [['landing', 0], ['starter', 0], ['business', 1], ['growth', 3]]) {
      await press(site(id));
      for (let i = -1; i <= biggest; i++) { await press(plan(i)); orders++; problems.push(...await sealProblems(id + ' with plan ' + i)); }
    }
    return [...(orders === 12 ? [] : ['All 12 orders must be looked at, not ' + orders]), ...problems.slice(0, 3)];
  };
  for (const [w, h] of [[360, 740], [1280, 800]]) { await sized(w, h); await check('/packages/?fluid=seal', w, sealAfterClicks()); }
  await check('/packages/?fluid=seal-bad', 1280, sealAfterClicks(breakWith('.pkmb[hidden]{display:flex!important}')), { expected: 'be gone without one' });
  await check('/packages/?fluid=seal-bad-eye-only', 1280, sealAfterClicks(breakWith('.pkmb[hidden]{display:flex!important;opacity:0}')), { expected: 'be gone without one' });
  for (const [address, order] of [['', 'no choice'], ['&plan=build:landing', 'the landing page'], ['&plan=build:landing,care:0', 'the landing page with Basic'], ['&plan=build:0', 'Starter'], ['&plan=build:0,care:none', 'Starter, none'],
    ['&plan=build:1,care:none', 'Business, none'], ['&plan=build:2', 'Growth'], ['&plan=build:2,care:none,bill:year', 'Growth, none, yearly']]) await check('/packages/?fluid=seal-open' + address + '#plan', 1280, () => sealProblems('opened with ' + order));

  // The 3D shield in the promise still appears when its file arrived while the promise was hidden (a plan, then "No SEO plan", then a plan again). The bad
  // example keeps its box without a size, so the shield stays empty.
  const shieldAfterHiding = (breakIt = '') => async () => {
    await evaluate(`(async () => { await document.fonts.ready; ${breakIt}
      window.__pm3dThree = new Promise((done) => { window.fileArrives = () => { const s = document.createElement('script'); s.src = '/vendor/three-r128.min.js'; s.onload = () => done(window.THREE); document.head.append(s); }; }); })()`);
    const toSeal = "document.querySelector('#promise').scrollIntoView({ block: 'end', behavior: 'instant' })";
    await press(site('landing')); await press(plan(0)); await evaluate(toSeal); await settled(400);
    await press(plan(-1)); await settled(100); await evaluate('fileArrives()');
    await until("document.querySelector('#promise canvas')", 'the 3D shield');
    await press(plan(0)); await evaluate(toSeal);
    return await until("(() => { const c = document.querySelector('#promise canvas'); return c.width >= 100 && c.height >= 100; })()", 'its size').then(() => [], () => ['The 3D shield must appear when the money-back promise shows again']);
  };
  if (await evaluate("!!document.createElement('canvas').getContext('webgl')")) {
    await check('/packages/?fluid=shield', 1280, shieldAfterHiding());
    await check('/packages/?fluid=shield-bad', 1280, shieldAfterHiding("Object.defineProperty(document.querySelector('#promise .pm3d'), 'clientWidth', { get: () => 0 });"), { expected: '3D shield must appear' });
  } else console.log('NOTE: no WebGL in this browser, so the 3D shield was not looked at.');

  // The pill "Backed by our money-back promise" beside the plans always leads to the promise: in the summary, or with "No SEO plan" to the same promise and
  // its terms under the XpertRank cards. The order and the address stay as they were. The bad example leaves those cards closed.
  const pillLeads = (breakIt = '') => async () => {
    await evaluate(`(async () => { await document.fonts.ready; ${breakIt} })()`);
    const problems = [];
    const inView = (selector) => `(() => { const el = document.querySelector('${selector}'), r = el.getBoundingClientRect(), head = document.querySelector('header').offsetHeight;
      return el.checkVisibility() && el.classList.contains('glow') && r.top >= head && r.bottom <= innerHeight; })()`;
    for (const id of ['landing', 'growth']) for (const [i, target] of [[-1, '#money-back'], [0, '#promise'], [-1, '#money-back']]) {
      await press(site(id)); await press(plan(i));
      const before = await evaluate(`location.href + ' ' + ${orderNow}`);
      await press('#planpicker .pkmbchip');
      await until(inView(target), 'x').catch(() => problems.push('The money-back pill must lead to the promise on the screen: ' + id + ' with plan ' + i + ', ' + target));
      const after = await evaluate(`location.href + ' ' + ${orderNow}`);
      if (after !== before) problems.push('The money-back pill must not change the order: ' + before + ' became ' + after);
    }
    return problems.slice(0, 2);
  };
  for (const [w, h] of [[360, 740], [1280, 800]]) { await sized(w, h); await check('/packages/?fluid=pill#plan', w, pillLeads()); }
  await check('/packages/?fluid=pill-bad#plan', 1280, pillLeads("document.querySelector('[data-pk]').showKind = () => {};"), { expected: 'must lead to the promise on the screen' });

  // Keyboard on phones: the slim order bar never covers the control that has the focus (GPT review round 1, 2026-12-25). Tab through every control
  // of the page at two phone sizes. The bad example takes the free room at the bottom away.
  const focusAndBar = (breakIt = '') => async () => {
    await evaluate(`(async () => { await document.fonts.ready; ${breakIt} })()`);
    const problems = new Set();
    let first, count = 0;
    for (; count < 500; count++) {
      await key('Tab', 9);
      const now = await evaluate(`(async () => {
        for (let i = 0; i < 3; i++) await new Promise((done) => requestAnimationFrame(done));
        const el = document.activeElement, bar = document.querySelector('#la-bar');
        if (!el || el === document.body) return { end: true };
        const r = el.getBoundingClientRect(), b = bar.getBoundingClientRect(), on = bar.classList.contains('on') && getComputedStyle(bar).visibility === 'visible' && !bar.contains(el);
        const name = (el.textContent.trim() || el.getAttribute('aria-label') || el.tagName).replace(/\\s+/g, ' ').slice(0, 50);
        return { name, id: name + ' ' + Math.round(r.top + scrollY), hit: on && r.width > 0 && r.bottom > b.top + 1 && r.top < b.bottom - 1 && r.right > b.left + 1 && r.left < b.right - 1 };
      })()`);
      if (now.end || now.id === first) break;
      first ??= now.id;
      if (now.hit) problems.add('The focused control sits behind the order bar: ' + now.name);
    }
    if (count < 40) problems.add('The keyboard walk stopped after ' + count + ' controls');
    return [...problems];
  };
  await motion('reduce');
  for (const [width, height] of [[360, 740], [320, 640]]) { await sized(width, height); await check(lp + '?fluid=focus-bar-' + width, width, focusAndBar()); }
  await sized(360, 740);
  await check(lp + '?fluid=focus-bar-bad', 360, focusAndBar(breakWith('html{scroll-padding-bottom:0!important}')), { expected: 'sits behind the order bar' });

  // Narrow phones and enlarged text (GPT review round 1, 2026-12-25): every button holds its own words, the slim bar's button stays inside the bar, the
  // header stays inside the screen, and at normal text size the whole page (header and footer included) is no wider than the screen.
  // 160px wide stands for a 320px phone zoomed to 200%; '200%' doubles the text size instead. Widths are the room left of this browser's scrollbar.
  const narrow = (size, breakIt = '') => `(async () => {
    await document.fonts.ready; document.documentElement.style.fontSize = '${size}'; ${breakIt}
    const bar = document.querySelector('#la-bar'); bar.classList.add('on'); dispatchEvent(new Event('resize'));
    await new Promise((done) => setTimeout(done, 200));
    const problems = new Set(), wide = document.documentElement.clientWidth;
    for (const el of document.querySelectorAll('.btn, .burger, .la-more, summary')) {
      if (!el.offsetHeight || !el.checkVisibility()) continue;
      const r = el.getBoundingClientRect(), box = el.closest('.la-bar')?.getBoundingClientRect(), name = (el.textContent.trim() || el.getAttribute('aria-label') || '').slice(0, 30);
      if (el.scrollWidth > el.clientWidth + 1) problems.add('A button is narrower than its own words: ' + name + ' (' + el.clientWidth + 'px for ' + el.scrollWidth + 'px)');
      if (box && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) problems.add('The order bar\\'s button runs out of the bar: ' + Math.round(r.right - box.right) + 'px');
    }
    for (const el of document.querySelectorAll('.site-head .wrap > *')) { const r = el.getBoundingClientRect(); if (r.width && (r.right > wide + 0.5 || r.left < -0.5)) problems.add('Wider than the screen: the header (' + (el.className || el.tagName) + ' reaches ' + Math.round(r.right) + 'px of ' + wide + ')'); }
    if ('${size}' === '100%' && wide >= 340 && !document.querySelector('.site-head .wrap > .btn').offsetWidth) problems.add('From 340px up at normal text size the header must keep its button');
    if ('${size}' === '100%' && wide >= 300 && document.documentElement.scrollWidth > wide + 1) problems.add('Wider than the screen: the page (' + document.documentElement.scrollWidth + 'px of ' + wide + ')');
    return [...problems];
  })()`;
  for (const [width, size] of [[160, '100%'], [200, '100%'], [240, '100%'], [320, '100%'], [339, '100%'], [340, '100%'], [360, '100%'], [320, '200%'], [360, '200%'], [768, '200%']]) {
    await sized(width, 640); await check(lp + '?fluid=narrow-' + size.replace('%', ''), width, narrow(size));
  }
  for (const [width, size, css, expected] of [[320, '100%', '.la-bar .btn{white-space:nowrap!important;flex:none!important;width:auto!important;min-width:300px!important}.la-bar.la-nofit{display:flex!important}', "The order bar's button runs out of the bar"], [320, '200%', '.la-bar.la-nofit{display:flex!important}', 'A button is narrower than its own words'],
    [320, '100%', '.site-head .wrap>.btn{display:inline-flex!important}.site-head .brand{flex:none!important}', 'Wider than the screen'], [320, '100%', 'footer.foot{min-width:420px}', 'Wider than the screen: the page'], [360, '100%', '.site-head .wrap>.btn{display:none!important}', 'the header must keep its button']]) {
    await sized(width, 640); await check(lp + '?fluid=narrow-bad', width, narrow(size, breakWith(css)), { expected });
  }

  // With JavaScript off, the order address (/packages/#plan, where every order button leads) shows a way to order (GPT review round 1, 2026-12-25).
  const orderNoScript = (breakIt = '') => `(() => { ${breakIt}
    const line = [...document.querySelectorAll('#plan noscript p, #plan p')].find((p) => p.textContent.trim() === 'To order without JavaScript, contact us about your order.');
    const link = line?.querySelector('a[href="/contact/"]'), r = line?.getBoundingClientRect();
    const seen = link && line.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    return seen ? [] : ['The order address must show a way to order without JavaScript'];
  })()`;
  await send('Emulation.setScriptExecutionDisabled', { value: true });
  for (const [width, height] of [[360, 740], [1280, 800]]) { await sized(width, height); await check('/packages/?plan=build:landing&fluid=no-js-' + width + '#plan', width, orderNoScript()); }
  await check('/packages/?plan=build:landing&fluid=no-js-bad#plan', 1280, orderNoScript("document.querySelector('#plan').hidden = true;"), { expected: 'must show a way to order without JavaScript' });
  await send('Emulation.setScriptExecutionDisabled', { value: false });

  // After 31 January 2027 the landing page must not show the launch offer, even when the site was not rebuilt (GPT review round 1, 2026-12-25).
  // Every price and hosting sentence on the page is read, in RM and in USD. The prices come from the order step's own data.
  // The date of this computer decides nothing here (GPT review round 2, 2026-12-25): the browser clock starts at a fixed moment, ten minutes before the end
  // of 31 January 2027 in Malaysia or on 2 February 2027, and what a page must show follows from that moment and from the build. A build from before the
  // cutoff carries both versions of every offer-dependent text (launchBuild) and is read at both moments. A later build has only the after-offer version,
  // so it is read on 2 February.
  const offerOver = Date.parse('2027-02-01T00:00:00+08:00'), lastEvening = Date.parse('2027-01-31T23:50:00+08:00'), afterOffer = Date.parse('2027-02-02T12:00:00+08:00');
  // Every page opened from here on starts at that moment and runs on at normal speed; moveClock() in the page sets it to another moment.
  const startClock = (moment) => beforeScripts(`(() => { const Real = Date, opened = Real.now(); let start = ${moment};
    const now = () => start + Real.now() - opened;
    window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };
    window.moveClock = (to) => { start = to - (Real.now() - opened); }; })();`);
  const builtPage = (file) => fs.readFileSync(path.join(dist, file, 'index.html'), 'utf8');
  const launchBuild = /<main\b[^>]*\bdata-offer-ends=/.test(builtPage('landing-page-design'));
  let offerPrices;
  await check('/packages/?fluid=offer-prices', 1280, async () => {
    offerPrices = await evaluate(`(() => Object.fromEntries(['landing', 'starter', 'business', 'basic'].map((id) => { const b = document.querySelector('#planpicker button[data-id="' + id + '"]');
      return [id, { rm: b.dataset.rm, usd: b.dataset.usd, rmN: b.dataset.rmN, usdN: b.dataset.usdN }]; })))()`);
    return [...(Object.values(offerPrices).every((x) => x.rm && x.usd && x.rmN && x.usdN) ? [] : ['The order step no longer carries both prices of every build']),
      ...(/id="planpicker"[^>]*\bdata-offer-ends=/.test(builtPage('packages')) === launchBuild ? [] : ['The landing page and the order step must be built for the same side of the offer'])];
  });
  const offerWords = (after, cur, breakIt = '') => `(async () => {
    await document.fonts.ready; window.sxCur.set('${cur}', false); ${breakIt}
    const p = ${JSON.stringify(offerPrices)}, main = document.querySelector('main'), problems = new Set(), after = ${after};
    document.querySelectorAll('.la-read details').forEach((d) => { d.open = true; });
    const text = main.innerText.replace(/\\s+/g, ' '), open = (el) => !el.closest('[hidden]');
    if ((Date.now() >= ${offerOver}) !== after) problems.add('The test clock is wrong');
    if (${launchBuild} ? main.dataset.offerEnds !== '2027-01-31' : main.querySelector('[data-la-on], [data-la-off]')) problems.add('The page does not fit the build: both versions until 31 January 2027, one version after it');
    for (const el of main.querySelectorAll('span[data-rm]')) if (open(el) && el.textContent.trim() !== el.dataset['${cur.toLowerCase()}']) problems.add('A price does not show in ${cur}: ' + el.textContent.trim());
    if (!after) {
      for (const el of main.querySelectorAll('[data-la-on]')) if (!open(el)) problems.add('While the offer runs the launch words must show: ' + el.textContent.trim().slice(0, 50));
      for (const el of main.querySelectorAll('[data-la-off]')) if (open(el)) problems.add('While the offer runs the after-offer words must stay hidden: ' + el.textContent.trim().slice(0, 50));
      if (main.querySelectorAll('[data-la-on]').length < 12 || main.querySelectorAll('[data-la-off]').length < 10) problems.add('While the offer runs the page must carry both versions of every offer-dependent text');
      return [...problems];
    }
    for (const el of main.querySelectorAll('[data-la-on]')) if (open(el)) problems.add('After 31 January the page still shows the launch offer: ' + el.textContent.trim().slice(0, 50));
    for (const el of main.querySelectorAll('[data-la-off]')) if (!open(el)) problems.add('After 31 January the after-offer words are missing: ' + el.textContent.trim().slice(0, 50));
    const later = new Set(Object.values(p).flatMap((x) => [x.rmN, x.usdN])), gone = Object.values(p).flatMap((x) => [x.rm, x.usd]).filter((x) => !later.has(x));
    for (const el of main.querySelectorAll('span[data-rm]')) if (open(el) && [el.dataset.rm, el.dataset.usd, el.textContent.trim()].some((x) => gone.includes(x))) problems.add('After 31 January the page still shows the launch offer: the price ' + el.textContent.trim());
    for (const word of [...gone, 'Launch price', 'launch price', 'launch offer', 'first 6 months', 'After the 6 months', 'For orders by', 'no free XpertRank months']) {
      if (text.includes(word + ' ') || text.includes(word + '.') || text.includes(word + ',')) problems.add('After 31 January the page still shows the launch offer: ' + word);
    }
    const priceIn = (where) => [...main.querySelectorAll(where + ' span[data-rm]')].filter(open).map((s) => s.textContent.trim() + ' ' + s.dataset.usd).join(' + ');
    for (const [where, t] of [['.la-a2', p.landing], ['.la-buy .la-price', p.landing], ['#order .la-price', p.landing], ['.la-bigp', p.landing], ['.la-tcost thead', p.landing], ['.la-tfit tr.la-this', p.landing], ['#la-bar .la-price', p.landing], ['.la-rp', p.basic]]) {
      if (![t.rmN, t.usdN].some((shown) => priceIn(where) === shown + ' ' + t.usdN)) problems.add('After 31 January the price in ' + where + ' must be ' + t.rmN + ' (' + t.usdN + '), not ' + priceIn(where));
    }
    for (const need of ['The ads, the domain name and hosting are separate.', 'We charge no monthly fee for the page. Hosting is separate: see the table.', 'Free while you keep a paid XpertRank plan', 'Hosting is free while you keep a paid XpertRank plan. Without one, we hand the page over']) {
      if (!text.includes(need)) problems.add('After 31 January the after-offer words are missing: ' + need);
    }
    return [...problems];
  })()`;
  const inBoth = async (name, after) => { for (const width of [360, 1280]) for (const cur of ['RM', 'USD']) { await sized(width, 800); await check(lp + '?fluid=' + name + '-' + cur, width, offerWords(after, cur)); } };
  if (launchBuild) {
    const runOn = await startClock(lastEvening);
    await inBoth('offer-on', false);
    await check(lp + '?fluid=offer-on-bad', 1280, offerWords(false, 'RM', "document.querySelector('[data-la-off]').hidden = false;"), { expected: 'after-offer words must stay hidden' });
    await runOn();
  }
  const later = await startClock(afterOffer);
  await inBoth('after-offer', true);
  const afterBad = (breakIt, expected) => check(lp + '?fluid=after-offer-bad', 1280, offerWords(true, 'RM', breakIt), { expected });
  // Bad examples made from what the after-offer page itself shows, so they hold on every build.
  await afterBad("document.querySelector('#order .la-card-p').insertAdjacentHTML('afterend', '<p>Launch price until 31 January 2027</p>');", 'still shows the launch offer: Launch price');
  await afterBad("[...document.querySelectorAll('#cost p')].find((p) => p.textContent.startsWith('Hosting is free while you keep a paid XpertRank plan.') && !p.closest('[hidden]')).hidden = true;", 'after-offer words are missing');
  await afterBad("document.querySelector('#la-bar .la-price').innerHTML = '<span data-rm=RM599 data-usd=US$139>RM599</span>';", 'the price');
  if (launchBuild) await afterBad("document.querySelector('#order .la-card-n[data-la-on]').hidden = false;", 'still shows the launch offer');
  await later();

  // A tab that stays open across the end of the offer (GPT review round 2, 2026-12-25). The page is opened in the last minutes of 31 January, Malaysian
  // time, and read; then the offer ends, and every price and hosting sentence is read again, in RM and in USD. Each of the three ways to notice it is
  // tested alone: the tab is shown again, the browser brings the page back, or only the timer fires. Each bad example takes one of them away.
  if (launchBuild) {
    const readBoth = async (after) => [...await evaluate(offerWords(after, 'RM')), ...await evaluate(offerWords(after, 'USD'))];
    // The offer ends about 5 seconds after the page opens. 100 looks take 6 seconds on Windows but only 5 on Linux, so this wait gets more of them.
    const waitFor = (moment) => until('Date.now() > ' + (moment + 200), 'the end of the offer', 300);
    const tab = (state) => evaluate(`(() => { for (const [name, value] of [['visibilityState', '${state}'], ['hidden', ${state === 'hidden'}]]) Object.defineProperty(document, name, { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange')); })()`);
    // These two move the clock while nothing else happens, so the old words must still be there until the page is shown again.
    const jumpAhead = async () => {
      await evaluate('moveClock(' + afterOffer + ')'); await settled(100);
      return await evaluate("document.querySelector('main [data-la-on]').hidden") ? ['The test no longer shows which event makes the page look again'] : [];
    };
    const ways = {
      'tab shown again': [lastEvening, async () => { await tab('hidden'); const early = await jumpAhead(); await tab('visible'); return early; }],
      'page brought back': [lastEvening, async () => { const early = await jumpAhead(); await evaluate("dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))"); return early; }],
      'timer alone': [offerOver - 5000, async () => { await waitFor(offerOver); return []; }],
    };
    const openTab = async (way, { before = '', expected } = {}) => {
      const [moment, end] = ways[way], stop = await startClock(moment), undo = before && await beforeScripts(before);
      await sized(1280, 800);
      await check(lp + '?fluid=open-tab-' + way.replaceAll(' ', '-') + (expected ? '-bad' : ''), 1280, async () => {
        const problems = [...await readBoth(false), ...await end()], left = await readBoth(true);
        return left.length ? [...problems, 'A tab left open across the end of the offer keeps the old offer (' + left.length + ' places): ' + left.slice(0, 3).join('; ')] : problems;
      }, { expected });
      if (undo) await undo();
      await stop();
    };
    for (const way of Object.keys(ways)) await openTab(way);
    const deafTo = (target, name) => target + ".addEventListener('" + name + "', (e) => e.stopImmediatePropagation());";
    const noTimer = '{ const wait = window.setTimeout; window.setTimeout = (f, ms, ...rest) => ms > 2000 ? 0 : wait(f, ms, ...rest); }';
    await openTab('tab shown again', { before: deafTo('document', 'visibilitychange'), expected: 'keeps the old offer' });
    await openTab('page brought back', { before: deafTo('window', 'pageshow'), expected: 'keeps the old offer' });
    await openTab('timer alone', { before: noTimer, expected: 'keeps the old offer' });
    // Long before the end the page still sets a timer, and never one that a browser cannot hold (more than 24 days fires at once).
    const waits = async (breakIt = '') => { const set = await evaluate(breakIt + '; window.waits'); return set.length && set.every((ms) => ms <= 24 * 864e5) ? [] : ['A page opened long before the end must set only timers of up to 24 days: ' + set]; };
    const watchTimers = await beforeScripts('{ const wait = window.setTimeout; window.waits = []; window.setTimeout = (f, ms, ...rest) => { if (ms > 6e4) window.waits.push(ms); return wait(f, ms, ...rest); }; }');
    const early = await startClock(Date.parse('2026-12-25T12:00:00+08:00'));
    await check(lp + '?fluid=open-tab-early', 1280, waits);
    await check(lp + '?fluid=open-tab-early-bad', 1280, () => waits('clearTimeout(setTimeout(() => {}, 38 * 864e5))'), { expected: 'only timers of up to 24 days' });
    await early(); await watchTimers();
  }

  const desktopPages = [maintenance, '/ai-seo-services-malaysia/', '/packages/', '/seo-audit-malaysia/',
    '/seo-packages-malaysia/', '/seo-services-malaysia/'];
  const desktopGeometry = `(async () => {
    await document.fonts.ready;
    const rect = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
    return [...document.querySelectorAll('.pkcards, .pkcard, .cmpsay th, .cmpsay td')].map(rect);
  })()`;
  for (const width of [701, 768, 1280, 1920]) {
    await viewport(width);
    await check(maintenance + '?fluid=desktop', width, `(() => {
      const answer = document.querySelector('.cmpsay td.hot.y b');
      return getComputedStyle(answer, '::before').content === 'none' && getComputedStyle(answer).paddingLeft === '0px' &&
        getComputedStyle(document.querySelector('.pktabs')).display === 'none' ? [] : ['Phone plan and comparison styling leaked into desktop'];
    })()`);
    if (!baselineDist) continue;
    for (const page of desktopPages) {
      let reference;
      servingDist = path.resolve(baselineDist);
      await check(page + '?fluid=baseline', width, async () => {
        reference = await evaluate(desktopGeometry);
        return [];
      });
      servingDist = dist;
      await check(page + '?fluid=desktop-compare', width, async () => {
        const actual = await evaluate(desktopGeometry);
        return JSON.stringify(actual) === JSON.stringify(reference) ? [] : ['Desktop card or comparison table geometry differs from the baseline build'];
      });
    }
  }

  // A short side heading beside a long column (GPT review of #127, all sections since 2026-12-31): both start on the same line, and the heading stays
  // in view under the menu until the section ends. A section that hides its overflow breaks both. Too low a window: the heading scrolls with the page.
  const sideHeadings = pages.filter((page) => /class="?stick\b/.test(fs.readFileSync(path.join(dist, page, page.endsWith('.html') ? '' : 'index.html'), 'utf8')));
  if (!sideHeadings.length) throw new Error('No section with a side heading found.');
  for (const page of sideHeadings) await check(page + '?fluid=side-heading', 1280, async () => {
    const problems = [];
    for (const [width, height] of [[1920, 950], [1366, 633], [1280, 585], [1280, 500]]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      problems.push(...await evaluate(`(async () => {
        await document.fonts.ready;
        const problems = [], menu = document.querySelector('.site-head'), go = (top) => scrollTo({ top, behavior: 'instant' });
        const say = (stick, text) => problems.push('"' + stick.querySelector('h2').textContent.trim() + '" at ${width}x${height}: ' + text);
        for (const stick of document.querySelectorAll('.split > .stick')) {
          const split = stick.parentElement, box = () => stick.getBoundingClientRect(), all = () => split.getBoundingClientRect();
          go(0);
          const start = all().top + scrollY, travel = all().height - box().height;
          if (Math.abs(box().top - all().top) > 1) say(stick, 'the heading and the column beside it must start on the same line (' + Math.round(box().top - all().top) + 'px apart)');
          if (travel < 40) continue; // nothing to stay beside
          go(start); // the top of the section is behind the menu
          if (${height} <= 540) { if (Math.abs(box().top - all().top) > 1) say(stick, 'in a window this low the heading must scroll with the page'); continue; }
          for (const part of [.1, .5, .9]) {
            go(start - menu.getBoundingClientRect().bottom - 28 + travel * part);
            const gap = box().top - menu.getBoundingClientRect().bottom;
            if (gap < 8 || gap > 48) say(stick, 'the heading must stay in view under the menu (' + Math.round(gap) + 'px from it, ' + part * 100 + '% down)');
            if (stick.querySelector('h2').getBoundingClientRect().bottom > innerHeight) say(stick, 'the whole heading must fit in the window (' + part * 100 + '% down)');
          }
          go(start + all().height - menu.getBoundingClientRect().bottom - 60);
          if (box().bottom > all().bottom + 1) say(stick, 'the heading must end with its section');
        }
        return problems;
      })()`));
    }
    return problems;
  });

  // The box beside a guide on low laptop screens (GPT review of #104): every link in it, the button too, must show in full when you tab to it.
  const guides = pages.filter((page) => /class="?baside/.test(fs.readFileSync(path.join(dist, page, page.endsWith('.html') ? '' : 'index.html'), 'utf8')));
  if (!guides.length) throw new Error('No guide with a box beside it found.');
  for (const [width, height] of [[1280, 540], [1280, 600], [1280, 690], [1000, 768], [1280, 768]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    for (const page of guides) await check(page + '?fluid=aside' + width + 'x' + height, width, `(async () => {
      await document.fonts.ready;
      const problems = [], box = document.querySelector('.baside'), frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const links = [...box.querySelectorAll('a')], before = [...document.querySelectorAll('.bbody summary')].at(-1); // the last stop before the box
      if (getComputedStyle(box).position === 'sticky') { // halfway down the guide the box stands still, and so does the chat button
        scrollTo({ top: box.getBoundingClientRect().top + scrollY + 600, behavior: 'instant' }); await frame();
        const b = box.querySelector('.btn').getBoundingClientRect(), c = document.querySelector('.chatfab').getBoundingClientRect();
        if (b.right > c.left && b.bottom > c.top) problems.push('The chat button covers the button beside the guide at ${height} px high');
        // The whole dark box stays clear of the chat button (Suhen 2026-12-27)
        const k = box.querySelector('.bbox.dk').getBoundingClientRect(); if (k.right > c.left && k.bottom > c.top) problems.push('The chat button covers the box beside the guide at ${height} px high');
      }
      // A headline of at most three lines, the price on its own and the button on one line (Suhen 2026-12-27: a whole sentence as the headline "does not look good")
      const lines = (e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size; };
      const head = box.querySelector('.bbox.dk h3'), press = box.querySelector('.bbox.dk .btn');
      if (lines(head) > 3 || head.querySelector('[data-rm]')) problems.push('The box beside the guide needs a short headline, without the price');
      if (lines(press) > 1 || press.scrollWidth > press.clientWidth) problems.push('The button beside the guide must fit on one line');
      for (const link of [before, ...links, ...links.slice().reverse()]) {
        link.focus({ preventScroll: true }); link.scrollIntoView({ block: link === before ? 'start' : 'nearest', behavior: 'instant' }); await frame(); // start at the end of the guide, then the least scrolling, as the Tab key does
        if (link === before) continue;
        const list = link.closest('.toc ol'); // elementFromPoint sees through the soft fade at the end of the list, so a focused link must switch it off
        if (list && link.matches(':focus-visible') && getComputedStyle(list).maskImage !== 'none' && list.scrollHeight > list.clientHeight + 1) problems.push('The list beside the guide fades over the focused link at ${height} px high');
        // both ends of every line of text, near its top and its bottom
        for (const [x, y] of [...link.getClientRects()].flatMap((r) => [r.left + 4, r.right - 4].flatMap((x) => [r.top + r.height * .2, r.bottom - r.height * .2].map((y) => [x, y])))) {
          const top = document.elementFromPoint(x, y);
          if (!link.contains(top)) { problems.push('"' + link.textContent + '" beside the guide is not in full view at ${height} px high'); break; }
        }
      }
      return [...new Set(problems)];
    })()`);
  }
  for (const width of widths) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await motion('reduce');
    for (const page of pages) await check(page, width, layout);
    if (width === 768 || width === 1280) {
      for (const [page, { expected }] of fixtures) await check(page, width, layout, { expected });
    }
    if (width === 768) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
      await check('/', width, '(async () => { await document.fonts.ready; return (' + probeHomeTablet + ')(); })()');
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    }
    // Guide pictures (Suhen 2026-12-22: "the bar is clipping out of the frame"): every shape stays inside its frame.
    for (const page of ['/blog/', '/blog/seo-malaysia-guide/']) await check(page + '?fluid=pictures', width, `(() => {
      const problems = [];
      const frames = [...document.querySelectorAll('.bpic')];
      if (!frames.length) problems.push('No guide pictures found');
      for (const frame of frames) {
        const f = frame.getBoundingClientRect();
        for (const shape of frame.querySelectorAll('svg path, svg rect, svg circle, svg ellipse, svg text')) {
          const r = shape.getBoundingClientRect();
          if (r.left < f.left - .5 || r.right > f.right + .5 || r.top < f.top - .5 || r.bottom > f.bottom + .5) { problems.push('Guide picture "' + frame.dataset.art + '" is cut off by its frame'); break; }
        }
      }
      return problems;
    })()`);
    await motion('no-preference');
    for (const [page, anchors] of Object.entries(legalAnchors)) {
      blockUi = true;
      await check(page, width, '(' + probeLegal + ')(null, ' + (width === 360) + ')', { keyboard: true });
      blockUi = false;
      for (const anchor of anchors) {
        // A distinct query forces a fresh navigation so Chrome resolves the fragment on load.
        await check(page + '?fluid=' + anchor + '#' + anchor, width,
          '(async () => { await document.fonts.ready; await new Promise(resolve => setTimeout(resolve, 700)); return (' + probeLegal + ')(' + JSON.stringify(anchor) + '); })()');
      }
    }
  }
  // Links in guide tables (GPT review of #103): the header, the chat button or the fixed first column must not cover a link you tab to, forwards or backwards.
  const tableLinks = pages.filter((page) => /class="?btable[\s\S]*?<td[^>]*>(?:(?!<\/table>)[\s\S])*?<a /.test(fs.readFileSync(path.join(dist, page, page.endsWith('.html') ? '' : 'index.html'), 'utf8')));
  if (!tableLinks.length) throw new Error('No guide table with links found.');
  await motion('reduce');
  for (const [width, height] of [[360, 740], [360, 760], [360, 780], [600, 760], [640, 760], [700, 760], [768, 900], [1280, 900], [1920, 900]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    for (const page of tableLinks) await check(page + '?fluid=table' + width + 'x' + height, width, `(async () => {
      await document.fonts.ready;
      const problems = [], frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const links = [...document.querySelectorAll('.btable td a')];
      const after = [...document.querySelectorAll('main a[href], main summary, footer a[href]')].find((x) => x.getClientRects().length && !links.includes(x) && links.at(-1).compareDocumentPosition(x) & 4);
      if (!after) problems.push('Nothing to come back from after the tables');
      for (const link of [...links, after, ...links.slice().reverse()]) {
        if (link === after) { link?.focus(); await frame(); continue; }
        link.focus(); await frame();
        for (const r of link.getClientRects()) for (const x of [r.left + 1, r.right - 1]) {
          const top = document.elementFromPoint(x, r.top + r.height / 2);
          if (!link.contains(top) && top !== link.closest('td')) { problems.push('Table link "' + link.textContent + '" is covered at ${height} px high by ' + (top ? top.tagName + '.' + top.className : 'the screen edge')); break; }
        }
      }
      return [...new Set(problems)];
    })()`);
  }
  console.log(`${pages.length} page(s) checked for fluid layout at ${widths.join('/')}px, ${errors} problem(s).`);
  process.exitCode = errors ? 1 : 0;
} finally {
  ws?.close();
  server.closeAllConnections();
  server.close();
  if (proc && proc.exitCode === null) {
    const exited = new Promise((resolve) => proc.once('exit', resolve));
    proc.kill();
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1000))]);
  }
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
}
