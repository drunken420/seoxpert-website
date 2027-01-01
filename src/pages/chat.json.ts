// The chat helper's questions and answers, fetched by public/js/ui.js only when someone opens the chat,
// so pages stay light. Same source as the Questions page: src/lib/faq.ts.
import { offer, offerHtml, offerOn, usualFrom } from '../data/packages';
import { faqs, topics } from '../lib/faq';
import { site, whatsappLink, phoneLink, emailLink } from '../config';
import { shop } from '../data/tool-shop';

export function GET() {
  const data = {
    // The only outside links the chat may show as links (public/js/ui.js: an exact match of one of these, nothing else).
    links: shop.links,
    whatsapp: site.whatsapp ? whatsappLink : '',
    email: emailLink,
    phone: { display: site.phone.display, href: phoneLink },
    topics,
    until: offerOn() ? offer.endsText : '', // the last day of the launch prices and the first day of the later ones: a typed question gets both
    from: offerOn() ? usualFrom : '',
    faqs: faqs.map((f) => ({ q: f.q, a: f.until ? offerHtml(f.html, 'The launch offer has ended.') : f.html, t: f.text, ready: f.ready, topic: f.topic, home: f.home })),
  };
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
