// Where people buy XpertInsight and XpertForesight on their own.
//
// ONE SWITCH (2026-12-24): BuySERP is paused and its website does not answer, so every standalone tool link, the words
// beside it, the chat rules, the chat link rule and the AI ranking file point to our own sign-up pages.
//   buyserpOn = false : our own sign-up pages.
//   buyserpOn = true  : BuySERP again, in the exact wording of 10 Dec 2026, when Suhen restarts it.
// To switch back, set the flag to true. Set the affected dates in src/data/updated.ts and the guide in src/data/blog.ts
// to the go-live day, then run the tests and follow the usual review and release process.
//
// Who reads this file: FsPlans, Packages and Suite, the pages, faq-more.ts, blog.ts, the home page (the {{tools:outside}}
// marker in home-lower.html, filled by fillTools below), src/lib/chat-ai.js (chat rules and facts), src/pages/llms.txt.ts
// (AI ranking file), src/pages/chat.json.ts (the outside links the chat script public/js/ui.js may show) and the tests
// (scripts/tool-links.mjs, check-site.mjs, check-fluid.mjs, chat-eval.mjs).
// Rules the tests keep (scripts/tool-links.mjs): the BuySERP address is written in this file only, and while the switch is
// off no page, llms.txt, chat.json or chat rule may say BuySERP at all.
// A new sentence about buying the tools: add it to `shop` below with both wordings, never type an address on a page.
// No prices here: standalone plan prices stay off this website in both positions (Suhen 2026-12-10).
import { foresight } from './packages.ts';

export const buyserpOn: boolean = false;

export const BUYSERP = 'https://buyserp.com';
/** XpertInsight on its own: sign-up and checkout. The short address (Suhen 2026-12-15), never the /join/insight/ path. */
export const insightJoin = 'https://insight.seoxpert.my/join';
/** XpertForesight sign-up and checkout: the one in packages.ts. */
const F = foresight.join, I = insightJoin;
/** The first value while BuySERP is off (our own sign-up pages), the second when it is on. */
function pick<T>(own: T, buyserp: T): T { return buyserpOn ? buyserp : own; }
const a = (href: string, text: string) => `<a href="${href}">${text}</a>`;
const days = foresight.days;
const outsideStart = `Have a website we didn't build? We can ${a('/website-design/', 'rebuild it with XpertForge')}, then grow it with XpertRank. Or use our SEO tools yourself: `;
const outsideStartPlain = "Have a website we didn't build? We can rebuild it with XpertForge, then grow it with XpertRank. Or use our SEO tools yourself: ";
const twoLinks = `sign up for ${a(I, 'XpertInsight')} or ${a(F, 'XpertForesight')}`;
const twoPlain = `sign up for XpertInsight (${I}) or XpertForesight (${F})`;

export const shop = {
  on: buyserpOn,
  /** The outside links the chat may show (ui.js reads them from /chat.json and shows no other). The chat facts must hold each one. */
  links: pick([I, F], [BUYSERP]),
  /** For test messages: where standalone plan prices belong. */
  pricesOn: pick('the sign-up pages', 'BuySERP'),

  // ---- XpertForesight page (/seo-tools/) and its plan cards (FsPlans.astro)
  plan: {
    /** One plan's own sign-up address; `id` is basic, plus, pro or elite. It holds no bill or cur: the sign-up page remembers
        both, so packages.js adds bill=month or year only after a press on the monthly / yearly switch of the same page, and
        cur=RM or USD only once the visitor has chosen a currency on our site. The sign-up page ignores plan until it can open one card, so no text here may promise that.
        Never add go=1: a sign-up page that knows it opens the payment page at once. */
    href: (id: string) => pick(`${F}?plan=${id}#plans`, BUYSERP),
    label: (name: string) => pick(`Choose ${name}`, `See ${name} on BuySERP`),
  },
  /** The trial button: the same words in both positions. */
  trial: { href: pick(`${F}#trial`, BUYSERP) },
  /** The top button of /seo-tools/. */
  hero: { href: pick(`${F}#trial`, BUYSERP), label: pick(`Start the ${days}-day trial`, 'See XpertForesight on BuySERP') },
  /** "Choose on the <this>, monthly or yearly." */
  signup: { href: pick(F, BUYSERP), label: pick('XpertForesight sign-up page', 'BuySERP website') },
  /** The last sentence of the /seo-tools/ description. */
  descEnd: pick(`Sold on its own, with a ${days}-day trial.`, 'Available separately on BuySERP.'),

  // ---- Suite.astro: no XpertInsight buy button there, in either position
  /** The XpertForesight card's link: the first one that is not the page it sits on. */
  suiteGo: pick<[string, string][]>([['/seo-tools/', 'See the SEO tools'], [`${F}#trial`, `Start the ${days}-day trial`]], [[BUYSERP, 'See the tools on BuySERP']]),
  suiteFoot: pick('XpertInsight and XpertForesight are available separately.', 'XpertInsight and XpertForesight are available separately on BuySERP.'),

  // ---- The answer for a website we didn't build (Suhen 2026-12-10: "Rebuild + the tools"), the same words everywhere
  outside: outsideStart + pick(`${twoLinks}.`, `${a(BUYSERP, 'XpertInsight and XpertForesight on BuySERP')}.`),
  /** The same answer without links, for the chat facts and the AI ranking file. */
  outsideChat: outsideStartPlain + pick(`${twoPlain}.`, `XpertInsight and XpertForesight on BuySERP. BuySERP: ${BUYSERP}.`),
  outsideLlms: outsideStartPlain + pick(`${twoPlain}.`, `XpertInsight and XpertForesight on BuySERP. ${BUYSERP}`),
  /** The maintenance cost guide (blog.ts). */
  keepSite: 'To keep your website and do your own SEO, ' + pick(`${twoLinks}.`, `get ${a(BUYSERP, 'XpertInsight and XpertForesight on BuySERP')}.`),
  /** /packages/, the XpertForesight section. */
  ownSeo: 'For your own SEO, ' + pick(`${twoLinks}.`, `get XpertInsight or XpertForesight on ${a(BUYSERP, 'BuySERP')}.`),

  // ---- Single answers and lines
  /** FAQ "Does XpertInsight cost extra?" */
  insightExtra: 'No. XpertInsight is included with every XpertRank plan and is available separately on ' + pick(`the ${a(I, 'XpertInsight sign-up page')}.`, 'BuySERP.'),
  /** FAQ "How much does XpertForesight cost?", the first sentence. */
  foresightCost: pick(`See the plans and prices on the ${a(F, 'XpertForesight sign-up page')}.`, `See the standalone plans and prices on ${a(BUYSERP, 'BuySERP')}.`),
  /** /website-report-dashboard/ */
  insightAlone: 'You can also get XpertInsight on its own on ' + pick(`the ${a(I, 'XpertInsight sign-up page')}.`, `${a(BUYSERP, 'BuySERP')}.`),
  /** /website-maintenance/, the "a website built elsewhere" column of the comparison table. */
  cmp: {
    insight: pick(a(I, 'Available separately'), a(BUYSERP, 'Available separately on BuySERP')),
    foresight: pick(a(F, 'Available separately'), 'Available separately on BuySERP'),
    start: pick(`Sign up for ${a(I, 'XpertInsight')} or ${a(F, 'XpertForesight')}`, a(BUYSERP, 'Explore the tools')),
  },
  /** /terms/: "XpertForesight: our own SEO research tool, <this>." and the sentence after "XpertInsight comes free with every XpertRank plan." */
  terms: { foresight: pick('sold on its own', 'available on BuySERP'), insight: pick('', ` You can also find it on ${a(BUYSERP, 'BuySERP')}.`) },

  // ---- Chat rules and facts (src/lib/chat-ai.js)
  chat: {
    foresightWhere: pick(`available separately at ${F}`, 'available separately on BuySERP'),
    sendBuyers: pick(`Send buyers to the XpertForesight sign-up page (${F}) for current standalone plans and prices.`, 'Send buyers to buyserp.com for current standalone plans and prices.'),
    insightName: pick('also available separately on the XpertInsight sign-up page, with a 14-day dashboard pass', 'also available separately on BuySERP, with a 14-day dashboard pass'),
    foresightName: pick('direct buyers to the XpertForesight sign-up page for tool prices', 'direct buyers to BuySERP for tool prices'),
    outsideTools: pick('the XpertInsight and XpertForesight tools on their own sign-up pages', 'the XpertInsight and XpertForesight tools on BuySERP'),
    linksTitle: pick('LINKS (use these site paths and the two tool sign-up links)', 'LINKS (use these site paths and the BuySERP tools link)'),
    toolLinks: pick(`For standalone tools use [XpertInsight sign-up](${I}) and [XpertForesight sign-up](${F}).`, `For standalone tools use [BuySERP](${BUYSERP}).`),
  },

  // ---- AI ranking file (src/pages/llms.txt.ts)
  llms: {
    both: pick(`XpertInsight and XpertForesight are available separately: XpertInsight at ${I}, XpertForesight at ${F}.`, `XpertInsight and XpertForesight are available separately on BuySERP (${BUYSERP}).`),
    insight: pick(`Also sold separately at ${I}.`, 'Also sold separately on BuySERP.'),
    foresight: pick(`Sign up at ${F}.`, `Standalone tools: ${BUYSERP}.`),
  },
};

/** Fills the {{tools:outside}} marker in hand-written HTML (the home page FAQ), the way fillPrices fills prices. */
export const fillTools = (html: string) => html.replace(/\{\{tools:outside\}\}/g, shop.outside);
