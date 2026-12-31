// Source checks for guide and package facts. Run alone with node scripts/check-copy.mjs.
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { build, care, offerOn, offersLd, rankFirst, rankNote, hostingShort } from '../src/data/packages.ts';

const read = file => readFileSync(file, 'utf8');
const guides = read('src/data/blog.ts');
// Claims that were wrong once: no page, guide, FAQ or picture may bring them back.
for (const file of globSync('src/**/*.{astro,ts,js,html}')) {
  for (const [old, say] of [
    [/\bpadlock\b/i, 'browsers no longer show a padlock: say HTTPS'],
    [/(ringgit( \(RM\))?|RM) first\b/, 'visitors abroad see US dollars first: say RM or US dollars'],
    [/\bgot in touch (through|on) your website/i, 'a lead can be a tap on WhatsApp or Call: say what was counted'],
    [/also get free high speed cloud hosting(?!(?:<Fragment set:html=)?\$?\{hostingShort)|Free hosting on our builds|hosting comes with websites we build/i, 'free hosting has a condition: a paid XpertRank plan'],
    [/we refund that month(?! of XpertRank in full)/, 'the refund promise has fixed words'],
    [/(mostly|on the) (second )?page (5|2|of Google)/, 'an average position does not prove a page of Google'],
  ]) assert.doesNotMatch(read(file), old, file + ': ' + say);
}
const details = guides.split("id: 'company-details'")[1]?.split(/<h3>|\{ id: '/).slice(0, 2).join('') ?? '';
assert.doesNotMatch(details, /adding (the number|them there) is your choice|doesn['’]t mention websites/i, 'company guide: SSM name and number on websites are required, not a choice');
assert.match(details, /Sole owner or partnership[^<]*<\/th><td>[^<]*business name and registration number\. Required/i, 'company guide: the table row for registered businesses');
assert.match(details, /LLP \(PLT\)<\/th><td>Name and registration number\. Required/, 'company guide: the table row for LLPs');
assert.match(details, /company registration number\. Required/, 'company guide: the table row for companies');
assert.match(details, /you must show the business name and registration number/, 'company guide: the sentence for registered businesses');
assert.match(details, /pua-20200505-PUA140\.pdf[^<]*>rule 13\(2\)\(b\)/, 'company guide: the link to the rule');
assert.match(details, /Companies Act 2016/, 'company guide: the law for companies');

const hitPay = guides.match(/<h3>HitPay<\/h3>.*?<\/p>/)?.[0] ?? '';
assert.match(hitPay, /FPX RM2\.50 per payment/, 'payment guide: HitPay FPX fee (when it changes: check the source, then update both)');
assert.match(hitPay, /WeChat Pay 1\.5%.*Alipay 2\.7%/, 'payment guide: HitPay wallet fees');
assert.match(hitPay, /bigger payments by Malaysian card.*Above RM125, the base FPX fee is lower/, 'payment guide: who HitPay may suit');
assert.ok(/>HitPay<\/th><td>1\.2% \+ RM1<\/td><td>RM2\.50<\/td>.*1\.5% to 2\.7%.*Shopify.*0\.5%/.test(guides), 'payment guide: HitPay row in the fee table');
assert.ok(guides.includes('>HitPay</th><td>RM2.50</td><td>RM2.50</td><td>RM2.20</td><td>RM13.00</td>'), 'payment guide: HitPay worked examples');

assert.match(guides, />Billplz Basic<\/th><td>1\.8% \(MYR\)<\/td><td>RM1\.25<\/td><td>E-wallets 1\.5%/, 'payment guide: Billplz row in the fee table');
const billplz = guides.match(/<h3>Billplz<\/h3>.*?<\/p>/)?.[0] ?? '';
assert.match(billplz, /FPX.*next business day.*card payments three business days after the transaction/i, 'payment guide: Billplz payout timing');
assert.doesNotMatch(billplz, /e-wallets and DuitNow QR 1\.5%/, 'payment guide: Billplz wallet fee only');
assert.ok(guides.includes('nine gateways, with published fees from six'), 'payment guide: six providers with published rates');
assert.ok(!guides.includes('published fees from nine'), 'payment guide: nine providers compared');
for (const text of [guides, read('src/data/faq-more.ts'), read('src/pages/website-maintenance.astro')]) {
  assert.ok(!text.includes('nothing is lost') && text.includes('restore an earlier version'), 'Backup wording');
}

const tools = read('src/pages/seo-tools.astro');
assert.ok(!tools.includes('page 1 of Google right now') && /saved results.*fresh search/i.test(tools), 'keyword overview: saved and fresh results');
const demo = read('src/components/InsightDemo.astro');
assert.ok(demo.includes('58 times, someone tapped WhatsApp or Call, or sent the form.') && !demo.includes('58 of them got in touch'), 'dashboard example: recorded lead actions');
const study = read('src/pages/case-studies.astro');
assert.ok(study.includes('dateModified: revised') && study.includes('datetime={revised}'), 'case study: the page shows the day its words changed');
assert.ok(/description: .*latest\.range.*nearRange/.test(study) && !study.includes('first four days'), 'case study: each Search Console measure needs its own reporting period');
assert.ok(/posts\.filter\(.*\.date\s*<=\s*updated\)\.length/.test(study), 'case study: count only guides published by the reporting date');
assert.ok(read('public/js/demos.js').includes("['XpertRank', 'Expert SEO']"), 'XpertLab: XpertRank label');
assert.ok(read('src/components/Related.astro').includes('checks every few days'), 'related pages: XpertRank check frequency');
const trial = read('src/components/TrialBox.astro');
assert.ok(trial.includes('<i class="pkfpx">FPX</i>'), 'pass: FPX badge');
assert.ok(/:global\(html\[data-cur="USD"\]\) \.pkfpx\s*{\s*display:\s*none/.test(trial), 'pass: FPX hidden for US dollars');

for (const page of ['ai-seo-services-malaysia', 'packages', 'seo-services-malaysia', 'website-maintenance']) {
  assert.ok(/description=\{`[^`]*a month\$\{rankShort\(\)\}/.test(read(`src/pages/${page}.astro`)), page + ': the launch price in the description says who gets it');
}
for (const offer of offersLd(care)) assert.ok(offer.description.endsWith(rankNote()), offer.name + ': the launch price in the structured data says who gets it');
for (const offer of offersLd(build)) assert.ok(!offer.description.includes('XpertRank clients'), offer.name + ': a website price has no client limit');
assert.ok(read('src/pages/contact.astro').includes('XpertRank for a website we built, from ${fmt(basic, cur)} a month${rankNote()}'), 'contact: the SEO hint says who gets the launch price');
assert.ok(/rankLaunch\(\)[^\n]*rankFirst/.test(read('src/components/HeroArt.astro')), 'package picture: the launch price says who gets it');
assert.ok(guides.includes('XpertRank costs ${fmt(basic)} to ${fmt(elite)} a month${rankShort()}'), 'maintenance guide: the description says who gets the launch price');
assert.ok(!/how many people (search|look) for/i.test(tools), 'XpertForesight: searches a month are not people');
assert.ok(!/form messages and calls\b/.test(read('src/pages/website-report-dashboard.astro')), 'dashboard picture: a click on Call is not a call');
const development = read('src/pages/website-development.astro');
assert.ok(/<Base title=.*multi-page.*fmt\(build\.tiers\[0\]\).*description=.*multi-page.*fmt\(build\.tiers\[0\]\)/i.test(development), 'development page: title and description qualify the Starter price');
const combined = read('src/pages/contact.astro').split("'A website and SEO',")[1]?.split('\n')[0] ?? '';
assert.match(combined, /fmt\(starter, cur\).*upfront.*fmt\(basic, cur\).*rankNote\(\)/, 'contact: separate website and SEO amounts and eligibility');
const cards = read('src/components/Packages.astro');
assert.equal(cards.split('{refundPromise}').length - 1, 2, 'packages: reuse the refund promise in both places');
assert.equal(cards.split('{refundCoverage}').length - 1, 2, 'packages: reuse paid-plan coverage in both places');
assert.ok(cards.includes('It covers every paid XpertRank plan') && cards.includes("If none of your tracked keywords reaches Google's top 50 in your first month, we refund that month of XpertRank in full."), 'packages: refund promise on paid XpertRank plans');
assert.ok((!offerOn() || cards.includes('{offer.text}')) && !cards.includes('free months of XpertRank shown below'), 'packages: banner explains free months on SEO-only pages');
assert.ok(build.all.some(row => /Google Business Profile.*if your business qualifies/.test(row)), 'package extras: business profile eligibility');
assert.ok(/if your business qualifies.*Google Business Profile/i.test(read('src/pages/seo-services-malaysia.astro')), 'SEO services: business profile eligibility');
assert.ok(/If your business qualifies, the .*Starter, Business and Growth packages.*Google Business Profile/.test(guides), 'local SEO guide: business profile eligibility');
assert.ok(guides.includes('billed separately?</b> ${hostingHtml()}'), 'maintenance guide: use shared hosting terms');
assert.ok(read('src/fragments/home-lower.html').includes('{{hosting}} Every plan includes'), 'home FAQ: use shared hosting terms');
assert.match(hostingShort(new Date('2027-01-31T04:00:00Z')), /^ for 6 months from launch, and after that while you keep a paid XpertRank plan$/, 'short hosting terms: the free launch months come first');
assert.equal(hostingShort(new Date('2027-02-01T04:00:00Z')), ' while you keep a paid XpertRank plan', 'short hosting terms after the offer');
for (const page of ['src/data/faq-more.ts', 'src/pages/seo-services-malaysia.astro', 'src/pages/website-maintenance.astro']) assert.ok(/hostingShort(Html)?\(\)/.test(read(page)) && !read(page).includes('hosting while you keep'), page + ': the condition never stands without the free launch months');
// 2026-12-26 (GPT look at the order step): a launch price or a free hosting time never stands alone.
const picker = read('src/components/PlanPicker.astro'), landingPage = read('src/data/landing-page.ts');
assert.ok(picker.includes('hidden={!on || rankFull}>Launch price{rankShort()}. From 1 Feb 2027:'), 'order step: every XpertRank launch price says who gets it, before a plan is picked');
assert.ok(picker.includes('free high speed cloud hosting from launch`'), 'order step: the free hosting months count from launch');
assert.ok(read('src/pages/contact.astro').includes('free high speed cloud hosting${hostingShort()}'), 'contact: the hosting line uses the short hosting terms');
for (const part of landingPage.match(/first \$\{hostMonths\} months(?: from launch)?/g) ?? []) assert.ok(part.endsWith('from launch'), 'landing page: the free hosting months count from launch');
assert.ok(landingPage.includes('Counted from launch. Part of the launch offer'), 'landing page cost table: the free hosting months count from launch');
// 2026-12-31: no price or date of ours is typed on that page. RM20 and RM608 are its example of a Google Ads budget.
for (const file of ['src/data/landing-page.ts', 'src/pages/landing-page-design.astro']) {
  const typed = read(file).replace(/^\s*(?:\/\/|\/?\*).*$/gm, '').match(/(?:RM|US\$)\s?\d[\d,]*|\b\d{1,2} (?:January|February|March) 20\d\d/g) ?? [];
  assert.deepEqual(typed.filter((x) => !['RM20', 'RM608'].includes(x)), [], file + ': prices and dates come from packages.ts');
}
assert.ok(guides.includes('Prices are available in RM and US dollars') && !guides.includes('shown in RM first'), 'website price guide: both available currencies');
const instructions = read('AGENTS.md');
assert.ok(instructions.includes(`the ${rankFirst}th eligible XpertRank signup`) && instructions.includes(`first-${rankFirst} limit`), 'launch instructions: match the XpertRank signup limit');

for (const slug of ['google-business-profile-malaysia', 'local-seo-malaysia']) {
  const article = guides.split(`slug: '${slug}'`)[1]?.split("slug: '")[0] ?? '';
  assert.ok(article.includes('Give every customer the same invitation, whether their experience was good or bad.'), slug + ' review requests');
}
assert.ok(!guides.includes('when the customer is happiest'), 'local SEO guide: ask all customers');

for (const [point, oldWords, fact] of [
  ['AI search', /no extra requirements/, /Search generative AI.*Search Console/],
  ['Analytics', /Only events marked as key events/, /event or key event to use in Google Ads/],
  ['Duplicate profiles', /Close duplicate listings/, /12756178.*request a merge/],
  ['Connection details', /padlock/i, /(HTTPS[^\n]*connection details[^]*){3}/],
  ['Indexing', /Google reads each page and stores/, /may add it to its index/],
  ['Page titles', /It is the blue link/, /helps Google choose the headline/],
  ['Links', /Do not buy links\.|Buying links goes against/, /Buying links to change search rankings/],
  ['Keyword difficulty', /Keyword difficulty<\/b>: a score from 0/, /tools calculate it differently/],
  ['Landing pages', /"(?:choose a landing page|be clear about|make it easy to contact you|keep it quick)|mobile device,"/, /6238826/],
]) {
  assert.ok(!oldWords.test(guides) && fact.test(guides), point);
}
