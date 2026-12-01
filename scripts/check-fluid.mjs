// Check every built HTML page with the same headless Chrome setup as the contrast check.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';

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
const pages = fs.readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('.html'))
  .map((file) => '/' + file.split(path.sep).join('/').replace(/(^|\/)index\.html$/, '$1')).sort();
if (!pages.length) throw new Error('No HTML pages found in dist/.');

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.json': 'application/json', '.mp4': 'video/mp4', '.webm': 'video/webm',
};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(dist, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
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
    rowContent.push({ el, rect: range.getBoundingClientRect(), text: true });
  }

  if (viewport >= 1000) {
    for (const el of document.querySelectorAll('img, svg, video, canvas, iframe')) {
      if (!visible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width >= 48 && rect.height >= 32) rowContent.push({ el, rect });
    }
    const nonContent = 'header, footer, nav, [role="navigation"]';
    for (const wrap of document.querySelectorAll('.wrap')) {
      if (wrap.closest(nonContent)) continue;
      const bounds = wrap.getBoundingClientRect();
      if (bounds.width < 1000) continue;
      const contents = rowContent.filter(({ el, text }) => !el.closest('header, footer') &&
        (wrap.contains(el) || (!text && wrap.parentElement.contains(el) && !el.contains(wrap))));
      const columns = [];
      for (const el of wrap.querySelectorAll('div, section, article, aside, ul, ol, dl, form, blockquote, p')) {
        if (el.closest(nonContent) || !visible(el) || columns.some((parent) => parent.contains(el))) continue;
        const box = el.getBoundingClientRect();
        if (box.width <= 0 || box.width >= bounds.width * 0.62 || box.height <= 0) continue;
        const leftGap = box.left - bounds.left;
        const rightGap = bounds.right - box.right;
        if (Math.abs(leftGap - rightGap) <= 48) continue;
        const text = contents.filter((item) => item.text && el.contains(item.el));
        if (!text.length || el.closest('[aria-hidden="true"]')) continue;
        const beside = contents.some((item) => {
          if (el.contains(item.el) || item.el.contains(el)) return false;
          // Compare neighbouring columns as a whole, even when their contents start at different heights.
          let sibling = item.el;
          while (sibling.parentElement !== wrap && sibling.parentElement !== wrap.parentElement &&
            !sibling.parentElement.contains(el) && !sibling.parentElement.contains(wrap)) sibling = sibling.parentElement;
          const other = sibling.getBoundingClientRect();
          if (other.width === 0 || other.height === 0) return false;
          const overlapsRow = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) >= 4;
          const elsewhere = rightGap > leftGap ? other.left >= box.right - 1 : other.right <= box.left + 1;
          return overlapsRow && elsewhere;
        });
        if (beside) {
          columns.push(el);
          continue;
        }
        // A short heading or lead-in above wider content is part of that section, not a lone column.
        if (el.matches('p') && contents.some((item) => !el.contains(item.el) && !item.el.contains(el))) continue;
        columns.push(el);
        problems.add(`${selector(el)}: lone text column uses ${Math.round(box.width / bounds.width * 100)}% of .wrap`);
      }
    }
  }
  return [...problems];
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
  ws.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Page.loadEventFired') loaded?.();
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      const local = request.url.startsWith(base + '/');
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
  // Run site scripts but keep analytics and third-party embeds off the network.
  await send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  let errors = 0;
  for (const width of widths) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const page of pages) {
      let timer;
      try {
        const load = new Promise((resolve) => { loaded = resolve; });
        const navigation = await send('Page.navigate', { url: base + page });
        if (navigation.errorText) throw new Error(navigation.errorText);
        await Promise.race([load, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Page did not load')), 10000);
        })]);
        const result = await send('Runtime.evaluate', {
          expression: `(async () => { await document.fonts.ready; await new Promise(requestAnimationFrame); return (${probe})(); })()`,
          awaitPromise: true,
          returnByValue: true,
        });
        if (!Array.isArray(result.result?.value)) throw new Error(result.exceptionDetails?.exception?.description || 'Layout check did not run');
        for (const problem of result.result.value) {
          errors++;
          console.log(`FAIL ${page} ${width}px ${problem}`);
        }
      } catch (error) {
        errors++;
        console.log(`FAIL ${page} ${width}px: ${error.message}`);
      } finally {
        clearTimeout(timer);
        loaded = undefined;
      }
    }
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
