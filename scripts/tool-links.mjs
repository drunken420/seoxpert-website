// Tool buy links check (2026-12-24). The buy buttons for XpertInsight and XpertForesight once led to a website that did
// not answer. Where they lead is now ONE switch, `buyserpOn` in src/data/tool-shop.ts, and this check follows it:
//   1. Switch off: check built text, chat rules and public/js before obfuscation (ignore source comments).
//   2. Both positions: the BuySERP address is typed in the switch file only, never on a page, in a script or in a function.
//   3. Both positions: the buy buttons, chat.json and the chat rules hold exactly the links of the switch, and the chat
//      script (the real md() from public/js/ui.js, run here) shows an outside link only when it is, letter for letter,
//      one of those links. A longer or changed address, another website, or no list stays plain text.
//   4. Both positions: only canonical sign-up links in built pages, llms.txt and chat.json. XpertForesight allows #plans, #trial
//      and the plan addresses of 5.
//   5. Every XpertForesight plan button carries its own plan (2026-12-25): on every page with plan buttons, each plan in
//      packages.ts has exactly one, its words name that plan, and it leads to that plan's address. A link to the plans or to
//      one plan without that button's Analytics name fails, so no button can slip past. check-fluid.mjs presses
//      the monthly / yearly and RM / USD switches in Chrome and checks the same buttons again.
// Run it alone after a build:  node scripts/tool-links.mjs            (this repo and its dist folder)
//                              node scripts/tool-links.mjs <repo folder> <built folder>
// `npm test` runs it too: scripts/check-site.mjs calls toolLinkProblems().
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BUYSERP } from '../src/data/tool-shop.ts';
import { foresight } from '../src/data/packages.ts';
import { parseSync } from 'rolldown/utils';
import { decodeHTMLAttribute } from 'entities';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SWITCH = 'src/data/tool-shop.ts';
const TEXT = /\.(html?|txt|json|xml|js|mjs|cjs|ts|astro|css|svg|md|webmanifest)$/i;

const walk = (dir, out = []) => {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out); else out.push(full);
  }
  return out;
};
const slash = (p) => p.split(path.sep).join('/');
const count = (text, re) => (text.match(re) || []).length;

/** The XpertForesight plans that are sold, read from packages.ts so a new plan is covered by itself: [id, short name], like ["pro", "Pro"]. */
export const plans = foresight.tiers.map((t) => [t.id.replace('fs-', ''), t.name.replace('XpertForesight ', '')]);
/** Where the button of one plan must lead on our own sign-up page. Written out here on purpose, not read from the switch file,
    so a mistake there is caught too. Every plan has its own address, so no two buttons can share one. A built page holds no
    bill or cur: the sign-up page remembers them, so they are only there once the visitor has pressed that switch. */
export const planAddress = (id, bill = '', cur = '') => `${foresight.join}?plan=${id}${bill && `&bill=${bill}`}${cur && `&cur=${cur}`}#plans`;
/** Any plan button in built HTML; the first group is the plan it says it is for in Analytics. */
export const planButton = /\sdata-track="?foresight-plan-([\w-]+)/;

/** Every problem found, as [where, what]. `root` holds src/, public/ and functions/; `dist` is its built website. */
export async function toolLinkProblems({ root = repo, dist = path.join(root, 'dist') } = {}) {
  const problems = [];
  const bad = (where, what) => problems.push([where, what]);
  const rel = (full, base) => slash(path.relative(base, full));

  // The switch. A folder without one (the website before 2026-12-24) is checked against this repo's switch.
  let switchFile = path.join(root, SWITCH);
  if (!fs.existsSync(switchFile)) { bad(SWITCH, 'the one switch file for the tool buy links is missing'); switchFile = path.join(repo, SWITCH); }
  const { shop, insightJoin } = await import(pathToFileURL(switchFile).href);
  const on = shop.on === true;
  const links = shop.links;
  if (!Array.isArray(links) || !links.length || !links.every((u) => typeof u === 'string' && /^https:\/\/[^\s"'<>\\]+$/.test(u))) bad(SWITCH, 'shop.links must be a list of https addresses');

  // ---- 1. Switch off: BuySERP is named nowhere in what visitors, search engines and AI tools get
  const built = walk(dist).filter((f) => TEXT.test(f) || /^_(redirects|headers)$/.test(path.basename(f)));
  const pages = built.filter((f) => /\.html?$/i.test(f));
  if (!pages.length) bad(rel(dist, root) || 'dist', 'no built pages found: run the build first');
  const read = new Map(built.map((f) => [f, fs.readFileSync(f, 'utf8')]));
  if (!on) {
    for (const [f, text] of read) {
      const n = count(text, /buyserp/gi), a = count(text, /buyserp\.com/gi);
      if (n) bad(rel(f, dist), `says BuySERP ${n} time(s), ${a} of them the ${new URL(BUYSERP).hostname} address, while the switch is off (buyserpOn in ${SWITCH})`);
    }
  }
  for (const [f, text] of read) if (text.includes('{{tools:')) bad(rel(f, dist), 'an unfilled {{tools:…}} marker is left in the built file');

  // ---- The chat rules and facts (src/lib/chat-ai.js), as the AI gets them: no page text mixed in
  let prompt = '';
  try {
    const { systemPrompt } = await import(pathToFileURL(path.join(root, 'src/lib/chat-ai.js')).href);
    prompt = systemPrompt({ llms: '', faqs: [] });
  } catch (e) { bad('src/lib/chat-ai.js', 'the chat rules could not be read: ' + (e && e.message)); }
  if (prompt) {
    if (!on && /buyserp/i.test(prompt)) bad('src/lib/chat-ai.js', `the chat rules or facts say BuySERP ${count(prompt, /buyserp/gi)} time(s) while the switch is off`);
    for (const u of links) if (!prompt.includes(u)) bad('src/lib/chat-ai.js', `the chat rules and facts do not hold the tool link ${u}`);
  }

  // ---- 2. The BuySERP address is typed in the switch file only
  for (const dir of ['src', 'functions', 'public/js', 'scripts']) {
    for (const f of walk(path.join(root, dir))) {
      if (!TEXT.test(f) || rel(f, root) === SWITCH) continue;
      const source = fs.readFileSync(f, 'utf8');
      const n = count(source, /buyserp\.com/gi);
      if (!on && dir === 'public/js' && /buyserp/i.test(source)) {
        const { comments } = parseSync(f, source);
        for (const { index } of source.matchAll(/buyserp/gi)) {
          if (comments.some(({ start, end }) => start <= index && index < end)) continue;
          bad(rel(f, root), 'says BuySERP outside a comment while the switch is off');
          break;
        }
      }
      if (n) bad(rel(f, root), `types the ${new URL(BUYSERP).hostname} address ${n} time(s): read it from ${SWITCH} instead`);
    }
  }

  // ---- 3a. chat.json carries exactly the links of the switch
  const chatFile = path.join(dist, 'chat.json');
  let chat = null;
  try { chat = JSON.parse(fs.readFileSync(chatFile, 'utf8')); } catch { bad('chat.json', 'missing or unreadable in the built folder'); }
  if (chat && JSON.stringify(chat.links) !== JSON.stringify(links)) bad('chat.json', `its "links" list must be exactly ${JSON.stringify(links)}, found ${JSON.stringify(chat.links)}`);

  // ---- 3b and 5. The buy buttons (FsPlans.astro and the top of /seo-tools/) lead where the switch says, on every page that has them
  const planHome = path.join(dist, 'seo-tools', 'index.html');
  if (!pages.includes(planHome)) bad('/seo-tools/', 'the built page is missing');
  for (const f of pages) {
    const page = '/' + rel(f, dist).replace(/index\.html$/, '');
    const tags = [...read.get(f).matchAll(/(<a\b[^>]*>)([^<]*)/g)];
    const href = (tag) => decodeHTMLAttribute((tag.match(/\shref="?([^"\s>]+)/) || [])[1] ?? '(no address)');
    const plan = tags.filter(([, t]) => planButton.test(t)).map(([, t, words]) => [t.match(planButton)[1], href(t), words.trim()]);
    const trial = tags.filter(([, t]) => /\sdata-track="?foresight-trial\b/.test(t)).map(([, t]) => href(t));
    if (f === planHome && (!plan.length || !trial.length)) bad(page, `XpertForesight buy buttons not found (plan buttons: ${plan.length}, trial buttons: ${trial.length})`);
    if (plan.length) for (const [id, name] of plans) {
      const mine = plan.filter(([track]) => track === id), want = on ? BUYSERP : planAddress(id);
      if (mine.length !== 1) bad(page, `the XpertForesight plan ${name} must have exactly one button, found ${mine.length}`);
      for (const [, h, words] of mine) {
        if (h !== want) bad(page, `the ${name} button leads to ${h}, it must lead to ${want}`);
        if (words !== shop.plan.label(name)) bad(page, `the ${name} button says "${words}", it must say "${shop.plan.label(name)}"`);
      }
    }
    for (const [, t] of tags) if (!planButton.test(t) && href(t).startsWith(foresight.join) && /[?&]plan=|#plans\b/.test(href(t))) bad(page, `a link to ${href(t)} is not a plan button with a foresight-plan-… name in data-track, so its plan can't be checked`);
    for (const [id] of plan) if (!plans.some(([known]) => known === id)) bad(page, `a plan button names "${id}", which is not a plan in packages.ts`);
    for (const h of trial) if (h !== shop.trial.href && h !== shop.hero.href) bad(page, `a trial button leads to ${h}, the switch says ${shop.trial.href}`);
  }

  // ---- 3c. The chat link rule: the real md() from public/js/ui.js, run with a list like the one in /chat.json
  const uiFile = path.join(root, 'public/js/ui.js');
  const mdSrc = fs.existsSync(uiFile) ? (fs.readFileSync(uiFile, 'utf8').match(/^  function md\(t\) \{\r?\n[\s\S]*?^  \}\r?$/m) || [])[0] : '';
  if (!mdSrc) bad('public/js/ui.js', 'function md(t) not found: the chat link rule could not be tested');
  else {
    const box = vm.createContext({ data: null, esc: (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') });
    let md = null;
    try { md = vm.runInContext(`(${mdSrc.trim()})`, box); } catch (e) { bad('public/js/ui.js', 'function md(t) could not be run: ' + (e && e.message)); }
    if (md) {
      const show = (url, data) => { box.data = data; return md(`[x](${url})`); };
      const link = (url) => `<p><a href="${url}">x</a></p>`, text = '<p>x</p>';
      const want = (url, data, out, why) => { const got = show(url, data); if (got !== out) bad('public/js/ui.js', `chat link rule: ${why}: ${url} gave ${got}`); };
      const list = { links };
      for (const u of links) {
        want(u, list, link(u), 'a tool link from the list must stay a link');
        want('https://seoxpert.my' + u, list, text, 'check the whole link before shortening our own site URLs');
        const host = new URL(u).hostname;
        want(u.replace(host, host + '.example.com'), list, text, 'a look-alike host must stay plain text');
        const changed = [`${u}.example.com`, `${u}?x=1`, `${u}#plans`, `${u}x`, u.replace('https://', 'http://'), u.endsWith('/') ? u.slice(0, -1) : `${u}/`, u.replace('https://', 'https://example.com/'), u.toUpperCase()];
        for (const c of changed) want(c, list, text, 'a longer or changed address must stay plain text');
        want(u, null, text, 'no chat.json: plain text');
        want(u, {}, text, 'no list: plain text');
        want(u, { links: u }, text, 'a list that is not a list: plain text');
        want(u, { links: { 0: u, length: 1 } }, text, 'a list that is not a list: plain text');
        want(u, { links: [u.replace('https://', 'http://')] }, text, 'only the exact address counts');
      }
      for (const u of ['https://example.com/', 'https://example.com', '//example.com/', 'http://example.com/']) want(u, list, text, 'another website must stay plain text');
      // A wrong list must not open a hole: not https, or a quote in the address
      for (const u of ['http://example.com/', 'javascript:x', 'https://example.com/"onmouseover="x', 'data:text/html,x']) want(u, { links: [u] }, text, 'a list entry that is not a clean https address must stay plain text');
      if (!on) for (const u of [BUYSERP, BUYSERP + '/', BUYSERP.replace('https://', 'https://www.') + '/']) want(u, list, text, 'BuySERP must stay plain text while the switch is off');
      // Our own pages and email keep working
      want('/packages/', list, link('/packages/'), 'our own page must stay a link');
      want('https://seoxpert.my/packages/', list, link('/packages/'), 'our own page must stay a link');
      want('mailto:example@seoxpert.my', list, link('mailto:example@seoxpert.my'), 'an email link must stay a link');
      want('/packages/', null, link('/packages/'), 'our own page must stay a link without chat.json');
      for (const prefix of ['/packages', 'mailto:example@seoxpert.my']) {
        for (const mark of ['"', "'", '<', '>', '\\', '//']) {
          want(prefix + mark + 'extra', list, text, 'invalid character or double slash in a local or email link');
        }
      }
      want('mailto://example@seoxpert.my', list, text, 'an email link must not start with two slashes');
    }
  }

  // ---- 4. Canonical sign-up addresses (pages, llms.txt, chat.json; scripts are not covered here)
  const short = insightJoin.replace(/^https:\/\//, '');
  const fsLinks = [foresight.join, foresight.join + '#plans', foresight.join + '#trial', ...plans.map(([id]) => planAddress(id))];
  for (const f of [...pages, path.join(dist, 'llms.txt'), chatFile]) {
    const text = read.get(f);
    if (!text) continue;
    for (const m of text.matchAll(/(https?:\/\/)?insight\.seoxpert\.my\/join[^\s"'<>()\\]*/g)) {
      const found = m[0].replace(/[.,;:!?]+$/, '');
      if (found !== insightJoin && found !== short) bad(rel(f, dist), `XpertInsight sign-up link ${found} must be exactly ${insightJoin}`);
    }
    // Legal pages print the bare host and path as the link label. Keep punctuation inside quoted URLs.
    const plain = f === chatFile ? text.replace(/\\"/g, '"') : text;
    for (const m of plain.matchAll(/(["']?)(?:https?:)?(?:\/\/)?foresight\.seoxpert\.my\/join[^\s"'<>]*/gi)) {
      const found = decodeHTMLAttribute(m[1] ? m[0].slice(1) : m[0].replace(/[).,;:!]+$/, ''));
      if (plain[m.index - 1] === '>' && found === foresight.join.slice('https://'.length)) continue;
      if (!fsLinks.includes(found)) bad(rel(f, dist), `XpertForesight sign-up link ${found} must be ${foresight.join} with no fragment, #plans or #trial, or the address of one plan`);
    }
  }
  return problems;
}

// Run alone: node scripts/tool-links.mjs [repo folder] [built folder]
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  const root = path.resolve(process.argv[2] || repo);
  const dist = path.resolve(process.argv[3] || path.join(root, 'dist'));
  const problems = await toolLinkProblems({ root, dist });
  for (const [where, what] of problems) console.log(`FAIL ${where}: ${what}`);
  console.log(`tool links: ${problems.length} problem(s)`);
  process.exit(problems.length ? 1 : 0);
}
