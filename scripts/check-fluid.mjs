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
  // From 1 February the lead is shorter and ended with "code up." alone on a line (2026-12-31).
  if (!getComputedStyle(document.querySelector('.hero .lede')).textWrap.includes('balance')) problems.push('Home hero lead must spread its words evenly over its lines');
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
      const allowed = care.tiers[Math.min(index ?? 1, caps[tier.id])];
      const id = allowed?.id || 'none';
      const suffix = (choice ? ',care:' + (index < 0 ? 'none' : index) : '') + (bill ? ',bill:' + bill : '');
      const term = bill || 'month';
      const problems = [];
      if (page !== '/packages/?plan=' + actual.pick + suffix + '#plan') problems.push('Return does not match picker choices');
      if (actual.item !== tier.id || actual.website !== tier.name) problems.push('Expected ' + tier.name);
      if (actual.pay !== tier.id) problems.push('Pay button must select ' + tier.id);
      if (actual.care !== id || actual.plan !== (allowed?.name || 'No SEO plan')) problems.push('Expected SEO choice ' + id);
      if (actual.bill !== term || actual.period !== (allowed ? 'a ' + term : undefined)) problems.push('Expected billing by ' + term);
      if (actual.sent?.item !== tier.id || actual.sent.care !== id || actual.sent.bill !== term) problems.push('Pay sent the wrong selection');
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
    'build:3,care:none,bill:year', 'build:landing,bill:yеar', 'build:2,care:0,bill:<script>']) {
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
          // The other tab must have this page's USD before it can remove it: a value it does not know yet stays saved (2027-01-02, 4 of 18 runs).
          for (let i = 0; i < 60 && await tab.run(`localStorage.getItem('sx-cur')`) !== 'USD'; i++) await new Promise((resolve) => setTimeout(resolve, 50));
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

  // Small repairs of 2026-12-31, one page load each.
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await size(320, 640);
  await check('/?fluid=narrow-menu', 320, `(async () => {
    await document.fonts.ready;
    const edge = Math.round(document.querySelector('.site-head .burger').getBoundingClientRect().right);
    return edge <= innerWidth && document.documentElement.scrollWidth <= innerWidth ? [] : ['The menu button must stand inside the screen (right edge ' + edge + 'px)'];
  })()`);
  for (const page of ['/seo-tools/', '/website-report-dashboard/']) await check(page + '?fluid=narrow-cards', 320, `(async () => {
    await document.fonts.ready;
    return [...document.querySelectorAll('.suite .stc,.workinfo .xp')].filter((el) => el.getBoundingClientRect().right > el.closest('.wrap').getBoundingClientRect().right).map((el) => '"' + el.textContent.trim().slice(0, 30) + '" must end inside the page column');
  })()`);
  await size(360, 780);
  await check('/seo-tools/?fluid=plan-focus', 360, async () => {
    const problems = [];
    await evaluate("(async () => { await document.fonts.ready; const link = document.querySelector('.fscards a.btn'); link.scrollIntoView({ block: 'center', behavior: 'instant' }); link.focus({ preventScroll: true }); })()");
    for (let i = 0; i < 4; i++) {
      if (i) await key('Tab', 9);
      await settled(400);
      const seen = await evaluate("(() => { const link = document.activeElement, box = link.getBoundingClientRect(); return { text: link.textContent.trim(), card: !!link.closest('.fscards'), ok: box.left >= 0 && box.right <= innerWidth }; })()");
      if (!seen.card) problems.push('Tab must go through the four plan buttons');
      else if (!seen.ok) problems.push('"' + seen.text + '" must be in full view when you tab to it');
    }
    return problems;
  });
  for (const [width, height] of [[390, 844], [1366, 633]]) {
    await size(width, height);
    await check('/packages/?fluid=quote', width, `(() => {
      const quote = document.querySelector('.pkquote'), gap = quote.getBoundingClientRect().top - quote.previousElementSibling.getBoundingClientRect().bottom;
      const line = document.querySelector('.ticks+.sub'), air = line.getBoundingClientRect().top - line.previousElementSibling.getBoundingClientRect().bottom;
      return [...(gap >= 10 ? [] : ['The quote line needs air under the package cards (' + Math.round(gap) + 'px)']), ...(air >= 10 ? [] : ['The line under the ticks needs air (' + Math.round(air) + 'px)'])];
    })()`);
  }
  await check('/website-report-dashboard/?fluid=open-plan', 1366, `(async () => {
    await document.fonts.ready;
    const text = document.querySelector('.xiinc>:first-child'), row = text.parentElement, problems = [];
    for (const open of [false, true]) {
      row.querySelector('details:last-of-type').open = open;
      row.scrollIntoView({ block: 'center', behavior: 'instant' }); scrollTo({ top: row.getBoundingClientRect().top + scrollY - 200, behavior: 'instant' });
      const lower = Math.round(text.getBoundingClientRect().top - row.getBoundingClientRect().top);
      if (Math.abs(lower) > 1) problems.push('The text must start level with the plans beside it' + (open ? ', also with a plan opened' : '') + ' (' + lower + 'px lower)');
    }
    return problems;
  })()`);
  await motion('no-preference');
  await size(901, 600);
  await check('/website-security/?fluid=badge', 901, `(async () => {
    await document.fonts.ready;
    const room = Math.round(document.querySelector('.xb-armour .pin').getBoundingClientRect().bottom - document.querySelector('.armour-foot').getBoundingClientRect().bottom);
    return document.documentElement.classList.contains('xb-pin') && room >= 8 ? [] : ['The badge under the pinned picture must show in full (' + room + 'px of room)'];
  })()`);
  await motion('reduce');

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
