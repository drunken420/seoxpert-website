// Analytics on the built pages (added 2026-12-24). Run by `npm test` after check-site.mjs.
//
// Why: from 11 Nov to 24 Dec 2026 the website sent Google Analytics none of its own events (no clicks, no form or chat
// leads). The tag loader in Base.astro kept gtag() private, so `window.gtag` did not exist and every sender skipped. The
// code "contained the event names" all along; nothing ever looked at what leaves the browser.
//
// What it does: opens the built, scrambled pages in headless Chrome (through the DevTools protocol: no npm package) and
// does what a visitor does: taps our WhatsApp link, taps our phone link, sends the contact form, leaves an email in the
// chat helper, uses the WhatsApp link maker, and visits /paid/.
//   Part 1 (always): window.gtag is a function, and each action hands it the right event, once.
//   Part 2 (needs the internet): Google's own tag file loads, and each action makes real outgoing Google Analytics
//     requests with the right event name, once. If the tag file cannot be reached this part says so plainly; with
//     STRICT=1 (before go-live) that is a failure, so it can never pass in silence.
//
// Nothing real is sent, ever: every Google Analytics request is caught and stopped inside the test browser after its
// event names are read; the form's and the chat's own requests are answered here; the spam check is a stand-in; the jump
// to WhatsApp is stopped; and every other request that is not for this PC's own copy of the site is stopped too.
//
// The live name (2026-12-25): the tag loads only on the live site, and the live code has no test door. So this test
// opens the built pages under the live name (read from the home page's canonical link) inside the test browser: every
// request to that name is answered here from dist/, and the test browser cannot find the real site at all (NOWHERE).
// The same pages are then opened under a preview name and from a local address, where no tag may load and nothing may be
// sent while the links still work.
//
// How a Google Analytics request is stopped: the test browser answers it itself with an empty "204" (what Google answers)
// and the request never leaves this PC. It is NOT aborted: when a hit fails, Google's tag sends the same hit again to its
// spare address (www.google.com/g/collect), so every event would be seen twice and "once" could not be checked.
// A second lock: the test browser is started unable to find Google's collecting servers or WhatsApp at all (NOWHERE
// below), so even a request that slipped past the catcher could not arrive.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const dist = 'dist';
const strict = process.env.STRICT === '1';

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
  const fail = process.env.CI || strict;
  console.log(`${fail ? 'FAIL' : 'WARN'} analytics check: no Chrome found (set CHROME_PATH).`);
  process.exit(fail ? 1 : 0);
}

// A tiny static server for dist/ (pages are folder/index.html). It has no /api/: those requests are answered below.
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.xml': 'application/xml' };
// The built file for an address, or null.
function built(pathname) {
  let f = path.join(dist, decodeURIComponent(pathname));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  return f.startsWith(path.normalize(dist)) && fs.existsSync(f) ? f : null;
}
const server = http.createServer((req, res) => {
  const f = built(new URL(req.url, 'http://x').pathname);
  if (!f) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const local = `http://127.0.0.1:${server.address().port}`; // a copy on this PC: no tag may load here
// The live name, as the built pages give it themselves. Nothing here ever reaches it: it is answered from dist/.
const live = new URL((fs.readFileSync(path.join(dist, 'index.html'), 'utf8').match(/<link rel="?canonical"? href="?([^" >]+)/) || [])[1] || 'x:').origin;
if (!/^https:\/\/[a-z0-9.-]+$/.test(live)) { console.log('FAIL analytics check: the home page has no canonical address to read the live name from.'); process.exit(1); }
const preview = 'https://example-branch.seoxpert-site.pages.dev'; // the shape of a Cloudflare preview name: no tag may load here
const base = live;

// Default deny, including popups, any new collection host and the real live site. Only the local copy and the tag script need DNS.
const NOWHERE = 'MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE www.googletagmanager.com';
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sx-analytics-'));
const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu',
  '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-proxy-server', '--host-resolver-rules=' + NOWHERE, ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((resolve, reject) => {
  let buf = ''; const t = setTimeout(() => reject(new Error('Chrome did not start')), 20000);
  proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
});
const target = (await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const wait = new Map(); const seen = [];
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// What a visitor types in this test. None of it may show up in anything handed to Google Analytics.
const typed = { name: 'Example Person', email: 'example.person@example.com', business: 'Example Bakery Shop', message: 'Example message about cakes', number: '012-345 6789', hello: 'Example hello from a reader' };
const secrets = ['Example Person', 'example.person', 'Example Bakery', 'about cakes', '60123456789', '345 6789', 'hello from a reader', 'cs_test_example', 'ExamplePrivateQuery', 'ExampleHashWords'];
// The same email and phone number in the scrambled forms Google's tag can send them in (sha256, and plain hex or base64).
const scrambled = [];
for (const value of [typed.email, '+60123456789', '60123456789', '0123456789', typed.number]) {
  const sha = crypto.createHash('sha256').update(value).digest(), raw = Buffer.from(value);
  for (const [how, text] of [['sha256 in hex', sha.toString('hex')], ['sha256 in base64', sha.toString('base64').replace(/=+$/, '')], ['sha256 in base64url', sha.toString('base64url')],
    ['hex', raw.toString('hex')], ['base64', raw.toString('base64').replace(/=+$/, '')], ['base64url', raw.toString('base64url')]]) scrambled.push({ value, how, text });
}
const OWN = ['button_click', 'whatsapp_click', 'call_click', 'generate_lead']; // the events our own scripts send

const hits = [];    // Google Analytics requests caught and stopped: { names: [event names], text }
const jumps = [];   // jumps to WhatsApp that were stopped (or, with `leave` on, answered by a stand-in page so the visitor really leaves)
let leave = false;
const posts = [];   // the form's and the chat's own requests, answered here: { path, body }
const others = [];  // every other request that tried to leave this PC, stopped
let tagAsked = 0;
const tagFiles = []; // each request for Google's tag file itself: { at: the page that asked }

const b64 = (s) => Buffer.from(s).toString('base64');
const plain = (s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };
const reply = (requestId, code, type, body) => send('Fetch.fulfillRequest', { requestId, responseCode: code, responseHeaders: [{ name: 'content-type', value: type }, { name: 'cache-control', value: 'no-store' }], body: b64(body) });
const isGoogleHit = (u) => /(^|\.)(google-analytics\.com|analytics\.google\.com|doubleclick\.net)$/.test(u.hostname) || (/(^|\.)google\.[a-z.]+$/.test(u.hostname) && /collect|ga-audiences/.test(u.pathname));
// The stand-in for the contact form's spam check: it only puts a token in the form, as the real one does when it passes.
const spamCheck = `(function () { var box = document.querySelector('.cf-turnstile'); if (!box || box.querySelector('[name="cf-turnstile-response"]')) return;
  var i = document.createElement('input'); i.type = 'hidden'; i.name = 'cf-turnstile-response'; i.value = 'test-token'; box.appendChild(i); window.turnstile = { reset: function () {}, render: function () {}, remove: function () {} }; })();`;
const chatAnswer = { ok: true, lead: true, reply: 'Thanks. A real person from our team will reply by email.', suggestions: [] };

async function onRequest({ requestId, request }) {
  const u = new URL(request.url), post = request.method === 'POST';
  if (u.origin === local && !u.pathname.startsWith('/api/')) return send('Fetch.continueRequest', { requestId }); // a file from this PC's own server
  if (u.origin === live || u.origin === preview || u.origin === local) {
    if (!u.pathname.startsWith('/api/')) { // a file of the built site, answered here: the name is never looked up
      const f = request.method === 'GET' ? built(u.pathname) : null;
      if (!f) return request.method === 'GET' && u.pathname.endsWith('/') ? reply(requestId, 404, 'text/html', fs.readFileSync(path.join(dist, '404.html'), 'utf8')) : reply(requestId, 404, 'text/plain', ''); // our 404 page, as Cloudflare answers
      return send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: types[path.extname(f)] || 'application/octet-stream' }], body: fs.readFileSync(f).toString('base64') });
    }
    posts.push({ path: u.pathname, method: request.method, body: request.postData || '' });
    if (post && u.pathname === '/api/contact') return reply(requestId, 200, 'application/json', JSON.stringify({ ok: true }));
    if (post && u.pathname === '/api/chat') return reply(requestId, 200, 'application/json', JSON.stringify(chatAnswer));
    return reply(requestId, 503, 'application/json', JSON.stringify({ ok: false, error: 'off' })); // payments and the rest: not set up here
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return send('Fetch.continueRequest', { requestId }); // about:, data:, blob:
  // Google's tag file: the one outside file this test lets through, because it is what builds the real requests.
  if (u.hostname === 'www.googletagmanager.com' && request.method === 'GET' && /^\/gtag\/(js|destination)$/.test(u.pathname)) {
    tagAsked++; if (u.pathname === '/gtag/js') tagFiles.push({ at: request.headers.Referer || request.headers.referer || '' });
    return send('Fetch.continueRequest', { requestId });
  }
  if (isGoogleHit(u)) {
    const body = request.postData || '', names = [], pages = [], befores = [];
    for (const p of [u.searchParams, ...body.split(/\r?\n/).map((line) => new URLSearchParams(line))]) {
      if (p.get('en')) names.push(p.get('en')); if (p.get('dl')) pages.push(p.get('dl')); if (p.get('dr')) befores.push(p.get('dr'));
    }
    hits.push({ names, pages, befores, to: u.hostname + u.pathname, text: request.url + '\n' + body + '\n' + plain(request.url) + '\n' + plain(body), unread: request.hasPostData && request.postData === undefined });
    const from = request.headers.Origin || request.headers.origin; // answered here (see the top of this file); never sent on
    return send('Fetch.fulfillRequest', { requestId, responseCode: 204, responseHeaders: from ? [{ name: 'access-control-allow-origin', value: from }, { name: 'access-control-allow-credentials', value: 'true' }] : [] });
  }
  if (u.hostname === 'challenges.cloudflare.com') return reply(requestId, 200, 'text/javascript', spamCheck);
  if (/(^|\.)wa\.me$/.test(u.hostname)) { jumps.push(request.url); if (leave) return reply(requestId, 200, 'text/html', '<!doctype html><title>WhatsApp stand-in</title>'); return send('Fetch.failRequest', { requestId, errorReason: 'Aborted' }); }
  others.push(request.method + ' ' + u.origin + u.pathname);
  return send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
}
const problems = [];
const notes = [];
const fail = (text) => { problems.push(text); };
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
  else if (m.method === 'Fetch.requestPaused') onRequest(m.params).catch((err) => fail('the test could not handle a request: ' + err.message));
  else if (m.method) seen.push(m.method);
});

async function run(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.error) throw new Error(r.error.message);
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result?.result?.value;
}
// Opens a page under a name (the live one unless told otherwise), as a visitor coming from another site if one is given.
async function open(p, origin = base, referrer) {
  seen.length = 0;
  await send('Page.navigate', { url: origin + p, ...(referrer ? { referrer } : {}) });
  for (let i = 0; i < 300 && !seen.includes('Page.loadEventFired'); i++) await sleep(50);
  await sleep(200);
}
// The visitor follows a link of ours, so the next page knows the page before it (Page.navigate gives none).
async function follow(p) {
  seen.length = 0;
  await run(`void (location.href = ${JSON.stringify(p)})`).catch(() => {});
  for (let i = 0; i < 300 && !seen.includes('Page.loadEventFired'); i++) await sleep(50);
  await sleep(200);
}
// Waits for Google's own tag file on the page that is open. After the first page it must keep answering: if it stops,
// the real requests of that page cannot be checked, which a normal run says out loud and STRICT=1 fails on.
async function tagHere(page) {
  if (!everOnline) return;
  online = false;
  for (let i = 0; i < 150 && !online; i++) { online = await run(`!!window.google_tag_manager`); if (!online) await sleep(100); }
  if (online) return;
  allOnline = false;
  const text = `${page}: Google's tag file answered on an earlier page and not on this one: the real outgoing requests of this page were NOT checked.`;
  if (strict) fail(text); else console.log('WARN analytics check: ' + text + ' STRICT=1 fails on this.');
}
// When, on the page that is open, our loader asked for Google's tag file (ms after the page started; one entry per
// script tag) and when the page's "load" happened.
const loader = () => run(`({ tags: window.sxTag || [], load: window.sxLoadAt || 0 })`);
// A real press with the mouse in the middle of the element, the way a visitor's click arrives. button: left, middle or right.
async function tap(selector, label, button = 'left') {
  const find = `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.getClientRects().length)`;
  if (!(await run(`(() => { const el = ${find}; if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); return true; })()`))) throw new Error(label + ': not on the page, or hidden');
  await sleep(200);
  const at = await run(`(() => { const el = ${find}, r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { x, y, free: !!top && (top === el || el.contains(top)), over: top ? top.tagName.toLowerCase() + '.' + top.className : 'nothing' }; })()`);
  if (!at.free) throw new Error(label + ': covered by ' + at.over);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button, clickCount: 1 });
}
// A middle click opens the link in a new tab. That tab cannot find any server (NOWHERE); it is read for its address
// and closed again. Returns the addresses the new tabs were opened for.
async function newTabs() {
  const port = new URL(wsUrl).port, found = [];
  for (let i = 0; i < 40 && !found.length; i++) {
    await sleep(100);
    for (const t of await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) {
      if (t.type !== 'page' || t.id === target.id) continue;
      if ((!t.url || t.url === 'about:blank') && i < 39) continue; // the new tab has not been given its address yet
      found.push(t.url); await fetch(`http://127.0.0.1:${port}/json/close/${t.id}`).catch(() => {});
    }
  }
  await send('Page.bringToFront'); // the page under test is the one in view again
  return found;
}
// What the page handed to gtag(), in order. "real" is false for anything that is not the arguments object Google expects.
const handed = () => run(`[...(window.dataLayer || [])].filter((a) => a && a[0] === 'event').map((a) => ({ name: a[1], params: a[2] || {}, real: Object.prototype.toString.call(a) === '[object Arguments]' }))`);
const count = (names) => { const c = {}; for (const n of names) if (OWN.includes(n)) c[n] = (c[n] || 0) + 1; return c; };
const show = (c) => Object.keys(c).sort().map((n) => n + ' x' + c[n]).join(', ') || 'nothing';
const same = (a, b) => show(a) === show(b);
// Before leaving a page: nothing typed in this test may be inside what that page handed to gtag().
async function nothingTyped(page) {
  const text = JSON.stringify(await handed());
  for (const word of secrets) if (text.includes(word)) fail(`${page}: "${word}" (typed in this test) is inside an event handed to Google Analytics`);
}

let online = false;      // Google's tag file has loaded on the page that is open
let everOnline = false;  // ... and on the first page
let allOnline = true;    // ... and on every page after it
/** Does one action and checks what it sent. want: our own events it must send, for example { button_click: 1, whatsapp_click: 1 }. */
async function action(label, want, act) {
  const before = (await handed()).length, hitsBefore = hits.length;
  await act();
  // Part 1: what the page handed to gtag().
  let got = {};
  for (let i = 0; i < 80; i++) { got = count((await handed()).slice(before).map((e) => e.name)); if (same(got, want)) break; await sleep(100); }
  await sleep(500); // a second copy, if there were one, would be here by now
  const events = (await handed()).slice(before);
  got = count(events.map((e) => e.name));
  if (!same(got, want)) fail(`${label}: the page handed Google Analytics ${show(got)}; expected ${show(want)}`);
  if (events.some((e) => !e.real)) fail(`${label}: an event was pushed as a plain list, not as the arguments object Google's tag reads`);
  // Part 2: the requests that really left for Google Analytics (each one caught and stopped here).
  let out = {};
  if (online) {
    for (let i = 0; i < 150; i++) { out = count(hits.slice(hitsBefore).flatMap((h) => h.names)); if (same(out, want)) break; await sleep(100); }
    await sleep(1500);
    out = count(hits.slice(hitsBefore).flatMap((h) => h.names));
    if (!same(out, want)) fail(`${label}: the requests to Google Analytics carried ${show(out)}; expected ${show(want)}`);
  }
  notes.push(`${label}: handed over ${show(got)}` + (online ? `; left as real requests ${show(out)} (caught and stopped)` : ''));
}

await send('Page.enable');
const interception = await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
// Keep phone and email handlers closed, even when a link stops bubbling.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a && ['tel:', 'mailto:'].includes(a.protocol)) e.preventDefault(); }, true);` });
// Write down when the page's own loader adds Google's tag file to the page (one entry per script tag), and when "load" happens.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.sxTag = []; new MutationObserver(function (list) { list.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) {
  if (n.tagName === 'SCRIPT' && String(n.src).indexOf('https://www.googletagmanager.com/gtag/js?id=') === 0) sxTag.push(performance.now()); }); }); }).observe(document, { childList: true, subtree: true });
  addEventListener('load', function () { window.sxLoadAt = performance.now(); });` });

try {
  if (interception.error) throw new Error('Could not intercept requests: ' + interception.error.message);
  // ---- The contact page: the tag, our two links, the form and the chat ----
  // The address holds what a visitor could have typed (a name, an email, a phone number, words after "#") and normal
  // campaign codes. After its page view Google may get none of it: only the page's own address as we built it.
  // OPEN (2026-12-25): Google's own page view, form start and site search events go out with the browser's full address
  // whatever the page hands them. So the typed word here is one of its own, checked in every request except the page
  // view, and the page views that still carry it are counted and printed. That page view is also where Google reads the
  // campaign, so it must still name it.
  const typedAddress = '/contact/?name=ExampleTypedWord&need=ExampleTypedWord%40example.net&utm_term=019.876.5432&utm_source=example&utm_campaign=sale+2026&gclid=ExampleAdCode#ExampleHashWords', cleanAddress = live + '/contact/';
  await open(typedAddress);
  const own = await run(`({ wa: document.body.dataset.wa || '', tel: document.body.dataset.tel || '', gtag: typeof window.gtag })`);
  if (own.gtag !== 'function') fail(`/contact/: window.gtag is ${own.gtag}, not a function, so no event can reach Google Analytics`);
  if (!/^\d{8,15}$/.test(own.wa) || !/^\+\d{8,15}$/.test(own.tel)) fail(`/contact/: <body> does not carry our WhatsApp and phone number (data-wa "${own.wa}", data-tel "${own.tel}")`);
  for (let i = 0; i < 150 && !online; i++) { online = await run(`!!window.google_tag_manager`); if (!online) await sleep(100); }
  everOnline = online;
  if (online) { for (let i = 0; i < 100 && !hits.some((h) => h.names.includes('page_view')); i++) await sleep(100); }
  if (online && !hits.some((h) => h.names.includes('page_view'))) fail('/contact/: Google\'s tag file loaded, but no page view left for Google Analytics');
  if (!online) {
    const text = `Google's tag file could not be reached (${tagAsked ? 'asked for, no answer' : 'the page never asked for it'}): the real outgoing requests were NOT checked, only what the page hands to gtag().`;
    if (strict || tagAsked === 0) fail(text); else console.log('WARN analytics check: ' + text + ' Run it again with the internet on; STRICT=1 fails on this.');
  }
  // Nobody has touched this page: the tag file was asked for once, and not before 1.5 seconds after "load" (it must never slow the first view).
  for (let i = 0; i < 40 && !(await loader()).tags.length; i++) await sleep(100);
  const quiet = await loader();
  if (quiet.tags.length !== 1 || quiet.tags[0] - quiet.load < 1400) fail(`/contact/, nothing touched: the tag file must be asked for once, 1.5 s after the page has loaded; saw ${quiet.tags.length} script tag(s), the first ${Math.round(quiet.tags[0] - quiet.load)} ms after load`);
  else notes.push(`/contact/, nothing touched: tag file asked for once, ${Math.round(quiet.tags[0] - quiet.load)} ms after load`);

  const jumpsBefore = jumps.length;
  await action('WhatsApp tap', { button_click: 1, whatsapp_click: 1 }, () => tap('main a[href^="https://wa.me/"]', 'WhatsApp link on the contact page'));
  if (jumps.length !== jumpsBefore + 1 || jumps.at(-1) !== 'https://wa.me/' + own.wa) fail(`WhatsApp tap: expected one stopped jump to https://wa.me/${own.wa}, saw ${jumps.slice(jumpsBefore).join(', ') || 'none'}`);
  await action('phone tap', { button_click: 1, call_click: 1 }, () => tap('main a[href^="tel:"]', 'phone link on the contact page'));
  await action('header WhatsApp tap', { button_click: 1, whatsapp_click: 1 }, () => tap('header a[href^="https://wa.me/"]', 'WhatsApp button in the header'));
  await action('footer phone tap', { button_click: 1, call_click: 1 }, () => tap('footer a[href^="tel:"]', 'phone link in the footer'));

  // The other mouse buttons. A middle click opens our WhatsApp in a new tab: counted like a normal tap, once. A right click: nothing.
  let tabs = [];
  await action('WhatsApp middle click', { button_click: 1, whatsapp_click: 1 }, async () => { await tap('main a[href^="https://wa.me/"]', 'WhatsApp link, middle click', 'middle'); tabs = await newTabs(); });
  if (tabs.length !== 1 || tabs[0] !== 'https://wa.me/' + own.wa) fail(`WhatsApp middle click: expected one new tab for https://wa.me/${own.wa}, saw ${tabs.join(', ') || 'none'}`);
  await action('WhatsApp right click', {}, () => tap('main a[href^="https://wa.me/"]', 'WhatsApp link, right click', 'right'));
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); // close the browser's menu, if it drew one
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });

  // A prepared message must still open in WhatsApp, but Google's automatic outbound click must not copy it, whichever button was used.
  await run(`document.querySelector('main a[href^="https://wa.me/"]').search = '?text=ExamplePrivateQuery'`);
  await action('WhatsApp with a message', { button_click: 1, whatsapp_click: 1 }, () => tap('main a[href^="https://wa.me/"]', 'WhatsApp with a message'));
  if (jumps.at(-1) !== 'https://wa.me/' + own.wa + '?text=ExamplePrivateQuery') fail('WhatsApp message did not reach the intercepted destination');
  await action('WhatsApp with a message, middle click', { button_click: 1, whatsapp_click: 1 }, async () => { await tap('main a[href^="https://wa.me/"]', 'WhatsApp with a message, middle click', 'middle'); tabs = await newTabs(); });
  if (tabs.length !== 1 || tabs[0] !== 'https://wa.me/' + own.wa + '?text=ExamplePrivateQuery') fail(`WhatsApp with a message, middle click: expected one new tab with the message, saw ${tabs.join(', ') || 'none'}`);
  await action('WhatsApp with a message, right click', {}, () => tap('main a[href^="https://wa.me/"]', 'WhatsApp with a message, right click', 'right'));
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await run(`document.querySelector('main a[href^="https://wa.me/"]').href = 'https://wa.me/60123456789?text=ExamplePrivateQuery'`);
  await action('WhatsApp for someone else', { button_click: 1 }, () => tap('main a[href^="https://wa.me/"]', 'another WhatsApp number'));
  await action('WhatsApp for someone else, middle click', { button_click: 1 }, async () => { await tap('main a[href^="https://wa.me/"]', 'another WhatsApp number, middle click', 'middle'); tabs = await newTabs(); });
  // Scroll to the end and back, so Google's own "scroll" event is among the automatic ones whose page address is checked below.
  await run(`window.scrollTo(0, document.documentElement.scrollHeight)`); await sleep(800);

  await run(`(() => { const f = document.getElementById('cform'); f.elements.name.value = ${JSON.stringify(typed.name)}; f.elements.email.value = ${JSON.stringify(typed.email)};
    f.elements.biz.value = ${JSON.stringify(typed.business)}; f.elements.message.value = ${JSON.stringify(typed.message)}; })()`);
  await action('contact form sent', { button_click: 1, generate_lead: 1 }, () => tap('#cform button[type=submit]', 'Send button of the contact form'));
  const formPosts = posts.filter((p) => p.path === '/api/contact');
  if (formPosts.length !== 1) fail(`contact form: expected one message to our stand-in, saw ${formPosts.length}`);
  if (!(await run(`!!document.querySelector('#cform .cdone')`))) fail('contact form: the thank-you did not show');

  await action('chat opened', { button_click: 1 }, () => tap('.chatfab', 'chat button'));
  for (let i = 0; i < 50 && !(await run(`document.querySelectorAll('.cp-chips button.tp').length > 1`)); i++) await sleep(100);
  await action('"Talk to a person" pressed', { button_click: 1 }, () => tap('.cp-chips button.tp:last-of-type', '"Talk to a person" in the chat'));
  await run(`document.querySelector('.cp-form input').value = ${JSON.stringify(typed.email + ' ' + typed.message)}`);
  await action('email left in the chat', { button_click: 1, generate_lead: 1 }, () => tap('.cp-form button[type=submit]', 'Send button of the chat'));
  const chatPosts = posts.filter((p) => p.path === '/api/chat');
  if (chatPosts.length !== 1 || !chatPosts[0].body.includes(typed.email)) fail(`chat: expected one question with the email to our stand-in, saw ${chatPosts.length}`);
  await nothingTyped('/contact/');

  // ---- The WhatsApp link maker: a reader's own number and message never leave, and it is not a lead ----
  // Reached by following a link from the contact page, so this page knows the page before it, typed words and all.
  await follow('/blog/whatsapp-link-malaysia/?ref=ExampleTypedWord');
  await tagHere('the link maker');
  const makerOnline = online;
  await run(`(() => { window.sxOpened = []; window.open = function (u) { sxOpened.push(String(u)); return null; };
    try { navigator.clipboard.writeText = function () { return Promise.resolve(); }; } catch (e) {}
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('wam-num', ${JSON.stringify(typed.number)}); set('wam-msg', ${JSON.stringify(typed.hello)}); })()`);
  const made = await run(`document.getElementById('wam-link').textContent`);
  if (!/^https:\/\/wa\.me\/60123456789\?text=/.test(made)) fail(`link maker: the test could not make a link (it shows "${made}")`);
  await action('link maker: its finished link tapped', {}, () => tap('#wam-link', 'the finished link in the link maker'));
  await action('link maker: "Open to test"', { button_click: 1 }, () => tap('#wam-open', '"Open to test" in the link maker'));
  await action('link maker: "Copy link"', { button_click: 1 }, () => tap('#wam-copy', '"Copy link" in the link maker'));
  if ((await run(`sxOpened.join(' ')`)) !== made) fail('link maker: "Open to test" did not open the finished link');
  await nothingTyped('the link maker');

  // ---- The home page: the header button and a link on the page ----
  const outside = 'https://www.google.com/'; // the visitor comes from a Google search: that must still reach Google as it is
  const homeFrom = hits.length;
  await open('/', base, outside);
  await tagHere('the home page');
  await action('home page, header WhatsApp tap', { button_click: 1, whatsapp_click: 1 }, () => tap('header a[href^="https://wa.me/"]', 'WhatsApp button in the header of the home page'));
  await action('home page WhatsApp tap', { button_click: 1, whatsapp_click: 1 }, () => tap('main a[href^="https://wa.me/"]', 'WhatsApp link on the home page'));
  const homeTags = await loader(); // (the file itself may come from the browser's own store here, so only the script tag is counted)
  if (homeTags.tags.length !== 1 || homeTags.tags[0] - homeTags.load < 1400) fail(`home page: the tag file must be asked for once, 1.5 s after the page has loaded; saw ${homeTags.tags.length} script tag(s), the first ${Math.round(homeTags.tags[0] - homeTags.load)} ms after load`);
  await nothingTyped('the home page');
  if (online && !hits.slice(homeFrom).some((h) => h.names.includes('page_view') && h.befores.includes(outside))) fail(`home page: opened from ${outside}, but no page view named it as the page before`);
  if (online && !hits.slice(homeFrom).some((h) => h.names.includes('whatsapp_click') && h.befores.includes(outside))) fail(`home page: opened from ${outside}, but the taps after the page view do not name it as the page before`);

  // ---- A visitor who really leaves for WhatsApp: the tap must have left for Google by then ----
  // (Above, every jump is stopped, so the page stays. Here a stand-in page answers in WhatsApp's place and the page is gone.)
  if (online) {
    const hitsB = hits.length; leave = true;
    await tap('main a[href^="https://wa.me/"]', 'WhatsApp link on the home page, really leaving');
    let title = ''; for (let i = 0; i < 100 && title !== 'WhatsApp stand-in'; i++) { await sleep(100); title = await run('document.title').catch(() => ''); }
    await sleep(1500); leave = false;
    const out = count(hits.slice(hitsB).flatMap((h) => h.names));
    if (title !== 'WhatsApp stand-in') fail('home page, really leaving: the page did not leave for the WhatsApp stand-in');
    if (!same(out, { button_click: 1, whatsapp_click: 1 })) fail(`home page, really leaving: the requests to Google Analytics carried ${show(out)}; expected button_click x1, whatsapp_click x1`);
    notes.push(`home page, really leaving for WhatsApp: ${show(out)} left before the page was gone (caught and stopped)`);
  }

  // ---- A mistyped address shows our 404 page: what was typed there never reaches Google in our own events ----
  await open('/contact/ExampleTypedWord@example.net/');
  await tagHere('the 404 page');
  await action('404 page WhatsApp tap', { button_click: 1, whatsapp_click: 1 }, () => tap('footer a[href^="https://wa.me/"]', 'WhatsApp button in the footer of the 404 page'));
  const lost = JSON.stringify(await handed());
  if (lost.includes('ExampleTypedWord') || !lost.includes('"page":"/404/"')) fail(`404 page: the tap must name the page /404/ and nothing that was typed; handed over ${lost}`);
  await follow('/about/');
  await tagHere('the about page');
  await action('phone tap after the 404 page', { button_click: 1, call_click: 1 }, () => tap('footer a[href^="tel:"]', 'phone link in the footer of the about page'));

  // ---- A press on a WhatsApp or phone link before the 1.5 seconds are over asks for the tag file at once, once; any other press doesn't ----
  for (const [link, lead] of [['header a[href^="https://wa.me/"]', 'whatsapp_click'], ['footer a[href^="tel:"]', 'call_click']]) {
    let r = null, hitsB = 0;
    for (let n = 0; n < 3 && !(r && r.at < 1200); n++) { // tried again if this PC was too slow to press in time
      await open('/packages/'); hitsB = hits.length;
      r = await run(`(() => { const tags = () => document.querySelectorAll('script[src*="googletagmanager"]').length, press = (e) => e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        const at = performance.now() - sxLoadAt, before = tags(), el = document.querySelector(${JSON.stringify(link)}); press(document.querySelector('main h1')); const other = tags(); press(el.firstElementChild || el); const first = tags(); press(el); (el.firstElementChild || el).click(); return { at, before, other, first }; })()`);
    }
    await sleep(2000);
    const all = (await loader()).tags.length;
    await tagHere('the packages page, early press');
    const viewed = () => hits.slice(hitsB).flatMap((h) => h.names).filter((n) => n === 'page_view').length;
    if (online) {
      // Google's tag holds our events for about 5 seconds and sends them early when the page closes. This test's catcher can miss
      // that very last request on a busy PC (2 of 8 tries on 2026-12-25; a real server got 12 of 12), so nothing here may depend on it:
      // wait, with the page open, until the tap's own events are caught, then 6 s more, longer than the tag holds anything, so a
      // second copy has left with the page still open too. Closing the page afterwards is only a last sweep.
      const own = () => count(hits.slice(hitsB).flatMap((h) => h.names));
      for (let i = 0; i < 150 && !(viewed() && same(own(), { button_click: 1, [lead]: 1 })); i++) await sleep(100);
      await sleep(6000);
      await send('Page.navigate', { url: 'about:blank' }); await sleep(1500); // Google's tag can hold a second copy back for seconds; closing the page sends all it has
      if (viewed() !== 1) fail(`early press on ${link}: ${viewed()} page view(s) left for Google Analytics; expected 1`);
      const out = own(); if (!same(out, { button_click: 1, [lead]: 1 })) fail(`early press on ${link}: the requests to Google Analytics carried ${show(out)}; expected button_click x1, ${lead} x1`); }
    if (r.at >= 1200) fail(`early press on ${link}: the test never managed to press within 1.2 s of the page load`);
    else if (r.before !== 0 || r.other !== 0 || r.first !== 1 || all !== 1) fail(`early press on ${link}: tag file asked for ${r.before} time(s) before it, ${r.other} after a press on the heading, ${r.first} after the press, ${all} in the end; expected 0, 0, 1, 1`);
    else notes.push(`early press on ${link}, ${Math.round(r.at)} ms after load: tag file asked for at once, and only once; one page view and one ${lead} left`);
  }

  // ---- A preview name and a copy on this PC: no tag, nothing sent, and the links still work ----
  for (const [origin, label] of [[preview, 'a preview name'], [local, 'a local address']]) {
    const hitsB = hits.length, tagB = tagAsked, jumpsB = jumps.length;
    await open('/contact/?utm_source=example', origin);
    await sleep(2500); // the loader would have asked for the tag file by now
    await tap('main a[href^="https://wa.me/"]', 'WhatsApp link on ' + label);
    await tap('main a[href^="tel:"]', 'phone link on ' + label);
    await tap('footer a[href^="https://wa.me/"]', 'footer WhatsApp button on ' + label);
    await sleep(1500);
    const st = await run(`({ gtag: typeof window.gtag, layer: typeof window.dataLayer, tags: document.querySelectorAll('script[src*="googletagmanager"]').length, added: (window.sxTag || []).length, wa: !!document.querySelector('main a[href^="https://wa.me/"]') })`);
    const from = hits.slice(hitsB).filter((h) => h.text.includes(new URL(origin).host));
    if (st.gtag !== 'undefined' || st.layer !== 'undefined' || st.tags || st.added || tagAsked !== tagB || from.length) fail(`${label} (${origin}): analytics ran there (gtag ${st.gtag}, dataLayer ${st.layer}, ${st.tags + st.added} tag script(s), tag file asked ${tagAsked - tagB} time(s), ${from.length} request(s) to Google Analytics)`);
    if (!st.wa || jumps.length !== jumpsB + 2 || jumps.slice(jumpsB).some((j) => j !== 'https://wa.me/' + own.wa)) fail(`${label}: the WhatsApp links must still open our WhatsApp; saw ${jumps.slice(jumpsB).join(', ') || 'no jump'}`);
    notes.push(`${label} (${new URL(origin).host}): no gtag, no tag file, nothing sent; both WhatsApp taps still jumped to our WhatsApp`);
  }

  // ---- /paid/: no analytics at all (its address holds the payment session id) ----
  const hitsBeforePaid = hits.length, tagBeforePaid = tagAsked;
  await open('/paid/?item=starter&kind=build&session_id=cs_test_example123');
  await sleep(2500); // the tag loader would have asked for the tag file by now
  const paid = await run(`({ gtag: typeof window.gtag, layer: typeof window.dataLayer })`);
  if (paid.gtag !== 'undefined' || paid.layer !== 'undefined') fail(`/paid/: analytics is set up there (gtag ${paid.gtag}, dataLayer ${paid.layer})`);
  await tap('footer a[href^="https://wa.me/"]', 'WhatsApp button in the footer of /paid/');
  await sleep(1500);
  // The page before this one may still send its own goodbye hit (user_engagement) as it closes: that one names the old page.
  const fromPaid = hits.slice(hitsBeforePaid).filter((h) => h.text.includes('/paid/') || h.text.includes('session_id'));
  if ((await run(`typeof window.dataLayer`)) !== 'undefined' || fromPaid.length || tagAsked !== tagBeforePaid) fail('/paid/: a tap there reached Google Analytics');
  notes.push('/paid/: no gtag, no tag file, and a WhatsApp tap there sent nothing');
  if (/googletagmanager|gtag\(/.test(fs.readFileSync(path.join(dist, 'paid', 'index.html'), 'utf8'))) fail('/paid/: the built page contains the Google tag');

  // ---- Nothing typed may be inside anything that was handed over or sent ----
  for (const hit of hits) if (hit.unread) fail('a Google Analytics request had a body this test could not read');
  for (const word of secrets) if (hits.some((h) => h.text.includes(word))) fail(`"${word}" (typed in this test) is inside a request to Google Analytics`);
  // ... nor in a scrambled form. Everything handed to gtag() on the pages above was read page by page; the requests are read here.
  for (const s of scrambled) if (hits.some((h) => h.text.toLowerCase().includes(s.text.toLowerCase()))) fail(`"${s.value}" (typed in this test) is inside a request to Google Analytics as ${s.how}`);
  // Every page address Google got, in every request after its automatic page view (scroll, click, user_engagement and
  // our own events alike), and every "page before" of ours: no "?" part and no "#" part.
  const later = hits.filter((h) => !h.names.includes('page_view')), views = hits.filter((h) => h.names.includes('page_view'));
  // One page view for each visit, counted now that every page has been left (a second copy can be held back until then).
  const viewsOf = (which) => views.filter((h) => h.pages.some(which)).flatMap((h) => h.names).filter((n) => n === 'page_view').length;
  const campaign = viewsOf((a) => ['utm_source=example', 'utm_campaign=sale', 'gclid=ExampleAdCode'].every((code) => a.includes(code)));
  if (everOnline && campaign !== 1) fail(`the page opened with campaign and ad codes gave ${campaign} page view(s) that carry them; expected 1: campaign links would be counted wrongly, or not at all`);
  if (everOnline && allOnline) for (const p of ['/contact/', '/blog/whatsapp-link-malaysia/', '/', '/about/']) {
    const n = viewsOf((a) => new URL(a).origin === live && new URL(a).pathname === p);
    if (n !== 1) fail(`${p}: visited once, but ${n} page view(s) left for Google Analytics`);
  }
  if (later.some((h) => h.text.includes('ExampleTypedWord'))) fail('"ExampleTypedWord" (typed into the page address in this test) is inside a request to Google Analytics that is not the automatic page view');
  const dirty = (address, ours) => {
    let u; try { u = new URL(address); } catch { return 'is not an address'; }
    if (ours && u.origin !== live) return '';
    if (u.hash) return 'has a "#" part';
    return u.search ? 'has a "?" part' : '';
  };
  for (const h of later) {
    for (const a of h.pages) { const why = dirty(a, false); if (why) fail(`a request to Google Analytics (${h.names.join(', ') || 'no event'}) names the page ${a}, which ${why}`); }
    for (const a of h.befores) { const why = dirty(a, true); if (why) fail(`a request to Google Analytics (${h.names.join(', ') || 'no event'}) names the page before as ${a}, which ${why}`); }
  }
  if (everOnline) {
    const fromContact = later.filter((h) => h.pages.some((a) => new URL(a).pathname === '/contact/'));
    if (!fromContact.length || fromContact.some((h) => h.pages.some((a) => a !== cleanAddress))) fail(`the contact page was opened as ${typedAddress}; every request must name it ${cleanAddress}; saw ${[...new Set(fromContact.flatMap((h) => h.pages))].join(', ') || 'none'}`);
    const maker = later.filter((h) => h.pages.some((a) => new URL(a).pathname === '/blog/whatsapp-link-malaysia/'));
    if (makerOnline && !maker.some((h) => h.befores.length) || maker.some((h) => h.befores.some((a) => a !== live + '/'))) fail(`the link maker was reached from the contact page; its "page before" must be ${live}/; saw ${[...new Set(maker.flatMap((h) => h.befores))].join(', ') || 'none'}`);
    const stillFull = views.filter((h) => [...h.pages, ...h.befores].some((a) => dirty(a, true) || a.includes('ExampleTypedWord')));
    notes.push(`page addresses after the page view: ${new Set(later.flatMap((h) => h.pages)).size} different one(s) in ${later.length} request(s), all clean; the contact page went out as ${cleanAddress}, and the "page before" of the next page as ${live}/`);
    notes.push(`OPEN, page views: ${stillFull.length} of ${views.length} automatic page view(s) still carried the browser's full address (${[...new Set(stillFull.flatMap((h) => h.pages))].join(', ') || 'none'}); Google's tag does not take the clean copy for that one event`);
  }
  const sent = hits.flatMap((h) => h.names), mine = sent.filter((n) => OWN.includes(n)).length, auto = [...new Set(sent.filter((n) => !OWN.includes(n)))].sort();
  notes.push(`${hits.length} Google Analytics request(s) caught and stopped (to ${[...new Set(hits.map((h) => h.to))].join(', ') || 'nowhere'}), carrying ${mine} of our own events` + (auto.length ? ` and Google's automatic ones (${auto.join(', ')})` : '') +
    (others.length ? `; ${others.length} other outside request(s) stopped (${[...new Set(others)].slice(0, 4).join(', ')})` : ''));
} catch (e) {
  fail('the check stopped: ' + e.message);
}

ws.close(); proc.kill(); server.close();
try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
for (const n of notes) console.log('  ' + n);
for (const p of problems) console.log('FAIL analytics: ' + p);
console.log(`analytics check on the built pages${!everOnline ? ' (Google\'s tag file not reached: real requests not checked)' : allOnline ? ', with real outgoing requests' : ' (Google\'s tag file stopped answering part of the way: real requests only partly checked)'}: ${problems.length} problem(s).`);
process.exit(problems.length ? 1 : 0);
