// The website check for the team (2026-12-25). It reads one home page and prints the three things to fix first.
//
//   node scripts/site-check.mjs example.com
//   node scripts/site-check.mjs example.com --save C:/somewhere/visits --html C:/somewhere/report.html --picture C:/somewhere/report.png
//   node scripts/site-check.mjs example.com --from C:/somewhere/visits        run again on what was saved, without visiting
//   node scripts/site-check.mjs --built dist                                  our own home page, from the built files
//
// --asked   only when the owner asked us: the home page is read even if robots.txt shuts out all robots.
// --save    keeps what the visit returned. Saved already? Then the saved copy is used: we never visit a website twice for a changed rule.
// --json    the report as data.
// Results never go into this folder: the website repo is public. One website at a time, a pause between requests, no second page, no pictures, no scripts.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cleanTyped } from '../src/lib/site-address.js';
import { runCheck } from '../src/lib/site-check.js';
import { heads } from '../src/data/site-check-words.js';
import { makeFetch } from './site-check-fetch.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PAUSE = 1000; // between two requests to a website that did not ask us to come

/* ---------- What a visit returned: saving it, and running again from it ---------- */

/** A place for results, never inside this public repo (also not through a link to it). */
export function outside(target) {
  let real = path.resolve(target);
  for (let up = real, rest = ''; ; rest = path.join(path.basename(up), rest), up = path.dirname(up)) {
    if (fs.existsSync(up)) { real = path.join(fs.realpathSync.native(up), rest); break; }
    if (path.dirname(up) === up) break;
  }
  const from = path.relative(fs.realpathSync.native(REPO).toLowerCase(), real.toLowerCase());
  if (!from || (!from.startsWith('..') && !path.isAbsolute(from))) throw new Error('Keep results out of the website folder: it is public. Choose another folder.');
  return real;
}
/** The folder of one website. The host comes out of the address filter, so it holds only letters, digits, dots and hyphens. A website in a folder of a shared
    address (path) gets a name of its own: its letters and digits, and a short sum of the whole path, so two of them never share a folder. */
const folderOf = (base, { host, path: at = '/' }) => path.join(base, 'site-' + host + (at === '/' ? '' : `${at.replace(/[^a-z0-9]+/gi, '-').slice(0, 24)}-${createHash('sha256').update(at).digest('hex').slice(0, 32)}`));

export function saveVisit(base, site, visit, answers) {
  const dir = folderOf(base, site);
  fs.mkdirSync(dir, { recursive: true });
  const requests = answers.map(({ bytes, ...a }, i) => {
    if (!bytes?.length) return a;
    const body = String(i + 1).padStart(2, '0') + '.body';
    fs.writeFileSync(path.join(dir, body), bytes);
    return { ...a, body };
  });
  fs.writeFileSync(path.join(dir, 'visit.json'), JSON.stringify({ ...visit, host: site.host, path: site.path || '/', requests }, null, 1));
}
export function readVisit(base, site) {
  const file = path.join(folderOf(base, site), 'visit.json');
  if (!fs.existsSync(file)) return null;
  const visit = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (visit.host !== site.host || (visit.path || '/') !== (site.path || '/')) return null; // somebody renamed a folder: never another website's report
  const answers = new Map();
  for (const r of visit.requests) answers.set(r.url, [...(answers.get(r.url) || []), r]);
  return {
    ...visit,
    async fetch(url) { // the same answers as on the day of the visit. Something we never asked for is "not checked", not a new visit.
      const all = answers.get(url), r = all?.length > 1 ? all.shift() : all?.[0]; // asked twice that day: the answers in the same order
      if (!r) throw Object.assign(new Error('not saved'), { code: 'NOT_SAVED' });
      if (r.why) throw Object.assign(new Error(r.why), { code: { slow: 'SLOW', private: 'ADDRESS_REFUSED', unreadable: 'ODD_CODING' }[r.why] || r.code });
      const bytes = r.body ? fs.readFileSync(path.join(folderOf(base, site), path.basename(r.body))) : Buffer.alloc(0);
      const res = new Response([204, 205, 304].includes(r.status) ? null : r.cut ? Buffer.concat([bytes, Buffer.from(' ')]) : bytes, { status: r.status, headers: r.headers });
      if (r.chain === false) res.chain = 'incomplete';
      return res;
    },
  };
}

/** Our own built website, read as if it stood at example.com (the check never fetches our own live website). */
export function builtSite(dist, own = 'https://seoxpert.my') {
  const types = { '.txt': 'text/plain', '.xml': 'application/xml' };
  return async (url) => {
    const u = new URL(url);
    if (u.protocol === 'http:') return new Response(null, { status: 301, headers: { location: 'https://example.com' + u.pathname } });
    const file = path.join(dist, u.pathname === '/' ? 'index.html' : path.basename(u.pathname));
    if (!fs.existsSync(file)) return new Response('', { status: 404 });
    return new Response(fs.readFileSync(file, 'utf8').replaceAll(own, 'https://example.com'), { headers: { 'content-type': types[path.extname(file)] || 'text/html; charset=utf-8' } });
  };
}

/* ---------- The report ---------- */

/** The heading and the line under it. */
export function headline(r) {
  if (r.kind === 'stopped') return [r.title, r.text];
  if (r.kind === 'fix_first') return [heads.first, heads.firstText];
  const n = r.top.length, unsure = r.unchecked.some((x) => ['secure', 'google_tag', 'google_robots'].includes(x.id));
  // "In good shape" only when the important things were seen, and when the page has all its parts (a builder may have no place for a description, but it is missed all the same)
  const polish = r.top.every((t) => t.small) && !unsure && !r.looks.some((x) => ['builder_fields', 'says_soon'].includes(x.id));
  if (n === 3) return polish ? [heads.polish, heads.polishText + (r.looks.length ? ' ' + heads.noneLooks : '')] : [heads.three, heads.threeText + (unsure ? ' ' + heads.partlyText : '')];
  if (!n && unsure) return [heads.partly, heads.partlyText];
  if (!n) return [heads.none, (r.looks.length ? heads.noneLooks + ' ' : '') + heads.noneText];
  const rest = unsure ? heads.partlyText + (r.looks.length ? ' ' + heads.noneLooks : '') : r.looks.length ? heads.fewLooks : r.unchecked.length ? heads.fewPartly : heads.fewText;
  if (polish) return [heads.polish, `${heads.polishText} ${rest}`];
  return [n === 2 ? heads.two : heads.one, rest];
}

const verb = (r) => (r.kind === 'report' ? 'read' : 'tried'); // when nothing opened, we only tried
const oneLine = (t) => `${t.title}${t.small ? ` (${heads.small.toLowerCase()})` : ''}. ${t.saw}`;

export function asText(r, when) {
  const out = [], [title, line] = headline(r);
  out.push(`${r.final || r.host || ''}${when ? `   ${verb(r)} ${when}` : ''}   rules ${r.rules}`.trim(), '', title.toUpperCase(), line, '');
  (r.top || []).forEach((t, i) => out.push(`${i + 1}. ${t.title}${t.small ? ` (${heads.small.toLowerCase()})` : ''}`, `   ${heads.saw}: ${t.saw}`, `   ${heads.why}: ${t.why}`, `   ${heads.how}: ${t.how}`, ''));
  const list = (name, items) => { if (items?.length) out.push(name, ...items.map((x) => '  - ' + x), ''); };
  list(heads.more, r.more?.map(oneLine));
  list(`${heads.passed} (${r.passed?.length})`, r.passed?.map((x) => x.text));
  list(heads.looks, r.looks?.map((x) => x.text));
  list(heads.extras, r.extras?.map((x) => x.text));
  list(heads.unchecked, r.unchecked?.map((x) => x.text));
  if (r.kind === 'report') out.push(heads.end);
  return out.join('\n').trimEnd();
}

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** One simple page. Everything that came from a website goes through esc(), and the page may load and run nothing at all. */
export function asHtml(r, when) {
  const [title, line] = headline(r);
  const list = (name, items, cls = '') => (items?.length ? `<section class="list ${cls}"><h2>${esc(name)}</h2><ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : '');
  const cards = (r.top || []).map((t, i) => `<li class="card"><div class="n" aria-hidden="true">${i + 1}</div><div><h2>${esc(t.title)}${t.small ? ` <span>${esc(heads.small)}</span>` : ''}</h2><dl><dt>${esc(heads.saw)}</dt><dd>${esc(t.saw)}</dd><dt>${esc(heads.why)}</dt><dd>${esc(t.why)}</dd><dt>${esc(heads.how)}</dt><dd>${esc(t.how)}</dd></dl></div></li>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Website check: ${esc(r.host || 'no address')}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f1fb;color:#2b2333;font:16px/1.55 Inter,"Segoe UI",Arial,sans-serif;overflow-wrap:anywhere}
main{max-width:860px;margin:0 auto;padding:32px 20px 28px}.k{margin:0;color:#7b18c1;font-weight:700;font-size:14px}h1{margin:4px 0 6px;font:700 30px/1.2 Sora,"Segoe UI",Arial,sans-serif;color:#2a0a45}.sub{margin:0 0 20px}
ol{list-style:none;margin:0;padding:0}.card{display:flex;gap:16px;background:#fff;border:1px solid #e6d8f3;border-radius:16px;padding:20px;margin:0 0 14px}.n{flex:none;width:36px;height:36px;border-radius:50%;background:#7b18c1;color:#fff;font-weight:700;display:grid;place-items:center}
h2{margin:4px 0 10px;font:700 19px/1.3 Sora,"Segoe UI",Arial,sans-serif;color:#2a0a45}h2 span{display:inline-block;font:600 12px/1 Inter,"Segoe UI",Arial,sans-serif;color:#5b1391;background:#f1e5fb;border-radius:99px;padding:6px 10px;vertical-align:2px}
dl{margin:0}dt{font-weight:700;font-size:14px;color:#5b1391}dd{margin:0 0 8px}dd:last-child{margin:0}.list{background:#fff;border:1px solid #e6d8f3;border-radius:16px;padding:16px 20px;margin:0 0 14px}.list h2{font-size:16px;margin:0 0 6px}ul{margin:0;padding-left:20px}
.ok ul{columns:2;column-gap:32px}.ok li{break-inside:avoid}.end{font-size:14px;color:#5d5268;margin:18px 0 0}@media(max-width:620px){.card{flex-direction:column;gap:8px}.ok ul{columns:1}h1{font-size:25px}}
</style></head><body><main>
<p class="k">Website check by SEOXpert</p><h1>${esc(title)}</h1><p class="sub"><b>${esc(r.final || r.host || '')}</b><br>${esc(line)}</p>
<ol>${cards}</ol>
${list(heads.more, r.more?.map(oneLine))}${list(heads.passed, r.passed?.map((x) => x.text), 'ok')}${list(heads.looks, r.looks?.map((x) => x.text))}${list(heads.extras, r.extras?.map((x) => x.text))}${list(heads.unchecked, r.unchecked?.map((x) => x.text))}
<p class="end">${r.kind === 'report' ? esc(heads.end) + '<br>' : ''}${when ? (verb(r) === 'read' ? 'Read ' : 'Tried ') + esc(when) + '. ' : ''}Rules ${esc(r.rules)}.</p>
</main></body></html>
`;
}

/* ---------- The picture: the Chrome that the page checks use too (same places as check-contrast.mjs), no package ---------- */

function findChrome() {
  const list = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'];
  const pw = path.join(os.homedir(), process.platform === 'win32' ? 'AppData/Local/ms-playwright' : '.cache/ms-playwright');
  if (fs.existsSync(pw)) for (const d of fs.readdirSync(pw).filter((x) => /^chromium-\d+$/.test(x)).sort().reverse())
    list.push(path.join(pw, d, 'chrome-win64', 'chrome.exe'), path.join(pw, d, 'chrome-win', 'chrome.exe'), path.join(pw, d, 'chrome-linux', 'chrome'), path.join(pw, d, 'chrome-linux64', 'chrome'));
  return list.find((p) => p && fs.existsSync(p));
}

/** Takes a picture of our own report file. Chrome gets no way to the internet: every name leads nowhere. */
export async function takePicture(htmlFile, picture, wide = 900) {
  const chrome = findChrome();
  if (!chrome) throw new Error('No Chrome found (set CHROME_PATH). The report itself is fine.');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sx-check-'));
  const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const address = await new Promise((done, stop) => {
      let said = ''; const timer = setTimeout(() => stop(new Error('Chrome did not start')), 20000);
      proc.on('error', stop);
      proc.stderr.on('data', (d) => { said += d; const m = said.match(/DevTools listening on ws:\/\/[^:]+:(\d+)/); if (m) { clearTimeout(timer); done(`http://127.0.0.1:${m[1]}`); } });
    });
    const tab = (await (await fetch(address + '/json/list')).json()).find((t) => t.type === 'page');
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((done) => ws.addEventListener('open', done));
    let id = 0; const waiting = new Map();
    let loaded; const ready = new Promise((done) => { loaded = done; });
    ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m.result); waiting.delete(m.id); } else if (m.method === 'Page.loadEventFired') loaded(); });
    const send = (method, params = {}) => new Promise((done) => { waiting.set(++id, done); ws.send(JSON.stringify({ id, method, params })); });
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: wide, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: pathToFileURL(htmlFile).href });
    await ready;
    const { cssContentSize: size } = await send('Page.getLayoutMetrics');
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: wide, height: Math.ceil(size.height), scale: 1 } });
    fs.writeFileSync(picture, Buffer.from(data, 'base64'));
    ws.close();
  } finally {
    const gone = new Promise((done) => proc.once('exit', done));
    proc.kill();
    await Promise.race([gone, new Promise((done) => setTimeout(done, 5000))]);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the temp folder is cleaned by the computer */ }
  }
}

/* ---------- The command ---------- */

const HELP = `The website check, for the team. It reads one home page and prints the three things to fix first.

  node scripts/site-check.mjs example.com
      --html <file>      also write the report as a page
      --picture <file>   also write it as a picture (.png)
      --save <folder>    keep what the visit returned (used again next time)
      --from <folder>    run on a saved visit, without going to the website
      --json <file>      the report as data
      --asked            the owner asked us: read it even if robots.txt shuts out all robots
      --built <folder>   our own home page, from the built files (dist)

Results go to a folder outside this one: the website folder is public.`;

/** `fetch` and `sleep` are handed in by the tests. */
export async function main(args, { fetch = makeFetch(), sleep = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  const options = {};
  let typed;
  for (let i = 0; i < args.length; i++) {
    const m = /^--(\w+)$/.exec(args[i]);
    if (!m) { if (typed !== undefined) throw new Error('One website at a time, please.'); typed = args[i]; }
    else if (m[1] === 'asked' || m[1] === 'help') options[m[1]] = true;
    else if (['html', 'picture', 'save', 'from', 'json', 'built'].includes(m[1])) { if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`--${m[1]} needs a name after it.`); options[m[1]] = args[++i]; }
    else throw new Error('Unknown option: ' + args[i]);
  }
  if (options.help || (!typed && !options.built)) return HELP;
  for (const key of ['html', 'picture', 'save', 'json']) if (options[key]) options[key] = outside(options[key]);

  let report, when;
  const site = options.built ? null : cleanTyped(typed);
  const saved = site?.ok && (options.from || options.save) ? readVisit(path.resolve(options.from || options.save), site) : null;
  if (options.built) report = await runCheck('example.com', { fetch: builtSite(options.built) });
  else if (saved) { when = saved.when; report = await runCheck(saved.typed, { fetch: saved.fetch, gentle: saved.gentle }); }
  else if (options.from && site.ok) throw new Error('There is no saved visit of that website in this folder.');
  else {
    const answers = [], gentle = !options.asked;
    when = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kuala_Lumpur' }).slice(0, 16);
    report = await runCheck(typed, { fetch, gentle, note: (a) => answers.push(a), wait: () => sleep(PAUSE) });
    if (!answers.length) when = undefined; // refused before any visit
    else if (options.save) saveVisit(options.save, site, { typed, gentle, when, rules: report.rules }, answers);
  }

  const files = [];
  const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
  if (options.json) { write(options.json, JSON.stringify({ when, ...report }, null, 1)); files.push(options.json); }
  if (options.html) { write(options.html, asHtml(report, when)); files.push(options.html); }
  if (options.picture) {
    const page = options.html || path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sx-report-')), 'report.html');
    if (!options.html) write(page, asHtml(report, when));
    fs.mkdirSync(path.dirname(options.picture), { recursive: true });
    await takePicture(page, options.picture);
    if (!options.html) fs.rmSync(path.dirname(page), { recursive: true, force: true });
    files.push(options.picture);
  }
  return asText(report, when) + (saved ? '\n\nThis comes from the saved visit. The website was not opened again.' : '') + (files.length ? '\n\nWritten:\n' + files.map((f) => '  ' + f).join('\n') : '');
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync.native(process.argv[1]).toLowerCase() === fs.realpathSync.native(self).toLowerCase()) {
  main(process.argv.slice(2)).then((text) => console.log(text), (error) => { console.error(error.message); process.exitCode = 1; });
}
