// Checks the built site against SEOXpert's own rules. Run with: npm test
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { decodeHTML, decodeHTMLAttribute } from 'entities';
import './check-copy.mjs';

const dist = 'dist';
// Old launch offer terms (Suhen 2026-11-20): hosting is 6 months (was 1 year), free fixes 14 days (was 30).
const offerOld = [/\b(1|one|a) year (of )?free (high speed )?(cloud )?hosting/i, /\byear free (cloud )?hosting/i, /\b(30|thirty) days of free fix/i];
// Suhen 2026-11-30: the editing dashboard for handed-over websites is not built, so no page, llms.txt, chat.json or order email
// may promise one (or a CMS, or a login to edit the website). editPromises() lets denials and the XpertInsight dashboard through.
// Build time only, on our own text: the live chat never runs this heuristic (it relies on its rules 3 and 16).
const { editPromises } = await import('./edit-promises.mjs');
// Suhen 2026-11-30: "dont say made up business or not real anywhere ... just say example": examples are "example", never made up / fictional / not a real business.
const exampleWords = [/\bmade[- ]up\b/i, /\bfictional\b/i, /\bnot a real (business|bakery|company|client|website)\b/i, /\bnot real (websites?|data|business(es)?|compan(y|ies)|clients?)\b/i];
// Suhen 2026-12-15: "dont say This is not legal advice. A lawyer can check it. thats not a profesional website": no legal-advice hedges on any page (English or Malay).
const legalHedges = [/\bnot legal advice\b/i, /\ba lawyer can check it\b/i, /\bget proper advice for your own case\b/i, /\bbukan nasihat undang-undang\b/i, /\bpeguam boleh menyemaknya\b/i];
// Suhen 2026-12-15 (card, "Yes, everywhere (Recommended)"): XpertInsight's join link is the short https://insight.seoxpert.my/join,
// never the old /join/insight/ path (links and visible text). XpertForesight's own join links (foresight.seoxpert.my/join) stay as they are.
const oldInsightJoin = /(?<![a-z0-9.-])insight\.seoxpert\.my\/join\/insight(?![a-z0-9-])/i;
// Suhen 2026-12-15: "10 clients change everywhere": the XpertRank launch price is for the first 10 XpertRank clients (was 20).
const launchSeats = [/\b(first|those) (20|twenty) (XpertRank )?(clients|places|spots|seats)\b/i, /\b20th XpertRank client\b/i];
// 2026-12-14 (GPT review of the domain guide): a domain is registered to you for a set period, not owned (MYNIC Registrant Agreement clause 3.2).
// Also catches a broken text split (e.g. buyer.domain.split(...)[1]) that would print "undefined" on a page.
// The retired phrases only (GPT review 2026-12-14: "you own it" about content or code is fine).
const domainWords = [/\bdomain name[^.?!]*?: you pay for it and you own it\b/i, /\bdomain name\. You pay for it and you own it\b/i, /\byou own (?:the|your) domain(?: name)?(?:[.,;:!?)'"’”]|$)/i, /\bdomain names? (?:are|is) yours\b/i, /\bdomain name \(it stays yours\)/i, /\bundefined\b/];
// Suhen 2026-12-21 (card "After first paid month (Recommended)"): the money-back claim window counts from the first PAID month of XpertRank, so free launch months never eat it.
const oldClaimStart = [/within 14 days after your first month ends/i];
// 2026-12-22 (GPT go-live review of PR #96): site copy names only Malaysia, Kuala Lumpur, Selangor and Petaling Jaya (AGENTS.md); other places belong on the XpertLab globe only.
const otherPlaces = [/\bshah alam\b/i, /\bpenang\b/i, /\bjohor\b/i, /\bipoh\b/i, /\bmelaka\b/i, /\bmalacca\b/i, /\bsubang\b/i, /\bcyberjaya\b/i, /\bputrajaya\b/i, /\bseremban\b/i, /\bkota kinabalu\b/i, /\bkuching\b/i];
const banned = [/klang valley/i, /web hosting (plans?|packages?|services?)/i, /lorem ipsum/i, ...offerOld, ...exampleWords, ...legalHedges, ...launchSeats, ...domainWords, ...oldClaimStart, ...otherPlaces];
const productClaims = [
  /I already have a website/i,
  /\b(?:XpertInsight[^.!?]{0,100}?\b(?:is not|isn['’]t)|It (?:is not|isn['’]t)) sold on its own/i,
  /\bXpertRank (?:works on|is for) (?:any website|websites built elsewhere)/i,
  /\bundefined pages\b/i,
  /(?:websites?|sites?) built elsewhere.{0,60}(?:pay their own price|RM269|own price)/i,
  /\b(?:RM(?:269|549|949|1,?599)|US\$(?:69|119|219|359))(?![\d,])/i,
  /\b(?:every (?:XpertRank |XpertForesight )?(?:plan|package) (?:renews|is a subscription)|all plans renew)\b/i,
  /\bXpertForesight is a subscription\b/i,
  /\bevery plan has every tool[^.!?]{0,80}\bCSV downloads\b/i,
  /\bhow strong each (?:back)?link is\b/i,
  /\bXpertInsight (?:has no|does not (?:have|offer) a) (?:standalone |stand-alone )?trial\b/i,
  // Suhen 2026-12-11 (card): the XpertForesight discount is for "Any site we built, even without a plan", from the second payment.
  /\bwith a paid XpertInsight or XpertRank plan can add XpertForesight at a discount\b/i,
  /\bXpertForesight has a discount for XpertInsight clients\b/i,
  /\bsame email address has a paid XpertInsight plan\b/i,
  /\bthe XpertForesight discount for XpertInsight clients\b/i,
  /\bpublic XpertForesight sign-up page, (?:that discount starts|you get the 20%) from your next payment\b/i,
  /\bwhile signed in, (?:the discount applies|you get the 20%) from your first payment\b/i,
];
function checkProductClaims(file, copy) {
  const words = decodeHTML(copy.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  for (const rule of productClaims) {
    const match = words.match(rule);
    if (match) fail(file, 'overstated product claim: ' + match[0]);
  }
}
const pages = [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith('.html')) pages.push(p); } })(dist);

let errors = 0, placeholders = 0;
const fail = (p, msg) => { errors++; console.log(`FAIL ${p}: ${msg}`); };
// Compare the landing-page card to its Offer on the same built page.
const packageHtml = fs.readFileSync(path.join(dist, 'packages/index.html'), 'utf8');
const landingCard = [...packageHtml.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)]
  .map(match => match[1]).find(card => card.includes('XpertForge Landing page'));
const cardPrice = landingCard?.match(/class="pkprice"[^>]*>\s*<span[^>]*>\s*RM([\d,]+)/i)?.[1];
const packageSchemas = [...packageHtml.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(match => JSON.parse(match[1]));
function containsLandingOffer(value) {
  if (!value || typeof value !== 'object') return false;
  if (value['@type'] === 'Offer' && value.name === 'XpertForge Landing page') {
    return value.priceCurrency === 'MYR' && Number(value.price) === Number(cardPrice?.replaceAll(',', ''));
  }
  return Object.values(value).some(containsLandingOffer);
}
if (!cardPrice || !packageSchemas.some(containsLandingOffer)) fail('packages', 'landing page Offer must match the visible MYR card price');
// Package guide answers must give the same package scope and prices to readers and search engines.
const guide = fs.readFileSync(path.join(dist, 'blog/website-design-packages-malaysia/index.html'), 'utf8');
const words = html => decodeHTML(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const guideAnswers = new Map();
for (const script of guide.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
  JSON.parse(script[1], (_, value) => {
    if (value?.['@type'] === 'Question') guideAnswers.set(value.name, value.acceptedAnswer.text);
    return value;
  });
}
const landingScope = 'The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes.';
const expectedAnswers = new Map([
  ['Is SEO included in the web design package?', ['Starter, Business and Growth', 'keyword research', landingScope]],
  ['What is the cheapest website design package?', ['Landing page', 'RM' + cardPrice, 'Starter', 'multi-page']],
]);
for (const [question, required] of expectedAnswers) {
  const details = [...guide.matchAll(/<details\b[^>]*>\s*<summary>([^<]+)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)].find(m => words(m[1]) === question);
  const answer = details && words(details[2]);
  if (!answer || answer !== guideAnswers.get(question) || !required.every(term => answer.includes(term))) {
    fail('package guide', 'visible answer and FAQ schema must agree on package scope and price for ' + question);
  }
}
// Guide pictures (Suhen 2026-12-22: "some looks smillar"): on /blog/ every guide has a drawn picture of its own.
{
  const list = fs.readFileSync('dist/blog/index.html', 'utf8');
  const art = [...list.matchAll(/<div class="?bpic[^>]*data-art="?([\w-]+)"?[^>]*>([\s\S]*?)<\/svg>/g)].map((m) => [m[1], (m[2].match(/<(path|rect|circle|ellipse|text)\b/g) || []).length]);
  const guides = fs.readdirSync('dist/blog', { withFileTypes: true }).filter((d) => d.isDirectory()).length;
  if (art.length !== guides) fail('blog', `${guides} guides but ${art.length} guide pictures`);
  for (const [kind, shapes] of art) {
    if (shapes < 5) fail('blog', `the guide picture "${kind}" is empty: draw it in src/components/BlogArt.astro`);
    if (art.filter(([k]) => k === kind).length > 1) fail('blog', `two guides share the picture "${kind}": give each its own scene in src/components/BlogArt.astro`);
  }
}
// Cloudflare Workers support only redirect 'follow' or 'manual'; the 'error' mode throws a TypeError at runtime
// (it broke /api/paid-details and would break order emails, 3 Dec 2026). Never use it in functions/.
for (const f of fs.readdirSync('functions', { recursive: true }).filter((x) => String(x).endsWith('.js'))) {
  if (/redirect:\s*['"]error['"]/.test(fs.readFileSync(path.join('functions', String(f)), 'utf8'))) fail(`functions/${f}`, "uses redirect 'error', which Cloudflare Workers reject; use 'manual'");
  // Suhen 2026-12-08: "i dont really like the email hello": never send from or show a hello@ address.
  if (/(^|[^a-z0-9._%+-])hello@[a-z0-9.-]+\.[a-z]{2,}/i.test(fs.readFileSync(path.join('functions', String(f)), 'utf8'))) fail(`functions/${f}`, 'uses a hello@ address; Suhen picked orders@seoxpert.my for automatic emails');
}
// Only publish the company number (Suhen 2026-12-05). Compare national digits so
// the local trunk prefix, country code and display punctuation do not affect the match.
const companyTelephone = '+601124242982';
const companyTel = 'tel:' + companyTelephone;
const companyWhatsApp = 'https://wa.me/' + companyTelephone.slice(1);
const companyNational = companyTelephone.slice(3);
const phoneGap = '[\\p{Zs}\\t().\\[\\]\\p{Pd}]*';
const phoneShapes = [
  '1' + (phoneGap + '\\d').repeat(8) + '(?:' + phoneGap + '\\d)?',
  '3' + (phoneGap + '\\d').repeat(8),
  '[4-79]' + (phoneGap + '\\d').repeat(7),
  '8' + phoneGap + '[2-9]' + (phoneGap + '\\d').repeat(6),
].join('|');
const malaysiaPhone = new RegExp(
  '(?<![\\w+])(?<!\\d[.\\p{Pd}])(?:(?:\\+|00)?60' + phoneGap + '(?:0' + phoneGap + ')?|0' + phoneGap + ')' +
  '(' + phoneShapes + ')(?!\\w|[.\\p{Pd}]\\d)', 'gu',
);
const phoneLookalikes = [
  /(?:\b(?:RM|MYR|USD|US\$)|[$\u20ac\u00a3])\s*\d+(?:[,.]\d+)*/gi,
  /(?<!\d[-./])\b(?:(?:19|20)\d{2}([-./])\d{1,2}\1\d{1,2}|\d{1,2}([-./])\d{1,2}\2(?:19|20)\d{2})\b(?![-./]\d)/g,
  /\b(?:order|quote|invoice)[_-][a-z0-9]+(?:[._-][a-z0-9]+)*/gi,
  /\border\s*(?:[:#]\s*|(?:no\.?|number|id|ref(?:erence)?)\s*[:#]?\s*)[a-z0-9]+(?:[._-][a-z0-9]+)*/gi,
];

function scanPhoneNumbers(contents) {
  const problems = new Set();
  for (let content of contents) {
    // A newline keeps digits on either side of an excluded value from forming a number.
    for (const lookalike of phoneLookalikes) content = content.replace(lookalike, '\n');
    for (const [number, national] of content.matchAll(malaysiaPhone)) {
      if (national.replace(/\D/g, '') !== companyNational) problems.add('unexpected Malaysian phone number: ' + number);
    }
  }
  return [...problems];
}

function jsonPhoneValues(json) {
  const values = [];
  JSON.parse(json, (_, value) => {
    if (typeof value === 'string' || typeof value === 'number') values.push(decodeHTML(String(value)));
    return value;
  });
  return values;
}

function decodeHref(href) {
  try {
    return decodeURIComponent(href);
  } catch {
    return href;
  }
}

function isPrefilledWhatsApp(href) {
  // packages.js uses a single ?text= parameter with encodeURIComponent(message).
  const query = companyWhatsApp + '?text=';
  if (!href.startsWith(query)) return false;
  const text = href.slice(query.length);
  try {
    return text !== '' && encodeURIComponent(decodeURIComponent(text)) === text;
  } catch {
    return false;
  }
}

function checkPhoneLink(attrs, text, problems) {
  const { href } = attrs;
  const url = URL.parse(href, 'https://seoxpert.my');
  const tel = url?.protocol === 'tel:';
  const whatsapp = url?.hostname.replace(/\.$/, '') === 'wa.me' ||
    /^(?:[a-z][a-z\d+.-]*:)?[/\\]{2}wa\.me\.?(?=[:/\\?#]|$)/i.test(href.trim());
  if (!tel && !whatsapp) return;
  if (tel ? href !== companyTel : href !== companyWhatsApp && !isPrefilledWhatsApp(href)) {
    problems.push('unexpected ' + (tel ? 'phone' : 'WhatsApp') + ' link target: ' + href);
  }
  if (text === undefined) return; // Other href-bearing elements do not send a link label.
  // Match the explicit label or the fallback used by the click handler in ui.js.
  const label = (attrs['data-track'] || attrs['aria-label'] || text).replace(/\s+/g, ' ').trim();
  const allowed = tel ? ['Call SEOXpert'] : ['WhatsApp SEOXpert', 'WhatsApp us', 'WhatsApp', 'Talk to us'];
  if (!allowed.includes(label)) problems.push('unexpected ' + (tel ? 'phone' : 'WhatsApp') + ' analytics label: ' + label);
}

const htmlAttrs = "(?:[^\"'<>]|\"[^\"]*\"|'[^']*')*";
const htmlTags = new RegExp(
  '<!--[\\s\\S]*?-->|<![^>]*>|<(script|style)(?=[\\s>/])(' + htmlAttrs + ')>([\\s\\S]*?)<\\/\\1\\s*>|<(\\/?)([a-z][\\w:-]*)\\b(' + htmlAttrs + ')>', 'gi',
);
const attribute = /([^\s=/'"<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g;
const textBreak = /^(?:address|article|aside|blockquote|br|dd|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|td|th|tr|ul)$/;

function htmlPhoneProblems(html) {
  const problems = [];
  const values = [];
  const visible = [];
  let end = 0;
  let anchor;
  const appendText = (raw) => {
    const text = decodeHTML(raw.replace(/\s+/g, ' '));
    visible.push(text);
    if (anchor) anchor.text += text;
  };
  for (const tag of html.matchAll(htmlTags)) {
    appendText(html.slice(end, tag.index));
    end = tag.index + tag[0].length;
    const [, rawTag, rawAttrs, body, closing, name, tagAttrs] = tag;
    const tagName = (rawTag || name)?.toLowerCase();
    if (!tagName) continue;
    if (textBreak.test(tagName)) visible.push('\n');
    if (closing) {
      if (tagName === 'a' && anchor) {
        checkPhoneLink(anchor.attrs, anchor.text, problems);
        anchor = undefined;
      }
      continue;
    }
    const attrs = Object.create(null);
    for (const [, key, doubleQuoted, singleQuoted, unquoted] of (rawAttrs ?? tagAttrs).matchAll(attribute)) {
      attrs[key.toLowerCase()] ??= decodeHTMLAttribute(doubleQuoted ?? singleQuoted ?? unquoted ?? '');
    }
    if (attrs.content) values.push(attrs.content);
    if (attrs.href) values.push(decodeHref(attrs.href));
    if (tagName === 'script' && attrs.type?.toLowerCase() === 'application/ld+json') values.push(...jsonPhoneValues(body));
    if (!attrs.href) continue;
    if (tagName === 'a') anchor = { attrs, text: '' };
    else checkPhoneLink(attrs, undefined, problems);
  }
  appendText(html.slice(end));
  if (anchor) checkPhoneLink(anchor.attrs, anchor.text, problems);
  return [...problems, ...scanPhoneNumbers([visible.join(''), ...values])];
}

// Representative rendered fragments exercise the same paths as the built pages.
{
  const cases = [
    ['NBSP entities', '012&nbsp;345&nbsp;6789', true],
    ['regrouped mobile', '012 3456 789', true],
    ['international mobile', '+60123456789', true],
    ['03 landline', '03-1234 5678', true],
    ['long mobile', '016.1234.5678', true],
    ['other landline', '(04) 123 4567', true],
    ['East Malaysia landline', '6088-123-456', true],
    ['after a hyphenated label', 'Call-0123456789', true],
    ['inline tags', '012<span>345</span>6789', true],
    ['href value', '<a href=/contact/0123456789>Contact</a>', true],
    ['content attribute', '<meta content="012&#160;345&#160;6789">', true],
    ['JSON-LD value', '<script type="application/ld+json">{"telephone":"\\u0030123456789"}</script>', true],
    ['non-content attributes', '<p id="quote-03-2026-1234" class="0123456789" title="0123456789">Quote</p>', false],
    ['prices and dates', 'RM1,299.00, US$50, RM 03.12345678, 2026-12-05, 03-12-2026 12:00, 5 Dec 2026', false],
    ['order numbers', 'Order #03-2026-1234; Order No. 0123456789; quote-03-2026-1234', false],
    ['separate elements', '<p>03</p><p>1234 5678</p>', false],
    ['comments and scripts', '<!-- 0123456789 --><script>const x = "0123456789"</script>', false],
    ...[
      '+60 11-2424 2982', '+601124242982', '601124242982', '+60-11-2424-2982',
      '01124242982', '011-2424 2982', '(011) 2424.2982', '+60 (0)11 2424 2982',
      '0060 11 2424 2982', '011&nbsp;2424&nbsp;2982', '011\u202f2424\u20132982',
    ].map((number) => ['company number ' + number, number, false]),
    ['exact tel target', '<a href="tel:+601124242982" data-track="Call SEOXpert">Call +60 11-2424 2982</a>', false],
    ['tel missing plus', '<a href=tel:601124242982 data-track="Call SEOXpert">Call</a>', true],
    ['tel with query', '<a href="tel:+601124242982?x=1" data-track="Call SEOXpert">Call</a>', true],
    ['exact WhatsApp target', '<a href="https://wa.me/601124242982">WhatsApp us</a>', false],
    ['prefilled WhatsApp target', '<a href="https://wa.me/601124242982?text=Hello%20SEOXpert%2C%20can%20we%20talk%3F">Talk to us</a>', false],
    ['WhatsApp over HTTP', '<a href="http://wa.me/601124242982">WhatsApp us</a>', true],
    ['WhatsApp with another number', '<a href="https://wa.me/60123456789">WhatsApp us</a>', true],
    ['WhatsApp with extra query parameter', '<a href="https://wa.me/601124242982?text=Hi&amp;to=SEOXpert">WhatsApp us</a>', true],
    ['WhatsApp with an invalid port', '<a href="https://wa.me:invalid/601124242982">WhatsApp us</a>', true],
    ['prefilled text with an old phone', '<a href="https://wa.me/601124242982?text=Call%20012%203456%20789">Talk to us</a>', true],
    ['WhatsApp with a fragment', '<a href="https://wa.me/601124242982?text=Hi#there">WhatsApp us</a>', true],
    ['WhatsApp with bad encoding', '<a href="https://wa.me/601124242982?text=%ZZ">WhatsApp us</a>', true],
    ['tracking label with phone digits', '<a href="tel:+601124242982" data-track="Call &#49;12424">Call</a>', true],
    ['ARIA analytics fallback with phone digits', '<a href="https://wa.me/601124242982" aria-label="WhatsApp 2982">WhatsApp us</a>', true],
    ['text analytics fallback with phone digits', '<a href="tel:+601124242982">Call +60 11-2424 2982</a>', true],
  ];
  for (const [label, html, rejected] of cases) {
    const problems = htmlPhoneProblems(html);
    if (Boolean(problems.length) !== rejected) fail('phone guard fixtures', label + ' should ' + (rejected ? 'fail' : 'pass') + ': ' + problems.join(', '));
  }
  const feeds = [
    ['llms.txt', [decodeHTML('Phone: 012&nbsp;345&nbsp;6789')], true],
    ['chat.json phone value', jsonPhoneValues('{"phone":"\\u0030123456789"}'), true],
    ['chat.json company number', jsonPhoneValues('{"phone":"011-2424 2982"}'), false],
  ];
  for (const [label, values, rejected] of feeds) {
    if (Boolean(scanPhoneNumbers(values).length) !== rejected) fail('phone guard fixtures', label + ' should ' + (rejected ? 'fail' : 'pass'));
  }
}
// Read the words a visitor sees, including phrases split across inline tags.
const bastionWording = [
  /\bunhackable\b/i, /\b100\s*%\s*secure\b/i,
  /\b(?:guaranteed(?:[\s,:\u2013\u2014-]+\w+){0,2}[\s,:\u2013\u2014-]+(?:security|secure|safety|safe|protection|protected)|(?:security|secure|safety|safe|protection|protected)(?:[\s,:\u2013\u2014-]+\w+){0,2}[\s,:\u2013\u2014-]+guaranteed)\b/i,
  /\bmilitary[-\u2010-\u2014\s]grade\b/i,
  /\bno one else does this\b/i,
];
const scopedBastionWording = [/\bcloaking\b/i, /\bguaranteed\b/i, /\bthe best\b/i, /\bencrypted\b/i, /\bencryption\b/i];
// Marked sections can contain other elements of the same type. Match their closing tag.
function* bastionSections(html) {
  let name, start, depth = 0;
  for (const tag of html.matchAll(htmlTags)) {
    const [, , , , closing, element, attrs] = tag;
    if (!element) continue;
    if (!depth && !closing && [...attrs.matchAll(attribute)].some(([, key]) => key === 'data-xb')) {
      name = element;
      start = tag.index;
      depth = 1;
    } else if (depth && element === name) {
      depth += closing ? -1 : 1;
      if (!depth) yield html.slice(start, tag.index + tag[0].length);
    }
  }
}
function bastionCopy(html) {
  const visible = decodeHTML(html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(?:div|p|li|h[1-6]|br|section|article)\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ');
  const copy = [visible];
  for (const tag of html.matchAll(htmlTags)) {
    const [, rawTag, rawAttrs, body, closing, name, tagAttrs] = tag;
    if (closing || (!rawTag && !name)) continue;
    const attrs = Object.fromEntries([...((rawAttrs ?? tagAttrs).matchAll(attribute))].map(([, key, a, b, c]) =>
      [key.toLowerCase(), decodeHTMLAttribute(a ?? b ?? c ?? '')]));
    copy.push(attrs.alt, attrs.title, attrs['aria-label']);
    if (name === 'meta' && !/^https?:/i.test(attrs.content)) copy.push(attrs.content);
    if (rawTag === 'script' && attrs.type === 'application/ld+json') {
      JSON.parse(body, (key, value) => {
        if (typeof value === 'string' && !/^https?:/i.test(value)) copy.push(value);
        return value;
      });
    }
  }
  return copy.filter(Boolean).join('\n').replace(/[^\S\n]+/g, ' ');
}
function bastionProblems(file, html) {
  const words = bastionCopy(html);
  const onBastion = /(?:^|[\\/])website-security[\\/]/.test(String(file));
  const scoped = onBastion ? words : [...bastionSections(html)].map(bastionCopy).join('\n');
  const matches = (rules, text) => rules.map(rule => text.match(rule)?.[0]).filter(Boolean);
  return [...matches(bastionWording, words), ...matches(scopedBastionWording, scoped),
    ...matches([/XpertBastion\s*®|®\s*XpertBastion/i, /\bBastion\b/i], words)];
}
for (const [file, html, rejected] of [
  ['index.html', '<section data-xb><section>This is the <b>best</b> protection</section></section>', true],
  ['blog/guide/index.html', '<p>The best websites have one main job</p>', false],
  ['index.html', '<section data-xb>Website security</section><p>Encryption</p>', false],
  ['index.html', '<a data-xb>Encrypted</a>', true],
  ['website-security/index.html', '<p>Encryption</p>', true],
  ['website-security/index.html', '<p>Peace of mind, guaranteed.</p>', true],
  ['index.html', '<p>XpertBastion&reg;</p>', true],
  ['index.html', '<p>Bas<b>tion</b></p>', true],
  ['blog/guide/index.html', '<section data-xb>XpertBastion</section><p>Avoid cloaking.</p>', false],
  ['website-security/index.html', '<p>Cloaking</p>', true],
  ['index.html', '<section data-xb><p>Cloaking</p></section>', true],
  ['index.html', '<p>BASTION</p>', true],
  ['index.html', '<a class="Bastion" href="/Bastion.js">XpertBastion™</a>', false],
]) {
  if (!!bastionProblems(file, html).length !== rejected) fail(file, 'XpertBastion wording self-test: ' + html);
}
function checkBastion(file, html) {
  for (const word of bastionProblems(file, html)) fail(file, 'banned XpertBastion wording: ' + word);
  const menus = [
    ['Services menu', html.match(/<div\b[^>]*id="mdrop"[^>]*>([\s\S]*?)<div class="mfoot"/)?.[1]],
    ['phone menu', html.match(/<nav\b[^>]*id="mmenu"[^>]*>([\s\S]*?)<\/nav>/)?.[1]],
    ['footer', html.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1]],
  ];
  for (const [name, markup] of menus) {
    if (!/<a\b[^>]*\shref="\/website-security\/"/.test(markup || '')) fail(file, 'missing XpertBastion link in ' + name);
  }
}
for (const p of pages) {
  const html = fs.readFileSync(p, 'utf8');
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
  checkBastion(p, html);
  checkProductClaims(p, text);
  for (const [, price] of html.matchAll(/\bdata-(?:rm|usd)(?:-[\w-]+)?="([^"]+)"/g)) checkProductClaims(p, price);
  for (const [, data] of html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    checkProductClaims(p, data);
  }
  for (const problem of htmlPhoneProblems(html)) fail(p, problem);
  for (const re of banned) if (re.test(text)) fail(p, `banned wording ${re}`);
  if (oldInsightJoin.test(html)) fail(p, 'uses the old XpertInsight join path /join/insight/; link https://insight.seoxpert.my/join');
  for (const x of editPromises(text)) fail(p, `promises an editing dashboard, CMS or login to edit: "${x.slice(0, 140)}"`);
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  if (title.length < 20 || title.length > 65) fail(p, `title is ${title.length} characters (want 20 to 65)`);
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  if (desc.length < 70 || desc.length > 170) fail(p, `description is ${desc.length} characters (want 70 to 170)`);
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail(p, 'needs exactly one h1');
  if (!/<link rel="canonical"/.test(html)) fail(p, 'no canonical link');
  if (/fonts\.googleapis|cdnjs\.cloudflare/.test(html)) fail(p, 'loads files from another website');
  // ids must be unique on a page, and every "#section" link needs its section (2026-11-17: a dead "#plan" link sat on five pages)
  const idList = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const twice = [...new Set(idList.filter((x, i) => idList.indexOf(x) !== i))];
  if (twice.length) fail(p, `the same id is used more than once: ${twice.slice(0, 5).join(', ')}`);
  for (const m of html.matchAll(/href="#([^"]+)"/g)) if (!idList.includes(m[1])) fail(p, `link to #${m[1]} but nothing on the page has that id`);
  const n = (text.match(/\[(PLACEHOLDER|DRAFT)\]/g) || []).length; placeholders += n;
  if (n) console.log(`NOTE ${p}: ${n} placeholder(s) still to fill in`);
}
// /packages/#plan is where every order button leads. Without JavaScript the order step cannot work, so that address must show a way to
// order anyway (GPT review round 1, 2026-12-25): the section is never hidden itself, and it holds the sentence with a link to /contact/.
{
  const noScriptOrder = (html) => {
    const section = (html.match(/<section\b[^>]*\bid="?plan"?[^>]*>[\s\S]*?<\/section>/) || [''])[0];
    return /^<section\b[^>]*\shidden\b/.test(section) || !/<noscript>\s*<p\b[^>]*>To order without JavaScript, <a href="?\/contact\/"?>contact us about your order<\/a>\.(?:<\/p>)?\s*<\/noscript>/.test(section);
  };
  if (noScriptOrder(packageHtml)) fail('/packages/', 'the order step (#plan) must show "To order without JavaScript, contact us about your order." with a link to /contact/ when scripts are off');
  const line = '<noscript><p>To order without JavaScript, <a href="/contact/">contact us about your order</a>.</p></noscript>';
  for (const bad of ['<section id="plan" class="band" hidden><div>' + line + '</div></section>', '<section id="plan" class="band"><div><p>Build your plan</p></div></section>']) {
    if (!noScriptOrder(bad)) fail('check-site.mjs', 'the no-JavaScript order check no longer catches: ' + bad.slice(0, 60));
  }
  if (noScriptOrder('<section id="plan" class="band"><div>' + line + '<div hidden></div></div></section>')) fail('check-site.mjs', 'the no-JavaScript order check wrongly fails a good page');
}
// Visible date, schema and sitemap must match the page revision.
{
  const page = '/website-maintenance/';
  const { updated, niceDate } = await import('../src/data/updated.ts');
  const date = updated[page];
  const html = fs.readFileSync(path.join(dist, page, 'index.html'), 'utf8');
  if (!html.includes('<p class="phupd">Updated <time datetime="' + date + '">' + niceDate(date) + '</time>')) {
    fail(page, 'the visible Updated date must match updated.ts');
  }
  if (!html.includes('"dateModified":"' + date + '"')) fail(page, 'dateModified must remain ' + date);
  const entry = fs.readdirSync(dist).filter((file) => /^sitemap.*\.xml$/.test(file))
    .flatMap((file) => fs.readFileSync(path.join(dist, file), 'utf8').match(/<url>[\s\S]*?<\/url>/g) ?? [])
    .find((url) => url.includes('<loc>https://seoxpert.my' + page + '</loc>'));
  if (!entry?.includes('<lastmod>' + date)) fail(page, 'sitemap lastmod must remain ' + date);
}
// 2026-12-23 (GPT go-live review of PR #99): the guides page kept its 26 November date through several new guides.
{
  const { updated } = await import('../src/data/updated.ts');
  const born = fs.readdirSync(path.join(dist, 'blog'), { withFileTypes: true }).filter((d) => d.isDirectory())
    .map((d) => fs.readFileSync(path.join(dist, 'blog', d.name, 'index.html'), 'utf8').match(/"datePublished":"(\d{4}-\d{2}-\d{2})/)?.[1]).filter(Boolean).sort();
  if (!born.length) fail('/blog/', 'no guide with a datePublished was found');
  else if (updated['/blog/'] < born.at(-1)) fail('/blog/', `its date in updated.ts (${updated['/blog/']}) is older than the newest guide (${born.at(-1)})`);
}
// 2026-12-25 (landing page design): the landing page has 1 round of changes. The pages that sell or explain the builds say so,
// and /terms/ keeps the line it had (Blackhouse: "/terms/ keeps today's text"), from its own text value, buyer.roundsTerms.
{
  const seen = (page) => words(fs.readFileSync(path.join(dist, page, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' '));
  const rounds = '1 with the landing page, 2 with Starter, 3 with Business and Growth';
  for (const page of ['/packages/', '/faq/', '/website-design/', '/paid/']) if (!seen(page).includes(rounds)) fail(page, 'must give the rounds of changes as: ' + rounds);
  const termsLine = 'Revision rounds: 2 with Starter, 3 with Business and Growth. Each revision round usually takes 2 to 3 working days once we have your feedback.';
  const terms = seen('/terms/');
  if (!terms.includes(termsLine)) fail('/terms/', 'the revision rounds line must stay as it was: ' + termsLine);
  if (/with the landing page/i.test(terms)) fail('/terms/', 'must not take the new rounds text (buyer.rounds): it keeps its own, buyer.roundsTerms');
}
// 2026-12-25 (landing page design, Suhen: "Only the account"): we set up the client's Google Ads ACCOUNT. The client makes the
// campaign and pays Google. So the page, its structured data and its line in llms.txt never say we make, run or manage a campaign
// or the ads, and no page carries Google Ads code (text only: we add no ads code to our own site).
{
  const doer = String.raw`\b(?:we|our team|seoxpert)\b[^.?!]{0,80}?\b`;
  const campaignClaims = [
    new RegExp(doer + String.raw`(?:make|makes|create|creates|build|builds|run|runs|manage|manages|launch|launches|set up|sets up|setting up|start|starts|write|writes|plan|plans|optimi[sz]e|optimi[sz]es|handle|handles|look after|looks after|take care of|takes care of|advertise|advertises)\b[^.?!]{0,40}?\b(?:campaigns?|(?<!\bour )(?:google )?ads(?! account))\b`, 'i'),
    // "We advertise your offer on Google.", "Your campaign is built by our team.", "The price covers your first campaign." (fresh review, 2026-12-25)
    new RegExp(doer + String.raw`(?:advertise|advertises|promote|promotes)\b[^.?!]{0,60}?\bon google\b`, 'i'),
    /\b(?:campaigns?|ads(?! account))\b[^.?!]{0,30}?\b(?:is|are|gets?|will be) (?:\w+ )?(?:built|made|run|managed|created|set up|written|planned|handled|launched|optimi[sz]ed|looked after) (?:for you|by (?:us|our|seoxpert))\b/i,
    /(?<!\bnot |\bnever |n't )\b(?:covers?|pays for)\b(?:(?!\bnot\b)[^.?!]){0,40}?\bcampaign\b/i,
    /\bcampaign (?:set-?up|management|creation|optimi[sz]ation)\b|\bads? management\b/i,
    /\b(?:campaign|ads) (?:is|are) (?:included|made for you|run for you|managed for you)\b/i,
    /\b(?:includes?|including|comes with)\b[^.?!]{0,40}?\b(?:a |an |your |the )?(?:ad |ads |google ads )?campaign\b/i,
  ];
  const mustCatch = ['We run ads for you.', 'We set up your Google Ads campaign.', 'We create and run the campaign for you.', 'Our team manages your ads every month.', 'Campaign setup is part of the price.', 'It includes 1 page and a Google Ads campaign.', 'SEOXpert will launch the campaign on day one.',
    'We set up Google Ads for you.', 'Your campaign is built by our team.', 'We handle your Google Ads.', 'We look after your ads for you.', 'Your ads are run by SEOXpert.', 'We advertise your offer on Google.', 'The price covers your first campaign.', 'We optimise your Google Ads every week.'];
  for (const bad of mustCatch) if (!campaignClaims.some((r) => r.test(bad))) fail('check-site.mjs', 'the campaign check no longer catches: ' + bad);
  const mustPass = ['We set up your Google Ads account. You make the campaign, and you pay Google for the ads.', 'Your page goes live, and we finish setting up your Google Ads account, so it counts presses on your WhatsApp button or sent forms. You make the campaign in it when you are ready.', 'The account only, not a campaign', 'What does "Google Ads setup" cover?',
    'For Google Ads, you open the account with your own Google account, enter your payment details and give us access, so we can set up the account and the counting. You stay the owner.', 'We write the words, build your landing page, set up your Google Ads account and provide 7 days of fixes.',
    'Your Google Ads account is set up by us.', 'Dates: we start our ads on the first Monday of next month.', 'The RM599 does not cover the campaign or the ads.', 'The price covers the account, not the campaign.'];
  for (const good of mustPass) if (campaignClaims.some((r) => r.test(good))) fail('check-site.mjs', 'the campaign check wrongly fails our own approved words: ' + good);
  const lp = '/landing-page-design/';
  const html = fs.readFileSync(path.join(dist, lp, 'index.html'), 'utf8');
  const said = decodeHTML(html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  const llms = (fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8').match(/^- \[Landing page design\].*$/m) || [''])[0];
  if (!llms) fail('/llms.txt', 'the Landing page design line is missing');
  for (const [where, text] of [[lp, said], ['/llms.txt', llms]]) for (const r of campaignClaims) {
    const hit = text.match(r);
    if (hit) fail(where, 'must never say we make, run or manage a campaign or the ads (we set up the account only): "' + hit[0].slice(0, 120) + '"');
  }
  // The client opens the Google Ads account and stays its owner: no page and no line in llms.txt says that we open it or own it (2026-12-25).
  const ownerClaims = [new RegExp(doer + String.raw`(?:open|opens|opening|create|creates|creating|register|registers|own|owns|keep|keeps)\b[^.?!]{0,40}?\bads account\b`, 'i'),
    /\bads account\b[^.?!]{0,30}?\b(?:opened|created|registered|owned|kept) (?:for you|by (?:us|our|seoxpert))\b/i, /\bour (?:google )?ads account\b/i];
  for (const bad of ['We open your Google Ads account.', 'Our team creates a Google Ads account for you.', 'SEOXpert owns the ads account.', 'Your Google Ads account is opened for you.', 'Your ads run in our Google Ads account.']) if (!ownerClaims.some((r) => r.test(bad))) fail('check-site.mjs', 'the Google Ads owner check no longer catches: ' + bad);
  for (const good of mustPass) if (ownerClaims.some((r) => r.test(good))) fail('check-site.mjs', 'the Google Ads owner check wrongly fails our own approved words: ' + good);
  for (const file of [...pages, path.join(dist, 'llms.txt')]) {
    const text = decodeHTML(fs.readFileSync(file, 'utf8').replace(/<(style|script)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
    for (const r of ownerClaims) if (r.test(text)) fail(path.relative(dist, file), 'must not say we open or own the Google Ads account: "' + text.match(r)[0].slice(0, 120) + '"');
  }
  for (const need of ['you open the account with your own Google account', 'You stay the owner.', 'You make the campaign', 'pay Google for the ads', 'it counts the press, not whether the message was sent', 'https://support.google.com/google-ads/answer/6366720?hl=en']) {
    if (!(need.startsWith('https') ? html : said).includes(need)) fail(lp, 'must keep: ' + need);
  }
  // "Not refunded" stands before the first order button and in the order card (where it shows on screen is checked in check-fluid.mjs).
  const termsFirst = (page) => {
    const main = page.slice(page.search(/<main\b/)), card = main.slice(main.search(/<div[^>]*\bid="?order"?[\s>]/)), link = (part) => part.search(/<a\b[^>]*href="\/packages\/\?plan=build:landing#plan"/);
    const said = (part) => /it is not refunded/i.test(part.slice(0, link(part)).replace(/<[^>]+>/g, ''));
    return [link(main) > 0 && said(main) ? '' : 'the first order button', card !== main && link(card) > 0 && said(card) ? '' : 'the button in the order card'].filter(Boolean);
  };
  for (const place of termsFirst(html)) fail(lp, '"It is not refunded." must stand before ' + place);
  const buy = '<a class="btn" href="/packages/?plan=build:landing#plan">Order</a>', note = '<p>You pay in full. <span>It is not refunded.</span></p>';
  if (termsFirst(`<main>${note}${buy}<div class="la-card" id="order">${note}${buy}</div></main>`).length || termsFirst(`<main>${buy}${note}<div class="la-card" id="order">${buy}${note}</div></main>`).length !== 2) fail('check-site.mjs', 'the "not refunded" check no longer tells a good page from a bad one');
  // The line under the order button names a choice on /packages/: it must be there, in those words.
  // The order step starts with no monthly plan for the landing page (check-fluid.mjs clicks through it), so the page must not say that it suggests one.
  const suggests = /next page[^.?!]{0,40}\b(?:suggests?|adds?|chooses|has)\b|choose "?no seo plan/i;
  if (!suggests.test('The next page also suggests XpertRank Basic, our monthly SEO plan.')) fail('check-site.mjs', 'the next-page check no longer catches its bad example');
  if (suggests.test(said)) fail(lp, 'must not say the next page suggests a monthly plan: the order step starts with "No SEO plan"');
  // One line says what the landing page includes (landing.short): the packages page and its picture text use it too.
  {
    const { landing } = await import('../src/data/packages.ts');
    const packs = decodeHTML(fs.readFileSync(path.join(dist, 'packages/index.html'), 'utf8').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
    const alt = JSON.parse(fs.readFileSync('src/data/pictures.json', 'utf8')).packages.alt;
    for (const [where, text] of [['/packages/', packs], ['src/data/pictures.json (packages)', alt]]) if (!text.includes(`The landing page includes ${landing.short}.`)) fail(where, 'must say: The landing page includes ' + landing.short + '.');
  }
  if (!html.includes('href="/packages/?plan=build:landing#plan"')) fail(lp, 'the order button must lead to the existing order step, /packages/?plan=build:landing#plan');
  if (/checkout\.stripe\.com|\/api\/checkout|js\/pay\.js/.test(html)) fail(lp, 'must not start a checkout: it only links to the order step on /packages/');
  for (const file of pages) {
    if (/googleadservices\.com|googlesyndication\.com|googleads\.g\.doubleclick\.net|['"]AW-\d/.test(fs.readFileSync(file, 'utf8'))) fail(path.relative(dist, file), 'Google Ads code found: we add no ads code to our own site');
  }
}
// 2026-12-23: the WhatsApp link maker needs its own script, and no other page should download it.
for (const file of pages) {
  const html = fs.readFileSync(file, 'utf8'), name = path.relative(dist, file).replace(/\\/g, '/');
  const guide = name === 'blog/whatsapp-link-malaysia/index.html', maker = /<div[^>]* id="?wam"?[\s>]/.test(html), script = /<script[^>]* src="?\/js\/walink\.js(?:\?[^"\s>]*)?["\s>]/.test(html);
  if (maker !== guide || script !== guide) fail(name, 'the link maker (#wam) and its script /js/walink.js belong on the WhatsApp link guide, both of them, and on no other page');
}
// llms.txt and chat.json also feed the AI chat (functions/api/chat.js)
for (const f of ['robots.txt', 'sitemap-index.xml', 'favicon.svg', 'llms.txt', 'chat.json']) if (!fs.existsSync(path.join(dist, f))) fail(f, 'missing');
for (const f of ['llms.txt', 'chat.json']) {
  const p = path.join(dist, f);
  if (!fs.existsSync(p)) continue;
  const contents = fs.readFileSync(p, 'utf8');
  const values = f === 'chat.json' ? jsonPhoneValues(contents) : [decodeHTML(contents)];
  checkProductClaims(f, values.join("\n"));
  for (const problem of scanPhoneNumbers(values)) fail(f, problem);
}
for (const f of ['llms.txt', 'chat.json']) { const p = path.join(dist, f); if (fs.existsSync(p) && oldInsightJoin.test(fs.readFileSync(p, 'utf8'))) fail(f, 'uses the old XpertInsight join path /join/insight/; link https://insight.seoxpert.my/join'); }
// Source too (GPT review of #91): the full old URL with or without the slash, or the XpertInsight address + 'join/insight'.
const oldInsightJoinBuilt = /(?<![a-z0-9_$])insight(?:Url|Base)?\s*\+\s*['"`]\/?join\/insight(?![a-z0-9-])/i;
for (const f of ['src', 'functions', path.join('public', 'js')]) for (const file of fs.readdirSync(f, { recursive: true })) {
  const full = path.join(f, String(file));
  if (!fs.statSync(full).isFile() || !/\.(astro|ts|js|mjs|json|md)$/.test(full)) continue;
  const src = fs.readFileSync(full, 'utf8');
  if (oldInsightJoin.test(src) || oldInsightJoinBuilt.test(src)) fail(full, 'uses or builds the old XpertInsight join path /join/insight/; use https://insight.seoxpert.my/join');
}
for (const f of ['llms.txt', 'chat.json']) { const p = path.join(dist, f); if (fs.existsSync(p)) for (const re of offerOld) if (re.test(fs.readFileSync(p, 'utf8'))) fail(f, `old launch offer wording ${re}`); }
for (const f of ['llms.txt', 'chat.json']) { const p = path.join(dist, f); if (fs.existsSync(p)) for (const x of editPromises(fs.readFileSync(p, 'utf8'))) fail(f, `promises an editing dashboard, CMS or login to edit: "${x.slice(0, 140)}"`); }

// Keep all contact surfaces in step, including the links visitors can use without JavaScript.
{
  const display = '+60 11-2424 2982';
  const telephone = companyTelephone;
  const tel = companyTel;
  const whatsapp = companyWhatsApp;
  const email = 'mailto:contact@seoxpert.my';
  const home = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const contact = fs.readFileSync(path.join(dist, 'contact/index.html'), 'utf8');
  const links = (html) => [...html.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)].map(([, attrs, label]) => ({
    href: attrs.match(/\bhref="([^"]+)"/)?.[1],
    track: attrs.match(/\bdata-track="([^"]+)"/)?.[1],
    label,
  }));
  const contactLinks = links(contact.match(/<section id="ways"[\s\S]*?<\/section>/)?.[0] ?? '');
  const footerLinks = links(home.match(/<footer\b[\s\S]*?<\/footer>/)?.[0] ?? '');
  for (const [where, anchors] of [['Contact page', contactLinks], ['footer', footerLinks]]) {
    if (!anchors.some((a) => a.href === tel && a.label === 'Call ' + display && a.track === 'Call SEOXpert')) fail(where, 'missing the tracked company phone link');
    if (!anchors.some((a) => a.href === whatsapp && a.label === 'WhatsApp us' && ['WhatsApp SEOXpert', 'WhatsApp us'].includes(a.track))) fail(where, 'missing the tracked WhatsApp link');
    if (!anchors.some((a) => a.href === email)) fail(where, 'missing the company email link');
  }
  const packages = fs.readFileSync(path.join(dist, 'packages/index.html'), 'utf8');
  const picker = packages.match(/<div\b(?=[^>]*\bid="planpicker")[^>]*>/)?.[0] ?? '';
  if (!picker.includes('data-mail="contact@seoxpert.my"') || /\bdata-wa="[^"]+"/.test(picker)) {
    fail('/packages/', 'plan picker quote requests must stay on email during the SEO pause');
  }
  const hero = home.match(/<p class="alt">[\s\S]*?<\/p>/)?.[0] ?? '';
  if (!links(hero).some((a) => a.href === whatsapp && a.label === 'WhatsApp us')) fail('Home', 'missing the WhatsApp link beside the main prompt');
  for (const [where, html] of [['Home', home], ['Contact page', contact]]) {
    const graph = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .flatMap(([, json]) => JSON.parse(json)['@graph'] ?? []);
    const org = graph.find((node) => node['@type'] === 'Organization');
    if (org?.telephone !== telephone || org.contactPoint?.telephone !== telephone ||
        org.contactPoint.contactType !== 'customer service' || org.contactPoint.availableLanguage !== 'English' ||
        !org.contactPoint.areaServed?.some((area) => area.name === 'Malaysia')) {
      fail(where, 'missing the company number or customer service details in structured data');
    }
  }
  const llmsPath = path.join(dist, 'llms.txt');
  if (fs.existsSync(llmsPath)) {
    const entry = fs.readFileSync(llmsPath, 'utf8').split(/\r?\n/).find((line) => line.startsWith('- [Contact](')) ?? '';
    if (![display, tel, whatsapp, email.slice('mailto:'.length)].every((value) => entry.includes(value))) fail('llms.txt', 'missing a company contact method');
  }
  const chatPath = path.join(dist, 'chat.json');
  if (fs.existsSync(chatPath)) {
    const chat = JSON.parse(fs.readFileSync(chatPath, 'utf8'));
    if (chat.phone?.display !== display || chat.phone?.href !== tel || chat.whatsapp !== whatsapp || chat.email !== email) fail('chat.json', 'missing a company contact method');
  }
  const { systemPrompt } = await import('../src/lib/chat-ai.js');
  const facts = systemPrompt().split(/\r?\n/).find((line) => line.startsWith('CONTACT:')) ?? '';
  if (![display, whatsapp, email.slice('mailto:'.length)].every((value) => facts.includes(value))) fail('chat-ai.js', 'missing a company contact method in the chat facts');
}

// The XpertInsight pass says what it includes and leaves out (2026-12-25): once in every pass box, once in the AI ranking file and once in
// the chat facts. Nowhere else: /terms/, /refunds/, the Stripe texts and the order emails keep their own words (trial.short and trial.rows).
{
  const { trial, passLimits } = await import('../src/data/packages.ts');
  const { priceFacts } = await import('../src/lib/chat-ai.js');
  const times = (text, words) => text.split(words).length - 1;
  // Every pass box of a page (TrialBox.astro: <div class="pktrial …"> up to its own closing </div>), then what is wrong with them.
  // The XpertForesight Trial box on /seo-tools/ borrows the same look (class "pktrial fstrial") and is not a pass box.
  // Counting the whole page was not enough: two copies in one box and none in the other still added up (review of #118).
  const passBoxes = (html) => [...html.matchAll(/<div\b[^>]*\sclass=(?:"[^"]*\bpktrial\b[^"]*"|'[^']*\bpktrial\b[^']*'|pktrial\b)[^>]*>/g)].filter((open) => !/\bfstrial\b/.test(open[0])).map((open) => {
    let depth = 0;
    for (const tag of html.slice(open.index).matchAll(/<div\b|<\/div>/g)) {
      depth += tag[0] === '</div>' ? -1 : 1;
      if (!depth) return html.slice(open.index, open.index + tag.index + tag[0].length);
    }
    return html.slice(open.index); // never closed: the rest of the page
  });
  // Astro marks every tag of a component that has its own <style> with data-astro-cid-…; the words and tags are compared without it.
  const unscoped = (page) => page.replace(/ data-astro-cid-[a-z0-9]+(?:="")?(?=[\s/>])/g, '');
  const passProblems = (page) => {
    const html = decodeHTML(unscoped(page)), boxes = passBoxes(html), heading = `<h3>${trial.name}</h3>`, out = [];
    boxes.forEach((box, i) => {
      if (times(box, heading) !== 1) out.push(`pass box ${i + 1} of ${boxes.length} must have the heading "${trial.name}" once, found ${times(box, heading)}`);
      if (times(box, passLimits) !== 1) out.push(`pass box ${i + 1} of ${boxes.length} must say once what the pass includes, found ${times(box, passLimits)} time(s)`);
    });
    const inBoxes = (words) => boxes.reduce((n, box) => n + times(box, words), 0);
    if (times(html, passLimits) !== inBoxes(passLimits)) out.push(`says what the pass includes ${times(html, passLimits) - inBoxes(passLimits)} time(s) outside a pass box`);
    if (times(html, heading) !== inBoxes(heading)) out.push(`has the heading "${trial.name}" ${times(html, heading) - inBoxes(heading)} time(s) outside a pass box`);
    return [boxes.length, out];
  };
  // The pages that show the pass box today (read from the built pages on 2026-12-25; /packages/ shows it in both of its tabs).
  const passPages = ['packages', 'seo-audit-malaysia', 'website-maintenance', 'seo-packages-malaysia', 'seo-services-malaysia', 'ai-seo-services-malaysia'];
  const found = new Map();
  for (const f of pages) {
    const [boxes, problems] = passProblems(fs.readFileSync(f, 'utf8'));
    if (boxes) found.set(path.relative(dist, path.dirname(f)).split(path.sep).join('/'), boxes);
    for (const problem of problems) fail(f, problem);
  }
  for (const page of passPages) if (!found.has(page)) fail(`/${page}/`, 'the XpertInsight pass box is missing');
  // The check itself, on wrong copies of a real page with two boxes: each must be caught, and the real page must pass.
  {
    const real = unscoped(fs.readFileSync(path.join(dist, 'packages', 'index.html'), 'utf8')), line = `<p>${passLimits}</p>`;
    const cut = (html, nth) => { let i = -1; for (let n = 0; n <= nth; n++) i = html.indexOf(line, i + 1); return i < 0 ? html : html.slice(0, i) + html.slice(i + line.length); };
    const wrong = [
      ['two copies in the first box and none in the second', cut(real, 1).replace(line, line + line), 2],
      ['a copy outside the boxes', real.replace('</main>', line + '</main>'), 1],
      ['a copy moved out of its box', cut(real, 1).replace('</main>', line + '</main>'), 2],
      ['a box without the words', cut(real, 0), 1],
      ['a second heading in one box', real.replace(`<h3>${trial.name}</h3>`, `<h3>${trial.name}</h3><h3>${trial.name}</h3>`), 1],
    ];
    const [boxes, clean] = passProblems(real);
    if (boxes !== 2 || clean.length || !real.includes(line) || !real.includes('</main>')) fail('check-site.mjs', `the pass box check needs /packages/ with two clean pass boxes to test itself, found ${boxes} box(es) and ${clean.length} problem(s)`);
    else for (const [what, html, want] of wrong) if (passProblems(html)[1].length !== want) fail('check-site.mjs', `the pass box check must report ${want} problem(s) for ${what}, it reported ${JSON.stringify(passProblems(html)[1])}`);
  }
  for (const [where, text] of [['llms.txt', fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8')], ['chat-ai.js', priceFacts()]]) if (times(text, passLimits) !== 1) fail(where, 'must say once what the XpertInsight pass includes');
  for (const f of fs.readdirSync('functions', { recursive: true })) if (/\.js$/.test(f) && fs.readFileSync(path.join('functions', f), 'utf8').includes('passLimits')) fail('functions/' + f, 'payment texts and order emails must not use passLimits');
  if (/keyword|site (check|audit)|refresh|watermark|AI answers?|backlink|competitor/i.test([trial.short, ...trial.rows].join(' '))) fail('packages.ts', 'keep what the pass includes in passLimits: trial.short and trial.rows also go to the legal pages, the payment page and the order email');
}

// The AI chat's facts and fact check (src/lib/chat-ai.js), free to run: no AI call. The paid test with real answers is scripts/chat-eval.mjs.
{
  const { priceFacts, checkReply, systemPrompt } = await import('../src/lib/chat-ai.js');
  const { build, care, rankFull, money } = await import('../src/data/packages.ts');
  const before = new Date('2027-01-31T23:59:59.999+08:00'), after = new Date('2027-02-01T00:00:00+08:00');
  const facts = priceFacts();
  for (const t of build.tiers) {
    if (!facts.includes(t.id === 'landing' ? t.short : parseInt(t.short, 10) + ' pages in total')) fail('chat-ai.js', t.name + ': build size missing');
  }
  for (const t of care.tiers) if (!facts.includes(`${t.kw} target keywords`)) fail('chat-ai.js', `${t.name}: keywords missing from the chat facts`);
  const bad = 'For the rebuild: RM799 (Starter, up to 5 pages), RM1,499 (Business, up to 10 pages) or RM2,499 (Growth, up to 20 pages). Pro is RM350 a month.';
  if (checkReply(bad, before).length !== 4) fail('chat-ai.js', 'the fact check missed a wrong page count or price: ' + JSON.stringify(checkReply(bad, before)));
  const pro = care.tiers.find((t) => t.id === 'pro');
  const quote = (dates) => `XpertForge Growth is **RM2,499** for 30 pages in total (20 website pages + 10 blog posts), then XpertRank Pro **${money(rankFull ? pro.rmNew : pro.rm, 'RM')}** a month (${money(rankFull ? pro.usdNew : pro.usd, 'USD')})${dates}. Starter is 7 pages in total: up to 5 website pages and 2 blog posts.`;
  const good = quote(rankFull ? '' : ` until 31 January 2027 and ${money(pro.rmNew, 'RM')} a month from 1 February 2027`);
  if (checkReply(good, before).length) fail('chat-ai.js', 'the fact check flagged a correct answer: ' + JSON.stringify(checkReply(good, before)));
  // A launch price without its dates is refused (2026-12-31): the usual price applies from the first renewal on or after 1 February (W-449).
  if (!rankFull && checkReply(quote(''), before).length !== 1) fail('chat-ai.js', 'the fact check must catch an XpertRank launch price without its dates once: ' + JSON.stringify(checkReply(quote(''), before)));
  // A build size and the pass's audit limit in one answer (2026-12-25): the fact check reads every page count in a build's sentence
  // as that build's size, so "Growth has 30 pages and the XpertInsight pass audits up to 20 pages." was flagged. The chat is told to
  // give the audit limit in its own sentence, and that answer must pass, while a wrong build size beside it is still caught.
  const passRule = 'Give the XpertInsight pass audit limit in its own sentence. Leave it out of website build quotes.';
  if (!systemPrompt(before).includes(passRule)) fail('chat-ai.js', 'the chat rules must say: ' + passRule);
  const mixed = 'XpertForge Growth is **RM2,499** for 30 pages in total (20 website pages + 10 blog posts). The XpertInsight 14-day pass is RM25 and includes a site audit of up to 20 pages.';
  if (checkReply(mixed, before).length) fail('chat-ai.js', 'the fact check flagged a correct answer with the pass audit limit in its own sentence: ' + JSON.stringify(checkReply(mixed, before)));
  const mixedWrong = 'XpertForge Growth is **RM2,499** for 20 pages. The XpertInsight 14-day pass is RM25 and includes a site audit of up to 20 pages.';
  if (checkReply(mixedWrong, before).length !== 1) fail('chat-ai.js', 'the fact check must catch a wrong build size beside the pass audit limit once: ' + JSON.stringify(checkReply(mixedWrong, before)));
  // Where the standalone tools are bought follows the one switch in src/data/tool-shop.ts (2026-12-24); the full check,
  // which also fails on any BuySERP word or link while the switch is off, is scripts/tool-links.mjs (run alone: node scripts/tool-links.mjs).
  const { shop } = await import('../src/data/tool-shop.ts');
  const { toolLinkProblems } = await import('./tool-links.mjs');
  for (const [where, what] of await toolLinkProblems()) fail(where, what);
  if (!shop.links.every((u) => facts.includes(u)) || !facts.includes('XpertInsight 14-day pass')) fail('chat-ai.js', 'missing standalone tools or dashboard pass');
  // Launch offer terms (Suhen 2026-11-20): the fact check catches the old 1 year of hosting and 30 days of fixes, and lets the new ones through.
  const oldTerms = 'Growth comes with 4 months of XpertRank Plus free and 1 year of free high speed cloud hosting, plus 30 days of free fixes.';
  if (checkReply(oldTerms, before).length !== 2) fail('chat-ai.js', 'the fact check missed the old hosting or fixes terms: ' + JSON.stringify(checkReply(oldTerms, before)));
  const newTerms = 'Growth comes with 4 months of XpertRank Plus free and 6 months of free high speed cloud hosting, plus 14 days of free fixes.';
  if (checkReply(newTerms, before).length) fail('chat-ai.js', 'the fact check flagged the new offer terms: ' + JSON.stringify(checkReply(newTerms, before)));
  if (!checkReply(newTerms, after).length) fail('chat-ai.js', 'the February check missed January extras');
  for (const at of [before, after]) {
    const quote = priceFacts(at), on = at === before;
    if (quote.includes('6 months of free high speed cloud hosting') !== on ||
        quote.includes('launch prices for the first 10 XpertRank clients only') !== (on && !rankFull) ||
        quote.includes('The launch offer has ended.') !== !on) fail('chat-ai.js', 'wrong offer terms on ' + at.toISOString());
  }
  const fsPage = path.join(dist, 'seo-tools', 'index.html');
  if (!fs.existsSync(fsPage)) fail('seo-tools', 'the /seo-tools/ page is missing');
  else {
    const nodes = [];
    const walkLd = (x) => { if (Array.isArray(x)) x.forEach(walkLd); else if (x && typeof x === 'object') { nodes.push(x); Object.values(x).forEach(walkLd); } };
    for (const m of fs.readFileSync(fsPage, 'utf8').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) walkLd(JSON.parse(m[1]));
    const app = nodes.find((x) => x['@type'] === 'SoftwareApplication');
    if (!app || app.offers) fail(fsPage, 'standalone tool prices belong on ' + shop.pricesOn);
  }
}
// Editing dashboard check (scripts/edit-promises.mjs, Suhen 2026-11-30): promises must be caught, honest lines must pass.
// Only sentences the heuristic really handles are listed here.
{
  const promise = ['Without XpertRank, you get a simple editing dashboard.', 'Log in to a dashboard to edit your website.', 'You can edit it yourself in a dashboard.', 'Your website comes with a CMS.', 'It has a content management system, so you can change your own text.', 'We hand it over with an admin panel.', "There's no need for a developer: our admin panel lets you change it.", 'Not every site needs it, but yours comes with a CMS.', "Not to worry: you'll get a CMS.", 'We give you a login to edit your website', 'You can log in and edit your website yourself', 'Your report dashboard lets you edit your website', 'No coding skills are needed to use the CMS we include', 'With XpertInsight you can log in and edit your website yourself'];
  const honest = ['We do not provide an editing dashboard.', 'There is no editing dashboard or CMS: without XpertRank, changes are made by you or by a developer you choose.', 'Your XpertInsight dashboard shows how your website is doing, and you can refresh it yourself every week.', 'Log in to your dashboard to see your monthly report.', 'Without XpertRank, changes are made by you or by a developer you choose.', 'An editing dashboard is not included.', "A CMS isn't part of it.", 'The editing dashboard is not built yet.', 'Instead of an editing dashboard, changes are made by you or a developer you choose.', 'A headless CMS is not used.', 'Your XpertInsight dashboard shows your keywords', 'We do not provide an editing dashboard, CMS or admin panel', 'Log in to see ranking updates and update your account details'];
  for (const x of promise) if (!editPromises(x).length) fail('edit-promises.mjs', `missed an editing dashboard or CMS promise: "${x}"`);
  for (const x of honest) if (editPromises(x).length) fail('edit-promises.mjs', `flagged an honest sentence: "${x}"`);
}

// Order email (functions/api/order-mail.js, Suhen 2026-11-30): a paid build email states the hand-over from packages.ts and never
// promises an editing dashboard or CMS.
{
  const { orderMail } = await import('../functions/api/order-mail.js');
  const { build, buyer } = await import('../src/data/packages.ts');
  const m = orderMail({ id: 'cs_test_handover', created: 1764460800, metadata: { kind: 'build', item: build.tiers[0].id }, customer_details: { email: 'buyer@example.com', name: 'Test Buyer' }, amount_total: build.tiers[0].rm * 100, amount_subtotal: build.tiers[0].rm * 100, currency: 'myr' });
  if (!m) fail('order-mail.js', 'a paid Starter build email did not render');
  else {
    if (!m.text.includes(buyer.handover)) fail('order-mail.js', 'the build email does not carry the hand-over words from packages.ts');
    for (const x of editPromises(m.html.replace(/<style[\s\S]*?<\/style>/g, ' ') + ' ' + m.text)) fail('order-mail.js', `promises an editing dashboard, CMS or login to edit: "${x.slice(0, 140)}"`);
  }
}

// Stripe webhook (functions/api/stripe-webhook.js, 2026-11-21): signed test events with a stand-in fetch, nothing leaves this PC.
// The dashboard hooks get Stripe ids only. Verify which replies ask Stripe to retry after the emails are sent.
{
  const wh = await import('../functions/api/stripe-webhook.js');
  const { createHmac } = await import('node:crypto');
  const secret = 'whsec_check';
  let mailAnswer = null; // (request, n) => status for the n-th email, to test Resend answers
  const unusedKV = { get: async () => null, put: async () => {} };
  const run = async (ev, insight = 'ok', waitUntil, { env = {}, age = 0, tampered = false, twoSignatures = false, now } = {}) => {
    const calls = [], logs = [], realFetch = globalThis.fetch, realLog = console.log, realNow = Date.now;
    globalThis.fetch = async (url, o = {}) => {
      calls.push({ url: String(url), body: o.body ? JSON.parse(o.body) : null, payload: o.body, key: (o.headers || {})['Idempotency-Key'], redirect: o.redirect });
      if (String(url).endsWith('/hooks/paid') || String(url).endsWith('/hooks/event')) {
        if (typeof insight === 'function') return insight(o);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (String(url).includes('resend.com') && mailAnswer) {
        const answer = await mailAnswer(o, calls.filter((c) => c.url.includes('resend.com')).length);
        if (answer instanceof Response) return answer;
        if (answer) return Response.json({ name: answer.name || '' }, { status: answer.status || answer });
      }
      return new Response('{}', { status: 200 });
    };
    console.log = (...args) => logs.push(args.join(' '));
    if (now !== undefined) Date.now = () => now;
    try {
      const body = JSON.stringify(ev), t = Math.floor(Date.now() / 1000) - age;
      const sig = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
      const wrong = (sig[0] === '0' ? '1' : '0') + sig.slice(1);
      const header = twoSignatures ? `t=${t},v1=${wrong},v1=${sig}` : `t=${t},v1=${sig}`;
      const request = new Request('https://seoxpert.my/api/stripe-webhook', { method: 'POST', body: tampered ? body + ' ' : body, headers: { 'stripe-signature': header } });
      const res = await wh.onRequestPost({ request, env: { STRIPE_WEBHOOK_SECRET: secret, RESEND_API_KEY: 're_check', CHAT_KV: unusedKV, ...env }, waitUntil });
      return { status: res.status, calls, logs };
    } finally { globalThis.fetch = realFetch; console.log = realLog; Date.now = realNow; }
  };
  const hooks = (r, p) => r.calls.filter((c) => c.url.endsWith(p));
  const mails = (r) => r.calls.filter((c) => c.url.includes('resend.com'));
  const created = Date.parse('2026-12-01T12:00:00Z') / 1000;
  const session = (kind, extra = {}) => ({ id: 'evt_s', type: 'checkout.session.completed', livemode: false, created, data: { object: { id: 'cs_test_1', created, mode: 'payment', amount_total: 79900, amount_subtotal: 79900, currency: 'myr', payment_status: 'paid', metadata: { kind, item: 'starter' }, customer_details: { email: 'buyer@example.com', name: 'Test' }, ...extra } } });
  const failed = { id: 'evt_f', type: 'invoice.payment_failed', livemode: false, created, data: { object: { id: 'in_1', amount_due: 19900, currency: 'myr', customer_email: 'c@example.com', attempt_count: 1 } } };
  const ended = { id: 'evt_d', type: 'customer.subscription.deleted', livemode: false, created, data: { object: { id: 'sub_1', customer: 'cus_1', metadata: { item: 'care:basic' } } } };
  const want = (ok, msg) => { if (!ok) fail('stripe-webhook.js', msg); };

  const b = await run(session('build'));
  want(b.status === 200, `build order answered ${b.status}`);
  want(hooks(b, '/hooks/paid').length === 1 && hooks(b, '/hooks/paid')[0].body.session === 'cs_test_1' && Object.keys(hooks(b, '/hooks/paid')[0].body).length === 1, 'a build order should send only {session} to /hooks/paid once');
  want(mails(b).length === 2, `a build order should still send the team email and the order email (sent ${mails(b).length})`);
  const bMail = mails(b)[0] && mails(b)[0].body.text || '';
  want(bMail.includes('Paid: RM799\nFor:') && bMail.includes('\n\nNext: email them to start planning their website. It is paid in full.'), 'the build team email "Next" line changed');
  for (const [ev, name] of [[failed, 'failed payment'], [ended, 'cancellation']]) {
    const r = await run(ev);
    const h = hooks(r, '/hooks/event');
    want(r.status === 200, `${name} answered ${r.status}`);
    want(h.length === 1 && h[0].body.id === ev.id && h[0].body.object === ev.data.object.id && Object.keys(h[0].body).length === 2, `a ${name} should send only {id, object} to /hooks/event once`);
    want(mails(r).length === 1, `a ${name} should still send one team email (sent ${mails(r).length})`);
    want(!hooks(r, '/hooks/paid').length, `a ${name} must not call /hooks/paid`);
  }

  const trialOrder = session('trial', { amount_total: 2500, amount_subtotal: 2500, metadata: { kind: 'trial', item: 'trial', cur: 'RM', bill: 'once' } });
  const passOrder = session('trial', { amount_total: 2500, amount_subtotal: 2500,
    metadata: { kind: 'trial', item: 'trial', product: 'seoxpert-insight-trial', cur: 'RM', bill: 'once' } });
  const passResult = await run(passOrder);
  want(JSON.stringify(hooks(passResult, '/hooks/paid').map(call => call.body)) === '[{"session":"cs_test_1"}]', 'paid pass must send only {session} to /hooks/paid once');
  want(mails(passResult).some(c => c.body.subject.includes('XpertInsight 14-day pass')
    && /14 days from when your dashboard opens/i.test(c.body.html)
    && /14 days from when your dashboard opens/i.test(c.body.text)
    && !/starts today|your pass ends automatically on|Ends \d{1,2} [A-Za-z]+ 20/i.test(c.body.html)
    && c.body.html.includes('paid XpertInsight plan') && c.body.text.includes('No SEO work is included')), 'paid pass must forward once and send dashboard-access wording');
  const tr = await run(trialOrder);
  want(hooks(tr, '/hooks/paid').length === 1 && !hooks(tr, '/hooks/event').length, 'the Trial should call /hooks/paid once and never /hooks/event');

  const insightOrder = session('insight');
  const xi = await run(insightOrder);
  const insightHooks = hooks(xi, '/hooks/paid');
  want(xi.status === 200 && insightHooks.length === 1 && insightHooks[0]?.url === 'https://insight.seoxpert.my/hooks/paid'
    && JSON.stringify(insightHooks[0].body) === '{"session":"cs_test_1"}', 'a stand-alone XpertInsight order must post only its session id to XpertInsight /hooks/paid');
  const insightMail = mails(xi)[0]?.body;
  want(mails(xi).length === 1 && insightMail?.subject.startsWith('New payment: XpertInsight (stand-alone)')
    && insightMail.text.includes('For: XpertInsight (stand-alone)') && insightMail.html.includes('XpertInsight (stand-alone)'),
    'a stand-alone XpertInsight order must name the product in its team email and send no website buyer email');
  const upgrade = session('upgrade', {
    metadata: { kind: 'upgrade', item: 'basic', slug: 'example-bakery', plan: 'XpertRank Basic', bill: 'month', built: 'us' },
    mode: 'subscription',
  });
  // Dashboards #94 (2026-12-01): a subscription live again goes to /hooks/event with no email; a hook retry becomes Stripe 500.
  for (const type of ['customer.subscription.updated', 'customer.subscription.resumed']) {
    const again = { id: 'evt_u', type, livemode: false, created, data: { object: { id: 'sub_1', customer: 'cus_1', status: 'active', metadata: {} } } };
    const ok = await run(again);
    const hook = hooks(ok, '/hooks/event');
    want(ok.status === 200 && hook.length === 1 && hook[0]?.payload === '{"id":"evt_u","object":"sub_1"}' && !mails(ok).length && !hooks(ok, '/hooks/paid').length,
      `${type} should forward {id, object} to /hooks/event and send no email`);
    const busy = await run(again, () => new Response(JSON.stringify({ pending: true }), { status: 503 }));
    want(busy.status === 500 && !mails(busy).length, `${type} with a 503 hook should answer Stripe 500 and send no email`);
    const final = await run(again, () => new Response('{}', { status: 404 }));
    want(final.status === 200, `${type} with a 404 hook should be final (200)`);
  }
  const paidUpgrade = await run(upgrade);
  const paidUpgradeHook = hooks(paidUpgrade, '/hooks/paid');
  want(paidUpgrade.status === 200 && paidUpgradeHook.length === 1 && paidUpgradeHook[0]?.payload === '{"session":"cs_test_1"}'
    && !hooks(paidUpgrade, '/hooks/event').length && mails(paidUpgrade).length === 2,
    'a paid dashboard upgrade should forward its session id (server-side finish) and send both emails');
  const freeUpgrade = { ...upgrade, data: { object: { ...upgrade.data.object, amount_total: 0, payment_status: 'no_payment_required' } } };
  const upgraded = await run(freeUpgrade);
  const upgradeHook = hooks(upgraded, '/hooks/paid');
  want(upgraded.status === 200 && upgradeHook.length === 1 && upgradeHook[0]?.payload === '{"session":"cs_test_1"}'
    && !hooks(upgraded, '/hooks/event').length && mails(upgraded).length === 2,
    'a free dashboard upgrade should forward its session id and send both emails');
  want(mails(upgraded)[0]?.body.text.includes('check in Stripe that this plan is set to cancel after 14 days'),
    'the free upgrade team alert should include the 14-day cancellation check');

  // Exercise real aborts quickly, with a fallback if the signal is missing.
  let aborted = false;
  const stalled = ({ signal }) => new Promise((resolve, reject) => {
    const fallback = setTimeout(() => resolve(Response.json({ ok: true })), 250);
    signal?.addEventListener('abort', () => {
      clearTimeout(fallback);
      aborted = true;
      reject(signal.reason);
    }, { once: true });
  });
  const realTimeout = AbortSignal.timeout;
  const later = [];
  let finalErrorBodyReads = 0;
  const cases = [
    ...[300, 302, 304, 307, 399].map((status) => [String(status), () => {
      const response = new Response(null, { status, headers: { location: 'https://example.com/private-dashboard-detail' } });
      response.text = () => { finalErrorBodyReads++; return Promise.resolve('{"already":true}'); };
      return response;
    }, 500, status]),
    ['503', () => Response.json({ ok: true }, { status: 503 }), 500, 503],
    ['502', () => new Response('Bad gateway', { status: 502 }), 500, 502],
    ['202', () => Response.json({ ok: true }, { status: 202 }), 500, 202],
    ...[408, 425, 429].map((status) => [String(status), () => {
      const response = new Response(null, { status });
      response.text = () => { finalErrorBodyReads++; return Promise.resolve('{}'); };
      return response;
    }, 500, status]),
    ['200 pending', () => Response.json({ ok: true, pending: true }), 500, 200],
    ['200 ok false', () => Response.json({ ok: false, error: 'private-dashboard-detail' }), 200, 200],
    ['200 ok', () => Response.json({ ok: true }), 200],
    ['200 without JSON', () => new Response('ok'), 200],
    ['204', () => new Response(null, { status: 204 }), 200],
    ['404', () => Response.json({ error: 'private-dashboard-detail' }, { status: 404 }), 200, 404],
    ['400', () => Response.json({ error: 'private-dashboard-detail' }, { status: 400 }), 200, 400],
    ['400 pending', () => {
      const response = Response.json({ pending: true }, { status: 400 });
      const read = response.text.bind(response);
      response.text = () => { finalErrorBodyReads++; return read(); };
      return response;
    }, 200, 400],
    ['network error', () => { throw new Error('private-dashboard-detail'); }, 500, 'network error'],
    ['response body network error', () => new Response(new ReadableStream({ start(controller) {
      controller.error(new Error('private-dashboard-detail'));
    } })), 500, 'network error'],
    ['timeout', stalled, 500, 'timeout'],
  ];
  for (const [label, ev, hook, budget, emailCount] of [
    ['Trial invite', trialOrder, '/hooks/paid', 8000, 2],
    ['XpertRank invite', session('xpertrank', { metadata: { kind: 'xpertrank', item: 'basic' } }), '/hooks/paid', 8000, 2],
    ['free upgrade', freeUpgrade, '/hooks/paid', 8000, 2],
    ['paid upgrade', upgrade, '/hooks/paid', 8000, 2],
    ['build follow-up', session('build'), '/hooks/paid', 4000, 2],
    ['failed payment follow-up', failed, '/hooks/event', 4000, 1],
    ['cancellation follow-up', ended, '/hooks/event', 4000, 1],
    ['XpertInsight invite', insightOrder, '/hooks/paid', 8000, 1],
    ['XpertForesight setup', session('foresight'), '/hooks/paid', 5000, 1],
  ]) {
    const final = label === 'XpertForesight setup' ? await run(ev, () => new Response(null, { status: 404 })) : await run(ev);
    for (const [name, answer, expected, logStatus] of cases) {
      let result;
      if (name === 'timeout') {
        const limits = [];
        aborted = false;
        try {
          AbortSignal.timeout = (ms) => {
            limits.push(ms);
            return realTimeout(20);
          };
          result = await run(ev, answer, (p) => later.push(p));
          want(limits[0] === budget && aborted, `${label} must await a timeout with the ${budget}ms dashboard limit`);
        } finally {
          AbortSignal.timeout = realTimeout;
        }
      } else {
        result = await run(ev, answer, (p) => later.push(p));
      }
      const sent = mails(result);
      const context = `${label} with ${name}`;
      const redirected = logStatus >= 300 && logStatus < 400;
      want(result.status === expected, `${context} should answer Stripe ${expected} (got ${result.status})`);
      const count = label === 'XpertForesight setup' && name === '200 ok' ? 0 : emailCount;
      want(sent.length === count && (!count || (sent[0].body.to[0] === 'contact@seoxpert.my'
        && sent.filter((mail) => mail.body.to[0] === 'contact@seoxpert.my').length === 1)),
        `${context} should send ${count} email(s), with exactly one team email first when due`);
      if (expected === 500) {
        want([sent[0]?.body.text, sent[0]?.body.html].every((body) => body?.includes('hook could not be reached') && body.includes('check the /hooks Bypass')),
          `${context} team email should mention reaching the hook and checking the /hooks Bypass`);
        const finalMails = mails(final);
        want(sent.length === finalMails.length && sent.every((mail, i) => mail.key && mail.key === finalMails[i].key && mail.payload === finalMails[i].payload),
          `${context} and a final reply must use identical Resend keys and payloads when email is due`);
      }
      if (redirected) {
        want(hooks(result, hook)[0]?.redirect === 'manual' && result.logs.length === 1
          && result.logs[0] === `hook ${hook} redirected (${logStatus}): check the /hooks Access Bypass`,
          `${context} must leave redirects unfollowed and log the Access Bypass on one line`);
      } else if (logStatus) {
        want(result.logs.length === 1 && result.logs[0].includes(hook) && result.logs[0].includes(String(logStatus)),
          `${context} must log the dashboard path and status on one line`);
      }
      want(!result.logs.some((line) => line.includes('private-dashboard-detail'))
        && !sent.some((mail) => mail.payload.includes('private-dashboard-detail')), `${context} must keep upstream error details out of logs and emails`);
    }
  }
  want(finalErrorBodyReads === 0, 'a 3xx or 4xx dashboard response should skip reading its body');
  want(later.length === 0, 'the webhook must await dashboard hooks before answering, without waitUntil');
  await Promise.all(later);

  const unavailable = () => new Response(null, { status: 503 });
  const atHour = (hours) => (created + hours * 3600) * 1000;
  const retryStore = () => {
    const values = new Map();
    const writes = [];
    return {
      writes,
      get: async (key) => values.get(key),
      put: async (key, value, options) => { writes.push({ key, options }); values.set(key, value); },
    };
  };
  for (const [ev, path, count] of [[trialOrder, '/hooks/paid', 2], [session('build'), '/hooks/paid', 2],
    [failed, '/hooks/event', 1], [session('foresight'), '/hooks/paid', 1]]) {
    const env = { CHAT_KV: retryStore() };
    const fresh = await run(ev, unavailable, undefined, { env, now: atHour(1) });
    want(fresh.status === 500 && mails(fresh).length === count && hooks(fresh, path).length === 1,
      `${ev.data.object.metadata?.kind || ev.type}: a fresh event with hook 503 must send its emails and answer 500`);
    for (const hour of [2, 26]) {
      const retry = await run(ev, unavailable, undefined, { env, now: atHour(hour) });
      want(retry.status === 500 && !mails(retry).length && hooks(retry, path).length === 1,
        `${ev.data.object.metadata?.kind || ev.type}: a hook-only retry at hour ${hour} must skip accepted emails and answer 500`);
    }
    const recovered = await run(ev, 'ok', undefined, { env, now: atHour(26) });
    want(recovered.status === 200 && !mails(recovered).length && hooks(recovered, path).length === 1,
      `${ev.data.object.metadata?.kind || ev.type}: an old hook-only retry must skip repeat emails when the hook recovers too`);
  }
  for (const status of ['missing key', 401, 403, 503]) {
    const env = { CHAT_KV: retryStore() };
    mailAnswer = (o, n) => n === 1 && typeof status === 'number' ? status : 0;
    const first = await run(trialOrder, unavailable, undefined, { env: { ...env, ...(status === 'missing key' ? { RESEND_API_KEY: undefined } : {}) }, now: atHour(1) });
    mailAnswer = null;
    const retry = await run(trialOrder, unavailable, undefined, { env, now: atHour(26) });
    const attempted = mails(retry);
    const missingKey = status === 'missing key';
    want(first.status === 500 && retry.status === 500 && hooks(retry, '/hooks/paid').length === 1
      && attempted.length === (missingKey ? 2 : 1) && (missingKey || attempted[0]?.key === mails(first)[0]?.key),
      `a late retry must attempt exactly the emails that Resend did not accept after ${status}`);
  }
  const delayed = await run(trialOrder, unavailable, undefined, { env: { CHAT_KV: retryStore() }, now: atHour(24) });
  want(delayed.status === 500 && mails(delayed).length === 2,
    'a first delivery more than 23 hours after event creation must still send its emails');

  for (const [failedIndex, recipient] of [[0, 'team'], [1, 'buyer']]) {
    const env = { CHAT_KV: retryStore() };
    const acceptedReply = recipient === 'buyer' ? { status: 409, name: 'invalid_idempotent_request' } : 0;
    mailAnswer = (_, n) => n === failedIndex + 1 ? 503 : acceptedReply;
    const first = await run(trialOrder, unavailable, undefined, { env, now: atHour(1) });
    mailAnswer = null;
    const [write] = env.CHAT_KV.writes;
    const accepted = mails(first)[1 - failedIndex];
    want(env.CHAT_KV.writes.length === 1 && write?.key === `sx-webhook-sent:${accepted?.key}`
      && write.options?.expirationTtl >= 4 * 86400, `store only the accepted email when the ${recipient} email fails`);
    const retry = await run(trialOrder, unavailable, undefined, { env, now: atHour(26) });
    const pending = mails(first)[failedIndex];
    want(first.status === 500 && mails(first).length === 2 && retry.status === 500
      && hooks(retry, '/hooks/paid').length === 1 && mails(retry).length === 1
      && mails(retry)[0].key === pending?.key && mails(retry)[0].payload === pending?.payload,
      `after Resend's 24-hour window, retry only the failed ${recipient} email with its original key and payload (attempted ${mails(retry).length} emails)`);
    const bankConfirmation = { ...trialOrder, id: 'evt_bank', type: wh.SUCCEEDED };
    const recovered = await run(bankConfirmation, 'ok', undefined, { env, now: atHour(50) });
    want(recovered.status === 200 && hooks(recovered, '/hooks/paid').length === 1 && !mails(recovered).length,
      `once the ${recipient} email is accepted, a later delivery should only retry the hook`);
  }

  const legacyKV = retryStore();
  await legacyKV.put(`sx-webhook-mail:test:${trialOrder.id}`, '1');
  const legacy = await run(trialOrder, 'ok', undefined, { env: { CHAT_KV: legacyKV }, now: atHour(26) });
  want(legacy.status === 200 && !mails(legacy).length && hooks(legacy, '/hooks/paid').length === 1,
    'an existing hook-only marker must still prevent repeat emails');

  const permanentEnv = { CHAT_KV: retryStore() };
  mailAnswer = (_, n) => n === 1 ? 422 : 0;
  const permanent = await run(trialOrder, unavailable, undefined, { env: permanentEnv, now: atHour(1) });
  mailAnswer = null;
  const permanentRetry = await run(trialOrder, unavailable, undefined, { env: permanentEnv, now: atHour(26) });
  want(permanent.status === 500 && permanentRetry.status === 500 && !mails(permanentRetry).length
    && hooks(permanentRetry, '/hooks/paid').length === 1,
    'a permanent email failure must keep the existing 23-hour rule for hook-only retries');

  const failKV = () => { throw new Error('test KV failure'); };
  for (const [label, CHAT_KV] of [
    ['missing KV', undefined],
    ['unreadable KV', { get: failKV, put: async () => {} }],
    ['unwritable KV', { get: async () => null, put: async () => failKV() }],
  ]) {
    const fallback = await run(trialOrder, unavailable, undefined, { env: { CHAT_KV }, now: atHour(26) });
    want(fallback.status === 500 && hooks(fallback, '/hooks/paid').length === 1
      && mails(fallback).length === 2 && mails(fallback).every((email) => email.key)
      && fallback.logs.filter((line) => line.includes('email retry state unavailable')).length === 1,
      `${label} must fall back to Resend idempotency and log once`);
  }

  const defaultInsight = 'https://insight.seoxpert.my';
  for (const [value, base, name] of [
    [undefined, defaultInsight, 'unset'],
    ['https://seoxpert.my', 'https://seoxpert.my', 'root domain'],
    ['https://preview.insight.seoxpert.my', 'https://preview.insight.seoxpert.my', 'SEOXpert subdomain'],
    ['  https://branch.xpertinsight.pages.dev///  ', 'https://branch.xpertinsight.pages.dev', 'Pages preview with spaces and slashes'],
    ...['xpertinsight', 'xpertforesight', 'seoxpert-site'].flatMap((project) => ['', 'branch.'].map((prefix) => {
      const url = `https://${prefix}${project}.pages.dev`;
      return [url, url, `${prefix}${project} Pages host`];
    })),
    ['http://seoxpert.my', null, 'HTTP'],
    ['https://seoxpert.my.example.com', null, 'lookalike domain'],
    ['https://notseoxpert.my', null, 'domain without a dot boundary'],
    ['https://pages.dev', null, 'bare pages.dev'],
    ['https://unrelated.pages.dev', null, 'unrelated Pages project'],
    ['https://branch.notxpertinsight.pages.dev', null, 'lookalike Pages project'],
    ['https://xpertinsight.pages.dev.unrelated.pages.dev', null, 'allowed Pages name inside an unrelated Pages project'],
    ['https://seoxpert.my:dummy-credential@example.com', null, 'userinfo hiding a different host'],
    ['invalid url', null, 'malformed URL'],
  ]) {
    const checkout = await run(session('trial'), 'ok', undefined, { env: { INSIGHT_URL: value } });
    want(checkout.calls[0]?.url === `${base || defaultInsight}/hooks/paid`
      && checkout.logs.length === (base ? 0 : 1)
      && (base || (checkout.logs[0]?.includes('INSIGHT_URL') && !checkout.logs[0].includes(value))),
      `INSIGHT_URL (${name}) should use the expected dashboard URL and log only a redacted warning for invalid values`);
  }
  const fallbackNote = await run(failed, 'ok', undefined, { env: { INSIGHT_URL: 'http://insight.seoxpert.my' } });
  want(fallbackNote.calls[0]?.url === `${defaultInsight}/hooks/event` && fallbackNote.logs.length === 1,
    'the Tasks board notification should use the default dashboard when INSIGHT_URL is invalid');
  const unused = { id: 'evt_o', type: 'invoice.paid', livemode: false, data: { object: { id: 'in_2' } } };
  const other = await run(unused);
  want(other.status === 200 && !other.calls.length, 'an event we do not use should call nothing');
  for (const [label, ev] of [
    ['missing data.object', { ...trialOrder, data: {} }],
    ['missing metadata', session('trial', { metadata: undefined })],
    ['wrong field types', session('trial', { custom_fields: [null] })],
  ]) {
    try {
      const r = await run(ev);
      want(r.status === 200 && !r.calls.length && r.logs.length === 1 && /malformed/i.test(r.logs[0]),
        `a signed event with ${label} should answer 200, log once and call nothing (got ${r.status}, ${r.calls.length} calls, ${r.logs.length} logs)`);
    } catch (error) {
      want(false, `a signed event with ${label} escaped the handler (${error.name})`);
    }
  }

  // Signature and email settings (2026-12-01): reject bad signatures before doing any work.
  const badSignatures = [
    [{ env: { STRIPE_WEBHOOK_SECRET: undefined } }, 'a missing secret'],
    [{ tampered: true }, 'a changed body'],
    [{ age: 301 }, 'a timestamp older than five minutes'],
  ];
  for (const [options, why] of badSignatures) {
    const r = await run(session('trial'), 'ok', undefined, options);
    want(r.status === 400 && !r.calls.length, `The webhook should answer 400 and call nothing with ${why}`);
  }
  const two = await run(session('build'), 'ok', undefined, { twoSignatures: true });
  want(two.status === 200 && mails(two).length === 2, 'a valid second v1 signature should be accepted');
  const noMailKey = { env: { RESEND_API_KEY: undefined } };
  const noKeyPaid = await run(session('build'), 'ok', undefined, noMailKey);
  want(noKeyPaid.status === 500 && !mails(noKeyPaid).length, 'a paid event without a Resend key should answer 500');
  want(noKeyPaid.logs.some((line) => line.includes('RESEND_API_KEY is missing')), 'a missing Resend key should log a configuration error');
  const noKeyUnused = await run(unused, 'ok', undefined, noMailKey);
  want(noKeyUnused.status === 200 && !noKeyUnused.calls.length, 'an unused event without a Resend key should answer 200');
  want(wh.tasksFor(session('xpertrank')).length === 0, 'tasksFor should ignore checkouts that are not builds');
  // An unpaid, missing or unexpected payment status gets only a "Payment pending" team email (2026-12-01).
  // async_payment_succeeded with "paid" works like a paid checkout;
  // async_payment_failed = one team email and nothing else. Free test codes ("no_payment_required") work as before.
  const pend = (kind, extra = {}) => session(kind, { payment_status: 'unpaid', ...extra });
  const late = (kind, type, extra = {}) => { const e = session(kind, { payment_status: type.endsWith('succeeded') ? 'paid' : 'unpaid', ...extra }); e.type = type; return e; };
  for (const kind of ['build', 'trial', 'foresight', 'insight']) {
    for (const status of ['unpaid', undefined, 'unknown']) {
      const p = await run(session(kind, { payment_status: status }));
      const label = `${kind} checkout with payment status ${status ?? 'missing'}`;
      want(p.status === 200 && mails(p).length === 1 && /^Payment pending/.test(mails(p)[0].body.subject), `${label} should send one "Payment pending" team email only (sent ${mails(p).length})`);
      want(!hooks(p, '/hooks/paid').length && !hooks(p, '/hooks/event').length, `${label} must not tell XpertInsight anything yet`);
    }
    const s = await run(late(kind, 'checkout.session.async_payment_succeeded', { metadata: { kind, item: 'starter' } }));
    want(s.status === 200 && hooks(s, '/hooks/paid').length === 1, `a late-confirmed ${kind} payment should reach /hooks/paid once like a paid checkout`);
    const count = { foresight: 0, insight: 1 }[kind] ?? 2;
    want(mails(s).length === count && (!count || /^New payment/.test(mails(s)[0].body.subject)),
      `a late-confirmed ${kind} payment should send ${count} website email(s)`);
    const f = await run(late(kind, 'checkout.session.async_payment_failed', { metadata: { kind, item: 'starter' } }));
    want(f.status === 200 && mails(f).length === 1 && /^Bank payment failed/.test(mails(f)[0].body.subject) && !hooks(f, '/hooks/paid').length, `a failed bank payment for ${kind} should send one "Bank payment failed" team email and nothing else`);
  }
  // The same checkout must reuse both email keys even when Stripe sends a new event id.
  const paidTrial = session('trial', { metadata: { kind: 'trial', item: 'trial:trial' } });
  const k1 = await run(paidTrial);
  const k2 = await run({ ...paidTrial, id: 'evt_repeat' });
  const k3 = await run({ ...paidTrial, id: 'evt_late', type: 'checkout.session.async_payment_succeeded' });
  const keys = (r) => mails(r).map((c) => c.key);
  want(keys(k1).length === 2 && keys(k1).every(Boolean), 'every payment email should carry an Idempotency-Key');
  for (const repeat of [k2, k3]) {
    want(JSON.stringify(keys(k1)) === JSON.stringify(keys(repeat)), 'the same checkout with a new event id must reuse both email keys');
  }

  // Stripe retries the same event with a new signature and a later wall clock.
  // A checkout started before the cutoff keeps its launch terms when Stripe retries after midnight MYT.
  const cutoff = Date.parse('2027-02-01T00:00:00+08:00');
  const purchase = session('build', { created: cutoff / 1000 - 60 });
  purchase.created = cutoff / 1000 - 30;
  const laterPurchase = session('build', { id: 'cs_test_after_offer', created: cutoff / 1000 + 60 });
  laterPurchase.created = cutoff / 1000 + 15 * 60;
  const RealDate = globalThis.Date;
  const deliveries = [];
  let afterCutoff;
  try {
    let clock;
    globalThis.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [clock])); }
      static now() { return clock; }
    };
    clock = cutoff - 1000;
    deliveries.push(await run(purchase, () => new Response(null, { status: 503 })));
    clock = cutoff + 60 * 60 * 1000;
    deliveries.push(await run(purchase));
    afterCutoff = mails(await run(laterPurchase));
  } finally {
    globalThis.Date = RealDate;
  }
  const [first, retry] = deliveries.map(mails);
  want(deliveries[0].status === 500 && deliveries[1].status === 200 && first.length === 2 && retry.length === 2
    && first.every((mail, i) => mail.key === retry[i].key && mail.payload === retry[i].payload),
    'a retry across midnight MYT on 1 February must send byte-identical email payloads with the same keys');
  want(retry[0]?.body.html.includes('31 Jan 2027, 11:59 PM (MYT)'),
    'the team email should show the Stripe event creation time in Malaysia time');
  const offerCopy = 'Launch offer included:', hostingCopy = 'the launch offer includes 6 months of free high speed cloud hosting';
  for (const format of ['html', 'text']) {
    want(retry[1]?.body[format].includes(offerCopy) && retry[1]?.body[format].includes(hostingCopy)
      && afterCutoff[1]?.body[format].includes('free high speed cloud hosting comes with every paid XpertRank plan')
      && !afterCutoff[1]?.body[format].includes(offerCopy) && !afterCutoff[1]?.body[format].includes(hostingCopy),
      `the buyer email (${format}) should use launch and hosting wording for the checkout creation date`);
  }
  const eventDated = await run({ ...laterPurchase, data: { object: { ...laterPurchase.data.object, created: undefined } } });
  want(mails(eventDated)[1]?.body.text.includes('Date: 1 February 2027') && !mails(eventDated)[1]?.body.text.includes(offerCopy),
    'the buyer email should use the Stripe event date when the checkout has no creation date');
  const kp = await run(pend('trial', { metadata: { kind: 'trial', item: 'trial:trial' } }));
  want(mails(kp)[0] && mails(kp)[0].key !== mails(k1)[0].key, 'the pending email must not block the later paid email');
  // Resend errors (2026-12-01): temporary failures ask Stripe to retry. A team failure still lets the buyer email go out.
  const done409 = { status: 409, name: 'invalid_idempotent_request' }, busy409 = { status: 409, name: 'concurrent_idempotent_requests' };
  mailAnswer = (o, n) => (n === 1 ? done409 : 0);
  const r409 = await run(session('build', { payment_status: 'paid' }));
  want(r409.status === 200 && mails(r409).length === 2, `an "already sent" 409 on the team email should still send the buyer email (status ${r409.status}, ${mails(r409).length} emails)`);
  mailAnswer = (o, n) => (n === 1 ? busy409 : 0);
  const rBusyT = await run(trialOrder, () => new Response(null, { status: 502 }));
  want(rBusyT.status === 500 && mails(rBusyT).length === 2,
    `a retryable hook and team 409 must still try the buyer email before answering 500 (got ${rBusyT.status}, ${mails(rBusyT).length} emails)`);
  mailAnswer = (o, n) => (n === 1 ? 503 : 0);
  const rTeam503 = await run(trialOrder, () => new Response(null, { status: 502 }));
  want(rTeam503.status === 500 && mails(rTeam503).length === 2,
    'a retryable hook and team 503 must still try the buyer email before answering 500');
  mailAnswer = (o, n) => (n === 2 ? busy409 : 0);
  const rBusyB = await run(session('build', { payment_status: 'paid' }));
  want(rBusyB.status === 500, `a "still sending" 409 on the buyer email must answer 500 (got ${rBusyB.status})`);
  mailAnswer = (o, n) => (n === 2 ? done409 : 0);
  const rDoneB = await run(session('build', { payment_status: 'paid' }));
  want(rDoneB.status === 200, `an "already sent" 409 on the buyer email should answer 200 (got ${rDoneB.status})`);
  mailAnswer = (o, n) => (n === 1 ? 422 : 0);
  const rTeam422 = await run(session('build'));
  want(rTeam422.status === 200 && mails(rTeam422).length === 2 && mails(rTeam422)[1].body.to.includes('buyer@example.com'), 'a permanent team-email error (422) should still try the buyer email and answer 200');
  { const rr = await run(trialOrder); want(mails(rr).length > 0 && mails(rr).every((c) => c.redirect === 'manual'), 'Resend calls must not follow redirects (manual: a 3xx is not ok)'); }
  want(rTeam422.logs.includes('Team email not sent (422) for event evt_s: check Stripe') && !rTeam422.logs.some((l) => l.includes('cs_test_1')), 'a permanent team email error logs the Stripe event id, never the checkout session id');
  const failed422 = await run(failed);
  want(failed422.logs.includes('Team email not sent (422) for event evt_f: check Stripe'), 'a permanent team email error for a failed renewal should log the Stripe event id');
  for (const [number, who] of [[1, 'team'], [2, 'buyer']]) {
    mailAnswer = (o, n) => (n === number ? 408 : 0);
    const timeout = await run(session('build'));
    want(timeout.status === 500 && mails(timeout).length === 2, `a 408 on the ${who} email should answer 500 so Stripe retries`);
  }

  for (const status of [401, 403]) {
    for (const [number, who] of [[1, 'team'], [2, 'buyer']]) {
      mailAnswer = (o, n) => (n === number ? status : 0);
      const denied = await run(session('build'));
      want(denied.status === 500 && mails(denied).length === 2,
        `a Resend ${status} on the ${who} email should answer 500 so Stripe retries (got ${denied.status})`);
    }
  }
  mailAnswer = (o, n) => (n === 2 ? 422 : 0);
  const r422 = await run(session('build', { payment_status: 'paid' }));
  want(r422.status === 200, `a permanent buyer-email error (422) should answer 200 and be logged (got ${r422.status})`);
  mailAnswer = (o, n) => (n === 1 ? { status: 409 } : 0);
  const rNoName = await run(session('build', { payment_status: 'paid' }));
  want(rNoName.status === 500, `a 409 without a known name on the team email must answer 500 (got ${rNoName.status})`);
  for (const [number, who] of [[1, 'team'], [2, 'buyer']]) {
    mailAnswer = (o, n) => { if (n === number) throw new Error('network down'); return 0; };
    const rThrow = await run(session('build'));
    want(rThrow.status === 500 && mails(rThrow).length === 2, `a network error on the ${who} email should answer 500`);
  }
  const mailLimits = [];
  try {
    AbortSignal.timeout = (ms) => {
      mailLimits.push(ms);
      return realTimeout(20);
    };
    let emailsAtHookTimeout;
    let emailStarts = 0;
    mailAnswer = (o, n) => { emailStarts++; return n === 1 ? stalled(o) : 0; };
    aborted = false;
    const slowMail = await run(trialOrder, async (o) => {
      try { return await stalled(o); } finally { emailsAtHookTimeout = emailStarts; }
    }, undefined, { env: { CHAT_KV: undefined } });
    want(slowMail.status === 500 && mails(slowMail).length === 2 && aborted && emailsAtHookTimeout === 2,
      'both emails must start before a stalled invite settles, even when the team email also times out');
    want(String(mailLimits) === '8000,4000,4000', 'an ordinary invite and emails should have independent 8s and 4s limits');
    mailLimits.length = 0;
    let startedAtHookTimeout;
    emailStarts = 0;
    mailAnswer = (o) => { emailStarts++; return stalled(o); };
    const slowForesight = await run(session('foresight'), async (o) => {
      try { return await stalled(o); } finally { startedAtHookTimeout = emailStarts; }
    });
    want(slowForesight.status === 500 && mails(slowForesight).length === 1 && startedAtHookTimeout === 0
      && mailLimits.length === 2 && mailLimits[0] === 5000 && mailLimits[1] <= 4000,
      'a stalled Foresight setup and fallback should use at most 5s for the hook and 4s for the email');
  } finally {
    AbortSignal.timeout = realTimeout;
  }
  // Fetch returns headers immediately. Use a body stream that does not observe fetch's signal.
  for (const [label, ev, mailBody] of [
    ['Trial invite', trialOrder, false],
    ['build follow-up', session('build'), false],
    ['Foresight setup', session('foresight'), false],
    ['team email', session('build'), true],
    ['Foresight fallback email', session('foresight'), true],
  ]) {
    let bodyFinished = false, timer, finish;
    const slowBody = () => new Response(new ReadableStream({ start(controller) {
      finish = () => {
        bodyFinished = true;
        const payload = mailBody ? { name: 'invalid_idempotent_request' } : { ok: true };
        controller.enqueue(new TextEncoder().encode(JSON.stringify(payload)));
        controller.close();
      };
      timer = setTimeout(finish, 150);
    } }), { status: mailBody ? 409 : 200 });
    try {
      AbortSignal.timeout = () => realTimeout(20);
      mailAnswer = mailBody ? (o, n) => n === 1 ? slowBody() : 0 : null;
      const result = await run(ev, mailBody ? () => new Response(null, { status: 404 }) : slowBody);
      want(result.status === 500 && finish && !bodyFinished,
        `${label} must answer Stripe 500 before the stalled response body finishes (got ${result.status}, body finished: ${bodyFinished})`);
    } finally {
      clearTimeout(timer);
      if (!bodyFinished) finish?.();
      AbortSignal.timeout = realTimeout;
      mailAnswer = null;
    }
  }
  mailAnswer = (o, n) => (n === 2 ? 503 : 0);
  const r503 = await run(session('build', { payment_status: 'paid' }));
  want(r503.status === 500, `a 503 on the buyer email should answer 500 so Stripe retries (got ${r503.status})`);
  mailAnswer = null;
  const freeSub = await run(session('xpertrank', { mode: 'subscription', amount_total: 0, amount_subtotal: 26900, payment_status: 'no_payment_required', metadata: { kind: 'xpertrank', item: 'basic', cur: 'RM', bill: 'month', code_pkg: 'basic' } }));
  const [freeTeam, freeBuyer] = mails(freeSub);
  want(freeSub.status === 200 && hooks(freeSub, '/hooks/paid').length === 1 && mails(freeSub).length === 2
    && /^Free test order/.test(freeTeam?.body.subject) && freeBuyer?.body.to[0] === 'buyer@example.com'
    && freeBuyer.body.subject.includes('XpertRank Basic') && freeBuyer.body.text.includes('free for 14 days'),
    'a free XpertRank Basic checkout should forward the session and send both the team alert and the buyer invite');
}
// Checkout errors (2026-12-01): Stripe's message stays on the server, with credentials removed.
{
  const { onRequestPost } = await import('../functions/api/checkout.js');
  const realFetch = globalThis.fetch, realLog = console.log;
  const logs = [], successUrls = [], key = 'sk_test_dummy';
  globalThis.fetch = async (_url, options) => {
    successUrls.push(options.body.get('success_url'));
    return Response.json({ error: { message: `secret detail (${key})` } }, { status: 400 });
  };
  console.log = (...args) => logs.push(args.join(' '));
  try {
    const request = new Request('https://example.pages.dev/api/checkout', { method: 'POST', body: JSON.stringify({ item: 'trial' }) });
    const res = await onRequestPost({ request, env: { STRIPE_SECRET_KEY: key } });
    const body = await res.json();
    if (res.status !== 502 || body.ok !== false || body.error !== 'stripe' || Object.keys(body).length !== 2) fail('checkout.js', 'a Stripe error should answer 502 with only the generic error');
    if (!logs.some((line) => line.includes('secret detail')) || logs.some((line) => line.includes(key))) fail('checkout.js', 'the Stripe message should be logged with the key removed');
    if (!successUrls.length || successUrls.some((url) => url !== 'https://example.pages.dev/paid/?item=trial&kind=trial&session_id={CHECKOUT_SESSION_ID}')) fail('checkout.js', 'the success URL must keep the item and kind and add the literal Checkout Session template');
  } finally { globalThis.fetch = realFetch; console.log = realLog; }
}
// Buyer payment details: mock Stripe without returning any customer data to the browser.
{
  const { onRequestGet } = await import('../functions/api/paid-details.js');
  const want = (ok, msg) => { if (!ok) fail('paid-details.js', msg); };
  const requestOrigin = 'https://seoxpert.my';
  const key = 'sk_test_dummy', id = 'cs_test_0123456789ABCDEF';
  const customer = { email: 'buyer@example.com', name: 'Buyer', address: 'Test address', phone: 'Test phone' };
  const charge = {
    created: Date.UTC(2025, 10, 30, 16, 15) / 1000, amount: 79950, currency: 'myr', status: 'succeeded',
    statement_descriptor: 'ORDER 123', calculated_statement_descriptor: 'CARD DESCRIPTOR', billing_details: customer,
    payment_method_details: { type: 'fpx', fpx: { bank: 'maybank2u', transaction_id: 'FPX123456' } },
  };
  const session = {
    id, created: Date.UTC(2025, 10, 30, 16, 5) / 1000, amount_total: 123456, currency: 'myr', status: 'complete', payment_status: 'paid',
    ...customer, customer_details: customer, customer_email: customer.email,
    payment_intent: { status: 'succeeded', latest_charge: charge, payment_method: { type: 'fpx', fpx: { bank: 'cimb' }, billing_details: customer } },
  };
  const calls = [], realFetch = globalThis.fetch;
  let stripeReply = () => Response.json(session);
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), ...options }); return stripeReply(); };
  const run = async (sessionId, headers, extraEnv = {}) => {
    const url = new URL('/api/paid-details', requestOrigin);
    if (sessionId !== null) url.searchParams.set('session_id', sessionId);
    const response = await onRequestGet({ request: new Request(url, { headers }), env: { STRIPE_SECRET_KEY: key, ...extraEnv } });
    want(response.headers.get('cache-control') === 'no-store', 'each response must send no-store');
    want(response.headers.get('x-robots-tag') === 'noindex', 'each response must send noindex');
    return { status: response.status, body: await response.json() };
  };
  const matches = (actual, expected) => Object.keys(actual).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => actual[key] === value);
  try {
    for (const invalid of [null, '', 'cs_other_0123456789', 'cs_live_123456789', 'cs_live_0123456789_', `${id}\n`, `cs_test_${'a'.repeat(201)}`]) {
      const reply = await run(invalid);
      want(reply.status === 404 && matches(reply.body, { error: 'Not found' }), 'an invalid or missing session ID should return only Not found');
    }
    for (const headers of [{ origin: 'https://elsewhere.example' }, { origin: 'http://seoxpert.my' }, { origin: 'null' }, { 'sec-fetch-site': 'same-site' }, { 'sec-fetch-site': 'cross-site' }]) {
      const reply = await run(id, headers);
      want(reply.status === 403 && matches(reply.body, { error: 'Payment details unavailable' }), 'foreign origins should return a generic 403');
    }
    want(calls.length === 0, 'invalid IDs and foreign origins must never reach Stripe');

    const fpx = await run(id, { origin: requestOrigin, 'sec-fetch-site': 'same-origin' });
    const expected = { date: '1 Dec 2025, 12:15 AM (MYT)', amount: 'RM799.50', status: 'Payment confirmed' };
    const fpxFields = { sellerOrderNumber: 'ORDER 123', fpxTransactionId: 'FPX123456', bank: 'Maybank2U' };
    want(fpx.status === 200 && matches(fpx.body, { ...expected, ...fpxFields }), 'all six FPX fields must come from the Charge without exposing customer data or the session ID');
    const call = calls[0];
    want(call?.url.origin === 'https://api.stripe.com' && call.url.pathname === `/v1/checkout/sessions/${id}`
      && call.headers.Authorization === `Bearer ${key}`
      && call.url.searchParams.getAll('expand[]').includes('payment_intent.latest_charge'), 'retrieve the Checkout Session privately with the Charge expanded');

    stripeReply = () => Response.json({
      ...session, payment_intent: { latest_charge: { ...charge, statement_descriptor: null, payment_method_details: { type: 'fpx', fpx: {} } }, payment_method: session.payment_intent.payment_method },
    });
    const missing = await run(id);
    want(matches(missing.body, { ...expected, sellerOrderNumber: 'SEOXPERT.MY', fpxTransactionId: null, bank: null }), 'no payment-level descriptor: Seller Order No. falls back to the account descriptor (Stripe FPX docs); other missing fields stay missing');
    stripeReply = () => Response.json({ ...session, payment_intent: { latest_charge: { ...charge, payment_method_details: { type: 'fpx', fpx: { bank: 'some_new_bank', transaction_id: 'FPX1' } } }, payment_method: session.payment_intent.payment_method } });
    const newBank = await run(id);
    want(newBank.body?.bank === 'some_new_bank', 'an unknown FPX bank code shows the raw code, never Not available');
    stripeReply = () => Response.json({ ...session, payment_intent: { latest_charge: { ...charge, payment_method_details: { type: 'fpx', fpx: { bank: 'mbsb_bank', transaction_id: 'FPX1' } } }, payment_method: session.payment_intent.payment_method } });
    const mbsb = await run(id);
    want(mbsb.body?.bank === 'MBSB Bank', 'MBSB Bank (missing before) has its Stripe name');

    const cardCharge = { ...charge, currency: 'usd', amount: 123456, status: 'failed', payment_method_details: { type: 'card' } };
    stripeReply = () => Response.json({ ...session, payment_intent: { latest_charge: cardCharge } });
    const card = await run(id);
    want(card.status === 200 && matches(card.body, { ...expected, amount: 'US$1,234.56', status: 'Not completed' }), 'card details must use the Charge date, amount, currency and status and omit FPX fields');

    stripeReply = () => Response.json({ ...session, status: 'open', payment_status: 'unpaid' });
    const open = await run(id);
    want(open.status === 404 && matches(open.body, { error: 'Not found' }), 'an open unpaid session must look the same as a missing session');

    for (const status of ['pending', 'processing']) {
      stripeReply = () => Response.json({ ...session, payment_status: 'unpaid', payment_intent: { latest_charge: { ...charge, status } } });
      const pending = await run(id);
      want(pending.status === 200 && matches(pending.body, { ...expected, ...fpxFields, status: 'Waiting for your bank' }), 'a pending or processing FPX Charge must show the bank and wait for confirmation');
    }

    for (const payment_intent of [
      { status: 'processing', payment_method: session.payment_intent.payment_method },
      { latest_charge: { ...cardCharge, status: 'pending' } },
      { latest_charge: { ...charge, status: 'failed' } },
      null,
    ]) {
      stripeReply = () => Response.json({ ...session, payment_status: 'unpaid', payment_intent });
      const unpaid = await run(id);
      want(unpaid.status === 200 && unpaid.body.status === 'Not completed', 'only an actual pending FPX Charge may say it is waiting for the bank');
    }

    const noCharge = { date: '1 Dec 2025, 12:05 AM (MYT)', amount: 'RM1,234.56' };
    stripeReply = () => Response.json({ ...session, payment_intent: null });
    const subscription = await run(id);
    want(subscription.status === 200 && matches(subscription.body, { ...noCharge, status: 'Payment confirmed' }), 'a paid subscription without a Charge must still show session details');
    stripeReply = () => Response.json({ ...session, payment_status: 'no_payment_required', amount_total: 0, payment_intent: null });
    const free = await run(id);
    want(free.status === 200 && matches(free.body, { ...noCharge, amount: 'RM0', status: 'No payment required' }), 'a free checkout must show zero and say no payment was required');
    const error = { body: { error: 'Payment details unavailable' } };
    const realLog = console.log;
    const privateText = 'private test text\nsecond line';
    const diagnosticCases = [
      [() => Response.json({ error: { type: 'invalid_request_error', code: 'permission_denied', message: privateText } }, { status: 403 }),
        'paid-details: Stripe answered 403 invalid_request_error permission_denied'],
      [() => Response.json({ error: { type: privateText, code: privateText } }, { status: 401 }),
        'paid-details: Stripe answered 401 other other'],
      [() => { throw Object.assign(new Error(privateText), { name: privateText }); },
        'paid-details: lookup failed (other)'],
      [() => { throw new TypeError(privateText); }, 'paid-details: lookup failed (TypeError)'],
    ];
    for (const [reply, expectedLog] of diagnosticCases) {
      const logs = [];
      stripeReply = reply;
      console.log = (line) => logs.push(line);
      let result;
      try { result = await run(id); } finally { console.log = realLog; }
      want(result.status === 503 && matches(result.body, error.body), 'Stripe failures must return only generic 503 JSON');
      want(logs.length === 1 && logs[0] === expectedLog, `expected one fixed diagnostic: ${expectedLog}`);
    }

    const realTimeout = AbortSignal.timeout;
    let timeoutMs;
    AbortSignal.timeout = (ms) => {
      timeoutMs = ms;
      return AbortSignal.abort(new DOMException('Private Stripe timeout', 'TimeoutError'));
    };
    try {
      stripeReply = () => {
        const signal = calls.at(-1).signal;
        if (signal?.aborted) throw signal.reason;
        return Response.json(session);
      };
      const timeout = await run(id);
      want(timeoutMs === 5000 && timeout.status === 503 && matches(timeout.body, error.body), 'Stripe fetch must abort after five seconds and return generic JSON');
    } finally { AbortSignal.timeout = realTimeout; }

    const kv = new Map();
    const CHAT_KV = {
      async get(k) { return kv.get(k) ?? null; },
      async put(k, value) { kv.set(k, value); },
    };
    stripeReply = () => Response.json({}, { status: 404 });
    const checkLimit = async (ip, env, label) => {
      const before = calls.length;
      for (let i = 0; i < 30; i++) await run(id, { 'CF-Connecting-IP': ip }, env);
      const limited = await run(id, { 'CF-Connecting-IP': ip }, env);
      want(calls.length - before === 30 && limited.status === 429 && matches(limited.body, error.body), label + ' must block lookup 31 before Stripe and return generic JSON');
    };
    await checkLimit('192.0.2.1', {}, 'The per-isolate limit');
    await checkLimit('192.0.2.2', { CHAT_KV }, 'The KV-backed limit');
    const kvKey = [...kv.keys()].find((k) => k.includes('192.0.2.2'));
    if (kvKey) kv.set(kvKey.replace('192.0.2.2', '192.0.2.3'), '30');
    const before = calls.length;
    const shared = await run(id, { 'CF-Connecting-IP': '192.0.2.3' }, { CHAT_KV });
    want(shared.status === 429 && calls.length === before, 'an exhausted KV count must block Stripe even for an IP fresh to this isolate');
    const beforeIndependent = calls.length;
    const independent = await run(id, { 'CF-Connecting-IP': '192.0.2.4' }, { CHAT_KV });
    want(independent.status === 404 && calls.length === beforeIndependent + 1, 'a different IP should still reach Stripe');

    for (const [prefix, sameSubnet, otherSubnet, env] of [
      ['2001:db8:1234:5678:', '2001:db8:1234:5678::abcd', '2001:db8:1234:5679::1', {}],
      ['2001:0DB8:0000:0001:', '2001:db8::1:0:0:0:abcd', '2001:db8:0:2::1', { CHAT_KV }],
    ]) {
      const before = calls.length;
      for (let i = 1; i <= 30; i++) await run(id, { 'CF-Connecting-IP': `${prefix}:${i.toString(16)}` }, env);
      const limited = await run(id, { 'CF-Connecting-IP': sameSubnet }, env);
      want(limited.status === 429 && calls.length - before === 30 && matches(limited.body, error.body),
        `IPv6 /64 ${prefix} must block lookup 31 across different addresses before Stripe (got ${limited.status})`);
      const different = await run(id, { 'CF-Connecting-IP': otherSubnet }, env);
      want(different.status === 404, 'a different IPv6 /64 should still reach Stripe');
    }
    const kvV6 = [...kv.entries()].filter(([k]) => k.includes('2001:'));
    want(kvV6.length === 2 && kvV6.some(([, count]) => count === '30'), 'KV must use one key per IPv6 /64');
  } finally { globalThis.fetch = realFetch; }
}
// Run the payment script against simulated status responses and timers.
{
  const script = fs.readFileSync(path.join('public', 'js', 'paid-details.js'), 'utf8');
  const check = async (statuses, expected) => {
    const status = { dataset: { detail: 'status' }, parentElement: { hidden: true } };
    const box = { hidden: true, querySelectorAll: () => [status] };
    const timers = [], delays = [];
    let requests = 0;
    await vm.runInNewContext(script, {
      document: { getElementById: () => box },
      location: { search: '?session_id=cs_test_0123456789ABCDEF' },
      URLSearchParams,
      fetch: async () => {
        const current = statuses[Math.min(requests++, statuses.length - 1)];
        return current === 'unavailable' ? new Response(null, { status: 503 }) : Response.json({ status: current });
      },
      setTimeout(fn, ms) { timers.push(fn); delays.push(ms); },
    });
    const first = status.textContent;
    while (timers.length && requests < 9) {
      await timers.shift()();
      // Allow an async timer callback to consume the response before inspecting its changes.
      await new Promise(setImmediate);
    }
    if (box.hidden || first !== statuses[0] || status.textContent !== expected.status || requests !== expected.requests
      || timers.length || delays.some((delay) => delay !== 10000)) fail('paid-details.js', expected.description);
  };
  await check(['Waiting for your bank', 'unavailable', 'Payment confirmed'], {
    status: 'Payment confirmed', requests: 3, description: 'pending FPX must recheck after a temporary failure, show confirmation, and stop',
  });
  await check(['Waiting for your bank'], {
    status: 'Waiting for your bank', requests: 7, description: 'pending FPX must stop after six rechecks ten seconds apart',
  });
  await check(['Not completed'], {
    status: 'Not completed', requests: 1, description: 'a non-pending payment must render without polling',
  });
}
// Google Analytics Terms s.7 (Suhen 2026-12-01, W-45): both privacy pages must name Google Analytics and link Google's own page.
for (const pg of ['privacy', 'privasi']) {
  const html = fs.readFileSync(path.join(dist, pg, 'index.html'), 'utf8');
  const body = html.replace(/<!--[\s\S]*?-->|<(script|style)(?=[\s>])[^>]*>[\s\S]*?<\/\1\s*>/gi, '').match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i)?.[1] || '';
  const tags = /<\/?[a-z][\w:-]*(?=[\s/>])(?:[^'"<>]|"[^"]*"|'[^']*')*>/gi;
  const text = body.replace(tags, ' ').replace(/\s+/g, ' ');
  const url = 'https://policies.google.com/technologies/partner-sites' + (pg === 'privasi' ? '?hl=ms' : '');
  const links = [...body.matchAll(tags)].filter(([tag]) => /^<a(?=[\s>])/i.test(tag));
  const hasLink = links.some(([link]) => {
    const attrs = link.slice(2, -1).matchAll(/\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g);
    const href = [...attrs].find(([, name]) => name.toLowerCase() === 'href');
    return href && (href[2] ?? href[3] ?? href[4]) === url;
  });
  if (!text.includes('Google Analytics')) fail(`/${pg}/`, 'must name Google Analytics in visible text (Google Analytics Terms)');
  if (!hasLink) fail(`/${pg}/`, `must link to ${url} (Google Analytics Terms)`);
}
// /paid/ is shown before a bank payment may be confirmed (FPX business banking, 2026-11-30): never claim it went through.
{
  const paidPage = fs.readFileSync(path.join(dist, 'paid', 'index.html'), 'utf8');
  const headers = fs.readFileSync(path.join(dist, '_headers'), 'utf8').replace(/\r/g, '');
  const paidHeaders = headers.match(/^\/paid\/\n((?:[ \t]+[^\n]+\n?)*)/m);
  if (!paidHeaders || paidHeaders.index < headers.indexOf('/*\n')
    || !/^\s+! Referrer-Policy\n\s+Referrer-Policy: no-referrer\s*$/m.test(paidHeaders[1])) {
    fail('dist/_headers', '/paid/ must override the default Referrer-Policy before any font preload');
  }
  const { onRequest } = await import('../functions/_middleware.js');
  for (const pathname of ['/paid/', '/paid']) {
    const response = await onRequest({
      request: new Request('https://seoxpert.my' + pathname + '?session_id=cs_test_0123456789ABCDEF'),
      next: async () => new Response('', { headers: { 'content-type': 'text/html', 'referrer-policy': 'strict-origin-when-cross-origin' } }),
    });
    if (response.headers.get('referrer-policy') !== 'no-referrer') fail('functions/_middleware.js', pathname + ' must serve no-referrer even if the asset supplies the default policy');
  }
  const labels = ['Transaction Date &amp; Time', 'Amount', 'Seller Order No.', 'FPX Transaction ID', 'Buyer Bank Name', 'Transaction Status'];
  const paymentBox = paidPage.match(/<section\b[^>]*id="payment-details"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
  const builtLabels = Array.from(paymentBox.matchAll(/<dt\b[^>]*>([^<]*)<\/dt>/g), ([, label]) => label);
  if (builtLabels.join('|') !== labels.join('|')) fail('/paid/', 'must show Stripe’s six FPX labels without a session order number');
  if (!/<dd\b(?=[^>]*data-detail="status")(?=[^>]*aria-live="polite")[^>]*>/.test(paidPage)) fail('/paid/', 'the payment status must announce changes politely');
  if (!/<noscript>\s*<p\b[^>]*>[^<]*payment details[^<]*Stripe[^<]*email receipt[^<]*<\/p>\s*<\/noscript>/i.test(paidPage)) fail('/paid/', 'show the Stripe email receipt fallback without JavaScript');
  if (/payment (went through|was successful|has been received)|is booked|has started|is paid and|receipt straight away|This was a one-time payment/i.test(paidPage)) fail('dist/paid/index.html', 'the thank-you page must not say the order is paid, booked or started before the payment is confirmed (a bank payment can still be pending)');
  if (!/<meta name="robots" content="noindex"/.test(paidPage)) fail('/paid/', 'must stay noindex');
  if (!/<meta name="referrer" content="no-referrer"/.test(paidPage) || /googletagmanager\.com/.test(paidPage)) fail('/paid/', 'must keep the Checkout Session ID out of referrers and analytics');
  if (!/<section\b[^>]*id="payment-details"[^>]*\shidden\b/.test(paidPage) || !/src="\/js\/paid-details\.js\?v=/.test(paidPage)) fail('/paid/', 'the payment details box must start hidden and load the versioned script');
  for (const file of fs.readdirSync(dist).filter((name) => /^sitemap.*\.xml$/.test(name))) {
    if (/<loc>https?:\/\/[^/]+\/paid\/?(?:[?#][^<]*)?<\/loc>/i.test(fs.readFileSync(path.join(dist, file), 'utf8'))) fail(file, 'must exclude /paid/');
  }
}
// Code protection (scripts/obfuscate.mjs): no source maps anywhere, our scripts are obfuscated, three.js is left alone.
{
  const fs2 = await import('node:fs'), path2 = await import('node:path');
  const walk = (d) => fs2.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path2.join(d, e.name)) : [path2.join(d, e.name)]));
  for (const f of walk('dist')) {
    if (f.endsWith('.map')) fail(f, 'source map in the build: never ship source maps');
    if (/\.(js|html)$/.test(f) &&fs2.readFileSync(f, 'utf8').includes('sourceMappingURL') && !f.includes('vendor')) fail(f, 'sourceMappingURL found: never ship source maps');
  }
  if (process.env.OBFUSCATE !== 'off') for (const f of fs2.readdirSync('dist/js')) {
    if (f === 'land.js' || !f.endsWith('.js')) continue;
    const code = fs2.readFileSync(path2.join('dist/js', f), 'utf8'); // the hidden word list is rotated with push/shift at the top of every obfuscated file
    if (!(code.includes("['push']") && code.includes("['shift']"))) fail('js/' + f, 'script does not look obfuscated (did scripts/obfuscate.mjs run?)');
  }
}
// 2026-12-24: the message to copy needs its own script and its line breaks (the build folds line breaks everywhere outside <pre>), and no other page should download it.
// Its words were read and approved as they are. Changed them on purpose? Put the new fingerprint, which the failure prints, here.
const { createHash } = await import('node:crypto'), askWords = '4e4c30ab6f740646';
for (const file of pages) {
  const html = fs.readFileSync(file, 'utf8'), name = path.relative(dist, file).replace(/\\/g, '/');
  const guide = name === 'blog/freelance-web-designer-or-company-malaysia/index.html', text = html.match(/<pre[^>]* id="?askm-t"?[^>]*>([\s\S]*?)<\/pre>/)?.[1], script = /<script[^>]* src="?\/js\/askcopy\.js(?:\?[^"\s>]*)?["\s>]/.test(html);
  if (!!text !== guide || script !== guide) fail(name, 'the message to copy (#askm-t) and its script /js/askcopy.js belong on the freelancer guide, both of them, and on no other page');
  if (!text) continue;
  const words = createHash('sha256').update(decodeHTML(text)).digest('hex').slice(0, 16);
  if (words !== askWords) fail(name, `the message to copy changed, in its words or its line breaks (fingerprint ${words})`);
  if (!/<button(?=[^>]* id="?askm-copy"?[\s>])(?=[^>]*\shidden[\s=>])/.test(html)) fail(name, 'the "Copy the message" button must start hidden: without its script it does nothing');
}
console.log(`${pages.length} page(s) checked, ${errors} problem(s), ${placeholders} placeholder(s).`);
if (process.env.STRICT && placeholders) { console.log('STRICT: placeholders must be filled before going live.'); process.exit(1); }
process.exit(errors ? 1 : 0);
