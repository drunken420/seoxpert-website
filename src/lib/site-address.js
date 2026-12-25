// Which addresses the website check may read (2026-12-25, step 1 of the check, private: no page or Function uses it yet).
// Plain rules on text: nothing from Node or Cloudflare, so the team command and a later Function use the same file.
//
//   cleanTyped(text)            what a person typed      -> { ok, host, path, url } or { ok: false, why, name }
//   checkAddress(url, base)     EVERY request and EVERY redirect hop, just before it is sent -> { ok, url, host } or { ok: false, why, name }
//   blockedIp(ip)               the address a name really leads to (the team command asks this before it connects)
//
// why: empty, not_address, private, own_home, ours, social, file. `private` never says more than that to the visitor.
// The address parser (URL) runs first, so 2130706433, 0x7f.1, 0177.0.0.1 and full-width digits are all 127.0.0.1 before a rule looks.
// To add a rule: add the case to scripts/check-site-check.mjs first.

/** Endings that never belong to a public website: reserved names, and names that home and office networks use for themselves. */
const PRIVATE_ENDS = ['local', 'localhost', 'localdomain', 'internal', 'intranet', 'lan', 'home', 'corp', 'private', 'mail', 'test', 'example', 'invalid', 'onion', 'i2p', 'alt', 'arpa', 'workgroup', 'router', 'dhcp', 'wpad'];

/** Public names that answer with whatever address is written in them (10-0-0-1.sslip.io), or always with this computer. */
const ADDRESS_IN_NAME = ['nip.io', 'sslip.io', 'xip.io', 'xip.name', 'traefik.me', 'localtest.me', 'lvh.me', 'vcap.me', 'lacolhost.com', 'local.gd', 'localhost.direct', '1u.ms', 'rbndr.us', 'rebind.network', 'rebind.it', 'backname.io', 'local-ip.co', 'lan.direct', 'localho.st'];
/** Names that a router at home answers itself, and test addresses that are nobody's website. */
const NOT_A_WEBSITE = ['fritz.box', 'routerlogin.net', 'routerlogin.com', 'tplinkwifi.net', 'tplinklogin.net', 'router.asus.com', 'asusrouter.com', 'workers.dev'];

/** Our own names: dashboards, previews and test addresses. The home page itself gets its own answer (OWN_HOME). */
const OURS = ['seoxpert.my', 'seoxpert.dev', 'seoxpert-site.pages.dev', 'xpertinsight.pages.dev', 'xpertforesight.pages.dev'];
const OWN_HOME = ['seoxpert.my', 'www.seoxpert.my'];

/** Pages that belong to a social network, a marketplace or a map: nothing on them is the visitor's to fix. */
const SOCIAL = {
  Facebook: ['facebook.com', 'fb.com', 'fb.me', 'fb.watch'],
  Instagram: ['instagram.com', 'instagr.am'],
  TikTok: ['tiktok.com'],
  Linktree: ['linktr.ee', 'linktree.com'],
  WhatsApp: ['wa.me', 'whatsapp.com', 'wa.link', 'wasap.my'],
  Telegram: ['t.me', 'telegram.me'],
  YouTube: ['youtube.com', 'youtu.be'],
  X: ['x.com', 'twitter.com'],
  LinkedIn: ['linkedin.com'],
  Threads: ['threads.net', 'threads.com'],
  Xiaohongshu: ['xiaohongshu.com', 'xhslink.com', 'rednote.com'],
  Shopee: ['shopee.com.my', 'shopee.com', 'shopee.sg', 'shope.ee'],
  Lazada: ['lazada.com.my', 'lazada.com', 'lazada.sg'],
  Carousell: ['carousell.com.my', 'carousell.com', 'carousell.sg'],
  Mudah: ['mudah.my'],
  'Google Maps': ['maps.app.goo.gl', 'maps.google.com', 'maps.google.com.my', 'g.page', 'goo.gl/maps', 'google.com/maps', 'google.com.my/maps'],
};

/** Website builders that keep many owners on one address, each in a folder of their own. There the folder is the website: [address, how many folders deep]. */
const IN_A_FOLDER = [['sites.google.com', 2], ['wixsite.com', 1], ['wixstudio.com', 1], ['github.io', 1], ['notion.site', 1], ['my.canva.site', 1]];

const FILE = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|docx?|xlsx?|pptx?|csv|txt|rtf|odt|zip|rar|7z|gz|exe|msi|apk|dmg|mp3|mp4|mov|avi|wav|webm)$/i;
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const no = (why, name) => (name ? { ok: false, why, name } : { ok: false, why });
const under = (host, name) => host === name || host.endsWith('.' + name);

/** The host rules. `host` comes out of the address parser: small letters, no login, no port. */
function hostRefusal(host, path) {
  if (!host.includes('.') || /[[\]:%]/.test(host)) return no('private'); // one word, or an IPv6 address
  const labels = host.split('.');
  const last = labels.at(-1);
  if (/^(\d+|0x[0-9a-f]*)$/.test(last)) return no('private'); // an IPv4 address in any spelling
  if (PRIVATE_ENDS.includes(last)) return no('private');
  if (host.length > 253 || !labels.every((l) => LABEL.test(l)) || !/^([a-z]{2,63}|xn--[a-z0-9-]+)$/.test(last)) return no('not_address');
  if (ADDRESS_IN_NAME.some((n) => under(host, n)) || NOT_A_WEBSITE.some((n) => under(host, n))) return no('private');
  if (OWN_HOME.includes(host)) return no('own_home');
  if (OURS.some((n) => under(host, n))) return no('ours');
  for (const [name, list] of Object.entries(SOCIAL)) {
    for (const entry of list) {
      const [h, dir] = entry.split('/');
      if (under(host, h) && (!dir || new RegExp('^/' + dir + '(/|$)').test(path))) return no('social', name);
    }
  }
  return null;
}

/** The rules for one address that is about to be asked for. `base` is the page that sent a redirect, so a short "/en/" works. */
export function checkAddress(address, base) {
  let u;
  try { u = new URL(String(address), base); } catch { return no('not_address'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return no('private');
  if (u.port || u.username || u.password) return no('private');
  const host = u.hostname.replace(/\.$/, ''); // "example.com." is the same website as "example.com"
  const refused = hostRefusal(host, u.pathname);
  if (refused) return refused;
  if (u.href.length > 2000) return no('not_address');
  return { ok: true, host, url: `${u.protocol}//${host}${u.pathname}${u.search}` };
}

/** "/view/example" when this address is a website in a folder of a shared address, else "". */
export function websiteFolder(host, path) {
  const deep = IN_A_FOLDER.find(([name]) => under(host, name))?.[1] || 0;
  const dirs = path.replace(/^\/u\/\d+(?=\/)/, '').split('/').filter(Boolean).slice(0, deep); // Google puts "/u/0" in front for people with two accounts
  return deep && dirs.length === deep && !/\.(html?|php|aspx?|jsp)$/i.test(dirs.at(-1)) ? '/' + dirs.join('/') : '';
}

/** What a person typed, cut down to the home page's address. A "www." stays: many small websites only answer with it. */
export function cleanTyped(text) {
  if (text !== undefined && text !== null && typeof text !== 'string') return no('not_address');
  const t = (text ?? '').trim();
  if (!t) return no('empty');
  if (t.length > 200 || /[\s\u0000-\u001f\u007f\\<>"'`{}|^]/.test(t)) return no('not_address');
  const scheme = t.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  let address = t;
  if (scheme) { if (!/^https?$/i.test(scheme[1])) return no('private'); }
  else if (/^https?:/i.test(t)) address = t.replace(/^(https?:)\/*/i, '$1//');
  else if (t.startsWith('//')) address = 'https:' + t;
  else if (t.split(/[/?#]/)[0].includes('@')) return no('not_address'); // an email address
  else address = 'https://' + t;
  const seen = checkAddress(address);
  if (!seen.ok) return seen;
  const typed = new URL(seen.url).pathname;
  if (FILE.test(typed)) return no('file');
  const path = websiteFolder(seen.host, typed) || '/';
  return { ok: true, host: seen.host, path, url: `https://${seen.host}${path}` };
}

/** "1.2.3.4" as four numbers, or null. Strict: the odd spellings are never passed on. */
function four(text) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (!m || m.slice(1).some((n) => +n > 255 || (n.length > 1 && n[0] === '0'))) return null;
  return m.slice(1).map(Number);
}

/** An IPv6 address as eight numbers, or null. */
function eight(text) {
  let t = text.toLowerCase();
  const tail = t.slice(t.lastIndexOf(':') + 1);
  if (tail.includes('.')) {
    const v4 = four(tail);
    if (!v4) return null;
    t = t.slice(0, -tail.length) + ((v4[0] << 8) | v4[1]).toString(16) + ':' + ((v4[2] << 8) | v4[3]).toString(16);
  }
  const halves = t.split('::');
  if (halves.length > 2) return null;
  const part = (s) => (s ? s.split(':') : []);
  const head = part(halves[0]), end = halves.length === 2 ? part(halves[1]) : [];
  const gap = 8 - head.length - end.length;
  if (halves.length === 2 ? gap < 1 : gap !== 0) return null;
  const all = [...head, ...Array(halves.length === 2 ? gap : 0).fill('0'), ...end];
  return all.every((g) => /^[0-9a-f]{1,4}$/.test(g)) ? all.map((g) => parseInt(g, 16)) : null;
}

// Every IPv4 range that is not the public internet (IANA special-purpose registry), and one public-looking address that a big cloud answers from the inside: [first address, bits that count].
const V4 = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['168.63.129.16', 32], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.31.196.0', 24], ['192.52.193.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['192.175.48.0', 24],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
].map(([ip, bits]) => [four(ip).reduce((n, b) => n * 256 + b, 0), 2 ** (32 - bits)]);

/** true = never connect. Anything that is not clearly a public address is refused, also text we can't read. */
export function blockedIp(ip) {
  const text = String(ip ?? '');
  const v4 = four(text);
  if (v4) {
    const n = v4.reduce((sum, b) => sum * 256 + b, 0);
    return V4.some(([first, size]) => n >= first && n < first + size);
  }
  const g = text.includes(':') ? eight(text) : null;
  if (!g) return true;
  if (g[0] < 0x2000 || g[0] > 0x3fff) return true; // only 2000::/3 is handed out: loopback, fc00, fe80, ff00, ::ffff:1.2.3.4 and 64:ff9b:: are outside it
  if (g[0] === 0x2001 && g[1] < 0x0200) return true; // Teredo, benchmarking and other protocol ranges
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // examples in documents
  if (g[0] === 0x2002) return true; // 6to4: an IPv4 address inside an IPv6 one
  if (g[0] === 0x2620 && g[1] === 0x004f && g[2] === 0x8000) return true;
  if (g[0] === 0x3fff && g[1] < 0x1000) return true; // examples in documents
  if ((g[4] & 0xfdff) === 0 && g[5] === 0x5efe) return true; // ISATAP: an office IPv4 address inside an IPv6 one
  return false;
}
