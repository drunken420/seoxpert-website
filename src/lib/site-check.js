// The website check itself (2026-12-25, step 1, private: no page, no Function and no setting uses it yet).
// It reads ONE page, the home page, and a few small public files, and says what to fix first. Rules decide; fixed sentences explain. No AI.
//
//   runCheck(typed, { fetch, ... })  reads a website and gives the report. Every request goes through the `fetch` that is handed in.
//   readPage(html)                   what the rules need to know about a page
//   readRobots(text) / robotsSay()   what a robots.txt says to one robot
//   judge(facts)                     facts -> report. No request, no clock, no chance: the same facts always give the same report.
//
// Nothing here comes from Node or Cloudflare, so the team command (scripts/site-check.mjs) and a later Function use this same file.
// Text from a website is a stranger's text: it is read, cleaned and quoted. It is never run and never followed as an instruction.
// Changed a rule? Move RULES, and add an Example of the case to scripts/check-site-check.mjs.
import { cleanTyped, checkAddress } from './site-address.js';
import { aiReaders, findings, fixFirst, looks, extras, passes, unchecked, stops, certReasons, tongues, heads } from '../data/site-check-words.js';

export const RULES = '2026-12-25.3';
export const READER = 'SEOXpertSiteCheck/1.0 (+https://seoxpert.my/)';
const OUR_NAME = 'seoxpertsitecheck';

export const LIMITS = {
  hops: 5, // redirects on the way to the home page
  fileHops: 2, // redirects on the way to a small file
  each: 8000, // ms for one request, with its body
  total: 20000, // ms for the whole check, pauses not counted
  requests: 20,
  page: 1024 * 1024,
  robots: 512 * 1024,
  file: 64 * 1024,
};

/* ---------- Text ---------- */

/** A value read from a website, made safe to print: one line, no control or invisible characters, cut to a length. */
export function plain(text, max = 160) {
  const t = String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]|[\u{e0000}-\u{e007f}]/gu, '').replace(/\s+/g, ' ').trim();
  const all = [...t];
  return all.length > max ? all.slice(0, max - 1).join('').trim() + '…' : t;
}

const fill = (sentence, values = {}) => sentence.replace(/\{(\w+)\}/g, (all, key) => (key in values ? String(values[key]) : ''));

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', bull: '•', middot: '·', raquo: '»', laquo: '«', copy: '©', reg: '®', trade: '™', eacute: 'é', times: '×', ensp: ' ', emsp: ' ', thinsp: ' ', zwnj: '', zwj: '', shy: '' };
/** &amp; and friends. One pass, so "&amp;lt;" stays "&lt;". */
export const decode = (text) => String(text).replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));?/gi, (all, dec, hex, name) => {
  if (name) return NAMED[name] ?? NAMED[name.toLowerCase()] ?? all;
  const n = dec ? +dec : parseInt(hex, 16);
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ';
});

// Writing without spaces between words (Chinese, Japanese, Thai, Lao, Khmer, Burmese): two characters count as one word.
const DENSE = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]|[\u{20000}-\u{3ffff}]/gu;
export function countWords(text) {
  const dense = (text.match(DENSE) || []).length;
  return Math.ceil(dense / 2) + (text.replace(DENSE, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’.-]*/gu) || []).length;
}
// Chinese, Japanese and Korean characters are twice as wide on Google, so they count as two: a 12-character Chinese title is not "very short".
const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3040-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|[\u{20000}-\u{3ffff}]/gu;
export const width = (text) => [...text].length + (text.match(WIDE) || []).length;

/* ---------- The page reader ---------- */

// Elements whose inside is not page text. The first group swallows everything up to its end tag, as in a browser, even when that is missing.
const RAW = new Set(['script', 'style', 'noscript', 'title', 'textarea', 'iframe', 'xmp', 'noembed', 'noframes']);
const SKIP = new Set(['svg', 'template', 'select', 'math']);
const INLINE = new Set(['abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'em', 'font', 'i', 'ins', 'kbd', 'mark', 'q', 's', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr']);
const SHELLS = new Set(['root', 'app', '__next', '__nuxt', '___gatsby', 'app-root', 'q-app', 'main-app']);
const CONTACT = /^\s*(tel:|mailto:|sms:|whatsapp:|(https?:)?\/\/(www\.)?(wa\.me|wa\.link|(api\.|web\.|chat\.)?whatsapp\.com|(www\.)?wasap\.my|m\.me|t\.me|line\.me)\b)/i;
const FORWARDS = /(?:^|[^.\w$])(?:(?:window|document|self|top|parent)\.)?location(?:(?:\.href)?\s*=[^=]|\.(?:replace|assign)\s*\()/; // this window, not "opener.location"
const DOOR = 30000; // a page that only sends people on is small: a big page with such a line in one of its scripts does something else with it

const PHONES = /screen\.width|innerWidth|iphone|ipod|android/i; // together with FORWARDS in one small script: phones are sent to another address
const NOTHING = /^(image|img|photo|picture|pic|gambar|my photo|untitled|\d+|[^/]{0,200}\.(jpe?g|png|gif|webp|svg|avif)|(img|dsc|image|photo|picture)[-_ ]?\d+)$/i; // a picture description that describes nothing
const SPACER = /(^|\/)(spacer|blank|pixel|dot|line|clear|transparent)[-_]?\d*\.(gif|png|jpe?g|svg)$/i;
// Website builders that write the page code themselves, so the owner can't make it smaller by hand. Known by the addresses their pages load from.
const BUILDER = /static\.wixstatic\.com|static\.parastorage\.com|cdn\.shopify\.com|static1\.squarespace\.com|\.easystore\.co\/|www\.blogger\.com\/static|\.googleusercontent\.com\/sitesv/i;

/** The attributes of one tag, starting after its name. Gives back where the tag ends (-1 when it never does). */
function readTag(html, i) {
  const attrs = {};
  const n = html.length;
  const space = (c) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f';
  while (i < n) {
    while (i < n && (space(html[i]) || html[i] === '/')) i++;
    if (i >= n) break;
    if (html[i] === '>') return { attrs, end: i + 1, closed: html[i - 1] === '/' };
    const from = i;
    if (html[i] === '=') i++; // an odd "=" starts a name, as in a browser
    while (i < n && !space(html[i]) && html[i] !== '/' && html[i] !== '>' && html[i] !== '=') i++;
    const name = html.slice(from, i).toLowerCase();
    while (i < n && space(html[i])) i++;
    let value = '';
    if (html[i] === '=') {
      i++;
      while (i < n && space(html[i])) i++;
      const quote = html[i];
      if (quote === '"' || quote === "'") {
        const to = html.indexOf(quote, i + 1);
        if (to < 0) return { attrs, end: -1 };
        value = html.slice(i + 1, to); i = to + 1;
      } else {
        const start = i;
        while (i < n && !space(html[i]) && html[i] !== '>') i++;
        value = html.slice(start, i);
      }
    }
    if (!Object.hasOwn(attrs, name)) attrs[name] = value;
  }
  return { attrs, end: -1 };
}

/** Does this link let people reach the owner? Some website builders wrap every link in one of their own (…/url?q=https%3A%2F%2Fwa.me%2F…). */
function reaches(href) {
  if (CONTACT.test(href)) return true;
  const inner = /[?&](?:q|u|url|to|target)=([^&#]{5,2000})/i.exec(href.slice(0, 4000));
  if (!inner) return false;
  try { return CONTACT.test(decodeURIComponent(inner[1])); } catch { return false; }
}

// Little words that nearly every text holds. Enough to tell Malay from English, which is all this is for.
const LITTLE = {
  ms: new Set('dan yang untuk dengan di kami anda ini atau kepada dari daripada adalah tidak boleh akan pada lebih sahaja hubungi kini juga serta oleh itu ada saya kita'.split(' ')),
  en: new Set('the and of to for with our your is are you we in on from or that this by at be can as it'.split(' ')),
};
/** The language most of the words are in: "zh", "ms" or "en", or null when that is not clear. */
export function speaks(text) {
  const t = text.slice(0, 200000).toLowerCase();
  const han = (t.match(/\p{Script=Han}/gu) || []).length;
  const words = t.match(/[a-z]+/g) || [];
  const n = { ms: 0, en: 0 };
  for (const w of words) { if (LITTLE.ms.has(w)) n.ms++; else if (LITTLE.en.has(w)) n.en++; }
  if (han >= 50 && (han > words.length * 3 || (han > words.length * 1.5 && n.en + n.ms < words.length / 10))) return 'zh'; // in the second case the Latin words are names and addresses
  if (han > words.length) return null;
  if (n.ms >= 20 && n.ms >= n.en * 2) return 'ms';
  if (n.en >= 20 && n.en >= n.ms * 2) return 'en';
  return null;
}

/** What the rules need from a page. One pass from start to end: it never looks back, so a strange page can't make it slow. */
export function readPage(html) {
  const low = html.replace(/[A-Z]+/g, (s) => s.toLowerCase()); // only A-Z, so every position stays the same
  const page = { title: null, description: null, robots: [], viewport: null, canonical: null, share: false, facts: false, lang: null, h1: [], images: 0, bare: 0, told: 0, links: 0, contact: false, reach: null, name: null, descriptions: 0, headDone: false, builder: false, pasted: 0, photos: 0, scripts: 0, shell: false, forwards: false, frames: 0, password: false, refresh: null, mobileTwin: false, text: '', words: 0 };
  const text = [], described = [];
  const pictures = new Map(); // one entry for each different picture: the same file ten times is one picture
  const gone = new Set(); // end tags that do not come any more
  let h1 = null, h1Alt = '', form = null, i = 0;
  const endTag = (name, from) => {
    if (gone.has(name)) return -1;
    for (let at = low.indexOf('</' + name, from); at >= 0; at = low.indexOf('</' + name, at + 2)) {
      const c = low[at + name.length + 2];
      if (c === undefined || c === '>' || c === '/' || /\s/.test(c)) return at;
    }
    gone.add(name);
    return -1;
  };
  const say = (t) => { text.push(t); if (h1 !== null) h1 += t; };
  const formDone = () => { if (form && (form.area || form.named || form.boxes > 1) && !form.password) page.contact = true; form = null; };

  while (i < html.length) {
    const at = html.indexOf('<', i);
    if (at < 0) { say(html.slice(i)); break; }
    if (at > i) say(html.slice(i, at));
    const c = low[at + 1];
    if (c === '!' || c === '?') {
      if (html.startsWith('<!--', at)) {
        if (html[at + 4] === '>') i = at + 5;
        else { const to = html.indexOf('-->', at + 4); i = to < 0 ? html.length : to + 3; }
      } else { const to = html.indexOf('>', at); i = to < 0 ? html.length : to + 1; }
      continue;
    }
    const ending = c === '/';
    const start = ending ? at + 2 : at + 1;
    if (!(low[start] >= 'a' && low[start] <= 'z')) {
      if (ending) { const to = html.indexOf('>', at); i = to < 0 ? html.length : to + 1; }
      else { say('<'); i = at + 1; }
      continue;
    }
    let to = start;
    while (to < low.length && !/[\s/>]/.test(low[to])) to++;
    const name = low.slice(start, to);
    const tag = readTag(html, to);
    if (tag.end < 0) break; // the page stops inside a tag
    i = tag.end;
    if (!INLINE.has(name)) say(' ');
    if (ending ? name === 'head' : name === 'body') page.headDone = true;
    if (ending) {
      if (name === 'h1' && h1 !== null) { page.h1.push(plain(decode(h1)) || h1Alt); h1 = null; }
      if (name === 'form') formDone();
      continue;
    }
    const a = tag.attrs;
    if (a.id && SHELLS.has(a.id.toLowerCase()) || name === 'app-root') page.shell = true;
    if ('itemscope' in a) page.facts = true;

    if (RAW.has(name) || (SKIP.has(name) && !tag.closed)) {
      const stop = endTag(name, i);
      const inside = stop < 0 ? html.slice(i) : html.slice(i, stop);
      if (name === 'title') { if (page.title === null) page.title = plain(decode(inside), 1000); }
      else if (name === 'iframe') page.frames++;
      else if (name === 'textarea') { if (form) form.area = true; }
      else if (name === 'script') {
        if (a.src) page.scripts++;
        else if (/ld\+json/i.test(a.type || '')) { try { if (JSON.parse(inside)) page.facts = true; } catch { /* a broken block helps nobody */ } }
        else {
          const code = inside.slice(0, 5000), goes = FORWARDS.test(code);
          if (goes && PHONES.test(code)) page.mobileTwin = true;
          else if (goes && html.length < DOOR) page.forwards = true;
          if (/'isMobileRequest': false/.test(inside)) page.mobileTwin = true; // the page says itself that phones get their own version
        }
      }
      if (stop >= 0) i = stop; // the end tag itself is read next
      else if (RAW.has(name)) break;
      continue;
    }
    if (name === 'html') { page.lang = plain(decode(a.lang || a['xml:lang'] || ''), 40) || null; }
    else if (name === 'meta') {
      const key = (a.name || a.property || '').trim().toLowerCase();
      const value = decode(a.content || '');
      if (key === 'description') { const d = plain(value, 2000); if (d && !described.includes(d)) described.push(d); }
      else if (key === 'og:site_name') page.name = page.name || plain(value, 200) || null;
      else if (key === 'robots' || key === 'googlebot') page.robots.push(value.toLowerCase());
      else if (key === 'viewport') page.viewport = plain(value, 200);
      else if (key === 'og:image' || key === 'og:image:url' || key === 'twitter:image') { if (value.trim()) page.share = true; }
      else if ((a['http-equiv'] || '').trim().toLowerCase() === 'refresh' && !page.refresh) {
        const m = /^\s*(\d+)(?:\.\d*)?\s*[;,]\s*(?:url\s*=\s*)?["']?([^"']+)/i.exec(value);
        if (m) page.refresh = { after: +m[1], to: m[2].trim() };
      }
    } else if (name === 'link') {
      const rel = (a.rel || '').toLowerCase().split(/\s+/);
      const href = decode(a.href || '').trim();
      if (rel.includes('canonical') && href && page.canonical === null) page.canonical = href;
      if (rel.includes('alternate') && /max-width/i.test(a.media || '')) page.mobileTwin = true;
    } else if (name === 'h1') {
      if (h1 !== null) page.h1.push(plain(decode(h1)) || h1Alt);
      h1 = ''; h1Alt = '';
    } else if (name === 'img') {
      const dot = /^[01](px)?$/.test((a.width || '').trim()) || /^[01](px)?$/.test((a.height || '').trim()); // a counting dot, not a picture
      const from = [a['data-src'], a['data-lazy-src'], a['data-original'], a.src, a.srcset, a['data-srcset']].find((x) => x && !(x.startsWith('data:') && x.length < 1000));
      if (!dot && a['aria-hidden'] !== 'true' && !/^(presentation|none)$/i.test(a.role || '') && !SPACER.test((from || '').split('?')[0])) {
        const key = from ? from.slice(0, 500) + from.length : 'no address ' + pictures.size;
        const seen = pictures.get(key) || { alt: null };
        if ('alt' in a && (!seen.alt || NOTHING.test(seen.alt))) seen.alt = plain(decode(a.alt), 300);
        pictures.set(key, seen);
      }
      if (h1 !== null && a.alt) h1Alt = h1Alt || plain(decode(a.alt));
    } else if (name === 'a') {
      if (a.href) { page.links++; if (!page.contact && reaches(decode(a.href))) page.contact = true; }
    } else if (name === 'form') { formDone(); form = { boxes: 0 }; }
    else if (name === 'input') {
      const type = (a.type || 'text').trim().toLowerCase();
      if (type === 'password') { page.password = true; if (form) form.password = true; }
      if (form && ['text', 'email', 'tel', 'number', 'date'].includes(type)) { form.boxes++; if (type === 'email' || type === 'tel') form.named = true; }
    } else if (name === 'frame') page.frames++;
    if (name !== 'h1' && /^heading$/i.test(a.role || '') && a['aria-level'] === '1') page.h1.push('heading');
  }
  if (h1 !== null) page.h1.push(plain(decode(h1)) || h1Alt);
  formDone();
  page.text = decode(text.join(''));
  page.words = countWords(page.text);
  page.h1 = page.h1.filter(Boolean);
  // Two descriptions on one page happen (a theme and a plugin): the better one is judged, and the report says that there are two.
  page.descriptions = described.length;
  page.description = described.find((d) => width(d) >= 70 && width(d) <= 170) || [...described].sort((a, b) => width(b) - width(a))[0] || null;
  const texts = new Map();
  for (const { alt } of pictures.values()) {
    page.images++;
    if (alt === null) page.bare++;
    else if (alt && !NOTHING.test(alt)) { const n = (texts.get(alt) || 0) + 1; texts.set(alt, n); if (n < 3) page.told++; } // the same words on every picture describe none of them
  }
  page.builder = BUILDER.test(html);
  for (const m of html.matchAll(/data:image\/[a-z+.-]{1,20};base64,[a-z0-9+/=]+/gi)) { page.pasted += m[0].length; if (m[0].length > 20000) page.photos++; }
  const shown = page.text.slice(0, 200000);
  if (!page.contact) page.reach = /(?<![\d.,-])(?:\+\d{1,3}[\d\s()-]{7,14}\d|\(?0\d{1,2}\)?[\s-]?\d{3,4}[\s-]?\d{3,4})(?![\d.,]\d|\d)/.exec(shown)?.[0].replace(/\s+/g, ' ') || /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{2,63}){1,4}/.exec(shown)?.[0] || null;
  return page;
}

/** The letters of a page: what the server says, else what the page says, else UTF-8. */
export function readText(bytes, type = '') {
  const start = String.fromCharCode(...bytes.subarray(0, 2048));
  const label = /charset\s*=\s*["']?([\w-]+)/i.exec(type)?.[1] || /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]+)/i.exec(start)?.[1] || 'utf-8';
  try { return new TextDecoder(label).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

/* ---------- robots.txt ---------- */

/** robots.txt as groups. A web page instead of a text file (many websites answer that for a missing file) counts as no file. */
export function readRobots(text) {
  const out = { groups: [], sitemaps: [] };
  if (/^\s*(<!|<html|<head|<body|<\?xml)/i.test(text.replace(/^\ufeff/, ''))) return out;
  let group = null, open = false;
  for (const raw of text.split(/\r\n?|\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*)$/i.exec(raw.replace(/^\ufeff/, '').replace(/#.*/, '').trimEnd());
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2].trim();
    if (key === 'user-agent') {
      if (!open) { group = { names: [], rules: [] }; out.groups.push(group); open = true; }
      group.names.push(value === '*' ? '*' : (/^[a-z_-]+/i.exec(value)?.[0] || '').toLowerCase());
    } else if (key === 'sitemap') out.sitemaps.push(value);
    else if (key === 'allow' || key === 'disallow') { open = false; if (group && value) group.rules.push({ allow: key === 'allow', path: value }); }
    else if (key !== 'crawl-delay') open = false;
  }
  return out;
}

/** Does a robots.txt pattern (with * and a closing $) cover this path? */
function covers(pattern, path) {
  const fixed = pattern.endsWith('$');
  const parts = (fixed ? pattern.slice(0, -1) : pattern).split('*');
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  if (parts.length === 1) return !fixed || path.length === at;
  for (const part of parts.slice(1, -1)) { const found = path.indexOf(part, at); if (found < 0) return false; at = found + part.length; }
  const last = parts.at(-1);
  if (fixed) return path.length - last.length >= at && path.endsWith(last);
  return path.indexOf(last, at) >= 0;
}

/** What robots.txt says to one robot about one path: its own group, else the group for everybody. The longest rule wins, and "allow" wins a tie. */
export function robotsSay(robots, name, path = '/') {
  const mine = robots.groups.filter((g) => g.names.includes(name.toLowerCase()));
  const used = mine.length ? mine : robots.groups.filter((g) => g.names.includes('*'));
  let best = null;
  for (const rule of used.flatMap((g) => g.rules)) {
    if (!covers(rule.path, path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
  }
  return { allowed: !best || best.allow, own: mine.length > 0, rule: best && `${best.allow ? 'Allow' : 'Disallow'}: ${best.path}` };
}

/* ---------- Reading a website ---------- */

/** Why a request failed, in our own few words. */
function failure(error) {
  const code = String(error?.code || error?.cause?.code || '');
  if (code === 'ADDRESS_REFUSED') return { why: 'private' };
  if (code === 'SLOW' || error?.name === 'TimeoutError' || error?.name === 'AbortError' || /TIMEDOUT|TIMEOUT/.test(code)) return { why: 'slow' };
  if (/^(ENOTFOUND|ENODATA|ENONAME|EAI_NO)/.test(code)) return { why: 'dns' }; // the name does not exist. EAI_AGAIN means "ask again later", so that is only "no answer"
  if (/^(EACCES|EPERM)$/.test(code)) return { why: 'stopped_here' };
  if (code === 'NOT_SAVED') return { why: 'not_saved' };
  if (code === 'ODD_STATUS') return { why: 'blocked' };
  if (/CERT_HAS_EXPIRED/.test(code)) return { why: 'cert', reason: 'expired' };
  if (/ALTNAME/.test(code)) return { why: 'cert', reason: 'name' };
  if (/SELF_SIGNED|UNABLE_TO_|CERT_UNTRUSTED/.test(code)) return { why: 'cert', reason: 'unknown' };
  if (/CERT/.test(code)) return { why: 'cert', reason: 'other' };
  if (/^(ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|EPROTO)$|SSL/.test(code)) return { why: 'refused' };
  return { why: 'reset' };
}

/** The headers a rule looks at. Nothing else of an answer is kept (a cookie only as "there was one"). */
export const KEEP = ['content-type', 'location', 'x-robots-tag', 'link', 'vary', 'cf-mitigated', 'sg-captcha', 'x-amzn-waf-action', 'server', 'strict-transport-security'];

const sleepless = async () => {};

/** Makes the one way this file asks for anything: counts requests, watches the time, stops big answers. */
function makeAsk({ fetch, note, wait = sleepless, now, limits }) {
  const began = now();
  let count = 0, paused = 0;
  return async function ask(url, { max, only } = {}) {
    if (count >= limits.requests) return { why: 'limit' };
    if (count) { const p = now(); await wait(); paused += now() - p; }
    const left = limits.total - (now() - began - paused);
    if (left <= 0) return { why: 'time' };
    count++;
    const stop = new AbortController();
    const t0 = now();
    let timer, out;
    const late = new Promise((_, no) => { timer = setTimeout(() => { const e = Object.assign(new Error('slow'), { code: 'SLOW' }); no(e); stop.abort(e); }, Math.min(limits.each, left)); });
    late.catch(() => {});
    try {
      const res = await Promise.race([fetch(url, { method: 'GET', redirect: 'manual', headers: { 'user-agent': READER, accept: 'text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.5' }, signal: stop.signal }), late]);
      const headers = {};
      for (const name of KEEP) { const v = res.headers.get(name); if (v !== null) headers[name] = v.slice(0, 2000); }
      if (res.headers.has('set-cookie')) headers['set-cookie'] = '(there was one)';
      out = { status: res.status, headers, bytes: new Uint8Array(0), cut: false, ...(res.chain === 'incomplete' ? { chain: false } : {}) };
      if (max && res.body && (!only || only(out))) {
        const reader = res.body.getReader();
        const parts = [];
        let size = 0;
        for (;;) {
          const { done, value } = await Promise.race([reader.read(), late]);
          if (done) break;
          parts.push(value); size += value.length;
          if (size > max) { out.cut = true; break; }
        }
        if (out.cut) reader.cancel().catch(() => {});
        out.bytes = new Uint8Array(Math.min(size, max));
        let at = 0;
        for (const p of parts) { const piece = p.subarray(0, out.bytes.length - at); out.bytes.set(piece, at); at += piece.length; }
      } else if (res.body) res.body.cancel().catch(() => {});
    } catch (error) { out = { ...failure(error), code: plain(error?.code || error?.cause?.code || error?.name || '', 60) }; }
    finally { clearTimeout(timer); }
    note?.({ url, ms: now() - t0, ...out });
    return out;
  };
}

const isForward = (status) => [301, 302, 303, 307, 308].includes(status);
const isHtml = (r) => /^\s*(text\/html|application\/xhtml\+xml)/i.test(r.headers['content-type'] || 'text/html');
// A web address that points nowhere: the company in front of it then answers with one of these numbers (https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/).
const NOWHERE = /\bError(?: code)?:?\s*(1000|1001|1016|1018|1023)\b/i;
const HOSTED = /\b(easystore|shopify|wix(\.com)?|squarespace|sitegiant|shopline|weebly|webflow|blogger|google sites)\b/i; // an error page with a website builder's own name in its title
const LOGIN = /\/(log-?in|sign-?in|wp-login\.php|auth|account\/login|password)(\/|\.\w+)?$/i;
const PARKED = /\b(domain (name )?(is )?(for sale|parked|registered)|buy this domain|parked (free|domain)|coming soon|launching soon|opening soon|under construction|site is being (built|updated)|akan datang|dalam pembinaan|sedang dibina|default web ?page|default (plesk )?page|welcome to nginx|it works!|future home of|account (has been )?suspended|website (is )?expired)\b|即将推出|即將推出|建设中|建設中|敬请期待|敬請期待/i;
// The hosting company's own words around a parked name can be many, so these count on fuller pages too: a title that says nothing else, on any page; the rest under 250 words.
const PARKED_PAGE = /^(parking page|(this )?(domain|page|site|website)( name)? (is )?(parked|for sale)|parked (page|domain|site)( name)?)\W*$/i;
const PARKED_TITLE = /^((our |this )?(new )?(website |site |page )?(is )?(coming soon|under construction)|index of \/)/i;
const PARKED_NAME = /\b(this|the|your) domain (name )?(\S+ )?(is|may be) (for sale|parked|available for purchase)\b|\bis this your domain\?|\bbuy this domain\b/i;
const WALL_TITLE = /^(just a moment|one moment, please|attention required|checking your browser|access denied|bot verification|security check|please wait|robot challenge|ddos-guard)\b/i;
const WALL = /\b(verify(ing)? (that )?you are (a )?human|checking your browser before|request (has been|was) blocked|you have been blocked|enable javascript and cookies to continue|sucuri website firewall|request unsuccessful\. incapsula|your access to this (site|service) has been (limited|blocked))\b/i;

/** A page from a website's security instead of the website itself. */
function isWall(r, page, html) {
  if (r.headers['cf-mitigated'] || r.headers['sg-captcha'] || /^(challenge|captcha)$/i.test(r.headers['x-amzn-waf-action'] || '')) return true;
  if ([403, 406, 429].includes(r.status)) return true;
  return !!page && page.words < 120 && (WALL_TITLE.test(page.title || '') || WALL.test(page.text) || (page.words < 50 && html.includes('_Incapsula_Resource')));
}

/**
 * Reads a website and judges it.
 *   fetch    (address, { headers, redirect: 'manual', signal }) -> Response. It must not follow redirects.
 *   gentle   true (default): for websites nobody asked us about. robots.txt is read first, for every host on the way, and a website that shuts out all
 *            robots, or ours, is left alone. One request after another. false: the owner asked us. The home page comes first, and only a line that names our reader stops the check.
 *   wait     a pause before every request but the first; note: gets every request and its answer (to save them); now: the clock
 */
export async function runCheck(typed, { fetch, gentle = true, wait, note, now = Date.now, limits: other } = {}) {
  const limits = { ...LIMITS, ...other };
  const first = cleanTyped(typed);
  if (!first.ok) return stopped(first.why, { name: first.name });
  const host = first.host;
  const ask = makeAsk({ fetch, note, wait, now, limits });
  const files = new Map(); // host -> what its robots.txt says

  /** Follows redirects by hand. Every address goes through the filter just before it is asked for. */
  async function follow(from, { hops, max, only, gate, onPage }) {
    let url = from, cookie = false;
    const seen = new Set();
    for (let hop = 0; ; hop++) {
      const a = checkAddress(url);
      if (!a.ok) return { why: a.why === 'own_home' ? 'ours' : a.why, name: a.name, refused: true, hop };
      if (seen.has(a.url)) return { why: 'circle', url: a.url, cookie };
      if (hop > hops) return { why: 'circle', url: a.url, cookie };
      seen.add(a.url);
      const shut = await gate?.(a);
      if (shut) return shut;
      const r = await ask(a.url, { max, only });
      if (r.why) return { ...r, url: a.url, hop };
      if (r.headers['set-cookie']) cookie = true;
      if (isForward(r.status) && r.headers.location) {
        try { url = new URL(r.headers.location, a.url).href; } catch { return { ...r, url: a.url, host: a.host, hop }; }
        continue;
      }
      const next = onPage?.(r, a.url);
      if (next) { url = next; continue; }
      return { ...r, url: a.url, host: a.host, hop };
    }
  }

  /** robots.txt of one website, read once. `state`: read, none (there is no file) or unknown. */
  async function robotsOf(origin, h) {
    if (files.has(h)) return files.get(h);
    const r = await follow(origin + '/robots.txt', { hops: limits.fileHops, max: limits.robots });
    let file;
    if (r.why) file = { state: 'unknown', why: r.why, code: r.code, reason: r.reason, at: r.url };
    else if (r.status === 200) { const robots = readRobots(readText(r.bytes, r.headers['content-type'])); file = { state: robots.groups.length || robots.sitemaps.length ? 'read' : 'none', robots }; }
    else if ([401, 403].includes(r.status)) file = { state: 'hidden' }; // we may read on, but we don't know what it says
    else if (r.status >= 400 && r.status < 500 && r.status !== 429) file = { state: 'none', status: r.status, robots: readRobots('') };
    else file = { state: 'unknown', status: r.status };
    files.set(h, file);
    return file;
  }
  /** May our reader open this address? Only asked when nobody asked us to look. */
  async function gate(a) {
    if (!gentle) return null;
    const u = new URL(a.url);
    const file = await robotsOf(u.origin, a.host);
    if (file.why && !['circle', 'private', 'ours', 'social', 'not_address'].includes(file.why)) return { why: file.why, code: file.code, reason: file.reason, url: a.url, at: file.at }; // it didn't answer: no second knock
    if (file.state === 'unknown' && file.status) return { why: file.status === 429 ? 'blocked' : 'robots_error', url: a.url }; // an error on robots.txt means "stay out" (RFC 9309)
    if (file.robots && !robotsSay(file.robots, OUR_NAME, u.pathname + u.search).allowed) return { why: 'keeps_out', url: a.url };
    return null;
  }

  /* 1. The home page */
  let page = null, html = '';
  const openHome = (from) => follow(from, {
    hops: limits.hops, max: limits.page, only: isHtml, gate,
    onPage(r, url) { // a page that only says "go there" is a redirect too
      if (r.status !== 200 || !isHtml(r)) return null;
      html = readText(r.bytes, r.headers['content-type']); page = readPage(html);
      if (!page.refresh || page.refresh.after > 5 || page.words >= 50) return null;
      try { const to = new URL(page.refresh.to, url).href; return to.split('#')[0] === url ? null : to; } catch { return null; }
    },
  });
  let home = await openHome(first.url);
  let https = 'ok', certReason = null;
  if (['refused', 'reset', 'slow', 'cert'].includes(home.why) && home.url === first.url) { // the secure address did not open: the plain one, once
    const secure = home;
    https = secure.why; certReason = secure.reason || null;
    files.delete(host);
    home = await openHome(`http://${host}/`);
    if (['refused', 'reset', 'slow', 'cert', 'time', 'limit'].includes(home.why)) {
      if (https !== 'cert' && (home.at || home.url || '').startsWith('https:')) return ended('https_dead', 'https_dead', { host });
      home = secure.why === 'slow' && home.why !== 'slow' ? home : secure; // nothing opened: say why the first one didn't, unless the second one says more
    }
  }

  if (home.why) {
    const why = home.why;
    if (why === 'circle') return ended('circle', 'circle', { host });
    if (why === 'social') return stopped('social_forward', { name: home.name, host });
    if (why === 'cert') return ended('https_dead', 'cert_bad', { host: new URL(home.at || home.url).hostname, reason: certReasons[home.reason] });
    return stopped({ dns: 'not_found', refused: 'no_answer', reset: 'no_answer', time: 'slow', limit: 'slow', not_address: 'no_answer', not_saved: 'broken' }[why] || why, { host });
  }
  const final = home.url;
  if (home.status === 401) return stopped('login', { host, final });
  if (home.status !== 200) {
    html = ''; page = null;
    if (isHtml(home) && home.bytes.length) { html = readText(home.bytes, home.headers['content-type']); page = readPage(html); }
    const nowhere = NOWHERE.exec(/cloudflare/i.test(home.headers.server || '') ? page?.text.slice(0, 5000) || '' : '');
    if (nowhere) return ended('error', 'nowhere', { host, final, n: nowhere[1] });
    if (isWall(home, page, html)) return stopped('blocked', { host, final });
    return ended('error', page && HOSTED.test(page.title || '') ? 'switched_off' : 'error', { host, final, n: home.status });
  }
  if (!isHtml(home)) return stopped('file', { host, final });
  if (isWall(home, page, html)) return stopped('blocked', { host, final });
  if ((LOGIN.test(new URL(final).pathname) && page.words < 200) || (page.password && page.words < 50)) return stopped('login', { host, final });

  /* 2. The small files */
  const origin = new URL(final).origin;
  const jobs = {
    robots: () => robotsOf(origin, home.host),
    plainDoor: async () => { // does http:// lead to https://? Stops as soon as it does.
      if (https !== 'ok') return 'none';
      let url = `http://${host}/`;
      for (let hop = 0; hop < 3; hop++) {
        const a = checkAddress(url);
        if (!a.ok || await gate(a)) return 'unknown';
        const r = await ask(a.url, {});
        if (r.why) return r.why === 'refused' ? 'closed' : 'unknown';
        if (!isForward(r.status) || !r.headers.location) return r.status === 200 && !r.headers['cf-mitigated'] && !r.headers['sg-captcha'] ? 'open' : 'unknown';
        try { url = new URL(r.headers.location, a.url).href; } catch { return 'unknown'; }
        if (url.startsWith('https:')) return 'forwards';
      }
      return 'unknown';
    },
  };
  const small = async (path) => { // one small file of the same website
    const file = await robotsOf(origin, home.host);
    if (gentle && file.robots && !robotsSay(file.robots, OUR_NAME, new URL(path, origin).pathname).allowed) return { why: 'keeps_out' };
    return follow(new URL(path, origin).href, { hops: limits.fileHops, max: limits.file });
  };
  const llms = async () => {
    const r = await small('/llms.txt');
    if (r.why) return 'unknown';
    const t = r.status === 200 ? readText(r.bytes) : '';
    if (r.status === 200) return t.trim().length > 20 && !/^\s*</.test(t) ? 'found' : 'none';
    return r.status === 404 || r.status === 410 ? 'none' : 'unknown';
  };
  const sitemap = async () => {
    const file = await robotsOf(origin, home.host);
    const tries = [];
    let unsure = false;
    for (const line of file.robots?.sitemaps || []) { // a stranger's text: the same filter, and only this website
      let a;
      try { a = checkAddress(line, origin + '/'); } catch { continue; }
      if (a.ok && (a.host === home.host || a.host === host)) { if (tries.length < 2 && !tries.includes(a.url)) tries.push(a.url); }
      else unsure = true; // it names one somewhere else: we don't go there, and we don't say it is missing
    }
    const named = tries.length;
    for (const p of ['/sitemap.xml', '/sitemap-index.xml', '/sitemap_index.xml']) if (tries.length < 4 && !tries.includes(origin + p)) tries.push(origin + p);
    for (const [n, url] of tries.entries()) {
      const r = await small(url);
      if (r.why) { if (r.why !== 'circle') unsure = true; continue; }
      if (r.status === 200) {
        const t = readText(r.bytes);
        if (/<(urlset|sitemapindex)\b/i.test(t) || (r.bytes[0] === 0x1f && r.bytes[1] === 0x8b)) return 'found';
        if (n < named && (/<(rss|feed)\b/i.test(t) || /^\s*https?:\/\//i.test(t))) return 'found'; // a plain list or a feed that robots.txt names is allowed as well
      } else if (r.status !== 404 && r.status !== 410) unsure = true;
    }
    return unsure ? 'unknown' : 'none';
  };
  let door, robots, ranking;
  if (gentle) { robots = await jobs.robots(); door = await jobs.plainDoor(); ranking = await llms(); }
  else {
    [robots, door, ranking] = await Promise.all([jobs.robots(), jobs.plainDoor(), llms()]);
    const us = robots.robots && robotsSay(robots.robots, OUR_NAME, '/');
    if (us?.own && !us.allowed) return stopped('keeps_out', { host, final });
  }
  const list = await sitemap();

  return judge({ host, final, page, cut: home.cut, headers: home.headers, chain: home.chain !== false, https, certReason, door, robots, sitemap: list, llms: ranking });
}

/* ---------- The rules ---------- */

/** No report: one honest line. */
function stopped(why, { host, final, name } = {}) {
  const w = stops[why] || stops.broken;
  return { rules: RULES, kind: 'stopped', why: stops[why] ? why : 'broken', host, final, title: w.title, text: fill(w.text, { host, name: name && (/^([AEIO]|X$)/.test(name) ? 'an ' : 'a ') + name }) };
}
/** One finding, and nothing else can be seen until it is fixed. */
function ended(why, id, values) {
  const w = fixFirst[id] || findings[id];
  const v = Object.fromEntries(Object.entries(values).map(([k, x]) => [k, plain(x)]));
  return { rules: RULES, kind: 'fix_first', why, host: values.host, final: values.final, top: [{ id, points: 3, small: false, title: fill(w.title, v), saw: fill(w.saw, v), why: fill(w.why, v), how: fill(w.how, v) }], more: [], passed: [], looks: [], extras: [], unchecked: [] };
}

/** [how serious: 3 blocks Google or visitors, 2 costs clicks or trust, 1 polish; how sure: 1 proven by one read, 0.7 likely, 0.4 a hint].
    The order of this list breaks a tie. `check` says which line it belongs to: one check takes one place, with its worst result. */
export const OUTCOMES = {
  no_https: ['secure', 3, 1], https_back: ['secure', 3, 1], cert_bad: ['secure', 3, 1], noindex: ['google_tag', 3, 1], robots_google: ['google_robots', 3, 1], canonical_other: ['main_version', 3, 1], phone_none: ['phone', 3, 1],
  http_open: ['secure', 2, 1], title_missing: ['title', 2, 1], title_filler: ['title', 2, 1], no_text: ['words', 2, 1], framed: ['words', 2, 1], html_heavy: ['weight', 2, 1],
  title_name_only: ['title', 2, 0.7], script_forward: ['words', 2, 0.7], thin_text: ['words', 2, 0.7], desc_missing: ['description', 2, 0.7], h1_none: ['heading', 2, 0.7], ai_blocked: ['ai', 2, 0.7], cert_name: ['secure', 2, 0.7],
  title_short: ['title', 1, 1], title_long: ['title', 1, 1], canonical_http: ['main_version', 1, 1], desc_short: ['description', 1, 1], desc_long: ['description', 1, 1], canonical_missing: ['main_version', 1, 1], lang_missing: ['language', 1, 1],
  h1_filler: ['heading', 1, 0.7], h1_many: ['heading', 1, 0.7], sitemap_missing: ['sitemap', 1, 0.7], alt_missing: ['pictures', 1, 0.7],
};
const ORDER = Object.keys(OUTCOMES);
export const CHECKS = ['opens', ...Object.keys(unchecked).filter((c) => c !== 'llms')]; // every check that can be "fine", in the order of the report
const SURE = 0.7;

const FILLER = new Set(['home', 'home page', 'homepage', 'main', 'main page', 'index', 'default', 'untitled', 'untitled document', 'welcome', 'start', 'front page', 'page', 'new page', 'new page 1', 'my site', 'mysite', 'my website', 'my blog', 'my wordpress blog', 'my wordpress site', 'just another wordpress site', 'wordpress', 'website', 'web site', 'site title', 'new site', 'official website', 'official site', 'official', 'laman utama', 'halaman utama', 'utama', 'laman web rasmi', 'laman rasmi', 'selamat datang', '首页', '首頁', '主页', '主頁', '欢迎', '歡迎', '欢迎光临', '官网', '官方网站']);
const H1_FILLER = new Set(['latest news', 'news', 'about', 'about us', 'contact', 'contact us', 'services', 'our services', 'products', 'our products', 'gallery', 'promotion', 'promotions', 'hello world', 'featured products', 'berita terkini', 'tentang kami', 'hubungi kami', 'produk kami', 'perkhidmatan kami', '最新消息', '关于我们', '關於我們', '联系我们', '聯絡我們', '产品', '產品']);
const SMALL_WORDS = new Set(['sdn', 'bhd', 'berhad', 'plt', 'enterprise', 'enterprises', 'm', 'co', 'ltd', 'company', 'the', 'and', 'of', 'official', 'website', 'welcome', 'to', 'my']);
const SUFFIX = /\.(com|net|org|edu|gov|name|biz|co|web|or|ac)\.[a-z]{2}$|\.[a-z0-9-]+$/;
const bare = (host) => host.replace(/^www\./, '');
/** "www.example-bakery.com.my" -> "example-bakery": the part people choose themselves. */
const ownName = (host) => bare(host).replace(SUFFIX, '').split('.').at(-1);

/** Is this title only filler, only the name, or does it say something? The name counts when every word of it is in the web address, or when the page gives
    those same few words as the name of the website (`name`, og:site_name). */
export function titleKind(title, host, name = '') {
  const address = bare(host).replace(SUFFIX, '').replace(/[^a-z0-9]/g, '');
  const called = (t) => t.toLowerCase().replace(/[!.,:…]+$/, '').trim();
  const given = name && width(name) <= 40 && (name.match(/[\p{L}\p{N}\p{M}]+/gu) || []).length <= 5 ? called(name) : null;
  let named = false;
  for (const raw of title.split(/\s+[-–—:~]+\s+|:\s+|\s*[|•·»«–—]+\s*/)) {
    const part = raw.toLowerCase().replace(/[!.,:…]+$/, '').replace(/^(welcome to|selamat datang ke)\s+/, '').trim();
    if (!part || FILLER.has(part)) continue;
    if (part === given) { named = true; continue; }
    const words = part.match(/[\p{L}\p{N}\p{M}]+/gu) || [];
    const own = words.filter((w) => !SMALL_WORDS.has(w));
    if (words.length && !own.length) { named = true; continue; }
    if (!own.length) continue; // only signs
    if (own.join('').length >= 3 && own.every((w) => address.includes(w))) { named = true; continue; }
    return 'says';
  }
  return named ? 'name' : 'filler';
}

/** X-Robots-Tag can hold rules for one robot ("otherbot: noindex"), so each rule keeps the name in front of it. */
function headerHides(value = '') {
  let who = '';
  for (const part of value.toLowerCase().split(',')) {
    const m = /^\s*([a-z0-9_-]+)\s*:\s*(.*)$/.exec(part);
    let rule = part;
    if (m && !/^(max-|unavailable_after)/.test(m[1])) { who = m[1]; rule = m[2]; }
    if (/^\s*(noindex|none)\s*$/.test(rule) && (who === '' || who === 'googlebot')) return true;
  }
  return false;
}

/** Facts in, report out. */
export function judge(f) {
  const { host, final, page, cut } = f;
  const headCut = cut && !page.headDone; // what stands in the head of a page is known once the head was read to its end
  const home = new URL(final).hostname;
  const found = [], hints = [], extra = [], skipped = new Set();
  const put = (id, values = {}, sure) => {
    const [check, serious, usual] = OUTCOMES[id];
    const s = Math.min(usual, sure ?? usual);
    found.push({ id, check, points: Math.round(serious * s * 10) / 10, sure: s, small: serious === 1, values });
  };
  const hint = (id, values = {}, check) => { hints.push({ id, text: fill(looks[id], values) }); if (check) skipped.add('-' + check); }; // a hint about a check takes the place of its "looks fine" line
  const fine = {}; // values for the "looks fine" lines

  // A page that is drawn or replaced by scripts tells us little about what people see, so what hangs on its text becomes a hint.
  const emptyish = page.words < 50;
  const forwards = page.words < 20 && page.forwards && !page.shell;
  const framed = page.words < 20 && page.frames > 0 && page.links < 3 && !forwards;
  const drawn = emptyish && page.shell && page.scripts > 0;
  const soft = drawn || forwards || framed ? 0.4 : 1; // title, description, heading, pictures, contact
  const softer = forwards || framed ? 0.4 : 1; // and on a page that is only a door, everything else about it as well
  const wordsOf = `${page.title || ''} ${page.text}`;
  if (!cut && (PARKED_PAGE.test(page.title || '') || (page.words < 250 && (PARKED_TITLE.test(page.title || '') || PARKED_NAME.test(wordsOf))) || (emptyish && (PARKED.test(wordsOf) || (!drawn && !forwards && !framed && page.links < 3 && page.scripts === 0))))) return stopped('holding', { host, final });

  // 1. Secure address
  if (f.https === 'cert') {
    if (final.startsWith('https:')) put('cert_name', { reason: certReasons[f.certReason || 'other'] }); else put('cert_bad', { reason: certReasons[f.certReason || 'other'] });
  } else if (f.https !== 'ok' && final.startsWith('http:')) put('no_https', { value: f.https === 'slow' ? 'did not answer our reader within 8 seconds' : 'did not open for our reader' }, f.https === 'refused' ? 1 : 0.7);
  else if (final.startsWith('http:')) put('https_back');
  else if (f.door === 'open') put('http_open');
  else if (f.door === 'unknown') skipped.add('secure');
  if (!f.chain) hint('chain');
  if (bare(home) !== bare(host)) hint('other_address', { host, final });

  // 2. Is Google allowed in?
  const tag = page.robots.some((v) => /(^|[\s,])(noindex|none)([\s,]|$)/.test(v));
  if (tag || headerHides(f.headers['x-robots-tag'])) put('noindex', { where: tag ? 'in its code (the robots tag)' : 'that your server sends along with it (X-Robots-Tag)' });
  const robots = f.robots.robots;
  if (!robots) { skipped.add('google_robots'); skipped.add('ai'); }
  else {
    const path = new URL(final).pathname;
    const google = robotsSay(robots, 'Googlebot', path);
    if (!google.allowed) put('robots_google', { rule: plain(google.rule, 80), agent: google.own ? 'Google' : 'all robots' });
    const shut = aiReaders.names.filter((n) => !robotsSay(robots, n, path).allowed);
    if (shut.length && !google.allowed) { hint('ai_with_google'); skipped.add('-ai'); }
    else if (shut.length) put('ai_blocked', { value: shut.join(', ') });
    if (!robots.groups.length) fine.google_robots = passes.google_robots_none;
    const others = [...new Set(robots.groups.flatMap((g) => g.names))].filter((n) => n && n !== '*' && n !== 'googlebot' && !aiReaders.names.some((a) => a.toLowerCase() === n) && !robotsSay(robots, n, path).allowed);
    if (others.length && !shut.length) fine.ai = fill(passes.ai_others, { n: others.length === 1 ? '1 other robot' : others.length + ' other robots', value: others.slice(0, 3).map((n) => plain(n, 40)).join(', ') });
  }

  // 3. Main version
  const canonical = page.canonical ?? /<([^>]+)>\s*;[^,]*rel\s*=\s*"?canonical/i.exec(f.headers.link || '')?.[1] ?? null;
  let target = null;
  if (canonical) { try { target = new URL(canonical, final); } catch { /* not an address: the same as none */ } }
  if (target && /^https?:$/.test(target.protocol)) {
    const there = target.hostname.replace(/\.$/, '');
    if (bare(there) !== bare(home) && bare(there) !== bare(host)) {
      const value = plain(target.href, 120);
      if (ownName(there) === ownName(home)) hint('canonical_sister', { value }, 'main_version');
      else put('canonical_other', { value }, softer);
    } else if (target.protocol === 'http:' && final.startsWith('https:')) put('canonical_http', { value: plain(target.href, 120) }, softer);
  } else if (headCut) skipped.add('main_version');
  else put('canonical_missing', {}, softer);

  // 4. Phone screens
  const fits = page.viewport !== null && (/width\s*=\s*device-width/i.test(page.viewport) || (/initial-scale\s*=\s*1(\.0*)?\b/i.test(page.viewport) && !/(^|[,;\s])width\s*=/i.test(page.viewport)));
  if (!fits) {
    if (headCut && page.viewport === null) skipped.add('phone');
    else if (page.mobileTwin || /user-agent/i.test(f.headers.vary || '')) hint('phone_other', {}, 'phone');
    else put('phone_none', { value: page.viewport ? `It says "${plain(page.viewport, 80)}".` : '' }, softer);
  }

  // 5. Title and description
  const title = page.title || '', desc = page.description || '';
  const long = width(title), descLong = width(desc);
  const count = (t, w) => ({ n: [...t].length, wide: w > [...t].length ? fill(heads.wide, { n: w }) : '' }); // the number a person would count, and why ours differs
  const value = plain(title, 120);
  if (!title) { if (headCut) skipped.add('title'); else put('title_missing', {}, soft); }
  else {
    const kind = titleKind(title, home, page.name);
    if (kind === 'filler') put('title_filler', { value }, soft);
    else if (kind === 'name') put('title_name_only', { value }, soft);
    else if (long < 20) put('title_short', { value, ...count(title, long) }, soft);
    else if (long > 65) put('title_long', { value, ...count(title, long) }, soft);
  }
  if (!desc) { if (headCut) skipped.add('description'); else put('desc_missing', {}, soft); }
  else if (descLong < 70) put('desc_short', { value: plain(desc, 120), ...count(desc, descLong) }, soft);
  else if (descLong > 170) put('desc_long', { value: plain(desc, 90), ...count(desc, descLong) }, soft);
  if (page.descriptions > 1) hint('desc_two', { n: page.descriptions });

  // 6. Words, weight, heading
  const few = page.words === 1 ? '1 word' : page.words + ' words';
  if (drawn) put('no_text', { n: few, value: page.words ? `: "${plain(page.text, 80)}"` : '' });
  else if (forwards) put('script_forward');
  else if (framed) put('framed', { n: few });
  else if (emptyish) { if (cut) skipped.add('words'); else put('thin_text', { n: few }); }
  if (cut) {
    if (page.photos && page.pasted > LIMITS.page / 4) put('html_heavy', { value: fill(heads.pasted, { n: page.photos === 1 ? '1 picture' : page.photos + ' pictures', part: Math.round(page.pasted / LIMITS.page * 100) }) });
    else if (page.builder) hint('heavy_builder', {}, 'weight');
    else put('html_heavy', { value: page.pasted < 20000 ? heads.codeOnly : '' });
  }
  const h1 = page.h1[0] || '', h1s = h1.toLowerCase().replace(/[!.,:…]+$/, '').trim();
  if (!h1) { if (cut) skipped.add('heading'); else put('h1_none', {}, soft); }
  else if (page.h1.length > 1) put('h1_many', { n: page.h1.length, least: cut ? 'at least ' : '', value: page.h1.slice(0, 3).map((h) => `"${plain(h, 60)}"`).join(', ') + (page.h1.length > 3 ? ' and more' : '') }, soft);
  else if (soft < 1 || cut) skipped.add('-heading'); // the only heading before the scripts run may be a loading text, and after 1 MB there may be more
  else if (FILLER.has(h1s) || H1_FILLER.has(h1s)) put('h1_filler', { value: plain(h1, 60) });
  else if (width(h1) > 120) hint('h1_long', { value: plain(h1, 60) }, 'heading');
  else if (h1 !== 'heading') fine.heading = fill(passes.heading_is, { value: plain(h1, 80) });

  // 7. The rest
  if (f.sitemap === 'none') put('sitemap_missing', { value: f.robots.robots && !f.robots.robots.groups.length && !f.robots.robots.sitemaps.length ? heads.noRobots : heads.robotsSilent }); else if (f.sitemap === 'unknown') skipped.add('sitemap');
  const code = (page.lang || '').toLowerCase().split(/[-_]/)[0], words2 = speaks(page.text);
  if (!page.lang) { if (headCut) skipped.add('language'); else put('lang_missing', {}, softer); }
  else if (!/^[a-z]{2,3}$/.test(code) || ['zxx', 'und', 'mul', 'mis'].includes(code)) put('lang_missing', { value: fill(heads.noLanguage, { value: plain(page.lang, 20) }) }, softer);
  else if (words2 && tongues[code] && code !== words2 && !(code === 'id' && words2 === 'ms')) hint('lang_other', { value: tongues[code], real: tongues[words2] }, 'language');
  if (page.images >= 5 && page.bare > page.images / 2) put('alt_missing', { n: page.bare, all: page.images }, soft);
  else if (cut) skipped.add('pictures');
  else if (page.images && page.told > page.images / 2) fine.pictures = page.images === 1 ? passes.picture : fill(passes.pictures, { n: page.told, all: page.images });
  else if (page.images >= 5 && soft === 1) hint('alt_empty', { n: page.images - page.told, all: page.images }, 'pictures');
  else skipped.add('-pictures'); // a few pictures, and nothing to praise or to blame
  if (!page.contact && !cut && soft === 1) { if (page.reach) hint('contact_text', { value: plain(page.reach, 60) }); else hint('contact_none'); }
  if (!page.facts && !cut) extra.push('ld_none');
  if (!page.share && !headCut) extra.push('share_none');
  if (f.llms === 'none') extra.push('llms_none'); else if (f.llms === 'unknown') skipped.add('llms');

  // The worst result of each check, then the most points first, then the fixed order.
  const place = (o) => ORDER.indexOf(o.id);
  found.sort((a, b) => b.points - a.points || place(a) - place(b));
  const taken = new Set(), kept = [];
  const words = (o) => {
    const w = findings[o.id];
    const v = { host, final, ...o.values };
    return { id: o.id, check: o.check, points: o.points, small: o.small, title: fill(w.title, v), saw: fill(w.saw, v).trim(), why: fill(w.why, v), how: fill(w.how, v) };
  };
  for (const o of found) {
    if (o.sure < SURE) { const w = words(o); hints.push({ id: o.id, text: `${w.title}. ${w.saw}` }); taken.add(o.check); continue; }
    if (taken.has(o.check)) continue;
    taken.add(o.check); kept.push(words(o));
  }
  for (const s of skipped) taken.add(s.replace(/^-/, ''));
  const open = [...skipped].filter((s) => s[0] !== '-' && !kept.some((k) => k.check === s));
  return {
    rules: RULES, kind: 'report', host, final,
    top: kept.slice(0, 3), more: kept.slice(3),
    passed: CHECKS.filter((c) => !taken.has(c)).map((id) => ({ id, text: fine[id] || passes[id] })),
    looks: hints,
    extras: extra.map((id) => ({ id, text: extras[id] })),
    unchecked: open.map((id) => ({ id, text: unchecked[id] })),
  };
}
