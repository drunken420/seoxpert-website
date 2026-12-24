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
// How a Google Analytics request is stopped: the test browser answers it itself with an empty "204" (what Google answers)
// and the request never leaves this PC. It is NOT aborted: when a hit fails, Google's tag sends the same hit again to its
// spare address (www.google.com/g/collect), so every event would be seen twice and "once" could not be checked.
// A second lock: the test browser is started unable to find Google's collecting servers or WhatsApp at all (NOWHERE
// below), so even a request that slipped past the catcher could not arrive.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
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
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(dist, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(path.normalize(dist)) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

// Default deny, including popups and any new collection host. Only the build and the tag script need DNS.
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
const secrets = ['Example Person', 'example.person', 'Example Bakery', 'about cakes', '60123456789', '345 6789', 'hello from a reader', 'cs_test_example', 'ExamplePrivateQuery'];
const OWN = ['button_click', 'whatsapp_click', 'call_click', 'generate_lead']; // the events our own scripts send

const hits = [];    // Google Analytics requests caught and stopped: { names: [event names], text }
const jumps = [];   // jumps to WhatsApp that were stopped
const posts = [];   // the form's and the chat's own requests, answered here: { path, body }
const others = [];  // every other request that tried to leave this PC, stopped
let tagAsked = 0;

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
  if (u.origin === base) {
    if (!u.pathname.startsWith('/api/')) return send('Fetch.continueRequest', { requestId }); // a file of the built site
    posts.push({ path: u.pathname, method: request.method, body: request.postData || '' });
    if (post && u.pathname === '/api/contact') return reply(requestId, 200, 'application/json', JSON.stringify({ ok: true }));
    if (post && u.pathname === '/api/chat') return reply(requestId, 200, 'application/json', JSON.stringify(chatAnswer));
    return reply(requestId, 503, 'application/json', JSON.stringify({ ok: false, error: 'off' })); // payments and the rest: not set up here
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return send('Fetch.continueRequest', { requestId }); // about:, data:, blob:
  // Google's tag file: the one outside file this test lets through, because it is what builds the real requests.
  if (u.hostname === 'www.googletagmanager.com' && request.method === 'GET' && /^\/gtag\/(js|destination)$/.test(u.pathname)) { tagAsked++; return send('Fetch.continueRequest', { requestId }); }
  if (isGoogleHit(u)) {
    const body = request.postData || '', names = [];
    if (u.searchParams.get('en')) names.push(u.searchParams.get('en'));
    for (const line of body.split(/\r?\n/)) { const n = new URLSearchParams(line).get('en'); if (n) names.push(n); }
    hits.push({ names, to: u.hostname + u.pathname, text: request.url + '\n' + body + '\n' + plain(request.url) + '\n' + plain(body), unread: request.hasPostData && request.postData === undefined });
    const from = request.headers.Origin || request.headers.origin; // answered here (see the top of this file); never sent on
    return send('Fetch.fulfillRequest', { requestId, responseCode: 204, responseHeaders: from ? [{ name: 'access-control-allow-origin', value: from }, { name: 'access-control-allow-credentials', value: 'true' }] : [] });
  }
  if (u.hostname === 'challenges.cloudflare.com') return reply(requestId, 200, 'text/javascript', spamCheck);
  if (/(^|\.)wa\.me$/.test(u.hostname)) { jumps.push(request.url); return send('Fetch.failRequest', { requestId, errorReason: 'Aborted' }); }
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
async function open(p) {
  seen.length = 0;
  await send('Page.navigate', { url: base + p });
  for (let i = 0; i < 300 && !seen.includes('Page.loadEventFired'); i++) await sleep(50);
  await sleep(200);
}
// A real press with the mouse in the middle of the element, the way a visitor's click arrives.
async function tap(selector, label) {
  const find = `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.getClientRects().length)`;
  if (!(await run(`(() => { const el = ${find}; if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); return true; })()`))) throw new Error(label + ': not on the page, or hidden');
  await sleep(200);
  const at = await run(`(() => { const el = ${find}, r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { x, y, free: !!top && (top === el || el.contains(top)), over: top ? top.tagName.toLowerCase() + '.' + top.className : 'nothing' }; })()`);
  if (!at.free) throw new Error(label + ': covered by ' + at.over);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 });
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

let online = false;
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

try {
  if (interception.error) throw new Error('Could not intercept requests: ' + interception.error.message);
  // ---- The contact page: the tag, our two links, the form and the chat ----
  await open('/contact/');
  const own = await run(`({ wa: document.body.dataset.wa || '', tel: document.body.dataset.tel || '', gtag: typeof window.gtag })`);
  if (own.gtag !== 'function') fail(`/contact/: window.gtag is ${own.gtag}, not a function, so no event can reach Google Analytics`);
  if (!/^\d{8,15}$/.test(own.wa) || !/^\+\d{8,15}$/.test(own.tel)) fail(`/contact/: <body> does not carry our WhatsApp and phone number (data-wa "${own.wa}", data-tel "${own.tel}")`);
  for (let i = 0; i < 150 && !online; i++) { online = await run(`!!window.google_tag_manager`); if (!online) await sleep(100); }
  if (online) { for (let i = 0; i < 100 && !hits.some((h) => h.names.includes('page_view')); i++) await sleep(100); }
  if (online && !hits.some((h) => h.names.includes('page_view'))) fail('/contact/: Google\'s tag file loaded, but no page view left for Google Analytics');
  if (!online) {
    const text = `Google's tag file could not be reached (${tagAsked ? 'asked for, no answer' : 'the page never asked for it'}): the real outgoing requests were NOT checked, only what the page hands to gtag().`;
    if (strict || tagAsked === 0) fail(text); else console.log('WARN analytics check: ' + text + ' Run it again with the internet on; STRICT=1 fails on this.');
  }

  const jumpsBefore = jumps.length;
  await action('WhatsApp tap', { button_click: 1, whatsapp_click: 1 }, () => tap('main a[href^="https://wa.me/"]', 'WhatsApp link on the contact page'));
  if (jumps.length !== jumpsBefore + 1 || jumps.at(-1) !== 'https://wa.me/' + own.wa) fail(`WhatsApp tap: expected one stopped jump to https://wa.me/${own.wa}, saw ${jumps.slice(jumpsBefore).join(', ') || 'none'}`);
  await action('phone tap', { button_click: 1, call_click: 1 }, () => tap('main a[href^="tel:"]', 'phone link on the contact page'));

  // A prepared message must still open in WhatsApp, but Google's automatic outbound click must not copy it.
  await run(`document.querySelector('main a[href^="https://wa.me/"]').search = '?text=ExamplePrivateQuery'`);
  await action('WhatsApp with a message', { button_click: 1, whatsapp_click: 1 }, () => tap('main a[href^="https://wa.me/"]', 'WhatsApp with a message'));
  if (jumps.at(-1) !== 'https://wa.me/' + own.wa + '?text=ExamplePrivateQuery') fail('WhatsApp message did not reach the intercepted destination');
  await run(`document.querySelector('main a[href^="https://wa.me/"]').href = 'https://wa.me/60123456789?text=ExamplePrivateQuery'`);
  await action('WhatsApp for someone else', { button_click: 1 }, () => tap('main a[href^="https://wa.me/"]', 'another WhatsApp number'));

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
  await open('/blog/whatsapp-link-malaysia/');
  if (online) for (let i = 0; i < 150 && !(await run(`!!window.google_tag_manager`)); i++) await sleep(100);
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
console.log(`analytics check on the built pages${online ? ', with real outgoing requests' : ' (Google\'s tag file not reached: real requests not checked)'}: ${problems.length} problem(s).`);
process.exit(problems.length ? 1 : 0);
