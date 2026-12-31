// The words of /landing-page-design/ (2026-12-31), apart from the page, so the page can get another look without a second copy of its text.
// Suhen's answers of 25 Dec 2026 are in them (business/plans/draft-landing-page-design-2026-12-24.md).
// RULES:
// - Every price, date, page count and hosting line comes from packages.ts. Never type one here.
// - What ends with the launch offer goes through px() (prices) or offerHtml(now, after) (words; "after" is plain text, without a price).
//   Base.astro then changes them at midnight, Malaysia time, on every page of the site, also on a page that stays open or was not rebuilt.
//   A whole element that only the offer has carries data-pk-offer. A build after the offer has only the words for after it.
// - Google Ads: we set up the client's ACCOUNT. The client makes the campaign and pays Google. Never say we make, run or manage a
//   campaign (check-site.mjs fails on it).
import { pageFaq } from '../lib/faq';
import { build, landing, landingApart, care, px, fmt, offer, offerOn, offerCutoff, offerHtml, usualFrom, rankLaunch, rankFirst, rankRenewHtml, hostMonths, roundsOf, offersLd } from './packages';
import { site, areaLd } from '../config';
import { updated } from './updated';
import pictures from './pictures.json';

export const path = '/landing-page-design/';
export const order = '/packages/?plan=build:landing#plan';
const [starter, business] = build.tiers, basic = care.tiers[0], on = offerOn();
type T = typeof starter;
export const P = px(landing);
export const rankP = px(basic);
export const upd = updated[path];
export const plain = (s: string) => s.replace(/<[^>]+>/g, '');
const pagesOf = (t: T) => t.short.match(/up to (\d+)/i)?.[1];
const postsOf = (t: T) => t.short.match(/(\d+) blog posts/)?.[1];
const freeOf = (t: T) => t.free?.match(/^\d+ months?/)?.[0] ?? '';
const rounds = roundsOf(landing);

// Google's own help pages, opened and read on 25 December 2026. Quote only their own words.
export const g = {
  account: 'https://support.google.com/google-ads/answer/6366720?hl=en',
  count: 'https://support.google.com/google-ads/answer/6331304?hl=en',
  form: 'https://support.google.com/google-ads/answer/16560108?hl=en',
  domain: 'https://support.google.com/google-ads/answer/14086?hl=en',
  budget: 'https://support.google.com/google-ads/answer/1704424?hl=en',
  tax: 'https://support.google.com/google-ads/answer/2375370?hl=en',
  rank: 'https://developers.google.com/search/docs/fundamentals/do-i-need-seo',
};

const includes = `1 page with the words written for you, one way for customers to contact you, ${rounds} round of changes, the setup of your Google Ads account and 7 days of fixes after launch`;
// What is not in the price. Hosting is in it for the launch offer's months only, and not at all after the offer (fresh review, 2026-12-25).
const alsoSeparate = offerHtml(landingApart(), landingApart(new Date(offerCutoff)));
/** The small line under the price while the launch offer runs, '' after it. Its element carries data-pk-offer. */
export const launchLine = on ? `Launch price until ${offer.endsText}` : '';
/** "Not refunded" stands above the first order button and in the order card (check-fluid.mjs checks both). */
export const payNote = 'You pay in full when you order. <span>It is not refunded.</span>';
/** The short answer at the top, in three parts: what it is, what it costs and includes, what is separate. */
export const a1 = 'Landing page design means planning and building one web page around one offer and one action, such as asking for a quote.';
export const a2a = `At SEOXpert, the XpertForge Landing page costs ${P}, paid once. It includes ${includes}.`;
export const a2b = `The ads, ${alsoSeparate} are separate. We agree the launch date after you pay, before we start building, so ask us first if you need the page by a certain date.`;

export const pf = pageFaq(['Is landing page design the same as a landing page template?', 'Can a landing page take bookings or online payments?', 'Can I turn a landing page into a full website later?', 'Can I change text or photos after launch?', 'Which areas do you work in?']);

/** Title, description, share picture and structured data: hand them all to <Base>. The breadcrumb and the page's own address are in them. */
export const search = {
  title: 'Landing Page Design in Malaysia: What You Get and Pay For',
  description: `Landing page design in Malaysia for ${fmt(landing)}, paid once: 1 page, your Google Ads account set up and 7 days of fixes. See what is not included and when a website fits better.`,
  path, crumb: 'Landing page design', image: `/img/${pictures['landing-page-design'].file}.jpg`,
  extraLd: [{ '@type': 'Service', name: 'Landing page design', serviceType: 'Landing page design', provider: { '@id': `${site.url}/#org` }, url: `${site.url}${path}`, areaServed: areaLd,
    description: `Landing page design in Malaysia: ${includes}. The ad campaign, the ads, ${plain(alsoSeparate)} are separate.`,
    offers: { ...offersLd(build).find((o) => o.name === landing.name), description: includes, url: `${site.url}${path}` } }, pf.ld],
};

/** The questions above the parts, the same in every look. */
export const heads = {
  get: 'What do you get with our landing page design service?',
  cost: 'How much does landing page design cost?',
  how: 'How does landing page building work with us?',
  send: 'What should you send us before we start?',
  enough: 'When is one page the wrong choice?',
  quotes: 'How do you compare two landing page quotes?',
  seo: 'Can we help you with SEO after launch?',
  questions: 'Landing page design questions, answered',
};

// "What do you get": a small picture, the bold words and the sentence after them.
export const gets: { d: string; b: string; t: string; wide?: boolean }[] = [
  { d: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5', b: '1 page', t: 'designed for you' },
  { d: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4', b: 'The words', t: 'We write them from the facts you send us, and you approve them' },
  { d: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12ZM9 11h6M9 14h4', b: 'One way to contact you', t: 'a WhatsApp button or a short form' },
  { d: 'M4 12a8 8 0 0 1 13.7-5.7L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 0 1-13.700 5.700L4 15.500M4 20v-4.500h4.500', b: `${rounds} round of changes`, t: 'on the first draft' },
  { d: 'M4 10v4h3l6 4V6l-6 4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11', b: 'Google Ads account setup', t: `We set up your Google Ads account. You make the campaign, and you pay Google for the ads. You open the account with your own Google account and enter your own payment details, because Google <a href="${g.account}">asks for them when an account is opened</a>. It may also ask for a small prepayment, which goes towards your ads. Google says it is <a href="${g.account}">"fully refundable if you request a refund or close your account"</a>.`, wide: true },
  { d: 'M4 20V10M10 20V4M16 20v-7M22 20H2', b: 'Counting the one action', t: `Google Ads shows how often people <a href="${g.count}">press your WhatsApp button</a> or <a href="${g.form}">send your form</a> after they click your ad. For WhatsApp it counts the press, not whether the message was sent` },
  { d: 'M15 5.500a4.200 4.200 0 0 0-5.300 5.300L4 16.500 7.500 20l5.700-5.700a4.200 4.200 0 0 0 5.300-5.300l-2.800 2.800-2.500-2.500z', b: '7 days of fixes', t: 'after launch' },
];
/** After "RM599, paid once." in the cost part. */
export const costLead = `Landing page design and development are covered by that one price.${offerHtml(` It is a launch price until ${offer.endsText}. From ${usualFrom} it is ${px(landing, 'new')}.`)} We charge no monthly fee for the page. ${offerHtml(`Hosting is free for the first ${hostMonths} months from launch. Below the table you can read what happens after that.`, 'Hosting is separate: see the table.')}`;
const yes = '<span class="la-mark la-yes">Yes</span>', no = '<span class="la-mark la-no">No</span>';
// After the offer this mark says "No" and looks like it (.la-part without data-after, in the page's styles).
const hosted = on ? `<span class="la-mark la-part" data-pk-offer data-after="No">First ${hostMonths} months</span>` : no;
/** The cost table: what it is, whether it is in the price, what to know. */
export const costs: [string, string, string][] = [
  [`1 page with the words, a WhatsApp button or short form, and ${rounds} round of changes`, yes, 'Paid once'],
  ['Setup of your Google Ads account, with counting for the one action', yes, 'The account only, not a campaign'],
  ['7 days of fixes', yes, 'Counted from launch'],
  ['Hosting (where the page lives online)', hosted, offerHtml(`Counted from launch. Part of the launch offer, for orders by ${offer.endsText}`, 'Free while you keep a paid XpertRank plan')],
  ['Domain name (your web address)', no, 'You pay for it and its renewals, and it is registered in your name'],
  ['The ad campaign and the ads', no, 'You make the campaign, choose the daily budget and pay Google'],
  ['XpertRank, our monthly SEO service', no, 'Optional'],
];
const move = 'while you keep a paid XpertRank plan. Without one, we hand the page over and guide you through the move to the hosting of your choice, at your own cost.';
/** Under the table: hosting after the free months. */
export const hostLater = offerHtml(`After the ${hostMonths} months, hosting stays free ${move}`, `Hosting is free ${move}`);
export const steps: [string, string][] = [
  ['Not sure? Ask us first.', 'Tell us what you want to promote and when. If one page is not the right fit, it is better to find out now. If you are sure, you can order straight away.'],
  ['You order and pay.', 'You pay the full price now. If you need the page by a certain date, ask us about that date before you order. We email you within one working day after your payment is confirmed.'],
  ['We agree the plan.', 'In a short call or a simple form, you give us your details and the facts for the words. For Google Ads, you open the account with your own Google account, enter your payment details and give us access, so we can set up the account and the counting. You stay the owner. We agree the launch date with you before we start building.'],
  ['You check the first draft.', `We write the words, design the page by hand and show you a draft. Open it on your own phone and read it as a customer would. You have ${rounds} round of changes, so send us all your points together. You approve the words before the page goes live.`],
  ['We launch.', 'Your page goes live, and we finish setting up your Google Ads account, so it counts presses on your WhatsApp button or sent forms. You make the campaign in it when you are ready.'],
  ['We fix.', 'You have 7 days after launch to tell us what needs fixing. Send yourself a test enquiry on the first day.'],
];
export const send: [string, string][] = [
  ['The offer:', 'what you are selling, and what is included'],
  ['The price,', 'or how you work out a quote'],
  ['The customer:', 'who it is for and which areas you serve'],
  ['The one action you want:', 'a WhatsApp message or a short form'],
  ['Real proof you may use:', 'customer reviews, photos of your work or your registration number'],
  ['Your logo and photos.', 'No photos yet? We can use good stock photos.'],
  ['Dates:', 'when you want to start your ads and when the offer ends'],
];
export const brief: [string, string][] = [
  ['Offer:', 'mattress cleaning at home.'],
  ['Price:', 'by mattress size.'],
  ['Customer:', 'families in Petaling Jaya and nearby parts of Selangor.'],
  ['Action:', 'send a WhatsApp message with the number of mattresses.'],
  ['Proof:', 'six photos of our own jobs and our Google reviews.'],
  ['Dates:', 'we start our ads on the first Monday of next month.'],
];
export const fits: [string, string, string, boolean?][] = [
  ['One offer, one action, one campaign', 'Landing page', P, true],
  [`Up to ${pagesOf(starter)} pages, such as services, about and contact, with ${postsOf(starter)} blog posts`, starter.name, px(starter)],
  [`A page for each service, up to ${pagesOf(business)} pages, with ${postsOf(business)} blog posts`, business.name, px(business)],
  ['An online shop, bookings or a login area', 'Priced on what you need', '<a href="/contact/">Ask us</a>'],
];
export const asks: [string, string][] = [
  ['Who writes the words?', 'Writing takes time. If it is left to you, the quote may be lower but the work is yours'],
  ['How many rounds of changes are included?', 'Each extra round is more work'],
  ['What does "Google Ads setup" cover?', 'It can mean only the account, or the campaign too. With us it is the account and counting your one action: you make the campaign, and Google charges you for the ads'],
  ['Is there a yearly fee?', 'A low first price can come with a yearly bill for hosting or the domain'],
  ['Whose name is on the domain?', 'If it is not yours, moving later can be difficult'],
  ['What happens after launch?', 'Check how many days of fixes you get, and what a change costs later'],
];
/** Under the comparison with a website. */
export const moreInSites = `We write the words in all three. Starter and Business also include keyword research (finding the words customers type into Google), search setup on every page and more rounds of changes: ${roundsOf(starter)} with Starter and ${roundsOf(business)} with Business.`;
export const freeMonths = offerHtml(`For orders by ${offer.endsText}, Starter comes with ${freeOf(starter)} of XpertRank Basic free and Business with ${freeOf(business)}. The landing page has no free XpertRank months. `);
/** After the price of XpertRank Basic, while its launch price runs. */
export const rankLaunchNote = rankLaunch() ? offerHtml(` That is a launch price for our first ${rankFirst} XpertRank clients. After those ${rankFirst} clients, or from ${usualFrom} if that comes first, it is ${px(basic, 'new')} a month.`) + rankRenewHtml() : '';
