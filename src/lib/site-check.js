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
import { cleanTyped, checkAddress, websiteFolder } from './site-address.js';
import { aiReaders, knownRobots, findings, fixFirst, looks, extras, passes, unchecked, stops, certReasons, tongues, longCodes, langMistakes, heads } from '../data/site-check-words.js';

export const RULES = '2026-12-25.12';
export const READER = 'SEOXpertSiteCheck/1.0 (+https://seoxpert.my/)';
const OUR_NAME = 'seoxpertsitecheck';

export const LIMITS = {
  hops: 5, // redirects on the way to the home page
  fileHops: 2, // redirects on the way to a small file: to https://, and to the name with or without www.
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
  if (all.length <= max) return t;
  const cut = all.slice(0, max - 1).join(''), space = cut.lastIndexOf(' '); // at a whole word, when there is one near the end
  return (all[max - 1] !== ' ' && space > cut.length * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:|–—-]+$/, '') + '…';
}

const fill = (sentence, values = {}) => sentence.replace(/\{(\w+)\}/g, (all, key) => (key in values ? String(values[key]) : '')).replace(/([.!?\u3002\uff01\uff1f\u2026]")\.(?=\s|$)/g, '$1'); // a quoted text that ends with a full stop needs no second one

const NAMED = new Map(Object.entries({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', bull: '•', trade: '™', euro: '€', ensp: ' ', emsp: ' ', thinsp: ' ', zwnj: '', zwj: '' }));
// The accents and signs of western languages, in the order of their numbers from 160 on.
('nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest '
  + 'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig '
  + 'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml')
  .split(' ').forEach((name, i) => NAMED.set(name, { nbsp: ' ', shy: '' }[name] ?? String.fromCharCode(160 + i)));
/** &amp; and friends. One pass, so "&amp;lt;" stays "&lt;". A name without its ";" only counts when it isn't part of an address (?a=1&copy=2). */
export const decode = (text) => String(text).replace(/&(?:#(\d{1,7});?|#x([0-9a-f]{1,6});?|([a-z][a-z0-9]{1,7})(?:;|(?![a-z0-9=])))/gi, (all, dec, hex, name) => {
  if (name) return NAMED.get(name) ?? NAMED.get(name.toLowerCase()) ?? all;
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
const CONTACT = /^\s*(tel:|mailto:|sms:|whatsapp:|\/cdn-cgi\/l\/email-protection|(https?:)?\/\/(www\.)?(wa\.me|wa\.link|(api\.|web\.|chat\.)?whatsapp\.com|(www\.)?wasap\.my|m\.me|t\.me|line\.me)\b)/i;
const CHAT = /whats-?\s?app/i; // a button that opens it through an address of the website's own
const FORWARDS = /(?:^|[^.\w$])(?:(?:window|document|self|top|parent)\.)?location(?:(?:\.href)?\s*=[^=]|\.(?:replace|assign)\s*\()/; // this window, not "opener.location"
const DOOR = 30000; // a page that only sends people on is small: a big page with such a line in one of its scripts does something else with it

const LATER = /\bfunction\s+[\w$]+\s*\(|addEventListener\s*\(\s*["'](?!load|DOMContentLoaded)|\.on(?:click|submit|change|touchstart)?\s*\(|\.on(?:click|submit|change)\s*=|\.click\s*\(/; // a line for later, after a click
const TO_THE_LOCK = /location\.protocol|["']https?:(?:\/\/)?["']/; // a script that only moves http:// to https://
// the same, for the page itself: it asks first whether the lock is there. "https://" alone may also be a part of where people are sent
const ASKS_FOR_LOCK = /location\.protocol\s*[!=]=|[!=]=\s*(?:(?:window|document|self)\.)?location\.protocol|[!=]=\s*["']https?:?(?:\/\/)?["']|["']https?:?(?:\/\/)?["']\s*[!=]=|(?:indexOf|startsWith|includes|match|search|(?<!location\.)replace)\s*\(\s*["'\/^]{1,3}https?\b|\/\^?https?:?[\\\/]{0,4}\/i?\.test/;
// A line that asks something first (another name, a frame, an old browser, a phone) moves only some people. Taken out, up to four deep, it shows what is left for everybody
const ASKS_FIRST = /\bif\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)\s*(?:\{[^{}]*\}|[^;{}]{0,500};?)/g;
function movesEverybody(code) {
  let rest = code;
  for (let i = 0; i < 4; i++) { const next = rest.replace(ASKS_FIRST, ';'); if (next === rest) break; rest = next; }
  rest = rest.replace(/&&\s*\(?\s*(?:(?:window|document|self|top|parent)\.)?location[^;]*/g, '');
  return FORWARDS.test(rest) && !ASKS_FOR_LOCK.test(rest);
}
const LOCKS = /location\.protocol\s*=\s*["']https/;

const PHONES = /screen\.width|innerWidth|iphone|ipod|android/i; // together with FORWARDS in one small script: phones are sent to another address
const SENT_TO = /location(?:\.href)?\s*=\s*["']([^"']{1,500})["']|location\.(?:replace|assign)\s*\(\s*["']([^"']{1,500})["']/;
// A picture description that describes nothing: a word like "image", a number, or the name of a file.
const NOTHING = /^(image|img|photo|picture|pic|gambar|my photo|\d+|[^/]{0,200}\.(jpe?g|png|gif|webp|svg|avif)|(img|dsc|image|photo|picture|screenshot|slide|slider|banner|untitled( design)?)([-_ ]?\d[\d-_ ]*)?)$/i;
const PICTURE = /\.(jpe?g|png|gif|webp|svg|avif)([?#]|$)/i;
// Frames that are a part of a page, not the page itself: maps, videos, social boxes, counters.
const PART = /google\.[a-z.]{1,20}\/maps|maps\.google|waze\.com|youtube(-nocookie)?\.com|youtu\.be|vimeo\.com|facebook\.com\/plugins|instagram\.com|tiktok\.com|googletagmanager|doubleclick|recaptcha|calendar\.google/i;
const unseen = (a) => [a.width, a.height].some((x) => /^\s*[01](px)?\s*$/.test(x || '')) || 'hidden' in a || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.style || '');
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
/** The language most of the words are in: "zh", "ta", "ms" or "en", or null when that is not clear. */
export function speaks(text) {
  const t = text.slice(0, 200000).toLowerCase();
  const han = (t.match(/\p{Script=Han}/gu) || []).length;
  const words = t.match(/[a-z]+/g) || [];
  if ((t.match(/\p{Script=Tamil}/gu) || []).length > Math.max(100, words.join('').length)) return 'ta';
  const n = { ms: 0, en: 0 };
  for (const w of words) { if (LITTLE.ms.has(w)) n.ms++; else if (LITTLE.en.has(w)) n.en++; }
  if (han >= 50 && (han > words.length * 3 || (han > words.length * 1.5 && n.en + n.ms < words.length / 10))) return 'zh'; // in the second case the Latin words are names and addresses
  if (han > words.length) return null;
  if (n.ms >= 20 && n.ms >= n.en * 2) return 'ms';
  if (n.en >= 20 && n.en >= n.ms * 2) return 'en';
  return null;
}

// An empty place on the page that a script may fill: a list of films, a menu. Not the empty ones that only draw something
const HOLDERS = new Set(['div', 'main', 'section', 'article', 'ul', 'ol', 'tbody', 'table']), AT_ONCE = /\s{0,200}<\//y;
const SAYS_NOTHING = /logo|favicon|background|(?:^|[_-])bg[-_.\d]|^(?:coming-?_?soon|under-?_?construction|maintenance)[-_\d]*\./i; // file names
const DECORATION = /count-?down|timer|clock|overlay|backdrop|background|(?:^|[\s_-])bg(?:$|[\s_-])|loader|loading|spinner|particle|shape|divider|spacer|separator|(?:^|[\s_-])line(?:$|[\s_-])|clear|icon|modal|popup|toast|fb-root|captcha|cookie|consent|anchor|slide-?show|animation|canvas|wave|star|snow|gradient|image|message|error|response|notice|alert/i;
/** What the rules need from a page. One pass from start to end: it never looks back, so a strange page can't make it slow. */
export function readPage(html) {
  const low = html.replace(/[A-Z]+/g, (s) => s.toLowerCase()); // only A-Z, so every position stays the same
  const page = { title: null, description: null, robots: [], viewport: null, canonical: null, share: false, facts: false, lang: null, h1: [], h1Roles: 0, images: 0, bare: 0, told: 0, vague: 0, weak: null, same: null, links: 0, contact: false, reach: null, name: null, descriptions: 0, titles: 0, h1Unseen: false, files: [], alts: [], embeds: 0, holes: 0, inline: 0, headDone: false, builder: false, noFields: false, pasted: 0, photos: 0, scripts: 0, shell: false, forwards: false, moves: false, sends: false, toLock: false, drawings: false, frames: 0, frameSets: 0, password: false, refresh: null, mobileTwin: false, phonesTo: null, text: '', words: 0 };
  const text = [], described = new Set(), titled = new Set();
  const styles = [], shown = []; // a few files of the page, to see whether robots.txt keeps Google away from them. Only whole addresses: others could be read wrong
  const keep = (list, href) => { if (list.length < 6 && /^(\/|https?:\/\/)/i.test(href || '') && href.length < 1000) list.push(decode(href)); };
  const pictures = new Map(); // one entry for each different picture: the same file ten times is one picture
  const gone = new Set(); // end tags that do not come any more
  let h1 = null, h1Alt = '', form = null, link = -1, i = 0; // link: where the words of the open link start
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
      if (name === 'a' && link >= 0) { if (!page.contact && CHAT.test(text.slice(link).join('').slice(0, 300))) page.contact = true; link = -1; }
      continue;
    }
    const a = tag.attrs;
    if (a.id && SHELLS.has(a.id.toLowerCase()) || name === 'app-root') page.shell = true;
    if ('itemscope' in a) page.facts = true;
    if (!tag.closed && (HOLDERS.has(name) || name.includes('-')) && !unseen(a) && !DECORATION.test(`${a.id || ''} ${a.class || ''}`) && (a.id || a.class || name.includes('-') || name === 'app-root')) { AT_ONCE.lastIndex = i; if (AT_ONCE.test(low)) page.holes++; }
    if ('data-cfemail' in a) page.contact = true; // an email address that a script puts together in the browser

    if (RAW.has(name) || (SKIP.has(name) && !tag.closed)) {
      const stop = endTag(name, i);
      const inside = stop < 0 ? html.slice(i) : html.slice(i, stop);
      if (name === 'title') { const t = plain(decode(inside), 1000); if (page.title === null) page.title = t; if (t && !page.headDone && titled.size < 20) titled.add(t); }
      else if (name === 'iframe') { if (/\bchat\b/i.test(`${a.title || ''} ${a['aria-label'] || ''}`)) page.contact = true; if (!unseen(a)) { const src = (a.src || a['data-src'] || '').slice(0, 500); if (!PART.test(src)) page.frames++; else if (!/googletagmanager|doubleclick|recaptcha/i.test(src)) page.embeds++; } }
      else if (name === 'textarea') { if (form) form.area = true; }
      else if (name === 'script') {
        if (a.src) page.scripts++;
        else if (/ld\+json/i.test(a.type || '')) { try { if (JSON.parse(inside)) page.facts = true; } catch { /* a broken block helps nobody */ } }
        else {
          page.inline++;
          const code = inside.slice(0, 5000), goes = FORWARDS.test(code) && !LATER.test(code);
          if (goes && PHONES.test(code)) { page.mobileTwin = true; const m = SENT_TO.exec(code); if (m) page.phonesTo = page.phonesTo || plain(m[1] || m[2], 300); }
          if (goes && html.length < DOOR && movesEverybody(code)) page.forwards = true;
          if (FORWARDS.test(code)) page.moves = true;
          if (goes) page.sends = true;
          if ((FORWARDS.test(code) && (TO_THE_LOCK.test(code) || ASKS_FOR_LOCK.test(code) || (goes && /["'`]https:\/\//.test(code)))) || LOCKS.test(code)) page.toLock = true;
          if (/'isMobileRequest': false/.test(inside)) page.mobileTwin = true; // the page says itself that phones get their own version
        }
      }
      if (stop >= 0) i = stop; // the end tag itself is read next
      else if (RAW.has(name)) break;
      continue;
    }
    if (name === 'body' && a.onload && FORWARDS.test(a.onload)) page.moves = page.toLock = true;
    if (name === 'html') { page.lang = page.lang || plain(decode(a.lang || a['xml:lang'] || ''), 40) || null; } // the first one counts, as in a browser
    else if (name === 'meta') {
      const key = (a.name || a.property || '').trim().toLowerCase();
      const value = decode(a.content || '');
      if (key === 'description') { const d = plain(value, 2000); if (d && described.size < 20) described.add(d); }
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
      if (rel.includes('stylesheet')) keep(styles, href);
    } else if (name === 'video' || name === 'audio') page.embeds++;
    else if (name === 'h1') {
      if (h1 !== null) page.h1.push(plain(decode(h1)) || h1Alt);
      h1 = ''; h1Alt = '';
      if ('hidden' in a || /display\s*:\s*none/i.test(a.style || '') || (/(^|\s)d-none(\s|$)/.test(a.class || '') && !/(^|\s)d-\w+-/.test(a.class))) page.h1Unseen = true; // nobody sees it, or only after a script
    } else if (name === 'img') {
      // Pictures that load late keep their real address in a data- attribute, and all show the same waiting picture until then.
      const own = a.src && !(a.src.startsWith('data:') && a.src.length < 1000) ? a.src : '';
      const late = Object.entries(a).filter(([k, v]) => v && (/^data-(lazy-)?(src|original)$/.test(k) || (k.startsWith('data-') && PICTURE.test(v)))).map(([, v]) => v);
      const from = late[0] || own || a.srcset || a['data-srcset'] || '';
      const dot = [a.width, a.height].some((x) => /^\s*[01](px)?\s*$/.test(x || '')); // a counting dot, not a picture
      if (from && !dot && a['aria-hidden'] !== 'true' && !/^(presentation|none)$/i.test(a.role || '') && !SPACER.test(from.split('?')[0])) {
        const all = [own, ...late].join(' ') || from, key = all.slice(0, 500) + all.length;
        const seen = pictures.get(key) || { alt: null };
        if ('alt' in a && (!seen.alt || NOTHING.test(seen.alt))) seen.alt = plain(decode(a.alt), 300);
        pictures.set(key, seen); keep(shown, late[0] || own);
      }
      if (h1 !== null && a.alt) h1Alt = h1Alt || plain(decode(a.alt));
    } else if (name === 'a') {
      if (a.href) { page.links++; link = text.length; if (!page.contact && (reaches(decode(a.href)) || CHAT.test(`${a.href.slice(0, 500)} ${a.title || ''} ${a['aria-label'] || ''}`))) page.contact = true; }
    } else if (name === 'form') { formDone(); form = { boxes: 0 }; }
    else if (name === 'input') {
      const type = (a.type || 'text').trim().toLowerCase();
      if (type === 'password') { page.password = true; if (form) form.password = true; }
      if (form && ['text', 'email', 'tel', 'number', 'date'].includes(type)) { form.boxes++; if (type === 'email' || type === 'tel') form.named = true; }
    } else if (name === 'frame') page.frameSets++;
    if (name !== 'h1' && /^heading$/i.test(a.role || '') && a['aria-level'] === '1') page.h1Roles++;
  }
  if (h1 !== null) page.h1.push(plain(decode(h1)) || h1Alt);
  formDone();
  page.text = decode(text.join(''));
  page.words = countWords(page.text);
  page.h1 = page.h1.filter(Boolean);
  // Two descriptions on one page happen (a theme and a plugin): the better one is judged, and the report says that there are two.
  // What each picture shows, as far as its text or its file name says. Empty: nobody knows, so it may be a poster
  page.alts = [...pictures].slice(0, 60).map(([key, x]) => (x.alt && !NOTHING.test(x.alt) ? x.alt : SAYS_NOTHING.test(key.slice(0, 500).split(/[?\s]/)[0].split('/').at(-1)) ? 'logo' : ''));
  page.descriptions = described.size; page.titles = titled.size; page.files = [...styles, ...shown];
  const off = (d) => { const w = width(d); return w < 70 ? 80 - w : w <= 170 ? 0 : w <= 180 ? 1 : w - 160; }; // how far from a good length: just over it is only a hint
  page.description = [...described].sort((a, b) => off(a) - off(b))[0] || null;
  const texts = new Map();
  for (const { alt } of pictures.values()) {
    page.images++;
    if (alt === null) page.bare++;
    else if (alt && NOTHING.test(alt)) { page.vague++; page.weak = page.weak || alt; } // the first one that says nothing, to show what we mean
    else if (alt) { page.told++; texts.set(alt, (texts.get(alt) || 0) + 1); }
  }
  for (const [alt, n] of texts) if (n >= 5 && n > (page.same?.n || 0)) page.same = { alt, n }; // the same words on five or more different pictures
  page.builder = BUILDER.test(html);
  page.drawings = /<svg|data:image/i.test(html);
  page.noFields = /\.googleusercontent\.com\/sitesv/i.test(html); // a builder where we know of no place for a description or a main-version tag
  for (const m of html.matchAll(/data:image\/[a-z+.-]{1,20};base64,[a-z0-9+/=]+/gi)) { page.pasted += m[0].length; if (m[0].length > 20000) page.photos++; }
  const seenText = page.text.slice(0, 200000);
  if (!page.contact) page.reach = /(?<![\d.,-])(?:\+\d{1,3}[\d\s()-]{7,14}\d|\(?0[1-9]\d?\)?[\s-]?\d{3,4}[\s-]?\d{3,4})(?![\d.,]\d|\d|-[A-Za-z]\b)/.exec(seenText)?.[0].replace(/\s+/g, ' ') || /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{2,63}){1,4}/.exec(seenText)?.[0] || null;
  return page;
}

/** The letters of a page: what the server says, else what the page says, else UTF-8. */
export function readText(bytes, type = '') {
  const start = String.fromCharCode(...bytes.subarray(0, 2048));
  const label = /charset\s*=\s*["']?([\w-]+)/i.exec(type)?.[1] || /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]+)/i.exec(start)?.[1] || 'utf-8';
  try { return new TextDecoder(label).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

/* ---------- robots.txt ---------- */

// The words of a robots.txt, with the same slips that Google's own reader forgives (https://github.com/google/robotstxt, robots.cc, read 2026-12-25).
const LINES = [['user-agent', /^user[- ]?agent/], ['disallow', /^(disallow|dissallow|dissalow|disalow|diasllow|disallaw)/], ['allow', /^allow/], ['sitemap', /^site-?map/]];
/** A path the way it is compared: other letters as %XX, and those in capitals. */
const escaped = (path) => { try { return path.replace(/%[0-9a-f]{2}/gi, (x) => x.toUpperCase()).replace(/[^\x00-\x7f]+/g, encodeURIComponent); } catch { return path; } };
/** robots.txt as groups. A web page instead of a text file (many websites answer that for a missing file) counts as no file. `by`: name -> its groups. */
export function readRobots(text) {
  const out = { groups: [], sitemaps: [], by: new Map(), spelled: new Map() };
  if (/^\s*(<!|<html|<head|<body|<\?xml)/i.test(text.replace(/^\ufeff/, ''))) return out;
  let group = null, open = false;
  for (const raw of text.split(/\r\n?|\n/)) {
    const line = raw.replace(/^\ufeff/, '').replace(/#.*/, '').trim(), colon = line.indexOf(':');
    const [left, right, third] = colon >= 0 ? [line.slice(0, colon), line.slice(colon + 1)] : line.split(/\s+/, 3); // a forgotten ":" is forgiven when the line is just two words
    if (right === undefined || third !== undefined) continue;
    const word = left.trim().slice(0, 40).toLowerCase(), key = LINES.find(([, spelled]) => spelled.test(word))?.[0], value = right.trim();
    if (key === 'user-agent') {
      if (!open) { group = { names: [], rules: [] }; out.groups.push(group); open = true; }
      const spelled = /^\*(\s|$)/.test(value) ? '*' : /^[a-z_-]+/i.exec(value)?.[0] || '', name = spelled.toLowerCase();
      group.names.push(name);
      if (!out.by.has(name)) { out.by.set(name, []); out.spelled.set(name, spelled); }
      if (out.by.get(name).at(-1) !== group) out.by.get(name).push(group);
    } else if (key === 'sitemap') out.sitemaps.push(value);
    else if (key) {
      open = false;
      if (!group || !value) continue;
      const allow = key === 'allow', pattern = escaped(value), last = pattern.lastIndexOf('/');
      group.rules.push({ allow, path: pattern, said: value });
      if (allow && last >= 0 && pattern.startsWith('/index.htm', last)) group.rules.push({ allow, path: pattern.slice(0, last + 1) + '$', said: value }); // "Allow: /index.html" means the home page, too
    } // any other line ("Crawl-delay") says nothing, and the group goes on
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

const stronger = (rule, best) => !best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow);
/** The strongest rule of one group for one path. Remembered, so a file with thousands of names is read once and not once for every name. */
function strongest(group, path) {
  if (group.asked !== path) {
    group.asked = path; group.best = null;
    for (const rule of group.rules) if (covers(rule.path, path) && stronger(rule, group.best)) group.best = rule;
  }
  return group.best;
}
/** What robots.txt says to one robot about one path: its own groups, else the groups for everybody. The longest rule wins, and "allow" wins a tie. */
export function robotsSay(robots, name, address = '/') {
  const path = escaped(address);
  const mine = robots.by.get(name.toLowerCase());
  let best = null;
  for (const group of mine || robots.by.get('*') || []) { const rule = strongest(group, path); if (rule && stronger(rule, best)) best = rule; }
  return { allowed: !best || best.allow, own: !!mine, rule: best && `${best.allow ? 'Allow' : 'Disallow'}: ${best.said}` };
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
  if (code === 'ODD_CODING') return { why: 'unreadable' };
  if (/CERT_HAS_EXPIRED/.test(code)) return { why: 'cert', reason: 'expired' };
  if (/ALTNAME/.test(code)) return { why: 'cert', reason: 'name' };
  if (/SELF_SIGNED|UNABLE_TO_|CERT_UNTRUSTED/.test(code)) return { why: 'cert', reason: 'unknown' };
  if (/CERT/.test(code)) return { why: 'cert', reason: 'other' };
  if (/^(ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|EPROTO)$|SSL/.test(code)) return { why: 'refused' };
  return { why: 'reset' };
}

/** The headers a rule looks at. Nothing else of an answer is kept (a cookie only as "there was one"). */
export const KEEP = ['content-type', 'location', 'x-robots-tag', 'link', 'cf-mitigated', 'sg-captcha', 'x-amzn-waf-action', 'server'];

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
    const slow = Object.assign(new Error('slow'), { code: 'SLOW' });
    const t0 = now();
    let timer, out, reader = null, answered = false, tooLate = false;
    const late = new Promise((_, no) => { timer = setTimeout(() => { tooLate = true; no(slow); reader?.cancel().catch(() => {}); stop.abort(slow); }, Math.min(limits.each, left)); });
    late.catch(() => {});
    try {
      const res = await Promise.race([fetch(url, { method: 'GET', redirect: 'manual', headers: { 'user-agent': READER, accept: 'text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.5' }, signal: stop.signal }), late]);
      answered = true;
      const headers = {};
      for (const name of KEEP) { const v = res.headers.get(name); if (v !== null) headers[name] = v.slice(0, name === 'location' ? 4000 : 2000); } // the filter refuses an address over 2,000 characters, so it must see that it is longer
      if (res.headers.has('set-cookie')) headers['set-cookie'] = '(there was one)';
      out = { status: res.status, headers, bytes: new Uint8Array(0), cut: false, ...(res.chain === 'incomplete' ? { chain: false } : {}) };
      if (max && res.body && (!only || only(out))) {
        reader = res.body.getReader();
        let room = new Uint8Array(Math.min(max, 65536)), size = 0; // one growing piece of memory, never more than `max`, however small the pieces come
        for (;;) {
          const { done, value } = await reader.read();
          if (tooLate) throw slow;
          if (done) break;
          const piece = value.subarray(0, max - size);
          if (size + piece.length > room.length) { const more = new Uint8Array(Math.min(max, Math.max(room.length * 2, size + piece.length))); more.set(room.subarray(0, size)); room = more; }
          room.set(piece, size); size += piece.length;
          if (piece.length < value.length) { out.cut = true; break; }
        }
        out.bytes = room.slice(0, size);
      }
    } catch (error) {
      const f = tooLate ? { why: 'slow' } : failure(error);
      out = { ...(answered && f.why === 'reset' ? { why: 'unreadable' } : f), code: plain(error?.code || error?.cause?.code || error?.name || '', 60) };
    } finally { clearTimeout(timer); reader?.cancel().catch(() => {}); stop.abort(); } // read or not: nothing keeps coming in after this
    note?.({ url, ms: now() - t0, ...out });
    return out;
  };
}

const isForward = (status) => [301, 302, 303, 307, 308].includes(status);
const isHtml = (r) => /^\s*(text\/html|application\/xhtml\+xml)/i.test(r.headers['content-type'] || 'text/html');
// A web address that points nowhere: the company in front of it then answers with one of these numbers (https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/).
const NOWHERE = /\bError(?: code)?:?\s*(1000|1001|1016|1018|1023)\b/i;
const HOSTED = /\b(easystore|shopify|wix(\.com)?|squarespace|sitegiant|shopline|weebly|webflow|blogger|google sites)\b/i; // an error page with a website builder's own name in its title
const LOGIN = /\/(log-?in|sign-?in|wp-login\.php|auth|account\/login)(\/|\.\w+)?$/i;
const NOT_OPEN = /\/password\/?$/i; // where a shop builder sends everybody until the shop is opened
// A heading that says this and nothing else
// The check stops only on strong proof. An open business that is told "you are closed" is the worst mistake; a closed website that gets the normal report still reads something true ("almost no words").
const SOON_WORDS = '(?:(?:coming|launching|opening) (?:very )?soon|under construction|akan datang|dalam pembinaan|sedang dibina|(?:即将|即將)(?:推出|上线|上線)|正在(?:建设|建設)(?:中)?|(?:建设|建設)中(?!心)|敬请期待|敬請期待)';
const SOON_HEADING = new RegExp(`^(?!.*\\bnew (?:shop|store)\\b)[\\s\\p{P}\\p{S}]*(?:(?:we|we['’]re|our|this|the|new|website|web|site|page|shop|store|is|are|will|be|currently|now|still|sorry|maaf|laman|ini|kami|baru|baharu|masih|kini)[\\s,:]+)*(?:我们的?|我們的?|全新|新)*(?:网站|網站|本站|官网|官網)?${SOON_WORDS}(?:[\\s\\p{P}\\p{S}]*(?:${SOON_WORDS}|stay tuned|check back (?:soon|later)))*[\\s\\p{P}\\p{S}]*$`, 'iu');
// a sentence that says it about the website itself, not about what stands on it
const OF_ITSELF = new RegExp(`(?<!\\b(?:on|at|in|via|visit|your|any|a|every|di|pada|dalam|melalui|lawati|construction|building)\\s+(?:(?:our|the|this|new)\\s+){0,3})\\b(?:web ?site|(?:our|this|the|new) (?:site|page)|laman(?: web| sesawang)?)(?:\\s+(?:is|will|be|being|has|currently|now|still|also|ini|kami|baru|baharu|masih|kini))*\\s+(?:${SOON_WORDS}|(?<=\\bbeing )(?:built|updated|redesigned)\\b)(?!\\s*\\?)|\\b(?:coming|launching) soon\\W{1,4}(?:our |the )?(?:brand )?(?:new )?web ?site\\b|\\b(?:building|working on|redesigning|preparing) our (?:brand )?(?:new )?(?:web ?site|site)\\b|\\bstore is in the works\\b|(?:网站|網站|本站|官网|官網|网店|網店)(?:目前|现在|現在|还在|還在|仍在|全新|[，,\\s])*${SOON_WORDS}(?=[\\s\\p{P}]|$)`, 'iu');
// The words of a hosting company's start page. They count when a heading, a title or a sentence begins with them, never in the middle of one and never in a question
const ALONE = '[\\s\\p{P}\\p{S}]*$', A_NAME = '[\\w-]{1,63}(?:\\.[\\w-]{1,63}){0,3}\\.[a-z]{2,24}', FIRST = '^[\\s\\p{P}\\p{S}]*(?:(?:sorry|notice|congratulations|welcome)[\\s\\p{P}]+)?';
const PARKED = new RegExp(FIRST + '(?:' + [
  '(?:this is )?(?:[\\w.\'’]{1,20} ){0,3}default (?:web ?|plesk |server )?page\\b', 'to nginx\\b', '(?:the )?future home of (?:\\S{1,60}\\.\\w{2,}|something)\\b', '(?:please )?upload your (?:web ?site|files)(?: files)? (?:in)?to (?:the )?public_html\\b'].join('|') + ')', 'iu');
// A domain that is for sale, parked or only registered. Web designers, hosting shops and people who sell domains write this too, so it also has to be about the address of the page itself: see `sale`
const STATE = '(?:is|may be|has been) (?:now |currently )?(?:for sale|parked|available for purchase)\\b', DOMAIN = '(?:premium )?domain(?: name)?';
const SALE = new RegExp(FIRST + '(?:' + [
  `(?:(?:this |the )?${DOMAIN} )?(?<name>${A_NAME}) ${STATE}`, `th(?:is|e) (?:${DOMAIN}|web ?page|web ?site) ${STATE}(?:[\\s:–-]+(?<other>${A_NAME})(?![\\w-]))?`, `(?:the )?${DOMAIN} (?:for sale|parked)${ALONE}`,
  `(?<only>this ${DOMAIN}(?: ${A_NAME})? (?:is|has been) (?:now |currently )?registered\\b|${DOMAIN} registered(?=${ALONE}))`, `buy this ${DOMAIN}(?: now| today)?${ALONE}`, `parked (?:free\\b|domain(?: name)?${ALONE})`,
  `domain (?:ini )?(?:untuk )?dijual${ALONE}`, `[此该該本]?(?:域名|網域|网域)(?:正在)?(?:出售|待售)${ALONE}`].join('|') + ')', 'iu');
const SUSPENDED = /^[^\p{L}\p{N}?？]*(?:(?:sorry|notice|error|attention)[^\p{L}\p{N}?？]+)?(?:(?:this|your|the|hosting|web|website|site|domain|user|customer|cpanel) )*(?:(?:account|web ?site|site|domain(?: name)?|hosting(?: plan| account| package)?) (?:(?:has|is|was|been|currently|temporarily) )*suspended|(?:account|web ?site|domain(?: name)?|hosting(?: plan| account| package)?) (?:(?:has|is|was|been) )*expired|account (?:(?:has|is|was|been|currently|temporarily) )*(?:disabled|deactivated)|bandwidth limit exceeded|(?:akaun|laman web|laman|domain)(?: (?:web|hosting|ini|anda|telah|sudah|kini))* (?:digantung(?: buat sementara(?: waktu)?)?|tamat tempoh)|(?:您的|你的|[该該此本])?(?:网站|網站|账户|帳戶|账号|帳號|域名|網域|网域|主机|主機)(?:目前|现|現)?(?:已经|已經|已|被)+(?:暂停|暫停|停用|过期|過期|到期)(?:服务|服務|使用|访问|訪問)?)[^\p{L}\p{N}?？]*$/iu; // the hosting company switched it off: a title, heading or block that says this and nothing else
const OF_THIS = /^[\s\p{P}\p{S}]*(?:(?:sorry|maaf|抱歉)[\s\p{P}]+)?(?:this |(?:akaun|laman web|laman|domain)(?: web)? ini |[该該此本])/iu; // a sentence that means the page it stands on
const PARKED_AT = /\/cgi-sys\/defaultwebpage\.cgi$/i, SERVER_PAGE = /^\s*it works!?\s*$/i, SERVER_WORDS = /\b(apache|nginx|web ?server|default (web ?)?page)\b/i, NAMES = new RegExp(`(?<![\\w.@-])${A_NAME}(?![\\w@-])`, 'gi');
// A whole sentence that says the website itself is away for a while
const AWAY = new RegExp('^[\\s\\p{P}\\p{S}]*(?:(?:sorry|maaf|harap maaf)[\\s\\p{P}]+)?(?:' + [
  '(?:(?:our|this|the) )?(?:new )?(?:web ?site|site|page|store) (?:is )?(?:currently |now |temporarily )?(?:(?:down )?(?:for|under|undergoing) (?:scheduled )?(?:maintenance|development)|private|disabled|unavailable|almost ready)',
  'under (?:scheduled )?maintenance|maintenance mode|briefly unavailable for scheduled maintenance', 'laman(?: web)?(?: ini| kami)? (?:sedang|dalam) (?:diselenggara|penyelenggaraan|dinaik ?taraf)', '(?:网站|網站|本站)(?:目前|正在)*(?:维护|維護|升级|升級)中?'].join('|') + ')' + ALONE, 'iu');
const ONLY_WAIT = /^[\s\p{P}\p{S}]*(?:敬请期待|敬請期待)[\s\p{P}\p{S}]*$/u; // "stay tuned" may stand behind anything
// "Coming soon" is about what stands on the page, not about its size (rules .12). The check stops only when EVERY word on the page is known to say nothing: that something comes soon, a thank you,
// the name of the business, the ways to reach it. One word that is not known (a film, a price, a town, a day) is content, and the normal report goes on.
// So a word that is missing here never tells an open business that it is closed. Never add a word that somebody can sell: "cookies", "home", "phone", "maintenance" and "building" say nothing only inside a phrase.
const EMPTY = new Set(`a an the and or but to for of in on at by with from it its this that is are be been being will was we were weve well us our you your youre i im me my here there now then soon very really so still just currently temporarily right almost
  nearly not yet quite all again later shortly while when until meanwhile meantime what have has had can if as up out into coming come comes launching launch opening making made getting get something some things thing great awesome amazing exciting excited big cool better new way
  site website webpage homepage page unavailable private please thank thanks sorry apologise apologize apologies inconvenience caused any visit visiting return kindly notify notified know email message name submit enter whatsapp call contact enquiries inquiries enquiry questions
  facebook instagram tiktok youtube twitter linkedin telegram wechat xiaohongshu follow like about login owner administrator admin user username password hello hi welcome dear visitors visitor everyone sdn bhd enterprise plt ltd
  laman sesawang ini kami anda kita sedang akan datang baru baharu tidak lama lagi sila tunggu nantikan kemunculan lawati semula kembali sebentar nanti kemudian terima kasih atas maaf mohon harap segala sebarang kesulitan yang untuk di ke dan dengan adalah ialah pada oleh
  hubungi ikuti emel selamat masih sesuatu hebat menarik melancarkan pelancaran segera`.trim().split(/\s+/));
const UNIT = '(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?|hari|jam|minit|saat|天|小?[时時]|分[钟鐘]?|秒)', OUR_SITE = '(?:our|this|the) (?:brand )?(?:new )?(?:web ?site|site|web ?page|home ?page|page)';
const AWAY_NOW = '(?:under|undergoing|down for|(?:briefly )?unavailable for|performing) (?:some )?(?:scheduled |planned )?(?:maintenance|construction|development)|(?:in )?maintenance mode(?: is on)?|(?:sedang|masih|dalam)(?: dalam)? (?:pembinaan|dibina|diselenggara(?:kan)?|penyelenggaraan|di ?naik ?taraf(?:kan)?|di ?kemas ?kini)',
  AWAY_ZH = '(?:正在|目前|[还還仍]在)*(?:建[设設]|施工|[维維][护護]|升[级級]|更新|改版|[制製]作)中|正在(?:建[设設]|[维維][护護]|升[级級]|更新|改版|[制製]作)(?:我[们們]的|本)?(?:新)?(?:[网網]站|官[网網])';
const PHRASES = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[AWAY_NOW, `(?:\\d{1,3}\\s*${UNIT}[\\s:,]*){2,}`,
  `(?:building|rebuilding|redesigning|updating|upgrading|improving|preparing|working (?:hard )?on|doing (?:some )?work on) ${OUR_SITE}`, '(?:still )?being (?:built|rebuilt|updated|upgraded|redesigned)', 'work(?:ing)? in progress', 'working (?:hard )?(?:on (?:it|this|something)|to bring you)', 'performing some',
  '(?:will |to )?(?:be|check|come|visit(?: us)?) back(?: (?:very )?(?:soon|shortly|later|again|online))?', 'back (?:very )?(?:soon|shortly|later|online)', '(?:be|go|going|get|getting|come|coming) (?:back )?(?:online|live)', '(?:online|live|available) (?:very )?(?:soon|shortly)', '(?:be|become|not|not yet) available', '(?:almost|nearly|not|not yet|not quite|getting|get|be) ready', '(?:be|being) launched', 'akan (?:dibuka|dilancarkan)',
  'brand new', 'something (?:very |really )?special', 'something (?:\\p{L}+ )?is (?:brewing|happening)', 'on the horizon', 'pardon our dust', '(?:our store is )?in the works', 'for being patient', '(?:for )?your (?:patience|support|understanding|interest)(?: and (?:patience|support|understanding))?',
  'stay tuned', '(?:stay|keep|get) in touch', '(?:be the )?first to know', 'let (?:you|us) know', '(?:at|in) (?:the|a) (?:moment|minute)', 'in (?:a|the next|just a) few (?:days|weeks|months)', 'briefly unavailable', 'published soon', 'send us a message', 'write to us',
  'log ?in', 'sign ?(?:in|up)', 'lost (?:your )?password', 'forgot(?:ten)? (?:your )?password', 'remember me', 'enter using password', 'to request access', 'e-?mail address', 'subscribe(?: to our newsletter)?', 'skip to (?:main )?content',
  'privacy policy', 'terms (?:and|&|of) (?:conditions|use|service)', 'cookies? (?:policy|settings|notice)', '(?:we|this (?:web)?site) uses? cookies', 'accept (?:all )?cookies', 'all rights reserved', 'copyright', '(?:proudly )?powered by (?:wordpress|wix|shopify|squarespace|elementor|seedprod)', 'new wordpress (?:web)?site', 'wordpress\\.com',
  'laman web', 'hampir siap', '(?:se)?suatu yang (?:hebat|istimewa|menarik)', 'atas (?:kesabaran|sokongan)(?: anda)?'].join('|')})(?![\\p{L}\\p{N}])`, 'giu');
const PHRASES_ZH = new RegExp(`${AWAY_ZH}|${'我[们們]的?|本[网網]?站|[网網][站页頁]|官[网網]|全新|即[将將]|(?<=(?:即|很快|会|會)[将將]?)(?:推出|上[线線])|敬[请請]|期待|稍[后後]|再[来來试試]|[访訪][问問]|回[来來](?!了)|感[谢謝]|[谢謝][谢謝]|耐心|等[待候]|支持|理解|[谅諒]解|原[谅諒]|[见見][谅諒]|[关關]注|抱歉|[对對]不起|不便|造成|[带帶][来來]|之[处處]|[联聯][系繫络絡]|微信|[脸臉][书書]|小[红紅][书書]|很快|目前|[现現]在|尚未|完成|准[备備]|[欢歡]迎|光[临臨]|版[权權]所有|[请請您你的新了将將会會在还還与與和给給此该該再]'}`, 'gu'); // Chinese has no spaces, so what is left behind these words counts
const NAV = /^(?:(?:home|about(?: us)?|contact(?: us)?|laman utama|tentang kami|首[页頁]|主[页頁]|[关關][于於]我[们們])[\s|/·•]*)+$/i; // a small menu that names nothing
const FIGURES = /\d[.,/]\d|\d\s*%|[$€£¥]\s*\d|\d[.:]\d\d\s*(?:-|–|—|~|to|hingga|至|到)\s*\d|\b24 ?(?:hours|hrs|jam|小)|\b7 ?(?:days|hari|天)/i; // a price, a date, opening hours
const YOURS = /(?<!\bis this )\byour (?:[a-z]+ )?(?:web ?site|site|web ?page|page)\b|\blaman(?: web| sesawang)? anda\b|[您你]的(?:新)?(?:[网網][站页頁]|官[网網])/i; // who writes about "your website" makes websites
const CALLS = /(?:(?:tel|phone|telephone|mobile|telefon|hp|电话|電話)(?: no| number)?\s*[:：.]?\s*)?(?<![\d.,])(?:\+?\d{1,3}[\s-]?)?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}(?![\d.,]?\d)/gi, MAILS = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{2,63}){1,4}/g;
const WAITS = new RegExp(`\\b(?:(?:coming|launching|opening|launch|open|back|available|published|live|online) (?:very )?(?:soon|shortly)|stay tuned|on its way|(?:site|website|page) (?:is )?(?:still )?being (?:built|rebuilt|updated|upgraded|redesigned)|akan datang|nantikan|tidak lama lagi|sebentar lagi)\\b|即[将將]|敬[请請]期待|稍[后後]|\\b(?:${AWAY_NOW})\\b|${AWAY_ZH}`, 'iu');
/** Does every word of this text say nothing? `store`: behind a password box "our store" is the online shop itself. */
function empty(text, store) {
  if (FIGURES.test(text) || YOURS.test(text)) return false;
  const rest = text.split(/\s{2,}/).filter((x) => !NAV.test(x.trim())).join('  ').replace(MAILS, ' ').replace(CALLS, ' ').replace(PHRASES_ZH, ' ');
  const words = rest.replace(PHRASES, ' ').replace(/['’]/g, '').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  return words.every((w) => EMPTY.has(w) || /^(?:\d{1,3}|20\d\d)$/.test(w) || (store && w === 'store'));
}
const SUSPENDED_AT = /\/suspended(?:[-_.]?page)?(?:\.\w+)?\/?$/i;
// The hosting company's own words around a parked name can be many, so these count on fuller pages too: a title that says nothing else, on any page; the rest under 250 words.
const PARKED_PAGE = /^(parking page|(this )?(domain|page|site|website)( name)? (is )?(parked|for sale)|parked (page|domain|site)( name)?|default web ?site page|iis windows( server)?|此?域名(正在)?出售)[\s\p{P}\p{S}]*$/iu;
const PARKED_TITLE = /^index of \//i;
const WALL_TITLE = /^(just a moment|one moment, please|attention required|checking your browser|access denied|bot verification|security check|please wait|robot challenge|ddos-guard)\b/i;
const WALL = /\b(verify(ing)? (that )?you are (a )?human|checking your browser before|request (has been|was) blocked|you have been blocked|enable javascript and cookies to continue|sucuri website firewall|request unsuccessful\. incapsula|your access to this (site|service) has been (limited|blocked))\b/i;

const bare = (host) => host.replace(/^www\./, '');

const asks = (x) => /[?？]\s*$/.test(x), itself = (x) => !asks(x) && OF_ITSELF.test(x), says = (x) => !asks(x) && SOON_HEADING.test(x), away = (x) => !asks(x) && AWAY.test(x);
const titleParts = (t) => t.split(/\s[-–—]\s|[|•·»«]/).map((x) => x.trim()).filter(Boolean);
const sentencesOf = (text) => text.split(/\s{2,}/).flatMap((x) => x.split(/(?<=[.!?|])\s+|(?<=[。！？])/)).filter((x) => x.length < 300);
/** The page says that it comes soon, or that the website is away, and nothing else of its own. */
function onlySoon(page, hosts) {
  if (page.words > 150 || page.text.length > 20000 || page.frames > 0 || page.embeds > 0 || (page.holes > 0 && page.scripts + page.inline > 0)) return false; // a place that a script may fill was not seen
  const parts = titleParts(page.title || ''), soon = (x) => says(x) || itself(x) || away(x), short = (x) => !!x && !/\d/.test(x) && x.split(/\s+/).length <= 6 && !soon(x) && !empty(x);
  // What the business may be called: its own name for itself, or ONE part of the title. When the title gives no name, the main heading may
  const called = [page.name || '', ...parts].filter(short), names = called.length ? called : [page.h1.length === 1 ? page.h1[0] : ''].filter(short);
  const plainText = hosts.flatMap((h) => ['www.' + bare(h), bare(h)]).reduce((t, h) => t.replaceAll(h, ' '), page.text);
  return ['', ...names, ...names.map((x) => x.replace(/\s+(?:sdn\.? bhd|enterprise|plt|ltd)\.?$/i, ''))].some((name) => {
    const without = (t) => (name ? t.toLowerCase().replaceAll(name.toLowerCase(), () => ' ') : t); // plain text, never a pattern: the name comes from a stranger's page
    const text = without(plainText), logo = page.alts.findIndex((x) => /^(?:\S+\s+){1,6}logo$/i.test(x)), pictures = page.alts.filter((x, i) => i !== logo).map((x) => (x ? without(x).replace(/\b(?:logo|icon|background)\b/gi, ' ') : 'a picture without a word'));
    if (page.scripts + page.inline > 0 && [...parts, page.description || ''].some((x) => { const w = without(x).trim(); return !NOTHING.test(w) && !soon(x) && !FILLER.has(w.toLowerCase()) && !empty(w); })) return false;
    if (![text, ...pictures].every((x) => empty(x, page.password))) return false;
    return parts.some(soon) || soon(page.title || '') || sentencesOf(text).some((x) => !asks(x) && [WAITS, OF_ITSELF, AWAY].some((re) => re.test(x)));
  });
}

/** A page from a website's security instead of the website itself. Its words in the text only count when the page offers nothing else to do. */
function isWall(r, page, html) {
  if (r.headers['cf-mitigated'] || r.headers['sg-captcha'] || /^(challenge|captcha)$/i.test(r.headers['x-amzn-waf-action'] || '')) return true;
  if ([403, 406, 429].includes(r.status)) return true;
  return !!page && page.words < 120 && (WALL_TITLE.test(page.title || '') || (WALL.test(page.text) && !page.contact && page.links <= 3) || (page.words < 50 && html.includes('_Incapsula_Resource')));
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
  const { host, path } = first, site = host + (path === '/' ? '' : path); // `site` is what the sentences name
  const ask = makeAsk({ fetch, note, wait, now, limits });
  const files = new Map(), read = new Map(); // scheme and host -> what its robots.txt says (the second map: once that is known)

  /** Follows redirects by hand. Every address goes through the filter just before it is asked for. */
  async function follow(from, { hops, max, only, gate, onPage, stay, turn }) { // stay: only this website, with or without www. turn: may end it after a forward
    let url = from, cookie = false;
    const seen = new Set();
    for (let hop = 0; ; hop++) {
      const a = checkAddress(url);
      if (!a.ok) return { why: a.why === 'own_home' ? 'ours' : a.why, name: a.name, refused: true, hop };
      if (stay && bare(a.host) !== bare(stay)) return { why: 'elsewhere', url: a.url };
      if (seen.has(a.url) || hop > hops) return { why: cookie ? 'cookie' : 'circle', url: a.url }; // with a cookie it may be a website that only opens for readers that keep one
      seen.add(a.url);
      const enough = hop && turn?.(new URL(a.url));
      if (enough) return enough;
      const shut = await gate?.(a);
      if (shut) return shut;
      const r = await ask(a.url, { max, only });
      if (r.why) return { ...r, url: a.url, hop };
      if (r.headers['set-cookie']) cookie = true;
      if (isForward(r.status) && r.headers.location) {
        try { url = new URL(r.headers.location, a.url).href; } catch { return { why: 'not_address', refused: true, hop }; }
        continue;
      }
      const next = onPage?.(r, a.url);
      if (next) { url = next; continue; }
      return { ...r, url: a.url, host: a.host, hop };
    }
  }

  /** robots.txt of one website, asked for once. `state`: read, none (there is no file), hidden or unknown. */
  function robotsOf(origin) {
    if (!files.has(origin)) files.set(origin, readFile(origin).then((file) => { if (!file.why) read.set(origin, file); return file; })); // the promise, so two checks at the same time share one request
    return files.get(origin);
  }
  async function readFile(origin) {
    const r = await follow(origin + '/robots.txt', { hops: limits.hops, max: limits.robots, // five forwards, also to another website: what stands there counts here (RFC 9309, "Redirects")
      turn(u) {
        const last = u.pathname.split('/').at(-1);
        if (u.pathname === '/robots.txt' && read.has(u.origin)) return { why: 'known', file: read.get(u.origin) };
        if (/robot|\.txt$/i.test(last)) return null;
        if (!last || /\.html?$|^(404|home|index|error|not-?found)$/i.test(last) || LOGIN.test(u.pathname)) return { why: 'page' }; // it leads to a page: there is no such file, and that page is not opened here
        return u.origin === origin ? null : { why: 'elsewhere', url: u.href }; // an odd name: on the same website it may still be the file
      } });
    if (r.why === 'known') return r.file;
    const file = meaning(r), at = r.why ? null : new URL(r.url);
    if (at && at.origin !== origin && at.pathname === '/robots.txt' && !files.has(at.origin)) { files.set(at.origin, Promise.resolve(file)); read.set(at.origin, file); } // read on the way: not asked for again
    return file;
  }
  function meaning(r) {
    if (r.why === 'page') return { state: 'none', robots: readRobots('') };
    if (r.why) return { state: 'unknown', why: r.why, code: r.code, reason: r.reason, at: r.url };
    if (r.status === 200) { const robots = readRobots(readText(r.bytes, r.headers['content-type'])); return { state: robots.groups.length || robots.sitemaps.length ? 'read' : 'none', robots }; }
    if ([401, 403].includes(r.status)) return { state: 'hidden' }; // we may read on, but we don't know what it says
    if (r.status >= 400 && r.status < 500 && r.status !== 429) return { state: 'none', status: r.status, robots: readRobots('') };
    return { state: 'unknown', status: r.status };
  }
  /** May our reader open this address? Only asked when nobody asked us to look. */
  async function gate(a) {
    if (!gentle) return null;
    const u = new URL(a.url);
    const file = await robotsOf(u.origin), there = file.at ? new URL(file.at) : null, at = there ? there.hostname : u.hostname;
    if (file.why === 'not_saved' && (u.protocol === 'http:' || at !== u.hostname || there?.pathname !== '/robots.txt')) return null; // a visit from before this file was asked for
    if (file.why && !['circle', 'cookie', 'elsewhere', 'private', 'ours', 'social', 'not_address'].includes(file.why)) { // it didn't answer: no second knock. Without any connection the whole address is dead; in all other cases only this file is known not to answer
      const whole = ((['refused', 'cert', 'dns'].includes(file.why) || file.code === 'EAI_AGAIN') && at === u.hostname) || ['time', 'limit', 'not_saved', 'stopped_here'].includes(file.why);
      return { why: whole ? file.why : 'robots_silent', only: file.why, code: file.code, reason: file.reason, url: a.url, at: file.at };
    }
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
  const silent = home.why === 'robots_silent' && ['reset', 'slow'].includes(home.only) && (home.at || '').startsWith(new URL(first.url).origin + '/');
  if ((silent || ['refused', 'reset', 'slow', 'cert'].includes(home.why)) && home.url === first.url) { // the secure address did not open: the plain one, once
    const secure = home;
    files.clear(); // that one didn't answer: it may be asked for again when http:// leads back to it
    const lock = !gentle && ['slow', 'reset'].includes(secure.why) ? robotsOf(new URL(first.url).origin) : null; // is it only this page, or the whole secure address? The careful way knows it already
    home = await openHome(`http://${host}${path}`); await lock;
    https = silent || (['slow', 'reset'].includes(secure.why) && read.has(new URL(first.url).origin)) ? 'unsure' : secure.why; certReason = secure.reason || null; // when its robots.txt did answer there, the lock works
    if (['refused', 'reset', 'slow', 'cert', 'time', 'limit', 'not_saved', 'robots_silent'].includes(home.why)) {
      if (https !== 'cert' && (['refused', 'cert'].includes(home.why) || (home.why === 'reset' && https !== 'unsure')) && (home.at || home.url || '').startsWith('https:')) return ended('https_dead', 'https_dead', { host: site });
      home = ['slow', 'robots_silent'].includes(secure.why) && !['slow', 'time', 'limit', 'not_saved', 'robots_silent'].includes(home.why) ? home : secure; // nothing opened: say why the first one didn't, unless the second one says more
    }
  }

  if (home.why) {
    const why = home.why;
    if (why === 'circle') return ended('circle', 'circle', { host: site });
    if (why === 'cookie') return stopped('cookie', { host: site });
    if (why === 'social') return stopped('social_forward', { name: home.name, host: site });
    const there = home.at || home.url || '', to = /^https?:/.test(there) ? new URL(there).hostname : host; // where a forward led
    if (why === 'dns' && to !== host) return stopped('lost_forward', { host: site, value: to });
    if (why === 'private' && home.hop > 0) return stopped('bad_forward', { host });
    if (why === 'cert') return ended('https_dead', 'cert_bad', { host: new URL(home.at || home.url).hostname, reason: certReasons[home.reason] });
    return stopped({ dns: 'not_found', refused: 'no_answer', reset: 'no_answer', time: 'slow', limit: 'slow', not_address: 'bad_forward', not_saved: 'broken' }[why] || why, { host });
  }
  const final = home.url;
  if (home.status === 401) return stopped('login', { host, final });
  if (home.status !== 200) {
    html = ''; page = null;
    if (isHtml(home) && home.bytes.length) { html = readText(home.bytes, home.headers['content-type']); page = readPage(html); }
    const nowhere = NOWHERE.exec(/cloudflare/i.test(home.headers.server || '') ? page?.text.slice(0, 5000) || '' : '');
    if (nowhere) return ended('error', 'nowhere', { host, final, n: nowhere[1], value: bare(home.host).replace(SUFFIX, '').includes('.') ? '' : fill(heads.tryOther, { value: home.host.startsWith('www.') ? bare(home.host) : 'www.' + home.host }) });
    if (isWall(home, page, html)) return stopped('blocked', { host, final });
    if (home.status < 400) return stopped('unreadable', { host, final }); // an answer without a page
    return ended('error', page && HOSTED.test(page.title || '') ? 'switched_off' : 'error', { host, final, n: home.status });
  }
  if (!isHtml(home)) return stopped('file', { host, final });
  if (isWall(home, page, html)) return stopped('blocked', { host, final });
  if ((NOT_OPEN.test(new URL(final).pathname) && page.words < 200) || (page.password && onlySoon(page, [host, new URL(final).hostname]))) return stopped('holding', { host, final });
  if ((LOGIN.test(new URL(final).pathname) && page.words < 200) || (page.password && page.words < 50 && page.links <= 4 && page.images <= 2)) return stopped('login', { host, final });

  /* 2. The small files */
  const origin = new URL(final).origin;
  const folder = websiteFolder(home.host, new URL(final).pathname); // on a shared address the files at the top belong to the company, not to this website
  const jobs = {
    robots: () => robotsOf(origin),
    plainDoor: async () => { // does http:// lead to https://? Stops as soon as it does.
      if (https !== 'ok' || final.startsWith('http:')) return 'none'; // known already
      let url = `http://${host}${path}`;
      for (let hop = 0; hop < 3; hop++) {
        const a = checkAddress(url);
        if (!a.ok) return 'unknown';
        const shut = await gate(a);
        if (shut) return shut.why === 'refused' ? 'closed' : 'unknown';
        const r = await ask(a.url, { max: limits.page, only: (x) => x.status === 200 && isHtml(x) });
        if (r.why) return r.why === 'refused' ? 'closed' : 'unknown';
        let next = isForward(r.status) ? r.headers.location : null;
        if (!next) {
          if (r.status !== 200 || !r.bytes.length) return 'unknown'; // without its text we can't know whether it moves people on
          const t = readText(r.bytes, r.headers['content-type']), p = readPage(t);
          if (isWall(r, p, t) || p.toLock || p.sends) return 'unknown'; // a script may still move people to the lock
          if (!p.refresh || p.refresh.after > 5) return r.cut ? 'unknown' : 'open';
          next = p.refresh.to; // a page that only says "go there"
        }
        try { url = new URL(next, a.url).href; } catch { return 'unknown'; }
        if (url.startsWith('https:')) return 'forwards';
      }
      return 'unknown';
    },
  };
  const small = (path) => follow(new URL(path, origin).href, { hops: limits.fileHops, max: limits.file, gate, stay: home.host }); // one small file of the same website
  const llms = async () => {
    if (folder) return 'unknown';
    const r = await small('/llms.txt');
    if (r.why) return 'unknown';
    const t = r.status === 200 ? readText(r.bytes) : '';
    if (r.status === 200) return t.trim().length > 20 && !/^\s*</.test(t) ? 'found' : 'none';
    return r.status === 404 || r.status === 410 ? 'none' : 'unknown';
  };
  const sitemap = async () => {
    if (folder) return { state: 'unknown' };
    const file = await robotsOf(origin);
    const tries = [];
    let unsure = !file.robots; // it may name a place that we can't know
    for (const line of file.robots?.sitemaps || []) { // a stranger's text: the same filter, and only this website
      let a;
      try { a = checkAddress(line, origin + '/'); } catch { continue; }
      if (a.ok && bare(a.host) === bare(home.host)) { if (!tries.includes(a.url)) { if (tries.length < 2) tries.push(a.url); else unsure = true; } } // more than we open: the others may be fine
      else unsure = true; // it names one somewhere else: we don't go there, and we don't say it is missing
    }
    const named = tries.length;
    for (const p of ['/sitemap.xml', '/sitemap-index.xml', '/sitemap_index.xml']) if (tries.length < 4 && !tries.includes(origin + p)) tries.push(origin + p);
    for (const [n, url] of tries.entries()) {
      const r = await small(url);
      if (r.why) { if (r.why !== 'circle') unsure = true; continue; }
      if (r.status === 200) {
        const t = readText(r.bytes);
        if (/<([\w-]{1,30}:)?(urlset|sitemapindex)\b/i.test(t) || (r.bytes[0] === 0x1f && r.bytes[1] === 0x8b)) return { state: 'found' };
        if (n < named && (/<(rss|feed)\b/i.test(t) || /^\s*https?:\/\//i.test(t))) return { state: 'found' }; // a plain list or a feed that robots.txt names is allowed as well
      } else if (r.status !== 404 && r.status !== 410) unsure = true;
    }
    return { state: unsure ? 'unknown' : 'none', named: named ? tries[0] : null };
  };
  let door, robots, ranking;
  if (gentle) { robots = await jobs.robots(); door = await jobs.plainDoor(); ranking = await llms(); }
  else {
    [robots, door, ranking] = await Promise.all([jobs.robots(), jobs.plainDoor(), llms()]);
    const us = robots.robots && robotsSay(robots.robots, OUR_NAME, '/');
    if (us?.own && !us.allowed) return stopped('keeps_out', { host, final });
  }
  const list = await sitemap();

  return judge({ host, path, final, page, cut: home.cut, headers: home.headers, chain: home.chain !== false, https, certReason, door, robots, sitemap: list, llms: ranking });
}

/* ---------- The rules ---------- */

/** No report: one honest line. */
function stopped(why, { host, final, name, value } = {}) {
  const w = stops[why] || stops.broken;
  return { rules: RULES, kind: 'stopped', why: stops[why] ? why : 'broken', host, final, title: w.title, text: fill(w.text, { host, value, name: name && (/^([AEIO]|X$)/.test(name) ? 'an ' : 'a ') + name }) };
}
/** One finding, and nothing else can be seen until it is fixed. */
function ended(why, id, values) {
  const w = fixFirst[id] || findings[id];
  const v = Object.fromEntries(Object.entries(values).map(([k, x]) => [k, plain(x)]));
  return { rules: RULES, kind: 'fix_first', why, host: values.host, final: values.final, top: [{ id, points: 3, small: false, title: fill(w.title, v), saw: fill(w.saw, v), why: fill(w.why, v), how: fill(w.how, v).trim() }], more: [], passed: [], looks: [], extras: [], unchecked: [] };
}

/** [how serious: 3 blocks Google or visitors, 2 costs clicks or trust, 1 polish; how sure: 1 proven by one read, 0.7 likely, 0.4 a hint].
    The order of this list breaks a tie. `check` says which line it belongs to: one check takes one place, with its worst result. */
export const OUTCOMES = {
  no_https: ['secure', 3, 1], https_back: ['secure', 3, 1], cert_bad: ['secure', 3, 1], noindex: ['google_tag', 3, 1], robots_google: ['google_robots', 3, 1], robots_down: ['google_robots', 3, 0.7], google_host: ['google_robots', 3, 1], canonical_other: ['main_version', 3, 1], phone_none: ['phone', 3, 1],
  http_open: ['secure', 2, 1], title_missing: ['title', 2, 1], title_filler: ['title', 2, 1], https_typed: ['secure', 2, 1], no_text: ['words', 2, 1], framed: ['words', 2, 1], html_heavy: ['weight', 2, 1],
  title_name_only: ['title', 2, 0.7], script_forward: ['words', 2, 0.7], thin_text: ['words', 2, 0.7], title_tiny: ['title', 2, 0.7], desc_missing: ['description', 2, 0.7], h1_none: ['heading', 2, 0.7], canonical_broken: ['main_version', 2, 0.7], ai_blocked: ['ai', 2, 0.7], cert_name: ['secure', 2, 0.7],
  title_short: ['title', 1, 1], title_long: ['title', 1, 1], h1_filler: ['heading', 1, 1], canonical_http: ['main_version', 1, 1], desc_short: ['description', 1, 1], desc_long: ['description', 1, 1], canonical_missing: ['main_version', 1, 1], lang_missing: ['language', 1, 1], lang_wrong: ['language', 1, 1],
  h1_many: ['heading', 1, 0.7], sitemap_missing: ['sitemap', 1, 0.7], alt_missing: ['pictures', 1, 0.7],
};
const ORDER = Object.keys(OUTCOMES);
const OF_THE_PAGE = new Set(['google_tag', 'main_version', 'phone', 'title', 'description', 'words', 'heading', 'language', 'pictures', 'contact', 'facts']); // not checked only ever means here: we stopped reading before the end
export const CHECKS = ['opens', ...Object.keys(unchecked).filter((c) => !['llms', 'contact', 'facts'].includes(c))]; // every check that can be "fine", in the order of the report
const SURE = 0.7;

const FILLER = new Set(['home', 'home page', 'homepage', 'main', 'main page', 'index', 'default', 'untitled', 'untitled document', 'welcome', 'start', 'front page', 'page', 'new page', 'new page 1', 'my site', 'mysite', 'my website', 'my blog', 'my wordpress blog', 'our website', 'our web site', 'our site', 'our official website', 'our homepage', 'our home page', 'the homepage', 'the home page', 'the website', 'the official website', 'this website', 'laman web', 'laman web kami', 'laman web rasmi kami', 'website kami', 'my wordpress site', 'just another wordpress site', 'wordpress', 'website', 'web site', 'site title', 'new site', 'official website', 'official site', 'official', 'laman utama', 'halaman utama', 'utama', 'laman web rasmi', 'laman rasmi', 'selamat datang', '首页', '首頁', '主页', '主頁', '欢迎', '歡迎', '欢迎光临', '官网', '官方网站']);
const H1_FILLER = new Set(['latest news', 'news', 'about', 'about us', 'contact', 'contact us', 'services', 'our services', 'products', 'our products', 'gallery', 'promotion', 'promotions', 'hello world', 'featured products', 'berita terkini', 'tentang kami', 'hubungi kami', 'produk kami', 'perkhidmatan kami', '最新消息', '关于我们', '關於我們', '联系我们', '聯絡我們', '产品', '產品']);
const SMALL_WORDS = new Set(['sdn', 'bhd', 'berhad', 'plt', 'enterprise', 'enterprises', 'm', 'co', 'ltd', 'company', 'the', 'and', 'of', 'official', 'website', 'welcome', 'to', 'my']);
const SUFFIX = /\.(com|net|org|edu|gov|name|biz|co|web|or|ac)\.[a-z]{2}$|\.[a-z0-9-]+$/;
/** "www.example-bakery.com.my" -> "example-bakery": the part people choose themselves. */
const ownName = (host) => bare(host).replace(SUFFIX, '').split('.').at(-1);

// Titles that came with a template, a builder or a new project
const TEMPLATE = /^(?:just another wordpress site|bootstrap(?: \d+)?(?: [a-z]+)? template|html5? template|(?:your |my )?(?:site|page|website) title(?: (?:goes )?here)?|(?:your )?(?:company|business) name(?: (?:goes )?here)?|my wordpress website|(?:insert )?title (?:goes )?here|vite(?: ?\+ ?[\w.]+)+(?: app)?|(?:vite|react|next\.?js|nuxt|vue|angular|create next|create react) app)$/;
const FILLER_ZH = /^(我们|我們|本公司|公司|的|官方|官网|官網|网站|網站|网页|網頁|首页|首頁|主页|主頁|欢迎|歡迎|光临|光臨|来到|來到|您)+$/;
const WELCOME = /^(welcome to|selamat datang ke)\s+/;
// The number a company is registered under, behind its name
const NUMBER = /[\s([.]+(?:(?:company|co|reg|registration)\.?\s*no\.?\s*:?\s*)?[a-z]{0,3}\d{5,12}(?:-[a-z]{1,3})?[\s)\]]*$/i;
const COMPANY = /(^|\s)(sdn\.?\s?bhd|bhd|berhad|enterprise|enterprises|plt)$|有限公司$/;
// Areas people search with. A title that holds one says more than a name.
const PLACES = /\b(kuala lumpur|kl|selangor|petaling jaya|pj|shah alam|subang|klang|puchong|cheras|ampang|kajang|bangi|rawang|sepang|cyberjaya|putrajaya|penang|pulau pinang|george ?town|butterworth|bukit mertajam|ipoh|perak|taiping|johor|johor bahru|jb|batu pahat|muar|kluang|melaka|malacca|seremban|negeri sembilan|port dickson|kuantan|pahang|cameron highlands|terengganu|kelantan|kota bharu|kedah|alor setar|sungai petani|langkawi|perlis|sabah|kota kinabalu|sandakan|tawau|sarawak|kuching|miri|sibu|bintulu|labuan|batu caves|seri kembangan|damansara|bayan lepas|kulai|skudai|pasir gudang|nilai|kepong|setapak|segamat|kulim|teluk intan|sitiawan|manjung|kemaman|dungun|bentong|genting|banting|semenyih|balakong|bangsar|mont kiara|gombak|iskandar puteri|bukit jalil|sri petaling)\b|吉隆坡|雪兰莪|雪蘭莪|槟城|檳城|怡保|新山|柔佛|马六甲|馬六甲|沙巴|砂拉越|古晋|古晉/;
const COUNTRY = /\bmalaysia\b|马来西亚|馬來西亞/; // says where, but in "Example (Malaysia) Sdn Bhd" it is a part of the name

/** What does this title hold? kind: `filler` (it could stand on any website), `name` (only the name), `same` (the same few words as the page's own name for
    the website, og:site_name, which may say what it sells) or `says`. It is the name when every word of it is in the web address, or when it ends like a
    company name. `known`: we know that because the words are the same. */
export function readTitle(whole, host, name = '') {
  const [top, ...dirs] = host.split('/'), address = (dirs.length ? dirs.join('') : bare(top).replace(SUFFIX, '')).toLowerCase().replace(/[^a-z0-9]/g, '');
  const called = (t) => t.toLowerCase().replace(/[!.,:…]+$/, '').trim();
  const given = name && width(name) <= 40 && (name.match(/[\p{L}\p{N}\p{M}]+/gu) || []).length <= 5 ? called(name) : null;
  let title = whole;
  for (let i = 0; i < 3; i++) title = title.replace(NUMBER, ''); // the new number, the old one and a stray one
  if (!COMPANY.test(called(title))) title = whole;
  const small = title.toLowerCase();
  if (PLACES.test(small) || (COUNTRY.test(small) && !COMPANY.test(called(title)))) return { kind: 'says' };
  let parts = 0, known = 0, self = 0, company = false, left = false, size = 0; // left: a part of it is the template's own text
  for (const raw of title.split(/\s+[-–—:~]+\s+|:\s+|\s*[|•·»«–—]+\s*/)) {
    const part = called(raw).replace(WELCOME, '');
    if (TEMPLATE.test(part)) { left = true; continue; }
    if (!part || FILLER.has(part) || FILLER_ZH.test(part.replace(/\s/g, ''))) continue;
    const words = part.match(/[\p{L}\p{N}\p{M}]+/gu) || [];
    if (!words.length) continue; // only signs
    parts++; size = words.length;
    const own = words.filter((w) => !SMALL_WORDS.has(w));
    if (!own.length || (own.join('').length >= 3 && own.every((w) => address.includes(w)))) known++;
    else if (part === given && !COMPANY.test(part)) self++;
    else company = COMPANY.test(part) && words.length <= 8;
  }
  if (!parts) return { kind: 'filler' };
  if (left && parts === 1 && size <= 5) return { kind: 'name', left }; // the name, and what the template put behind it
  if (known === parts) return { kind: 'name', known: true };
  if (known + self === parts) return { kind: 'same' };
  return { kind: parts === 1 && company ? 'name' : 'says' };
}
export const titleKind = (...about) => readTitle(...about).kind;

/** Does a robots tag, or the X-Robots-Tag header, keep Google out? The header can hold rules for one robot ("otherbot: noindex"), so each rule keeps the
    name in front of it. "max-image-preview: none" is about pictures only. */
function hides(value = '') {
  let who = '';
  for (const part of value.toLowerCase().split(',')) {
    const m = /^\s*([a-z0-9_-]+)\s*:\s*(.*)$/.exec(part);
    if (m && /^(max-|unavailable_after)/.test(m[1])) continue;
    if (m) who = m[1];
    if (/(^|\s)(noindex|none)(\s|$)/.test(m ? m[2] : part) && (who === '' || who === 'googlebot')) return true;
  }
  return false;
}

// Addresses that many different websites share: the part in front is the website.
const LOREM = /^\W*lorem ipsum\b|^web site created using create-react-app/i;
const SHARED = /(^|\.)(blogspot\.[a-z]{2,3}(\.[a-z]{2})?|wordpress\.com|wixsite\.com|weebly\.com|github\.io|myshopify\.com|easy\.co|webflow\.io|netlify\.app|vercel\.app|pages\.dev|web\.app|business\.site)$/;
const sisters = (a, b) => (SHARED.test(a) || SHARED.test(b) ? SHARED.test(a) && SHARED.test(b) && bare(a).split('.')[0] === bare(b).split('.')[0] : ownName(a) === ownName(b));
const WORKSHOP = /^(staging|stage|dev|test|demo|beta|uat|preprod)\d{0,3}[.-]/; // where a website is tried out before it goes live
/** The address to put in the main-version tag: without a visitor's own "?..." part and without index.php. */
const mainAddress = (url) => { const u = new URL(url); return u.origin + u.pathname.replace(/\/(index|default|home)\.(php|html?|aspx?|jsp)$/i, '/'); };

/** The path of an address, to see whether two addresses are the same page: without index.php, a last "/" and capital letters. "" is the home page. */
const pathOf = (url) => {
  const path = new URL(mainAddress(url)).pathname;
  let end = path.length;
  while (path[end - 1] === '/') end--;
  return path.slice(0, end).toLowerCase();
};

/** Facts in, report out. */
export function judge(f) {
  const { host, path: typed = '/', final, page, cut } = f;
  const headCut = cut && !page.headDone; // what stands in the head of a page is known once the head was read to its end
  const home = new URL(final).hostname, folder = websiteFolder(home, new URL(final).pathname).toLowerCase();
  const site = host + (typed === '/' ? '' : typed); // what the sentences name: on a shared address with the folder
  const found = [], hints = [], extra = [], skipped = new Set();
  const put = (id, values = {}, sure) => {
    const [check, serious, usual] = OUTCOMES[id];
    const s = Math.min(usual, sure ?? usual);
    found.push({ id, check, points: Math.round(serious * s * 10) / 10, sure: s, small: serious === 1, values });
  };
  const hint = (id, values = {}, check) => { hints.push({ id, text: fill(looks[id], values) }); if (check) skipped.add('-' + check); }; // a hint about a check takes the place of its "looks fine" line
  const fine = {}; // values for the "looks fine" lines
  const main = plain(final.startsWith('http:') ? mainAddress(final).replace(/^http:/, 'https:') + heads.onceSafe : mainAddress(final), 200); // first the lock, then the tag: never the advice to name the address without it

  // A page that is drawn or replaced by scripts tells us little about what people see, so what hangs on its text becomes a hint.
  const emptyish = page.words < 50, headings = page.h1.length + page.h1Roles;
  const nothingElse = page.images === 0 && headings === 0 && page.links < 3 && !page.contact; // only then is a frame or a forward all there is
  const forwards = page.words < 20 && page.forwards && !page.shell && nothingElse;
  const framed = !forwards && ((page.frameSets > 0 && emptyish) || (page.words < 20 && page.frames === 1 && nothingElse));
  const drawn = emptyish && !forwards && !framed && page.scripts > 0 && ((page.shell && page.images <= 1 && page.links < 3) || (page.words < 10 && page.images === 0 && (headings === 0 || page.shell))); // words that stand there without a script are not "only after scripts"
  const soft = drawn || forwards || framed ? 0.4 : 1; // title, description, heading, pictures, contact
  const softer = forwards || framed ? 0.4 : 1; // and on a page that is only a door, everything else about it as well
  const softText = emptyish && page.scripts > 0 ? 0.4 : soft; // a script may add the heading and the ways to reach you as well as the words
  if (!cut) {
    // Only on strong proof: a whole title, heading or line that says it, on a page with hardly anything else. Few words alone are no proof: that page gets the normal report
    const t = page.title || '', only = page.h1.length === 1 ? page.h1[0] : '', parts = titleParts(t), blocks = page.text.split(/\s{2,}/), lines = blocks.flatMap((x) => x.split(/(?<=[.!?。！？|])\s*/)).filter((x) => x.length < 300), sentences = page.words < 250 ? sentencesOf(page.text) : [];
    const little = page.words < 250, hardly = page.words < 20, small = page.images <= 2 && page.links <= 4, reached = !!(page.contact || page.reach);
    const open = reached && (page.images > 2 || page.links > 4), quiet = hardly || (emptyish && !reached); // who has something to say and a way to be reached is open, whatever one line says
    const path = new URL(final).pathname, saysLine = (x) => says(x) && !ONLY_WAIT.test(x);
    // For sale or parked: the page names its own address in that sentence, or in its title or heading, or its title says nothing else. Who shows several other names sells them
    const own = [host, new URL(final).hostname].map((x) => bare(x.toLowerCase())), names = (x) => (x.match(NAMES) || []).map((n) => bare(n.toLowerCase())), mine = (x) => names(x).some((n) => own.includes(n));
    const about = !t || mine(t) || mine(only) || (parts.length === 1 && SALE.test(t)), seller = little && new Set(names(page.text).filter((n) => !own.includes(n))).size > 1;
    const sale = (x) => { const g = !asks(x) && SALE.exec(x)?.groups, named = g && (g.name || g.other); return !!g && (named ? mine(named) : about) && !(g.only && !(emptyish && !reached)) && (!reached || !!g.name || x === only); };
    if (PARKED_AT.test(path) || (PARKED_PAGE.test(t) && !(reached && !hardly)) || (little && (PARKED_TITLE.test(t) || (!seller && [...parts, only, ...sentences].some(sale)))) || (emptyish && !reached && ([...parts, only, ...sentences].some((x) => !asks(x) && PARKED.test(x)) || (SERVER_PAGE.test(only) && page.images === 0 && (page.words < 6 || SERVER_WORDS.test(page.text)))))) return stopped('parked', { host, final });
    if ((little && (SUSPENDED_AT.test(path) || (!open && SUSPENDED.test(t)))) || (quiet && !reached && small && ([...parts, only, ...blocks].some((x) => SUSPENDED.test(x)) || sentences.some((x) => OF_THIS.test(x) && SUSPENDED.test(x))))) return stopped('suspended', { host, final });
    const named = /^(.{2,80}?)\s+(?:is |are |will be )?(?:coming|launching|opening) soon\W*$/i.exec(only)?.[1].trim().toLowerCase(); // "Example Bakery is coming soon"
    const itsName = !!named && [...parts, page.name || ''].some((x) => x.toLowerCase() === named);
    const nothing = page.words === 0 && !page.drawings && !drawn && !forwards && !framed && page.links < 3 && page.images === 0 && !reached && page.scripts === 0 && !page.moves; // an empty page
    if (nothing || onlySoon(page, own)) return stopped('holding', { host, final });
    const quote = [t, only, ...parts].find((x) => says(x)) || (itsName && only) || lines.find(itself) || (emptyish && sentences.find((x) => away(x) || saysLine(x))); // not sure: the report goes on, and only repeats what the page says
    if (quote) hint('says_soon', { value: plain(quote, 100) });
  }

  // 1. Secure address
  if (f.https === 'cert') {
    if (final.startsWith('https:')) put('cert_name', { reason: certReasons[f.certReason || 'other'], advice: bare(home) === bare(host) ? heads.coverBoth : fill(heads.coverToo, { host: site, final }) }); else put('cert_bad', { reason: certReasons[f.certReason || 'other'] });
  } else if (f.https === 'unsure') { if (final.startsWith('http:')) skipped.add('secure'); else if (home !== host) hint('typed_silent', { value: 'https://' + site, final }); // that page did not answer, but the lock is not known to be broken
  } else if (f.https !== 'ok' && (final.startsWith('http:') || home !== host)) { // on the same address it did open in the end
    put(final.startsWith('http:') ? 'no_https' : 'https_typed', { value: f.https === 'slow' ? 'did not answer our reader within 8 seconds' : 'did not open for our reader' }, f.https === 'refused' ? 1 : 0.7);
  }
  else if (final.startsWith('http:')) put('https_back');
  else if (f.door === 'open') put('http_open');
  else if (f.door === 'unknown') skipped.add('secure');
  if (!f.chain) hint('chain', {}, 'secure');
  if (bare(home) !== bare(host) || (folder && typed !== '/' && folder !== typed.toLowerCase())) hint('other_address', { host: site, final });

  // 2. Is Google allowed in?
  const tag = page.robots.some(hides);
  if (tag || hides(f.headers['x-robots-tag'])) put('noindex', { where: tag ? 'in its code (the robots tag)' : 'that your server sends along with it (X-Robots-Tag)' });
  else if (headCut) skipped.add('google_tag');
  const robots = f.robots.robots;
  if (!robots) { if (f.robots.status >= 500 && !folder) put('robots_down', { n: f.robots.status, address: new URL('/robots.txt', final).href }); else skipped.add('google_robots'); skipped.add('ai'); }
  else {
    const { pathname, search } = new URL(final), path = pathname + search;
    const google = robotsSay(robots, 'Googlebot', path);
    if (!google.allowed) put(folder ? 'google_host' : 'robots_google', { rule: plain(google.rule, 80), agent: google.own ? 'Google' : 'all robots' });
    const shut = aiReaders.names.filter((n) => !robotsSay(robots, n, path).allowed);
    if (shut.length && folder) hint('ai_host', { value: shut.join(', ') }, 'ai');
    else if (shut.length && !google.allowed) {
      if (!google.own && !shut.some((n) => robotsSay(robots, n, path).own)) hint('ai_with_google', {}, 'ai'); else hint('ai_too', { value: shut.join(', ') }, 'ai');
    } else if (shut.length) put('ai_blocked', { value: shut.join(', ') });
    // The styles and pictures of the page: Google wants to see the page as visitors do
    const kept = google.allowed && !folder && page.files.map((file) => { try { const u = new URL(file, final); return u.origin === new URL(final).origin ? robotsSay(robots, 'Googlebot', u.pathname + u.search) : null; } catch { return null; } }).find((x) => x && !x.allowed);
    if (kept) hint('files_shut', { rule: plain(kept.rule, 80) });
    if (folder) fine.google_robots = robots.groups.length ? passes.google_robots_host : passes.google_robots_bare; else if (!robots.groups.length) fine.google_robots = passes.google_robots_none;
    const mine = new Set([...aiReaders.names.map((n) => n.toLowerCase()), 'googlebot', '*', '']);
    const others = [...robots.by.keys()].filter((n) => !mine.has(n) && !robotsSay(robots, n, path).allowed);
    if (others.length && !shut.length && !folder) {
      const known = knownRobots.map((n) => n.toLowerCase()).filter((n) => others.includes(n));
      const names = [...known, ...others.filter((n) => !known.includes(n)).slice(0, 3)].slice(0, 3).map((n) => plain(robots.spelled.get(n), 40)).join(', ');
      fine.ai = fill(passes.ai_others, { value: others.length === 1 ? `1 other robot: ${names}` : `${others.length} other robots by name, such as ${names}` });
    }
  }

  // 3. Main version
  const canonical = page.canonical ?? /<([^>]+)>\s*;[^,]*rel\s*=\s*"?canonical/i.exec(f.headers.link || '')?.[1] ?? null;
  const missing = []; // what a website builder without a place for it leaves out
  let target = null;
  const tooLong = !!canonical && canonical.length > 2000; // the filter takes no longer address either
  if (canonical && !tooLong) { try { target = new URL(canonical, final); } catch { /* not an address: the same as none */ } }
  const start = /^[^/?#:]+/.exec((canonical || '').slice(0, 300))?.[0].toLowerCase() || ''; // "www.example.com/" without https:// in front is read as a page of that name
  const lookalike = start.includes('.') && !/\.(html?|php|aspx?|jsp)$/.test(start) && ownName(start) === ownName(home); // "example.com.my/" on example.com
  const slip = !!canonical && (/^(https?:)?\/\/([^/?#]*https?:\/\/|https?(:|\/))/i.test(canonical) || (!/^(https?:)?\/\//i.test(canonical) && (/^https?(:|\/\/)/i.test(canonical) || /^(undefined|null)$/i.test(canonical) || start.startsWith('www.') || lookalike || [bare(home), bare(host)].includes(bare(start)))));
  const usable = !!target && /^https?:$/.test(target.protocol);
  if (tooLong) skipped.add('main_version');
  else if (canonical && (slip || !usable)) put('canonical_broken', { value: plain(canonical, 120), means: usable ? fill(/^(https?:)?\/\/([^/?#]*https?:\/\/|https?(:|\/))/i.test(canonical) ? heads.readTwice : heads.readAs, { value: plain(target.href, 160) }) : heads.noAddress }, softer);
  else if (usable) {
    const there = target.hostname.replace(/\.$/, ''), here = pathOf(final), its = pathOf(target.href);
    if (bare(there) !== bare(home) && bare(there) !== bare(host)) {
      const value = plain(target.href, 120);
      if (sisters(there, home) && !(WORKSHOP.test(there) && !WORKSHOP.test(home))) hint('canonical_sister', { value }, 'main_version');
      else put('canonical_other', { value }, softer);
    } else if (target.port) put('canonical_broken', { value: plain(canonical, 120), means: heads.oddPort }, softer);
    else if (folder && typed !== '/' && ![folder, typed.toLowerCase()].includes(websiteFolder(there, target.pathname).toLowerCase())) { // another owner's folder on the same address
      put('canonical_other', { value: plain(target.href, 120) }, softer);
    } else if (target.protocol === 'http:' && final.startsWith('https:')) put('canonical_http', { value: plain(target.href, 120) }, softer);
    else if (its && its !== here) hint('canonical_inner', { value: plain(target.href, 120), main }, 'main_version');
    else fine.main_version = fill(passes.main_version, { value: plain(target.href, 120) });
  } else if (headCut) skipped.add('main_version');
  else if (page.noFields) missing.push('main-version tag (canonical)');
  else put('canonical_missing', {}, softer);

  // 4. Phone screens
  const fits = page.viewport !== null && (/width\s*=\s*device-width/i.test(page.viewport) || (/initial-scale\s*=\s*1(\.0*)?\b/i.test(page.viewport) && !/(^|[,;\s])width\s*=/i.test(page.viewport)));
  if (!fits) {
    if (headCut && page.viewport === null) skipped.add('phone');
    else if (page.phonesTo) {
      let to = page.phonesTo;
      try { to = new URL(to, final).href; } catch { /* shown as it stands there */ }
      hint('phone_sent', { value: plain(to, 120), lock: to.startsWith('http:') ? heads.noLock : '' }, 'phone');
    } else if (page.mobileTwin) hint('phone_other', {}, 'phone');
    else put('phone_none', { value: page.viewport ? `It says "${plain(page.viewport, 80)}".` : '' }, softer);
  }

  // 5. Title and description
  const title = page.title || '', desc = page.description || '';
  const long = width(title), descLong = width(desc);
  const count = (t, w) => ({ n: [...t].length, wide: w > [...t].length ? fill(heads.wide, { n: w }) : '' }); // the number a person would count, and why ours differs
  const value = plain(title, 120);
  if (!title) { if (headCut) skipped.add('title'); else put('title_missing', {}, soft); }
  else {
    const { kind, known, left } = readTitle(title, home + folder, page.name);
    const again = title.length >= 40 && title.toLowerCase().indexOf(title.toLowerCase().slice(0, 12), 12) > 0;
    if (kind === 'filler') put('title_filler', { value }, soft);
    else if (kind === 'name') put('title_name_only', { value, same: left ? heads.leftWords : known ? heads.sameWords : '' }, soft);
    else if (long < 13) put('title_tiny', { value, ...count(title, long) }, soft);
    else if (long < 20) put('title_short', { value, ...count(title, long) }, soft);
    else if (long > 70 || (long > 65 && again)) put('title_long', { value, ...count(title, long), twice: again ? heads.twice : '' }, soft);
    else if (kind === 'same') hint('title_same', { value }, 'title');
    else if (long > 65) hint('title_over', { value, ...count(title, long) }, 'title');
    else fine.title = fill(passes.title, { value });
  }
  if (page.titles > 1) hint('title_two', { n: page.titles, value: plain(title, 60) });
  if (LOREM.test(desc)) put('desc_missing', { own: ' of its own', value: 'still holds the example text of the template' }, soft);
  else if (!desc) { if (headCut) skipped.add('description'); else if (page.noFields) missing.unshift('description for Google'); else put('desc_missing', { value: 'is empty or missing' }, soft); }
  else if (descLong < 70) put('desc_short', { very: descLong < 50 ? 'very ' : '', value: plain(desc, 120), ...count(desc, descLong) }, soft);
  else if (descLong > 180) put('desc_long', { value: plain(desc, 90), half: descLong > [...desc].length ? heads.half : '', ...count(desc, descLong) }, soft);
  else if (descLong > 170) hint('desc_over', count(desc, descLong), 'description');
  if (page.descriptions > 1) hint('desc_two', { n: page.descriptions, value: plain(desc, 60) });

  // 6. Words, weight, heading
  const few = page.words === 1 ? '1 word' : page.words + ' words';
  if (drawn) put('no_text', { n: few, value: page.words ? `: "${plain(page.text, 80)}"` : '' });
  else if (forwards) put('script_forward');
  else if (framed) put('framed', { n: few }, page.frameSets ? 1 : 0.7);
  else if (emptyish) { if (cut) skipped.add('words'); else put('thin_text', { n: few, script: page.scripts ? heads.byScript : '' }); }
  if (cut) {
    if (page.photos && page.pasted > LIMITS.page / 4) put('html_heavy', { value: fill(heads.pasted, { n: page.photos === 1 ? '1 picture' : page.photos + ' pictures', part: Math.round(page.pasted / LIMITS.page * 100) }) });
    else if (page.builder) hint('heavy_builder', {}, 'weight');
    else put('html_heavy', { value: page.drawings ? '' : heads.codeOnly });
  }
  const h1 = page.h1[0] || '', h1s = h1.toLowerCase().replace(/[!.,:…]+$/, '').trim();
  if (!headings) { if (cut) skipped.add('heading'); else put('h1_none', {}, softText); }
  else if (headings > 1) {
    const each = new Map(); // the same words twice are named once, with their number
    for (const h of page.h1) each.set(h, (each.get(h) || 0) + 1);
    const named = [...each].slice(0, 3), shown = named.reduce((n, [, times]) => n + times, 0);
    put('h1_many', { n: headings, least: cut ? 'at least ' : '', value: (h1 ? ': ' : '') + named.map(([h, times]) => `"${plain(h, 60)}"${times > 1 ? ` (${times} times)` : ''}`).join(', ') + (h1 && headings > shown ? ' and more' : '') }, soft);
  }
  else if (soft < 1 || cut) skipped.add('-heading'); // the only heading before the scripts run may be a loading text, and after 1 MB there may be more
  else if (FILLER.has(h1s) || H1_FILLER.has(h1s)) put('h1_filler', { value: plain(h1, 60) });
  else if (width(h1) > 120) hint('h1_long', { value: plain(h1, 60) }, 'heading');
  else if (h1 && page.h1Unseen) skipped.add('-heading'); // hidden: no praise and no blame
  else if (h1) fine.heading = fill(passes.heading_is, { value: plain(h1, 80) });

  // 7. The rest
  if (f.sitemap.state === 'none' && page.noFields) missing.push('list of your pages (a sitemap)');
  else if (f.sitemap.state === 'none') {
    const { groups, sitemaps } = f.robots.robots || { groups: [], sitemaps: [] };
    put('sitemap_missing', { value: f.sitemap.named ? fill(heads.robotsNames, { value: plain(f.sitemap.named, 120) }) : groups.length || sitemaps.length ? heads.robotsSilent : heads.noRobots });
  } else if (f.sitemap.state === 'unknown') skipped.add('sitemap');
  if (missing.length) {
    hint('builder_fields', { value: missing.length > 1 ? `${missing.slice(0, -1).join(', no ')} and no ${missing.at(-1)}` : missing[0], those: missing.length > 1 ? 'those' : 'that' });
    if (!desc) skipped.add('-description');
    if (!target) skipped.add('-main_version');
    if (f.sitemap.state === 'none') skipped.add('-sitemap');
  }
  const lang = (page.lang || '').toLowerCase().trim(), first = lang.split(/[-_]/)[0], code = Object.hasOwn(longCodes, first) ? longCodes[first] : first, real = speaks(page.text);
  const mistake = Object.hasOwn(langMistakes, code) ? langMistakes[code] : /^[a-z]{2,3}$/.test(code) ? null : langMistakes.other;
  if (!lang) { if (headCut) skipped.add('language'); else put('lang_missing', {}, softer); }
  else if (mistake && (real || !mistake.real)) {
    const right = real || mistake.right;
    put('lang_wrong', { value: plain(page.lang, 20), means: mistake.means, right: right ? fill(heads.setLanguage, { code: right, name: tongues[right] }) : heads.anyLanguage }, softer);
  } else if (real && code !== real && !(code === 'id' && real === 'ms')) hint('lang_other', { value: tongues[code] || `"${plain(page.lang, 20)}"`, real: tongues[real], code: real }, 'language');

  // Pictures: none at all, empty, saying nothing and repeated are four different things, and each sentence names its own number.
  const { images: all, told, vague } = page, silent = all - told;
  const counted = (n) => (n === all ? `All ${all} pictures` : `${n} of the ${all} pictures`);
  if (all >= 5 && page.bare > all / 2) put('alt_missing', { n: page.bare, all }, soft);
  else if (cut) skipped.add('pictures');
  else if (page.same && page.same.n > all / 3) hint('alt_same', { count: counted(page.same.n), value: plain(page.same.alt, 80) }, 'pictures');
  else if (all && told >= all * 0.8) fine.pictures = all === 1 ? passes.picture : fill(told === all ? passes.pictures_all : passes.pictures, { n: told, all });
  else if (all >= 5 && soft === 1) {
    if (vague === silent) hint('alt_vague', { count: counted(silent), value: plain(page.weak, 40) }, 'pictures');
    else if (silent - vague === all) hint('alt_none', { all }, 'pictures');
    else hint('alt_empty', { count: counted(silent - vague), vague: vague ? fill(heads.vague, { value: plain(page.weak, 40) }) : '' }, 'pictures');
  } else skipped.add('-pictures'); // a few pictures, and nothing to praise or to blame
  if (!page.contact && !cut && softText === 1) { if (page.reach) hint('contact_text', { value: plain(page.reach, 60) }); else hint('contact_none'); }
  if (cut) { if (!page.contact) skipped.add('contact'); if (!page.facts) skipped.add('facts'); }
  else if (!page.facts) extra.push('ld_none');
  if (!page.share && !headCut) extra.push('share_none');
  if (f.llms === 'none') extra.push('llms_none'); else if (f.llms === 'unknown') skipped.add('llms');

  // The worst result of each check, then the most points first, then the fixed order.
  const place = (o) => ORDER.indexOf(o.id);
  found.sort((a, b) => b.points - a.points || place(a) - place(b));
  const taken = new Set(), kept = [];
  const words = (o) => {
    const w = findings[o.id];
    const v = { host: site, final, main, ...o.values };
    return { id: o.id, check: o.check, points: o.points, small: o.small, title: fill(w.title, v), saw: fill(w.saw, v).trim(), why: fill(w.why, v), how: fill(w.how, v) };
  };
  for (const o of found) {
    if (o.sure < SURE) { const w = words(o); hints.push({ id: o.id, text: `${w.title}. ${w.saw}${drawn ? heads.maybe : ''}` }); taken.add(o.check); continue; }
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
    unchecked: open.map((id) => ({ id, text: (id === 'secure' && f.https === 'unsure' ? heads.lockUnseen : unchecked[id]) + (cut && OF_THE_PAGE.has(id) ? heads.cutOff : '') })),
  };
}
