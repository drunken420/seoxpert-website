// One place for the facts the whole site uses.
export const site = {
  name: 'SEOXpert',
  url: 'https://seoxpert.my',
  tagline: 'Websites built to rank on Google and AI',
  // Organization JSON-LD and llms.txt intro. The company line was added on 2026-12-08 (Suhen: we grow from current data, adapt to a
  // fast-changing industry, use cutting-edge technology). Home's meta description is pinned in index.astro, so this may be longer than 170.
  description:
    'SEOXpert is a website development company in Malaysia with web design built in. Websites guided by our own AI SEO advisor, optimised for Google and AI search. We grow based on current data, constantly adapting to a fast-changing industry and using cutting-edge technology.',
  // Where we work, shown in the footer, the Questions page and the structured data (Suhen, 2026-11-11).
  country: 'Malaysia',
  areas: ['Kuala Lumpur', 'Selangor', 'Petaling Jaya'],
  // Company WhatsApp and phone (Suhen, 2026-12-05). WhatsApp uses digits only; an empty value hides its links.
  whatsapp: '601124242982',
  phone: { display: '+60 11-2424 2982', tel: '+601124242982' },
  // Contact email address (forwarded to Suhen's inbox with Cloudflare Email Routing).
  email: 'contact@seoxpert.my',
  // Google tag ID from Google Analytics (G-XXXXXXXXXX or GTM-XXXXXXXX). Empty = no analytics is loaded at all.
  // G-V9EXTT9LSP is the SEOXpert website stream (Suhen, 2026-11-13; replaced the Tag Manager code GTM-WFQMRQWL).
  ga4: 'G-V9EXTT9LSP',
  // Google Search Console check code (only needed if we verify with a tag instead of through the domain).
  googleVerify: '',
  // Cloudflare Turnstile site key (public) for the spam check on the contact form. Empty = no check box.
  // Its secret goes in the Cloudflare Pages settings as TURNSTILE_SECRET_KEY, never here.
  turnstileSiteKey: '0x4AAAAAAGFRvnOfNJla2jc5', // public key of the Turnstile widget "seoxpert.my contact form" (made 2026-11-17); its secret lives only in Cloudflare Pages (TURNSTILE_SECRET_KEY)
  // Online payments with Stripe (Suhen 2026-11-16). false = no pay buttons in the pages at all. true = the buttons are in
  // the pages but stay hidden until /api/checkout says ready: a live key (sk_live_) on seoxpert.my, a test key on previews.
  payments: true,
};
/** "Kuala Lumpur, Selangor, Petaling Jaya, across Malaysia and around the world" (we work remotely; Suhen 2026-11-12) */
export const areaText = `${site.areas.join(', ')}, across ${site.country} and around the world`;
export const areaLd = [{ '@type': 'Country', name: site.country }, ...site.areas.map((name) => ({ '@type': 'AdministrativeArea', name }))];
export const whatsappLink = site.whatsapp ? `https://wa.me/${site.whatsapp}` : '/contact/';
/** The one honest line wherever we explain the AI ranking file: Google Search does not use such files (Google's AI optimization guide,
 *  developers.google.com/search/docs/fundamentals/ai-optimization-guide, updated 2026-12-02). Only where it is explained, not on every mention. */
export const aiFileNote = 'Google says its search does not use AI text files like this one, so it is only for AI tools that do read them, not a way to rank higher on Google.';
/** Words for the main contact button and for lists of ways to reach us. */
export const talkLabel = site.whatsapp ? 'WhatsApp us' : 'Contact us';
export const ways = site.whatsapp ? 'WhatsApp, email or chat' : 'Email or chat';
export const phoneLink = `tel:${site.phone.tel}`;
export const emailLink = site.email ? `mailto:${site.email}` : '';
