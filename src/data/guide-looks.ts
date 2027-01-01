// DRAFT, not live (guide looks A, B and C, 28 Dec 2026). Extra, optional lines per guide for the three draft looks in src/pages/looks/.
// Nothing here changes the live guides. Every word below is taken from the guide's own text in src/data/blog.ts:
// no new number, fact or claim. When a look is chosen, these fields move into the Post type in blog.ts.
export interface GuideExtra {
  /** A shorter page title (H1), so it fits 2 lines on a computer and 3 on a phone. */
  h1?: string;
  /** 4 or 5 short labels for the header art: the topics the guide covers, in the words of its own summary (`card`). */
  chips?: string[];
  /** Big numbers the guide already contains. `n` is the number, `t` the guide's own sentence about it, `id` the part it comes from. */
  facts?: { n: string; t: string; id: string }[];
  /** Topics for a long table, by part id: how many rows each topic holds, a short name, and a large figure the rows themselves contain. */
  groups?: Record<string, Group[]>;
  /** Small drawings inside the article, by part id (drawn in src/components/looks/GuideSpot.astro). */
  spots?: Record<string, string>;
}

import type { Group } from '../lib/guide-blocks';

export const guideExtra: Record<string, GuideExtra> = {
  'law-firm-seo-malaysia': {
    h1: 'Law firm SEO in Malaysia, within the publicity rules',
    chips: ['Publicity Rules 2025', 'Sober wording', 'Practice pages', 'Lawyer profiles', 'A checklist'],
    facts: [
      // "They came into operation on 1 January 2026" (part: which-rules)
      { n: '1 January 2026', t: 'The Legal Profession (Publicity) Rules 2025 came into operation.', id: 'which-rules' },
      // short answer: "reporting the website address within 1 month"; Ruling 17.04 row: "within 1 month of the site going online"
      { n: '1 month', t: 'To tell the Bar Council the website address, from the day the site goes online.', id: 'website-rulings' },
    ],
    // The 16 rulings of the table in part 3, in the table's own order, under four short topic names (the names are new labels: to be checked
    // with the content owner). "1 month" is in the row of Ruling 17.04, "12 months" in the row of Ruling 17.10(a).
    groups: {
      'website-rulings': [
        { rows: 2, n: '1 month', t: 'The website address' },
        { rows: 5, t: 'On the pages' },
        { rows: 3, t: 'What stays out' },
        { rows: 6, n: '12 months', t: 'Records, payments and other duties' },
      ],
    },
    spots: { 'words-to-avoid': 'law-words', 'practice-pages': 'law-page', 'lawyer-profiles': 'law-profile', checklist: 'law-check' },
  },
  'ecommerce-seo-malaysia': {
    h1: 'Ecommerce SEO in Malaysia: get your shop found',
    chips: ['Category pages', 'Product pages', 'Colours and sizes', 'Price and stock', 'Free listings'],
    facts: [
      // part pictures: "Google's targets are: the main content appears within 2.5 seconds"
      { n: '2.5 seconds', t: "Google's target for the main content of a page to appear.", id: 'pictures' },
      // part first-month, weeks 1 and 3: "your 20 main products", "Write your own text for the 20 main products."
      { n: '20 products', t: 'The main products to write your own text for in the first month.', id: 'first-month' },
    ],
    spots: { 'what-is-different': 'shop-alike', 'price-stock-delivery': 'shop-price', pictures: 'shop-pictures' },
  },
  'seo-competitor-analysis': {
    // the first part's name ("What is SEO competitor analysis", 31 letters) took two lines on look C's plate: the label keeps the heading's own two words
    chips: ['Competitor analysis', 'Find real competitors', 'Keyword gap', 'Best pages', 'Backlinks'],
  },
  'website-design-kuala-lumpur-selangor': {
    // the title stays as it is: it already fits
    chips: ['What you get', 'Prices', 'Websites we built', 'How it works', 'A checklist'],
  },
  'local-seo-malaysia': {
    h1: 'Local SEO in Malaysia: be found in your area',
    chips: ['Your area', 'Google profile', 'Same details', 'Reviews', 'Do it or hire'],
  },
  'restaurant-website-malaysia': {
    h1: 'Restaurant website design in Malaysia',
    chips: ['Menu as text', 'Opening hours', 'Table bookings', 'Halal wording', 'Example layouts'],
  },
  'website-design-for-service-businesses': {
    h1: 'Website design for service businesses in Malaysia',
    chips: ['Service pages', 'Your areas', 'A "from" price', 'Quote form', 'Licences'],
  },
  'google-ads-price-malaysia': {
    h1: 'Google Ads price in Malaysia: how to set a budget',
    chips: ['Daily budget', 'Monthly limit', 'Price of a click', 'Three bills', 'Example budget'],
  },
  'business-email-malaysia': {
    h1: 'Email hosting in Malaysia: costs and setup',
    chips: ['Forwarding', 'Real mailbox', 'Costs', 'Setup steps', 'Moving mail'],
  },
  'ecommerce-platforms-malaysia': {
    h1: 'E-commerce platforms in Malaysia',
    chips: ['Shopee', 'TikTok Shop', 'Lazada', 'Your own website', 'Fees compared'],
  },
  'wordpress-web-design-malaysia': {
    h1: 'WordPress web design in Malaysia: is it for you?',
    chips: ['WordPress', 'Custom website', '.org or .com', 'Upkeep', 'Moving away'],
  },
  'payment-gateway-malaysia': { h1: 'Payment gateways in Malaysia: fees and how to choose' },
  'ecommerce-website-malaysia': { h1: 'Ecommerce website design in Malaysia: the costs' },
};

/** A short name for a part of a guide, made from its id: "may-and-may-not" becomes "May and may not". Used in the jump menus. */
const fixed: Record<string, string> = { 'google-business-profile': 'Google Business Profile', questions: 'Questions', 'price-stock-delivery': 'Price, stock and delivery', 'my-or-com-my': '.my or .com.my', 'on-page-seo': 'On-page SEO', 'whats-included': "What's included", 'stuck-suspended-moved': 'Stuck, suspended, moved',
  'diy-or-hire': 'Do it or hire', 'before-you-start': 'What the website should do', 'find-you': 'Finding you and parking', 'one-or-five': 'One page or five', markup: 'Markup for Google',
  'what-google-ads-cost': 'What Google Ads cost', 'daily-budget-monthly-limit': 'Daily budget, monthly limit', 'what-moves-click-price': 'What moves the click price', 'keyword-planner-estimates': 'Keyword Planner estimates',
  'who-holds-account': 'Who holds the account', ssm: 'Registering with SSM', 'e-invoice': 'e-Invoice', 'org-or-com': '.org or .com',
  // for the Johor Bahru guide, when it comes back
  'based-in-johor': 'Do you need a local designer', 'google-two-countries': 'Google in two countries' };
/** Names and short forms keep their own capitals in a part's short name: "Local SEO", not "Local seo". */
const proper: Record<string, string> = { seo: 'SEO', ai: 'AI', geo: 'GEO', qr: 'QR', google: 'Google', whatsapp: 'WhatsApp', wordpress: 'WordPress', stripe: 'Stripe', malaysia: 'Malaysia', malaysian: 'Malaysian', kuala: 'Kuala', lumpur: 'Lumpur', xpertrank: 'XpertRank', xpertforesight: 'XpertForesight' };
export const partName = (id: string) => fixed[id] || id.split('-').map((w) => proper[w] || w).join(' ').replace(/^[a-z]/, (c) => c.toUpperCase());

/** The guides whose OWN header scene is drawn (src/components/looks/GuideScene.astro); every other guide shows its card picture as a stand-in. */
export const ownScenes: string[] = ['lawfirm', 'shopseo', 'both', 'freelance', 'walink', 'company', 'builder', 'redesign', 'leads', 'planner', 'examples', 'hacked', 'price', 'results', 'ai', 'care', 'choose', 'domain', 'profile', 'shop', 'keywords', 'rivals', 'payments', 'cloud', 'local', 'city', 'packages', 'restaurant', 'service', 'adclick', 'email', 'signpost', 'plugin', 'bridge'];

import { posts, type Post } from './blog';
import { guideParts } from '../lib/guide-blocks';

/** Everything a look needs from one guide: the title in two halves, the header labels, the big numbers, the parts and three more guides.
    `wide` (looks A and B): the text between the cards and tables is grouped, so it can use the whole width (src/lib/guide-blocks.ts). */
export function lookOf(post: Post, wide = false) {
  const x = guideExtra[post.slug] || {};
  const h1 = x.h1 || post.h1;
  // "Law firm SEO in Malaysia, | within the publicity rules": the second half takes the brand colour, as on the other pages
  const cut = /^(.{12,}?[,:])\s+(.{8,})$/.exec(h1);
  const parts = guideParts(post, partName, x.groups, wide);
  const picked = (post.related || []).map((s) => posts.find((p) => p.slug === s)).filter((p): p is Post => !!p);
  const others = picked.length === 3 ? picked : posts.filter((p) => p.slug !== post.slug).slice(0, 3);
  const [lead, rest] = leadOf(post.short);
  return {
    h1, h1a: cut ? cut[1] : h1, h1b: cut ? cut[2] : '',
    /** the short answer in two parts: what stands large on the first screen, and the rest right under it (every word, same order) */
    lead, rest, leadLong: lead.replace(/<[^>]+>/g, '').length > 230,
    chips: x.chips || parts.slice(0, 5).map((p) => p.name),
    facts: x.facts || [],
    spots: x.spots || {},
    /** one count everywhere: the parts of the guide, the questions being the last one */
    total: parts.length + 1,
    parts, others,
    /** the search this guide answers, in the words of its address */
    query: post.slug.replace(/-/g, ' '),
    jump: [...parts.map((p) => ({ id: p.id, n: p.n, name: p.name })), { id: 'questions', n: String(parts.length + 1).padStart(2, '0'), name: 'Questions' }],
  };
}

/** The short answer cut after its first sentence, so the first screen shows a short block and the rest follows in calmer type.
    The cut is made only between two sentences and outside any tag; a very short first sentence takes the next one with it.
    Both parts together are the whole answer: no word is added, dropped or moved. */
export function leadOf(html: string): [string, string] {
  const plain = (x: string) => x.replace(/<[^>]+>/g, '').length;
  let inTag = false, first = -1;
  for (let i = 0; i < html.length; i++) {
    const c = html[i];
    if (c === '<') inTag = true; else if (c === '>') inTag = false;
    if (inTag || !/[.?!]/.test(c)) continue;
    // a sentence ends here only if closing tags, then a space, then a capital, a figure or a quote follow
    const m = /^((?:<\/[a-z]+>)*)\s+(?:<[a-z][^>]*>)*[A-Z0-9"]/.exec(html.slice(i + 1));
    if (!m) continue;
    const at = i + 1 + m[1].length;
    if (first < 0) first = at;
    const len = plain(html.slice(0, at));
    if (len < 90) continue;
    const cut = len > 300 ? first : at;
    return [html.slice(0, cut).trim(), html.slice(cut).trim()];
  }
  return [html.trim(), ''];
}

// A heading never ends on one lone word: its last two words stay together on a line (the words themselves are untouched).
export function tie(h: string): [string, string] {
  const t = h.trimEnd(), i = t.lastIndexOf(' '), j = i > 0 ? t.lastIndexOf(' ', i - 1) : -1;
  if (j < 0 || t.length - j - 1 > 24) return [t, ''];
  return [t.slice(0, j + 1), t.slice(j + 1)];
}
