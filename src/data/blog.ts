// Blog guides. Newest first: the first three show in the magazine layout, the rest in the card grid.
// Rules: answer first, plain words, real facts only. Prices come from packages.ts so they can never disagree with the packages page.
// Never promise rankings. No invented numbers, clients or results: examples are clearly marked as examples.
// Add a new guide at the TOP of the list. Headings use single quotes and no apostrophes (scripts/make-pics.cjs reads them).
// Styling helpers inside html: <h3>, <ol>, <div class="btip"><b>Tip</b>...</div>, <ul class="bcheck"> (tick list).
import { build, landing, care, fmt, px, yearly, offer, offerOn, rankLaunch, rankFirst, terms, hostMonths, rankNote, rankShort, buyer, fixDays } from './packages';
import { shop } from './tool-shop'; // where the standalone tools are bought: one switch, never an address typed here
import { askMessage } from './ask-message';
import { waMaker } from './wa-maker';
import { companyLayouts } from './company-layouts';

/** One picture per guide, never shared (Suhen 2026-12-22). The drawings are in src/components/BlogArt.astro. */
export type ArtKind = 'both' | 'freelance' | 'walink' | 'company' | 'builder' | 'redesign' | 'leads' | 'planner' | 'examples' | 'hacked' | 'domain' | 'profile' | 'shop' | 'keywords' | 'rivals' | 'payments' | 'cloud' | 'local' | 'city' | 'packages' | 'price' | 'results' | 'ai' | 'care' | 'choose' | 'shopseo' | 'lawfirm' | 'service' | 'restaurant' | 'adclick' | 'email' | 'signpost' | 'plugin' | 'bridge';
export interface Post {
  slug: string; tag: string; art: ArtKind;
  h1: string; title: string; description: string; date: string;
  /** The day the guide was last changed, when that is later than `date`. */
  updated?: string;
  short: string; card: string;
  sections: { id: string; h: string; html: string }[];
  faqs: { q: string; a: string }[];
  /** The box beside the guide. `title` is a short headline: a price goes in `price` (px()), the words after it in `unit`, its conditions in `note`
      (Suhen 2026-12-27: a whole sentence with the price in it did not look good as a headline). Keep `label` short enough for one line. */
  cta: { pill: string; title: string; price?: string; unit?: string; note?: string; href: string; label: string };
  /** Slugs of the three guides shown under "Keep reading" (default: the three newest). */
  related?: string[];
  /** The summary picture's file name, when it isn't guide-<slug>. A redrawn picture gets a new name, because browsers keep /img/ files for a week. */
  pic?: string;
}
// Example layouts drawn for one guide each (kept apart from the imports above, which other open branches also add to).
import { serviceLayouts } from './service-layouts';
import { restaurantLayouts } from './restaurant-layouts';

const [starter, business, growth] = build.tiers;
const [basic, plus, pro, elite] = care.tiers;
const buildTable = `<div class="btable" tabindex="0" role="region" aria-label="XpertForge packages table"><table><thead><tr><th>Package</th><th>Price, paid once</th><th>Pages</th><th>Blog posts at launch, on top</th></tr></thead><tbody>
<tr><td>${starter.name}</td><td>${px(starter)}</td><td>Up to 5</td><td>2</td></tr>
<tr><td>${business.name}</td><td>${px(business)}</td><td>Up to 10</td><td>5</td></tr>
<tr><td>${growth.name}</td><td>${px(growth)}</td><td>Up to 20</td><td>10</td></tr>
</tbody></table></div>`;
const careTable = `<div class="btable" tabindex="0" role="region" aria-label="XpertRank plans table"><table><thead><tr><th>Plan</th><th>Price a month</th><th>Paid yearly</th><th>What changes each month</th></tr></thead><tbody>
<tr><td>${basic.name}</td><td>${px(basic)}</td><td>${px(basic, 'year')}</td><td>2 on-page SEO edits, 1 new SEO blog post, 10 target keywords optimised and tracked weekly</td></tr>
<tr><td>${plus.name}</td><td>${px(plus)}</td><td>${px(plus, 'year')}</td><td>4 on-page SEO edits, 2 new SEO blog posts, 20 target keywords optimised and tracked weekly</td></tr>
<tr><td>${pro.name}</td><td>${px(pro)}</td><td>${px(pro, 'year')}</td><td>6 on-page SEO edits, 4 new SEO blog posts, 30 target keywords optimised and tracked weekly</td></tr>
<tr><td>${elite.name}</td><td>${px(elite)}</td><td>${px(elite, 'year')}</td><td>10 on-page SEO edits, 8 new SEO blog posts, 50 target keywords optimised and tracked weekly</td></tr>
</tbody></table></div>${rankLaunch() ? `<p>Prices for websites we build. ${offer.rank}</p>` : ''}`;
// Maintenance guide helpers (SEO round 2026-11-25): every number is read from packages.ts, never typed.
const rowNum = (t: typeof basic, re: RegExp) => t.rows.join(' ').match(re)?.[1] ?? '';
const nEdits = (t: typeof basic) => rowNum(t, /<b>(\d+)<\/b> on-page SEO edit/);
const nPosts = (t: typeof basic) => rowNum(t, /<b>(\d+)<\/b> new SEO blog post/);
const byPlan = (f: (t: typeof basic) => string | number) => { const v = care.tiers.map((t) => String(f(t))); return `${v.slice(0, -1).join(', ')} or ${v[v.length - 1]}`; };
const mEdits = byPlan(nEdits), mPosts = byPlan(nPosts), mKw = byPlan((t) => t.kw ?? ''), mAi = byPlan((t) => rowNum(t, /<b>(\d+)<\/b> AI search questions/)), mAudit = byPlan((t) => rowNum(t, /audit of up to <b>(\d+)<\/b>/));
const maintTable = `<div class="btable" tabindex="0" role="region" aria-label="Website maintenance cost table"><table><thead><tr><th>Plan</th><th>Website we build, a month</th><th>Every month</th></tr></thead><tbody>
${care.tiers.map((t) => `<tr><td>${t.name}</td><td>${px(t)}</td><td>${nEdits(t)} on-page SEO edits, ${nPosts(t)} new SEO blog post${nPosts(t) === '1' ? '' : 's'}, ${t.kw} target keywords optimised and tracked weekly</td></tr>`).join('\n')}
</tbody></table></div>${rankLaunch() ? `<p>${offer.rank}</p>` : ''}`;
const inEvery = `<ul class="bcheck"><li>Highly rankable content: answer first copy for every page, checked by our experts</li>
<li>Full keyword research with XpertCore, before anything is designed</li>
<li>Google SEO and AI search optimisation, including structured data and an AI ranking file</li>
<li>Your own blog, with posts written at launch</li>
<li>A WhatsApp button and a contact page</li>
<li>${starter.name}: 2 revision rounds. ${business.name} and ${growth.name}: 3</li></ul>`;

// The XpertForge Landing page package rows, as one plain list ("1 page, landing page setup and Google Ads setup and 7 days of fixes after launch"). Read from packages.ts, never typed.
const landingRows = landing.rows.map((r) => r.replace(/<[^>]+>/g, '')).map((r) => r[0].toLowerCase() + r.slice(1));
const landingList = `${landingRows.slice(0, -1).join(', ')} and ${landingRows[landingRows.length - 1]}`;
// The business email row of Starter, Business and Growth ("a business email address on your domain, forwarded to your inbox"). Read from packages.ts, never typed.
const emailRow = build.all.find((x) => /email address/i.test(x));
if (!emailRow) throw new Error('blog.ts: packages.ts has no "email address" row in build.all. The business email guide needs it.');
const emailLine = emailRow[0].toLowerCase() + emailRow.slice(1);

// How many pages and launch posts a build includes, read from its package rows, never typed. The build stops if a row is ever reworded.
const sizeOf = (t: typeof starter, re: RegExp) => { const n = t.rows.join(' ').match(re)?.[1]; if (!n) throw new Error(`blog.ts: no size found in the rows of ${t.name}`); return n; };
const pagesOf = (t: typeof starter) => sizeOf(t, /<b>(\d+)<\/b> website pages/);
const postsOf = (t: typeof starter) => sizeOf(t, /<b>(\d+)<\/b> blog posts/);

export const posts: Post[] = [
  // General web design stays with /website-design/.
  // THE ONE PLACE EXCEPTION (AGENTS.md, 2026-12-25): only this guide may name Johor. It must keep the sentence "SEOXpert works online and is not based in Johor."
  // (check-site.mjs fails without it) and at least half of its words must be about Johor or about selling from Johor to people from Singapore, and change something on
  // the reader's website (our own check against doorway pages). Keep general parts short and link to the guide that owns them. No Johor address, no local team, no areaServed.
  // Facts read again on 31 Dec 2026 at LTA, ICA, MAS, the Association of Banks in Singapore, MOM (Singapore), the Prime Minister's Department (BKPP) holiday list,
  // EDB, Tourism Johor, RTM, JPJ, WhatsApp and Google. DATED FACTS: the RTS Link opening (February 2027 is a target), the PayNow list and the 2027 holidays.
  // Never give an exchange rate. Never write that a price must be shown in ringgit by law: we could not open that order.
  {
    slug: 'website-design-johor-bahru', tag: 'Johor Bahru', art: 'bridge', date: '2026-12-31',
    h1: 'Website Design in Johor Bahru, Malaysia: Prices and Selling to Singapore',
    title: 'Website Design in Johor Bahru, Malaysia: Prices and What to Ask',
    description: 'What a website costs for a Johor Bahru business, what to ask a web designer, and how one website can sell to customers in Johor and Singapore.',
    card: 'Prices, fair questions for any web designer, and how one website can serve customers from Johor and Singapore. We work online and are not based in Johor.',
    short: `With SEOXpert, multi-page website design for a Johor Bahru business costs from ${px(starter)}, paid once. SEOXpert works online and is not based in Johor. If you want to meet every week or need photos taken at your premises, a studio in Johor Bahru is the better choice. If you also sell to people from Singapore, your website should show a rough Singapore dollar price, the ways they can pay, hours that allow for border queues, and directions from the checkpoints.`,
    sections: [
      { id: 'based-in-johor', h: 'Do you need a web designer in Johor Bahru?', html: `<p>Not always. We plan, write and build websites from elsewhere in Malaysia, by WhatsApp, email and chat. We have no office in Johor.</p>
<p><b>Choose a studio in Johor Bahru if</b> you want regular meetings in person, photos taken on site, or one supplier for your signboard, printing and website.</p>
<p><b>Working online is enough if</b> you can send your own photos and you are happy to decide by message.</p>
<p><b>Do you sell only to people in Johor?</b> Then skip the Singapore parts. Check <a href="#hours-and-border">your weekend and holidays</a>, read <a href="#what-to-ask">what to ask a web designer</a> and see <a href="#cost">the cost</a>.</p>` },
      { id: 'cost', h: 'How much does website design in Johor Bahru cost?', html: `<p>With us it costs the same as anywhere else in Malaysia. Our <a href="/website-design/">website design</a> builds are called XpertForge. You pay once for the build:</p>${buildTable}
${offerOn() ? `<p>These are launch prices until ${offer.endsText}. The <a href="/packages/">packages page</a> shows what each build costs after that.</p>` : ''}
<p>For a Johor Bahru business with Singapore customers, five pages could be Home, Services and prices, Visiting from Singapore, About, and Contact. That fits ${starter.name}, which also has 2 blog posts. A second language means more pages, so count those before you choose.</p>
<p>Online shops, booking systems and card payments are quoted on their own.</p>
<p><b>Costs after launch, with or without XpertRank, our optional monthly SEO service.</b> The domain name is not included, and it renews at its own price. ${buyer.hosting} ${buyer.handover}</p>
<p>Compare everything on our <a href="/packages/">packages page</a>, or read <a href="/blog/website-design-price-malaysia/">what changes the price of a website in Malaysia</a>.</p>` },
      { id: 'what-is-different', h: 'What makes a Johor Bahru website different?', html: `<p>Your next customer may live in another country. From January to March 2026, more than 4.7 million of the 6.08 million visitor arrivals in Johor came from Singapore (<a href="https://tourism.johor.gov.my/singaporeans-top-johor-arrivals-as-visit-johor-2026-gathers-pace/" rel="noopener">Tourism Johor</a>).</p>
<p>So the website of a Johor Bahru shop, salon or workshop often has two readers. One lives nearby and knows the road. The other is on a phone in Singapore, deciding whether you are worth the trip. They ask the same questions, but they do not need the same answers:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="What customers from Johor and from Singapore need to see"><table><thead><tr><th scope="col">Question</th><th scope="col">Customer in Johor</th><th scope="col">Customer from Singapore</th></tr></thead><tbody>
<tr><th scope="row">What does it cost?</th><td>The price in ringgit</td><td>The price in ringgit, with a rough Singapore dollar figure</td></tr>
<tr><th scope="row">How do I pay?</th><td>Cash, card or DuitNow QR</td><td>Whether a Singapore bank app works at your counter</td></tr>
<tr><th scope="row">When can I come?</th><td>Your hours and Johor's public holidays</td><td>The last time you accept someone who was held up at the checkpoint</td></tr>
<tr><th scope="row">How do I get there?</th><td>Your area and where to park</td><td>Which checkpoint is closer, and the way from there</td></tr>
</tbody></table></div>` },
      { id: 'ringgit-or-dollars', h: 'Prices in ringgit or Singapore dollars?', html: `<p>Show the ringgit price first, because that is what you charge in Johor. If many customers come from Singapore, add a rough Singapore dollar figure beside it. Write "about" and the date you checked the rate, and say that the ringgit price is the one they pay. Check the rate at least once a month, and take the dollar figure off if nobody will keep it up to date.</p>
<div class="btip"><b>Example</b>Full car polish: RM300 (about S$[amount], rate checked on [date])</div>
<h3>Say how a Singapore customer can pay</h3>
<ul><li><b>By QR code at your counter.</b> Since 31 March 2023, customers of participating banks and payment apps can <a href="https://www.mas.gov.sg/news/media-releases/2023/launch-of-cross-border-qr-code-payments-connectivity-between-singapore-and-malaysia" rel="noopener">pay across the border by scanning NETS QR and DuitNow QR codes</a>. Ask your payment provider which Singapore apps your own code accepts, then name them on your website.</li>
<li><b>By PayNow to a DuitNow mobile number.</b> The <a href="https://abs.org.sg/docs/library/paynow---malaysia-duitnow-faq-for-customers-information-24-nov-2026.pdf?sfvrsn=eb84d86f_1" rel="noopener">Singapore banks' FAQ of 24 November 2026</a> names four banks and e-wallets on the Malaysian side: CIMB Bank, Hong Leong Bank, Maybank and Touch 'n Go Digital. The sender types a mobile number that is registered for DuitNow with one of them, and can send up to S$1,000 a day. Ask your bank whether your business account can be paid this way before you offer it, and have another way ready for a bigger deposit.</li>
<li><b>By card on your website.</b> Ask whether the payment page accepts cards issued in Singapore. Our <a href="/blog/payment-gateway-malaysia/">payment gateway guide</a> compares the choices.</li></ul>` },
      { id: 'reach-you', h: 'How should Singapore customers reach you?', html: `<p>Start your phone number with +60 and leave out the first 0, so a customer can tap it on either side of the Causeway. <a href="https://faq.whatsapp.com/5913398998672934" rel="noopener">WhatsApp links need the full number</a> too: our <a href="/blog/whatsapp-link-malaysia/">free WhatsApp link maker</a> writes the link and can add a ready message, such as this one:</p>
<div class="btip"><b>Example message</b>Hi, I am coming from Singapore on [day]. Do you have a slot after [time]?</div>
<p>That one line tells your staff that the customer has a border to cross, before they offer a time.</p>` },
      { id: 'hours-and-border', h: 'Which hours should you show?', html: `<p>Closing time alone is not enough when a customer has a checkpoint to clear first. From 20 to 26 November 2026, the first week of Singapore's year-end school holidays, more than 3.8 million travellers crossed Woodlands and Tuas. At peak hours, car travellers waited up to three hours to clear immigration (<a href="https://www.ica.gov.sg/about-ica/news-and-publications/media-room/continuous-heavy-traffic-expected-at-land-checkpoints-over-the-upcoming-festive-holidays" rel="noopener">Singapore's checkpoint authority, ICA</a>).</p>
<p>Put these on the page where people book or plan a visit:</p>
<ul class="bcheck"><li>The last order or last appointment, not only the time you close.</li>
<li>How long you hold a slot for someone stuck at the checkpoint, and the number to message.</li>
<li>How long the job takes, so they can plan the drive back to Singapore.</li>
<li>Any early or late hours. ICA names early mornings and late evenings as quieter times to cross.</li></ul>
<h3>Check that your weekend is right</h3>
<p>Johor's weekend moved from Friday and Saturday to <a href="https://berita.rtm.gov.my/highlights/senarai-berita-highlights/senarai-artikel/johor-to-revert-weekend-to-saturday-and-sunday-in-2025/" rel="noopener">Saturday and Sunday on 1 January 2025</a>. If your website or your Google profile is older than that, look for old lines such as "closed on Fridays".</p>
<h3>Follow two holiday calendars</h3>
<p>Some days are a holiday on one side of the Causeway only. These are examples for 2027, not the full list:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Public holidays in Johor and Singapore in 2027, examples"><table><thead><tr><th scope="col">Date in 2027</th><th scope="col">Johor</th><th scope="col">Singapore</th></tr></thead><tbody>
<tr><th scope="row">Tue 23 March</th><td>Birthday of the Sultan of Johor</td><td>Not a holiday</td></tr>
<tr><th scope="row">Fri 26 March</th><td>Not a holiday</td><td>Good Friday</td></tr>
<tr><th scope="row">Mon 7 June</th><td>Birthday of the Yang di-Pertuan Agong</td><td>Not a holiday</td></tr>
<tr><th scope="row">Sun 11 July</th><td>Hari Hol Almarhum Sultan Iskandar</td><td>Not a holiday</td></tr>
<tr><th scope="row">Mon 9 August</th><td>Not a holiday</td><td>National Day</td></tr>
<tr><th scope="row">Tue 31 August</th><td>National Day (Hari Kebangsaan)</td><td>Not a holiday</td></tr>
<tr><th scope="row">Thu 16 September</th><td>Malaysia Day</td><td>Not a holiday</td></tr>
</tbody></table></div>
<p>The full lists are on the <a href="https://www.kabinet.gov.my/storage/2026/08/HKA_2027.pdf" rel="noopener">Prime Minister's Department list for Malaysia (PDF, in Malay)</a> and <a href="https://www.mom.gov.sg/newsroom/press-releases/2026/0618-public-holidays-for-2027" rel="noopener">Singapore's Ministry of Manpower page</a>. Decide early whether you open on Good Friday and 9 August, when Singapore is off and Johor is at work. 1 January is another one: the 2027 lists make it a public holiday in Singapore, but not in Johor.</p>
<p>Give the same hours on Google. You can add <a href="https://support.google.com/business/answer/6303076?hl=en" rel="noopener">special hours for holidays</a> in your <a href="/blog/google-business-profile-malaysia/">Google Business Profile</a>.</p>` },
      { id: 'directions', h: 'How do visitors find your door?', html: `<p>Start where the Singapore customer starts. Write one set of directions from the Woodlands side, over the Causeway, and one from the Tuas side, over the Second Link. Say which is closer to you, name the last landmark before your door and say where to park.</p>
<p>Not everyone drives. For customers who come by bus, add the way from the Johor Bahru checkpoint to your door, on foot or by taxi.</p>
<p>Coming by car needs paperwork too. Owners of all foreign registered vehicles entering Peninsular Malaysia must register for a Vehicle Entry Permit, says the <a href="https://vep.jpj.gov.my/" rel="noopener">Road Transport Department's VEP website</a>. Link to that page instead of copying the rules, because they can change.</p>
<h3>What about the RTS Link?</h3>
<p>The RTS Link is a new rail line between Johor Bahru and Singapore. It was not open when we checked on 31 December 2026. Passenger service is <a href="https://www.lta.gov.sg/content/ltagov/en/newsroom/2026/10/news-releases/grantors-informed-rts-link-service-targeted-feb-2027.html" rel="noopener">expected to start in February 2027</a>, once it has its safety certificate and final approvals. It will run from Woodlands North to Bukit Chagar in <a href="https://www.lta.gov.sg/content/ltagov/en/upcoming_projects/rail_expansion/JB-Singapore_RTS_link.html" rel="noopener">about five minutes</a>, and passengers will clear both countries' immigration before they board.</p>
<p>Until it opens, do not promise "five minutes from Singapore". On opening day, add one line: how far Bukit Chagar station is from your door, and how to cover that last part.</p>` },
      { id: 'google-two-countries', h: 'Can one website be found on Google in Malaysia and Singapore?', html: `<p>Yes, it can. If you sell the same thing at the same price to both, keep one website with your real Johor address, and give it one good page for visitors from Singapore. A copy of the whole website for Singapore adds work and tells customers nothing new.</p>
<ul><li><b>A new website for both sides of the Causeway?</b> Ask about a .com. Google treats a country ending such as .my as <a href="https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites" rel="noopener">a strong sign</a> that a website is meant for that country. If your .my website already works, do not move it only for this. Our <a href="/blog/register-domain-name-malaysia/">domain name guide</a> has the rest.</li>
<li><b>Other prices in Singapore,</b> for example because you deliver over the border? Then make a second version with its own web addresses, and <a href="https://developers.google.com/search/docs/specialty/international/localized-versions" rel="noopener">a tag called hreflang</a> that tells Google which page is for which country.</li>
<li><b>No real office in Singapore?</b> A mailing address that you rent there but do not work from <a href="https://support.google.com/business/answer/3038177?hl=en" rel="noopener">cannot have a Google Business Profile</a>.</li></ul>` },
      { id: 'kind-of-business', h: 'What does your kind of Johor business need?', html: `<p>A salon near the Causeway and a factory in Pasir Gudang need different websites:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="What different Johor businesses need on a website"><table><thead><tr><th scope="col">Business in Johor</th><th scope="col">What to put on the website</th></tr></thead><tbody>
<tr><th scope="row">Shop, cafe, salon or workshop</th><td>The last time slot, parking, and a page called "Visiting from Singapore" with your prices, ways to pay and directions</td></tr>
<tr><th scope="row">Factory or supplier</th><td>Product details, minimum order, the industrial areas you deliver to, whether you deliver to Singapore, and a quote form that asks for the country and the currency</td></tr>
<tr><th scope="row">Contractor or furniture maker with Singapore jobs</th><td>Which jobs you take in Singapore, who arranges transport over the border, and photos marked Johor or Singapore</td></tr>
<tr><th scope="row">Holiday stay in Desaru or Mersing</th><td>The drive from each checkpoint, late check-in for guests held up at the border, and how to pay the deposit from Singapore</td></tr>
</tbody></table></div>
<p>For the other pages, see our <a href="/blog/company-website-malaysia/#examples">four example layouts</a> or our <a href="/blog/ecommerce-website-malaysia/">online shop guide</a>.</p>
<h3>Should you mention the special economic zone?</h3>
<p>Only if it helps a buyer. If you supply companies in the <a href="https://www.edb.gov.sg/en/how-we-help/scale-across-southeast-asia/johor-singapore-special-economic-zone" rel="noopener">Johor-Singapore Special Economic Zone</a>, name the zones you deliver to, such as Senai-Skudai or Pasir Gudang. Do not hint at an official status or a tax benefit that you do not have.</p>` },
      { id: 'what-to-ask', h: 'What should you ask a web designer, wherever they are?', html: `<p>You can hire in three places, and good designers work in all of them:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Web designers in Johor Bahru, elsewhere in Malaysia and in Singapore"><table><thead><tr><th scope="col">Where they are</th><th scope="col">Strong side</th><th scope="col">Check first</th></tr></thead><tbody>
<tr><th scope="row">Johor Bahru</th><td>They can visit you, take photos and see how customers arrive</td><td>Whether visits and photos are in the price</td></tr>
<tr><th scope="row">Elsewhere in Malaysia (this is us)</th><td>More designers to choose from, and no meetings to travel to</td><td>How they get your photos and directions right without a visit</td></tr>
<tr><th scope="row">Singapore</th><td>They live among the customers you want from across the Causeway</td><td>Whether the quote is in Singapore dollars</td></tr>
</tbody></table></div>
<p>Ask all three these Johor questions:</p>
<ul class="bcheck"><li>Who updates the Singapore dollar figures, and how often?</li>
<li>Who changes the hours before a Johor or a Singapore holiday?</li>
<li>What will it cost to add the RTS Link directions after it opens?</li>
<li>How will I see which enquiries come from Singapore and which from Johor?</li></ul>
<p><b>Our own answer:</b> you send your photos, or we use good stock photos, and you check the directions from the checkpoints before launch. If you have no photos of your place and cannot take any, someone who can visit is the better choice.</p>
<p>After launch, someone has to keep the dollar figures, the holiday hours and the train directions up to date. ${buyer.edits} Each XpertRank plan has a set number of edits a month.</p>
<p>For the general questions, use our guide to <a href="/blog/choose-web-design-company-malaysia/">choosing a web design company in Malaysia</a>.</p>` },
      { id: 'example-home-page', h: 'What could the home page look like?', html: `<p><b>Before you ask for a quote, write down:</b> your price list in ringgit, the last time you take a customer, how you accept payment, and the way from each checkpoint. Those four answers fill most of the page below.</p>
<p>This is an example for a car workshop called Example Auto Care, in Johor Bahru, with customers from both sides of the Causeway. Read it from top to bottom, as on a phone:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Example home page for a Johor Bahru car workshop"><table><thead><tr><th scope="col">Part of the page</th><th scope="col">Example words</th></tr></thead><tbody>
<tr><th scope="row">Headline</th><td>Car servicing in Johor Bahru. Book your slot before you cross.</td></tr>
<tr><th scope="row">Main button</th><td>WhatsApp us your car model and the day you are coming</td></tr>
<tr><th scope="row">Prices</th><td>Basic service RM180 (about S$[amount], rate checked on [date]). Takes about 2 hours.</td></tr>
<tr><th scope="row">Hours</th><td>Open 9am to 8pm, last slot at 5pm. Stuck at the checkpoint? Message us and we hold your slot for one hour.</td></tr>
<tr><th scope="row">Getting here</th><td>From Woodlands: [directions]. From Tuas: [directions]. Free parking in front. While you wait: [cafe or mall nearby].</td></tr>
<tr><th scope="row">Payment</th><td>Cash, cards and DuitNow QR. Singapore apps we accept: [names your provider confirms].</td></tr>
<tr><th scope="row">Holidays</th><td>2027: open on Good Friday (26 March) and 9 August. Closed on 23 March, the Sultan of Johor's birthday.</td></tr>
<tr><th scope="row">Footer</th><td>Registered name and number, Johor Bahru address, phone number starting with +60</td></tr>
</tbody></table></div>
<p>Nothing here is clever design. It answers what a Singapore driver asks before leaving home, and a customer from Johor Bahru can still find the price and the button in seconds.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>We opened every official page linked above on 31 December 2026. The examples and the questions to ask are our own advice. Train, payment and holiday details can change, so check the linked page before you copy a date onto your website.</p>` },
    ],
    faqs: [
      { q: 'Is SEOXpert a website design company in Johor Bahru?', a: 'No. SEOXpert works online and is not based in Johor. We are based in Malaysia and build websites for businesses anywhere, by WhatsApp, email and chat.' },
      { q: 'How much does a website cost in Johor Bahru?', a: `Our multi-page builds are ${px(starter)} to ${px(growth)}${offerOn() ? ` until ${offer.endsText}` : ''}, the same as anywhere else in Malaysia. A one-page landing page costs less. Other companies set their own prices, so ask for the full price in writing.` },
      { q: 'Do I need a .sg website to sell to Singapore customers?', a: 'No, not to begin with. One website for your Johor business can serve both countries, with one page made for visitors from Singapore.' },
    ],
    cta: { pill: 'XpertForge', title: 'Multi-page website design', price: px(starter), unit: 'paid once', href: '/packages/', label: 'See packages' },
    related: ['website-design-price-malaysia', 'google-business-profile-malaysia', 'whatsapp-link-malaysia'],
  },
  // This guide owns "where to sell". Building and shop costs stay in ecommerce-website-malaysia, payment fees in payment-gateway-malaysia.
  // Fair to every platform: no platform is called best. A fee or rule is only here if the platform shows it on an open page of its own.
  // Sources, read again on 31 Dec 2026 (all but the Lazada seller home page and buyer terms, read on 25 Dec): Shopee (fees 3503; commission 6799, 31 Jul 2026; chat rules 29023, 14 Dec 2026; free returns 20127;
  // Terms of Service, 9 Oct 2026), TikTok Shop (commission, 16 Oct 2026; transaction fee, 10 Aug 2026; support fee; enforcement policy, 24 Dec 2026;
  // seller terms, 26 Oct 2026; returns), Lazada (commission, 4 Nov 2026; seller home page; terms), P.U. (A) 449/2024, SSM, HASiL (e-Invoice Guideline 4.8,
  // Specific Guideline 4.10), Shopify Malaysia pricing. Shopee support fee 25269; Cashback Programme 1096; Lazada seller policies: 1000159350, 1000148414, 1000148651, 1000148615, 1000148570,
  // 1000148474 (its buyer terms still say 7 or 14 days for returns, its seller guide says 15 and 30: the guide is newer). The fees change often: check them again before moving the date.
  // The dress example: Women Clothes / Women's Dresses / Women's Clothing rates, RM100 dress, RM5 delivery paid by the buyer. No programme: 15.12 + 3.97 + 0.54 and 14.91 + 3.97 + 0.54.
  // With the voucher programme, ordinary day: Shopee Cashback Programme (1096) 12% + 5.5%, both plus 8% SST: 12.96 + 5.94 + 3.97 + 0.54 = 23.41; TikTok Shop Bonus Extra Program
  // 12.74 + 4.86 + 3.97 + 0.54 = 22.11 (SST included). Campaign days: 7.5% and 7.02%, so RM2.16 more on each. Own shop, Stripe's card fee on RM105: 3% + RM1 = RM4.15 until 31 Jan 2027, 1.7% + RM0.50 = RM2.29 from 1 Feb 2027 (payment-gateway-malaysia).
  {
    slug: 'ecommerce-platforms-malaysia', tag: 'Where to sell', art: 'signpost', date: '2026-12-31',
    h1: 'E-commerce platforms in Malaysia: marketplace or your own website?',
    title: 'E-commerce Platforms in Malaysia: Marketplace or Own Website?',
    description: 'Compare ecommerce platforms in Malaysia: Shopee, Lazada, TikTok Shop and your own website. See the fees, who keeps the customer list and the seller rules.',
    card: 'Where to sell online: the fees from each platform’s own page, who keeps the customer list, and what happens if a shop is closed.',
    short: 'Start on a marketplace such as Shopee or Lazada to test products in front of people who are already shopping. Pick TikTok Shop if your product is easy to show on video. Pick your own website when you have repeat buyers and want your own customer list. You can also use two together: a marketplace to meet new buyers, and a website for people who look for you by name.',
    sections: [
      { id: 'which-platform', h: 'Which e-commerce platform suits your business?', html: `<p>A marketplace suits a new seller, TikTok Shop suits a product that shows well on video, and your own website suits a business with repeat buyers. The biggest difference is how people find you.</p>
<h3>Choose Shopee or Lazada when</h3>
<ul class="bcheck"><li>You are new, and want to see if a product sells before you spend on a shop of your own.</li>
<li>People already search for your kind of product and compare it by price.</li>
<li>You want the payment page and the delivery booking to be there on day one.</li></ul>
<h3>Choose TikTok Shop when</h3>
<ul class="bcheck"><li>Your product makes sense in a short video, such as clothes, snacks or a kitchen tool.</li>
<li>You, or someone on your team, will make videos or go live every week.</li></ul>
<h3>Choose your own website when</h3>
<ul class="bcheck"><li>Buyers come back, or already know your name.</li>
<li>Your orders are large, made to measure or need questions answered first.</li>
<li>You want your own customer list, your own look and your own shop terms.</li>
<li>You are ready to bring the visitors yourself, through Google, ads or social media.</li></ul>
<p>We build online shops, so weigh our view with that in mind. If you have not made your first sale yet, a marketplace is usually the cheaper test.</p>` },
      { id: 'compare', h: 'How do the choices compare side by side?', html: `<p>The big differences are who keeps the customer list, what you pay and who sets the rules.</p>
<div class="btable" tabindex="0" role="region" aria-label="Marketplace, TikTok Shop and your own website compared"><table><thead><tr><th scope="col">Compare</th><th scope="col">Shopee or Lazada</th><th scope="col">TikTok Shop</th><th scope="col">Your own website</th></tr></thead><tbody>
<tr><th scope="row">Good for</th><td>Testing products and meeting new buyers</td><td>Products that are easy to show on video</td><td>Repeat buyers, bigger orders, your own brand</td></tr>
<tr><th scope="row">Customer list</th><td>Buyers have their account with the platform</td><td>The same. Buyer details are only for that order</td><td>Buyers give their details to your shop</td></tr>
<tr><th scope="row">Fees</th><td>A share of each sale, plus other fees</td><td>A share of each sale, plus other fees</td><td>A payment fee, sometimes a shop builder’s fee, plus the cost to build and run it</td></tr>
<tr><th scope="row">Rules</th><td>Set by the platform, and they can change</td><td>Set by the platform, and they can change</td><td>You write your own shop terms, within the law</td></tr>
<tr><th scope="row">Looks</th><td>A shop page inside the platform</td><td>Videos, lives and a shop page inside the app</td><td>Your own design and address</td></tr>
<tr><th scope="row">Being found</th><td>Shoppers search in the app and see many sellers</td><td>Videos, lives and search in the app</td><td>Google, ads, social media and people who know your name</td></tr>
<tr><th scope="row">If it is closed</th><td>Sales there stop, and your money can be held</td><td>Sales there stop, and your money can be held</td><td>Your host has terms too. With your own copies and domain name, you can rebuild</td></tr>
</tbody></table></div>
<p>Decided on your own website? Our <a href="/blog/ecommerce-website-malaysia/">ecommerce website guide</a> compares the ways to build it and what the first year can cost.</p>` },
      { id: 'fees', h: 'What do the marketplaces charge in Malaysia?', html: `<p>Each one takes a commission that depends on the category. To compare them fairly, here is one <b>Example</b>: a dress sold at RM100, with RM5 delivery paid by the buyer, from a seller who pays every standard fee. SST here is the 8% service tax on the platform’s fees. We read the rates on 31 December 2026.</p>
<div class="btable" tabindex="0" role="region" aria-label="Marketplace fees on a RM100 dress"><table><thead><tr><th scope="col">Fee</th><th scope="col">Shopee</th><th scope="col">TikTok Shop</th><th scope="col">Lazada</th></tr></thead><tbody>
<tr><th scope="row">Commission</th><td>14% plus 8% SST: RM15.12</td><td>14.91%, SST included: RM14.91</td><td>19.5% plus 8% SST: RM21.06</td></tr>
<tr><th scope="row">Transaction fee</th><td>3.78% of the RM105 the buyer pays, SST included: RM3.97</td><td>3.78% of the RM105 the buyer pays, SST included: RM3.97</td><td>Charged too. See the amount in Seller Center</td></tr>
<tr><th scope="row">Fee per order</th><td>RM0.54</td><td>RM0.54</td><td>No platform support fee</td></tr>
<tr><th scope="row">Total, no programme</th><td>RM19.63</td><td>RM19.42</td><td>RM21.06 plus the transaction fee</td></tr>
<tr><th scope="row">Total, voucher programme</th><td>RM23.41 on an ordinary day</td><td>RM22.11 on an ordinary day</td><td>The same: vouchers are already in the rate</td></tr>
<tr><th scope="row">New sellers</th><td>No commission for the first 120 days after you list your first product, or the first 200 completed orders, whichever ends first. No RM0.54 fee for the first 60 days after that listing</td><td>No commission for 120 days and no RM0.54 fee for 30 days, once you finish the new-seller mission in your first 30 days</td><td>No commission for the first 120 days. From 13 January 2027, on your first shop only</td></tr>
</tbody></table></div>
<p>The rates are for ordinary sellers, not Shopee Mall, LazMall or TikTok Shop Mall. Before you compare the totals:</p>
<ul><li><b>Small sellers can get the RM0.54 waived.</b> Shopee and TikTok Shop both do this for a shop with 1 to 100 net orders in the last 30 days, or 101 to 200 net orders and sales of RM3,000 or less. On TikTok Shop, the shop must be at least 30 days old, and you claim the waiver each month in a Seller Center mission, open from the 3rd to the 7th. On Shopee, from February 2027, you get last month’s fee back if you send its form by the 7th.</li>
<li><b>Lazada’s rate covers more.</b> Lazada calls it an all-inclusive rate, with its campaign voucher, basic LazCoins and free shipping in it. Shopee’s Cashback Programme and TikTok Shop’s Bonus Extra Program have their own fee, and sellers who join pay a lower commission. Both cost more on campaign days: RM2.16 more on this dress.</li>
<li><b>The category changes everything.</b> Some basic foods have no commission at all, while phones and beauty products each have their own rate.</li>
<li><b>Paying later can cost you more.</b> TikTok Shop charges 4.86% instead of 3.78% when the buyer uses TikTok PayLater. Shopee has different rates for SPayLater and card instalments.</li></ul>
<p><b>Sources:</b> Shopee’s <a href="https://seller.shopee.com.my/edu/article/6799" rel="noopener">commission rates</a>, <a href="https://seller.shopee.com.my/edu/article/3503" rel="noopener">list of seller fees</a>, <a href="https://seller.shopee.com.my/edu/article/25269" rel="noopener">support fee</a> and <a href="https://seller.shopee.com.my/edu/article/1096" rel="noopener">Cashback Programme</a>; TikTok Shop’s <a href="https://seller-my.tiktok.com/university/essay?knowledge_id=6907739532281602&amp;lang=en" rel="noopener">commission rates</a>, <a href="https://seller-my.tiktok.com/university/essay?knowledge_id=7753792938985218&amp;lang=en" rel="noopener">transaction fee</a>, <a href="https://seller-my.tiktok.com/university/essay?knowledge_id=7992113007347457&amp;lang=en" rel="noopener">support fee</a> and <a href="https://seller-my.tiktok.com/university/essay?knowledge_id=8969995510564625&amp;lang=en" rel="noopener">Bonus Extra Program</a>; Lazada’s <a href="https://sellercenter.lazada.com.my/helpcenter/s/faq/knowledge?categoryId=1000027814&amp;m_station=faq&amp;questionId=1000148698" rel="noopener">commission rates</a>. That page does not give Lazada’s transaction fee. Sellers can see it in Seller Center, under Finance, My Income.</p>
<p>On your own website, no marketplace takes a commission. You pay a payment fee, and some shop builders add a fee of their own: <a href="https://www.shopify.com/my/pricing" rel="noopener">Shopify Basic</a> lists 2% when you use another company’s payment provider (checked on 31 December 2026). Our <a href="/blog/payment-gateway-malaysia/">payment gateway guide</a> compares the payment fees.</p>` },
      { id: 'customers', h: 'Who keeps the customer list, and what if your shop is closed?', html: `<p>On a marketplace, the buyer is the platform’s customer first. You see what you need to send the order, but you cannot treat it as your own mailing list.</p>
<ul><li><b>TikTok Shop</b> lists “contacting buyers outside TTS-Supported Channels” and “sending unsolicited marketing” as violations (TTS is TikTok Shop). It also says buyer details “must be deleted or anonymized without undue delay once the transaction and any applicable return/dispute window has closed” (<a href="https://seller-my.tiktok.com/university/essay?knowledge_id=4090650572162818&amp;lang=en" rel="noopener">Seller Enforcement Policy</a>).</li>
<li><b>Shopee</b> lists “Directing transactions outside of the Shopee platform” as a chat violation. The penalty is an account freeze or ban (<a href="https://seller.shopee.com.my/edu/article/29023" rel="noopener">Shopee chat violations</a>).</li>
<li><b>Lazada</b> says the buyer’s name, address, mobile number and email “will be hidden by default and will only be shown when it is needed to fulfill the order” (<a href="https://sellercenter.lazada.com.my/helpcenter/s/faq/knowledge?categoryId=1000027814&amp;m_station=faq&amp;questionId=1000159350" rel="noopener">Buyer Info Masking FAQs</a>). Using those details to contact the buyer outside Lazada can bring up to 48 non-compliance points, an immediate end to the account, or both (<a href="https://sellercenter.lazada.com.my/helpcenter/s/faq/knowledge?categoryId=1000027823&amp;m_station=faq&amp;questionId=1000148414" rel="noopener">Customer Information Abuse Policy</a>).</li></ul>
<h3>What can happen to a closed account?</h3>
<ul><li><b>Shopee’s</b> terms say it may suspend, freeze or terminate an account, and “temporarily or in more serious cases permanently withhold any sale proceeds or refunds” (<a href="https://help.shopee.com.my/portal/4/article/77215" rel="noopener">Terms of Service, 5.4</a>).</li>
<li><b>TikTok Shop</b> takes points off a shop’s Account Health Rating for each violation. It closes the shop for 28 days when the rating falls below 50, and for good at 0. Points taken off come back after 90 days, unless the shop has already reached 0. A serious violation can close one sooner. The balance may be held for 180 days, or until the investigation ends if that takes longer. A seller can appeal twice, and the first appeal must be made within 30 days (same policy).</li>
<li><b>Lazada</b> closes an account at 48 non-compliance points, and can do it sooner when a violation is serious. In most of these cases, it says it “will release payments after deduction of the required amounts to refund customers”. It holds the money while it investigates fraud, and can keep it for fraud or very serious banned items (<a href="https://sellercenter.lazada.com.my/helpcenter/s/faq/knowledge?categoryId=1000027815&amp;m_station=faq&amp;questionId=1000148615" rel="noopener">non-compliance points</a>).</li></ul>
<p>Your own website has house rules too: your hosting company and payment provider each have terms. Keep the domain name registered to your business, and keep your own copy of the products, photos and orders.</p>
<div class="btip"><b>Tip</b>Whichever marketplace you use, save your product photos, your descriptions and a record of each sale (order number, date, item and amount) outside it every month. Leave out buyer names, phone numbers and addresses. If a shop is ever closed, you can start again from your own files, and you have the <a href="#what-to-show">sales records the law asks for</a>.</div>` },
      { id: 'returns', h: 'Who pays when a buyer returns something?', html: `<p>Often the seller does. On a marketplace, the platform’s return rules apply to your shop.</p>
<ul><li><b>Shopee</b> gives buyers 15 days from delivery to send back an item in its original or sealed condition. Some categories are left out. When a buyer returns something this way, the seller bears the shipping both ways. Shopee has a shipping fee saver programme that can lower the cost (<a href="https://seller.shopee.com.my/edu/article/20127" rel="noopener">15 Days Free Return</a>).</li>
<li><b>TikTok Shop</b> gives buyers 15 calendar days to ask, for products outside its Mall. When you need to review a request, you have 1 working day. To review the returned item, you have 1 working day after it reaches you. Miss either one, and the request is approved automatically. If the reason counts as the seller’s fault, such as a wrong or defective product, the seller pays the return shipping. A change of mind, or a buyer who ordered the wrong size, does not count as the seller’s fault (<a href="https://seller-my.tiktok.com/university/essay?knowledge_id=7253367840671489&amp;lang=en" rel="noopener">return and refund timelines</a>).</li>
<li><b>Lazada</b> gives buyers 15 days from the day they receive an item from an ordinary seller, and 30 days for LazMall and Choice. Buyers in its higher membership tiers may get longer (<a href="https://sellercenter.lazada.com.my/helpcenter/s/faq/knowledge?categoryId=1000027820&amp;m_station=faq&amp;questionId=1000148570" rel="noopener">seller’s guide to returns</a>). When the buyer simply changes their mind, Lazada does not charge the seller for return shipping. When the return is the seller’s fault, the seller pays it (<a href="https://sellercenter.lazada.com.my/helpcenter/s/faq/knowledge?categoryId=1000027820&amp;m_station=faq&amp;questionId=1000148474" rel="noopener">Change of Mind Return Policy</a>).</li></ul>
<p>On your own website, you write the return policy. Wherever you sell online, the law still sets a floor: a seller who has agreed to take payment must “bear the cost of re-delivery to the purchaser if the goods received by the purchaser is materially different or contained defects” (regulation 5 of the <a href="#what-to-show">2024 online trade rules</a>). In plain words, if you send the wrong item or a faulty one, you pay to send the right one.</p>
<p>Add a line for returns when you set a price.</p>` },
      { id: 'two-together', h: 'When should you use two together?', html: `<p>Use two when each one has its own job: the marketplace brings strangers, and your website serves people who already want you.</p>
<p><b>Example:</b> a shop in Petaling Jaya sells dresses.</p>
<ol><li><b>Months 1 to 4: marketplace only.</b> It lists 20 designs and learns that three of them bring most of the orders, and that buyers keep asking about sizes.</li>
<li><b>Month 5: it adds a website.</b> The website starts with those three designs, a clear size guide and the return policy. The shop’s Facebook and Instagram pages now point to the website.</li>
<li><b>Month 6 onwards: both run.</b> New designs go on the marketplace first. Regular customers who search for the shop’s name find the website.</li></ol>
<h3>When does the website pay for itself?</h3>
<p>Divide what the website costs you in a month by what you save on each order. <b>Example:</b> the website costs RM200 a month to run, and an order there costs about RM17 less in fees (about RM19.50 on Shopee or TikTok Shop, against RM2.29 for a card payment at 1.7% + RM0.50, <a href="/blog/payment-gateway-malaysia/">Stripe's fee from 1 February 2027</a>). RM200 divided by RM17 is 11.8, so it covers its running cost from the 12th order each month. At Stripe's fee until 31 January 2027, RM4.15 on this order, it is the 14th order. Add the build cost and any ads before you decide.</p>
<h3>What should you be careful about?</h3>
<ul><li><b>Do not move marketplace buyers across.</b> TikTok Shop counts contact details or web addresses in messages, listings and parcels as redirecting buyers. Lazada gives up to 2 points each time for sharing contact details in a listing or chat, and up to 48 for asking a buyer to order somewhere else (<a href="https://sellercenter.lazada.com.my/helpcenter/s/faq/knowledge?categoryId=1000027823&amp;m_station=faq&amp;questionId=1000148651" rel="noopener">Off Platform Transactions</a>). Bring people in from Google, ads and social media instead.</li>
<li><b>Keep one stock count.</b> If the last dress sells on both, one buyer is let down. Update the count in both places after each sale, or hold a few pieces back.</li>
<li><b>Answer in both places.</b> Two shops mean two inboxes. Decide who checks each one, every day.</li></ul>
<p>Ready for the second step? We quote each online shop on what it needs to do. Our <a href="/web-app-development-malaysia/">web app development page</a> shows the logins, dashboards and card or FPX payments we build.</p>` },
      { id: 'ssm', h: 'Do you need to register an online business with SSM?', html: `<p>Yes, in <a href="https://crmsv.ssm4u.com.my/ssmkb/SSM4UExternal?page=1&amp;language_id=2&amp;name=perniagaan" rel="noopener">Peninsular Malaysia and the Federal Territories</a>. SSM tells owners to <a href="https://www.ssm.com.my/Pages/Services/Registration-of-Business-(ROB)/Registration/Responsibilities%20of%20Owners%20and%20Business%20Partners.pdf" rel="noopener">register within 30 days from the day the business starts</a>. Its <a href="https://www.ssm.com.my/Documents/Ezbiz%20Online%20User%20Guideline/GUIDELINE-FOR-REGISTRATION-OF-NEW-BUSINESS.pdf" rel="noopener">online form</a> even asks if you are an online seller.</p>
<ul><li><b>Where:</b> online, through SSM's <a href="https://www.ssm4u.com.my/" rel="noopener">SSM4U portal</a>.</li>
<li><b>Who can register:</b> a Malaysian citizen or permanent resident, aged 18 or above.</li>
<li><b>Price:</b> RM30 a year under your personal name, or RM60 a year under a trade name. SSM has a <a href="https://www.malaysia.gov.my/en/topics/registering-a-business-" rel="noopener">free scheme</a> for some groups, such as full-time university and college students, B40 entrepreneurs and senior citizens.</li>
<li><b>Time:</b> within 1 working day after SSM receives the application (<a href="https://www.ssm.com.my/Pages/Services/Registration-of-Business-%28ROB%29/EzBiz-Online.aspx" rel="noopener">SSM EzBiz Online</a>, checked on 31 December 2026).</li>
<li><b>If you do not register:</b> it is an offence. The penalty is a fine of up to RM50,000, up to two years in prison, or both (<a href="https://www.ssm.com.my/Pages/Services/Registration-of-Business-(ROB)/Registration/Responsibilities%20of%20Owners%20and%20Business%20Partners.pdf" rel="noopener">SSM’s list of offences</a>).</li>
<li><b>In Sabah and Sarawak:</b> <a href="https://www.malaysia.gov.my/en/topics/registering-a-business-" rel="noopener">sole proprietors register with the local authority</a>.</li></ul>
<p>Registration is not a licence for everything you sell. SSM also tells owners to get any licence, permit or approval their type of business needs, even when it is already registered. Food, cosmetics and medicine are worth checking before you list them.</p>` },
      { id: 'what-to-show', h: 'What must an online seller show by law?', html: `<p>Ten things under the online trade rules, and your registration number if you are registered with SSM. The ten come from the <a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/2587477/PUA%20449%20(2024).pdf" rel="noopener">Consumer Protection (Electronic Trade Transaction) Regulations 2024</a>, in force since 25 December 2024. They define an online marketplace as “any electronic trade platform that is conducted through electronic means by any supplier”. That is wide enough to cover your own website as well as a marketplace shop. Breaking the rules is an offence (regulation 9).</p>
<ol><li>The name of the seller or company.</li>
<li>The website address, if there is one.</li>
<li>An email address and a telephone number.</li>
<li>The address the trade is run from.</li>
<li>The main characteristics of the goods or services.</li>
<li>The full price, including delivery, taxes and any other cost.</li>
<li>How the buyer can pay.</li>
<li>The terms and conditions of the sale.</li>
<li>The estimated delivery time.</li>
<li>The certificate for the safety and health standard, if the authority sets one.</li></ol>
<p><b>Registered with SSM? Show your registered name and number too.</b> For a sole proprietorship or partnership, the rule covers “the business websites, any social media platform or online market place” (<a href="https://www.ssm.com.my/Pages/Legal_Framework/Document/pua-20200505-PUA140.pdf#page=9" rel="noopener">rule 13(2)(b)</a>). A company must show its registered name and company registration number on its websites (<a href="https://www.ssm.com.my/Pages/Legal_Framework/Document/Companies%20Act%202016_as%20at%2031%20January%202025.pdf" rel="noopener">section 30 of the Companies Act 2016</a>). Our company website guide shows <a href="/blog/company-website-malaysia/#company-details">how to write it</a>.</p>
<p>The online trade rules also say that sellers must:</p>
<ul><li>show this information in the national language. Other languages can be added beside it;</li>
<li>let buyers correct a mistake in an order, and confirm that the order was received without undue delay;</li>
<li>take reasonable steps to keep a record of their online sales and advertisements for three years.</li></ul>
<p>On the language rule, TikTok Shop tells its sellers that the ministry “has postponed enforcement of the Bahasa Melayu requirement, and it may be enforced at a later date” (<a href="https://seller-my.tiktok.com/university/essay?knowledge_id=755956737378065&amp;lang=en" rel="noopener">page updated on 24 December 2026</a>). The regulation itself still asks for it, so writing in Bahasa Melayu and English is the easy way to be ready.</p>` },
      { id: 'e-invoice', h: 'Do online sellers need e-Invoice?', html: `<p>Not every seller. An e-Invoice is a digital record that replaces an ordinary invoice. The Inland Revenue Board says “Taxpayers with an annual turnover or revenue of less than RM3,000,000 are exempted from e-Invoice implementation” (<a href="https://www.hasil.gov.my/en/e-invois/pelaksanaan-e-invois-di-malaysia/garis-masa-pelaksanaan-e-invois/" rel="noopener">HASiL timeline</a>, checked on 31 December 2026).</p>
<p>A smaller business is not exempt if a non-individual shareholder (such as a company) or its equivalent, its holding company, a related company or a joint venture has a turnover or revenue of at least RM3 million a year (<a href="https://www.hasil.gov.my/wp-content/uploads/IRBM-e-Invoice-Guideline.pdf" rel="noopener">e-Invoice Guideline 4.8</a>, 1.6.10).</p>
<h3>What if your shop grows past RM3 million?</h3>
<p>You don't have to start the next day. If you open in 2026 or later and expect less than RM3 million in your first year, e-Invoice starts on 1 January of the second year after the year you reach RM3 million (same guideline, 1.5). <b>Example:</b> you reach it in 2027, so you start on 1 January 2029.</p>
<p>Must you issue e-Invoices already, with a turnover of up to RM5 million? Until 31 December 2027 you may put all your sales into combined e-Invoices, even when a buyer asks for their own. The Inland Revenue Board says it will not prosecute over the e-Invoice rules in that time if you do this, for your sales and for any self-billed e-Invoices (<a href="https://www.hasil.gov.my/wp-content/uploads/IRBM-e-Invoice-Specific-Guideline.pdf" rel="noopener">Specific Guideline 4.10</a>, part 16).</p>
<p>On a local marketplace, the platform gives the buyer an e-Invoice if they ask for one, or else a receipt, and issues a self-billed e-Invoice to you for the sale (<a href="https://www.hasil.gov.my/wp-content/uploads/IRBM-e-Invoice-Specific-Guideline.pdf" rel="noopener">Specific Guideline 4.10</a>, 14.4 and 14.5). On your own website, plan how receipts will work before you open.</p>` },
    ],
    faqs: [
      { q: 'Can I sell on a marketplace and my own website at the same time?', a: 'Yes. Keep one stock count, and do not send marketplace buyers to your website to order, because Shopee, Lazada and TikTok Shop all list moving a sale off the platform as a violation.' },
      { q: 'Is it free to open a shop on Shopee, Lazada or TikTok Shop?', a: 'Shopee lists 0% registration and listing fees for local sellers outside Shopee Mall. TikTok Shop says “You pay only when you make a sale”. Lazada takes no commission from new sellers for their first 120 days. Selling still costs you a share of each sale (checked on 31 December 2026).' },
      { q: 'Which e-commerce platform has the lowest fees in Malaysia?', a: 'It depends on what you sell. On a RM100 dress with no paid programme, Shopee and TikTok Shop were within RM1 of each other on 31 December 2026. Lazada’s rate was higher, but it includes vouchers that cost extra on the other two. With their voucher programmes, Shopee takes RM23.41 and TikTok Shop RM22.11 on an ordinary day. Compare that with Lazada’s RM21.06 plus its transaction fee, which sellers can see in Seller Center. Look up your own category on all three.' },
      { q: 'Can I send WhatsApp messages to people who bought from my marketplace shop?', a: 'No, not with the details from their order. TikTok Shop and Lazada list contacting buyers outside their own channels as a violation. Shopee lists directing transactions outside its platform as one. Answer buyers in the platform’s own chat, and build your own list from people who contact you directly.' },
      { q: 'Do I need a company to start selling online?', a: 'No. SSM also registers a business under one person’s name or a trade name, for RM30 or RM60 a year. Setting up a company is a separate registration.' },
    ],
    cta: { pill: 'XpertForge', title: 'Ready for a shop of your own?', href: '/contact/', label: 'Get a quote' },
    related: ['ecommerce-website-malaysia', 'payment-gateway-malaysia', 'landing-page-lead-generation'],
  },
  // We do not build WordPress websites, and the first lines say so. Fair to WordPress: it can be fast, safe and private, and is often the better choice.
  // This guide owns "WordPress or custom", WordPress.org or WordPress.com, taking over and leaving. The upkeep steps stay in
  // website-maintenance-malaysia (#wordpress), shop costs in ecommerce-website-malaysia, builders in website-builder-or-web-designer-malaysia.
  // Sources, read again on 31 Dec 2026: WordPress.org (about, licence, features, requirements, export screen, roles), WordPress.com (com-vs-org guide,
  // reviewed 23 Dec 2026; export guide, 2 Dec 2026; plugins guide, 2 Dec 2026), WooCommerce pricing, Google Search Central (site moves).
  // No WordPress.com plan price is quoted: link to its pricing page instead. What we do comes from packages.ts.
  {
    slug: 'wordpress-web-design-malaysia', tag: 'WordPress or custom', art: 'plugin', date: '2026-12-31',
    h1: 'WordPress web design in Malaysia: when does it suit you?',
    title: 'WordPress Web Design in Malaysia: When Does It Suit You?',
    description: 'WordPress web design in Malaysia, explained by a team that builds custom websites. See when WordPress is better, what to ask a designer and how to leave.',
    card: 'We don’t build on WordPress, and it is still the better choice for some businesses. See if yours is one, and what to ask first.',
    short: 'We don’t build WordPress websites: we write websites in code. WordPress is still the better choice if you want to change pages yourself on a screen, publish often, or have many designers to choose from later. A custom website suits you better if you want fewer parts to keep updated, do not need to edit pages yourself, or need a function that no plugin does well.',
    sections: [
      { id: 'choose-wordpress', h: 'When is WordPress the better choice?', html: `<p>When you or your staff want to change pages yourselves, often, on a screen. WordPress is free software for building and running a website. You log in, write a page and publish it, without touching code. It says it <a href="https://wordpress.org/about/features/" rel="noopener">powers more than 43% of the web</a>, so it is a normal, proven choice.</p>
<p>Two words come up in every quote. A <b>theme</b> is the design template the pages use. A <b>plugin</b> is an add-on that gives the website a new function, such as a contact form or a booking calendar.</p>
<p>Pick WordPress when most of these are true:</p>
<ul class="bcheck"><li>You or your staff will change pages every week, and want to do it on a screen.</li>
<li>Several people write for the site, and each needs their own login. WordPress has <a href="https://wordpress.org/documentation/article/roles-and-capabilities/" rel="noopener">separate roles</a> for administrators, editors, authors and more.</li>
<li>What you need is common, such as a blog, an events list or a members’ area, and a plugin already does it.</li>
<li>You want many designers and developers to choose from if you change company.</li>
<li>You already have a WordPress website that works, and someone looks after it.</li></ul>
<div class="btip"><b>Example</b>A training centre in Kuala Lumpur adds new course dates every week. Three staff members write the pages. WordPress lets each of them log in and publish without waiting for a developer. That is worth more to them than a site with fewer parts.</div>
<p>A WordPress website can be fast, secure and private when it is built with care and kept up to date. If a company tells you that WordPress is slow or unsafe by nature, ask them to show you why.</p>` },
      { id: 'choose-custom', h: 'When is a custom website the better choice?', html: `<p>When your pages change rarely, and you would rather hand each change to someone. A custom website is written for you in code, with no theme to buy and no plugins to add. Pick it when most of these are true:</p>
<ul class="bcheck"><li>Your pages change once or twice a month or less, and you would rather send the change to someone.</li>
<li>You want fewer parts that need updates at all. (If you only want someone else to do them, WordPress.com or a WordPress designer can too.)</li>
<li>You need something unusual, such as a price calculator with your own rules, and no plugin does it well. A developer can write one for WordPress too, so ask for both prices.</li>
<li>You want only the code your pages need, with no theme and no plugins.</li></ul>
<div class="btable fit" tabindex="0" role="region" aria-label="WordPress and a custom website compared"><table><thead><tr><th scope="col">Compare</th><th scope="col">WordPress</th><th scope="col">Custom website, the way we build it</th></tr></thead><tbody>
<tr><th scope="row">Changing pages</th><td>You edit them yourself, on a screen</td><td>In code. No drag-and-drop screen</td></tr>
<tr><th scope="row">Adding a function</th><td>Often a plugin, free or paid</td><td>Written for you, and quoted</td></tr>
<tr><th scope="row">Keeping it updated</th><td>WordPress, theme and plugins need updates. WordPress<wbr>.com does them for you</td><td>No plugins to update. Hosting and domain name still need care</td></tr>
<tr><th scope="row">Next person</th><td>Many people know WordPress</td><td>Must be able to work with code</td></tr>
<tr><th scope="row">Start-up cost</th><td>Free software, plus hosting, domain name, design and any paid theme or plugins</td><td>A build price, then hosting and domain name</td></tr>
</tbody></table></div>
<p>So a custom website from us has two real costs: you cannot edit it on a screen, and the next person must know code. XpertRank™ is our optional monthly SEO service. ${buyer.edits} ${basic.name} covers ${nEdits(basic)} on-page SEO edits a month, so pages that change every week suit WordPress better. If either point bothers you, choose WordPress. If not, see <a href="/website-development/">what our custom websites include</a> and the prices.</p>
<p>Not sure you need a designer at all? Our guide to <a href="/blog/website-builder-or-web-designer-malaysia/">website builders and web designers</a> starts one step earlier.</p>` },
      { id: 'org-or-com', h: 'Is it WordPress.org or WordPress.com?', html: `<p>Both run on the same software. The difference is who runs the hosting. Ask your designer which one your quote is for, because it changes what you pay and what you look after. Already have a WordPress website? Enter its address in WordPress.com’s <a href="https://wordpress.com/site-profiler" rel="noopener">Site Profiler</a> to see who hosts it.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="WordPress.org and WordPress.com compared"><table><thead><tr><th scope="col">Compare</th><th scope="col">WordPress<wbr>.org</th><th scope="col">WordPress<wbr>.com</th></tr></thead><tbody>
<tr><th scope="row">What it is</th><td>Free software you put on hosting you choose</td><td>A company that hosts WordPress for you</td></tr>
<tr><th scope="row">What you pay</th><td>Hosting and a domain name, each year</td><td>A free plan, or a paid plan with hosting in it</td></tr>
<tr><th scope="row">Updates and backups</th><td>You, your designer or your host</td><td>Handled for you</td></tr>
<tr><th scope="row">Plugins</th><td>Any you like</td><td>On any paid plan. Some are blocked</td></tr>
<tr><th scope="row">Support</th><td>Your host, your designer or a public forum</td><td>Its own team, on paid plans</td></tr>
</tbody></table></div>
<p>This comes from WordPress.com’s own <a href="https://wordpress.com/support/com-vs-org/" rel="noopener">comparison guide</a>, reviewed on 23 December 2026. It sells one of the two, so read it with that in mind. It also says you can move a site from one to the other.</p>
<h3>What does WordPress cost?</h3>
<p>The WordPress.org software costs nothing. You pay for what goes around it: hosting, a domain name, the design work, and any paid theme or plugins. For WordPress.com, see today’s plans on its <a href="https://wordpress.com/pricing/" rel="noopener">pricing page</a>.</p>
<p>For a shop, WooCommerce is a free plugin, but hosting and any paid extensions cost extra. Its <a href="https://woocommerce.com/pricing/" rel="noopener">pricing page</a> puts hosting at “$25 – $350/month for most stores”, in US dollars, and says it grows with traffic (checked on 31 December 2026). A small website without a shop may need less, so ask for the renewal price too. Our <a href="/blog/ecommerce-website-malaysia/">ecommerce website guide</a> has more figures, and compares other ways to build a shop.</p>` },
      { id: 'look-after', h: 'What will you look after yourself?', html: `<p>With WordPress.org, somebody has to do these five jobs. Agree on a name for each one before the website goes live.</p>
<ul><li><b>Backups</b>, and a test that one can be put back.</li>
<li><b>Updates</b> to WordPress, the theme and every plugin. Most sites install small and security updates to WordPress by themselves. For a bigger one, WordPress says to <a href="https://wordpress.org/documentation/article/updating-wordpress/" rel="noopener">back up first, and check that your theme and plugins work with the new version</a>.</li>
<li><b>Logins:</b> a strong password for each person, and old accounts removed.</li>
<li><b>Hosting</b> that keeps up. WordPress publishes <a href="https://wordpress.org/about/requirements/" rel="noopener">what it recommends</a>: a version of PHP (the language it runs on), a database version and HTTPS (a secure connection). Ask your host if your plan meets all three.</li>
<li><b>Renewals</b> for the hosting, the domain name and any paid plugins.</li></ul>
<p>Our maintenance guide explains <a href="/blog/website-maintenance-malaysia/#wordpress">what a WordPress website needs</a> and why. If nobody on your side can take this on, pay your designer or host to do it, use WordPress.com, or choose a website with fewer parts.</p>` },
      { id: 'take-over', h: 'Who can take over your WordPress website later?', html: `<p>Almost any WordPress developer can, if you hold the right things. The licence helps you here: WordPress gives everyone the <a href="https://wordpress.org/about/" rel="noopener">freedom to run, study, change and share the software</a>, so no single company controls it.</p>
<p>What makes a take-over hard is a missing login, a paid plugin in someone else’s name, or a theme that only its maker understands. Ask for this list on launch day:</p>
<ul class="bcheck"><li>Your own login with the Administrator role. WordPress <a href="https://wordpress.org/documentation/article/roles-and-capabilities/" rel="noopener">describes it</a> as “somebody who has access to all the administration features within a single site”.</li>
<li>The hosting account and the domain name, both in the name of your business.</li>
<li>The name of the theme, and whether it was bought or made for you.</li>
<li>A list of every plugin, what it does, and who pays for its licence.</li>
<li>A full backup, meaning the files and the database, saved somewhere outside the hosting account.</li></ul>
<p>With these five, you can change designers without starting again. Without them, you may have to rebuild a website that you already paid for.</p>` },
      { id: 'ask-a-designer', h: 'What should you ask a WordPress web designer?', html: `<p>Send the same eight questions to every WordPress designer on your list:</p>
<ol><li>Is this WordPress.org or WordPress.com, and whose name is the account in?</li>
<li>Will you use a bought theme, a page builder (a plugin for laying out pages) or a theme made for us?</li>
<li>Which plugins will the site need, and what is each one for?</li>
<li>Which of them are paid, what do they cost each year, and whose licence is it?</li>
<li>Who installs the updates after launch, and how do you test them first?</li>
<li>Where are the backups, and have you put one back before?</li>
<li>Will I have an Administrator login from day one?</li>
<li>If we stop working together, what exactly do you hand over?</li></ol>
<p>Listen for clear answers in plain words. A long plugin list is not a bad sign by itself, but the designer should be able to say what each one does for you.</p>
<p>For the questions that apply to any company, WordPress or not, use our checklist on <a href="/blog/choose-web-design-company-malaysia/">choosing a web design company in Malaysia</a>.</p>` },
      { id: 'leaving', h: 'How do you move away from WordPress?', html: `<p>First ask if you need to. If the website works and someone looks after it, the money may be better spent on new pages. If you do move, take these five steps:</p>
<ol><li><b>List your page addresses.</b> Write down every one before anything changes, so each page can keep its address or be sent to its new one.</li>
<li><b>Export the words.</b> In WordPress, open Tools, then Export. The file holds your <a href="https://wordpress.org/documentation/article/tools-export-screen/" rel="noopener">posts, pages, comments, categories and tags</a>.</li>
<li><b>Save the rest yourself.</b> WordPress.com says its export file has <a href="https://wordpress.com/support/export/" rel="noopener">links to your images, not the images themselves</a>, and leaves out the theme, the design and the plugins. On its Business and Commerce plans you can also download a full backup. Download your photos, and save form entries, orders and customer details separately.</li>
<li><b>Check where your domain name and business email live.</b> If the <a href="/blog/register-domain-name-malaysia/">domain name</a> is registered through the old hosting account or in your designer’s name, have it moved into your business’s name first, and keep renewing it. If your mailboxes are on the same hosting as the website, set them up with an email service and copy the old messages across first. When that hosting is closed, the mailboxes go too.</li>
<li><b>Leave the old website running until the new one is checked.</b> Open the pages, send a test enquiry and compare the photos before you close the old hosting.</li></ol>
<p>Keep your page addresses the same where you can. If one has to change, a permanent redirect sends visitors and Google to the new page. Google says to keep redirects “for as long as possible, generally at least 1 year” (<a href="https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes" rel="noopener">Google Search Central</a>). Our <a href="/blog/website-redesign-malaysia/#google">website redesign guide</a> shows how to protect your Google rankings, step by step.</p>
<div class="btip"><b>Tip</b>Do the export today, even if you are staying. It takes minutes, and you will have your own copy of the words on every page you have written.</div>` },
    ],
    faqs: [
      { q: 'Do you build WordPress websites?', a: 'No. We write websites in code, with no WordPress and no plugins. If WordPress suits you better, choose a designer who works with it every day, and use the eight questions in this guide.' },
      { q: 'Is WordPress free?', a: 'The software is free. You still pay for hosting, a domain name, the design work and any paid theme or plugins. WordPress.com is a separate hosting service with a free plan and paid plans.' },
      { q: 'Is WordPress good for SEO?', a: 'Yes, it can be. WordPress says it is optimized for search engines right out of the box, and plugins can add more control. Clear pages that answer what people search for matter on WordPress and on a custom website alike.' },
      { q: 'Is a custom website safer than WordPress?', a: 'It has fewer parts to keep updated when it runs without a login page, a database or plugins. That does not make WordPress unsafe. A well-kept WordPress website is a better choice than a neglected custom one.' },
      { q: 'Can I keep my Google position if I leave WordPress?', a: 'Nobody can promise that. You lower the risk by keeping your page addresses, titles and useful text, and by sending any changed address to its new page with a permanent redirect.' },
    ],
    cta: { pill: 'XpertForge', title: 'Is a custom website the better fit for you?', href: '/website-development/', label: 'See what is included' },
    related: ['website-builder-or-web-designer-malaysia', 'website-maintenance-malaysia', 'choose-web-design-company-malaysia'],
  },
  // We do not run ads. The landing page package includes Google Ads ACCOUNT setup; the client makes the campaign and pays Google (Suhen, 25 Dec 2026).
  // Every Google fact was read again on Google's own pages on 31 Dec 2026. No Malaysian click price is given: we have not found one with a source and date we could check,
  // so the reader gets their own figure in Keyword Planner. The Example budget uses labelled example figures only; its sums are 30 x 2 = 60,
  // 30 x 30.4 = 912, 912 / 3 = 304, 304 / 20 = 15 (rounded down from 15.2), 15 / 3 = 5 and 912 / 5 = 182.40 (shown as about RM182); 5 x 1,000 = 5,000. Backwards: 5 x 3 x 20 = 300, 300 x 3 = 900, 900 / 30.4 = 29.61 (shown as about RM30). Change one, redo all.
  // Malaysia is on Google's list of countries where prepay is not available (payment settings page, 31 Dec 2026): never offer prepay as a choice.
  // The small prepayment to verify a new account is separate (sign-up page, 31 Dec 2026): the landing page says the same, so change both together.
  // Tax: one sentence only, from Google's own tax page (manager, 25 Dec). google-keyword-planner-malaysia owns the Keyword Planner steps: link, never repeat.
  {
    slug: 'google-ads-price-malaysia', tag: 'Google Ads', art: 'adclick', date: '2026-12-31',
    h1: 'Google Ads Price in Malaysia: What You Pay and How to Set a Budget',
    title: 'Google Ads Price in Malaysia: What You Pay and How to Budget',
    description: 'Google Ads has no fixed price in Malaysia: Search ads can be billed by the click. See how the daily budget and monthly limit work, the three bills and an Example budget.',
    card: 'There is no fixed price. For Search ads billed by the click, see how the daily budget and monthly limit work, the three bills to plan for and an Example budget in ringgit.',
    short: `Google Ads has no fixed price. For Google Search ads billed by the click, you set an average daily budget and pay for each click. For most campaigns, Google caps the month at 30.4 times that daily budget, for each campaign. Plan for three separate bills: Google for the clicks, a person to manage the ads if you want one, and the page the clicks land on. SEOXpert does not run ads. We build the page.`,
    sections: [
      { id: 'what-google-ads-cost', h: 'How much do Google Ads cost in Malaysia?', html: `<p>There is no price list. Google says: "There is no single price tag for Google advertising costs because the platform does not use a flat fee or monthly subscription" (<a href="https://business.google.com/us/resources/articles/how-much-google-ads-cost/" rel="noopener">Google Ads: how much does Google Ads cost?</a>). You choose the amount: "With Google Ads, you decide how much you spend on your campaigns" (<a href="https://business.google.com/en-all/google-ads/campaign-budget/" rel="noopener">Google Ads: budget and cost</a>).</p>
<p>This guide is about ads on Google Search that you pay for by the click. In Google's words, "Cost-per-click (CPC) bidding means that you pay for each click on your ads" (<a href="https://support.google.com/google-ads/answer/116495?hl=en" rel="noopener">Google Ads Help: cost-per-click</a>). Other ways to pay exist, such as paying for views of a video ad (<a href="https://support.google.com/google-ads/answer/2459326?hl=en" rel="noopener">bidding basics</a>).</p>
<p><b>SEOXpert does not run ads.</b> Our ${landing.name} package includes Google Ads setup, which means we set up your Google Ads account. You make the campaign yourself and you pay Google directly. What we build is the page your clicks land on.</p>` },
      { id: 'daily-budget-monthly-limit', h: 'How do the daily budget and the monthly limit work?', html: `<p>You give each campaign an average daily budget. Google does not spend exactly that amount every day. It spends more on busy days and less on quiet ones, inside two limits. Its help page says "you will never pay more than":</p>
<ul><li><b>On one day:</b> "Your daily spending limit (two times your average daily budget for most campaigns) on any particular day."</li>
<li><b>In one month:</b> "Your monthly spending limit (30.4 times your average daily budget for most campaigns) in any particular month."</li></ul>
<p>The 30.4 is the average number of days in a month (<a href="https://support.google.com/google-ads/answer/6385083?hl=en" rel="noopener">Google Ads Help: about average daily budgets</a>). The limits apply to each campaign, not to your whole account.</p>
<div class="btable" tabindex="0" role="region" aria-label="Example of the daily and monthly limits in ringgit"><table><thead><tr><th scope="col">Example</th><th scope="col">Sum</th><th scope="col">Amount</th></tr></thead><tbody>
<tr><th scope="row">Average daily budget you set</th><td>Your choice</td><td>RM30</td></tr>
<tr><th scope="row">Daily spending limit</th><td>RM30 x 2</td><td>RM60</td></tr>
<tr><th scope="row">Monthly spending limit</th><td>RM30 x 30.4</td><td>RM912</td></tr>
</tbody></table></div>
<p>If the ads are shown so much that the cost goes past a limit, you do not pay the extra: "Google will cover the difference" (<a href="https://support.google.com/google-ads/answer/10486637?hl=en" rel="noopener">Google Ads Help: about spending limits</a>).</p>
<h3>Can you change it or stop?</h3>
<p>Yes. "You can set and edit your average daily budget at any time." On the day of a change, the daily limit "<a href="https://support.google.com/google-ads/answer/10486637?hl=en" rel="noopener">uses the highest average daily budget you chose for that day</a>". For the rest of that month, you pay at most your new daily budget times the days left. You can also pause a campaign, and "Pausing or removing a campaign will stop its ads from showing" (<a href="https://support.google.com/google-ads/answer/2404259?hl=en" rel="noopener">Google Ads Help: pause a campaign</a>).</p>
<h3>When does Google charge you?</h3>
<p>Normally after the clicks. With the postpay setting, "After your ads run, Google Ads automatically charges your payment method", on the first day of each month or when your costs reach an amount called your payment threshold. Malaysia is on Google's list of countries where prepay, the setting for paying before your ads run, is not available (<a href="https://support.google.com/google-ads/answer/2375432?hl=en" rel="noopener">Google Ads Help: payment settings</a>).</p>
<p>You can still pay some money in early if you want to. Google may also ask for a small prepayment when you open the account, to verify it. Google says this payment "will be used to fund future advertising costs and the amount is fully refundable if you request a refund or close your account" (<a href="https://support.google.com/google-ads/answer/6366720?hl=en" rel="noopener">Google Ads Help: how to sign up</a>).</p>
<p>Google's tax page says Google Ads sales in Malaysia are subject to a sales and services tax (SST) of 8%, for accounts with a Malaysian business address (<a href="https://support.google.com/google-ads/answer/2375370?hl=en" rel="noopener">Google Ads Help: taxes in your country</a>).</p>` },
      { id: 'what-moves-click-price', h: 'What moves the price of a click?', html: `<p>Each search runs an auction, so the price of a click is not fixed either. Your bid is the most you are willing to pay for a click, and Google says "you'll often be charged less - sometimes much less" (<a href="https://support.google.com/google-ads/answer/116495?hl=en" rel="noopener">Google Ads Help: cost-per-click</a>). You can set bids yourself, or let Google set them for you within your budget.</p>
<p>Google lists six things that decide which ads show and in what order (<a href="https://support.google.com/google-ads/answer/1722122?hl=en" rel="noopener">Google Ads Help: about Ad Rank</a>):</p>
<ol><li><b>Your bid</b></li>
<li><b>The quality of your ads and landing page</b></li>
<li><b>The Ad Rank thresholds,</b> a minimum an ad must reach to show</li>
<li><b>The competitiveness of an auction</b></li>
<li><b>The context of the person's search,</b> such as their words, location, device and the time</li>
<li><b>The expected impact from your ad assets and other ad formats,</b> such as a phone number or extra links</li></ol>
<p>The same list sets the price. Google says "you only pay what's minimally required to clear the Ad Rank thresholds and beat the Ad Rank of the competitor immediately below you" (<a href="https://support.google.com/google-ads/answer/6297?hl=en" rel="noopener">Google Ads Help: actual cost-per-click</a>). You control three of the six: your bid, the quality of your ad and page, and the extras you add to the ad. Better quality can lower the price: "By focusing on quality, you can often pay less to win your auction compared to competitors" (<a href="https://business.google.com/us/resources/articles/how-much-google-ads-cost/" rel="noopener">Google Ads: how much does Google Ads cost?</a>).</p>
<h3>What you can control</h3>
<ul class="bcheck"><li><b>The keywords you choose.</b> Competition moves the price. Google's example: "Industries with high value customers, like legal services or real estate, often see higher bids" (<a href="https://business.google.com/us/resources/articles/how-much-google-ads-cost/" rel="noopener">Google Ads: how much does Google Ads cost?</a>).</li>
<li><b>How wide each keyword matches.</b> With broad match, "Ads may show on searches that are related to your keyword", so you pay for more kinds of searches. Broad match is the default, so you get it unless you change it (<a href="https://support.google.com/google-ads/answer/7478529?hl=en" rel="noopener">Google Ads Help: keyword matching</a>).</li>
<li><b>The searches you block.</b> "Negative keywords let you exclude search terms from your campaigns" (<a href="https://support.google.com/google-ads/answer/2453972?hl=en" rel="noopener">Google Ads Help: negative keywords</a>).</li>
<li><b>Where and when your ads show.</b> Google's cost article says targeting choices "(like location or audience) also play a significant role in determining final costs" (<a href="https://business.google.com/us/resources/articles/how-much-google-ads-cost/" rel="noopener">Google Ads: how much does Google Ads cost?</a>).</li>
<li><b>The page the click lands on.</b> Google scores "How relevant and useful your landing page is to people who click your ad" as one of the three parts of Quality Score, with expected clickthrough rate and ad relevance (<a href="https://support.google.com/google-ads/answer/6167118?hl=en" rel="noopener">Google Ads Help: Quality Score</a>).</li></ul>
<p>Quality Score itself is a report from 1 to 10 that helps you spot weak ads. Google says it "is not an input in the ad auction": the auction measures quality fresh each time. To make the page stronger, read our guide to <a href="/blog/landing-page-lead-generation/">landing page lead generation</a>.</p>` },
      { id: 'three-bills', h: 'What are the three separate bills?', html: `<p>Advertising on Google can mean up to three bills.</p>
<div class="btable" tabindex="0" role="region" aria-label="The three bills of advertising on Google"><table><thead><tr><th scope="col">Bill</th><th scope="col">Who you pay</th><th scope="col">What it covers</th><th scope="col">How it is charged</th></tr></thead><tbody>
<tr><th scope="row">1. The clicks</th><td>Google</td><td>Each click on your ad</td><td>To the payment method in your account, up to the monthly limit of each campaign, before any tax</td></tr>
<tr><th scope="row">2. Running the ads</th><td>Yourself in time, or a freelancer or agency</td><td>Setting up campaigns, choosing keywords, checking results</td><td>Set by that person. Ask for the fee in writing</td></tr>
<tr><th scope="row">3. The page</th><td>Whoever builds it</td><td>The page the click lands on</td><td>The build is usually paid once. Ask about the domain name and hosting</td></tr>
</tbody></table></div>
<p>For bill 2, ask two questions before you sign: is the fee a fixed amount or a share of what you spend, and is Google's bill inside the quote or on top of it? We do not run ads, so we do not charge this bill.</p>
<p>For bill 3, our ${landing.name} package includes ${landingList}. The <a href="/packages/">packages page</a> shows its price today. Google Ads setup here means your account, not a campaign. The domain name is separate: you pay for it, and it is registered in your name. ${buyer.hosting} XpertRank is our optional monthly SEO service. ${buyer.handover}</p>` },
      { id: 'example-budget', h: 'What does an Example budget look like in ringgit?', html: `<p>This sum shows how to check whether ads are worth it for you. Every figure in it is an Example, not a market price. Put your own figures in.</p>
<div class="btable" tabindex="0" role="region" aria-label="Example Google Ads budget in ringgit"><table><thead><tr><th scope="col">Step</th><th scope="col">Example figure</th><th scope="col">Sum</th><th scope="col">Result</th></tr></thead><tbody>
<tr><th scope="row">Average daily budget</th><td>RM30</td><td>RM30 x 30.4</td><td>At most RM912 a month for clicks, before any tax</td></tr>
<tr><th scope="row">Price of a click</th><td>RM3</td><td>RM912 ÷ RM3</td><td>304 clicks</td></tr>
<tr><th scope="row">Clicks that become enquiries</th><td>1 in 20</td><td>304 ÷ 20</td><td>About 15 enquiries</td></tr>
<tr><th scope="row">Enquiries that become customers</th><td>1 in 3</td><td>15 ÷ 3</td><td>5 customers</td></tr>
<tr><th scope="row">Cost of each customer</th><td>From the rows above</td><td>RM912 ÷ 5</td><td>About RM182</td></tr>
</tbody></table></div>
<p>Now compare RM182 with the profit one customer brings you. If a job leaves you RM150, these Example ads lose money. If it leaves you RM1,000, five customers leave you RM5,000 against RM912 for clicks. Take off the tax, the page and any management fee before you decide.</p>
<h3>How do you set your own budget?</h3>
<p>Do the sum backwards, from the customers you want to the daily budget. If you already know the most you can spend in a month, keep some back for tax, then divide the rest by 30.4.</p>
<div class="btip"><b>Example</b>You want 5 new customers a month. 5 customers x 3 enquiries each x 20 clicks each = 300 clicks. 300 clicks x RM3 = RM900 a month. RM900 ÷ 30.4 = about RM30 a day.</div>
<div class="btip"><b>Where your own figures come from</b>The click price comes from Keyword Planner, as the next section shows. Once your ads run, the rest comes from your own records: count the clicks, the enquiries from those clicks, and the customers from those enquiries.</div>` },
      { id: 'keyword-planner-estimates', h: 'How do you see price estimates for your own keywords?', html: `<p>Use Keyword Planner, the planning tool inside Google Ads. You need a Google Ads account with your billing details and a campaign first. Google adds: "If your account is using Smart Mode, you'll need to switch it to Expert Mode" (<a href="https://business.google.com/en-all/ad-tools/keyword-planner/" rel="noopener">Google Ads: Keyword Planner</a>). If you do not want ads to run yet, <a href="https://support.google.com/google-ads/answer/2404259?hl=en" rel="noopener">pause that campaign</a>.</p>
<p>Set the location to Malaysia, then read these figures:</p>
<ul><li><b>Top of page bid (low range):</b> near the low end of what advertisers have paid to show at the top of the page.</li>
<li><b>Top of page bid (high range):</b> near the high end.</li>
<li><b>Average cost-per-click,</b> on the Forecast page: "The average amount you might pay for a click".</li></ul>
<p>In your own sum, use the average cost-per-click when the tool shows one. If not, use a figure between the two bids. All three are estimates, not the price you will be charged, and the bids can be missing for keywords with little past bid data (<a href="https://support.google.com/google-ads/answer/3022575?hl=en" rel="noopener">Google Ads Help: Keyword Planner forecasts</a>).</p>
<p>We give no average click price for Malaysia, because we have not found one with a source and date we could check. Our <a href="/blog/google-keyword-planner-malaysia/">Google Keyword Planner guide</a> shows each step and how to read the numbers.</p>` },
      { id: 'seo-or-ads', h: 'Should you start with SEO or with Google Ads?', html: `<p>Ads buy visits now and stop when the budget stops. SEO earns visits from the normal search results, where "Google doesn't accept payment to rank pages higher, and ranking is done programmatically" (<a href="https://developers.google.com/search/docs/fundamentals/how-search-works" rel="noopener">Google Search Central: how Search works</a>). It takes longer and nobody can promise a place, but you do not pay for each click.</p>
<div class="btable" tabindex="0" role="region" aria-label="When to start with Google Ads and when to start with SEO"><table><thead><tr><th scope="col">Start with Google Ads when</th><th scope="col">Start with SEO when</th></tr></thead><tbody>
<tr><td>You want to be seen this month and can pay for each click</td><td>You can wait for results to build</td></tr>
<tr><td>You have one clear offer, a season or a launch</td><td>People search for your service all year</td></tr>
<tr><td>You want to test whether an offer sells before you build more</td><td>You already know what sells and want steady visits</td></tr>
<tr><td>The profit on one customer is well above your cost for each customer</td><td>Your margins are too thin to pay for each click</td></tr>
</tbody></table></div>
<p>You can do both: ads for the first enquiries, and SEO to build visits you do not pay for by the click. Either way, the page decides how many visitors get in touch. Read <a href="/blog/seo-malaysia-guide/">how SEO works in Malaysia</a> for the slower route.</p>` },
      { id: 'before-you-spend', h: 'What should you have ready before you spend?', html: `<ul class="bcheck"><li><b>One page for one offer,</b> with a clear way to get in touch</li>
<li><b>A way to count the enquiries your ads bring,</b> so you can do the sum above with real figures</li>
<li><b>A daily budget you can keep up for a full month,</b> from the sum above</li>
<li><b>A Google Ads account in your business's own name,</b> with your own payment method</li>
<li><b>A short list of searches you do not want,</b> to add as negative keywords</li></ul>
<p>Need the page? See the ${landing.name} package on our <a href="/packages/">XpertForge packages</a> page.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>The facts about Google Ads come from Google's own pages, read on 31 December 2026. Google's examples are in US dollars. The ringgit examples and the checklists are our own, and every Example figure is there to show the sum, not a market price. Rules and screens change, so follow what Google shows on the day.</p>
<ul><li><a href="https://business.google.com/us/resources/articles/how-much-google-ads-cost/" rel="noopener">Google Ads: how much does Google Ads cost?</a></li>
<li><a href="https://business.google.com/en-all/google-ads/campaign-budget/" rel="noopener">Google Ads: budget and cost</a></li>
<li><a href="https://support.google.com/google-ads/answer/116495?hl=en" rel="noopener">Google Ads Help: cost-per-click (CPC)</a>, <a href="https://support.google.com/google-ads/answer/6297?hl=en" rel="noopener">actual cost-per-click</a> and <a href="https://support.google.com/google-ads/answer/2459326?hl=en" rel="noopener">bidding basics</a></li>
<li><a href="https://support.google.com/google-ads/answer/6385083?hl=en" rel="noopener">Google Ads Help: about average daily budgets</a></li>
<li><a href="https://support.google.com/google-ads/answer/10486637?hl=en" rel="noopener">Google Ads Help: about spending limits</a></li>
<li><a href="https://support.google.com/google-ads/answer/2404259?hl=en" rel="noopener">Google Ads Help: enable, pause or remove a campaign</a></li>
<li><a href="https://support.google.com/google-ads/answer/2375432?hl=en" rel="noopener">Google Ads Help: about payment settings</a> and <a href="https://support.google.com/google-ads/answer/6366720?hl=en" rel="noopener">how to sign up</a></li>
<li><a href="https://support.google.com/google-ads/answer/2375370?hl=en" rel="noopener">Google Ads Help: taxes in your country</a></li>
<li><a href="https://support.google.com/google-ads/answer/1722122?hl=en" rel="noopener">Google Ads Help: about Ad Rank</a></li>
<li><a href="https://support.google.com/google-ads/answer/6167118?hl=en" rel="noopener">Google Ads Help: about Quality Score</a></li>
<li><a href="https://support.google.com/google-ads/answer/7478529?hl=en" rel="noopener">Google Ads Help: keyword matching options</a> and <a href="https://support.google.com/google-ads/answer/2453972?hl=en" rel="noopener">negative keywords</a></li>
<li><a href="https://business.google.com/en-all/ad-tools/keyword-planner/" rel="noopener">Google Ads: Keyword Planner</a> and <a href="https://support.google.com/google-ads/answer/3022575?hl=en" rel="noopener">Keyword Planner forecasts</a></li>
<li><a href="https://developers.google.com/search/docs/fundamentals/how-search-works" rel="noopener">Google Search Central: how Google Search works</a></li></ul>` },
    ],
    faqs: [
      { q: 'Is there a fixed price for Google Ads in Malaysia?', a: 'No. Google says there is no single price tag, because Google Ads does not use a flat fee or monthly subscription. For Google Search ads billed by the click, you set an average daily budget and pay for each click.' },
      { q: 'Can Google charge more than my daily budget?', a: 'On a single day, yes: for most campaigns up to two times the highest average daily budget you chose for that day. Over a month, the limit for most campaigns is 30.4 times your average daily budget. Both limits are for each campaign.' },
      { q: 'How much is one click on Google Ads in Malaysia?', a: 'It differs for every keyword, and each search runs its own auction. Read your own keywords in Keyword Planner, which opens once your Google Ads account has billing details and a campaign and is in Expert Mode. Set the location to Malaysia. Where Google has enough past data, it shows a low and a high top of page bid.' },
      { q: 'Does SEOXpert run Google Ads campaigns?', a: `No, we do not run ads. Our ${landing.name} package includes Google Ads setup, which means we set up your Google Ads account. You make the campaign and pay Google directly.` },
      { q: 'Can I stop Google Ads when I want?', a: 'Yes. You can edit your average daily budget at any time. Google says pausing a campaign stops your ads from showing and prevents you from accruing further charges.' },
    ],
    cta: { pill: 'XpertForge', title: 'One focused page for your Google Ads clicks', href: '/packages/', label: 'See the Landing page package' },
    related: ['google-keyword-planner-malaysia', 'landing-page-lead-generation', 'landing-page-examples-malaysia'],
  },
  // Keyword research (Google Malaysia, 25 Dec 2026, monthly searches / difficulty): email hosting malaysia 260 / 26,
  // malaysia email hosting 320 / 39, business email service 320 / 28. No numbers are shown on the page.
  // We do not sell mailboxes on their own: Starter, Business and Growth include one forwarded address (packages.ts), the landing page does not.
  // Prices of Google Workspace, Microsoft 365 and Zoho Mail were read again on their own price pages on 31 Dec 2026 (Google and Zoho in ringgit, Microsoft in US dollars, all before tax).
  // They are dated on the page: re-read all three before changing the date. Never rank or judge a Malaysian host by name.
  // register-domain-name-malaysia owns domain names and cloud-hosting-malaysia owns website hosting: link, never repeat.
  {
    slug: 'business-email-malaysia', tag: 'Business email', art: 'email', date: '2026-12-31',
    h1: 'Email Hosting in Malaysia: What Business Email Costs and How to Set It Up',
    title: 'Email Hosting in Malaysia: Business Email Costs and Setup',
    description: 'Email hosting in Malaysia in plain words: forwarding or a real mailbox, what the big mail services charge, and how to set up MX, SPF, DKIM and DMARC.',
    card: 'Forwarding, a mailbox from your host or a paid mail service: which one fits, what each costs and the setup steps in order.',
    short: `Email hosting gives your business an address on its own domain, such as name@yourcompany.com. You can forward that address to an inbox you already use, use a mailbox that comes with a hosting plan, or pay a mail service for each person. On 31 December 2026, Google Workspace Business Starter was listed at RM29.20 per user a month with a one-year commitment, before tax. SEOXpert does not sell mailboxes on their own.`,
    sections: [
      { id: 'what-is-email-hosting', h: 'What is email hosting?', html: `<p>Email hosting is a service that receives, keeps and sends email for addresses on your own domain, so customers write to name@yourcompany.com instead of a free address.</p>
<p><b>We do not sell mailboxes on their own.</b> What we do: ${starter.name}, ${business.name} and ${growth.name} include ${emailLine}. The ${landing.name} package does not include it. If you need full mailboxes, you buy them from a mail service in your business's own name, and this guide shows what to compare before you pay.</p>
<p>There are three ways to get an address on your domain:</p>
<div class="btable" tabindex="0" role="region" aria-label="Three ways to get a business email address"><table><thead><tr><th scope="col">Way</th><th scope="col">What it is</th><th scope="col">Where your mail is kept</th></tr></thead><tbody>
<tr><th scope="row">Forwarding</th><td>Mail sent to your business address is passed on to an inbox you already use</td><td>In that inbox</td></tr>
<tr><th scope="row">Mailbox from your host</th><td>A mailbox that comes with a website hosting plan</td><td>With the hosting company</td></tr>
<tr><th scope="row">Mail service</th><td>A service you pay for each person, such as Google Workspace or Microsoft 365</td><td>With the mail service</td></tr>
</tbody></table></div>` },
      { id: 'forwarding-or-mailbox', h: 'Do you need forwarding or a real mailbox?', html: `<p>Forwarding is enough when you mostly receive enquiries and are happy to answer from the inbox you already have. A real mailbox is the better choice once you send quotes and invoices by email, or more than one person needs their own inbox.</p>
<p>The limit of forwarding is sending. Forwarding only passes incoming mail on. To send from a work address, Gmail asks for a sending server, plus "the username and password on that account" (<a href="https://support.google.com/mail/answer/22370?hl=en" rel="noopener">Gmail Help: send emails from a different address</a>). A forwarded address has no account of its own, so your replies leave from your inbox address until you add a sending service or a mailbox.</p>
<div class="btable" tabindex="0" role="region" aria-label="Forwarding compared with a real mailbox"><table><thead><tr><th scope="col">Compare</th><th scope="col">Forwarding</th><th scope="col">Real mailbox</th></tr></thead><tbody>
<tr><th scope="row">Receiving</th><td>Yes, in the inbox you already use</td><td>Yes, in its own inbox</td></tr>
<tr><th scope="row">Sending from the business address</th><td>Not without extra setup</td><td>Yes</td></tr>
<tr><th scope="row">One inbox for each person</th><td>No, each address points to an inbox that already exists</td><td>Yes</td></tr>
<tr><th scope="row">When a person leaves</th><td>Point the address to someone else. The old mail stays in that person's inbox</td><td>The business controls the mailbox. Save or move the mail before you close that person's account</td></tr>
</tbody></table></div>
<div class="btip"><b>Example</b>A two-person aircon service in Petaling Jaya gets enquiries at a sales@ address on its own domain, forwarded to the owner's inbox, and answers most of them by phone. Forwarding is enough. Once the business starts emailing quotes every day, it moves to mailboxes.</div>` },
      { id: 'cost', h: 'What does business email cost in Malaysia?', html: `<p>Mail services charge for each person, each month. These are prices for small teams, read on each service's own price page on 31 December 2026, in the currency that page showed for Malaysia, before tax.</p>
<div class="btable" tabindex="0" role="region" aria-label="Business email prices on 31 December 2026"><table><thead><tr><th scope="col">Service and plan</th><th scope="col">Price for each user, a month</th><th scope="col">What the page says you get</th></tr></thead><tbody>
<tr><th scope="row">Google Workspace Business Starter</th><td>RM29.20 with a one-year commitment, or RM35 without</td><td>30 GB for each user, shared across the team</td></tr>
<tr><th scope="row">Microsoft 365 Business Basic</th><td>USD$3.50, paid yearly</td><td>100 GB mailbox storage, custom business email, and web and mobile Word, Excel, PowerPoint and Outlook</td></tr>
<tr><th scope="row">Microsoft Exchange Online (Plan 1)</th><td>USD$4.00, paid yearly</td><td>50 GB mailbox storage, email, calendar and contacts</td></tr>
<tr><th scope="row">Zoho Mail Lite</th><td>RM4, billed annually</td><td>5 GB mail storage for each user</td></tr>
<tr><th scope="row">Zoho Mail Premium</th><td>RM16, billed annually</td><td>50 GB mail storage for each user</td></tr>
</tbody></table></div>
<p>Sources: <a href="https://workspace.google.com/intl/en_my/pricing" rel="noopener">Google Workspace pricing</a>, <a href="https://www.microsoft.com/en-my/microsoft-365/business/microsoft-365-plans-and-pricing" rel="noopener">Microsoft 365 business plans</a>, <a href="https://www.microsoft.com/en-my/microsoft-365/exchange/exchange-online-business-plans-and-pricing" rel="noopener">Exchange Online plans</a> and <a href="https://www.zoho.com/mail/zohomail-pricing.html" rel="noopener">Zoho Mail pricing</a>. Prices change, so read the page again on the day you buy, and work out Microsoft's US dollar price in ringgit then.</p>
<p>On 31 December 2026, Business Basic cost less than Exchange Online (Plan 1) and had the bigger mailbox. Zoho also lists a free plan: one domain, up to 5 users and 5 GB each, with "web-only access" (<a href="https://www.zoho.com/mail/help/adminconsole/subscription.html" rel="noopener">Zoho Mail: plans</a>). Zoho says it "may not be accessible in all regions", so check whether it is offered to you when you sign up.</p>
<h3>What to read in the small print</h3>
<ul><li><b>The price after the first year.</b> On 31 December 2026, Google offered new customers 50% off Business Starter for 12 months, for the first 20 users. Its page says "Standard pricing will apply to all users after 12 months".</li>
<li><b>The commitment.</b> Microsoft's prices are shown as "user/month, paid yearly" with an annual subscription that renews by itself. Whether you can cancel and get part of the money back depends on your billing account and on how you bought it. Often the time limit is seven days (<a href="https://learn.microsoft.com/en-us/microsoft-365/commerce/cancel-your-subscription?view=o365-worldwide" rel="noopener">Microsoft: cancel your subscription</a>).</li>
<li><b>Tax.</b> Google's page says the price "does not include tax", and Microsoft's says "Price does not include tax". Zoho's says local taxes are charged in addition.</li></ul>
<div class="btip"><b>Example</b>Three people on Google Workspace Business Starter at RM29.20 each is RM87.60 a month, or RM1,051.20 over 12 months, before tax and before any introductory discount.</div>` },
      { id: 'bundled-mailbox', h: 'What is a mailbox that comes with web hosting?', html: `<p>Some website hosting plans include mailboxes: the hosting company keeps your email as well as your website, and the cost is inside the hosting price.</p>
<p>Plans differ from one company to the next, so read the plan page for these before you rely on it:</p>
<ul class="bcheck"><li>How many mailboxes the plan includes, and how much storage each one gets</li>
<li>Whether email storage is counted together with the website's space</li>
<li>Whether you can add SPF, DKIM and DMARC records for sending</li>
<li>What happens to the mailboxes if you move the website to another host</li></ul>
<p>Choosing where the website itself lives is a separate question: see <a href="/blog/cloud-hosting-malaysia/">how to choose cloud hosting in Malaysia</a>.</p>` },
      { id: 'setup-steps', h: 'How do you set up business email, step by step?', html: `<p>The order matters. The email records are added in your domain's DNS, the settings that tell the internet where your website and email live. They are often kept at your registrar, the company you bought the domain from, but another company can hold them, such as the one that hosts your website. To find out, look up the domain and read its nameservers, the names of the servers that hold these records. For a .my or .com.my domain, use <a href="https://mynic.my/whois" rel="noopener">MYNIC's WHOIS lookup</a>. For a .com, follow <a href="https://learn.microsoft.com/en-us/microsoft-365/domains/find-your-domain-registrar" rel="noopener">Microsoft's steps</a>. Change only the email records. Your website uses other records in the same list.</p>
<p><b>Already getting mail on this domain?</b> Follow <a href="#move-mail">how to move without losing mail</a> instead: its steps come in a different order. The table and notes below still apply.</p>
<ol><li><b>Have your own domain.</b> The address comes from it. If you do not have one yet, read <a href="/blog/register-domain-name-malaysia/">how to register a domain name in Malaysia</a>.</li>
<li><b>Open the mail account, prove you control the domain, and add each person and every shared address, such as accounts@.</b> The service gives you a record to add that shows you control the domain.</li>
<li><b>Add the MX record.</b> It tells other mail servers where to deliver your mail. Remove any other MX records. In Google Workspace, you then activate Gmail in the Admin console.</li>
<li><b>Add the SPF record.</b> It lists who may send email for your domain. If there is one already, add to it.</li>
<li><b>Turn on DKIM.</b> Add the key or records your mail service gives you, then switch DKIM on there. It signs each message you send.</li>
<li><b>Add the DMARC record,</b> unless there is one already. It tells other servers what you want done with mail that fails those checks.</li>
<li><b>Test it.</b> Send a message to the new address from an outside account, reply from the new address, and check that the reply does not land in spam.</li></ol>
<div class="btable" tabindex="0" role="region" aria-label="The four email records in plain words"><table><thead><tr><th scope="col">Record</th><th scope="col">What it does</th><th scope="col">What Google and Microsoft say</th></tr></thead><tbody>
<tr><th scope="row">MX</th><td>Says where mail for your domain is delivered</td><td>Google Workspace uses one value, smtp.google.com, with priority 1. Microsoft gives you the value to copy in its admin centre</td></tr>
<tr><th scope="row">SPF</th><td>Lists the servers allowed to send for your domain</td><td>Google only: v=spf1 include:_spf.google.com <span style="white-space:nowrap">~all</span>. Microsoft only: v=spf1 include:spf.protection.outlook.com <span style="white-space:nowrap">-all</span></td></tr>
<tr><th scope="row">DKIM</th><td>Adds a signature that lets other servers check a message really came from your domain</td><td>Google: create a key in the Admin console, add it as a TXT record, then start authentication. Microsoft: copy two CNAME records from its admin centre</td></tr>
<tr><th scope="row">DMARC</th><td>Checks SPF and DKIM against your From address, and says what you want done with mail that fails</td><td>A TXT record at _dmarc.yourdomain. To start: v=DMARC1; p=none; rua=mailto:dmarc-reports@yourdomain (add this address first, only for the reports: many can arrive)</td></tr>
</tbody></table></div>
<p>Using Zoho? Copy the values from Tools &amp; Configurations in its Admin Console (<a href="https://www.zoho.com/mail/help/adminconsole/configure-email-delivery.html" rel="noopener">Zoho Mail: email delivery</a>).</p>
<h3>MX: where your mail is delivered</h3>
<p>Old records get in the way: "Your email might not work correctly if you keep old or incorrect MX records." It can take up to 72 hours for new MX records to be recognised (<a href="https://knowledge.workspace.google.com/admin/domains/set-up-mx-records-for-google-workspace" rel="noopener">Google: set up MX records</a>).</p>
<h3>SPF: who may send for you</h3>
<p>"Each domain can have one SPF record" (<a href="https://knowledge.workspace.google.com/admin/security/about-spf-records" rel="noopener">Google: about SPF records</a>). So if a second service also sends for you, it goes inside the same record and not in a second one. Google lists ready examples and says SPF can take up to 48 hours to start working (<a href="https://knowledge.workspace.google.com/admin/security/set-up-spf" rel="noopener">Google: set up SPF</a>).</p>
<h3>DKIM: a signature on every message</h3>
<p>In Google Workspace you must wait 24 to 72 hours after turning on Gmail before you can get your key, and after you add it, "it can take up to 48 hours for DKIM authentication to start working". The last step is to select <b>Start authentication</b> in the Admin console (<a href="https://knowledge.workspace.google.com/admin/security/set-up-dkim" rel="noopener">Google: set up DKIM</a>).</p>
<h3>DMARC: what happens to mail that fails</h3>
<p>A message passes DMARC when SPF or DKIM passes and the domain that passed matches the one in your From address. Google says to allow 48 hours after setting up SPF or DKIM before you add it, and recommends setting the policy to none when you start (<a href="https://knowledge.workspace.google.com/admin/security/set-up-dmarc" rel="noopener">Google: set up DMARC</a>). With none and a reporting address, you ask for reports without asking anyone to block failing mail. The receiving service's own spam checks still apply (<a href="https://learn.microsoft.com/en-us/defender-office-365/email-authentication-dmarc-configure" rel="noopener">Microsoft: set up DMARC</a>). Once the reports show that your own mail passes, you can choose a stricter setting: quarantine asks receiving services to treat failing mail as suspicious, and reject asks them to refuse it. Each service still makes its own decision.</p>
<div class="btip"><b>Why this matters</b>Gmail's rules for anyone who emails personal Gmail accounts say all senders must "Set up SPF or DKIM email authentication for your sending domains". Anyone who sends close to 5,000 messages or more within 24 hours to personal Gmail accounts must set up SPF, DKIM and DMARC (<a href="https://support.google.com/mail/answer/81126?hl=en" rel="noopener">Gmail: email sender guidelines</a>). Google counts your main domain and its subdomains together (<a href="https://support.google.com/mail/answer/14229414?hl=en" rel="noopener">Gmail: sender questions</a>).</div>` },
      { id: 'move-mail', h: 'How do you move from an old mailbox without losing mail?', html: `<p>Changing the MX record moves new mail only. In Microsoft's words, "Any existing email stays at your previous email host, unless you decide to migrate email and contacts" (<a href="https://learn.microsoft.com/en-us/microsoft-365/domains/create-dns-records-at-any-dns-hosting-provider" rel="noopener">Microsoft: add DNS records</a>).</p>
<ol><li><b>List every address in use,</b> including shared ones such as accounts@, and every service that sends email for you, such as an invoicing tool. Save a picture of your current MX, SPF, DKIM and DMARC records.</li>
<li><b>Open the new account,</b> prove you control the domain and create every mailbox. Get the logins for the old mailboxes too.</li>
<li><b>Copy the old mail across.</b> The tools are described below.</li>
<li><b>Get outgoing mail ready before the switch.</b> Add the new service to the SPF record you have, and leave in the old one and every other service that still sends. This can take up to 48 hours to work. Turn on DKIM for the new service as soon as it lets you, and leave the old DKIM records in place. If your DMARC record says quarantine or reject, mail that fails can land in spam or be refused.</li>
<li><b>Test it before customers get mail from it.</b> Send a message from the new mailbox to a Gmail address, open it there and choose <b>Show original</b>. SPF or DKIM must pass, and DMARC too if you have a DMARC record. Until then, write to customers from the old mailbox. If the new one cannot send yet, test right after the next step.</li>
<li><b>Change the MX record.</b> Remove the old ones at the same step. In Google Workspace, you then activate Gmail in the Admin console. Test receiving, also through your website's contact form. If that message still lands in the old mailbox, ask your web host to turn off local email delivery.</li>
<li><b>Keep the old mailboxes open for at least 72 hours.</b> Mail can keep reaching them while the MX change spreads. Microsoft says to wait that long before you stop its copying (<a href="https://learn.microsoft.com/en-us/exchange/mailbox-migration/migrating-imap-mailboxes/migrate-other-types-of-imap-mailboxes" rel="noopener">Microsoft: migrate IMAP mailboxes</a>).</li>
<li><b>Copy one last time, then close.</b> Check first that new mail reaches only the new mailboxes. In Google this is a delta import. Microsoft copies once a day by itself. Read the migration report and save any email that did not reach the new mailbox. Then close the old mailboxes. If they came with your web hosting, keep the hosting account itself open: your website still runs on it.</li></ol>
<p>Google's data import tool moves email "from Microsoft Exchange Online, IMAP-based webmail providers, another Workspace account, or a personal Gmail account" (<a href="https://knowledge.workspace.google.com/admin/migrate/import-email-with-the-data-import-tool" rel="noopener">Google: import email</a>). IMAP is a common way for mail programs to read a mailbox.</p>
<p>Microsoft's IMAP migration moves mail only: "This type of migration doesn't migrate contacts, calendar items, or tasks." It takes up to 500,000 items from each mailbox, and no email over 35 MB (<a href="https://learn.microsoft.com/en-us/exchange/mailbox-migration/migrating-imap-mailboxes/migrating-imap-mailboxes" rel="noopener">Microsoft: migrating IMAP mailboxes</a>). Export contacts and calendars separately.</p>` },
      { id: 'who-holds-account', h: 'Who should hold the account and the password?', html: `<p>The business should, not a staff member and not a supplier. Whoever holds the main administrator login controls access to every mailbox.</p>
<ul class="bcheck"><li><b>Open the account in the business's name,</b> paid with the business's own card or bank account</li>
<li><b>Make the owner an administrator.</b> A supplier who helps with setup gets their own login, which you can remove later</li>
<li><b>Have a second administrator.</b> Google says: "Your organization should have more than one super administrator account, each managed by a separate individual" (<a href="https://knowledge.workspace.google.com/admin/users/security-best-practices-for-administrator-accounts" rel="noopener">Google: security for administrator accounts</a>)</li>
<li><b>Turn on 2-Step Verification</b> for administrators, and add a recovery phone number and a recovery email address that is not on this domain</li>
<li><b>Keep the domain login with the business too.</b> Whoever controls the domain's records can point your mail somewhere else. Renew the domain on time: if it lapses, the email can stop too</li></ul>` },
      { id: 'before-you-pay', h: 'What should you ask before you pay for email hosting?', html: `<ul class="bcheck"><li><b>What is the price for each mailbox,</b> a month and a year, and is tax included?</li>
<li><b>What is the price after the first year,</b> once any opening discount ends?</li>
<li><b>Is it a monthly plan or a yearly commitment,</b> and does it renew by itself?</li>
<li><b>How much storage does each mailbox get?</b></li>
<li><b>Can I send from my address,</b> or does it only receive?</li>
<li><b>Who is the administrator,</b> and is the account in my business's name?</li>
<li><b>Will you set up SPF, DKIM and DMARC,</b> or do I add them myself?</li>
<li><b>How do I move my mail in,</b> and how do I take it with me if I leave?</li>
<li><b>What happens to my mail if I stop paying?</b> Microsoft's price page says: "When a subscription is canceled, all associated data will be deleted"</li></ul>` },
      { id: 'with-a-new-website', h: 'What if you need a website as well?', html: `<p>A new business often needs three things at once: a domain, an address on it and a website.</p>
<p>If we build your website, the domain is registered in your name and you pay for it. ${starter.name}, ${business.name} and ${growth.name} then include ${emailLine}. We set it up once your domain is ready.</p>
<p>If you move to mailboxes later, create a mailbox for the forwarded address first, because changing the MX record ends the forwarding. Ask us where your domain's records are kept before you change them.</p>
<p>See what a build includes on <a href="/website-development/">XpertForge™ website development</a>.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>The prices and setup facts in this guide come from each company's own pages, read on 31 December 2026. Prices, offers and screens change, so follow what each page shows on the day. The comparisons and checklists are our own advice.</p>
<ul><li><a href="https://workspace.google.com/intl/en_my/pricing" rel="noopener">Google Workspace: pricing for Malaysia</a></li>
<li><a href="https://www.microsoft.com/en-my/microsoft-365/business/microsoft-365-plans-and-pricing" rel="noopener">Microsoft 365: business plans and pricing</a> and <a href="https://www.microsoft.com/en-my/microsoft-365/exchange/exchange-online-business-plans-and-pricing" rel="noopener">Exchange Online plans</a></li>
<li><a href="https://www.zoho.com/mail/zohomail-pricing.html" rel="noopener">Zoho Mail: pricing</a>, <a href="https://www.zoho.com/mail/help/adminconsole/subscription.html" rel="noopener">plans</a> and <a href="https://www.zoho.com/mail/help/adminconsole/configure-email-delivery.html" rel="noopener">email delivery</a></li>
<li><a href="https://knowledge.workspace.google.com/admin/domains/set-up-mx-records-for-google-workspace" rel="noopener">Google Workspace Help: set up MX records</a></li>
<li><a href="https://knowledge.workspace.google.com/admin/security/about-spf-records" rel="noopener">Google Workspace Help: about SPF records</a> and <a href="https://knowledge.workspace.google.com/admin/security/set-up-spf" rel="noopener">set up SPF</a></li>
<li><a href="https://knowledge.workspace.google.com/admin/security/set-up-dkim" rel="noopener">Google Workspace Help: set up DKIM</a></li>
<li><a href="https://knowledge.workspace.google.com/admin/security/set-up-dmarc" rel="noopener">Google Workspace Help: set up DMARC</a></li>
<li><a href="https://support.google.com/mail/answer/81126?hl=en" rel="noopener">Gmail Help: email sender guidelines</a></li>
<li><a href="https://support.google.com/mail/answer/22370?hl=en" rel="noopener">Gmail Help: send emails from a different address or alias</a></li>
<li><a href="https://knowledge.workspace.google.com/admin/migrate/import-email-with-the-data-import-tool" rel="noopener">Google Workspace Help: import email with the data import tool</a></li>
<li><a href="https://knowledge.workspace.google.com/admin/users/security-best-practices-for-administrator-accounts" rel="noopener">Google Workspace Help: security best practices for administrator accounts</a></li>
<li><a href="https://learn.microsoft.com/en-us/microsoft-365/domains/create-dns-records-at-any-dns-hosting-provider" rel="noopener">Microsoft Learn: connect your domain by adding DNS records</a> and <a href="https://learn.microsoft.com/en-us/microsoft-365/domains/find-your-domain-registrar" rel="noopener">find your registrar and DNS host</a></li>
<li><a href="https://mynic.my/whois" rel="noopener">MYNIC: WHOIS lookup for .my domains</a></li>
<li><a href="https://learn.microsoft.com/en-us/exchange/mailbox-migration/migrating-imap-mailboxes/migrating-imap-mailboxes" rel="noopener">Microsoft Learn: migrating IMAP mailboxes</a>, <a href="https://learn.microsoft.com/en-us/exchange/mailbox-migration/migrating-imap-mailboxes/migrate-other-types-of-imap-mailboxes" rel="noopener">the steps</a> and <a href="https://learn.microsoft.com/en-us/defender-office-365/email-authentication-dmarc-configure" rel="noopener">set up DMARC</a></li></ul>` },
    ],
    faqs: [
      { q: 'Is email hosting the same as web hosting?', a: 'No. Web hosting keeps your website online, and email hosting receives, keeps and sends your email. Some hosting plans include both, and you can also buy email from a separate mail service.' },
      { q: 'Does SEOXpert sell email hosting?', a: `No, we do not sell mailboxes on their own. ${starter.name}, ${business.name} and ${growth.name} include ${emailLine}. The ${landing.name} package does not include it.` },
      { q: 'Can I send email from a forwarded address?', a: 'Not with forwarding alone. Forwarding passes incoming mail to your inbox. To send from the business address you need a sending service or a real mailbox for it.' },
      { q: 'How long do MX record changes take?', a: 'Google says it can take up to 72 hours for new MX records to be recognised.' },
      { q: 'Does a small business need SPF, DKIM and DMARC?', a: 'Yes, set up all three. Gmail asks everyone who emails personal Gmail accounts for SPF or DKIM, and large senders for all three.' },
      { q: 'What happens to old emails when I change email hosting?', a: 'They stay with the old host until you copy them across. Do that before you close the old mailboxes.' },
    ],
    cta: { pill: 'XpertForge', title: 'Need a website to go with your business address?', href: '/website-development/', label: 'Website development in Malaysia' },
    related: ['register-domain-name-malaysia', 'cloud-hosting-malaysia', 'company-website-malaysia'],
  },
  // Never name a client here. The four layouts are our own drawings (restaurantLayouts), always called "Example".
  // One owner page per search: google-business-profile-malaysia keeps creating and verifying the profile, whatsapp-link-malaysia keeps the link maker,
  // ecommerce-website-malaysia and payment-gateway-malaysia keep online ordering and payment. This guide links to them.
  // Google facts read again on Google's own pages on 31 Dec 2026 (guidelines 3038177, menu editor 9455840, special hours 6303076, business links 6218037,
  // photo tips 6123536, LocalBusiness structured data, Google Images, file types). Halal: only what the Trade Descriptions (Certification and Marking of Halal)
  // Order 2011 and its 2012 amendment say, read again on the Attorney General's Chambers site on 31 Dec 2026, and JAKIM's portal home page. Quote, never widen.
  // LEFT OUT ON PURPOSE: SST, service charge and price display. No official Malaysian page that states a rule for a restaurant's website was found, so the guide says nothing.
  // Full list with the exact sentences: business folder, release/guides-service-restaurants-2026-12-25/research-notes.md. Delivery apps are never named.
  {
    slug: 'restaurant-website-malaysia', tag: 'Restaurants and cafes', art: 'restaurant', date: '2026-12-31',
    h1: 'Restaurant Website Design in Malaysia: Menu, Hours and Bookings',
    title: 'Restaurant Website in Malaysia: Menu, Hours and Example Layouts',
    description: 'What a restaurant website in Malaysia needs: a menu as real text with prices, hours for holidays and Ramadan, a map, WhatsApp bookings and example layouts.',
    card: 'A menu people can read on a phone, hours that are right on public holidays, a map and a way to book a table, with four example layouts.',
    short: `A restaurant website has to answer five things fast: are you open, what do you serve and for how much, where are you, can I book, and can I get it delivered. Put those on the first phone screen, write the menu as real text with prices, and keep the hours right on every public holiday and through Ramadan. This guide covers restaurant website design for restaurants and cafes in Malaysia, with four example layouts.`,
    sections: [
      { id: 'what-it-is-for', h: 'What is a restaurant website for?', html: `<p>It answers a hungry person, fast. Picture the visitor: on a phone, deciding where to eat tonight. They check the same five things:</p>
<ul><li><b>Are you open now?</b> Today's hours, and whether the kitchen still takes orders.</li>
<li><b>What do you serve, and what does it cost?</b> The menu, with prices.</li>
<li><b>Where are you?</b> The address, a map and where to park.</li>
<li><b>Can I get a table?</b> A way to book, or a clear "walk-ins only".</li>
<li><b>Can I have it delivered?</b> Links to the delivery apps you are on.</li></ul>
<p>Your story, your chef and your events come after those five. The same order works as website design for food businesses of other kinds, such as bakeries, stalls and caterers.</p>
<p>The layouts in this guide are examples we drew for it. They are not client work.</p>` },
      { id: 'first-screen', h: 'What should the first phone screen show?', html: `<p>Whether you are open, what you serve, where you are, and the buttons to act on it. All of it should show before the first scroll.</p>
<div class="grs-side">${restaurantLayouts.phone}
<ul class="bcheck"><li><b>Open or closed, in words.</b> "Open now, until 10 pm" is faster to read than a table of hours. It must change by itself with the time of day. If yours cannot, write today's hours instead.</li>
<li><b>One line that says what you are:</b> the kind of food and the area, such as "Nasi lemak and kopi in Petaling Jaya".</li>
<li><b>One photo of the dish you are known for.</b> Your own photo, of your own plate.</li>
<li><b>Four buttons a thumb can reach:</b> the menu, book a table, directions and delivery.</li>
<li><b>Nothing to close first.</b> No pop-up between the visitor and the menu.</li></ul></div>` },
      { id: 'menu', h: 'Why should the menu be text, not a picture or PDF?', html: `<p>Because text fits a small screen, can be found by a search and is quick to change. A photo of the printed menu, or a PDF, makes a phone user pinch and zoom, and every price change means making the file again.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="A menu as text compared with a menu as a picture or PDF"><table><thead><tr><th scope="col">Check</th><th scope="col">Menu as text</th><th scope="col">Menu as a picture or PDF</th></tr></thead><tbody>
<tr><th scope="row">Reading on a phone</th><td>Fits the screen at a readable size</td><td>Needs zooming and sideways scrolling</td></tr>
<tr><th scope="row">Finding a dish</th><td>The dish names are words on your page</td><td>The words sit inside a picture, or in a separate file</td></tr>
<tr><th scope="row">Changing a price</th><td>Change one line of text on the page</td><td>Edit the design, export it and upload it again</td></tr>
<tr><th scope="row">Screen readers</th><td>Read every dish aloud</td><td>Cannot read a picture that has no written description</td></tr>
<tr><th scope="row">Mobile data</th><td>Loads like any other text</td><td>A large file to download first</td></tr>
</tbody></table></div>
<p>Google lists PDF among the <a href="https://developers.google.com/search/docs/crawling-indexing/indexable-file-types" rel="noopener">file types it can index</a>. But a PDF opens as a separate document, away from your booking button, your hours and your map.</p>
<h3>What every dish needs</h3>
<ul class="bcheck"><li><b>The name,</b> as your customers say it, with a short translation where it helps.</li>
<li><b>A price in ringgit,</b> for every size or option.</li>
<li><b>One line on what is in it,</b> and the labels customers look for, such as spicy, vegetarian or contains nuts.</li>
<li><b>A section,</b> such as mains, sides, drinks and desserts, with links to jump between them.</li></ul>
${restaurantLayouts.menu}
<h3>How do you keep the menu up to date?</h3>
<ul><li><b>One person owns it.</b> Decide who changes the website when the kitchen changes a price or drops a dish. Is it a website we built? ${buyer.edits} XpertRank includes ${mEdits} on-page SEO edits a month, by plan.</li>
<li><b>Change every copy on the same day:</b> the website, your Google Business Profile, the delivery apps and the printed menu.</li>
<li><b>Show a "last updated" date</b> under the menu, so customers know the prices are current.</li>
<li><b>Mark what is seasonal or sold out,</b> so nobody orders it at the table and hears "finished".</li></ul>
<div class="btip"><b>Tip</b>Keep the printed menu's design for the table. On the website, the same dishes and prices as plain text do the job better.</div>` },
      { id: 'hours', h: 'How do you show hours, holidays and Ramadan?', html: `<p>Write your hours as text near the top of every page, and change them before each holiday, not after. One wrong hour costs you the visit and the customer's trust.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Which opening hours to show on a restaurant website"><table><thead><tr><th scope="col">What to show</th><th scope="col">Example wording</th></tr></thead><tbody>
<tr><th scope="row">Regular hours</th><td>Tuesday to Sunday, 11 am to 10 pm. Closed on Mondays.</td></tr>
<tr><th scope="row">Last orders</th><td>The kitchen takes last orders at 9.30 pm.</td></tr>
<tr><th scope="row">A break in the day</th><td>Closed from 3 pm to 5.30 pm.</td></tr>
<tr><th scope="row">Public holidays</th><td>Open on public holidays, even when one falls on a Monday.</td></tr>
<tr><th scope="row">Festive closures</th><td>Closed on the first two days of Hari Raya Aidilfitri. We reopen on the third day.</td></tr>
<tr><th scope="row">Ramadan</th><td>During Ramadan: open from 4 pm to midnight. Buka puasa bookings from 6.30 pm.</td></tr>
<tr><th scope="row">Delivery hours</th><td>Delivery orders from 11.30 am to 9 pm.</td></tr>
</tbody></table></div>
<p>These hours are examples. Use your own.</p>
<h3>The same hours on your Google Business Profile</h3>
<p>Google has a setting for exceptions, called special hours. Its help page says: "It's a good idea to confirm your hours for official holidays, even if they’re the same as your regular hours." Special hours cover a change or a closure of "up to 6 days in a row". Ramadan is longer than that, so change your regular hours on the profile when it starts, and change them back when it ends. Google's guidelines say "you may use your current seasonal hours as your regular hours" (<a href="https://support.google.com/business/answer/3038177?hl=en" rel="noopener">Google's guidelines</a>). For a closure of 7 days or more, Google says to mark the business as temporarily closed. For delivery or takeaway times that differ from your dining hours, it has a setting called more hours (<a href="https://support.google.com/business/answer/6303076?hl=en" rel="noopener">Google's special hours guide</a>).</p>
<p>Change the website and the profile on the same day. For the rest of the profile, see our <a href="/blog/google-business-profile-malaysia/">Google Business Profile guide</a>.</p>` },
      { id: 'find-you', h: 'How do you help people find you and park?', html: `<p>Give the full address as text, a button that opens the map, and the details a map does not show: the floor, the nearest landmark and where to park.</p>
<ul class="bcheck"><li><b>The address as text,</b> written the same way on your website, your Google Business Profile and your delivery app pages.</li>
<li><b>A "Directions" button</b> that opens the map app on the customer's phone.</li>
<li><b>The last 50 metres:</b> which floor, which row of shops, what you are next to, and a photo of your entrance.</li>
<li><b>Parking:</b> where to park, whether it is paid, and where to go when it is full.</li>
<li><b>Public transport:</b> the nearest station and how long the walk takes.</li>
<li><b>Access:</b> steps, a lift or a ramp, and whether a wheelchair or a pushchair fits.</li></ul>
<p>More than one outlet? Give each outlet its own page with its own address, hours, map and phone number. Our <a href="/blog/company-website-malaysia/">company website guide</a> has an example layout for a business with several branches.</p>` },
      { id: 'bookings', h: 'How do you take table bookings by WhatsApp?', html: `<p>Put a "Book a table" button on every page. It opens WhatsApp with the booking details already laid out, so the customer fills in the blanks and sends it. You reply to confirm.</p>
<div class="btip"><b>Example</b>Hi, I would like to book a table. Date: … Time: … Number of people: … Name: …</div>
<p>Make the link with the free link maker in our <a href="/blog/whatsapp-link-malaysia/">WhatsApp link guide</a>: enter your number and this message, then copy the link onto your button.</p>
<h3>What should you say beside the button?</h3>
<ul><li><b>When you reply,</b> such as "We confirm bookings between 10 am and 9 pm".</li>
<li><b>That a table is booked only when you confirm it.</b></li>
<li><b>How long you hold a table,</b> and the largest group you take.</li>
<li><b>A phone number,</b> for a table in the next hour.</li></ul>
<p>WhatsApp suits a place that confirms each booking by hand. If you take walk-ins only, say so near the top of the page, and name your quieter hours.</p>` },
      { id: 'delivery', h: 'Should you link to delivery apps?', html: `<p>Yes. Add a button marked "Order delivery" that links to your own page on each delivery app you are on. Then keep your own website as the place every other link points to.</p>
<h3>Why does your own page still matter?</h3>
<ul><li><b>It is yours.</b> The menu, the hours, the photos and the words are in your control.</li>
<li><b>It brings everything together:</b> table bookings, parking, events, catering and your story on one website of your own.</li>
<li><b>Google's menu link needs it.</b> For the menu link on a Business Profile, Google's guidelines say: "Menu URLs can’t be direct links to third-party ordering or delivery services" (<a href="https://support.google.com/business/answer/3038177?hl=en" rel="noopener">Google's guidelines</a>). A menu page on your own website can be that link.</li>
<li><b>One address to print.</b> One web address on the signboard, the receipt and the takeaway bag leads to everything.</li></ul>
<p>Keep the dish names the same on your website and on the apps. If a price is different on an app, say so on your menu page.</p>
<p>Taking orders and payment on your own website is a bigger step. See our guides to <a href="/blog/ecommerce-website-malaysia/">online shops</a> and <a href="/blog/payment-gateway-malaysia/">payment gateways in Malaysia</a>.</p>` },
      { id: 'photos', h: 'Which photos does a restaurant website need?', html: `<p>Your own photos, of your own food and your own place. Google's photo tips for a Business Profile make a good list for the website too:</p>
<ul><li>"Add at least three photos of the food or drinks you serve."</li>
<li>"Add at least three great exterior photos to help customers recognize your business."</li>
<li>At least three interior photos, to show customers "what your business feels like inside".</li></ul>
<p>The same page says a photo should be "in focus, well lit", without "excessive use of filters or AI": "the image should represent reality" (<a href="https://support.google.com/business/answer/6123536?hl=en" rel="noopener">Google's photo tips</a>).</p>
<ul class="bcheck"><li><b>The dishes you sell most,</b> as they are served, on your own plates.</li>
<li><b>The entrance from the street,</b> by day and by night, so people recognise it.</li>
<li><b>The room,</b> with the tables as a customer sees them.</li>
<li><b>Only food you serve.</b> The plate that arrives should look like the picture.</li>
<li><b>People only with their agreement.</b> Ask before a customer or a staff member appears in a photo.</li></ul>
<p>Put each photo beside the words about it, and describe it in its alt text. Google's image guide tells site owners to "Use descriptive filenames, titles, and alt text" (<a href="https://developers.google.com/search/docs/appearance/google-images" rel="noopener">Google Images best practices</a>).</p>` },
      { id: 'markup', h: 'Which restaurant markup does Google document?', html: `<p>Google documents LocalBusiness structured data, and Restaurant is one of its types. It is a short block of code on the page that states your details in a form Google reads. Customers do not see it. Google says to use "the most specific LocalBusiness sub-type possible", and gives Restaurant as an example.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="LocalBusiness structured data properties for a restaurant"><table><thead><tr><th scope="col">Property</th><th scope="col">What it holds, and how Google marks it</th></tr></thead><tbody>
<tr><th scope="row">name</th><td>The name of your restaurant. <b>Required.</b></td></tr>
<tr><th scope="row">address</th><td>Your street address. <b>Required.</b></td></tr>
<tr><th scope="row">openingHours<wbr>Specification</th><td>Your opening hours. Seasonal hours take a start date and an end date. <b>Recommended.</b></td></tr>
<tr><th scope="row">menu</th><td>"For food establishments, the fully-qualified URL of the menu." <b>Recommended.</b></td></tr>
<tr><th scope="row">servesCuisine</th><td>"The type of cuisine the restaurant serves." <b>Recommended.</b></td></tr>
<tr><th scope="row">telephone, url, geo, priceRange</th><td>Your phone number, web address, map position and price range. <b>Recommended.</b></td></tr>
</tbody></table></div>
<p>The table follows <a href="https://developers.google.com/search/docs/appearance/structured-data/local-business" rel="noopener">Google's LocalBusiness structured data page</a>, read on 31 December 2026. The same page says Google "does not guarantee that features that consume structured data will show up in search results".</p>
<p>For the menu, the property on that page is a link to your menu. That is one more use for a menu page of text on your own website. Keep the code and the page the same: when the hours change, change both. XpertForge™ Starter, Business and Growth include structured data.</p>` },
      { id: 'google-profile', h: 'What should your Google Business Profile menu show?', html: `<p>Your whole menu, matching your website. Google gives food and drink businesses several menu settings on a Business Profile. It marks the menu editor "limited availability" (<a href="https://support.google.com/business/answer/3039617?hl=en" rel="noopener">Google's guide to editing a profile</a>), so you may not see every one.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Menu settings on a Google Business Profile"><table><thead><tr><th scope="col">Setting</th><th scope="col">What Google says</th></tr></thead><tbody>
<tr><th scope="row">Menu editor</th><td>"In your Business Profile, you may find an option to add menu items, along with their descriptions and prices." Changes can take 24 to 48 hours to show.</td></tr>
<tr><th scope="row">Menu link</th><td>"Enter the URL link to where your menu can be found." It cannot be a direct link to a third-party ordering or delivery service.</td></tr>
<tr><th scope="row">Photos of the menu</th><td>"You can also upload your own menu photo or a PDF that contains your menu." If a customer's photo shows an old menu, Google says to "flag it for removal and upload a new, accurate menu photo yourself".</td></tr>
<tr><th scope="row">The whole menu</th><td>"Sample menus that only list “popular items” (or similar excerpts) should not be submitted."</td></tr>
<tr><th scope="row">Booking and ordering links</th><td>A profile can carry links that help customers "Make a reservation" and "Place a food order". Links can also appear automatically through third-party partners, and Google lets you hide a food ordering provider.</td></tr>
</tbody></table></div>
<p>The first three rows are in <a href="https://support.google.com/business/answer/9455840?hl=en" rel="noopener">Google's menu editor guide</a>. The whole-menu rule and the limit on menu links are in <a href="https://support.google.com/business/answer/3038177?hl=en" rel="noopener">Google's guidelines</a>. The last row is in <a href="https://support.google.com/business/answer/6218037?hl=en" rel="noopener">Google's guide to business links</a>.</p>
<p>To create, claim or verify the profile, follow our <a href="/blog/google-business-profile-malaysia/">Google Business Profile guide</a>.</p>` },
      { id: 'halal', h: 'What may a restaurant website say about halal?', html: `<p>Describe your food as halal on your website only if you hold a halal certificate from JAKIM or your state Islamic Religious Council.</p>
<p>The rule is in the Trade Descriptions (Certification and Marking of Halal) Order 2011. Food "shall not be described as halal" unless it is "certified as halal by the competent authority" and marked with the official logo. The order names the Department of Islamic Development Malaysia (JAKIM) and the Islamic Religious Council in each state as the competent authorities. It applies to "services in relation to the food" as well, and says these include serving.</p>
<p>The order also covers any "other expression to indicate that the food or goods can be consumed or used by a Muslim". So take the same care with other wording that suggests it.</p>
<ul class="bcheck"><li><b>Certified?</b> Show the official halal logo, the name on the certificate, who issued it and its end date, on your home page and your menu page. Ask the body that issued your certificate how its logo may be used on a website.</li>
<li><b>More than one outlet?</b> Check each one. JAKIM's search lists food premises by address, each with its own end date.</li>
<li><b>Tell customers where to check.</b> JAKIM's <a href="https://www.halal.gov.my/" rel="noopener">Halal Malaysia Portal</a> has a "Verify Halal Status" search, with a category for food premises.</li>
<li><b>No certificate in hand?</b> Leave the wording out until you have one, and take it down when one ends.</li></ul>
<p>We read the <a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/pua_20111230_P.U.%20(A)%20431-perintah%20perihal%20dagangan%20(perakuan%20dan%20penandaan%20halal)%202011.pdf" rel="noopener">2011 order</a> and its <a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/pua_20120229_PERAKUAN%20DAN%20PENANDAAN%20HALAL.pdf" rel="noopener">2012 amendment</a> on the Attorney General's Chambers website on 31 December 2026. The order has been amended again since then, so ask JAKIM or your state Islamic Religious Council about the current rules and your own case.</p>` },
      { id: 'found-on-google', h: 'How does a restaurant get found on Google?', html: `<p>SEO for restaurants is mostly the work in this guide, kept up to date: a menu of real text, the right hours everywhere, a complete Google Business Profile and real reviews. Three things add to it:</p>
<ul><li><b>Say the food and the area in words,</b> in the page title and the first line. Our <a href="/blog/keyword-research-seo-malaysia/">keyword research guide</a> shows how to find the words customers use.</li>
<li><b>Keep your name, address and phone number the same</b> on the website, the profile and the delivery apps. Our <a href="/blog/local-seo-malaysia/">local SEO guide</a> covers the rest.</li>
<li><b>Invite every customer to leave a review,</b> and reply to each one.</li></ul>
<p>Nobody can promise a place on Google. For websites and landing pages we build, our <a href="/seo-services-malaysia/">SEO services in Malaysia</a>, called XpertRank™, keep the SEO going every month, with keyword tracking, on-page edits and technical checks. The profile and the reviews stay with you.</p>` },
      { id: 'one-or-five', h: 'Do you need one page or five?', html: `<p>One page is enough for a cafe or a stall with one outlet and a short menu. Move to about five pages when the menu is long, when you take events or catering, or when you have more than one outlet.</p>
${restaurantLayouts.one}
${restaurantLayouts.five}
<p>These are our XpertForge™ website builds. All three include the writing, keyword research, structured data, a contact page and a WhatsApp button.</p>
${buildTable}
<p>${offerOn() ? `These are launch prices until ${offer.endsText}. After that, ${starter.name} costs ${px(starter, 'new')}, ${business.name} ${px(business, 'new')} and ${growth.name} ${px(growth, 'new')}. ` : ''}Compare everything included on the <a href="/packages/">packages page</a>.</p>
<p>A five-page restaurant website fits ${starter.name} in the table above: its pages, plus the blog posts written at launch. For a single page, the XpertForge™ Landing page package gives you ${landingList}. Google Ads setup means we set up your Google Ads account. You create the campaign and pay Google for the ads.</p>` },
      { id: 'monthly-check', h: 'What should you check every month?', html: `<ul class="bcheck"><li>The hours on the website, the Google Business Profile and the delivery apps match, including the next public holiday.</li>
<li>Every price on the website menu matches the printed menu.</li>
<li>Dishes you stopped serving are gone, and new ones are in.</li>
<li>The "Book a table" button opens WhatsApp on a phone, and a test message reached the right person.</li>
<li>The "Directions" button opens the right pin on the map.</li>
<li>Each delivery link opens your own page on that app.</li>
<li>The photos are your own, and none shows a dish you no longer serve.</li>
<li>The "last updated" date under the menu is recent.</li>
<li>A halal certificate shown on the website is still valid.</li></ul>
<p>Want it planned, written and built for you? See our <a href="/website-design/">website design in Malaysia</a>.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>We read these official pages on 31 December 2026. The layouts, tables, example wording and checklists are our own advice. Rules and screens change, so follow what each page shows on the day.</p>
<ul><li><a href="https://support.google.com/business/answer/3038177?hl=en" rel="noopener">Google Business Profile Help: guidelines for representing your business</a></li>
<li><a href="https://support.google.com/business/answer/9455840?hl=en" rel="noopener">Google Business Profile Help: about the menu editor</a></li>
<li><a href="https://support.google.com/business/answer/3039617?hl=en" rel="noopener">Google Business Profile Help: edit your Business Profile</a></li>
<li><a href="https://support.google.com/business/answer/6303076?hl=en" rel="noopener">Google Business Profile Help: how to set special hours</a></li>
<li><a href="https://support.google.com/business/answer/6218037?hl=en" rel="noopener">Google Business Profile Help: manage your local business links</a></li>
<li><a href="https://support.google.com/business/answer/6123536?hl=en" rel="noopener">Google Business Profile Help: tips for business-specific photos</a></li>
<li><a href="https://developers.google.com/search/docs/appearance/structured-data/local-business" rel="noopener">Google Search Central: LocalBusiness structured data</a></li>
<li><a href="https://developers.google.com/search/docs/appearance/google-images" rel="noopener">Google Search Central: Google Images best practices</a></li>
<li><a href="https://developers.google.com/search/docs/crawling-indexing/indexable-file-types" rel="noopener">Google Search Central: file types indexable by Google</a></li>
<li>Attorney General's Chambers of Malaysia: the Trade Descriptions (Certification and Marking of Halal) Order 2011 and its 2012 amendment, linked in the halal section above</li>
<li><a href="https://www.halal.gov.my/" rel="noopener">JAKIM: Halal Malaysia Portal</a></li></ul>` },
    ],
    faqs: [
      { q: 'Does a restaurant need a website if it is on delivery apps and social media?', a: 'A website of your own gives customers one place for your menu, hours, map and bookings, in your control. Google also says the menu link on a Business Profile cannot be a direct link to a third-party ordering or delivery service, so a menu page of your own can fill that link.' },
      { q: 'Can I put my menu on the website as a PDF?', a: 'You can, but text is better. A menu typed as text fits a phone screen, can be searched and is quick to change. Keep a PDF as an extra download at most, never as the only menu.' },
      { q: 'Is one page enough for a restaurant website?', a: 'Yes, for a cafe or a stall with one outlet and a short menu. Move to about five pages when the menu is long, when you take events or catering, or when you have more than one outlet.' },
      { q: 'What should a restaurant website show first?', a: 'Whether you are open now, what kind of food you serve and where, one photo of the dish you are known for, and four buttons: the menu, book a table, directions and delivery.' },
      { q: 'Can customers book a table by WhatsApp?', a: 'Yes. Add a "Book a table" button that opens WhatsApp with the date, time, number of people and name ready to fill in. Say when you reply, and that a table is booked only when you confirm it.' },
      { q: 'Can I describe my food as halal on my restaurant website?', a: 'Only if you hold a halal certificate from JAKIM or your state Islamic Religious Council. The Trade Descriptions (Certification and Marking of Halal) Order 2011 says food shall not be described as halal unless it is certified as halal by the competent authority and marked with the logo.' },
      { q: 'What is SEO for restaurants?', a: 'It is the work of helping people find your restaurant on Google: a menu written as text, correct hours everywhere, a complete Google Business Profile, your own photos and real reviews. Nobody can promise a place on Google.' },
    ],
    cta: { pill: 'XpertForge', title: 'Planning a website for your restaurant or cafe?', href: '/contact/', label: 'Tell us about your place' },
    related: ['google-business-profile-malaysia', 'whatsapp-link-malaysia', 'local-seo-malaysia'],
  },
  // Keyword research (Google Malaysia, 24 Dec 2026, monthly searches / difficulty): website design for services 110 / 17,
  // seo for service providers 20 / 15, landing page for service business 10 / 5, seo for service business 10 / 5. No numbers are shown on the page.
  // For businesses that sell a job by enquiry and often travel to the customer (aircond, cleaning, repairs, consultants). One owner page per search:
  // company-website-malaysia keeps what a company website includes, landing-page-lead-generation keeps "form or WhatsApp button" in general,
  // google-business-profile-malaysia keeps creating and verifying the profile, local-seo-malaysia keeps local searches. This guide links to them.
  // Google facts read again on Google's own pages on 31 Dec 2026 (service areas 9157481, guidelines 3038177, services 9455399, spam policies, SEO Starter Guide).
  // Malaysian registers: only those whose official page was opened on 25 Dec 2026 (31 Dec: DOE, ST, CIDB, SSM and HASiL read again; SPAN, MIA and MOF not, they block automated reading). Full list with the exact sentences: business folder,
  // release/guides-service-restaurants-2026-12-25/research-notes.md. The accountants' institute is named without a link on purpose: read RESULT.md there before adding one.
  // The forms and the page layout are our own drawings (serviceLayouts), always called "Example".
  // No figure is typed for an example price: RMXX stands for the reader's own figure. Our prices and package sizes come from packages.ts, never typed.
  {
    slug: 'website-design-for-service-businesses', tag: 'Service businesses', art: 'service', date: '2026-12-31',
    h1: 'Website Design for Service Businesses in Malaysia: Pages and Prices',
    title: 'Website Design for Service Businesses in Malaysia: A Guide',
    description: 'Website design for services in Malaysia: one page per service, areas without copied pages, a clear "from" price, a short quote form and photos of real jobs.',
    card: 'One page per service, your real areas, a "from" price and a quote form that asks only what you need: a plan for businesses that work by enquiry.',
    short: `Website design for services starts with three answers a customer needs before they contact you: do you do this job, do you come to my area, and roughly what will it cost. Give each main service its own page, keep one full list of the areas you really cover, show a "from" price with what changes it, and end every page with a short quote form or a WhatsApp button. This guide is for businesses in Malaysia that work by enquiry and often travel to the customer, such as aircond servicing, cleaning, repairs and consultants.`,
    sections: [
      { id: 'what-it-must-do', h: 'What must a service business website do?', html: `<p>A service business sells a job that has not happened yet. The customer cannot pick it off a shelf, so the website has one task: turn a search into an enquiry you can quote.</p>
<p>Before they contact you, a customer needs three answers:</p>
<ul><li><b>Do you do my job?</b> Not "aircond services", but servicing, a repair or a new unit.</li>
<li><b>Do you come to me?</b> The towns or districts you really travel to.</li>
<li><b>Roughly how much, and how soon?</b> A starting price, and when you can come.</li></ul>
<p>The rest of this guide takes those answers one at a time. For the pages every business needs, such as About, Contact and your registered company details, see <a href="/blog/company-website-malaysia/">what to put on a company website</a>.</p>` },
      { id: 'service-pages', h: 'Should every service have its own page?', html: `<p>Yes, for each service a customer asks for by its own name. Someone who needs an aircond repair and someone planning a new unit have different questions, different prices and a different hurry. One long page called Services answers neither of them well.</p>
<p>Use this test before you add or join a page:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="When a service gets its own page"><table><thead><tr><th scope="col">Check</th><th scope="col">Give it its own page</th><th scope="col">Keep it on the same page</th></tr></thead><tbody>
<tr><th scope="row">What customers ask for</th><td>They ask for it by name</td><td>It is a step inside another job</td></tr>
<tr><th scope="row">Price</th><td>It is priced in its own way</td><td>Same price list, same visit</td></tr>
<tr><th scope="row">Buyer</th><td>A different customer, such as offices</td><td>The same customer, in one booking</td></tr>
<tr><th scope="row">What you can say</th><td>Its own steps, time, photos and questions</td><td>Two lines at most</td></tr>
</tbody></table></div>
<div class="btip"><b>Example</b>An aircond company gives Servicing, Repairs and Installation a page each. Chemical wash stays on the Servicing page, because customers book it as a kind of servicing and the same team does it. Maintenance contracts for offices get their own page, because the buyer and the price are different.</div>
<p>This is an example of one service page, from top to bottom:</p>
${serviceLayouts.page}
<p>For the questions a good service page answers, see <a href="/blog/local-seo-malaysia/#useful-content">step 5 of our local SEO guide</a>.</p>` },
      { id: 'areas', h: 'How do you show your areas without copying pages?', html: `<p>Keep one full list of your areas, on an Areas page or in one section of the home page. Everywhere else, use one short line. Do not copy the same page for every town.</p>
<p>Google names this pattern in its spam policies. Its examples of doorway abuse include "Having multiple domain names or pages targeted at specific regions or cities that funnel users to one page" (<a href="https://developers.google.com/search/docs/essentials/spam-policies#doorways" rel="noopener">Google's spam policies</a>).</p>
<h3>What to do instead</h3>
<ul class="bcheck"><li><b>One full list:</b> the towns or districts you really travel to, named the way customers say them, such as Petaling Jaya or Kuala Lumpur.</li>
<li><b>One line on each service page:</b> where that service is offered, and any area with a different call-out charge.</li>
<li><b>A limit, stated plainly.</b> "We do not travel outside Kuala Lumpur and Selangor" saves both sides a wasted call.</li></ul>
<h3>When is an area page worth making?</h3>
<p>Only when something on it is true for that area alone:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="When an area page is worth making"><table><thead><tr><th scope="col">Worth a page</th><th scope="col">Not worth a page</th></tr></thead><tbody>
<tr><td>You have a branch or a team based there</td><td>Only the town name changes</td></tr>
<tr><td>The price, call-out charge or hours are different there</td><td>The same words under a new heading</td></tr>
<tr><td>You can show jobs you did there, with photos</td><td>A list of postcodes and nothing else</td></tr>
</tbody></table></div>
<p>For where to write your areas so customers and Google both see them, read <a href="/blog/local-seo-malaysia/#say-where-you-work">step 1 of our local SEO guide</a>.</p>` },
      { id: 'prices', h: 'How do you show a price when every job is different?', html: `<p>Show a starting price for your most common job, say exactly what it covers, then list what makes it go up. A page with no price at all leaves the customer guessing.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="How to show a price for a service"><table><thead><tr><th scope="col">What to show</th><th scope="col">What it tells the customer</th><th scope="col">Example wording</th></tr></thead><tbody>
<tr><th scope="row">A "from" price</th><td>The lowest price for a normal job</td><td>Servicing from RMXX for one wall unit</td></tr>
<tr><th scope="row">What it covers</th><td>What they get for that price</td><td>Includes the visit, the labour and a written report</td></tr>
<tr><th scope="row">Call-out charge</th><td>What a visit costs if they do not go ahead</td><td>Inspection RMXX, taken off the bill if you proceed</td></tr>
<tr><th scope="row">What changes it</th><td>Why their own quote may be higher</td><td>More for cassette units, high ceilings and parts</td></tr>
<tr><th scope="row">The date</th><td>That the price is current</td><td>Prices last checked: the month and year</td></tr>
</tbody></table></div>
<p>RMXX stands for your own figure. Use a real one: a "from" price that no customer ever pays costs you their trust on the first call.</p>
<h3>If you charge by the hour or by the project</h3>
<p>A consultant can show a price the same way. Give a fixed fee for a first review, a day rate, or the usual range for a common project, and say what decides where a client lands in that range. If you cannot give any figure, explain how the fee is worked out and how long a written proposal takes.</p>
<div class="btip"><b>Tip</b>Write the price list once and use the same figures on your website, your Google Business Profile and your WhatsApp replies. A customer who sees two prices trusts neither.</div>` },
      { id: 'quote-form', h: 'What should a quote form ask?', html: `<p>Ask only for what you need to give a first price. Work it out backwards: write down what you ask on the phone before you can quote, and make those your fields.</p>
<p>These two examples show the idea. One is for an aircond job, the other for a consultant.</p>
${serviceLayouts.forms}
<h3>What both forms leave out</h3>
<ul><li><b>The full address.</b> The area is enough for a price. Ask for the address when you confirm the visit.</li>
<li><b>An email address, for a home job.</b> If you call back, the phone number is enough.</li>
<li><b>"How did you hear about us?"</b> Ask it in the conversation afterwards.</li>
<li><b>Anything you would not use to quote.</b> If an answer never changes your price, the question can go.</li></ul>
<h3>What every quote form needs</h3>
<ul class="bcheck"><li><b>Choices to tap</b> instead of boxes to type in, wherever you already know the possible answers: the kind of job, the kind of property, the timing.</li>
<li><b>A label above every field,</b> so it stays in view after the customer starts typing.</li>
<li><b>One line on what happens next,</b> and when you reply. Then keep to it.</li>
<li><b>A test from your own phone</b> every month, to check that the message still reaches the right person.</li></ul>` },
      { id: 'whatsapp-or-form', h: 'WhatsApp or a form: which one, and when?', html: `<p>Offer both, and lead with the one that fits the job. Our <a href="/blog/landing-page-lead-generation/#form-or-whatsapp">lead generation guide</a> compares the two in general. For service work, the kind of job decides:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Which contact button to lead with, by kind of service job"><table><thead><tr><th scope="col">Kind of job</th><th scope="col">Lead with</th><th scope="col">Why</th></tr></thead><tbody>
<tr><th scope="row">Something is broken today</th><td>Call and WhatsApp</td><td>The customer wants an answer now, and can send a photo</td></tr>
<tr><th scope="row">Routine work that can wait</th><td>A short form, or WhatsApp with a ready message</td><td>You get the same details every time</td></tr>
<tr><th scope="row">Large or regular work</th><td>A form, then a site visit</td><td>Nobody can price it before seeing it</td></tr>
<tr><th scope="row">Advice or consulting</th><td>A form that asks for a first call</td><td>The client wants to explain in their own words, at a set time</td></tr>
</tbody></table></div>
<p>A WhatsApp button can open the chat with the first words already typed, such as "Hi, I need aircond servicing. Number of units:". Make yours with the free link maker in our <a href="/blog/whatsapp-link-malaysia/">WhatsApp link guide</a>.</p>
<div class="btip"><b>Tip</b>Show your reply hours beside the button. A message sent at 11 pm can wait until morning if the page said so.</div>` },
      { id: 'photos', h: 'Which photos of real jobs should you show?', html: `<p>Show your own work: the job before and after, your team doing it, and the van or tools the customer will see arrive. Google's SEO Starter Guide says to use images that are "sharp and clear" and to "place them near text that's relevant to the image" (<a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">Google's SEO Starter Guide</a>). So each photo belongs on the page for that service, with a caption.</p>
<h3>What should you ask the customer first?</h3>
<p>The job was in someone's home or office. Ask before you take the photo, and again before you publish it. Keep the reply.</p>
<ul class="bcheck"><li><b>May we photograph the work?</b> Say what you will photograph: the unit, the room or the finished floor.</li>
<li><b>May we show it on our website and social media?</b> A photo for your records and a photo for the public are two different requests.</li>
<li><b>May we name the area?</b> "A condo in Petaling Jaya" is enough. Leave out unit numbers, house numbers and car plates.</li>
<li><b>Is anyone in the picture?</b> Keep the customer, their family and their staff out of the shot unless they agree to be in it.</li>
<li><b>May we use your words?</b> Ask separately before you publish what they said about the job, or their name.</li></ul>
<p>Write the caption while you remember the job: the kind of work, the kind of property and the area. "Chemical wash of two wall units, condo in Petaling Jaya" tells the next customer you have done their job before.</p>` },
      { id: 'google-profile', h: 'How does Google Business Profile work for a business that travels?', html: `<p>Google calls it a service-area business: one that "visits or delivers to customers directly but doesn’t serve customers at their business address". These are Google's own rules, read on 31 December 2026.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Google's rules for a service-area business"><table><thead><tr><th scope="col">Topic</th><th scope="col">What Google says</th></tr></thead><tbody>
<tr><th scope="row">Your address</th><td>"If you’re a service-area business, you should hide your business address from customers."</td></tr>
<tr><th scope="row">How many profiles</th><td>One for the whole area you serve. A second location with its own staff and its own service area may have its own profile.</td></tr>
<tr><th scope="row">How many areas</th><td>"You can set up to 20 service areas based on the cities, postal codes, or other areas you serve."</td></tr>
<tr><th scope="row">How far</th><td>The overall area "shouldn’t extend farther than about 2 hours of driving time from where your business is based", though Google adds that larger areas may suit some businesses.</td></tr>
<tr><th scope="row">A circle on the map</th><td>Not possible: "You can’t set your service area as a radius distance around your business."</td></tr>
<tr><th scope="row">A virtual office</th><td>A mailing address where you do not work cannot be listed. A shared office must have clear signage, receive customers and be staffed by your own team during business hours.</td></tr>
<tr><th scope="row">Customers also come to you</th><td>You may show the address and a service area if you have permanent signage there and your team can receive customers during the stated hours.</td></tr>
</tbody></table></div>
<p>The number of areas, the rule on circles and the permanent signage are in <a href="https://support.google.com/business/answer/9157481?hl=en" rel="noopener">Google's service-area guide</a>. The other rows are in <a href="https://support.google.com/business/answer/3038177?hl=en" rel="noopener">Google's guidelines for representing your business</a>.</p>
<p>Your profile may also list your services. Google says businesses in certain categories "might have the option" to add them, and that you can include "descriptions and prices" (<a href="https://support.google.com/business/answer/9455399?hl=en" rel="noopener">Google's services guide</a>). Use the same service names on your profile and on your website.</p>
<p>To create, claim or verify the profile, follow our <a href="/blog/google-business-profile-malaysia/">Google Business Profile guide</a>.</p>` },
      { id: 'licences', h: 'Which licences and registrations can a customer check?', html: `<p>Show the number of each licence or registration you hold for the work you do, and link to the official page where a customer can check it. A customer who is about to let a stranger into their home wants proof they can test for themselves.</p>
<p>We opened each official page below on 25 December 2026. They cover the kinds of work used as examples in this guide. Your trade may have others: for a "type of business requiring prior approval", SSM tells registered businesses to obtain "the appropriate license, permit, or letter of authorization from the relevant authorities", "even if the business has been registered with SSM".</p>
<div class="btable fit names" tabindex="0" role="region" aria-label="Licences and registrations a customer can check, by kind of work"><table><thead><tr><th scope="col">Kind of work</th><th scope="col">What the official page says, and where a customer can check</th></tr></thead><tbody>
<tr><th scope="row">Aircond servicing or repair that uses a listed refrigerant</th><td>The Environmental Quality (Refrigerant Management) Regulations 2020 say no person shall do work that "involves the use of refrigerants" "unless he is a trained person who has attended any course for refrigerant handling certified by the Director General". They define a refrigerant as a substance listed in their two schedules, which name CFC and HCFC gases, such as HCFC-22 (R22). <b>Where to check:</b> Ask to see the technician's CSTP card or certificate. The Department of Environment also has a <a href="https://ecstp.doe.gov.my/technician" rel="noopener">technician search</a>, but part of a name did not find anyone when we tried it.</td></tr>
<tr><th scope="row">Wiring in a home</th><td>The Energy Commission, the regulator for Peninsular Malaysia and Labuan, says: "Consumers need to contact any electrical contractor registered with the Energy Commission to carry out inspection and internal house wiring work." <b>Where to check:</b> The Commission's <a href="https://ecos.st.gov.my/senarai-kontraktor-elektrik-berdaftar" rel="noopener">list of registered electrical contractors</a>, by company name or state.</td></tr>
<tr><th scope="row">Water pipes and fittings fed from the public main</th><td>SPAN, the water regulator for Peninsular Malaysia and Labuan, says a permit is needed to build, connect, alter or repair them. Its IPA Type A permit is the one for water plumbers. <b>Where to check:</b> SPAN's <a href="https://www.span.gov.my/article/view/permit-ipa-jenis-a1-a2-2" rel="noopener">list of Type A1 and A2 permit holders</a>, by state, with each permit's number and end date.</td></tr>
<tr><th scope="row">Construction work</th><td>CIDB says it is "mandatory for all contractors whether local or foreign to register" with CIDB "before undertaking and completing any construction work in Malaysia", except those the Act exempts. <b>Where to check:</b> CIDB's <a href="https://cims.cidb.gov.my/smis/regcontractor/reglocalsearchcontractor.vbhtml" rel="noopener">contractor search</a>, by name or registration number, with a filter for valid or expired.</td></tr>
<tr><th scope="row">Calling yourself an accountant, or practising as one</th><td>The Malaysian Institute of Accountants (MIA) says "no one can hold himself out or practise as an Accountant unless he is registered as a member of the Malaysian Institute of Accountants". <b>Where to check:</b> Ask for the person's MIA membership number, and confirm it with the institute directly.</td></tr>
<tr><th scope="row">Acting as a tax agent</th><td>The Inland Revenue Board says taxpayers "are responsible to ensure that the tax agent appointed is approved by the Ministry of Finance Malaysia (MOF) and that the approval remains valid and in force". <b>Where to check:</b> The Ministry of Finance's <a href="https://mycukai.treasury.gov.my/portal/web/guest/carian-lhdn-public" rel="noopener">search for approved tax agents</a>.</td></tr>
</tbody></table></div>
<p>The sources for each row are listed at the end of this guide. Each regulator decides which jobs its rule covers, so ask the regulator when you are not sure about yours. For your SSM registration number, see <a href="/blog/company-website-malaysia/#company-details">which company details to show</a>.</p>
<h3>How to show a licence on your website</h3>
<ul class="bcheck"><li><b>The number and the register it belongs to,</b> on the page for that service and in the footer.</li>
<li><b>The name it is under.</b> If a technician holds the certificate, name the technician. Do not present it as the company's.</li>
<li><b>A link to the regulator's own search page,</b> so the customer checks it there. Search for yourself first, to be sure it finds you.</li>
<li><b>The end date,</b> if it has one. Update the page on the day you renew.</li>
<li><b>Only what you hold today.</b> Take a number down when it lapses.</li></ul>` },
      { id: 'found-on-google', h: 'How does a service business get found on Google?', html: `<p>SEO for a service business is mostly the work in this guide: a page for each service, your real areas in plain words, and proof that you do the job. Three things add to it:</p>
<ul><li><b>Use the words customers use.</b> If they search for "aircond servicing", do not call the page "Climate solutions". Our <a href="/blog/keyword-research-seo-malaysia/">keyword research guide</a> shows how to find those words.</li>
<li><b>Keep your Google Business Profile complete,</b> and matching your website: the same name, phone number, services and areas.</li>
<li><b>Invite every customer to leave a review</b> after the job. Our <a href="/blog/local-seo-malaysia/#real-reviews">local SEO guide</a> covers how to ask and how to reply.</li></ul>
<p>Nobody can promise a place on Google. For websites and landing pages we build, our <a href="/seo-services-malaysia/">SEO services in Malaysia</a>, called XpertRank™, keep the SEO going every month, with keyword tracking, on-page edits and technical checks. The profile and the reviews stay with you.</p>` },
      { id: 'how-many-pages', h: 'How many pages does a service business need?', html: `<p>Count one page for each service that passes the test above, then add the pages every business needs. This plan is a starting point:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="A page plan by size of service business"><table><thead><tr><th scope="col">Your business</th><th scope="col">Pages to start with</th></tr></thead><tbody>
<tr><th scope="row">One person, one or two services</th><td>Home, a page for each service, Contact. With ads for one service, a single landing page can be enough.</td></tr>
<tr><th scope="row">A small team, three to six services</th><td>Home, a page for each service, Areas, Our work, About, Questions, Contact.</td></tr>
<tr><th scope="row">Several teams, or homes and offices</th><td>All of the above, plus a page for each kind of customer, a page for each branch, and guides that answer the questions you hear every week.</td></tr>
</tbody></table></div>
<p>The first plan is 3 or 4 pages, and the second is 9 to 12. Count yours, then match it to the website pages in the table below.</p>
<p>These are our XpertForge™ website builds. All three include the writing, keyword research, a contact page and a WhatsApp button.</p>
${buildTable}
<p>${offerOn() ? `These are launch prices until ${offer.endsText}. After that, ${starter.name} costs ${px(starter, 'new')}, ${business.name} ${px(business, 'new')} and ${growth.name} ${px(growth, 'new')}. ` : ''}Compare everything included on the <a href="/packages/">packages page</a>.</p>
<p>Promoting one service with ads? The XpertForge™ Landing page package gives you ${landingList}. Google Ads setup means we set up your Google Ads account. You create the campaign and pay Google for the ads. Our <a href="/blog/landing-page-examples-malaysia/">landing page examples</a> show what one page can hold.</p>` },
      { id: 'before-launch', h: 'What should you check before the website goes live?', html: `<ul class="bcheck"><li>Each service a customer asks for by name has its own page.</li>
<li>Every service page says what is included, what is not, and which areas it covers.</li>
<li>A "from" price, or the way the fee is worked out, is on every service page.</li>
<li>The quote form asks only what you need to quote, and says what happens next.</li>
<li>The call button and the WhatsApp button work from a phone, and a test enquiry reached the right person.</li>
<li>Every photo is your own work, and the customer agreed to it.</li>
<li>Your full list of areas is in one place, with no copied page for each town.</li>
<li>If you visit customers and qualify for a Google Business Profile, it shows your service area, with the same phone number and service names as the website.</li>
<li>Licence and registration numbers match your documents, letter by letter.</li></ul>
<p>Want it planned, written and built for you? See our <a href="/website-design/">website design in Malaysia</a>.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>We read Google's pages on 31 December 2026 and the Malaysian pages on 25 December 2026. The tests, tables, example forms and example wording are our own advice. Rules and screens change, so follow what each page shows on the day.</p>
<ul><li><a href="https://support.google.com/business/answer/9157481?hl=en" rel="noopener">Google Business Profile Help: manage your service areas</a></li>
<li><a href="https://support.google.com/business/answer/3038177?hl=en" rel="noopener">Google Business Profile Help: guidelines for representing your business</a></li>
<li><a href="https://support.google.com/business/answer/9455399?hl=en" rel="noopener">Google Business Profile Help: manage your services</a></li>
<li><a href="https://developers.google.com/search/docs/essentials/spam-policies#doorways" rel="noopener">Google Search Central: spam policies, doorway abuse</a></li>
<li><a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">Google Search Central: SEO Starter Guide</a></li>
<li><a href="https://www.ssm.com.my/Pages/Services/Registration-of-Business-(ROB)/Registration/Responsibilities%20of%20Owners%20and%20Business%20Partners.pdf" rel="noopener">SSM: responsibilities of owners and business partners</a></li>
<li><a href="https://www.doe.gov.my/2021/10/01/peraturan-peraturan-kualiti-alam-sekeliling-pengurusan-refrigeran-2020/" rel="noopener">Department of Environment: Environmental Quality (Refrigerant Management) Regulations 2020</a>, regulation 5(1), and its <a href="https://ecstp.doe.gov.my/about" rel="noopener">e-CSTP technician programme</a></li>
<li><a href="https://www.st.gov.my/i-intend-carry-out-new-wiring-modification-wiring-upgrade-rewiring-additional-wiring-my-residence" rel="noopener">Energy Commission: wiring work at a residence</a></li>
<li><a href="https://www.span.gov.my/article/view/permit-structure" rel="noopener">SPAN: permit structure</a> and its <a href="https://www.span.gov.my/article/view/permit-ipa-jenis-a1-a2-2" rel="noopener">list of Type A1 and A2 permit holders</a></li>
<li><a href="https://www.cidb.gov.my/eng/contractor-registration/" rel="noopener">CIDB: contractor registration</a> and its <a href="https://cims.cidb.gov.my/smis/regcontractor/reglocalsearchcontractor.vbhtml" rel="noopener">contractor search</a></li>
<li>Malaysian Institute of Accountants: Members/Firm Search page, read on 25 December 2026</li>
<li><a href="https://www.hasil.gov.my/en/ejen-cukai/pelantikan-ejen-cukai-oleh-pembayar-cukai/pelantikan-ejen-cukai-secara-dalam-talian/" rel="noopener">Inland Revenue Board: appointing a tax agent</a> and the Ministry of Finance's <a href="https://mycukai.treasury.gov.my/portal/web/guest/carian-lhdn-public" rel="noopener">search for approved tax agents</a></li></ul>` },
    ],
    faqs: [
      { q: 'Is a landing page enough for a service business?', a: 'It can be, if you offer one service and send people to the page from ads or social media. Once you offer several services, give each one its own page, so every customer lands on the answer to their own job.' },
      { q: 'Can one page cover two services?', a: 'Yes, when the same customer books both in one visit and they share a price list. Give a service its own page when customers ask for it by name, or when its price or its buyer is different.' },
      { q: 'Should a service business show prices on its website?', a: 'Yes, where you can. Show a "from" price for your most common job, what it covers and what makes it higher. If every job is quoted, explain how the fee is worked out and how soon you send a quote.' },
      { q: 'Should I make a page for every town I serve?', a: 'No. Keep one full list of your areas in plain words. Make a page for one area only when something on it is true for that area alone, such as a branch, a different price or jobs you did there.' },
      { q: 'Do I have to show my home address if I work from home?', a: 'Not on Google Business Profile: Google says a service-area business should hide its address and show the areas it serves. On your website, show your areas and a way to reach you.' },
      { q: 'What is SEO for a service business?', a: 'It is the work of helping people find your service on Google: a clear page for each service, the areas you cover in plain words, a complete Google Business Profile and real reviews. Nobody can promise a place on Google.' },
    ],
    cta: { pill: 'XpertForge', title: 'Planning a website for your service business?', href: '/contact/', label: 'Tell us what you do' },
    related: ['company-website-malaysia', 'google-business-profile-malaysia', 'landing-page-lead-generation'],
  },
  // One page for the SEO and the website searches of a law firm.
  // THE RULES: the Legal Profession (Publicity) Rules 2001 are REVOKED. The Legal Profession (Publicity) Rules 2025 [P.U. (A) 462/2025] apply since
  // 1 January 2026 (Gazette of 26 Dec 2025; Bar Circular 471/2025). "Specialisation" may be claimed if justified; "expert" may not; fees may not be specified.
  // BUT Ruling 17.07(d) names "Publicity Rule 5", and Ruling 17.01(a) says a numbered reference means the 2001 Rules, whose Rule 5(1)(b)(i) barred specialist claims.
  // The published texts do not settle how the two fit, so never say plainly that a website may use "specialises in": say to check with the Bar Council first (25 Dec 2026).
  // The Bar Council's website rulings (Chapter 17, edition as at 14 Oct 2026) were written under the 2001 Rules and are under review: say so, never more.
  // Every rule was read on the Malaysian Bar's website or the Gazette it links to, on 25 Dec 2026.
  // THE RULINGS ARE IN OUR OWN WORDS (25 Dec 2026). Page 3 of the Rules and Rulings document prohibits using its content for commercial gain, and the
  // terms of the Malaysian Bar's website do not allow copying from it, circulars included. So never quote the Rulings or a circular here. Only single terms that must stay exact
  // may stay (Approved Information, the Bar's web address). Where our own words can't be exact, say less and let the link do the rest. Quotations from the Gazette (the 2025 Rules) stay.
  // Each rule on the page links to the rule itself. Never state a rule wider than its words. Read the Bar's pages again before changing any rule sentence.
  // REVIEWS: one careful line only, in the city-searches section (25 Dec 2026). Neither the 2025 Rules nor the Rulings mention reviews, but the two
  // guides we link to tell every business to ask for them and to thank people by name, which could show who a firm's client is (Rule 7(c), Ruling 5.17(f)).
  // Keep it to that one line. Never write that reviews are allowed or banned, and add nothing about ratings or testimonials.
  // The links to the Gazette and the Rulings end in #page=N (the page of the PDF, not the printed number). Check every number again when the Bar publishes a new edition.
  // We must fit the rules too: no fee page, no "best" or "expert" wording, no outcome promise, no playful example and no celebration effect is offered to a firm here.
  {
    slug: 'law-firm-seo-malaysia', tag: 'Law firms', art: 'lawfirm', date: '2026-12-28',
    h1: 'Law firm SEO in Malaysia: a law firm website that follows the publicity rules',
    title: 'Law Firm SEO and Law Firm Website Guide for Malaysia',
    description: 'Law firm SEO and websites in Malaysia: what the Publicity Rules 2025 and the Bar Council rulings allow, words to avoid, practice pages, lawyer profiles and a checklist.',
    card: 'What the Publicity Rules 2025 allow on a law firm website, the Bar Council website rulings, sober wording, practice pages, lawyer profiles and a checklist.',
    short: `In Malaysia, a law firm under the Malaysian Bar can have a website, as long as the site keeps to information that the profession's rules permit. What the firm tells the public there, on Google or in a directory has to follow the Legal Profession (Publicity) Rules 2025, in operation since 1 January 2026. In short: nothing misleading or impossible to verify, no claim to be an expert, no fees, no comparison with or criticism of another lawyer's or firm's fees or quality of service, and no breach of a client's confidence. The Bar Council's website rulings add duties, such as reporting the website address within 1 month. The firm stays responsible, so far as it is or should be within its control, for what anyone publishes on its behalf.`,
    sections: [
      { id: 'which-rules', h: 'Which publicity rules apply to a law firm website in Malaysia?', html: `<p>The Legal Profession (Publicity) Rules 2025 [P.U. (A) 462/2025]. They came into operation on 1 January 2026 (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf" rel="noopener">the 2025 Rules in the Federal Gazette</a>, linked from <a href="https://www.malaysianbar.org.my/article/members/laws-bc-rulings-and-practice-directions/legal-profession-publicity-rules-2025/legal-profession-publicity-rules-2025/legal-profession-publicity-rules-2025" rel="noopener">the Malaysian Bar's page</a>). The Legal Profession (Publicity) Rules 2001 have been revoked, although the published website rulings still refer to some of their provisions.</p>
<ul><li><b>Who they apply to.</b> <a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=10" rel="noopener">Rule 2</a>: "every advocate and solicitor, foreign lawyer, Malaysian law firm, international partnership and qualified foreign law firm". They do not apply to a web design or SEO company directly.</li>
<li><b>What counts as publicity.</b> <a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=10" rel="noopener">Rule 3</a>: to make known to the public "through any medium", including "any form or medium whether in printed or electronic form" and "any exposure, whether paid for or not, in any public medium". A website, a Google Business Profile and a directory listing are all electronic publicity. The rule also counts "any contact with a prospective client initiated by or on behalf of the person", such as a message the firm or its agency sends first.</li>
<li><b>Who answers for it.</b> <a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 9(1)</a>: the firm, and each lawyer for their own publicity, is responsible, so far as it is or should be within their control, "whether such publicity is done by the person, any employee of the person or any party acting on behalf of the person". What an agency writes for the firm is the firm's publicity.</li></ul>
<p>The Bar Council also publishes its Rules and Rulings, with a chapter on law firm websites. The current edition is dated 14 October 2026. The Bar's circular on the new Rules says the rulings are being looked at again: some may be changed, paused or dropped, and new ones may be added (<a href="https://www.malaysianbar.org.my/cms/upload_files/document/Circular%20No%20471-2025.pdf" rel="noopener">Circular No 471/2025</a>). So read the current copy before you rely on a ruling.</p>
<p>We read the Malaysian Bar's rules and rulings only. If your firm answers to another law society, check its rules.</p>` },
      { id: 'may-and-may-not', h: 'What may a law firm put on its website, and what may it not?', html: `<p>The 2025 Rules set principles. They do not give a list of approved information. Check every fact against the rules in this table, then against the website rulings in the next section.</p>
<div class="btable" tabindex="0" role="region" aria-label="The Legal Profession (Publicity) Rules 2025 and what each means on a law firm website"><table><thead><tr><th scope="col">Rule</th><th scope="col">What it says</th><th scope="col">On the website</th></tr></thead><tbody>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=11" rel="noopener">Rule 4</a></th><td>Publicity "shall not adversely affect the dignity and standing of the legal profession". The firm must also act with integrity, in the best interest of each client, and in a way that upholds the trust of clients and the public</td><td>Sober words and a sober design</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=11" rel="noopener">Rule 5(1)</a></th><td>Not "misleading, deceptive, false, offensive, prohibited by law", and nothing that "may reasonably be regarded" that way. Nothing that harms the profession's dignity and standing, or "brings or is calculated to bring" it into disrepute</td><td>Every statement is true, and nobody could fairly call it misleading</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(a) and (b)</a></th><td>Publicity is misleading if it "contains a material misrepresentation" or "omits a material fact"</td><td>Leave nothing out that would change what a reader understands</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(c)</a></th><td>Or if it "contains information that cannot be verified"</td><td>Keep proof of each year, number, membership and award</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(d)</a></th><td>Or if it "is likely to create an unjustified expectation about the results that can be achieved"</td><td>No promise about how a matter will end</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 6(1)</a></th><td>"Any person may claim specialisation in his or its publicity but shall not claim to be an expert in any area of practice."</td><td>No "expert". Check with the Bar Council before a page says "specialises in"</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 6(2) and (3)</a></th><td>The claim must be one that "can be justified". The factors include qualifications, experience, the proportion of time spent in the field and the level of success achieved</td><td>Keep a note of what justifies each claim of specialisation</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(a)</a></th><td>Shall not "specify the fees charged by the person for his or its services"</td><td>No fee list and no "from RM" price</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(b)</a></th><td>No "comparison or criticism in relation to the fees charged or the quality of the services provided by any other person"</td><td>No comparing or criticising another lawyer's or firm's fees or quality of service</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(c)</a></th><td>No reference to a case the firm acted in, where giving the information "will result in a breach of confidentiality owed to any client or former client"</td><td>Mention a matter only when no confidence is breached</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=14" rel="noopener">Rule 9(3)</a></th><td>On learning of an impropriety, use "best endeavours to rectify or withdraw the publicity", so far as it is or should be within the firm's control. Keep the Bar Council "informed in writing"</td><td>Fix or remove the page, and write to the Bar Council</td></tr>
<tr><th scope="row"><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=14" rel="noopener">Rule 9(2) and (4)</a></th><td>It is for the firm to satisfy the Bar Council that its publicity "complies with the overriding principles" in Rule 4. After due inquiry, the Bar Council may order publicity that appears to break the Rules to be changed or removed</td><td>Be ready to show why each statement complies</td></tr>
</tbody></table></div>
<p>Some of the Bar Council's rulings name things that may be shown. <a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=26" rel="noopener">Ruling 5.17</a> covers qualifications, jobs held outside law firms, memberships, and published writing and talks, among others. <a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=26" rel="noopener">Ruling 5.18</a> lets a firm mention the awards it has received, on its website too. <a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=24" rel="noopener">Ruling 5.10</a> lets publicity carry a lawyer's photograph, as long as the picture does not clash with the profession's dignity.</p>` },
      { id: 'website-rulings', h: 'What do the Bar Council website rulings ask for?', html: `<p>Chapter 17 of the Rules and Rulings is about law firm websites. It lets a firm have a website, and it limits what the site may hold: Approved Information about the firm and its lawyers, plus whatever else the rulings, the publicity rules and the Bar Council's other rules permit. Approved Information is a term from the 2001 Rules. The 2025 Rules do not use it.</p>
<p>The table gives the main points in our own words. It is shorter than the rulings, so open the number beside each point to read the ruling itself. We used the edition dated 14 October 2026.</p>
<div class="btable" tabindex="0" role="region" aria-label="Bar Council website rulings in our own words, and what each means for a law firm website"><table><thead><tr><th scope="col">Ruling</th><th scope="col">What it asks, in our words</th><th scope="col">On the website</th></tr></thead><tbody>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=68" rel="noopener">17.02</a></th><td>The website has to follow the publicity rules, the rulings and the other laws that apply. So does its address, with or without the firm's name in it</td><td>Check the domain name as well as the pages</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=68" rel="noopener">17.04</a></th><td>The address has to be one the Bar Council accepts. Tell the Council what it is within 1 month of the site going online, and again within 1 month of any change. If the Council stays silent, that is not approval</td><td>Choose a sober domain. Put the report in the launch plan</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=69" rel="noopener">17.05(a)</a> and <a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=58" rel="noopener">14.14</a></th><td>A disclaimer may sit on the home page, or elsewhere if the home page has a link to it that visitors will notice. No statement may try to escape responsibility for what a lawyer or the firm did or failed to do</td><td>You may say that articles are general information. Do not say that the firm or its lawyers accept no responsibility for their work</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=69" rel="noopener">17.05(b)</a></th><td>The home page has to link to the Malaysian Bar's own website: www.malaysianbar.org.my, unless the Council names a newer address. Links to other websites are usually fine if those websites also follow the publicity rules, the rulings and the other laws that apply</td><td>Add the link to the home page. Check every other website you link to</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=69" rel="noopener">17.05(c)</a></th><td>Text or graphics hidden in the website's code are allowed only where the website needs them. They also have to respect Rule 5(1)(a) of the 2001 Rules</td><td>Titles and descriptions say what the page says. No hidden keyword lists</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=69" rel="noopener">17.05(d)</a></th><td>Counting visitors is allowed. Letting the public see the count is not</td><td>Use analytics, but show no visitor counter</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=69" rel="noopener">17.05(e)</a> and <a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=70" rel="noopener">(g)</a></th><td>Visitors may be given a way to contact the firm about what the site says, or to find out more before they choose a lawyer. But nobody should become a client on the website itself, or just by using it</td><td>A form may take an enquiry. Say beside it that an enquiry does not make the firm your lawyer</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=70" rel="noopener">17.07(d) and (e)</a></th><td>The site may not carry adverts or publicity about anyone except the lawyer or the firm. It also has to respect Rule 5 of the 2001 Rules, which this ruling still names</td><td>No adverts, sponsors or promotion for other businesses. Check with the Bar Council before you use "specialist"</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=70" rel="noopener">17.08</a></th><td>None of the website rulings is permission to tout, openly or in a roundabout way, or to do something made to come across as touting. The Bar Council judges what counts</td><td>Write pages that inform. Leave out anything that touts for work</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=71" rel="noopener">17.09</a></th><td>The firm has to take suitable steps so that building and showing the site does not infringe anyone else's rights, such as copyright</td><td>Use only photos and fonts the firm has the right to use</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=71" rel="noopener">17.10(a)</a></th><td>A site with no multimedia effects: print every page, and every new version after a change. Keep the prints at the firm's main place of business for 12 months or more after each goes online. If the Bar Council asks, show them by its deadline</td><td>Print at launch and after every change, and write the date on each print</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=71" rel="noopener">17.10(b)</a></th><td>A site with multimedia effects: give the Bar Council a copy of every page and version, by the date it sets. The copy has to show the site as it was, effects included, and the Council must be able to open it at its office</td><td>Keep a dated copy of every version, in a format that still plays effects such as video</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=71" rel="noopener">17.11</a></th><td>Rule 52 of the Etiquette Rules covers the website too: no sharing of costs or profits with an unqualified person, and nothing of value given to one for obtaining or influencing legal work. Agreeing to it counts too. Ordinary staff bonuses are allowed (<a href="https://www.malaysianbar.org.my/article/members/laws-bc-rulings-and-practice-directions/legal-profession-practice-and-etiquette-rules-1978/rule-52-no-division-of-costs-or-profits-with-unqualified-person-" rel="noopener">Rule 52</a>)</td><td>Pay a website company for its work, never by the client or by the case</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=62" rel="noopener">14.23</a></th><td>A lawyer may not pay anyone for sending clients. This ruling does not stop a lawyer from sharing the fees for their own legal work with a qualified person</td><td>Do not buy enquiries or clients from a lead seller</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=71" rel="noopener">17.12</a></th><td>A firm that closes or stops practising has to take its website off the internet at once</td><td>Know who can take the website down</td></tr>
<tr><th scope="row"><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=45" rel="noopener">11.10</a></th><td>Lawyers and pupils may not photograph, film or record court proceedings (online too), any courtroom, exhibits in it, court holding areas or other banned court areas. They may not get someone else to do it, or post the result. The court's written permission is one exception</td><td>No pictures, clips or recordings from a courtroom or another restricted court area, unless an exception applies</td></tr>
</tbody></table></div>` },
      { id: 'words-to-avoid', h: 'Which words should a law firm avoid, and what can it write instead?', html: `<p>Avoid words that claim more than a fact can show. The table gives our reading of the 2025 Rules, with an Example of a sober version beside each. The Bar Council decides what complies, so ask it when a phrase is in doubt.</p>
<div class="btable wrap" tabindex="0" role="region" aria-label="Words for a law firm website to avoid, with an example of a sober version"><table><thead><tr><th scope="col">Avoid</th><th scope="col">Rule to check it against</th><th scope="col">Example of a sober version</th></tr></thead><tbody>
<tr><th scope="row">"Experts in family law"</th><td><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 6(1)</a>: no claim to be an expert</td><td>"Our family law work covers divorce, custody and maintenance."</td></tr>
<tr><th scope="row">"The best conveyancing lawyers in Selangor"</th><td><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(c)</a>: it cannot be verified. It also reads as a comparison with other lawyers' or firms' services (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(b)</a>)</td><td>"Conveyancing for house buyers and sellers in Selangor."</td></tr>
<tr><th scope="row">"We will win your case"</th><td><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(d)</a>: an unjustified expectation about results</td><td>"We explain the steps and the options at the first meeting."</td></tr>
<tr><th scope="row">"Fees from RM..."</th><td><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(a)</a>: no specifying of fees</td><td>"Ask us about fees when you enquire."</td></tr>
<tr><th scope="row">"Unlike other firms, we return calls"</th><td><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(b)</a>: no criticism of another lawyer's or firm's quality of service</td><td>"We reply to enquiries within one working day." Only if it is true</td></tr>
<tr><th scope="row">"Trusted by thousands"</th><td><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(c)</a>: it cannot be verified</td><td>"Established in 2009. Three partners and five lawyers."</td></tr>
<tr><th scope="row">A client's name or the details of a matter</th><td><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(c)</a>: no breach of confidentiality. <a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=26" rel="noopener">Ruling&nbsp;5.17</a>: in a deal you describe, name the client only if the client agreed first</td><td>"Acted for a developer in the sale of a commercial building." Published with the client's consent</td></tr>
</tbody></table></div>
<p><b>"Specialises in" needs care.</b> The 2025 Rules allow a claim of specialisation that can be justified (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 6</a>). But the published website rulings still refer to the former Rule 5 (<a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=70" rel="noopener">Ruling 17.07(d)</a>), which barred claims to be a specialist (<a href="https://www.malaysianbar.org.my/cms/upload_files/document/Legal%20Profession%20(Publicity)%20Rules%202001%20-%20P.U.(A)%20345%20of%202001.pdf#page=5" rel="noopener">2001 Rules</a>). Check with the Bar Council before you use such a claim on a website.</p>` },
      { id: 'practice-pages', h: 'How do you write a page for each area of practice?', html: `<p>Give each area of practice its own page, written in the words a client would use. A person looking for help types "divorce lawyer" or "buying a house lawyer", not the name of a practice group. Our <a href="/blog/keyword-research-seo-malaysia/">keyword research guide</a> shows how to find those words.</p>
<p>A practice page that is useful to a reader, and plain enough for Google to understand, has six parts:</p>
<ol><li><b>Who the page is for,</b> in one or two sentences.</li>
<li><b>What the work covers,</b> as a short list.</li>
<li><b>How a matter usually goes:</b> the steps, and the documents to bring.</li>
<li><b>Who in the firm does this work,</b> with a link to each lawyer's profile.</li>
<li><b>How to enquire,</b> and what happens after the first message.</li>
<li><b>The date the page was last reviewed.</b></li></ol>
<p>Leave out fees (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(a)</a>), any promise about the result (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(d)</a>) and the word "expert" (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 6(1)</a>).</p>
<div class="btip"><b>Example: a page title</b>Family Law: Divorce, Custody and Maintenance | Example &amp; Co</div>
<p>One page per area also helps a search engine, because each page then answers one kind of search. Our <a href="/blog/seo-malaysia-guide/">guide to SEO in Malaysia</a> explains why.</p>` },
      { id: 'lawyer-profiles', h: 'What goes on a lawyer profile?', html: `<p>Facts a reader could check, and nothing else. <a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(c)</a> treats information that cannot be verified as misleading.</p>
<ul class="bcheck"><li>Name and position in the firm</li>
<li>Year of admission as an advocate and solicitor</li>
<li>Academic and professional qualifications</li>
<li>Areas of practice, described without "expert" or "specialist"</li>
<li>Languages spoken</li>
<li>Memberships, committee work, and a place on a recognised body's panel of arbitrators or mediators</li>
<li>Published writing and talks</li>
<li>A sober photograph</li>
<li>How to contact the lawyer</li></ul>
<p><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=26" rel="noopener">Ruling 5.17</a> covers three of these items: qualifications, memberships and panels, and writing and talks. It also covers work done outside law firms, such as teaching. The photograph comes from <a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=24" rel="noopener">Ruling 5.10</a>. The rest is our suggestion. Leave out adjectives about the lawyer, results in past cases and the names of clients who have not agreed.</p>
<div class="btip"><b>Example: a profile opening</b>Partner. Admitted as an advocate and solicitor in 2012. LLB (Hons). Practises in family law and estate administration. Speaks English, Malay and Mandarin.</div>` },
      { id: 'google-business-profile', h: 'How do you set up a Google Business Profile for a law firm?', html: `<p>Treat the profile as publicity. Under <a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=10" rel="noopener">Rule 3</a>, publicity includes "any exposure, whether paid for or not, in any public medium", so the name, description and photos on the profile follow the same rules as the website.</p>
<p>Google has its own rules for profiles, and several fit a law firm closely (<a href="https://support.google.com/business/answer/3038177" rel="noopener">Google's guidelines for representing your business</a>):</p>
<ul><li><b>Use the firm's real name.</b> Google says the name should reflect the "real-world name" of the business. Do not add an area of practice or a town to it.</li>
<li><b>Use the real office.</b> A virtual office "isn't eligible for a Business Profile". An office in a co-working space qualifies only if it has clear signage, receives clients there during business hours and is staffed by the firm's own people during those hours. That is Google's rule. The Bar Council has its own: a virtual office is allowed only as a firm's one and only office, and on conditions (<a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=33" rel="noopener">Ruling 7A</a>).</li>
<li><b>The firm and its lawyers.</b> Google counts lawyers as individual practitioners. A lawyer may have a profile of their own if they deal with the public and can be contacted directly at that office during its stated hours. Where several lawyers work at one office, the firm has its own profile, and a lawyer's profile carries "only the name of the practitioner". Where only one lawyer meets the public at an office and represents a branded organisation, Google says it is best to share one profile with it, named "[brand/company]: [practitioner name]".</li>
<li><b>No extra profiles for each area of practice.</b> "A practitioner shouldn't have multiple Business Profiles to cover all of their specializations."</li>
<li><b>Few, exact categories.</b> Google asks for "the fewest number of categories it takes to describe your overall core business".</li>
<li><b>No prices in the description.</b> Google does not allow a description that focuses on promotions and prices. <a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(a)</a> rules out fees in any case.</li></ul>
<p>For photos, show the office and the team. Leave out pictures taken in a courtroom (<a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=45" rel="noopener">Ruling 11.10</a>, which has a few exceptions). To create and verify the profile, see our <a href="/blog/google-business-profile-malaysia/">Google Business Profile guide</a>. It is written for every kind of business, so for a law firm the points above come first.</p>` },
      { id: 'city-searches', h: 'How does a law firm get found for searches with a city in them?', html: `<p>Say plainly where the office is and which areas of practice it handles there. Many people add a place to the search, such as "law firm in Kuala Lumpur" or "divorce lawyer Petaling Jaya".</p>
<ul><li><b>Put the office address on the home page, the contact page and the footer,</b> written the same way each time, and the same as on the Google Business Profile.</li>
<li><b>Say so if the address is shared.</b> A firm that works from a virtual office must tell the public, wherever its website gives the address, that others share that address and its facilities and services (<a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=34" rel="noopener">Ruling 7A.02(e)</a>).</li>
<li><b>Name the place on the practice page</b> where it is true and natural, in the title and the first paragraph.</li>
<li><b>Give each real office its own page,</b> with its address, phone number, hours, the lawyers based there and directions.</li>
<li><b>Do not suggest an office where the firm has none.</b> That would be a material misrepresentation (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(a)</a>).</li></ul>
<div class="btip"><b>Example: a page title</b>Family Law in Petaling Jaya | Example &amp; Co</div>
<p>The Malaysian Bar's own Legal Directory is one more place to be found. A firm can show two areas of practice there for free. Each further one costs RM150 a year (<a href="https://www.malaysianbar.org.my/cms/upload_files/document/Circular%20No%20167-2026.pdf" rel="noopener">Circular No 167/2026</a>, dated 25 May 2026).</p>
<p>Our <a href="/blog/local-seo-malaysia/">local SEO guide</a> covers the general steps, and here too the publicity rules come first. That guide and the Google Business Profile guide both talk about reviews, which the 2025 Rules do not mention. Ask the Bar Council before you invite any. Never let a reply give away a confidence (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(c)</a>), and name no client who has not agreed.</p>` },
      { id: 'articles', h: 'Which articles should a law firm write?', html: `<p>Write the answers to the questions people ask before they call.</p>
<div class="btip"><b>Example questions</b>What documents do I need before I buy a house? What happens to a bank account when someone dies without a will? How do I reply to a letter of demand?</div>
<p>For each article:</p>
<ul class="bcheck"><li>Answer the question in the first paragraph, in plain words</li>
<li>Name the law you rely on</li>
<li>Name the lawyer who wrote or checked it, with a link to the profile</li>
<li>Show the date it was written and the date it was last reviewed</li>
<li>Leave out the details of real matters, unless no confidence is breached (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=13" rel="noopener">Rule 7(c)</a>)</li>
<li>Make no promise about a result (<a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf#page=12" rel="noopener">Rule 5(2)(d)</a>)</li></ul>
<p>A firm's journal, magazine or newsletter may go on its website too, as long as it follows the publicity rules, the rulings and the other laws that apply (<a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf#page=70" rel="noopener">Ruling 17.06</a>, which uses rule numbers from the 2001 Rules). Review old articles on a set date each year.</p>` },
      { id: 'checklist', h: 'What should you check before a law firm website goes live?', html: `<p>Go through this list with the partner who will approve the website.</p>
<ul class="bcheck"><li>A partner has read and approved every page, title and description</li>
<li>Every year, number, membership and award can be shown to be true, and no fact that matters is left out</li>
<li>No page says "expert". Any "specialises in" can be justified and was checked with the Bar Council first</li>
<li>No fees, and no comparison with or criticism of another lawyer's or firm's fees or quality of service</li>
<li>No promise about a result</li>
<li>No client or matter is named without consent, and no confidence is breached</li>
<li>The home page links to www.malaysianbar.org.my, and every other website you link to has been checked against the same rules</li>
<li>Any disclaimer is on the home page or one clear link from it, and nothing tries to escape responsibility for what a lawyer or the firm did or failed to do</li>
<li>No visitor counter, and no hidden text except what the website needs</li>
<li>The contact form says an enquiry does not make the firm your lawyer</li>
<li>The firm has the right to use every photo and font, and no photo shows a courtroom or a court area where the court bans photos</li>
<li>Nothing on the website advertises another business</li>
<li>A dated copy of every page is kept, printed or, for a website with multimedia effects, in a format that plays them. Someone is named to add a new copy after each change</li>
<li>The date to report the website address to the Bar Council is in the diary: within 1 month of launch</li>
<li>If the firm works from a virtual office, the website says that others share the address, its facilities and services</li>
<li>The Google Business Profile uses the firm's real name and real office</li></ul>
<p>The virtual office item, and the items from the Malaysian Bar link down to the address report, are our way of meeting the Bar Council's rulings. Those rulings are under review, so check the current edition first.</p>` },
      { id: 'how-we-work', h: 'How does SEOXpert work with a law firm?', html: `<p>We plan, write and build the website, and the firm reviews the draft and the words before launch.</p>
<ul class="bcheck"><li>We use XpertCore to research the searches for each area of practice, and agree with you which pages fit your package or quote</li>
<li>Plain, factual wording, written for a partner to check against the rules</li>
<li>Our prices are for the work itself, not for each enquiry or each client</li>
<li>No promise of a place on Google. Nobody controls Google</li></ul>
<p>We will not write a fee page, a page that calls the firm the best or its lawyers experts, or a promise about results, because the firm's rules do not allow them.</p>
<p>See <a href="/website-design/">website design in Malaysia</a> for how we plan and build, the <a href="/packages/">packages and prices</a>, and our <a href="/seo-services-malaysia/">SEO services in Malaysia</a>. XpertRank, our monthly SEO service, is for websites and landing pages we build. See what the <a href="/seo-audit-malaysia/">weekly technical SEO audit</a> checks, our <a href="/ai-seo-services-malaysia/">AI SEO services</a> for AI answers, and the <a href="/seo-packages-malaysia/">SEO packages and prices</a>.</p>
<p>For what any company website needs, read <a href="/blog/company-website-malaysia/">what to put on a company website</a>. Where its advice and the publicity rules differ, follow the rules.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>We read each rule cited here on the Malaysian Bar's website, or in the Federal Gazette it links to, on 25 and 26 December 2026. Rules and rulings change, so look at the date on each one.</p>
<ul><li><a href="https://lom.agc.gov.my/ilims/upload/portal/akta/outputp/3272266/PUA%20462_2025.pdf" rel="noopener">Legal Profession (Publicity) Rules 2025 [P.U. (A) 462/2025]</a>, Federal Gazette, 26 December 2025, and <a href="https://www.malaysianbar.org.my/article/members/laws-bc-rulings-and-practice-directions/legal-profession-publicity-rules-2025/legal-profession-publicity-rules-2025/legal-profession-publicity-rules-2025" rel="noopener">the Malaysian Bar's page on the 2025 Rules</a></li>
<li><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Circular%20No%20471-2025.pdf" rel="noopener">Malaysian Bar Circular No 471/2025</a>, 31 December 2025</li>
<li><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Rules%20and%20Rulings%20BC%202026-14%20oct%202026.pdf" rel="noopener">Rules and Rulings of the Bar Council</a>, updated as at 14 October 2026, listed on <a href="https://www.malaysianbar.org.my/list/members/laws-bc-rulings-and-practice-directions/rules-and-rulings-of-the-bar-council" rel="noopener">the Malaysian Bar's rulings page</a></li>
<li><a href="https://www.malaysianbar.org.my/article/members/laws-bc-rulings-and-practice-directions/legal-profession-practice-and-etiquette-rules-1978/rule-52-no-division-of-costs-or-profits-with-unqualified-person-" rel="noopener">Legal Profession (Practice and Etiquette) Rules 1978, Rule 52</a></li>
<li><a href="https://www.malaysianbar.org.my/cms/upload_files/document/Circular%20No%20167-2026.pdf" rel="noopener">Malaysian Bar Circular No 167/2026</a> on the Legal Directory, 25 May 2026</li>
<li><a href="https://support.google.com/business/answer/3038177" rel="noopener">Google Business Profile Help: guidelines for representing your business on Google</a></li></ul>` },
    ],
    faqs: [
      { q: 'Can a law firm in Malaysia do SEO?', a: 'The publicity rules do not name search engines or SEO. The Legal Profession (Publicity) Rules 2025 cover publicity through any medium. The Bar Council website rulings let a firm have a website that keeps to permitted information, but they do not give permission to tout, openly or in a roundabout way. So every page must follow the rules, and so must any contact with a prospective client that the firm or its agency starts.' },
      { q: 'Are the Legal Profession (Publicity) Rules 2001 still in force?', a: 'No. Rule 10 of the Legal Profession (Publicity) Rules 2025 revokes them. The 2025 Rules came into operation on 1 January 2026.' },
      { q: 'Can a law firm show its fees on its website?', a: 'No. Rule 7(a) of the Legal Profession (Publicity) Rules 2025 says publicity shall not specify the fees charged for services.' },
      { q: 'Can a lawyer say they specialise in an area of practice?', a: 'Rule 6 of the 2025 Rules allows a claim of specialisation that can be justified, but not a claim to be an expert. The published website rulings still refer to Rule 5 of the 2001 Rules, which barred claims to be a specialist. So check with the Bar Council before you use such a claim on a website.' },
      { q: 'Does a law firm have to tell the Bar Council about its website?', a: 'Yes, under the Bar Council rulings dated 14 October 2026. The firm has to report the website address within 1 month of going online, and any new address within 1 month of the change. The rulings are under review, so check the current edition.' },
      { q: 'Who is responsible for what a web agency writes for a law firm?', a: 'The firm, and each lawyer for publicity about their own practice. Rule 9(1) of the 2025 Rules covers what they, their employees or anyone acting for them put out, so far as it is or should be within their control.' },
    ],
    cta: { pill: 'XpertForge', title: 'A law firm website, planned for search', href: '/website-design/', label: 'Website design in Malaysia' },
    related: ['company-website-malaysia', 'google-business-profile-malaysia', 'local-seo-malaysia'],
  },
  // This guide is ONLY about being found. Building and platform prices stay with ecommerce-website-malaysia, payments with payment-gateway-malaysia,
  // SEO in general with seo-malaysia-guide; service and price searches stay with /seo-services-malaysia/ and /seo-packages-malaysia/.
  // Every Google fact was read on Google's own page on 25 Dec 2026 (Search Central and Merchant Center Help: the list is the sources section).
  // Malaysia is on Google's list for Shopping ads and free listings, in ringgit (support.google.com/merchants/answer/160637). Malay is not on its
  // list of supported languages. Read that page again before changing the free listings section.
  // The shop, its products and its price are an Example. SEOXpert shop builds have NO published price: always "Get a quote". No package is named here.
  // Nothing about reviews or star ratings: Google has separate rules for review markup, and this guide does not cover them.
  {
    slug: 'ecommerce-seo-malaysia', tag: 'Ecommerce SEO', art: 'shopseo', date: '2026-12-28',
    h1: 'Ecommerce SEO in Malaysia: how an online shop gets found on Google',
    title: 'Ecommerce SEO in Malaysia: How Online Shops Get Found',
    description: 'Ecommerce SEO in Malaysia, step by step: category and product pages, product text, colours and sizes, sold-out items, price and stock on Google, and free listings.',
    card: 'What a category page and a product page can each win, how Google shows price and stock, free listings in Malaysia, and a plan for the first month.',
    short: `Ecommerce SEO is the work of getting your category pages and product pages found on Google. Give each category page one broad search and each product page one exact search. Write your own product text, give every colour and size its own address, keep sold-out pages honest, and label price, stock, delivery and returns in the code so Google can show them. Malaysia is on Google's list for free product listings, with prices in ringgit (checked on 25 December 2026).`,
    sections: [
      { id: 'what-is-different', h: 'What is ecommerce SEO, and what is different for an online shop?', html: `<p>SEO for any website is about clear pages that answer a search. Our <a href="/blog/seo-malaysia-guide/">guide to SEO in Malaysia</a> explains that part. An online shop adds four problems of its own:</p>
<ul><li><b>Many pages that look alike.</b> Fifty products can share one supplier text, and one product can sit at many addresses.</li>
<li><b>Pages that come and go.</b> Products sell out, come back and end.</li>
<li><b>Facts that change every day.</b> The price and stock Google shows must match the page.</li>
<li><b>Filters and sorting.</b> Each choice can create a new address for the same list of products.</li></ul>
<p>Google publishes its own set of guides for shops (<a href="https://developers.google.com/search/docs/specialty/ecommerce" rel="noopener">Google's best practices for ecommerce sites</a>). This guide follows them, in plain words, for a shop in Malaysia.</p>
<p>Still deciding how to build the shop? Start with <a href="/blog/ecommerce-website-malaysia/">ecommerce website design in Malaysia: options and costs</a>.</p>` },
      { id: 'category-or-product', h: 'Which searches can a category page and a product page win?', html: `<p>A category page suits a broad search, where the shopper wants to compare. A product page suits an exact search, where the shopper already knows the item.</p>
<div class="btable" tabindex="0" role="region" aria-label="Example searches and the page that should answer each"><table><thead><tr><th scope="col">Example search</th><th scope="col">The shopper wants</th><th scope="col">Page that should answer</th></tr></thead><tbody>
<tr><th scope="row">baju kurung moden</th><td>To look through a range</td><td>Category page</td></tr>
<tr><th scope="row">baju kurung moden plus size</th><td>A narrower range</td><td>Sub-category page</td></tr>
<tr><th scope="row">baju kurung songket maroon size M</th><td>One item</td><td>Product page</td></tr>
<tr><th scope="row">how to wash songket</th><td>An answer</td><td>A guide or blog post</td></tr>
</tbody></table></div>
<p>Not sure which kind a search is? Type it into Google and look at the results. If most are lists of products, plan a category page. If most are single products, plan a product page. Our <a href="/blog/keyword-research-seo-malaysia/">keyword research guide</a> shows how to find the searches in the first place.</p>
<h3>What goes on a category page?</h3>
<ul class="bcheck"><li>A title and a heading that name the range in the shopper's words</li>
<li>Two or three sentences above the products: what the range is, who it suits and where you deliver</li>
<li>A normal link to every product in the range, and to each sub-category</li></ul>
<h3>How does Google find the products?</h3>
<p>By following links: from your menu to the categories, then the sub-categories, then the products. It generally does not use the search box in your shop. So give every product you want found a link from a category page. Google strongly recommends it, names a sitemap or a product file as the fallback, and suggests linking a best seller from the home page too (<a href="https://developers.google.com/search/docs/specialty/ecommerce/help-google-understand-your-ecommerce-site-structure" rel="noopener">Google on shop structure</a>).</p>
<p>If a category runs over several pages, give each page its own address and link the pages with normal links. Google's crawlers do not press a "load more" button (<a href="https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading" rel="noopener">Google on pagination</a>).</p>` },
      { id: 'product-text', h: 'How do you write product text of your own?', html: `<p>Write it from what you know about the product. Google's advice for any page is: "don't copy others' content in part or in its entirety: create the content yourself based on what you know about the topic" (<a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">Google's SEO Starter Guide</a>). Other shops that sell the same item may use the supplier's text too, and then it says nothing that their pages do not.</p>
<p>Put the facts a shopper asks about first. For its product listings, Google asks sellers to put "the most important details in the first 160 - 500 characters" of a description (<a href="https://support.google.com/merchants/answer/6324468" rel="noopener">Google Merchant Center Help: description</a>).</p>
<ul class="bcheck"><li><b>What it is and who it is for,</b> in one sentence</li>
<li><b>Material and measurements,</b> in centimetres, with your own size chart</li>
<li><b>What is in the parcel</b></li>
<li><b>Care,</b> such as hand wash only</li>
<li><b>Delivery and returns,</b> in a line or two on the page, with a link to the full policy. Leave them out of the Merchant Center description: delivery has its own settings there</li></ul>
<div class="btip"><b>Example: a supplier's text</b>Premium quality ladies dress. Comfortable fabric. Many colours available. Fast shipping.</div>
<div class="btip"><b>Example: your own text</b>Baju kurung moden in maroon cotton with a songket print. Cut loose at the waist, with two side pockets and a zip at the back. Size M fits a bust of up to 96 cm, and the full size chart is below. Hand wash in cold water.</div>
<h3>What if you have hundreds of products?</h3>
<p>Start with the products that sell most. Use one list of questions for every product, so the writing goes quickly and no fact is missed.</p>` },
      { id: 'variants', h: 'How do you handle one product in many colours and sizes?', html: `<p>On your website, keep it as one product, give each colour and size its own address, and tell Google they belong together.</p>
<p>Google asks shops to "make sure that each variant can be identified by a separate URL", and suggests two ways to do it (<a href="https://developers.google.com/search/docs/specialty/ecommerce/designing-a-url-structure-for-ecommerce-sites" rel="noopener">Google on addresses for shops</a>):</p>
<ul><li>A path, such as <code>/baju-kurung-songket/maroon</code></li>
<li>A query parameter, such as <code>/baju-kurung-songket?colour=maroon</code></li></ul>
<ul><li><b>One page, where a parameter picks the colour or size.</b> Google asks you to name the address without the parameter as the main one (the canonical address). Its results then usually point to that address (<a href="https://developers.google.com/search/docs/crawling-indexing/canonicalization" rel="noopener">Google on canonical addresses</a>), so give it a title that fits every colour.</li>
<li><b>A separate page for each colour.</b> In Google's example no single address stands for the whole group, and the code of each page links to the others (<a href="https://developers.google.com/search/docs/appearance/structured-data/product-variants" rel="noopener">Google on product variants</a>). Google still wants a canonical address named on every one of them, so agree with your developer which one.</li></ul>
<p>Either way, each address should open with its colour or size already chosen, so the picture, price and stock on the page match it.</p>
<p>In the code, the family is labelled as a product group. It names what changes, such as colour and size, and lists each variant with its own ID, price and stock. Google Merchant Center works differently: send each colour and size as a separate product with its own ID and details, and give them all the same item group ID (<a href="https://support.google.com/merchants/answer/6324507" rel="noopener">Google Merchant Center Help: item group ID</a>).</p>
<div class="btip"><b>Tip</b>On the website, we suggest one product text with clear choices, not a new text for every colour. It is easier for a shopper to compare and easier for you to keep up to date.</div>` },
      { id: 'sold-out', h: 'What should you do with sold-out and ended products?', html: `<p>Keep the page while the product is coming back. Redirect or remove it only when the product has ended.</p>
<div class="btable wrap" tabindex="0" role="region" aria-label="What to do with sold-out and ended products"><table><thead><tr><th scope="col">Situation</th><th scope="col">What to do</th><th scope="col">What Google says</th></tr></thead><tbody>
<tr><th scope="row">Sold out, coming back</th><td>Keep the page. Show "Sold out" clearly and label it out of stock in the code and in your product data</td><td>Stock in your product data "should always match the information on your website" (<a href="https://support.google.com/merchants/answer/6324448" rel="noopener">availability</a>)</td></tr>
<tr><th scope="row">Sold out, but you take orders for a later date</th><td>Label it as a back order, and show on the page the date it will ship</td><td>Pre-order is only for new products that have not been released yet. A back order needs an availability date, shown on the page (<a href="https://support.google.com/merchants/answer/6324448" rel="noopener">availability</a>)</td></tr>
<tr><th scope="row">Ended, and another product truly replaces it</th><td>Send the old address to that product with a permanent (301) redirect. Take the ended product out of your product data</td><td>"Only redirect when you have an equivalent replacement page" (<a href="https://developers.google.com/search/docs/crawling-indexing/troubleshoot-crawling-errors" rel="noopener">crawling errors</a>). "Remove any discontinued products from your product data" (<a href="https://support.google.com/merchants/answer/6324448" rel="noopener">availability</a>)</td></tr>
<tr><th scope="row">Ended, and nothing on your shop is a true replacement</th><td>Let the address answer "not found" (404). Take the product out of your category pages and your product data</td><td>"404 responses are not necessarily a problem, if the page has been removed without any replacement" (<a href="https://support.google.com/webmasters/answer/7440203" rel="noopener">Page indexing report</a>)</td></tr>
<tr><th scope="row">A category with no products</th><td>Ask your developer to add a noindex tag, or let it answer 404 if the category is gone</td><td>"If a category has no items, use a noindex robots meta tag" (<a href="https://developers.google.com/search/docs/specialty/ecommerce/designing-a-url-structure-for-ecommerce-sites" rel="noopener">addresses for shops</a>)</td></tr>
</tbody></table></div>
<p>If you list products in Google Merchant Center, a mismatch has a cost. When a product is sold out on the page but in stock in the data, Google disapproves the product.</p>
<div class="btip"><b>Good to know</b>To stop showing a product for a short time, Google says not to delete it from your product data: "Adding an offer back after deletion will take a significant amount of time before it can show again." It offers a pause setting instead, for up to 14 days (<a href="https://support.google.com/merchants/answer/6324448" rel="noopener">availability</a>).</div>` },
      { id: 'price-stock-delivery', h: 'How does Google show price, stock, delivery and returns?', html: `<p>Through structured data: labels in the code of the page that state the facts. With them, Google can show a price, stock, delivery and returns beside your result (<a href="https://developers.google.com/search/docs/appearance/structured-data/product" rel="noopener">Google on product structured data</a>). Google chooses what to show, and does not promise to show any of it.</p>
<div class="btable" tabindex="0" role="region" aria-label="What to label on a product page so Google can show it"><table><thead><tr><th scope="col">What a shopper can see</th><th scope="col">What the page states in its code</th><th scope="col">Check</th></tr></thead><tbody>
<tr><th scope="row">Name, picture and price</th><td>A product with its name, a picture and an offer with a price and a currency</td><td>For ringgit, the currency code is MYR. The price must be more than zero</td></tr>
<tr><th scope="row">In stock or sold out</th><td>The availability of the offer</td><td>It matches what the page shows today</td></tr>
<tr><th scope="row">Delivery cost and time</th><td>A delivery policy for the whole shop, or delivery details on one product</td><td>The same cost and time as your delivery page</td></tr>
<tr><th scope="row">Returns</th><td>A return policy for the whole shop, or for one product</td><td>The same number of days as your returns page</td></tr>
<tr><th scope="row">Colours and sizes</th><td>A product group that lists each variant</td><td>Each variant has its own address</td></tr>
<tr><th scope="row">Where the page sits in the shop</th><td>A breadcrumb: Home, category, product</td><td>Each step is a real page</td></tr>
</tbody></table></div>
<p>Two points from Google decide which pages qualify (<a href="https://developers.google.com/search/docs/appearance/structured-data/merchant-listing" rel="noopener">Google on merchant listings</a>):</p>
<ul><li><b>Shoppers must be able to buy on the page.</b> "Only pages where a shopper can purchase a product are eligible for merchant listing experiences, not pages with links to other sites that sell the product."</li>
<li><b>Label product pages, not lists.</b> Google recommends "focusing on adding markup to product pages instead of pages that list products or a category of products".</li></ul>
<p>You do not have to type these labels by hand for every product. Your shop can fill them in from the product details you enter, and Google notes that on a shop platform a plugin may be the easier way to add them. Your job is to check the result: paste a product address into Google's <a href="https://search.google.com/test/rich-results" rel="noopener">Rich Results Test</a> and read what it found. The details for delivery and returns are in Google's guides to <a href="https://developers.google.com/search/docs/appearance/structured-data/shipping-policy" rel="noopener">delivery policies</a> and <a href="https://developers.google.com/search/docs/appearance/structured-data/return-policy" rel="noopener">return policies</a>.</p>` },
      { id: 'free-listings', h: 'Are free listings in Google Merchant Center open to Malaysia?', html: `<p>Yes. Malaysia is on Google's list of countries for Shopping ads and free listings, with prices in Malaysian ringgit (MYR). The list also marks Malaysia as a country where the Shopping tab is available to users (<a href="https://support.google.com/merchants/answer/160637" rel="noopener">Google Merchant Center Help: supported countries and currencies</a>, checked on 25 December 2026).</p>
<p>With a free listing, your products "can appear at no cost on Google Search, Google Maps, Gemini, YouTube, the Shopping tab, Google Images, and Google Lens" (<a href="https://support.google.com/merchants/answer/9199328" rel="noopener">Google Merchant Center Help: free listings</a>). That is Google's general list, and not every place is open in every country: it says YouTube, for example, is available "in limited countries". Three things to know first:</p>
<ul><li><b>They are for product pages.</b> Google says free listings "help your product pages appear in search results, not other pages like homepages, shipping and return policies, or product category pages".</li>
<li><b>Switched on does not mean shown.</b> The setting gives Google permission to show your products. Google says it does not mean they will be shown to shoppers.</li>
<li><b>Use a language Google supports.</b> Malay was not on its list when we checked. A shop written only in Malay needs one supported language, such as English, for its product data and for the parts of the product page and checkout that shoppers need to choose and buy.</li></ul>
<h3>How do you start?</h3>
<ol><li><b>Open a Merchant Center account</b> and follow its set-up steps for your shop.</li>
<li><b>Add your products.</b> Google can read them from your website, but it says its crawler may not find every product, so a product file from your shop platform is the surer way (<a href="https://developers.google.com/search/docs/specialty/ecommerce/share-your-product-data-with-google" rel="noopener">Google on sharing product data</a>).</li>
<li><b>Open the Free listings page</b> in Merchant Center and read its status. Google says it is switched on by default in most cases.</li>
<li><b>Keep price and stock the same</b> in the product data and on the page, every day.</li></ol>
<p>You do not need Merchant Center to appear in the normal search results. Google says it "isn't mandatory" there, but is mandatory for some places, such as listings in the Shopping tab (<a href="https://developers.google.com/search/docs/specialty/ecommerce/share-your-product-data-with-google" rel="noopener">Google on sharing product data</a>).</p>` },
      { id: 'marketplace', h: 'Should you keep your own shop beside a marketplace shop?', html: `<p>You can run both, as long as each one is looked after. They do different jobs.</p>
<ul><li><b>A marketplace shop,</b> such as one on Shopee, Lazada or TikTok Shop, sits on the marketplace's address. Its layout and its rules are the marketplace's to set.</li>
<li><b>Your own shop</b> is the page you control: the title, the text, the pictures, the labels in the code and where the shopper goes next.</li></ul>
<p>Three habits keep the two from getting in each other's way:</p>
<ol><li><b>Let people buy on your own page.</b> A product page that only sends shoppers to your marketplace listing does not qualify for Google's merchant listings, which are for "pages where a shopper can purchase a product" (<a href="https://developers.google.com/search/docs/appearance/structured-data/merchant-listing" rel="noopener">Google on merchant listings</a>).</li>
<li><b>Write a text for your own shop.</b> We suggest not pasting the marketplace listing onto your own product page. Use the extra room for your full size chart, care and delivery details.</li>
<li><b>Keep name, price and stock in step.</b></li></ol>` },
      { id: 'pictures', h: 'How do you show many pictures without a slow page?', html: `<p>Load the first picture at once and let the rest wait. Google's own guide says that "images are often the largest contributor to overall page size, which can make pages slow and expensive to load" (<a href="https://developers.google.com/search/docs/appearance/google-images" rel="noopener">Google Images best practices</a>).</p>
<ul class="bcheck"><li><b>Use real image tags.</b> Google finds pictures in the <code>img</code> elements of a page, and "doesn't index CSS images".</li>
<li><b>Save them in a modern format.</b> Google Search supports WebP and AVIF, as well as JPEG and PNG.</li>
<li><b>Send the size the screen needs.</b> A small picture in a category list does not need the full-size photo behind it.</li>
<li><b>Show the main product photo straight away,</b> and let pictures lower down load as the shopper scrolls. Google warns: "Don't add lazy-loading to content that is likely to be immediately visible when a user opens a page" (<a href="https://developers.google.com/search/docs/crawling-indexing/javascript/lazy-loading" rel="noopener">Google on lazy loading</a>).</li>
<li><b>Name and describe each picture.</b> A file name such as <code>baju-kurung-songket-maroon.webp</code> and a short alt text tell Google what it shows.</li></ul>
<p>To check the result, look at Core Web Vitals. Google's targets are: the main content appears within 2.5 seconds, the page answers a tap in under 200 milliseconds, and the layout shift score stays under 0.1 (<a href="https://developers.google.com/search/docs/appearance/core-web-vitals" rel="noopener">Google on Core Web Vitals</a>). The Core Web Vitals report in Search Console shows how your pages perform.</p>` },
      { id: 'filters', h: 'How do you stop category filters creating endless addresses?', html: `<p>Decide which filter pages should be found, and keep Google's crawlers away from the rest.</p>
<p>Each filter and sort choice, such as colour, size, price or newest first, can add a piece to the address. Together they make a huge number of addresses for the same products. Google says this "can generate infinite URL spaces", with two results: its crawlers spend their time on addresses that add nothing, and they have less time for your new, useful pages (<a href="https://developers.google.com/search/docs/crawling-indexing/crawling-managing-faceted-navigation" rel="noopener">Google on filter addresses</a>).</p>
<h3>When nobody searches for the filter page</h3>
<p>Google gives two ways to stop its crawlers opening these addresses. Block them in the robots.txt file. Or build the filters so the choice sits after a # in the address, because Google Search "generally doesn't support URL fragments in crawling and indexing". It adds that canonical tags and nofollow links are "generally less effective in the long term".</p>
<p>Take care with the first way. It stops the crawling, but a blocked address can still appear in search results (<a href="https://developers.google.com/search/docs/crawling-indexing/robots/intro" rel="noopener">Google on robots.txt</a>). And if your product addresses also use <code>?colour=</code> or <code>?size=</code>, the rule must cover the category pages only, or it blocks those product pages too.</p>
<h3>When people do search for it</h3>
<p>Some filters match a real search, such as "baju kurung moden plus size". We suggest giving that one a proper sub-category page, with its own address, title and short text, and a link from the category.</p>
<p>For filter pages you leave open, Google asks for three things: the standard &amp; sign between parameters, filters written into the path of the address always in the same order and never repeated, and a "not found" (404) answer when a combination has no products.</p>
<div class="btip"><b>Tip</b>This is developer work. Ask whoever built the shop which of Google's two ways it uses, and to show you the robots.txt file.</div>` },
      { id: 'first-month', h: 'What should you do in the first month?', html: `<p>Work from the pages that earn most to the ones that earn least. Here is an order that fits most small shops.</p>
<div class="btable" tabindex="0" role="region" aria-label="A first-month plan for ecommerce SEO, week by week"><table><thead><tr><th scope="col">Week</th><th scope="col">What to do</th><th scope="col">Done when</th></tr></thead><tbody>
<tr><th scope="row">1. See what Google has</th><td>Verify the shop in Google Search Console and send it your sitemap. Read the Page indexing report. List your categories and your 20 main products, and choose one search for each</td><td>You have one list: page, search, and whether Google has the page</td></tr>
<tr><th scope="row">2. Categories</th><td>Give each category its title, heading and short text. Check that every product has a link from a category. Agree with your developer what happens to filter addresses</td><td>Every category names its range, and no product is left without a link</td></tr>
<tr><th scope="row">3. Main products</th><td>Write your own text for the 20 main products. Sort out colours and sizes. Check pictures. Test the labels for price, stock, delivery and returns</td><td>The Rich Results Test reads each of the 20 pages without errors</td></tr>
<tr><th scope="row">4. Listings and upkeep</th><td>Set up Google Merchant Center and check the Free listings status. Agree the rule for sold-out and ended products. Note this month's clicks in Search Console</td><td>Product data matches the website, and you have a starting number to compare with</td></tr>
</tbody></table></div>
<p>Google's own launch list for shops starts the same way: verify the site, ask Google to index it (with a sitemap when there are many pages), then read the Page indexing report (<a href="https://developers.google.com/search/docs/specialty/ecommerce/how-to-launch-an-ecommerce-website" rel="noopener">Google on launching an ecommerce website</a>).</p>
<p>After the first month, carry on product by product. SEO works over months, not days: see <a href="/blog/seo-malaysia-guide/#how-long">how long SEO takes</a>.</p>` },
      { id: 'example', h: 'Example: a category page and a product page for a Malaysian shop', html: `<p>The shop here is an Example: a small clothing shop in Petaling Jaya that sells baju kurung online and delivers across Malaysia. Its name, products and price are examples only.</p>
<div class="btable" tabindex="0" role="region" aria-label="Example category page and product page for an online shop"><table><thead><tr><th scope="col">Part</th><th scope="col">Category page</th><th scope="col">Product page</th></tr></thead><tbody>
<tr><th scope="row">Search it answers</th><td>baju kurung moden</td><td>baju kurung songket</td></tr>
<tr><th scope="row">Address</th><td>/baju-kurung-moden/</td><td>/baju-kurung-songket/, with ?colour=maroon for the colour</td></tr>
<tr><th scope="row">Title</th><td>Baju Kurung Moden | Example Kurung</td><td>Baju Kurung Songket | Example Kurung</td></tr>
<tr><th scope="row">First words</th><td>What the range is, the sizes it comes in and where the shop delivers</td><td>What it is, the fabric, the cut, and which size fits which measurements</td></tr>
<tr><th scope="row">Links</th><td>To every product in the range, and to the plus size sub-category</td><td>Back to the category, and to the size chart, delivery and returns pages</td></tr>
<tr><th scope="row">Labels in the code</th><td>Breadcrumb</td><td>Product group with every colour and size; price 129, currency MYR; in stock; delivery and returns</td></tr>
<tr><th scope="row">When stock runs out</th><td>The range stays. A range with no products is hidden from Google</td><td>The page stays, shows "Sold out" and is labelled out of stock</td></tr>
</tbody></table></div>
<p>The two pages do not compete. The category page answers the broad search and passes the shopper on. The product page answers the exact search and takes the order.</p>` },
      { id: 'services', h: 'What should ecommerce SEO services include?', html: `<p>If you would rather hire someone, use this guide as the list of work to ask for. SEO services for ecommerce should cover:</p>
<ul class="bcheck"><li>One search chosen for each category page and each main product page</li>
<li>Product and category text written for your shop</li>
<li>Colours, sizes, sold-out and ended products handled the way Google asks</li>
<li>Labels for price, stock, delivery and returns, tested</li>
<li>Google Merchant Center set up, with product data that matches the website</li>
<li>Filter addresses under control</li>
<li>A plain report of what was done each month</li></ul>
<p>Nobody controls Google, so be careful with anyone who promises a place on page 1.</p>
<h3>Where SEOXpert fits</h3>
<p>We build online shops on a quote, and plan the category and product pages for Google and AI search before anything is designed. Read <a href="/blog/ecommerce-website-malaysia/">how SEOXpert builds online shops</a>, or <a href="/contact/">get a quote</a>. Tell us which parts of the list above you need, and the quote will say what is included.</p>
<p>XpertRank, our expert SEO service, is for websites and landing pages we build. See our <a href="/seo-services-malaysia/">SEO services in Malaysia</a>, the <a href="/seo-audit-malaysia/">weekly technical SEO audit</a>, <a href="/seo-packages-malaysia/">SEO packages and prices</a>, and <a href="/ai-seo-services-malaysia/">AI SEO services</a> for being named in AI answers.</p>
<p>If your shop runs on another platform, this guide is yours to follow. XpertForesight, our own <a href="/seo-tools/">SEO tools</a> for keyword research, competitors and site audits, is sold separately.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>Every statement about Google in this guide was read on Google's own pages on 25 and 26 December 2026. Google changes its guides and its country list from time to time, so open the page before you act on a detail.</p>
<ul><li><a href="https://developers.google.com/search/docs/specialty/ecommerce" rel="noopener">Google Search Central: best practices for ecommerce sites</a>, with its guides on <a href="https://developers.google.com/search/docs/specialty/ecommerce/help-google-understand-your-ecommerce-site-structure" rel="noopener">site structure</a>, <a href="https://developers.google.com/search/docs/specialty/ecommerce/designing-a-url-structure-for-ecommerce-sites" rel="noopener">addresses</a>, <a href="https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading" rel="noopener">pagination</a>, <a href="https://developers.google.com/search/docs/specialty/ecommerce/share-your-product-data-with-google" rel="noopener">product data</a> and <a href="https://developers.google.com/search/docs/specialty/ecommerce/how-to-launch-an-ecommerce-website" rel="noopener">launching a shop</a></li>
<li>Google Search Central on structured data: <a href="https://developers.google.com/search/docs/appearance/structured-data/product" rel="noopener">products</a>, <a href="https://developers.google.com/search/docs/appearance/structured-data/merchant-listing" rel="noopener">merchant listings</a>, <a href="https://developers.google.com/search/docs/appearance/structured-data/product-variants" rel="noopener">product variants</a>, <a href="https://developers.google.com/search/docs/appearance/structured-data/shipping-policy" rel="noopener">delivery policy</a> and <a href="https://developers.google.com/search/docs/appearance/structured-data/return-policy" rel="noopener">return policy</a></li>
<li>Google Search Central: <a href="https://developers.google.com/search/docs/crawling-indexing/troubleshoot-crawling-errors" rel="noopener">crawling errors</a>, <a href="https://developers.google.com/search/docs/crawling-indexing/crawling-managing-faceted-navigation" rel="noopener">filter addresses</a>, <a href="https://developers.google.com/search/docs/crawling-indexing/robots/intro" rel="noopener">robots.txt</a>, <a href="https://developers.google.com/search/docs/crawling-indexing/canonicalization" rel="noopener">canonical addresses</a>, <a href="https://developers.google.com/search/docs/appearance/google-images" rel="noopener">Google Images best practices</a>, <a href="https://developers.google.com/search/docs/crawling-indexing/javascript/lazy-loading" rel="noopener">lazy loading</a>, <a href="https://developers.google.com/search/docs/appearance/core-web-vitals" rel="noopener">Core Web Vitals</a> and the <a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">SEO Starter Guide</a></li>
<li>Google Search Console Help: <a href="https://support.google.com/webmasters/answer/7440203" rel="noopener">Page indexing report</a></li>
<li>Google Merchant Center Help: <a href="https://support.google.com/merchants/answer/160637" rel="noopener">supported countries, languages and currencies</a>, <a href="https://support.google.com/merchants/answer/9199328" rel="noopener">free listings</a>, <a href="https://support.google.com/merchants/answer/6324448" rel="noopener">availability</a>, <a href="https://support.google.com/merchants/answer/6324468" rel="noopener">description</a> and <a href="https://support.google.com/merchants/answer/6324507" rel="noopener">item group ID</a></li></ul>` },
    ],
    faqs: [
      { q: 'What is the difference between SEO and ecommerce SEO?', a: 'Ecommerce SEO is SEO for an online shop. On top of the usual work, it deals with category and product pages, colours and sizes, sold-out products, filters, and the price and stock that Google shows.' },
      { q: 'Are free product listings on Google available in Malaysia?', a: 'Yes. Malaysia is on the list of countries for Shopping ads and free listings in Google Merchant Center Help, with prices in Malaysian ringgit. The product data, and the parts of the page and checkout that shoppers need to buy, must be in the same supported language. English is one. Malay was not on the list when we checked, on 25 December 2026.' },
      { q: 'Do I need Google Merchant Center to appear on Google?', a: 'No. Google says uploading product data to Merchant Center is not mandatory to appear in its search results. It is mandatory for some places, such as listings in the Shopping tab.' },
      { q: 'Should I delete the page of a sold-out product?', a: 'Not if the product is coming back. Keep the page, show that it is sold out and label it out of stock. If the product has ended, take it out of your product data. Redirect its address only if another product truly replaces it. If none does, let it answer not found.' },
      { q: 'Does a category page need text?', a: 'A short text helps shoppers. Two or three sentences above the products can say what the range is, who it suits and where you deliver, in the words shoppers use.' },
      { q: 'How long does ecommerce SEO take?', a: 'Think in months, not days. It depends on how many shops compete for the same searches and how many of your pages are useful and your own. Nobody can promise a place on Google.' },
    ],
    cta: { pill: 'XpertForge', title: 'Planning an online shop that is easy to find?', href: '/contact/', label: 'Get a quote' },
    related: ['ecommerce-website-malaysia', 'keyword-research-seo-malaysia', 'seo-malaysia-guide'],
  },
  // Keyword research (Google Malaysia, 23 Dec 2026, monthly searches / difficulty): seo and website design 50 / 16,
  // search engine optimization website design 70 / 11, how to seo your company website 10 / 5. "technical seo website" stays with seo-malaysia-guide.
  // Google facts read on Google's own pages on 24 Dec 2026 (claim by claim, with the exact sentences: business folder, plans/draft-seo-and-website-design-2026-12-24.md).
  // Our advice, not Google's: the "who decides what" table, the "fair way to settle it" table, the curtain shop example and the questions for two teams.
  {
    slug: 'seo-and-website-design', tag: 'SEO and design', art: 'both', date: '2026-12-26',
    h1: 'SEO and website design: what to decide before the design starts',
    title: 'SEO and Website Design: How They Work Together, Explained',
    description: 'SEO and website design are two jobs that need one plan. See who decides what and when, which design choices affect Google, and what to approve first.',
    card: 'Who decides what, and when: the searches, the pages, the words and the layout, in the right order.',
    short: 'SEO decides which pages your website needs and what each one must answer. Design decides how people read and use those pages. Settle both before anyone draws a layout: agree which Google searches you want to be found for, then the list of pages, then the words. Let the design grow around them. You can improve a finished site too, but some changes will mean redoing work.',
    sections: [
      { id: 'who-decides', h: 'Who decides what, and when?', html: `<p><b>SEO</b> (search engine optimisation, also spelled optimization) means helping Google find, understand and show your pages. <b>Website design</b> is how those pages look and work for people. This table shows who does what at each step.</p>
<div class="btable four" tabindex="0" role="region" aria-label="Who decides what at each step of a website"><table><thead><tr><th scope="col">Step</th><th scope="col">The SEO job</th><th scope="col">The design job</th><th scope="col">What you approve</th></tr></thead><tbody>
<tr><th scope="row">1. List of searches</th><td>Finds the words customers type and groups them</td><td>Notes what visitors came to do</td><td>The services and areas that matter most</td></tr>
<tr><th scope="row">2. List of pages</th><td>Gives each main search one page</td><td>Plans the menu and the path to a call or form</td><td>The final list of pages</td></tr>
<tr><th scope="row">3. Words</th><td>Checks that each page answers its search</td><td>Marks where a photo or table explains it better</td><td>Every fact, price and claim</td></tr>
<tr><th scope="row">4. Layout</th><td>Checks that the main words still show on a phone</td><td>Draws each page around the real words</td><td>The look, on a phone first</td></tr>
<tr><th scope="row">5. Build</th><td>Checks page addresses, links and speed</td><td>Checks that the pages match the design</td><td>A preview on your own phone</td></tr>
<tr><th scope="row">6. Launch</th><td>Makes sure Google is allowed to see the site</td><td>Tests the buttons and forms</td><td>The go-ahead, after your own test enquiry</td></tr>
<tr><th scope="row">7. First months</th><td>Reads which searches show your site</td><td>Fixes places where visitors get stuck</td><td>What to improve next</td></tr>
</tbody></table></div>
<p>For step 1, use our <a href="/blog/keyword-research-seo-malaysia/">keyword research</a> guide. For step 2, see <a href="/blog/company-website-malaysia/">which pages a company website needs</a>.</p>
<div class="btip"><b>Tip</b>Do not approve a layout filled with sample text. Ask to see it with your real headings and your longest service name.</div>` },
      { id: 'design-first', h: 'What goes wrong when design comes first?', html: `<div class="btip"><b>Example</b>A curtain shop in Petaling Jaya approves a beautiful layout. The menu says Story, Collection and Moments. Curtains, roller blinds and office blinds share one Collection page, and the areas served appear only inside a photo.<br><br>Then someone checks what customers search for. The shop needs separate pages for roller blinds, office blinds and installation, and a clearer menu. The layout has no room for them, so part of the design is drawn again.</div>
<p>Now change the order. The shop agrees its list first: Home, Curtains, Roller blinds, Office blinds, Installation, About and Contact. Then the designer draws a menu that fits. The site can look just as good.</p>
<p>Google gives similar advice. For a redesign, it says of bringing in SEO help “the earlier, the better”, so that your site is “designed to be search engine-friendly from the bottom up” (<a href="https://developers.google.com/search/docs/fundamentals/do-i-need-seo" rel="noopener">Google Search Central</a>).</p>` },
      { id: 'design-choices', h: 'Which design choices affect Google?', html: `<p>Check these six things before you approve a layout. We read the Google pages linked here on 24 December 2026.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Design choices that affect Google"><table><thead><tr><th scope="col">Design choice</th><th scope="col">What Google says</th><th scope="col">What to ask for</th></tr></thead><tbody>
<tr><th scope="row">Menu and links</th><td>Every page you care about should have a link from another page on your site (<a href="https://developers.google.com/search/docs/crawling-indexing/links-crawlable" rel="noopener">links</a>)</td><td>Main pages in the menu, with plain names</td></tr>
<tr><th scope="row">Headings</th><td>The main title should stand out from other text (<a href="https://developers.google.com/search/docs/appearance/title-link" rel="noopener">titles</a>)</td><td>One clear title that says what the page is about</td></tr>
<tr><th scope="row">Pictures</th><td>Text near a picture helps Google understand the picture (<a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">starter guide</a>)</td><td>Prices, areas and services typed on the page, not only shown inside a picture</td></tr>
<tr><th scope="row">Phone layout</th><td>Google uses the phone version of your pages (<a href="https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing" rel="noopener">phone pages</a>)</td><td>The same facts on a phone as on a computer</td></tr>
<tr><th scope="row">Large pictures</th><td>Pictures are often the largest part of a page and can slow it down (<a href="https://developers.google.com/search/docs/appearance/google-images" rel="noopener">pictures</a>)</td><td>Main content that shows <a href="https://developers.google.com/search/docs/appearance/core-web-vitals" rel="noopener">within 2.5 seconds</a>. Test a page with Google’s <a href="https://pagespeed.web.dev/" rel="noopener">PageSpeed Insights</a></td></tr>
<tr><th scope="row">Page addresses</th><td>Readable words are better than long ID numbers (<a href="https://developers.google.com/search/docs/crawling-indexing/url-structure" rel="noopener">addresses</a>)</td><td><code>/office-blinds/</code>, not <code>/page?id=42</code></td></tr>
</tbody></table></div>
<p>Two of these are easy to overrate. Google says the words in a page address have <a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">“hardly any effect”</a> on ranking, and that good speed scores <a href="https://developers.google.com/search/docs/appearance/page-experience" rel="noopener">do not guarantee a top place</a>.</p>
<p>Watch for text that loads only after a visitor taps or swipes, because <a href="https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing" rel="noopener">Google will not load it</a>. Text already on the page but folded under a heading is fine.</p>
<p>The part of this work that sits in the code is called <a href="/blog/seo-malaysia-guide/#technical-seo">technical SEO</a>. Our <a href="/website-development/">website development</a> page shows what we build in.</p>` },
      { id: 'disagree', h: 'What if good design and SEO want different things?', html: `<p>Settle it with one question: which version helps a customer find the answer and act on it?</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Fair ways to settle design and SEO differences"><table><thead><tr><th scope="col">SEO asks for</th><th scope="col">Design asks for</th><th scope="col">A fair way to settle it</th></tr></thead><tbody>
<tr><th scope="row">More words, to answer questions</th><td>Fewer words, more space</td><td>A short answer first, with details further down</td></tr>
<tr><th scope="row">Plain page names</th><td>A clever name</td><td>Plain name in the menu, clever name on the page</td></tr>
<tr><th scope="row">A page for each service</th><td>One long, smooth page</td><td>Separate pages for services people search for separately</td></tr>
<tr><th scope="row">A light page</th><td>A large video</td><td>One strong picture first; the video plays after a tap</td></tr>
</tbody></table></div>` },
      { id: 'one-team-or-two', h: 'One team or two: what should you ask?', html: `<p>Either can work. With two teams, the risk is a job that each thinks the other is doing. Ask these questions and write a name beside each answer.</p>
<ul><li>Who makes the list of pages?</li>
<li>Who writes the words, and when does the designer get them?</li>
<li>Who writes the title and short description that can show in Google?</li>
<li>Who checks speed and the phone layout after the last design change?</li>
<li>Who sets up Google Search Console, the free Google tool that shows which searches bring up your site?</li>
<li>Who fixes a page that looks right but does not work, and is that in the quote?</li></ul>
<p>Avoid anyone who guarantees first place. <a href="https://developers.google.com/search/docs/fundamentals/do-i-need-seo" rel="noopener">Google says nobody can</a>.</p>` },
      { id: 'fix-or-rebuild', h: 'Already have a website: small fixes or a rebuild?', html: `<p>If your site looks good but few people find it, try these three checks.</p>
<ol><li>Type <code>site:example.com</code> into Google, with your own address in place of example.com. If no pages show, the site may be new to Google, or a setting may be hiding it.</li>
<li>Write down your main services. Next to each, write the page that answers it. A gap means a missing page.</li>
<li>Open those pages on your phone. Can you see what you offer, where you work and how to contact you?</li></ol>
<p><b>Small fixes</b> are enough when you need clearer titles, fuller answers or one or two extra pages. <b>Consider a rebuild</b> when the menu cannot hold the pages you need, or the same fault repeats on almost every page. Our <a href="/blog/website-redesign-malaysia/">website redesign</a> guide has a fuller fix or redesign table, and shows which old pages to keep.</p>` },
      { id: 'launch-checks', h: 'What should you check before, on and after launch day?', html: `<h3>Before launch</h3>
<ul class="bcheck"><li>Every page on your approved list can be reached from a menu or another page.</li>
<li>Each page has its own title.</li>
<li>Your test enquiry, sent from your own phone, has arrived.</li></ul>
<h3>On launch day</h3>
<ul class="bcheck"><li>Remove any setting that hid the unfinished site from Google. One of these is called noindex: once Google reads it, <a href="https://developers.google.com/search/docs/crawling-indexing/block-indexing" rel="noopener">the page drops out of its results</a>.</li>
<li>Send the sitemap, <a href="https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview" rel="noopener">a file that lists your pages for search engines</a>, through Search Console.</li>
<li>Send one more test enquiry from the live site.</li></ul>
<h3>In the months after</h3>
<ul class="bcheck"><li>Look in <a href="https://support.google.com/webmasters/answer/7576553?hl=en" rel="noopener">Search Console</a> for searches that show your site but bring few clicks. Click the search, then open the Pages tab to see which page Google showed. Would its title make a customer click?</li>
<li>Count enquiries, not only visitors.</li>
<li>After a change, wait a few weeks before you judge it. Google says some changes take hours, others take several months, and some make no visible difference (<a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">starter guide</a>).</li></ul>
<p>Our SEO guide explains <a href="/blog/seo-malaysia-guide/">how SEO works</a>.</p>` },
      { id: 'how-we-help', h: 'How can SEOXpert help with both?', html: `<p>XpertForge™ is our website build. We plan, write, design and code it in house. Starter, Business and Growth all start with full keyword research (finding the words customers type into Google) before anything is designed. We plan the website with you. Your first draft shows the words in the design, so you check both together, and we refine them in your revision rounds.</p>
<ul>${[starter, business, growth].map((t) => `<li><b>${t.name}:</b> up to ${pagesOf(t)} pages, plus ${postsOf(t)} blog posts, ${px(t)}</li>`).join('\n')}</ul>
<p>Each is paid once.${offerOn() ? ` These are launch prices until ${offer.endsText}, then ${px(starter, 'new')}, ${px(business, 'new')} and ${px(growth, 'new')}.` : ''} All three include the writing and Google Search Console setup. Your domain name (your web address) is separate. See everything included on the <a href="/packages/">packages page</a>.</p>
<p>Want movement or 3D? Try <a href="/demos/">XpertLab</a>. Its effects load only when needed.</p>
<p>After launch, XpertRank is our optional monthly SEO service, from ${px(basic)} a month${rankNote()}. It is only for websites and landing pages we build, so a site made by someone else would need a rebuild first. We do not promise a place on Google.</p>
<p>See our <a href="/website-design/">website design in Malaysia</a>, or what our <a href="/seo-services-malaysia/">SEO services</a> cover each month.</p>
<h3>Your next step</h3>
<p>Write down every service you sell and every area you cover, one per line. That is the start of your list of pages. <a href="/contact/">Send it to us</a> and tell us what your site should do.</p>` },
    ],
    faqs: [
      { q: 'Should I hire the SEO person or the designer first?', a: 'Start with whoever will make the list of pages, and bring in the other before any layout is drawn.' },
      { q: 'How many words does each page need?', a: 'There is no set number. Google says length alone does not matter for ranking. Answer what a customer asks before contacting you, then stop.' },
      { q: 'Can I use a template and still plan for Google?', a: 'Yes. Make your list of pages first, then choose a template that fits it. Check that you can rename the menu, add pages and give every page its own title.' },
      { q: 'Does a small business website need a page for every service?', a: 'No. Give a service its own page when people search for it by name and you have enough to say. Group small, related services together.' },
      { q: 'Will a new design alone bring more visitors from Google?', a: 'Do not count on it. A new look helps the people who arrive. To be found for more searches, the site also needs pages that answer them.' },
      { q: 'Does planning for Google also help with its AI answers?', a: 'Yes. Google says the <a href="https://developers.google.com/search/docs/fundamentals/ai-optimization-guide" rel="noopener">best practices for SEO continue to be relevant</a> for its AI features. See <a href="/blog/ai-seo-malaysia/">what AI SEO is</a>.' },
    ],
    cta: { pill: 'XpertForge', title: 'Start with your list of pages', href: '/contact/', label: 'Send us your list' },
    related: ['seo-malaysia-guide', 'company-website-malaysia', 'website-redesign-malaysia'],
  },
  // Keyword research (Google Malaysia, 23 Dec 2026, monthly searches / difficulty): freelance web designer malaysia 480 / 35, web designer malaysia freelance 390 / 43.
  // Never use "web designer malaysia" alone in a heading here: /website-design/ owns it. The choosing guide keeps the ten questions, the price guide keeps every price search.
  // Sources read on 24 Dec 2026 (exact sentences: business folder, plans/draft-freelance-web-designer-or-company-malaysia-2026-12-24.md).
  // The Minister can add services to the Gig Workers Act list: read it again before any change to that answer. No freelancer prices: we have no public source.
  // The page asks every designer who steps in when they are away. It says nothing about our own cover (Suhen was not asked, 24 Dec 2026): never add a promise.
  // ${askMessage} is the message to copy (src/data/ask-message.ts); its script public/js/askcopy.js loads only on this guide.
  {
    slug: 'freelance-web-designer-or-company-malaysia', tag: 'Freelancer or company', art: 'freelance', date: '2026-12-26',
    h1: 'Freelance web designer or web design company: which should you hire?',
    title: 'Freelance Web Designer or Company in Malaysia: How to Pick',
    description: 'Hire a freelance web designer in Malaysia, or a web design company? Compare the two, see what to check before you pay, and what to do if replies stop.',
    card: 'When a freelancer is the better choice, when a company is, and what to check before you pay either one.',
    short: 'Hire a freelance web designer in Malaysia when the job is small and clear, you like dealing with one person, and you have a plan for the days they are not free. Hire a web design company when the website needs several skills, or when you want steady help after launch. Either can do good work, so check who will do yours.',
    sections: [
      { id: 'compare', h: 'How do a freelancer and a company compare?', html: `<p>We are a web design company, so we have a side in this. Still deciding whether to pay anyone? Start with <a href="/blog/website-builder-or-web-designer-malaysia/">build it yourself or pay someone</a>.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Freelancer and company compared"><table><thead><tr><th scope="col">What to compare</th><th scope="col">Freelancer</th><th scope="col">Company</th></tr></thead><tbody>
<tr><th scope="row">Who you talk to</th><td>The person doing the work</td><td>Often one contact, who may not be the person building it</td></tr>
<tr><th scope="row">Skills covered</th><td>What that person does well. Ask who writes the words</td><td>Can include design, writing, code and setting the website up for Google Search. Ask what is in the price</td></tr>
<tr><th scope="row">Illness and holidays</th><td>Work may pause, unless they have a stand-in</td><td>Someone can step in, if a second person knows your website</td></tr>
<tr><th scope="row">Asking for changes</th><td>A direct message. The wait depends on their other jobs</td><td>May go through a set process. Ask how long it takes</td></tr>
<tr><th scope="row">What is written down</th><td>Sometimes only a chat. Ask for one page in writing</td><td>Often a quote and terms. Read both</td></tr>
</tbody></table></div>
<p>The label alone proves little. A company can be one person, and a freelancer can have a regular writer or developer to call on. Ask both the same thing: who will work on my website, and who steps in if that person is away?</p>` },
      { id: 'choose-freelancer', h: 'When is a freelancer the better choice?', html: `<p>Often. Pick a freelancer when most of these are true:</p>
<ul class="bcheck"><li>The job is small and clear, such as one repair, one new page or a simple website with a few pages.</li>
<li>You want to speak to the person doing the work.</li>
<li>You already have the words and photos, or you need only one skill.</li>
<li>You like the websites they made themselves.</li>
<li>You want terms made to suit you, such as evening calls or payment in stages.</li>
<li>You or your staff can handle small updates later.</li></ul>
<div class="btip"><b>Example</b>A tuition centre in Petaling Jaya is happy with its website. It needs one new page for holiday classes and a repair to the enquiry form. The owner has the words and photos, and a clerk who can update the fees later. She likes two websites a freelancer built. She should hire the freelancer. A team would add people this job does not need.</div>` },
      { id: 'choose-company', h: 'When is a company the better choice?', html: `<p>Pick a company when most of these are true:</p>
<ul class="bcheck"><li>You need several skills at once, such as writing, design, code and setting the website up for Google Search.</li>
<li>The website brings in enquiries every week, so a long gap in help would cost you.</li>
<li>You want one place to call for changes and fixes after launch.</li>
<li>There are many pages to plan.</li>
<li>Your office needs a formal quote, an invoice and written terms.</li></ul>
<div class="btip"><b>Example</b>A clinic with three branches needs a page for each branch and treatment, a booking form, and someone to update the doctors’ hours after launch.</div>
<p>If this sounds like you, use our <a href="/blog/choose-web-design-company-malaysia/#questions-to-ask">ten questions to ask</a> before you choose one.</p>` },
      { id: 'before-you-pay', h: 'What should you check before you pay a freelancer?', html: `<p>Check these seven things first:</p>
<ol><li><b>Live work.</b> Open two of their websites on your phone. Ask which parts they did: the design, the words or the code.</li>
<li><b>A written scope.</b> This is a list of what you will get: pages, words, photos, rounds of changes, dates, the price and what costs extra. One page is enough.</li>
<li><b>Payment in stages.</b> Tie each payment to something you can see, as in the example below.</li>
<li><b>Your website address.</b> Have the <a href="/blog/register-domain-name-malaysia/">domain name in your own name</a>, and keep the login.</li>
<li><b>Your own accounts.</b> Give access, not your password. On a Google Business Profile, for example, you can stay the primary owner and add the designer as a manager, who cannot add or remove users (<a href="https://support.google.com/business/answer/3403100?hl=en" rel="noopener">Google’s guide to owners and managers</a>).</li>
<li><b>The files, and the right to use them.</b> Agree which files you get at the end, and which photos, fonts or paid add-ons have their own licence.</li>
<li><b>The months after launch.</b> Agree <a href="/blog/website-maintenance-malaysia/">who looks after it later</a>, and who to call if the freelancer is away.</li></ol>
<div class="btable fit" tabindex="0" role="region" aria-label="Example of payment in stages"><table><thead><tr><th scope="col">Example stage</th><th scope="col">What you should have</th><th scope="col">Example payment</th></tr></thead><tbody>
<tr><th scope="row">Start</th><td>A written scope you both agree</td><td>30%</td></tr>
<tr><th scope="row">Draft</th><td>A private link to check the pages and words</td><td>40%</td></tr>
<tr><th scope="row">Launch</th><td>A tested website, with the logins and files in your hands</td><td>30%</td></tr>
</tbody></table></div>
<p>The split is only an example, so agree your own. Some sellers, including us, ask for full payment before starting. In that case, read the terms and refund rules first.</p>
<p>Malaysia’s <a href="https://www.wipo.int/wipolex/en/text/597931" rel="noopener">Copyright Act</a> says copyright in work you commission is treated as transferred to you, unless you and the maker agree otherwise (section 26, text as amended to 30 June 2022). Put what you agree in the written scope, so nobody has to guess later.</p>` },
      { id: 'stops-replying', h: 'What should you do if your freelancer stops replying?', html: `<p>Stay calm. People fall ill and change numbers, and your website may still be running. Collect these before you change anything:</p>
<ol><li><b>Domain name.</b> For a .my name, <a href="https://mynic.my/whois" rel="noopener">MYNIC’s WHOIS lookup</a> shows the expiry date and the registrar, which is the company it is registered through. It does not show whose name it is in, so check your receipts and emails, then ask the registrar. If it is in the freelancer’s name, make this the first request in your message below. MYNIC accepts a change of holder only from the domain’s administrative contact, the person listed to act for the holder, and only before the name expires (<a href="https://mynic.my/domains/managing-a-domain" rel="noopener">MYNIC’s guide</a>). If that person is the freelancer, ask the registrar what you can do.</li>
<li><b>Hosting.</b> This is the service that keeps your website online. Find out which company it is with and who pays the bill. Keep it paid for now.</li>
<li><b>A copy of the website.</b> Ask the hosting company what it can give the account holder. If you cannot get in, save the words and photos from each live page.</li>
<li><b>Google Business Profile.</b> If the freelancer holds it, request ownership. The current owner has 3 days to reply. If nobody replies, Google may offer a claim option. If you serve customers at their place and have no shop or office, contact Google support instead (<a href="https://support.google.com/business/answer/4566671?hl=en" rel="noopener">Google’s steps</a>). Our <a href="/blog/google-business-profile-malaysia/#create-or-claim">Google Business Profile guide</a> shows where to click.</li>
<li><b>Your records.</b> Put the quote, messages and receipts in one folder.</li></ol>
<p>Then send one polite message that lists what you need and gives a date. Try a second way to reach them, such as email. Do not cancel the hosting or change the domain settings until you have a copy, because your website or email could stop working.</p>
<p>If you paid for work you did not receive, say so in the same message: list what was agreed, what you got, and whether you want the rest of the work or your money back.</p>` },
      { id: 'message', h: 'What message can you send to both?', html: `<p>Copy this, fill in the gaps and send the same words to each one.</p>
${askMessage}
<p>Try two freelancers and two companies. Put the answers side by side before you look at the totals. For the money side, see <a href="/blog/website-design-price-malaysia/">website design prices in Malaysia</a>.</p>` },
      { id: 'where-we-fit', h: 'Where does SEOXpert fit?', html: `<p>We are a founder led <a href="/">web design company in Malaysia</a>. The planning, words, design and code are done in house, with no outsourcing. We suit you if you want all of that from one place. Our <a href="/website-design/">website design in Malaysia</a> builds are called XpertForge:</p>
<div class="btable fit" tabindex="0" role="region" aria-label="XpertForge packages, prices and sizes"><table><thead><tr><th scope="col">Package</th><th scope="col">Price, paid once</th><th scope="col">Size</th></tr></thead><tbody>
${[starter, business, growth].map((t) => `<tr><th scope="row">${t.name}</th><td>${px(t)}</td><td>Up to ${pagesOf(t)} pages, plus ${postsOf(t)} blog posts</td></tr>`).join('\n')}
</tbody></table></div>
<p>${offerOn() ? `These are launch prices until ${offer.endsText}. After that, they are ${px(starter, 'new')}, ${px(business, 'new')} and ${px(growth, 'new')}. ` : ''}The domain name is separate and stays registered in your name.</p>
<p>Know these before you choose us:</p>
<ul><li><b>You pay in full before we start, and website builds are not refunded.</b> We do not split the price into stages. Read our <a href="/refunds/">refund policy</a> and ask us anything you are unsure about before you order.</li>
<li><b>There is no drag-and-drop screen.</b> We write the website in code. Later changes are made by you or a developer you choose, or by our team if you take XpertRank, our optional monthly SEO service. It is only for websites and landing pages we build.</li>
<li><b>Free fixes last ${fixDays} days after launch.</b></li>
<li><b>Free hosting has conditions.</b> ${buyer.hosting} ${buyer.handover}</li></ul>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>We checked these pages on 24 December 2026. The comparison table, the examples and the payment split are our own advice.</p>
<ul><li>Google Business Profile Help: <a href="https://support.google.com/business/answer/3403100?hl=en" rel="noopener">owners and managers</a> and <a href="https://support.google.com/business/answer/4566671?hl=en" rel="noopener">requesting ownership</a></li>
<li>MYNIC, which runs .my names: <a href="https://mynic.my/whois" rel="noopener">WHOIS lookup</a>, <a href="https://mynic.my/domains/managing-a-domain" rel="noopener">managing a domain</a> and <a href="https://mynic.my/resources/domains/faq" rel="noopener">questions and answers</a></li>
<li><a href="https://www.wipo.int/wipolex/en/text/597931" rel="noopener">Copyright Act 1987</a>, as amended to 30 June 2022</li>
<li><a href="https://www.mohr.gov.my/aktapekerjagig2025/assets/documents/Act%20872.pdf" rel="noopener">Gig Workers Act 2025</a> and the <a href="https://www.mohr.gov.my/aktapekerjagig2025/assets/documents/faq.pdf" rel="noopener">questions and answers in Malay</a>, from the Ministry of Human Resources</li>
<li><a href="https://bernama.com/en/news.php?id=2539439" rel="noopener">Bernama: the Gig Workers Act comes into force</a>, 31 March 2026</li></ul>` },
    ],
    faqs: [
      { q: 'Is a freelance web designer cheaper than a company?', a: 'It can be. One person may have fewer costs to cover than a team, but prices vary on both sides. Check that each quote covers the same things: the words, photos, hosting and later changes.' },
      { q: 'Does the Gig Workers Act cover a freelance web designer?', a: 'It depends how you hire them. The <a href="https://www.mohr.gov.my/aktapekerjagig2025/assets/documents/Act%20872.pdf" rel="noopener">Gig Workers Act 2025</a>, in force since <a href="https://bernama.com/en/news.php?id=2539439" rel="noopener">31 March 2026</a>, covers individuals who are Malaysian citizens or permanent residents. If you hire your designer through a digital platform, check the rules: the Act covers any paid service done in Malaysia under a service agreement with the platform. For freelancers you hire directly, it covers nine listed services. Website design is not one of them, but photography and videography are.' },
      { q: 'Can a freelancer build my website and a company look after it?', a: 'Sometimes, but ask the company before the build starts. We only look after websites and landing pages we build ourselves.' },
      { q: 'Can I ask for a free sample design first?', a: 'You can ask, but a design made for your business takes real work. A small paid first step, such as the home page, shows you more about how the person works.' },
    ],
    cta: { pill: 'XpertForge', title: 'Send us the message too. We reply within one working day.', href: '/contact/', label: 'Send us your message' },
    related: ['choose-web-design-company-malaysia', 'website-builder-or-web-designer-malaysia', 'register-domain-name-malaysia'],
  },
  // Keyword research (Google Malaysia, 23 Dec 2026, monthly searches / difficulty): create whatsapp link 4,400 / 24,
  // how to create whatsapp link 880 / 30, how to create whatsapp link for my number 880 / 24, whatsapp link malaysia 210 / 19.
  // No numbers are shown on the page. This guide owns "create whatsapp link"; landing-page-lead-generation keeps "form or WhatsApp button".
  // WhatsApp, Google, Instagram and MDN facts read on their own help pages on 23 Dec 2026 (full list with links: whatsapp-link-malaysia-notes.md).
  // Google does not say whether the Chat option is on in Malaysia: never write that it is, or that it is not.
  // Sample numbers use X only. We are not WhatsApp: no logo, no suggestion of a partnership.
  // ${waMaker} is the link maker (src/data/wa-maker.ts); its script public/js/walink.js loads only on this guide.
  {
    slug: 'whatsapp-link-malaysia', tag: 'WhatsApp', art: 'walink', date: '2026-12-24', updated: '2026-12-31',
    h1: 'How to Create a WhatsApp Link for Your Number in Malaysia',
    title: 'How to Create a WhatsApp Link in Malaysia: Free Link Maker',
    description: 'Create a WhatsApp link for your Malaysian number with our free link maker, add a ready message, then put it on your website, Google profile, Instagram or a QR code.',
    card: 'Type your number, copy your link. Then see how to add a ready message, where to put the link and what to check before you share it.',
    short: `To create a WhatsApp link, type https://wa.me/ followed by your full number, with the country code and without the first 0. For a Malaysian number that gives https://wa.me/60XXXXXXXXX, with no plus sign, spaces or dashes. The free link maker below does this for you and can add a ready message.`,
    sections: [
      { id: 'link-maker', h: 'How do you create a WhatsApp link for your number?', html: `<p>Type your number the way you normally write it, add a message if you want one, then copy your link.</p>
${waMaker}
<p>The link maker works in your own browser. We do not save your number or your message.</p>` },
      { id: 'by-hand', h: 'How do you write the link by hand?', html: `<p>WhatsApp calls this feature click to chat. The link opens a chat with you, even if the customer has not saved your number. Your number needs an active WhatsApp account (<a href="https://faq.whatsapp.com/5913398998672934" rel="noopener">WhatsApp's click to chat guide</a>).</p>
<ol><li><b>Start with the address:</b> <code class="wam-c">https://wa.me/</code></li>
<li><b>Add the country code.</b> For Malaysia, that is 60.</li>
<li><b>Add your number without its first 0.</b></li>
<li><b>Take out everything that is not a digit:</b> the plus sign, spaces, dashes and brackets.</li></ol>
<p>The finished link looks like this:</p>
<p><code>https://wa.me/60XXXXXXXXX</code></p>
<div class="btable fit" tabindex="0" role="region" aria-label="How Malaysian phone numbers change inside a WhatsApp link"><table><thead><tr><th scope="col">Your number</th><th scope="col">In the link</th></tr></thead><tbody>
<tr><th scope="row">012-XXX XXXX</th><td>6012XXXXXXX</td></tr>
<tr><th scope="row">011-XXXX XXXX</th><td>6011XXXXXXXX</td></tr>
<tr><th scope="row">03-XXXX XXXX</th><td>603XXXXXXXX</td></tr>
</tbody></table></div>
<div class="btip"><b>Good to know</b>WhatsApp's guide says to "omit any zeroes". That means the zeros at the start: its page on number formats says to remove "any leading 0s" (<a href="https://faq.whatsapp.com/1294841057948784" rel="noopener">WhatsApp's number format guide</a>). Keep every other 0 in your number.</div>` },
      { id: 'ready-message', h: 'How do you add a ready message to the link?', html: `<p>Add <code class="wam-c">?text=</code> after your number, then the message. It appears in the customer's text box, and they press send. A web address cannot hold a normal space, so each space is written as <code class="wam-c">%20</code>.</p>
<p>For the message "Hi, is this still available?", the link is:</p>
<p><code>https://wa.me/60XXXXXXXXX?text=Hi%2C%20is%20this%20still%20available%3F</code></p>
<p>Some other characters need a code too (<a href="https://developer.mozilla.org/en-US/docs/Glossary/Percent-encoding" rel="noopener">MDN's list of codes</a>). The link maker adds them for you.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Codes for spaces and punctuation in a WhatsApp link"><table><thead><tr><th scope="col">In your message</th><th scope="col">In the link</th></tr></thead><tbody>
<tr><th scope="row">Space</th><td>%20</td></tr>
<tr><th scope="row">Comma ,</th><td>%2C</td></tr>
<tr><th scope="row">Question mark ?</th><td>%3F</td></tr>
<tr><th scope="row">And sign &amp;</th><td>%26</td></tr>
<tr><th scope="row">Hash #</th><td>%23</td></tr>
</tbody></table></div>
<h3>What makes a good first message?</h3>
<p>Write it in the customer's voice, because they are the one sending it. A useful message does three things:</p>
<ul class="bcheck"><li><b>Says what they want,</b> so you know which service to talk about.</li>
<li><b>Leaves a gap for the details you always ask for,</b> such as a date, an area or a size.</li>
<li><b>Stays short,</b> so they can read it before they press send.</li></ul>
<div class="btip"><b>Example: aircon service</b>Hi, I need aircon cleaning in Petaling Jaya. Number of units:</div>
<div class="btip"><b>Example: cake shop</b>Hi, I would like to order a birthday cake. Date needed:</div>
<p>Do not put private details in the message. Anyone who has the link can read it.</p>` },
      { id: 'short-link-and-qr', h: 'How do you get a short link or QR code in WhatsApp Business?', html: `<p>If you use the WhatsApp Business app, it has already made a short link for you. You can copy it from the app and set its default message there (<a href="https://faq.whatsapp.com/502291734918768" rel="noopener">WhatsApp's short link guide</a>).</p>
<ol><li><b>Open the Tools tab.</b> On Android, tap the three dots, then <b>Short link</b>. On an iPhone, tap <b>Short link</b>.</li>
<li><b>Copy the link,</b> or share it straight to a customer.</li>
<li><b>Set the default message</b> if you want one. It can have up to 140 characters, and customers can edit it before they send it (<a href="https://faq.whatsapp.com/626715729240313" rel="noopener">WhatsApp's default message guide</a>).</li>
<li><b>Open the QR code</b> from the same screen: <b>View QR Code</b> on Android, <b>QR Code</b> on an iPhone.</li></ol>
<p>The QR code does not expire unless you reset it or delete your WhatsApp Business account (<a href="https://faq.whatsapp.com/888878128766436" rel="noopener">WhatsApp's QR code guide</a>). If you reset it, the old code stops working, so replace every printed copy (<a href="https://faq.whatsapp.com/3287862334786958" rel="noopener">WhatsApp's reset guide</a>).</p>
<h3>Which link should you use?</h3>
<div class="btable fit" tabindex="0" role="region" aria-label="wa.me link and WhatsApp Business short link compared"><table><thead><tr><th scope="col">Compare</th><th scope="col">wa.me link with your number</th><th scope="col">Business short link</th></tr></thead><tbody>
<tr><th scope="row">Works with</th><td>Any active WhatsApp account</td><td>The WhatsApp Business app</td></tr>
<tr><th scope="row">Ready message</th><td>Written inside the link, so each place can have its own</td><td>Set in the app, and you can edit it there</td></tr>
<tr><th scope="row">Good for</th><td>Different buttons for different services</td><td>One link and one QR code for everything</td></tr>
</tbody></table></div>` },
      { id: 'where-to-put-it', h: 'Where should you put your WhatsApp link?', html: `<p>Put it where people already look for your phone number.</p>
<ul><li><b>Your website.</b> Link a button to your WhatsApp link. WhatsApp offers official Chat on WhatsApp button designs to download, and asks you not to change them (<a href="https://faq.whatsapp.com/5913398998672934" rel="noopener">button rules</a>).</li>
<li><b>Google Business Profile.</b> In a verified profile, open <b>Edit profile</b>, then <b>Contact</b>. Next to <b>Chat</b>, select <b>Edit</b>, choose <b>WhatsApp</b> and paste your wa.me link. WhatsApp says the number should be a WhatsApp Business number (<a href="https://faq.whatsapp.com/712818078160617" rel="noopener">WhatsApp's Google guide</a>). Google says chat is available "for select regions" and does not list them, so check whether your own profile shows Chat (<a href="https://support.google.com/business/answer/15013580?hl=en-MY" rel="noopener">Google's chat guide</a>). No profile yet? Start with our <a href="/blog/google-business-profile-malaysia/">Google Business Profile guide</a>.</li>
<li><b>Facebook Page.</b> In WhatsApp Business, open <b>Tools</b>, then <b>Facebook &amp; Instagram</b>, and connect your Page. A WhatsApp button then shows on the Page. You must be an admin of it (<a href="https://faq.whatsapp.com/696845041357696" rel="noopener">WhatsApp's Facebook guide</a>).</li>
<li><b>Instagram.</b> A professional account can be connected from the same screen, which adds a WhatsApp button to your profile (<a href="https://faq.whatsapp.com/647574060315065" rel="noopener">WhatsApp's Instagram guide</a>). You can also add web links to your bio: tap <b>Edit profile</b>, <b>Links</b>, then <b>Add link</b>. Instagram allows up to 5 (<a href="https://help.instagram.com/362497417173378" rel="noopener">Instagram's links guide</a>).</li>
<li><b>Email signature.</b> Link a few plain words, such as "Chat with us on WhatsApp". Someone reading on a phone can tap them.</li>
<li><b>Printed QR code.</b> Use it on your counter, business cards, packaging or shop window. Print a line beside it that says what happens, such as "Scan to ask about today's menu".</li></ul>
<div class="btip"><b>Tip</b>The camera inside WhatsApp only reads official WhatsApp QR codes (<a href="https://faq.whatsapp.com/5146068842165793" rel="noopener">WhatsApp's note</a>). If you made a QR code from your wa.me link with another tool, ask people to scan it with their phone's normal camera.</div>` },
      { id: 'test-the-link', h: 'How do you test the link, and what if it does not work?', html: `<p>Test it before you print or post it. Use someone else's phone, so you see what a customer sees.</p>
<ol><li><b>On a phone,</b> tap the link. A chat with your business should open.</li>
<li><b>Check the name and photo</b> at the top of the chat. This is how you know the number is right.</li>
<li><b>Read the ready message.</b> Look for missing words or odd symbols.</li>
<li><b>Send it,</b> and check that it arrives on your phone.</li>
<li><b>On a computer,</b> open the same link. It works with WhatsApp Web, and a web page may open first with a button to continue to the chat.</li>
<li><b>For a QR code,</b> scan a printed copy at its real size, from where a customer would stand.</li></ol>
<h3>Common mistakes and how to fix them</h3>
<div class="btable fit" tabindex="0" role="region" aria-label="Common WhatsApp link mistakes and fixes"><table><thead><tr><th scope="col">Mistake</th><th scope="col">Fix</th></tr></thead><tbody>
<tr><th scope="row">The first 0 is still there</th><td>Write 6012, not 60012</td></tr>
<tr><th scope="row">No country code</th><td>Put 60 in front of the number</td></tr>
<tr><th scope="row">Plus sign, spaces or dashes</th><td>Use digits only</td></tr>
<tr><th scope="row">Message is cut short</th><td>Write &amp; as %26 and # as %23</td></tr>
<tr><th scope="row">Number is not on WhatsApp</th><td>Set up WhatsApp on that number first</td></tr>
<tr><th scope="row">Old QR code after a reset</th><td>Print and post the new one</td></tr>
</tbody></table></div>` },
      { id: 'privacy', h: 'What should you check before your number goes public?', html: `<p>A wa.me link has your number in it, so everyone who sees the link can read the number and message you. Check these first:</p>
<ul class="bcheck"><li><b>Use a number the business keeps,</b> not a staff member's own number. You can register a mobile or a landline number that you own on WhatsApp Business (<a href="https://faq.whatsapp.com/1344487902959714" rel="noopener">WhatsApp's registration guide</a>).</li>
<li><b>Look at your profile photo.</b> By default, any WhatsApp user can see it. You can change this under <b>Settings</b>, then <b>Privacy</b> (<a href="https://faq.whatsapp.com/3307102709559968" rel="noopener">WhatsApp's privacy settings</a>).</li>
<li><b>Check your business profile.</b> Customers can see the business name, description, address, hours and category you enter. If you work from home, think about whether to show the address (<a href="https://faq.whatsapp.com/577829787429875" rel="noopener">what a business profile shows</a>).</li>
<li><b>Never share your 6-digit registration code,</b> whoever asks for it.</li>
<li><b>Block and report</b> people who send spam. If they are using a QR code you posted online, you can reset it.</li>
<li><b>Set an away message</b> for the hours you are closed, so customers know when to expect a reply (<a href="https://faq.whatsapp.com/2565868990219715" rel="noopener">WhatsApp's away message guide</a>).</li></ul>` },
      // Added 25 Dec 2026. WhatsApp's own pages, read that day; the law is section 43 only,
      // from the official reprint of Act 709 as at 15 September 2026 (printed pages 47 and 48). Never write it wider than "by notice in writing" and "direct marketing".
      { id: 'broadcasts', h: 'Can you send broadcast messages to your customers?', html: `<p>Yes, to people who said yes first. WhatsApp's policy says you may only contact people who gave you their number or username, and from whom "you have received opt-in permission" for further messages or calls (<a href="https://business.whatsapp.com/policy" rel="noopener">WhatsApp Business Messaging Policy</a>). An old invoice with a phone number on it is not that permission.</p>
<h3>What does the WhatsApp Business app offer?</h3>
<ul><li><b>Broadcast list.</b> One message goes to many customers as separate chats. Only people who saved your number receive it (<a href="https://faq.whatsapp.com/653415899610349" rel="noopener">WhatsApp's guide</a>).</li>
<li><b>Paid business broadcast.</b> You pay for each message delivered after any free ones, and Meta can review it before it goes out. WhatsApp says it is only in some countries for now. Both kinds can sit under <b>Tools</b> with almost the same name, so check the price before you send (<a href="https://faq.whatsapp.com/1711086883148106" rel="noopener">WhatsApp's guide</a>).</li></ul>
<p>The two features above are WhatsApp's own. Be careful with outside "WhatsApp blast" tools that don't use WhatsApp's Business Platform. WhatsApp says its products "are not intended for bulk or automated messaging, both of which have always been a violation of our Terms of Service" (<a href="https://faq.whatsapp.com/5957850900902049" rel="noopener">WhatsApp's notice</a>), and it bans accounts for it. Customers then can't reach you there on the number they know.</p>
<h3>How do you ask for permission?</h3>
<ol><li><b>Ask in a chat the customer started,</b> at your counter or on a form. Say what you will send.</li>
<li><b>Ask separately</b> for offers and for order updates.</li>
<li><b>Write down</b> who agreed, when and how.</li>
<li><b>Stop when someone asks,</b> on WhatsApp or anywhere else. Take them off the list and out of your contacts.</li></ol>
<div class="btip"><b>Example</b>May we send you our new menu and offers on WhatsApp, about twice a month? Reply YES to join. You can reply STOP at any time.</div>
<p>Malaysian law gives people a say too. Under section 43 of the <a href="https://www.pdp.gov.my/wp-content/uploads/2026/10/Akta-709-cetakan-semula-2026-BI.pdf" rel="noopener">Personal Data Protection Act 2010</a>, a person can tell a business in writing to stop, or not to start, using their personal data for direct marketing, and the business must be given a reasonable time to do it. WhatsApp also requires businesses to publish a privacy policy: see <a href="/blog/company-website-malaysia/#company-details">what a privacy notice covers</a>.</p>` },
      { id: 'website-button', h: 'Does your website need a WhatsApp button?', html: `<p>It helps if customers often have a quick question before they buy or book, and someone on your team can answer. If you need the same details from everyone, a short form may suit you better. Our guide to <a href="/blog/landing-page-lead-generation/">landing page lead generation</a> compares the two and explains how to count the enquiries. For table bookings, our <a href="/blog/restaurant-website-malaysia/#bookings">restaurant website guide</a> has a message you can copy.</p>
<p>Already have a website? Ask whoever looks after it to link a button to the address you made above.</p>
<p>Planning a new one? Our XpertForge Starter, Business and Growth builds include a WhatsApp button and a contact page. See <a href="/website-design/">website design in Malaysia</a>.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>We checked these official pages on 23 December 2026, and the pages linked in the part on broadcast messages on 25 December 2026. Apps change their menus from time to time, so follow what your own screen shows.</p>
<ul><li><a href="https://faq.whatsapp.com/5913398998672934" rel="noopener">WhatsApp: how to use click to chat</a> and <a href="https://faq.whatsapp.com/1294841057948784" rel="noopener">international phone number format</a></li>
<li><a href="https://faq.whatsapp.com/502291734918768" rel="noopener">WhatsApp Business: short links</a> and <a href="https://faq.whatsapp.com/888878128766436" rel="noopener">QR codes</a></li>
<li><a href="https://faq.whatsapp.com/3307102709559968" rel="noopener">WhatsApp: privacy settings</a> and <a href="https://faq.whatsapp.com/1131753190029163" rel="noopener">usernames on WhatsApp Business</a></li>
<li><a href="https://support.google.com/business/answer/15013580?hl=en-MY" rel="noopener">Google Business Profile: chat with customers</a></li>
<li><a href="https://help.instagram.com/362497417173378" rel="noopener">Instagram: add a website to your profile</a></li>
<li><a href="https://developer.mozilla.org/en-US/docs/Glossary/Percent-encoding" rel="noopener">MDN: codes for characters in web addresses</a></li></ul>` },
    ],
    faqs: [
      { q: 'Do customers need to save my number first?', a: 'No. A WhatsApp link opens a chat with you even if your number is not in their contacts.' },
      { q: 'Do I need WhatsApp Business to make a WhatsApp link?', a: 'No. A wa.me link works with any active WhatsApp account. The short link and its default message come with the WhatsApp Business app.' },
      { q: 'Is the ready message sent automatically?', a: 'No. It appears in the text box of the chat. The customer can change it, and nothing is sent until they press send.' },
      { q: 'Can I change the ready message later?', a: 'With a wa.me link, the message is part of the link, so make a new link and replace the old one wherever you used it. With a WhatsApp Business short link, you can edit the default message in the app.' },
      { q: 'Can I use a landline number for a WhatsApp link?', a: 'Yes, once the landline is registered on WhatsApp Business. You receive the registration code through a phone call. A number with an extension cannot be used to register.' },
      { q: 'Can I use a WhatsApp username instead of my number?', a: 'WhatsApp says business usernames are rolling out gradually, so you may not have one yet. Your phone number still shows on your business profile, even with a username.' },
    ],
    cta: { pill: 'XpertForge', title: 'Need a website with a WhatsApp button?', href: '/website-design/', label: 'Website design in Malaysia' },
    related: ['landing-page-lead-generation', 'google-business-profile-malaysia', 'local-seo-malaysia'],
  },
  // Keyword research (Google Malaysia, 23 Dec 2026, monthly searches / difficulty): company website 210 / 29, corporate website 170 / 21,
  // company website examples 70 / 27, corporate website design 70 / 20. No numbers are shown on the page.
  // "company website design malaysia" (390 / 15) and every "website design company" keyword stay with /website-design/ and Home: one line and a link here.
  // Read on the official pages, 23 Dec 2026: Companies Act 2016 section 30 (SSM copy, as at 31 January 2025), Limited Liability Partnerships Act 2012 section 20
  // (SSM copy, as at 1 March 2017), SSM notice on the 12-digit number (2019), SSM Annual Report 2023 (enforcement),
  // the Personal Data Protection Commissioner's notice guidance (January 2022) and quick guide (2017), Google's SEO Starter Guide (updated 1 Dec 2026).
  // Registered businesses (read 26 Dec 2026): rule 13(2)(b), P.U. (A) 140/2020 p. 9, effective 7 May 2020. Companies: Companies Act 2016 s. 30(2)(b).
  // The four layouts are our own drawings (companyLayouts), always called "Example". Package facts and prices come from packages.ts, never typed.
  {
    slug: 'company-website-malaysia', tag: 'Company websites', art: 'company', date: '2026-12-24', updated: '2026-12-31',
    h1: 'Company Website in Malaysia: What to Put on It, with 4 Example Layouts',
    title: 'Company Website in Malaysia: What to Include, with Examples',
    description: 'What to put on a company website in Malaysia: the pages you need, the home page in order, four example layouts, SSM details and a checklist before launch.',
    card: 'The pages to include, what goes on the home page, four example layouts and the company details a Malaysian website should show.',
    short: `A company website should say what you do, who you do it for, where you work and how to reach you. Start with a home page, an about page, a page for each main service or product and a contact page, then add your registered company details and a privacy notice. Below you can compare four example layouts and pick the one closest to your business.`,
    sections: [
      { id: 'what-it-is-for', h: 'What is a company website for?', html: `<p>A company website, also called a corporate website, is the official place to check who you are and what you offer. A stranger should be able to answer three questions there without calling you:</p>
<ul><li>Do they do what I need?</li>
<li>Do they work in my area or my industry?</li>
<li>Is this a real company, and how do I reach it?</li></ul>
<p>Choose one main action for the site, such as a call, a quote request or a branch visit. That choice decides what goes at the top of the home page.</p>
<p>To have one made for you, see our <a href="/website-design/">company website design in Malaysia</a>.</p>` },
      { id: 'pages', h: 'Which pages does a company website need?', html: `<p>Give each page one question to answer. If two pages answer the same question, join them.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Company website pages"><table><thead><tr><th scope="col">Page</th><th scope="col">What goes on it</th><th scope="col">Question it answers</th></tr></thead><tbody>
<tr><th scope="row">Home</th><td>What you do, for whom, where, and one main button</td><td>Am I in the right place?</td></tr>
<tr><th scope="row">About</th><td>Your story, your people, the year you started, licences you hold</td><td>Who am I dealing with?</td></tr>
<tr><th scope="row">Each service or product</th><td>What is included, who it suits, how it works, the next step</td><td>Can they do my job?</td></tr>
<tr><th scope="row">Projects</th><td>Photos of finished work, with the type of job and the area</td><td>Have they done this before?</td></tr>
<tr><th scope="row">Questions</th><td>Short answers on time, payment, areas and warranty</td><td>What happens if I say yes?</td></tr>
<tr><th scope="row">Contact</th><td>Phone, WhatsApp, email, address, map and opening hours</td><td>How do I reach them today?</td></tr>
<tr><th scope="row">Careers</th><td>Open roles, where the job is based and how to apply</td><td>Can I work there?</td></tr>
<tr><th scope="row">Privacy notice</th><td>What personal data you collect, why, and who sees it</td><td>What happens to my details?</td></tr>
</tbody></table></div>
<p>Leave out Projects or Careers until you have something real to put there. An empty page answers nothing.</p>` },
      { id: 'home-page', h: 'What goes on the home page, and in what order?', html: `<p>Put the answers in the order a new customer needs them. This order is a good starting point:</p>
<ol><li><b>One clear line.</b> Say what you do and where. "Office cleaning in Petaling Jaya" says more than "Your trusted partner".</li>
<li><b>One main button.</b> Use the action you chose, such as <b>Request a quote</b>. Keep the phone number close to it.</li>
<li><b>Your main services or products.</b> A short line for each, linked to its own page.</li>
<li><b>Proof.</b> Photos of your own work, reviews you have permission to use, or licences people can check.</li>
<li><b>How it works.</b> Three or four steps, from the first message to the finished job.</li>
<li><b>Where you work.</b> The areas, branches or countries you serve.</li>
<li><b>Common questions.</b> The three or four you answer most often on the phone.</li>
<li><b>Contact details and the footer.</b> Repeat the main button, then show your registered name, registration number and privacy notice link.</li></ol>
<p>Look at the finished page on a phone. You should see the first line and the main button before you scroll.</p>` },
      { id: 'examples', h: 'Which of these company website examples fits you?', html: `<p>These four example layouts show a home page from top to bottom. They were drawn for this guide. Start from the one closest to how your customers buy.</p>
<h3>Example 1: a local service business</h3>
<p>This suits a business that travels to the customer, such as air-con servicing. The service, the areas covered and the call or WhatsApp button come first, because someone with a broken air-con needs to know if you can come. Our guide to <a href="/blog/website-design-for-service-businesses/">website design for service businesses</a> goes further into service pages, prices and quote forms.</p>
${companyLayouts.local}
<h3>Example 2: a professional firm</h3>
<p>This suits a firm that sells knowledge, such as accounting. Who you help and what you help with come first, followed closely by the people who do the work and their qualifications. The client is choosing a person to trust, so the main button asks for a first conversation. A law firm also has publicity rules to follow: see our guide to <a href="/blog/law-firm-seo-malaysia/">law firm SEO and websites in Malaysia</a>.</p>
${companyLayouts.firm}
<h3>Example 3: a supplier or manufacturer</h3>
<p>This suits a company that sells to other businesses. The product range comes first, so a buyer can go straight to the right item and its specifications. The main button is <b>Request a quote</b>, with minimum order, delivery areas and certificates close by.</p>
${companyLayouts.supplier}
<h3>Example 4: a business with several branches</h3>
<p>This suits clinics, tuition centres, restaurants and shops with more than one location. Finding the nearest branch comes first, because each has its own address, hours and phone number. Give every branch its own page.</p>
${companyLayouts.branches}
<p>Promoting a single offer? You may only need one page: see our <a href="/blog/landing-page-examples-malaysia/">landing page examples from Malaysia</a>.</p>` },
      { id: 'who-reads-it', h: 'What should buyers, banks, suppliers and job seekers find?', html: `<p>Customers aren't your only readers. Check that each of these people could find an answer in a minute or two:</p>
<ul class="bcheck"><li><b>A buyer at another company:</b> what you supply, the areas you deliver to, your certificates and a named team or person to contact.</li>
<li><b>A bank officer:</b> the same registered name, address and business activity as in your documents. If you trade under another name, show both together.</li>
<li><b>A supplier:</b> your registered name, your office or delivery address and an email for accounts.</li>
<li><b>A job seeker:</b> what the company does, where the job is based, which roles are open and how to apply.</li></ul>
<div class="btip"><b>Example</b>A visitor sees the brand name on your signboard but a different name on your invoice. One line on the About page fixes it: "Example Kitchen is a brand of Example Sdn. Bhd."</div>` },
      { id: 'company-details', h: 'Which company details must you show in Malaysia?', html: `<h3>Your registered name and number</h3>
<p>It depends on how you are registered with the Companies Commission of Malaysia (SSM).</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Company details to show by type of registration"><table><thead><tr><th scope="col">Registered as</th><th scope="col">What to show on the website</th></tr></thead><tbody>
<tr><th scope="row">Company (Sdn. Bhd. or Bhd.)</th><td>Registered name and company registration number. Required.</td></tr>
<tr><th scope="row">LLP (PLT)</th><td>Name and registration number. Required.</td></tr>
<tr><th scope="row">Sole owner or partnership registered with SSM</th><td>Registered business name and registration number. Required.</td></tr>
</tbody></table></div>
<p>For companies, the rule is in <a href="https://www.ssm.com.my/Pages/Legal_Framework/Document/Companies%20Act%202016_as%20at%2031%20January%202025.pdf" rel="noopener">section 30 of the Companies Act 2016</a>, which names websites as well as letters, invoices and receipts. For LLPs, it is in <a href="https://www.ssm.com.my/Pages/Legal_Framework/Document/LLPA%202012_Act%20743_as%20at%201%20March%202017.pdf" rel="noopener">section 20 of the Limited Liability Partnerships Act 2012</a>. After a name change, the former name must also appear under the new one: for at least 12 months for a company, and for 12 months for an LLP.</p>
<p>If you run a sole proprietorship or partnership registered with SSM, you must show the business name and registration number from your certificate on your business websites, social media pages and online marketplaces. See <a href="https://www.ssm.com.my/Pages/Legal_Framework/Document/pua-20200505-PUA140.pdf#page=9" rel="noopener">rule 13(2)(b) of the Registration of Businesses Rules 1957</a>, in force since 7 May 2020.</p>
<p>Copy the number exactly as SSM shows it. SSM moved to a <a href="https://www.ssm.com.my/Lists/Announcement/AnnouncementDetails.aspx?ID=134" rel="noopener">12-digit number in October 2019</a>, and its notice shows the older number in brackets after the new one. The footer is a good place, because it appears on every page.</p>
<div class="btip"><b>Example</b>Example Sdn. Bhd. · Registration No. [12-digit number] ([older number])</div>
<h3>Your privacy notice</h3>
<p>A contact form that asks for a name and phone number collects personal data. The Personal Data Protection Commissioner says a <a href="https://www.pdp.gov.my/ppdpv1/en/akta/guidance-on-the-preparation-of-personal-data-protection-notices/" rel="noopener">written notice is mandatory</a> for those who process personal data, whatever the type or size of the business.</p>
<p>The Commissioner's <a href="https://www.pdp.gov.my/wp-content/uploads/2024/07/Panduan-Penyediaan-Notis-PDP-2022-compressed.pdf" rel="noopener">notice guide (in Malay)</a> covers what to write:</p>
<ul class="bcheck"><li>What data you collect, where it comes from and why you need it.</li>
<li>Which details people must give, which are optional, and what happens if they leave out a required one.</li>
<li>How long you keep it, how you protect it and who else receives it.</li>
<li>How people can see their data, correct it or withdraw their consent.</li>
<li>Whom to contact with a question or complaint, and any cookies the website uses.</li></ul>
<p>The notice must be in both Malay and English. The guide also says to keep it easy to find, not hidden behind many links. Link it in the footer and beside every form.</p>` },
      // Two sections added 25 Dec 2026: corporate website and contact page.
      // The page plan and the contact page words are our own, always called "Example". "Form or WhatsApp button" stays with landing-page-lead-generation.
      { id: 'corporate-website', h: 'What does a corporate website hold?', html: `<p>It holds the same core pages as any company website, plus pages for the people who check a larger company before they sign: its divisions, leaders, certificates and news. This <b>Example</b> shows what an engineering group with three divisions adds.</p>
<div class="btable fit slim" tabindex="0" role="region" aria-label="Example: pages a corporate website adds"><table><thead><tr><th scope="col">Page</th><th scope="col">What it holds</th><th scope="col">Pages</th></tr></thead><tbody>
<tr><th scope="row">Divisions</th><td>One page each: services, industries, and who to ask</td><td>3</td></tr>
<tr><th scope="row">Leadership</th><td>Names, roles and photos of the people in charge</td><td>1</td></tr>
<tr><th scope="row">Certificates</th><td>Licences, certificates and policies, each with its expiry or review date</td><td>1</td></tr>
<tr><th scope="row">News</th><td>Dated announcements</td><td>1</td></tr>
</tbody></table></div>
<p>That is 6 extra pages. With one page each for Home, About, Projects, Careers, Contact and the privacy notice (Malay and English on one page), the plan comes to 12.</p>
<p>Three rules keep it useful:</p>
<ul class="bcheck"><li><b>Give every page an owner.</b> If nobody will write news, leave News out. An old last date looks worse than no page.</li>
<li><b>Let people pick a division on the home page and a team on the contact page,</b> so they reach the right person in one tap.</li>
<li><b>Show the registered company name and number on every division page,</b> so readers know which company they are signing with.</li></ul>
<p>Twelve website pages is more than our ${business.name} build covers and fits ${growth.name}: see <a href="#size-and-cost">how many pages you need</a>.</p>` },
      { id: 'contact-page', h: 'What makes a contact page work?', html: `<p>A contact page works when people can reach the right person in one tap, know when you will answer, and their message really arrives. Put these on it:</p>
<ul class="bcheck"><li><b>Phone, WhatsApp and email at the top.</b> Ask for the number to be a <a href="https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a#linking_to_telephone_numbers" rel="noopener">telephone link</a>, so a tap on a phone starts the call.</li>
<li><b>A short form:</b> name, phone or email, and what they need. Our guide helps you choose between <a href="/blog/landing-page-lead-generation/#form-or-whatsapp">a form and a WhatsApp button</a>.</li>
<li><b>Your address, a map link, opening hours and parking.</b> If customers don't come to you, name the areas you cover instead.</li>
<li><b>The privacy notice,</b> linked beside the form.</li>
<li><b>A clear message after they press send.</b></li></ul>
<div class="btip"><b>Example: after sending</b>Thank you, we have your message. We reply within one working day, Monday to Friday, 9am to 6pm. Is it urgent? Call 03-XXXX XXXX.</div>
<h3>How do you test it?</h3>
<ol><li><b>Send a message from a phone,</b> using an email address outside your company.</li>
<li><b>Look in the inbox and the spam folder.</b> If it went to spam, ask whoever runs your website to fix it.</li>
<li><b>Press reply.</b> Your answer should go to the customer, not back to your own website.</li>
<li><b>Make a mistake on purpose,</b> such as leaving out both phone and email. The page should say what is wrong and keep what you typed.</li>
<li><b>Test again when staff change,</b> so enquiries don't go to someone who has left.</li></ol>` },
      { id: 'prepare', h: 'What words and photos should you prepare?', html: `<p>Clear notes and real photos are enough to start. The text doesn't have to be finished.</p>
<h3>Words</h3>
<ul class="bcheck"><li>One sentence that says what you do, for whom and where.</li>
<li>A list of services or products, with what is included in each.</li>
<li>The areas you serve, your opening hours and every contact detail.</li>
<li>Five questions customers ask before they buy, with your honest answers.</li>
<li>Your registered name, registration number, licences and certificates, copied from the documents.</li></ul>
<h3>Photos</h3>
<ul class="bcheck"><li>Your logo, in the original file from the designer if you have it.</li>
<li>Your team at work, your shop, office or vehicles, and finished jobs.</li>
<li>Permission from anyone whose face, home or premises can be seen.</li></ul>
<p>Write a short caption for each photo now, while you remember what it shows. <a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">Google's SEO Starter Guide</a> advises placing good photos near the text they belong to, with a short description of each one.</p>` },
      { id: 'launch-and-update', h: 'What should you check before launch and later?', html: `<h3>Before launch</h3>
<ul class="bcheck"><li>Every phone number, WhatsApp button, email and map link works from a phone.</li>
<li>A test message from each form reaches the right person.</li>
<li>The registered name and number match your SSM documents, letter by letter.</li>
<li>The privacy notice opens from every page, in both languages.</li>
<li>Names, prices, hours and licence dates have been read by someone who didn't write them.</li>
<li>The domain name is registered in your company's name, and you know when it renews.</li></ul>
<h3>After launch</h3>
<ul><li><b>The same day something changes:</b> update hours, phone numbers, prices, branches and staff.</li>
<li><b>Every month:</b> send yourself a test message and add one finished job or new photo.</li>
<li><b>Every three months:</b> read the service pages as a customer and add any question you keep answering by phone.</li>
<li><b>Every year:</b> check licences, certificates, the About page and the privacy notice.</li></ul>
<p>Choose one person to own this list. Is it a website we built? ${buyer.edits} See what our optional <a href="/website-maintenance/">XpertRank™ service</a> includes, such as a weekly <a href="/seo-audit-malaysia/">technical SEO audit</a>.</p>` },
      { id: 'size-and-cost', h: 'How many pages do you need, and what decides the cost?', html: `<p>Start with the pages a customer needs before they contact you. Count Home, About and Contact, then add one page for each main service, product group or branch. Our <a href="/blog/website-design-packages-malaysia/">website design packages guide</a> has worked examples of the counting.</p>
<p>The cost depends mostly on the number of pages, who writes the words and any extra features, such as bookings or online payment. Our <a href="/blog/website-design-price-malaysia/">website design price guide</a> explains each part.</p>
<p>These are our XpertForge™ website builds. All three include the writing, keyword research, a contact page and a WhatsApp button.</p>
${buildTable}
<p>${offerOn() ? `These are launch prices until ${offer.endsText}. After that, ${starter.name} costs ${px(starter, 'new')}, ${business.name} ${px(business, 'new')} and ${growth.name} ${px(growth, 'new')}. ` : ''}Compare everything included on the <a href="/packages/">packages page</a>.</p>` },
    ],
    faqs: [
      { q: 'Is a corporate website the same as a company website?', a: 'Yes. In this guide both mean the official website of a business. A larger company may need extra pages, such as news, investor information or a page for each division.' },
      { q: 'Do I still need a company profile PDF?', a: 'Keep one if buyers or tender forms ask for it. Put the same facts on normal web pages too, because a page is easier to read on a phone and quicker to correct.' },
      { q: 'Should a company website show prices?', a: 'Show them if they are fixed. If every job is different, give a "from" price or list what changes the price, then explain how to get a quote and what details you need.' },
      { q: 'Should the website be in English or Malay?', a: 'Use the language your customers use when they contact you. If you need both, give each language its own full pages. The privacy notice needs both Malay and English either way.' },
      { q: 'Can I use stock photos on a company website?', a: 'Yes, for general scenes, if your licence allows it. Use your own photos for your team, premises, products and finished work, so visitors see what they will really get.' },
    ],
    cta: { pill: 'XpertForge', title: 'Ready to plan your company website?', href: '/contact/', label: 'Tell us about your business' },
    related: ['website-design-packages-malaysia', 'website-design-price-malaysia', 'landing-page-examples-malaysia'],
  },
  // Keyword research (Google Malaysia, 23 Dec 2026, monthly searches / difficulty): website builder malaysia 320 / 21,
  // website builder in malaysia 320 / 31, create website malaysia 390 / 35. No numbers are shown on the page.
  // "web designer malaysia" stays with /website-design/. "ai website builder" is not a target, and XpertCore is never called one.
  // Fair comparison (Coordinator, 23 Dec 2026): say plainly when a builder is the better choice, and what our own way costs the reader.
  // No product names in the title, H1, headings, description or short answer. A product is named only beside a fact from its own page.
  // Sources, all opened on 23 Dec 2026: Wix (export article, updated 7 Dec; Studio Two export article, updated 15 Dec; plans page),
  // Squarespace (export article, 10 Dec), WordPress.com (export guide, 2 Dec; whole-site guide, 21 Dec; pricing page), Google Search Central
  // (Do you need an SEO, 5 Jun 2026; SEO Starter Guide, 1 Dec 2026), MercuMaya, Exabytes and Shinjiru product pages. No other company's price is quoted: they change often. The RM8 plan is an example.
  // Our prices, times, hosting and hand-over words come from packages.ts. Full list: website-builder-or-web-designer-malaysia-notes.md.
  {
    slug: 'website-builder-or-web-designer-malaysia', tag: 'Builder or designer', art: 'builder', date: '2026-12-24', updated: '2026-12-31',
    h1: 'Website builder or web designer in Malaysia: which suits your business?',
    title: 'Website Builder or Web Designer in Malaysia: Which Suits You?',
    description: 'Create a website in Malaysia with a website builder, or pay a web designer? Compare the work, the first-year cost, moving later and Google, then decide.',
    card: 'When doing it yourself is the better choice, when paying someone is, and a worksheet to compare the first-year cost of both.',
    short: 'Choose a website builder if your site is small, money is tight and you are happy to do the work yourself. Choose a web designer if you are short of time, need the words and Google setup done for you, or need something the builder cannot do. Both can look good, and both can be found on Google.',
    sections: [
      { id: 'difference', h: 'What is the difference between the two?', html: `<p>A <b>website builder</b> is an online tool. You pick a template, drag in text and photos, and publish. The company behind it runs the hosting, and you pay for a plan.</p>
<p>A <b>web designer</b> is a person or a team. You explain your business, and they plan, design and build the website for you. You check the drafts and pay for the work. Not sure which? Compare a <a href="/blog/freelance-web-designer-or-company-malaysia/">freelance web designer or a company</a>.</p>
<p>There is a middle way too: some companies design the site for you on a builder. Ask which one your quote covers, because it affects who can change the site and how easily it moves.</p>` },
      { id: 'compare', h: 'How do they compare side by side?', html: `<div class="btable fit" tabindex="0" role="region" aria-label="Website builder and web designer compared"><table><thead><tr><th scope="col">Compare</th><th scope="col">Website builder</th><th scope="col">Web designer</th></tr></thead><tbody>
<tr><th scope="row">Who does the work</th><td>You</td><td>The designer, using your details and feedback</td></tr>
<tr><th scope="row">Your time</th><td>Learning the tool, building the pages, testing</td><td>Answering questions, checking drafts</td></tr>
<tr><th scope="row">The words</th><td>You write them, or edit a draft from the tool</td><td>Ask if writing is included</td></tr>
<tr><th scope="row">How you pay</th><td>A plan, by the month or the year</td><td>A build price, then any running costs</td></tr>
<tr><th scope="row">Changes later</th><td>You, whenever you like</td><td>Agree who makes them and the cost</td></tr>
<tr><th scope="row">Google setup</th><td>You do it, with the settings in the tool</td><td>Ask what is done for you</td></tr>
<tr><th scope="row">Moving away</th><td>Depends on the tool</td><td>Ask what is handed over</td></tr>
</tbody></table></div>
<p>If you want an online shop, start with our guide to <a href="/blog/ecommerce-website-malaysia/">ecommerce website options and costs</a> instead.</p>` },
      { id: 'choose-builder', h: 'When is a website builder the better choice?', html: `<p>Pick the builder, and keep your money, when most of these are true:</p>
<ul class="bcheck"><li>You are testing an idea and may change it or stop in a few months.</li>
<li>One simple page is enough: what you do, where you are and how to reach you.</li>
<li>You enjoy this kind of work and have the evenings for it.</li>
<li>You change things often, such as a weekly menu or class times, and want to do it yourself.</li>
<li>A build price would leave you short of money for stock, rent or ads.</li></ul>
<div class="btip"><b>Example</b>A home baker in Petaling Jaya posts a new menu every Friday and takes orders on WhatsApp. One page with photos, prices and a WhatsApp button does the job, and the baker can change it in minutes.</div>
<p>You can learn the Google side too. Google says: “If you run a small local business, you can probably do much of the work yourself.” (<a href="https://developers.google.com/search/docs/fundamentals/do-i-need-seo" rel="noopener">Google Search Central</a>)</p>` },
      { id: 'choose-designer', h: 'When is a web designer the better choice?', html: `<ul class="bcheck"><li>The site has been “almost ready” for months because nobody has time to finish it.</li>
<li>You need someone to plan the pages and write the words.</li>
<li>You have several services or areas, and each needs its own clear page.</li>
<li>You are replacing an old site and want to keep the pages people already find. Our <a href="/blog/website-redesign-malaysia/">website redesign guide</a> shows what to protect.</li>
<li>You need something your chosen builder does not offer, such as a price calculator or a customer login.</li></ul>
<p>Google also calls a planned new site or a redesign “a great time to hire” help with search, so the site is set up well from the start (<a href="https://developers.google.com/search/docs/fundamentals/do-i-need-seo" rel="noopener">same page</a>).</p>
<h3>What does our own way cost you?</h3>
<p>We are web designers, so weigh our side with the same care. With <a href="/website-design/">XpertForge™ website design</a>, you give up three things a builder gives you:</p>
<ul><li><b>Speed.</b> You wait for the build. ${buyer.times}, ${buyer.from}.</li>
<li><b>A small first payment.</b> You pay for the whole build once, instead of a little each month.</li>
<li><b>Changing it yourself on a screen.</b> We write the site in code, so there is no drag-and-drop screen. XpertRank™ is our optional monthly SEO service. ${buyer.edits} ${basic.name} covers ${basic.short.split(',')[0]} a month, so a menu that changes every week suits a builder better.</li></ul>` },
      { id: 'malaysian-hosts', h: 'Do Malaysian hosts include a website builder?', html: `<p>Some do, so check your hosting account before you pay for a separate tool. These three list one on their own pages (checked on 23 December 2026):</p>
<ul><li><b><a href="https://www.mercumaya.net/" rel="noopener">MercuMaya</a></b> says its drag-and-drop builder, with more than 200 templates, comes free with every hosting plan.</li>
<li><b><a href="https://www.exabytes.my/web-hosting/business-web-hosting" rel="noopener">Exabytes</a></b> lists a step-by-step AI builder with its AI business hosting, and shows page blocks for WordPress. Check that the plan you pick includes it.</li>
<li><b><a href="https://www.shinjiru.com.my/web-design/web-builder-malaysia/" rel="noopener">Shinjiru</a></b> sells its builder as its own plan. U-Build Pro covers one website of 10 pages, with hosting.</li></ul>
<p>We did not find steps on these pages for moving a finished builder site to another company, so ask first. For what the hosting should include, read our <a href="/blog/cloud-hosting-malaysia/">cloud hosting guide</a>.</p>` },
      { id: 'first-year-cost', h: 'How do you work out the first-year cost?', html: `<p>Copy this table and fill in the same lines for both. Write 0 where something is included.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="First-year cost worksheet to fill in"><table><thead><tr><th scope="col">First-year cost</th><th scope="col">Builder</th><th scope="col">Designer</th></tr></thead><tbody>
<tr><th scope="row">Build or setup</th><td>RM ____</td><td>RM ____</td></tr>
<tr><th scope="row">Plan or hosting, 12 months</th><td>RM ____</td><td>RM ____</td></tr>
<tr><th scope="row">Domain name</th><td>RM ____</td><td>RM ____</td></tr>
<tr><th scope="row">Business email</th><td>RM ____</td><td>RM ____</td></tr>
<tr><th scope="row">Paid extras</th><td>RM ____</td><td>RM ____</td></tr>
<tr><th scope="row">Words and photos</th><td>RM ____</td><td>RM ____</td></tr>
<tr><th scope="row">Changes in the year</th><td>RM ____</td><td>RM ____</td></tr>
<tr><th scope="row">Tax, if added</th><td>RM ____</td><td>RM ____</td></tr>
<tr><th scope="row">Total to pay</th><td>RM ____</td><td>RM ____</td></tr>
<tr><th scope="row">Your own hours</th><td>____ hours</td><td>____ hours</td></tr>
<tr><th scope="row">Same lines, year two</th><td>RM ____</td><td>RM ____</td></tr>
</tbody></table></div>
<h3>What should you look up on a builder page?</h3>
<ul><li>The renewal price, and how many months you must pay for today.</li>
<li>Whether the price is in ringgit, and whether tax is added.</li>
<li>Whether you can use your own domain name, and what it costs after a free first year.</li>
<li>Whether the plan removes the ads or logo of the builder from your site.</li></ul>
<div class="btip"><b>Example</b>A plan is shown at RM8 a month. The lines under the price say that you pay for 48 months today, which is RM384, and that it renews at RM23 a month. Write RM384 in the first-year column, not RM96.</div>
<h3>What goes in the designer column if you choose us?</h3>
<p>${terms.build} These are our website builds:</p>
${buildTable}
<p>${offerOn() ? `These are launch prices until ${offer.endsText}. The <a href="/packages/">packages page</a> shows what each build costs after that, and has a smaller landing page option.` : 'The <a href="/packages/">packages page</a> has the full list, with a smaller landing page option.'}</p>
<p>${buyer.hosting} The domain name is a separate cost, paid by you. All three builds include the writing, and a business email address on your domain that forwards to your inbox.</p>` },
      { id: 'moving', h: 'Can you move the website later?', html: `<p>You can copy your words and photos, and point a domain name in your own name at a new site. The design is the part that may not follow. Here is what three builder companies say in their own guides (checked on 23 December 2026):</p>
<ul><li><b>Wix</b> says a Wix site needs to be <a href="https://support.wix.com/en/article/exporting-or-embedding-your-wix-site-elsewhere" rel="noopener">hosted and run on its own servers</a>. Its new Studio Two editor is different: it can <a href="https://support.wix.com/en/article/studio-two-editor-exporting-and-importing-site-code-files" rel="noopener">export the site as code</a> to host elsewhere. That feature is in beta, and leaves out the SEO data and the backend, the part that works behind the pages.</li>
<li><b>Squarespace</b> <a href="https://support.squarespace.com/hc/en-us/articles/206566687-Exporting-your-site" rel="noopener">exports some content</a> as a file for WordPress, such as layout pages, one blog, text and images. Style settings, store pages and drafts stay behind.</li>
<li><b>WordPress.com</b> <a href="https://wordpress.com/support/export/" rel="noopener">exports posts, pages and comments</a>, without the design. On plans that allow plugins, you can <a href="https://wordpress.com/support/export-an-entire-website-with-a-plugin/" rel="noopener">move the whole site with a migration plugin</a>. Thinking about WordPress? See <a href="/blog/wordpress-web-design-malaysia/">when WordPress suits you</a>.</li></ul>
<p>Ask a designer the same question. Our answer: ${buyer.owner} It is code, so the next person to look after it must be able to work with code.</p>
<div class="btip"><b>Tip</b>Whichever way you go, register the domain name in the name of your business and keep the login. Then you can point it at a new site later. See <a href="/blog/register-domain-name-malaysia/">how to register a domain name in Malaysia</a>.</div>` },
      { id: 'google', h: 'Can a website made with a builder rank on Google?', html: `<p>Yes. Google’s <a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">SEO Starter Guide</a> gives the same advice whichever way you build. It also says no secret will put a site first automatically. Check these on either kind of site:</p>
<ul class="bcheck"><li>Each main service has its own page, in the words customers use.</li>
<li>Every page has its own clear title and a short description.</li>
<li>The text is your own, and answers what people ask before they buy.</li>
<li>Pages link to each other, so people and Google can find them.</li>
<li>The site is easy to use on a phone.</li></ul>
<p>With a builder, you do this work. With a designer, ask which parts are included. Our <a href="/blog/seo-malaysia-guide/">guide to SEO in Malaysia</a> explains each step. If we build your site, our <a href="/seo-services-malaysia/">SEO services in Malaysia</a> can cover the monthly work after launch.</p>` },
      { id: 'questions-first', h: 'Which seven questions should you answer first?', html: `<ol><li>What is the one thing a visitor should do: call, message, book or buy?</li>
<li>How many pages do you need on day one?</li>
<li>Who will write the words, and by what date?</li>
<li>How many hours a week can you really give this?</li>
<li>How often will the site change, and who will change it?</li>
<li>What can you pay now, and what can you pay each year after that?</li>
<li>If you leave in two years, what do you need to take with you?</li></ol>
<p>If your answers are simple and you have the time, try a builder this week. <a href="https://www.wix.com/plans" rel="noopener">Wix</a> and <a href="https://wordpress.com/pricing/" rel="noopener">WordPress.com</a> both let you start free (checked on 23 December 2026), so build one page and see how it feels.</p>
<p>If the answers point to a designer, use our checklist on <a href="/blog/choose-web-design-company-malaysia/">how to choose a web design company in Malaysia</a>, and send every company the same brief.</p>` },
    ],
    faqs: [
      { q: 'Is a website builder free?', a: 'Some have a free plan with limits. On 23 December 2026, WordPress.com said its free sites show its ads to visitors, and Wix said you need a paid plan to connect your own domain name and remove its branding.' },
      { q: 'Can I start with a builder and hire a designer later?', a: 'Yes, and it is a sensible way to test an idea. Keep the domain name in the name of your business, and save your words and original photos outside the builder. Expect the design to be built again.' },
      { q: 'Do I need to know how to code to use a website builder?', a: 'No. You work with templates and blocks. You do need time to choose the photos, write the words and check every page on a phone.' },
      { q: 'Can a designer build my website on a website builder?', a: 'Yes, some do. Ask whose account it is in, who pays for the plan and whether you can change the pages yourself. We write our websites in code instead.' },
      { q: 'What happens to my website if I stop paying for the builder?', a: 'It depends on the company, so read its cancellation page before you sign up. Look for how long your pages and content are kept, and how to move your domain name.' },
    ],
    cta: { pill: 'XpertForge', title: 'Rather have it built for you?', href: '/website-design/', label: 'See how we design websites' },
    related: ['choose-web-design-company-malaysia', 'register-domain-name-malaysia', 'ecommerce-website-malaysia'],
  },
  // Google Malaysia, 19 Dec 2026: website redesign services, 110 monthly searches, difficulty 21.
  // Google sources checked 23 Dec 2026. Package details come from packages.ts and the shared build table.
  {
    slug: 'website-redesign-malaysia', tag: 'Website redesign', art: 'redesign', date: '2026-12-24', updated: '2026-12-26',
    h1: 'Website Redesign Services in Malaysia',
    title: 'Website Redesign Services in Malaysia | Fix or Rebuild?',
    description: 'Decide when to fix or redesign your website in Malaysia. Use a launch checklist to keep useful pages, redirect old links and check Google Search traffic.',
    card: 'Fix or rebuild? See what to keep, where old links should go and how to check enquiries and Google clicks after launch.',
    short: 'Website redesign services cover the layout, words and links that guide customers from finding a service to asking for a quote. If only the enquiry form is broken, fix it. Consider a redesign when customers get stuck across several pages.',
    sections: [
      { id: 'scope', h: 'What does a redesign include?', html: `<p>A website redesign is a planned rebuild of the pages, layout and words of a site you already have. The service can include:</p>
<ul><li>A page plan: what to keep, merge, rewrite or drop.</li>
<li>New page layouts that are easy to use on a phone.</li>
<li>A clearer menu, rewritten service descriptions and a shorter enquiry form.</li>
<li>Moving the words and photos you want to keep.</li>
<li>Redirects, so old links still reach the right page.</li>
<li>Testing the forms, buttons and links before and after launch.</li></ul>
<p>Ask which of these are in your quote.</p>
<p>To see where your own site needs work, take out your phone and act like a customer. Find a service, check whether it covers your area and request a quote. Show the designer where you got stuck.</p>
<div class="btip"><b>Example</b>A cleaning company serves Kuala Lumpur and Petaling Jaya. Instead of making visitors open a brochure to check coverage, put the areas served beside the quote button on each cleaning page.</div>` },
      { id: 'fix-or-redesign', h: 'Should you fix or redesign?', html: `<p>You do not need a redesign just because the site is old. If customers can still find the right service and contact you, deal with the specific problem first.</p>
<div class="btable fit" tabindex="0" role="region" aria-label="Repair or redesign decision"><table><thead><tr><th scope="col">Choice</th><th scope="col">What you see</th></tr></thead><tbody>
<tr><th scope="row">Fix</th><td>The phone number is wrong or a link is broken.</td></tr>
<tr><th scope="row">Fix</th><td>One form fails to send.</td></tr>
<tr><th scope="row">Fix</th><td>One service page is out of date.</td></tr>
<tr><th scope="row">Redesign</th><td>The menu still describes your old business.</td></tr>
<tr><th scope="row">Redesign</th><td>Customers have to piece together what you offer from several pages.</td></tr>
<tr><th scope="row">Redesign</th><td>On a phone, people must zoom in or scroll sideways on page after page.</td></tr>
<tr><th scope="row">Redesign</th><td>Nearly every main page needs new words and a new order.</td></tr>
</tbody></table></div>
<p>Try the smallest change that could solve the problem. If you correct the number, tap it on your phone and check which number appears.</p>
<p>If you do redesign, settle the pages and the words before the look. Our guide to <a href="/blog/seo-and-website-design/">SEO and website design</a> shows the order.</p>` },
      { id: 'google', h: 'How can you protect Google rankings?', html: `<p>Make a list of old page addresses before anyone changes the site. Beside each address, write what to keep, where the page will go and who will test it.</p>
<ol><li><b>Keep the address when you can.</b> You can change a page layout without renaming the page.</li>
<li><b>Keep the useful words.</b> Save the service details, areas covered and answers customers rely on. Follow the advice in <a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">Google’s SEO Starter Guide</a> and use words your customers recognise.</li>
<li><b>Match each moved page to its replacement.</b> Ask for a <a href="https://developers.google.com/search/docs/crawling-indexing/301-redirects" rel="noopener">permanent redirect (301)</a> to send visitors and Google straight to the new address. Update the links in your own menu and pages too.</li></ol>
<div class="btip"><b>Example</b>If <code>/office-cleaning/</code> moves to <code>/services/office-cleaning/</code>, open the old link. It should take you straight to office cleaning, even if you start from a saved bookmark.</div>
<p><a href="https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes" rel="noopener">Google’s site move guide</a> says to expect rankings to move up and down for a while during a move. On a small to medium-sized site, most pages can take a few weeks to move over in search results. Larger sites take longer.</p>` },
      { id: 'checklist', h: 'What should you check at launch?', html: `<h3>Before launch</h3>
<ul class="bcheck"><li>Check that every old page is on your list, marked to stay, move, join another page or be removed on purpose.</li>
<li>Save a copy of the current site and agree who can put it back if something goes wrong.</li>
<li>In the <a href="https://support.google.com/webmasters/answer/7576553?hl=en" rel="noopener">Google Search Console Performance report</a>, select <b>Pages</b>. Record the dates and clicks for your main service pages alongside the enquiries you received.</li>
<li>Ask the designer to carry over your Search Console verification, such as its file or tag, so you keep your access after launch.</li></ul>
<h3>On launch day</h3>
<ul class="bcheck"><li>Open the old links on your list and check the destination of each one. Ask the designer to remove any temporary settings that kept the preview out of Google.</li>
<li>Send a test quote request from your phone. Check that it reaches the right inbox and that your team can reply.</li>
<li>Submit the new sitemap in Search Console. It helps Google learn about new addresses.</li></ul>
<h3>After launch</h3>
<ul class="bcheck"><li>In the first few days, open the old links and send a test request once more.</li>
<li>Over the following weeks, check the <b>Pages</b> tab again for a matching period. Where an address changed, compare the old page before launch with its replacement afterwards.</li>
<li>If clicks fall on a key page, test the old link and use <b>URL Inspection</b> in Search Console to check the new page. If clicks hold steady but enquiries fall, test the form and phone button again.</li></ul>` },
      { id: 'cost', h: 'What affects the redesign cost?', html: `<p>Count the pages you want to keep, merge or rewrite. Ask for the quote to spell out who moves the content, sets up redirects and tests any booking or payment steps.</p>
<p>For a breakdown of general costs, see our <a href="/blog/website-design-price-malaysia/">website design price guide for Malaysia</a>.</p>
<h3>How does XpertForge handle a redesign?</h3>
<p>We check what works on your current site and what is missing, then build a new site with <a href="/website-design/">XpertForge™</a>. You review the draft and the words before launch.</p>
<p>${terms.build} Compare the website builds below and check the <a href="/packages/">full XpertForge packages</a> against your page list.</p>
${buildTable}
<p>These packages include ${buyer.fixes}. ${buyer.bigger}</p>
<p>${offerOn() ? `These prices run until ${offer.endsText}, and the packages page shows what each build costs after that. Every website we build that is ordered by ${offer.endsText} also gets ${hostMonths} months of free high speed cloud hosting, counted from launch. After that, hosting stays free while you keep a paid XpertRank plan.` : buyer.hosting}</p>
<p>Your domain name is not included. If you already have one, keep renewing it.</p>
<p>XpertRank™, our monthly SEO service, is separate and optional. For websites and landing pages we build, see what its <a href="/seo-audit-malaysia/">SEO audit</a> checks after launch.</p>` },
      { id: 'brief', h: 'What should you bring and ask?', html: `<p>Bring your page list, logo, photos and current service details. Include a customer question the site fails to answer and a link to a page that already brings enquiries.</p>
<ul><li>Which problems could you fix without rebuilding?</li>
<li>Can you show me where each old page will go before I approve the design?</li>
<li>Who will test the old links and confirm that a quote request reaches us?</li>
<li>What will you fix after launch, and what would cost extra?</li></ul>
<p>Use the same brief when you <a href="/blog/choose-web-design-company-malaysia/">compare web design companies in Malaysia</a>.</p>` },
    ],
    faqs: [
      { q: 'Should I change my domain name during a redesign?', a: 'Keep it if it still fits your business. If you need to change it, Google advises making the domain move and the layout change separately.' },
      { q: 'Can I combine old service pages into one?', a: 'Yes, if the new page covers the services people came for. Redirect each old address to the combined page and avoid sending unrelated links to the home page.' },
      { q: 'How long should I keep redirects after a redesign?', a: 'Google advises keeping them for as long as possible, generally at least a year. Update links you control to point straight to the new pages.' },
      { q: 'What if the new form says sent but nothing arrives?', a: 'Check the recipient address and the spam folder, then have the designer trace a test enquiry. Keep a working phone number visible while you investigate.' },
      { q: 'How long should I allow for an XpertForge rebuild?', a: `${buyer.times}, ${buyer.from}. ${buyer.revision}` },
    ],
    cta: { pill: 'XpertForge', title: 'Planning a redesign?', href: '/contact/', label: 'Discuss your website' },
    related: ['choose-web-design-company-malaysia', 'website-design-price-malaysia', 'website-maintenance-malaysia'],
  },
  // Keyword research (Google Malaysia, English, 12-month average, monthly searches / difficulty, checked 19 Dec 2026):
  // landing page lead generation 70 / 6. No numbers are shown on the page.
  // Contest winner 22 Dec 2026 (business/release/contest-guides-2026-12-22). Google, WhatsApp and web.dev facts read on their official pages, 22 Dec 2026.
  // The XpertForge Landing page package facts are read from packages.ts (landing.rows), never typed here, and no price is shown.
  {
    slug: 'landing-page-lead-generation', tag: 'Lead generation', art: 'leads', date: '2026-12-22', updated: '2026-12-31',
    h1: 'Landing Page Lead Generation in Malaysia: How to Get Enquiries',
    title: 'Landing Page Lead Generation in Malaysia: How to Get Enquiries',
    description: 'How a landing page turns visitors into enquiries in Malaysia: one goal, a short form or WhatsApp button, real proof, fast loading and tracking that counts leads.',
    card: 'One goal, one button, real proof and a fast page: how a landing page turns visitors into enquiries, and how to check that it does.',
    short: `A landing page gets leads when it gives visitors one clear reason to get in touch and one easy way to do it. Match the page to the ad or post that brought people there. Then offer a short form or a WhatsApp button, show real proof, make it load fast on phones and track every enquiry. Once you track enquiries, you can see which changes help.`,
    sections: [
      { id: 'what-is-lead-generation', h: 'What is landing page lead generation?', html: `<p>A lead is a person who has shown interest and given you a way to reply, such as a phone number, an email or a WhatsApp message. Landing page lead generation means building one page whose job is to collect those enquiries.</p>
<p>The visitor usually arrives from an ad, a social media post, an email or a QR code. The page then has one task: turn that visit into an enquiry.</p>
<p>New to landing pages? Our guide to <a href="/blog/landing-page-examples-malaysia/">landing page examples from Malaysia</a> explains what a landing page is and shows four real ones.</p>` },
      { id: 'one-goal', h: 'Why should a landing page have one goal?', html: `<p>Google advises: "Make it quick and easy for customers to perform the action you want them to take—order your product, call your phone number, or submit an inquiry." It also says: "Don't make people hunt around for information they might need."</p>
<ul class="bcheck"><li><b>Pick one action,</b> such as a quote request, a booking or a WhatsApp chat.</li>
<li><b>Use the same button words</b> everywhere on the page.</li>
<li><b>Leave out what pulls people away,</b> such as a long menu or links to unrelated pages. Google warns against "cluttering your site with too many ads or pop-ups".</li>
<li><b>Put the important parts near the top.</b> Google suggests putting important information towards the top so visitors see it without scrolling.</li></ul>
<div class="btip"><b>Example</b>An example home cleaning company in Kuala Lumpur runs a page for move-out cleaning only. Every button says <b>Get a quote</b>, and the page does not link to its office cleaning service.</div>` },
      { id: 'clear-offer', h: 'How do you make the offer clear?', html: `<p>People should know in a few seconds what you offer, who it is for and what happens next.</p>
<ol><li><b>Match the ad.</b> Google recommends choosing a page that matches your ad and keywords. If the ad says "Aircon cleaning in Petaling Jaya", the headline should say the same.</li>
<li><b>Say what is included</b> in two or three short lines: the service, the area you cover and the usual time.</li>
<li><b>Mirror the call to action.</b> Google says your page "should also mirror the call-to-action in your ad text".</li>
<li><b>Say what happens after they send it,</b> for example "We reply on WhatsApp during working hours."</li></ol>` },
      { id: 'form-or-whatsapp', h: 'Should you use a form or a WhatsApp button?', html: `<p>Both work. Choose the one your team can answer fastest, or offer both.</p>
<div class="btable" tabindex="0" role="region" aria-label="Form or WhatsApp button compared"><table><thead><tr><th scope="col">What to compare</th><th scope="col">Short form</th><th scope="col">WhatsApp button</th></tr></thead><tbody>
<tr><th scope="row">Good for</th><td>Quotes that need details, such as area or property type</td><td>Quick questions and bookings</td></tr>
<tr><th scope="row">What you get</th><td>The same details from every lead, in one place</td><td>A chat you can answer straight away</td></tr>
<tr><th scope="row">Keep in mind</th><td>Every extra field is one more thing to fill in</td><td>Someone has to reply, and chats are harder to count without tracking</td></tr>
</tbody></table></div>
<h3>A short form</h3>
<p>Ask only for what you need to reply, such as <b>Name</b>, <b>Phone number</b> and <b>Area</b>. Label every field clearly. Our guide to <a href="/blog/website-design-for-service-businesses/#quote-form">website design for service businesses</a> shows two example quote forms.</p>
<h3>A WhatsApp button</h3>
<p>WhatsApp explains that a click to chat link opens a chat with you without the visitor saving your number. The link looks like this, with your full number in international format:</p>
<p><code>https://wa.me/60XXXXXXXXX</code></p>
<p>WhatsApp says to "omit any zeroes, brackets, or dashes" in the number. For a Malaysian number, that usually means 60 followed by your number without its first 0. You can also add a message that appears in the chat for the visitor, for example:</p>
<p><code>https://wa.me/60XXXXXXXXX?text=Hi%2C%20I%20would%20like%20a%20quote</code></p>
<p>Our guide shows how to <a href="/blog/whatsapp-link-malaysia/">create a WhatsApp link</a>, with a free link maker.</p>
<div class="btip"><b>Tip</b>Use a different pre-filled message on each landing page, such as "Hi, I saw your move-out cleaning page". The visitor can change the message, so if you cannot tell which page they came from, mark the source as unknown.</div>` },
      { id: 'proof', h: 'What proof helps visitors trust you?', html: `<p>Google suggests adding "reviews that show real opinions from other customers". It also asks for useful, original information and a clear explanation of what you offer.</p>
<ul class="bcheck"><li><b>Real reviews,</b> with the customer's permission, or a link to your Google reviews.</li>
<li><b>Photos of your real work,</b> your team or your shop.</li>
<li><b>Plain facts,</b> such as the areas you cover, your opening hours and your business registration.</li>
<li><b>A real way to reach you,</b> such as a phone number and an address. Google recommends making it easy for people on phones to contact you.</li></ul>
<p>Use only real reviews and real results. Invented proof loses trust when customers notice.</p>` },
      { id: 'speed', h: 'How fast should a landing page load?', html: `<p>Many visitors use a phone. Google puts speed first in its tips for mobile websites.</p>
<p>Google's Core Web Vitals give clear targets for a good experience:</p>
<ul><li><b>Loading (LCP):</b> the main content should appear "within 2.5 seconds" of the page starting to load.</li>
<li><b>Response (INP):</b> 200 milliseconds or less after a tap.</li>
<li><b>Stability (CLS):</b> 0.1 or less, so buttons do not jump while the page loads.</li></ul>
<p>You can test a page with PageSpeed Insights, one of the Google tools that reports Core Web Vitals. Small images, few scripts and no pop-ups all help.</p>` },
      { id: 'tracking', h: 'How do you track leads from a landing page?', html: `<p>Without tracking, you cannot tell which ad, post or change brings enquiries. Google Ads conversion tracking lets you choose what you count as valuable, "like a purchase, sign-up, or phone call", and shows which keywords, ads and campaigns lead to it.</p>
<ol><li><b>Decide what counts as a lead:</b> a form sent, a WhatsApp message received or a call about your offer. Track WhatsApp and phone button taps separately, as signs of interest.</li>
<li><b>Measure form leads in Google Analytics.</b> Google says to "create or identify an event that measures the important user interaction and then mark the event as a key event". A successful form submission fits this well.</li>
<li><b>Use it in Google Ads.</b> In Google Analytics, open Advertising, then Conversion management, and <a href="https://support.google.com/google-ads/answer/10632359?hl=en" rel="noopener">choose the event or key event to use in Google Ads</a>. An ordinary event is then marked as a key event. Not every account has this screen yet.</li>
<li><b>Allow time.</b> Google says a new key event can take up to 24 hours to show in standard reports.</li>
<li><b>Count chats and calls yourself.</b> A website can record a tap on the button, not whether a message was sent or a call was answered. Count WhatsApp enquiries in your inbox and calls in your call log, and note how many turn into customers.</li></ol>
<div class="btip"><b>Tip</b>A WhatsApp button tap shows interest, but not every tap becomes a chat. Compare the taps in Google Analytics with the chats you really receive.</div>` },
      { id: 'get-help', h: 'When should you get a landing page built for you?', html: `<p>If you run ads for one offer and want a focused page set up properly, SEOXpert builds it with the XpertForge™ Landing page package: ${landingList}.</p>
<p>Still working out the ad budget? Read <a href="/blog/google-ads-price-malaysia/">what Google Ads cost in Malaysia</a> first.</p>
<p>If customers need to compare several services before they get in touch, a full website may suit you better. Compare both on our <a href="/packages/">XpertForge packages</a> page, or see <a href="/website-design/">website design in Malaysia</a>.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>The facts in this guide come from these official pages, checked between 22 and 26 December 2026. Pages and screens change from time to time, so follow what each page shows on the day.</p>
<ul><li><a href="https://support.google.com/google-ads/answer/6238826?hl=en" rel="noopener">Google Ads Help: optimise your ads and landing pages</a></li>
<li><a href="https://faq.whatsapp.com/5913398998672934" rel="noopener">WhatsApp Help Center: How to use click to chat</a></li>
<li><a href="https://web.dev/articles/vitals" rel="noopener">web.dev (Google): Web Vitals</a></li>
<li><a href="https://support.google.com/analytics/answer/13128484?hl=en" rel="noopener">Google Analytics Help: Mark events as key events</a></li>
<li><a href="https://support.google.com/google-ads/answer/1722022?hl=en" rel="noopener">Google Ads Help: About conversion measurement</a></li>
<li><a href="https://support.google.com/google-ads/answer/10632359?hl=en" rel="noopener">Google Ads Help: Create Google Ads conversions based on Google Analytics key events</a></li></ul>` },
    ],
    faqs: [
      { q: 'How does a landing page generate leads?', a: 'It gives visitors from an ad or post one clear offer and one easy way to get in touch, such as a short form or a WhatsApp button. Every enquiry becomes a lead your team can answer.' },
      { q: 'Is a WhatsApp button or a form better for leads?', a: 'It depends on your business. A form collects the same details from everyone, while a WhatsApp button suits quick questions and bookings. Offer both if your team can answer both.' },
      { q: 'How many fields should a lead form have?', a: 'Ask only for what you need to reply, often a name, a phone number and one detail such as your area. Label every field clearly.' },
      { q: 'Do I need Google Ads for a landing page?', a: 'No. You can share the page in a social media post, an email or a QR code on a flyer. Google Ads is one way to bring visitors to it.' },
      { q: 'How do I know if my landing page is working?', a: 'Count successful forms, WhatsApp enquiries and calls about your offer, and compare them with how many visitors reached the page. Keep button taps separate.' },
      { q: 'Can a landing page rank on Google?', a: 'It can appear in Google results, but a single page focused on one offer usually has less content than a full website. Nobody can promise a ranking.' },
    ],
    cta: { pill: 'XpertForge', title: 'One focused page for your next campaign', href: '/packages/', label: 'See the Landing page package' },
    related: ['landing-page-examples-malaysia', 'google-business-profile-malaysia', 'choose-web-design-company-malaysia'],
  },
  // Keyword research (Google Malaysia, English, 12-month average, monthly searches / difficulty, checked 19 Dec 2026):
  // google keyword research planner 1,300 / 12. No numbers are shown on the page.
  // This guide owns the Keyword Planner tool itself; keyword-research-seo-malaysia owns the general method. Link between them, never compete.
  // Keyword Planner facts read on Google Ads Help (7337243, 6325025, 3022575), 22 Dec 2026. Do not say it shows "ranges" or is "free" until an official Google page says so.
  // XpertForesight facts come from the live /seo-tools/ page. No XpertForesight prices here on purpose.
  {
    slug: 'google-keyword-planner-malaysia', tag: 'Keyword Planner', art: 'planner', date: '2026-12-22',
    h1: 'How to Use Google Keyword Planner for Keyword Research in Malaysia',
    title: 'Google Keyword Research Planner: How to Use It in Malaysia',
    description: 'How to use the Google keyword research planner in Malaysia: set up access, pick a location and language, read monthly searches and competition, and know its limits.',
    card: 'Set up Google Keyword Planner for Malaysia, read its numbers the right way, and know what it was built for before you plan your pages.',
    short: `Google Keyword Planner, which many people search for as the Google keyword research planner, is Google's keyword research tool inside Google Ads. To use it, finish setting up a Google Ads account, including billing details and a first campaign. Then search for ideas with Malaysia as the location, and read the average monthly searches and competition for each keyword. It was built to plan Search ads, so its competition column is about advertisers, not about how hard it is to rank on Google.`,
    sections: [
      { id: 'what-is-keyword-planner', h: 'What is Google Keyword Planner?', html: `<p>Google Keyword Planner is a tool inside Google Ads. Google says it "helps you research keywords for your Search campaigns". If you searched for "Google keyword research planner", this is the tool you are looking for: Google calls it Keyword Planner.</p>
<p>It does four main jobs:</p>
<ul class="bcheck"><li><b>Finds keyword ideas</b> from words or a website you enter.</li>
<li><b>Shows estimated monthly searches</b> for each keyword.</li>
<li><b>Shows what advertisers pay</b> to appear at the top of the page for a keyword.</li>
<li><b>Forecasts clicks and costs</b> for a keyword plan, based on a budget.</li></ul>
<p>This guide is about the tool itself. For the whole method of choosing keywords for your website, read our <a href="/blog/keyword-research-seo-malaysia/">step by step keyword research guide for Malaysia</a>.</p>` },
      { id: 'how-to-access', h: 'How do you get access to Keyword Planner?', html: `<p>You need a Google Ads account. Google's help page says: "You must complete your account setup by entering your billing information to access basic features like 'Get ideas for new keywords'."</p>
<p>Google's <a href="https://business.google.com/en-all/ad-tools/keyword-planner/" rel="noopener">Keyword Planner page</a> adds: "To access Keyword Planner, you first need to complete your Google Ads Account setup and create a campaign."</p>
<ol><li>Sign in to Google Ads with your Google account.</li>
<li>Finish the account setup, including your billing information and a first campaign.</li>
<li>If your account uses Smart Mode, switch it to Expert Mode, as Google asks.</li>
<li>Open the <b>Tools</b> menu and select <b>Keyword Planner</b>.</li></ol>
<div class="btip"><b>Tip</b>Saving keyword ideas to a plan in Keyword Planner does not add them to your campaign. To add ideas to a campaign, choose <b>Add to account</b>, pick the ad group and match type, then select <b>Add</b>.</div>` },
      { id: 'find-keyword-ideas', h: 'How do you find keyword ideas for a business in Malaysia?', html: `<p>When you open Keyword Planner, choose <b>Discover new keywords</b>. Google gives you two ways to start:</p>
<ul><li><b>Start with keywords:</b> type words for your products or services, separated by a comma and a space. You can also enter your own domain, and Google "will try to exclude keywords not related to what you offer".</li>
<li><b>Start with a website:</b> enter any website and Google looks for keywords related to its content.</li></ul>
<p>Google adds that entering a keyword and a website together can give you more ideas than a website alone.</p>
<p>Then set the targeting above the results:</p>
<ol><li><b>Location:</b> enter <b>Malaysia</b>. You can also enter a region or a city, such as Kuala Lumpur.</li>
<li><b>Language:</b> choose <b>English</b>. If your customers also search in Malay, run a second search with <b>Malay</b> to see Malay keyword ideas. Google notes that the monthly searches count searches for a term regardless of language.</li>
<li><b>Network:</b> choose <b>Google</b> for Google Search only.</li>
<li><b>Date range:</b> the monthly average uses 12 months by default. Change the date range to see a festive season, such as the weeks before Hari Raya.</li></ol>
<div class="btip"><b>Example</b>An example aircon service in Petaling Jaya types "aircon service, aircon cleaning" and its own website, sets the location to Malaysia and the language to English, and selects <b>Get results</b>.</div>` },
      { id: 'read-the-numbers', h: 'How do you read the numbers in Keyword Planner?', html: `<p>Each keyword idea comes with a few columns. This is what Google says each one means.</p>
<div class="btable" tabindex="0" role="region" aria-label="Keyword Planner columns and what they mean"><table><thead><tr><th scope="col">Column</th><th scope="col">What Google says it means</th><th scope="col">How to use it</th></tr></thead><tbody>
<tr><th scope="row">Avg. monthly searches</th><td>How often people searched for the keyword and its close variants, for your location, network and date range. By default, an average over 12 months.</td><td>Compare keywords with each other. Treat it as an estimate, not an exact count.</td></tr>
<tr><th scope="row">Competition</th><td>"The number of advertisers that showed on each keyword relative to all keywords across Google", shown as low, medium or high.</td><td>Tells you how busy the ads are. It does not tell you how hard it is to rank in the normal results.</td></tr>
<tr><th scope="row">Top of page bid (low range)</th><td>About the 20th percentile of what advertisers have paid to show at the top of the page.</td><td>A rough guide to the lower end of ad cost.</td></tr>
<tr><th scope="row">Top of page bid (high range)</th><td>About the 80th percentile of the same bids.</td><td>The higher end of what advertisers pay.</td></tr>
</tbody></table></div>
<p>Google also notes that the search numbers are rounded, so totals for several locations may not add up. It says searches go up and down with "seasonality, current events, and a number of other factors".</p>
<p>In our view, a high bid often means advertisers find the search valuable. A keyword with buyers behind it can be worth a page on your website, even if the number of searches is small.</p>` },
      { id: 'limits', h: 'What are the limits of Keyword Planner?', html: `<p>Keyword Planner is a strong tool, and Google's own data is behind it. It was built to plan ads, so a few things are worth knowing before you use it for SEO.</p>
<ul><li><b>It is built for ads.</b> Google describes it as a tool for Search campaigns. The competition column and the bids are about advertisers.</li>
<li><b>It has no SEO difficulty score.</b> Google lists its columns, and none of them estimates how hard it is to reach the top of the normal Google results.</li>
<li><b>Some keywords do not show.</b> Google says keywords "with very low search volumes, or keywords that are considered sensitive aren't discoverable or forecastable". Its help page adds that its policies "often prevent results for keywords in sensitive categories like health or finance". That matters for clinics, insurance agents and money lenders.</li>
<li><b>Similar searches are grouped.</b> The monthly average includes close variants, and you see the same figure whichever match type you choose.</li>
<li><b>Forecasts are short term.</b> Google refreshes forecasts daily, based on the last 7 to 10 days, adjusted for seasonality.</li>
<li><b>It does not list who ranks.</b> Its columns do not show which websites rank or what questions Google shows, so search the keyword on Google to see that.</li></ul>
<div class="btip"><b>Tip</b>To get ideas from your whole website, not only the page you entered, Google says to add and verify your site. After that, it can take up to a month to see those ideas.</div>` },
      { id: 'seo-plan', h: 'How do you turn Keyword Planner results into pages?', html: `<ol><li><b>Save the useful ideas.</b> Tick the keywords that match what you sell and add them to <b>Saved keywords</b>.</li>
<li><b>Keep a copy.</b> Keyword Planner lets you download your forecast. You can also upload a list of keywords as a CSV file with one column titled "Keyword".</li>
<li><b>Search each main keyword on Google.</b> Look at what page 1 shows: guides, shops or service pages. Build the kind of page Google already shows.</li>
<li><b>Give each page one main keyword.</b> Put close variations on the same page, not on separate pages.</li>
<li><b>Check the results in Search Console.</b> Once your pages are live, Google Search Console shows the searches your website really appears for.</li></ol>
<p>Our <a href="/blog/keyword-research-seo-malaysia/">keyword research guide</a> walks through search intent, local words and grouping keywords in more detail.</p>` },
      { id: 'xpertforesight', h: 'When does an SEO research tool help more?', html: `<p>Keyword Planner is often enough to find ideas and see how popular they are. An SEO research tool helps when you also want to know how hard each keyword is to rank for, and who is already on page 1.</p>
<p><a href="/seo-tools/">XpertForesight™</a> is our own SEO research tool. This is how the two compare:</p>
<div class="btable" tabindex="0" role="region" aria-label="Google Keyword Planner and XpertForesight compared"><table><thead><tr><th scope="col">You want to see</th><th scope="col">Google Keyword Planner</th><th scope="col">XpertForesight</th></tr></thead><tbody>
<tr><th scope="row">Keyword ideas from a word or a website</th><td>Yes</td><td>Yes, up to 100 ideas per search, from a word</td></tr>
<tr><th scope="row">Monthly searches and trends</th><td>Yes</td><td>Yes, with a 12-month trend</td></tr>
<tr><th scope="row">Ad bids and ad forecasts</th><td>Yes, with forecasts for your budget</td><td>Cost per click</td></tr>
<tr><th scope="row">Ranking difficulty</th><td>No</td><td>Yes, from 0 to 100</td></tr>
<tr><th scope="row">Who is on page 1, and People also ask</th><td>No</td><td>Yes</td></tr>
<tr><th scope="row">Keywords a competitor ranks for</th><td>No</td><td>Yes, with Keyword gap</td></tr>
<tr><th scope="row">A weekly site audit and an SEO plan</th><td>No</td><td>Yes, with XpertBlueprint</td></tr>
<tr><th scope="row">What you need to start</th><td>A Google Ads account with billing details and a campaign</td><td>A paid trial or plan</td></tr>
</tbody></table></div>
<p>The Keyword Planner column follows what Google's help pages list for the tool. You can use both tools together: Keyword Planner for ideas and ad costs, and an SEO research tool to choose what to rank for. XpertForesight covers Malaysia and 11 more countries, in English, and in Malay for Malaysia.</p>
<p>Rather have it done for you? See <a href="/website-design/">XpertForge website design</a>, and <a href="/seo-services-malaysia/">XpertRank SEO</a> for websites and landing pages we build.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>The facts about Keyword Planner come from Google's own help pages, and the XpertForesight facts come from our <a href="/seo-tools/">SEO tools page</a>, all checked on 22 December 2026. Screens and menus change from time to time, so follow what Google shows on the day.</p>
<ul><li><a href="https://support.google.com/google-ads/answer/7337243?hl=en" rel="noopener">Google Ads Help: Use Keyword Planner</a> and Google's <a href="https://business.google.com/en-all/ad-tools/keyword-planner/" rel="noopener">Keyword Planner page</a></li>
<li><a href="https://support.google.com/google-ads/answer/6325025?hl=en" rel="noopener">Google Ads Help: Refine your new keywords in Keyword Planner</a></li>
<li><a href="https://support.google.com/google-ads/answer/3022575?hl=en" rel="noopener">Google Ads Help: About Keyword Planner forecasts</a></li></ul>` },
    ],
    faqs: [
      { q: 'Is Google Keyword Planner still available?', a: 'Yes. It is inside Google Ads, under the Tools menu. Google says you need to finish your account setup, including billing information and a campaign, to use it.' },
      { q: 'Do I need a campaign to use Keyword Planner?', a: 'Google says you first need to complete your Google Ads account setup and create a campaign. Once you have access, you can save keyword ideas to a plan without adding them to your campaign.' },
      { q: 'Does Keyword Planner show searches for Malaysia?', a: 'Yes. Enter Malaysia as the location, or a region or city inside it, and the monthly searches follow that location.' },
      { q: 'What does competition mean in Keyword Planner?', a: 'It is about ads. Google defines it as the number of advertisers that showed on a keyword compared with all keywords on Google, shown as low, medium or high. It does not measure how hard it is to rank in the normal results.' },
      { q: 'Why does Keyword Planner show no results for my keyword?', a: 'Google says keywords with very low search volumes, or keywords in sensitive categories such as health or finance, may not be shown. Try a broader word or a related service.' },
      { q: 'Is Keyword Planner good for SEO?', a: 'It is a useful start for ideas and search numbers from Google itself. Search the keyword on Google to see which pages rank. For an estimated SEO difficulty score, use an SEO research tool.' },
    ],
    cta: { pill: 'XpertForesight', title: 'Difficulty, page 1 and keyword gaps in one tool', href: '/seo-tools/', label: 'See XpertForesight' },
    related: ['keyword-research-seo-malaysia', 'seo-competitor-analysis', 'local-seo-malaysia'],
  },
  // Keyword research (Google Malaysia, English, 12-month average, monthly searches / difficulty, checked 16 Dec 2026): example of landing page 480 / 16,
  // landing page examples 390 / 44, what is landing page 260 / 50, landing page malaysia 50 / 30, landing page or website 40 / 10. No numbers are shown on the page.
  // Plan: business/release/guides-week52-contest-2026-12-16/research-outline.md. Example pages and Google help pages read on their official pages, 16 Dec 2026.
  // Since 16 Dec 2026 (#82) we sell the XpertForge Landing page package: mention it once, in the last section only, with its facts from packages.ts (no price typed here).
  // Describe the four example pages neutrally; no claims about their ads, sales or results.
  {
    slug: 'landing-page-examples-malaysia', tag: 'Landing pages', art: 'examples', date: '2026-12-21', updated: '2026-12-27',
    h1: '4 Landing Page Examples from Malaysia and When to Use Each',
    title: '4 Landing Page Examples from Malaysia and When to Use Each',
    description: 'See four landing page examples from Malaysia, including a gym trial and a car booking. Learn when one page is enough and when to plan a full website.',
    card: 'Four Malaysian landing pages, from a gym trial to a car booking, show what one focused page does well and when a full website suits your business better.',
    short: `A landing page is the first page someone visits on your website, such as the page they reach after clicking your ad. For a campaign, focus your landing page on one action, such as requesting a trial or making a booking, and consider a full business website when customers need to explore several services before deciding.`,
    sections: [
      { id: 'what-is-a-landing-page', h: 'What is a landing page?', html: `<p>Google Ads Help defines a landing page as "The webpage where people end up after they click your ad. This is usually the same as your ad's final URL." (<a href="https://support.google.com/google-ads/answer/14086?hl=en" rel="noopener">Google Ads Help: landing page</a>).</p>
<p>In Google Analytics, a landing page is the first page a visitor lands on, which can be your homepage. For a campaign, it helps to build that page around one offer and one action.</p>
<div class="btip"><b>Example</b>A parent in Kuala Lumpur sees an online ad for a school open day, taps it and arrives straight at the page to book a visit. There is no need to hunt through the school's menu to find it.</div>` },
      { id: 'four-examples', h: 'What are four examples of landing pages in Malaysia?', html: `<p>We checked these four pages on 16 December 2026. Each example explains the offer, the visitor's next step and one lesson for your business.</p>
<h3>Example 1: Celebrity Fitness Malaysia, a free trial</h3>
<p>The <a href="https://www.celebrityfitness.com/my/en/Free-Trial" rel="noopener">Celebrity Fitness Malaysia free trial page</a> invites visitors to "GET A FREE FITNESS ASSESSMENT" and offers a 3-day trial pass.</p>
<p><b>What the visitor does:</b> fills in a form. Two of the fields are <b>Preferred Club</b> and <b>Contact Hours</b>, with the choices Morning, Afternoon and Evening.</p>
<p><b>Lesson:</b> ask for the details your team needs to handle the enquiry. Ask which club the visitor prefers and when your team should call.</p>
<div class="btip"><b>Example</b>A small fitness studio in Petaling Jaya could offer a trial class on one page. Its form might ask which class time suits the visitor and when to call back.</div>
<h3>Example 2: The International School of Kuala Lumpur, a campus visit</h3>
<p>The <a href="https://www.iskl.edu.my/school-life-campus/visit-our-campus" rel="noopener">ISKL campus visit page</a> tells families "You have two options": an in-person campus tour or a live virtual tour.</p>
<p><b>What the visitor does:</b> chooses a tour and uses its <b>Visit our campus</b> button to request a visit. The Admissions team then gets in touch to arrange the tour.</p>
<p><b>Lesson:</b> explain the choices before asking people to register, and say what happens next. Tell visitors which tour they are requesting and who will contact them.</p>
<div class="btip"><b>Example</b>A tuition centre in Selangor could offer a centre visit or a short video call, each with its own button. A line under each button says the centre will call to confirm a time.</div>
<h3>Example 3: Time Internet, a coverage check</h3>
<p>The <a href="https://www.time.com.my/check-coverage/" rel="noopener">Time Internet coverage check page</a> opens with the question "Have We Got You Covered?"</p>
<p><b>What the visitor does:</b> types an address into the <b>Enter Location</b> field. The page shows whether service is available, or offers a Wish List if it is not.</p>
<p><b>Lesson:</b> answer the customer's first question before you ask them to buy, and give people you cannot serve yet a next step.</p>
<div class="btip"><b>Example</b>A grocery delivery company in Selangor could let visitors type their area to see whether it delivers there. People outside the area could leave their details to hear when that changes.</div>
<h3>Example 4: Perodua, an online car booking</h3>
<p>The <a href="https://www.perodua.com.my/online-booking" rel="noopener">Perodua Online Car Booking page</a> lets buyers start a car booking online.</p>
<p><b>What the visitor does:</b> the first step asks for <b>Driving Location</b>, <b>Purchase Type</b> (Cash Purchase or Hire Purchase) and <b>Category</b> (Own/Individual or Company). The visitor then selects <b>Next</b>.</p>
<p>A progress bar shows all five steps: Purchase Details, Model Selection, Add Ons, Booking and Completed.</p>
<p><b>Lesson:</b> split a longer process into short steps and show where the visitor is. The W3C forms tutorial gives the same general advice for longer forms.</p>
<div class="btip"><b>Example</b>A car servicing workshop in Kuala Lumpur could ask for the service type on the first step and contact details on the second, with a simple "Step 1 of 2" label at the top.</div>` },
      { id: 'landing-page-vs-homepage', h: 'How is a landing page different from a homepage?', html: `<p>Use your homepage to introduce your business, what you offer and how to reach you. For a campaign landing page, focus on one offer and one action.</p>
<p>Your homepage counts as a landing page in Google Analytics when it is the first page someone visits. You can also create separate pages for particular offers.</p>
<div class="btip"><b>Example</b>A gym homepage introduces its clubs, classes and opening hours. Its trial page gives visitors one direct way to request a session.</div>` },
      { id: 'what-to-include', h: 'What should a landing page include?', html: `<p>Keep each part short. Use this checklist to decide what your page needs.</p>
<ul class="bcheck"><li><b>A headline that names the offer.</b> If people arrive from an ad, Google says: "Make sure your landing page matches your ad and keywords".</li>
<li><b>Who it is for</b> and what they get, in two or three short lines.</li>
<li><b>A picture of the product, place or service,</b> so visitors can see what they are getting.</li>
<li><b>The details people need before deciding,</b> such as areas covered, times or what is included.</li>
<li><b>One clear button.</b> Google says the page "should also mirror the call-to-action in your ad text".</li>
<li><b>A short form with a clear label on every field,</b> if you need a form. Split a longer form into steps and show progress.</li>
<li><b>An easy way to get in touch.</b> Google advises: "Make it easy to contact you".</li>
<li><b>A layout that works on phones.</b> Google also says: "Make sure your website is mobile-friendly".</li>
<li><b>A line that says what happens after someone sends the form.</b></li></ul>
<p>Clear button words say what happens next, for example <b>Request a quote</b>, <b>Book a visit</b> or <b>Check availability</b>.</p>
<p>Sources: <a href="https://support.google.com/google-ads/answer/6238826?hl=en" rel="noopener">Google Ads Help on landing pages</a> and the <a href="https://www.w3.org/WAI/tutorials/forms/" rel="noopener">W3C forms tutorial</a>.</p>` },
      { id: 'plan-your-page', h: 'How do you plan a landing page for your business?', html: `<p>The simplest way to plan one is to walk through it as your customer would.</p>
<ol><li><b>Choose one goal.</b> Decide the single action you want, such as a quote request or a booking.</li>
<li><b>Write the headline.</b> Name the service and the place in plain words.</li>
<li><b>Explain the service.</b> Say what is included and which areas you cover.</li>
<li><b>Choose the button.</b> Use words that match the goal.</li>
<li><b>Choose the fields.</b> Ask only for what you need to reply, and label each field clearly.</li>
<li><b>Say what happens next.</b> Tell people who will contact them and how.</li>
<li><b>Check it on a phone.</b> Make sure the offer, the form and the button are easy to find and use.</li></ol>
<div class="btip"><b>Example</b>A home cleaning company in Kuala Lumpur could use the headline "Home cleaning in Kuala Lumpur" and a <b>Request a quote</b> button. Its form could ask for <b>Name</b>, <b>Phone number</b>, <b>Area</b> and <b>Property type</b>, then show "Our team will contact you about your quote."</div>` },
      { id: 'landing-page-or-website', h: 'Do you need a landing page or a full website?', html: `<p>There are three good choices. The right one depends on what customers need to know before they get in touch.</p>
<ul><li><b>One focused page:</b> suits a single promotion with one clear action, such as a trial, an event or a seasonal offer.</li>
<li><b>A full website:</b> suits customers who want to explore several services, compare details and learn about your company before they decide.</li>
<li><b>Both:</b> a business website for everything you do, plus separate pages for particular offers.</li></ul>
<p>You can use the same approach on your own website: keep your main pages for general information, and add a focused page for each offer that needs one.</p>
<div class="btip"><b>Example</b>A bakery in Petaling Jaya has a website with its menu, story and location. For festive cookie orders, it adds one page with the order form and collection dates.</div>
<p>If you decide on a full website, our guide on <a href="/blog/choose-web-design-company-malaysia/">how to choose a web design company in Malaysia</a> lists what to check and what to ask. To plan the pages first, see our <a href="/blog/company-website-malaysia/">company website examples and page list</a>.</p>` },
      { id: 'check-first-pages', h: 'How can you check which pages visitors reach first?', html: `<p>These steps are for readers who already use Google Analytics on their website.</p>
<ol><li>Open Google Analytics.</li>
<li>From the left menu, select <b>Reports</b>.</li>
<li>Click <b>Engagement</b>, then <b>Landing page</b>.</li>
<li>Find your page address in the list and look at its <b>Sessions</b> and <b>key events</b>.</li></ol>
<p>The report shows the first page a visitor lands on. If you cannot find it, Google says it "may have been removed or isn't in your default view", and Editors (and above) can add it back to the left navigation (<a href="https://support.google.com/analytics/answer/12931766?hl=en" rel="noopener">Google Analytics Help: Landing page report</a>).</p>
<p>Check what your key events measure before you use them to judge enquiries or bookings.</p>` },
      { id: 'website-designer', h: 'When should you ask a website designer for help?', html: `<p>If one focused page is enough, SEOXpert builds it with the XpertForge™ Landing page package: 1 page, setup, Google Ads setup and 7 days of fixes. If customers need to compare several services or learn about your business before getting in touch, a full website may make sense.</p>
<p>Compare both on our <a href="/packages/">XpertForge packages</a> page, or see our <a href="/website-design/">website design in Malaysia</a> page for what a complete website can include.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>The facts in this guide come from these official pages, checked on 16 December 2026. Pages and screens change from time to time, so follow what each page shows on the day.</p>
<ul><li><a href="https://support.google.com/google-ads/answer/14086?hl=en" rel="noopener">Google Ads Help: landing page definition</a> and <a href="https://support.google.com/google-ads/answer/6238826?hl=en" rel="noopener">Google Ads Help: landing page advice</a></li>
<li><a href="https://support.google.com/analytics/answer/12931766?hl=en" rel="noopener">Google Analytics Help: Landing page report</a></li>
<li><a href="https://www.w3.org/WAI/tutorials/forms/" rel="noopener">W3C: Forms tutorial</a> and <a href="https://www.w3.org/WAI/tutorials/forms/multi-page/" rel="noopener">W3C: Multi-page forms</a></li>
<li>The four example pages: <a href="https://www.celebrityfitness.com/my/en/Free-Trial" rel="noopener">Celebrity Fitness Malaysia free trial</a>, <a href="https://www.iskl.edu.my/school-life-campus/visit-our-campus" rel="noopener">ISKL: visit our campus</a>, <a href="https://www.time.com.my/check-coverage/" rel="noopener">Time Internet: check coverage</a> and <a href="https://www.perodua.com.my/online-booking" rel="noopener">Perodua: online car booking</a></li></ul>` },
    ],
    faqs: [
      { q: 'What is an example of a landing page?', a: 'A gym free trial page that explains the offer and lets visitors request a session is one example. A car booking page that takes buyers through a few clear steps is another.' },
      { q: 'Can my homepage be a landing page?', a: 'Yes. Any page is a landing page when it is the first page someone visits, and that includes your homepage.' },
      { q: 'Does a landing page need a form?', a: 'No. The main action could be a phone call, a WhatsApp message, a booking link or a purchase, whichever suits your business.' },
      { q: 'Can a website have more than one landing page?', a: 'Yes. A business can make separate pages for different offers or audiences, each with its own goal.' },
      { q: 'Can I use a landing page without running ads?', a: 'Yes. Try sharing the page through an email, a social media post or a QR code on a flyer.' },
      { q: 'What is a microsite, and do you need one?', a: 'A microsite is a small website of a few pages for one campaign, product or event, often with its own address and its own look. Most small businesses do not need one: a landing page on your main website does the same job, and there is no second website to look after. Think about one when a campaign needs several pages of its own, such as a yearly event with a programme, speakers and tickets.' },
    ],
    cta: { pill: 'XpertForge', title: 'When one page is not enough, plan your website', href: '/website-design/', label: 'Website design in Malaysia' },
    related: ['landing-page-lead-generation', 'choose-web-design-company-malaysia', 'google-business-profile-malaysia'],
  },
  {
    // Keyword research (Google Malaysia, English, 12-month average, monthly searches / difficulty, checked 13 Dec 2026): website hacked 390 / 18,
    // website hacked malaysia 0 / 12, website security check online 110 / 22 (owned later by /website-security/). No numbers are shown on the page.
    // Plan: business/release/guides-week51-2026-12-13/research-outline.md. Google, Cyber999, MyCERT and JPDP facts read on their official pages, 13-14 Dec 2026.
    // Never name a hosting company or registrar. Never promise we can recover every site. Calm words only ("changed without your OK", "broken into"), no attack how-tos.
    slug: 'website-hacked-what-to-do-malaysia', tag: 'Hacked website', art: 'hacked', date: '2026-12-14',
    h1: 'Website Hacked? What to Do First in Malaysia',
    title: 'Website Hacked? What to Do First in Malaysia',
    description: 'If your website was changed without your OK, start here. Find out what to tell your host, where to report it in Malaysia and when to ask Google for a review.',
    card: 'What to do first when your website is changed without your OK: protect visitors, brief your host, report it and ask Google for a review if Search Console lists an issue.',
    short: `Ask your hosting provider to take the site offline or block public access, and to keep the logs before anything is cleaned. Then write down what you saw, where and when, and tell the person responsible for personal data if anyone's personal information may be involved.`,
    sections: [
      { id: 'protect-visitors', h: 'What should you do first to protect visitors?', html: `<p>Contact your host now. Ask them to take the site offline or block public access while they find out what was changed.</p>
<p>Ask them to keep the server logs and the changed files before anyone cleans or restores the site. If you report the incident to MyCERT by email, it asks for log files and the time of the incident, if available (<a href="https://mycert.org.my/portal/full?id=9eb77829-7dd4-4180-814f-de3a539b7a01" rel="noopener">MyCERT reporting channel</a>).</p>
<p>Tell your host what you saw and where, with a screenshot if you have one. Say when you first noticed the problem, and say so if you do not know when it started.</p>
<div class="btip"><b>Example message to your host</b>"Our website yourbusiness.com.my was changed without our OK: we first noticed a strange download link on our contact page at 9.40am on 14 December 2026, and we do not know when it started. Please block public access, keep all logs and changed files, and tell us what you find."</div>` },
      { id: 'google-check', h: 'How can you check what Google has seen?', html: `<p>If your site is in Google Search Console, open Google's <a href="https://support.google.com/webmasters/answer/9044101?hl=en" rel="noopener">Security issues help page</a> and select <b>Open the Security issues report</b>. Choose your website in the <b>property selector</b> at the far left of the header, then expand each issue to read its description and the example web addresses Google lists.</p>
<p>Google may list an issue with no example web addresses. Google says this does not mean that no pages are affected, so ask your host to check the whole site.</p>
<p>Not a verified owner in Search Console? Google suggests its <a href="https://transparencyreport.google.com/safe-browsing/search?hl=en" rel="noopener">Safe Browsing transparency report</a>: enter your website address there (<a href="https://support.google.com/webmasters/answer/6347750" rel="noopener">Google's help on security warnings</a>).</p>` },
      { id: 'host-checks', h: 'What should you ask your host before the site reopens?', html: `<p>Google says fixing just some pages will not earn a partial return to search results (<a href="https://support.google.com/webmasters/answer/9044101?hl=en" rel="noopener">Google Search Console Help</a>). Ask your host these questions, and keep the answers in writing:</p>
<ol><li><b>Which pages and files were changed?</b> Ask for a list, including pages you never made.</li>
<li><b>Are there any unfamiliar admin users or accounts?</b> Ask your host to check them, note their names and remove the ones confirmed as not yours.</li>
<li><b>Is there a clean backup from before the change?</b> Ask how they know it is clean.</li>
<li><b>How was the site broken into, and is that gap now closed?</b></li>
<li><b>Have unauthorised accounts been removed and the relevant passwords changed?</b> Ask your host to confirm both before the site reopens, for example for your hosting account, website login and email.</li>
<li><b>What was repaired and tested?</b> You need this for your Google review request.</li></ol>
<p>If your host cannot help, Google suggests finding a reliable professional who can clean and fix the site thoroughly (<a href="https://support.google.com/webmasters/answer/6347750" rel="noopener">Google's help on security warnings</a>).</p>` },
      { id: 'report-malaysia', h: 'Where can you report a website incident in Malaysia?', html: `<p>Report it to Cyber999. Run by CyberSecurity Malaysia, it is the national point of contact for reporting computer security incidents (<a href="https://www.cybersecurity.my/portal-main/services/cyber999-overview" rel="noopener">Cyber999 overview</a>).</p>
<ol><li>Open MyCERT's <a href="https://mycert.org.my/portal/full?id=9eb77829-7dd4-4180-814f-de3a539b7a01" rel="noopener">reporting channel page</a>.</li>
<li>Find the line <b>Click HERE to go to MyCERT Online Report Form</b> and select <b>HERE</b>.</li>
<li>Fill in your name, age group, email and phone number.</li>
<li>In <b>Incident Starts</b>, enter how many days ago it started (0 means today). If you only know when you first noticed it, say so in the description.</li>
<li>Choose the type under <b>Suspected Incident</b>.</li>
<li>In <b>Briefly describe your incident</b>, write what you saw, the exact web address and when you first noticed it.</li>
<li>Put any evidence, such as details from your host, in <b>If you have any data to provide</b>.</li>
<li>Answer <b>Disclose my contact information</b> and <b>From where you heard Cyber999 Service?</b>, then select <b>Send Form</b>.</li></ol>
<p>The same page also lists an email address and phone numbers. If you report by email, MyCERT asks for log files and the time of the incident, if available.</p>` },
      { id: 'customer-data', h: 'What if customer information may be affected?', html: `<p>Tell the person responsible for personal data if anyone's personal information may be involved. Under section 12B of Malaysia's Personal Data Protection Act 2010 (Act 709), notifying a personal data breach is mandatory in some cases (<a href="https://www.pdp.gov.my/ppdpv1/wp-content/uploads/2025/08/GP_DBN_ENG.pdf" rel="noopener">JPDP Data Breach Notification Guideline</a>).</p>
<ul><li><b>When to notify the Commissioner:</b> if the breach causes, or is likely to cause, significant harm, or involves more than 1,000 affected people.</li>
<li><b>If the data controller fails to notify the Commissioner:</b> on conviction, the data controller is liable to a fine of up to RM250,000, jail of up to 2 years, or both. The duty to notify is in section 12B(1) of the Act and the penalty in section 12B(3) (section 2.2 of the guideline).</li>
<li><b>How fast:</b> as soon as practicable, and no later than 72 hours "from the occurrence of the personal data breach" (section 6.1). If a system may have been broken into, the guideline's example says the 72 hours start as soon as the data controller confirms, during the inspection of the system, that it has indeed been compromised (section 6.2(iii)).</li>
<li><b>When to tell affected people:</b> when the breach causes, or is likely to cause, them significant harm. The number of people alone does not trigger this (sections 8 and 9).</li>
<li><b>How fast for affected people:</b> without unnecessary delay, and no later than 7 days after notifying the Commissioner.</li></ul>
<div class="btip"><b>Good to know</b>These are the main points. The full rules are in the JPDP Data Breach Notification Guideline linked above.</div>` },
      { id: 'google-review', h: 'When can you ask Google to review the site?', html: `<p>Once your host confirms the site is clean, ask them to lift the block and bring the site back online. Google needs to be able to reach your pages to check they are clean (<a href="https://web.dev/articles/request-a-review" rel="noopener">Google: request a review</a>).</p>
<p>If the Security issues report lists an issue, wait until every listed issue is fixed on every page. Then select <b>Request Review</b> in the report (<a href="https://support.google.com/webmasters/answer/9044101?hl=en" rel="noopener">Google Search Console Help</a>).</p>
<p>In your request, Google asks you to do three things:</p>
<ul class="bcheck"><li>Explain the exact problem on your site</li>
<li>Describe the steps you took to fix it</li>
<li>Show the result of those steps</li></ul>
<p>Google says most reviews can take several days or weeks.</p>` },
      // TODO after #85: link "XpertBastion™" to /website-security/
      { id: 'new-website', h: 'What should you ask if you rebuild the website?', html: `<p>If you decide to replace the site instead of repairing it, ask every company you talk to: who looks after security after launch, and what happens if something looks wrong?</p>
<p>Every site we build is protected by XpertBastion™: hardened code, private areas only your people can open, and your data kept out of reach. Standard on every build.</p>
<p>See <a href="/website-design/">website design in Malaysia</a>, and <a href="/website-maintenance/">XpertRank website maintenance</a>, which checks your site every few days and fixes what we find.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>The facts about Google, Cyber999, MyCERT and the PDPA come from these official pages, checked on 14 December 2026. Rules and screens change from time to time, so follow what the official page shows on the day.</p>
<ul><li><a href="https://support.google.com/webmasters/answer/9044101?hl=en" rel="noopener">Google Search Console Help: Security issues report</a> and <a href="https://support.google.com/webmasters/answer/10352053?hl=en" rel="noopener">Search Console navigation</a></li>
<li><a href="https://web.dev/articles/request-a-review" rel="noopener">Google: request a review</a></li>
<li><a href="https://support.google.com/webmasters/answer/6347750" rel="noopener">Google Search Console Help: security warnings</a> and the <a href="https://transparencyreport.google.com/safe-browsing/search?hl=en" rel="noopener">Google Safe Browsing transparency report</a></li>
<li><a href="https://www.cybersecurity.my/portal-main/services/cyber999-overview" rel="noopener">CyberSecurity Malaysia: Cyber999 overview</a>, the <a href="https://mycert.org.my/portal/full?id=9eb77829-7dd4-4180-814f-de3a539b7a01" rel="noopener">MyCERT reporting channel</a> and the <a href="https://mycert.org.my/portal/online-form?id=7a911418-9e84-4e48-84d3-aa8a4fe55f16" rel="noopener">MyCERT online report form</a></li>
<li><a href="https://www.pdp.gov.my/ppdpv1/wp-content/uploads/2025/08/GP_DBN_ENG.pdf" rel="noopener">Personal Data Protection Commissioner: Data Breach Notification Guideline</a></li></ul>` },
    ],
    faqs: [
      { q: 'What if Google lists an issue but shows no example web addresses?', a: 'The issue still needs checking. Google says an issue with no example URLs does not mean that no pages are affected, so ask your host to check the whole site.' },
      { q: 'Can I check for a Google warning without Search Console?', a: 'Yes. Open the Google Safe Browsing transparency report and enter your website address.' },
      { q: 'Why do some visitors see a warning when I do not?', a: 'Google says Safe Browsing shows warnings based on the browsing context, so not every visitor sees the same thing. Check the Security issues report in Search Console to be sure.' },
      { q: 'Is a Cyber999 report the same as telling the Personal Data Protection Commissioner?', a: 'No. Cyber999 helps you handle the security incident, while a data breach notice the PDPA requires goes to the Personal Data Protection Commissioner.' },
      { q: 'How long does a Google review take?', a: 'Google says most reviews can take several days or weeks. Only ask for one once every listed issue is fixed on every page and the clean site is back online.' },
    ],
    cta: { pill: 'XpertForge', title: 'Security engineered into every build', href: '/website-design/', label: 'Website design in Malaysia' },
    related: ['cloud-hosting-malaysia', 'choose-web-design-company-malaysia', 'register-domain-name-malaysia'],
  },
  {
    // Keyword research (Google Malaysia, English, 12-month average, monthly searches / difficulty, checked 13 Dec 2026): domain name malaysia 1,000 / 46,
    // buy domain name malaysia 480 / 38, register domain name malaysia 210 / 39. Do not add the three together. No numbers are shown on the page.
    // Plan: business/release/guides-week51-2026-12-13/research-outline.md. MYNIC facts read on mynic.my, 13-14 Dec 2026.
    // Never name a registrar or hosting company: point to MYNIC's Find Our Registrars list. The cloud-hosting guide keeps hosting choices; /website-development/ keeps the build enquiry.
    slug: 'register-domain-name-malaysia', tag: 'Domain names', art: 'domain', date: '2026-12-14', updated: '2026-12-31',
    h1: 'How to Choose and Register a Domain Name in Malaysia',
    title: 'How to Choose and Register a Domain Name in Malaysia',
    description: 'Choose between .my and .com.my, check availability with MYNIC and see which documents and renewal details to check before registering your business domain.',
    card: 'Pick a name customers can spell, choose .my or .com.my, check it on MYNIC and register it through a MYNIC registrar.',
    short: `Pick a short name customers can spell, and choose .my or .com.my. Check it on MYNIC's Domain Search, then register it in your business's own name through a MYNIC registrar, after checking the documents and the renewal price.`,
    sections: [
      { id: 'choose-name', h: 'How do you choose a name customers can spell?', html: `<p>Pick a name people can hear once and type correctly. Short and plain usually works better than clever.</p>
<ul class="bcheck"><li>Use your business name, or a short form customers already use</li>
<li>Avoid words that sound the same but can be spelt in different ways</li>
<li>Avoid hyphens and numbers that are hard to say out loud</li></ul>
<div class="btip"><b>Example</b>A bakery owner says two shortlisted names out loud while a colleague types them. She picks the one the colleague typed correctly.</div>` },
      { id: 'my-or-com-my', h: 'Should your business choose .my or .com.my?', html: `<p>Both are Malaysian domain endings managed by MYNIC. The difference is who they are for (<a href="https://www.mynic.my/domains/buying-a-domain" rel="noopener">MYNIC: Buying a Domain</a>):</p>
<div class="btable" tabindex="0" role="region" aria-label="The .my and .com.my domain endings compared"><table><thead><tr><th scope="col">Ending</th><th scope="col">Who MYNIC says it is for</th><th scope="col">Example</th></tr></thead><tbody>
<tr><th scope="row">.my</th><td>All individuals, companies and organisations from any country</td><td>yourbusiness.my</td></tr>
<tr><th scope="row">.com.my</th><td>Commercial organisations and activities</td><td>yourbusiness.com.my</td></tr>
</tbody></table></div>
<p>Registering as a person rather than a company? Start with .my, because it is open to individuals.</p>` },
      { id: 'check-name', h: 'How do you check whether the name is free?', html: `<ol><li>Open MYNIC's <a href="https://mynic.my/domain-search" rel="noopener">Domain Search</a> page.</li>
<li>Type the name you want in the search box and select <b>SEARCH</b>.</li>
<li>If you have not decided on the ending yet, check both .my and .com.my.</li></ol>
<p>Registration works on a first-come, first-served basis. A free result does not hold the name for you, so register it soon once you have decided (<a href="https://www.mynic.my/managing-a-domain/my-domain-name-lifecycle-overview" rel="noopener">MYNIC domain lifecycle</a>).</p>` },
      { id: 'documents', h: 'Which documents should you prepare?', html: `<p>MYNIC lists the documents for each ending and each type of applicant on its <a href="https://www.mynic.my/domains/buying-a-domain" rel="noopener">Buying a Domain</a> page. For example:</p>
<ul><li><b>A Malaysian individual registering .my:</b> MyKad. The Buying a Domain page also lists a national ID or passport, so confirm with your registrar before relying on either.</li>
<li><b>A company registering .my:</b> a company business licence or certificate issued by its own country.</li>
<li><b>A company registering .com.my:</b> MYNIC lists company documents such as Borang 9 and, for a company that changed its name, Borang 13. Check which documents your registrar accepts.</li>
<li><b>A business registering .com.my, if registered under the Registration of Businesses Act 1956:</b> Borang D.</li>
<li><b>A business in Sabah or Sarawak registering .com.my:</b> MYNIC lists Borang B, under the Commercial License Ordinance 1948. In Sarawak, check which local registration document your registrar accepts.</li></ul>
<p>The full list for every type of applicant is under <b>Supporting documents</b> in <a href="https://mynic.my/resources/domains/faq" rel="noopener">MYNIC's FAQ</a>.</p>
<div class="btip"><b>Tip</b>Register the domain in your business's own name, with an email address the business will keep. Your business is then the registered holder and keeps using the name while it is renewed, even if staff or suppliers change.</div>` },
      { id: 'register', h: 'Where do you register, and what will you pay at renewal?', html: `<p>Registration goes through MYNIC's officially appointed registrars. On MYNIC's <a href="https://www.mynic.my/resources/domains/find-our-registrars" rel="noopener">Find Our Registrars</a> page, choose a registrar and select its <b>REGISTER</b> link.</p>
<p>Before you pay, check these on the registrar's own page:</p>
<ul class="bcheck"><li><b>The first payment</b> and how many years it covers. MYNIC allows from 1 year up to 10 years.</li>
<li><b>The renewal price.</b> It may differ from the first payment.</li>
<li><b>How you can pay.</b> MYNIC says payment channels depend on your registrar.</li></ul>` },
      { id: 'keep-records', h: 'What should you keep after registering?', html: `<p>Keep three things where the business can find them: the registrar's name and your login, the contact email on the domain, and the expiry date.</p>
<p>Renew before the expiry date. If you miss it, MYNIC's <a href="https://www.mynic.my/managing-a-domain/my-domain-name-lifecycle-overview" rel="noopener">domain lifecycle page</a> explains what happens next:</p>
<ol><li><b>Grace period, up to 45 days:</b> you can still pay to renew. The domain may stay active or be suspended, depending on your registrar.</li>
<li><b>Redemption, the next 30 days:</b> your website and email address stop working. You can still renew through your registrar, for a redemption fee plus a one-year renewal.</li>
<li><b>Pending Delete, 5 more days:</b> the domain can no longer be restored.</li>
<li><b>After that:</b> an eligible applicant can register it, first come, first served.</li></ol>` },
      { id: 'new-website', h: 'What comes next if the domain is for a new website?', html: `<p>First decide what a customer should be able to do on the site, such as call, book, buy or simply find you. The answer shapes every page.</p>
<p>Your domain and your hosting are separate services, so write down your domain's expiry date and check how your hosting plan is billed, as it may be included in another plan. Read <a href="/blog/cloud-hosting-malaysia/">how to choose hosting for your website</a>.</p>
<p>Want an address such as name@yourbusiness.my on the new domain? Read <a href="/blog/business-email-malaysia/">how email hosting works in Malaysia</a>.</p>
<p>Ready to plan the build? See <a href="/website-development/">XpertForge™ website development</a>.</p>
<p>If we build your website, you pay for the domain and it is registered in your business's name, so you keep using it for as long as you renew it. We guide you to register it yourself, or we can register it for you and transfer it to you.</p>
<p>MYNIC's <a href="https://www.mynic.my/my-registrant-agreement" rel="noopener">Registrant Agreement</a> says a registered domain gives you the right to use the name for a set period, as its domain name holder, rather than ownership.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>The facts about .my and .com.my domains come from MYNIC's own pages, checked on 14 December 2026. Rules and screens change from time to time, so follow what MYNIC and your registrar show on the day.</p>
<ul><li><a href="https://www.mynic.my/domains/buying-a-domain" rel="noopener">MYNIC: Buying a Domain</a> and <a href="https://mynic.my/resources/domains/faq" rel="noopener">FAQ: supporting documents</a></li>
<li><a href="https://mynic.my/domain-search" rel="noopener">MYNIC: Domain Search</a></li>
<li><a href="https://www.mynic.my/resources/domains/find-our-registrars" rel="noopener">MYNIC: Find Our Registrars</a></li>
<li><a href="https://www.mynic.my/managing-a-domain/my-domain-name-lifecycle-overview" rel="noopener">MYNIC: .my domain name lifecycle</a></li>
<li><a href="https://www.mynic.my/my-registrant-agreement" rel="noopener">MYNIC: Registrant Agreement</a></li></ul>` },
    ],
    faqs: [
      { q: 'Can an individual register a .my domain?', a: 'Yes, MYNIC opens .my to all individuals, companies and organisations from any country. A Malaysian individual uses a MyKad, and the MYNIC buying page also lists a national ID or passport, so confirm those with your registrar.' },
      { q: 'Can a business outside Malaysia register a .my domain?', a: 'Yes, a company from any country can register .my. It uses a business licence or certificate issued by its own country.' },
      { q: 'Does a free search result mean I can use the name?', a: 'No. Registration is first come, first served, so you become the registered holder only once you register it through a registrar, and you keep using it while it is renewed.' },
      { q: 'How many years can I register a domain for?', a: 'MYNIC allows from 1 year up to 10 years at a time.' },
      { q: 'What happens if I forget to renew?', a: 'You get a grace period, then a paid redemption period, then 5 days when the name can no longer be restored. After that, an eligible applicant can register it, as the timeline above shows.' },
    ],
    cta: { pill: 'XpertForge', title: 'Got your domain? Plan the website next', href: '/website-development/', label: 'Website development in Malaysia' },
    related: ['cloud-hosting-malaysia', 'choose-web-design-company-malaysia', 'website-hacked-what-to-do-malaysia'],
  },
  {
    // Keyword research (Google Malaysia, monthly searches / difficulty, 8 Dec 2026): google business profile create 880 / 53,
    // create google business profile 50 / 8, google business profile verify 50 / 6, google business profile optimization 40 / 7,
    // how to setup google business profile 20 / 7. No numbers are shown on the page. Plan: business/plans/blog/2026-12-google-business-profile-outline.md.
    // Every Google fact links to Google Business Profile Help, rechecked on 11 Dec 2026. Never promise a place on Google Maps.
    // The local SEO guide keeps "local seo malaysia" and its two FAQs (Maps without a shop address, no promised place); it links here only after this is live.
    slug: 'google-business-profile-malaysia', tag: 'Google Business Profile', art: 'profile', date: '2026-12-11', updated: '2026-12-31',
    h1: 'How to create, verify and optimise a Google Business Profile in Malaysia',
    title: 'How to Create and Optimise a Google Business Profile in Malaysia',
    description: 'Create or claim your Google Business Profile in Malaysia, prepare for verification and update your hours, service area, photos and reviews on Google Maps.',
    card: 'Find, claim or create your Google Business Profile, get it verified, then check what customers see on Search and Maps.',
    short: `Search Google Maps for your business name and city first. If your business is there and unclaimed, claim it. If it is missing and you meet customers in person, add it at business.google.com/add. Then finish a verification method Google offers you. Once verified, check the phone number, location or service area, opening hours and photos that customers see. The profile, formerly called Google My Business, is free, and nobody can promise where it shows on Google Maps.`,
    sections: [
      { id: 'qualify', h: 'Does your business qualify, and which address should it show?', html: `<p>As a general rule, Google gives a Business Profile to businesses that meet customers in person during their stated hours, with a few exceptions listed on its eligibility page. An online-only shop that never meets customers usually does not qualify (<a href="https://support.google.com/business/answer/13763036?hl=en" rel="noopener">Google's eligibility rules</a>). A law firm has a few extra points, for the firm and for each lawyer: see our <a href="/blog/law-firm-seo-malaysia/#google-business-profile">law firm SEO guide</a>.</p>
<p>What you show depends on how you meet customers:</p>
<div class="btable" tabindex="0" role="region" aria-label="Which address a Google Business Profile should show"><table><thead><tr><th scope="col">Type</th><th scope="col">Example</th><th scope="col">What to show</th></tr></thead><tbody>
<tr><th scope="row">Storefront</th><td>A walk-in salon in Petaling Jaya</td><td>The address where customers arrive. You need a permanent sign there.</td></tr>
<tr><th scope="row">Service area</th><td>An aircon service that visits homes in Selangor</td><td>Hide your address from customers. List the areas you really serve, up to 20, by city or postcode.</td></tr>
<tr><th scope="row">Hybrid</th><td>A bakery with a shop that also delivers</td><td>The shop address and a service area.</td></tr>
</tbody></table></div>
<div class="btip"><b>Good to know</b>If you visit or deliver directly to customers, you can list the areas you serve. If customers never visit your premises, hide the address (<a href="https://support.google.com/business/answer/9157481?hl=en" rel="noopener">Google's service-area guide</a>).</div>
<p>Do you travel to your customers? Our guide to <a href="/blog/website-design-for-service-businesses/">website design for service businesses</a> covers the website side: service pages, areas and quote forms.</p>` },
      { id: 'create-or-claim', h: 'Should you create a profile, claim it or request access?', html: `<p>Check for an existing profile for this location before creating one. A business with several eligible locations can have a profile for each. Then pick one of three paths (<a href="https://support.google.com/business/answer/2911778?hl=en-MY" rel="noopener">Google's add or claim guide</a>):</p>
<ol><li><b>Search Google Maps</b> for your business name and city.</li>
<li><b>Found it, and it says "Claim this business":</b> on a computer, select <b>Claim this business</b>, then <b>Manage now</b>. In the Maps app, tap <b>About</b> first.</li>
<li><b>Not there at all:</b> sign in with the Google Account the business will keep, go to business.google.com/add, select <b>Add your business to Google</b> and follow the steps.</li>
<li><b>Found it, but someone else manages it:</b> open business.google.com/add, enter your business name and address, select the existing listing, choose <b>Request access</b> and submit the form. The owner has 3 days to reply. If nobody replies, Google may offer a claim option. For a service-area business with no shop or office, contact Google support instead (<a href="https://support.google.com/business/answer/4566671?hl=en" rel="noopener">Google's ownership guide</a>).</li></ol>
<h3>Name and category</h3>
<p>Use the name customers see on your sign, shopfront or branding. Do not add extra keywords or place names to it. Pick the most specific main category that describes your business, and add other categories only where they are true (<a href="https://support.google.com/business/answer/3038177?hl=en" rel="noopener">Google's guidelines</a>).</p>
<div class="btip"><b>Tip</b>Use a Google Account the business owns, not a staff member's personal one. It does not have to be Gmail: a Google Account can use your company email address.</div>` },
      { id: 'verify', h: 'How do you verify your business on Google?', html: `<p>Select <b>Get verified</b> and follow a method Google offers. Google picks the methods for each business, based on its type, public information, region and hours, and they cannot be changed. Some businesses need more than one step (<a href="https://support.google.com/business/answer/7107242?hl=en" rel="noopener">Google's verification guide</a>).</p>
<h3>If Google asks for a video recording</h3>
<p>Record one complete video, live, on your phone, through the profile. It must be unedited, with no breaks, and at least 30 seconds long (<a href="https://support.google.com/business/answer/14271705?hl=en" rel="noopener">Google's video verification guide</a>). Google may offer a live video call instead. Before recording, cover bank, tax and ID numbers and other private details, and keep other people's faces out of shot. If you show a bill, leave the business name visible. Show three things:</p>
<div class="btable" tabindex="0" role="region" aria-label="What a verification video should show"><table><thead><tr><th scope="col">Show</th><th scope="col">A shop or office</th><th scope="col">A business that visits customers</th></tr></thead><tbody>
<tr><th scope="row">Where you are</th><td>Street signs, building numbers or nearby businesses</td><td>Street signs or landmarks near your business address</td></tr>
<tr><th scope="row">That you exist</th><td>Your permanent sign with the business name</td><td>The tools, equipment or branded clothing you work with</td></tr>
<tr><th scope="row">That you run it</th><td>Something only staff can open, such as the till, kitchen or store room</td><td>You doing the work, or a business document such as a bill in the business name</td></tr>
</tbody></table></div>
<h3>How long it takes</h3>
<ul><li>Reviews usually take up to 5 business days, and now and then longer.</li>
<li>Postcards are not offered to every business. If Google offers mail verification, most codes arrive within 14 days, and the code expires after 30 days. While you wait, leave your business name, address and category unchanged, because editing them invalidates the code.</li>
<li>If <b>Get verified</b> shows again later, follow the prompt and verify again.</li></ul>` },
      { id: 'optimise', h: 'How do you optimise the profile after verification?', html: `<p>Open <b>Edit profile</b> and read it the way a customer would. Change what is wrong, save, then check the public listing on Google Search and Maps (<a href="https://support.google.com/business/answer/3039617?hl=en" rel="noopener">Google's guide to editing a profile</a>).</p>
<ul class="bcheck"><li><b>Phone and website.</b> The number someone should call, and the page they should land on to book or buy. If your profile shows a Chat option, you can also <a href="/blog/whatsapp-link-malaysia/">add a WhatsApp link</a>.</li>
<li><b>Location or service area.</b> The pin sits where customers arrive, or the areas you really serve.</li>
<li><b>Hours.</b> Your regular weekly hours, plus <b>Special hours</b> for exceptions. For example, if your shop closes for Hari Raya, set those dates as closed and leave your weekly hours as they are. Our <a href="/blog/restaurant-website-malaysia/#hours">restaurant website guide</a> shows which hours a restaurant should list.</li>
<li><b>Photos.</b> Clear pictures of your shop entrance, or of the work you do at customers' premises, so customers know what to expect.</li>
<li><b>Reviews.</b> Share your review link or QR code with customers and invite honest feedback. Give every customer the same invitation, whether their experience was good or bad. Never offer a gift or discount for a review (<a href="https://support.google.com/business/answer/3474122?hl=en" rel="noopener">Google's tips to get more reviews</a> and <a href="https://support.google.com/contributionpolicy/answer/7400114?hl=en" rel="noopener">Google Maps review policy</a>).</li></ul>
<div class="btip"><b>Good to know</b>Google ranks local results mainly by relevance, distance and prominence, and nobody can pay for a better place (<a href="https://support.google.com/business/answer/7091?hl=en" rel="noopener">how Google ranks local results</a>). A complete, correct profile helps, but nobody can promise where it shows on Maps.</div>` },
      { id: 'performance', h: 'How do you know the profile is working?', html: `<p>Open <b>Performance</b> in your profile, choose a date range and select <b>Apply</b>. Compare the figures available for your profile month by month (<a href="https://support.google.com/business/answer/9918094?hl=en" rel="noopener">Google's Performance guide</a>):</p>
<ul><li><b>Website clicks:</b> how many times someone clicked your website link on the profile.</li>
<li><b>Directions:</b> people who asked for directions to you.</li>
<li><b>Calls:</b> taps on the call button. A tap is not a finished call, so check your own call records too.</li></ul>
<p>The simplest check still works best: ask each new customer how they found you, and keep a note.</p>` },
      { id: 'checklist', h: 'What should you check before sharing your profile?', html: `<ul class="bcheck"><li>Your business meets customers in person during set hours</li>
<li>You checked Maps for an existing profile for this location</li>
<li>The profile sits on a Google Account the business owns</li>
<li>Your name matches the name customers know you by, with the most specific main category</li>
<li>Your address, or your service area, matches how you really meet customers</li>
<li>Verification is finished</li>
<li>Phone, website, hours and special hours are correct</li>
<li>Real photos of your shop entrance or your work are up</li>
<li>You have a review link ready to send to every customer, with no gifts or discounts attached</li></ul>
<p>A profile is one part of being found nearby. Your website, your service areas and your other listings matter too: read our <a href="/blog/local-seo-malaysia/">guide to local SEO in Malaysia</a>.</p>
<p>Every <a href="/website-design/">website we design and build</a> with an XpertForge Starter, Business or Growth <a href="/packages/">package</a> includes help setting up a Google Business Profile if your business qualifies. You own the profile, and we work with you on verification. For a website we build, our <a href="/seo-services-malaysia/">SEO services in Malaysia</a> keep the work going every month.</p>` },
      // Added 25 Dec 2026. Google's own order and words, read that day. Never a way around Google's rules.
      // The appeals steps are the ones for businesses outside the UK and the EEA.
      { id: 'stuck-suspended-moved', h: 'What if verification is stuck, your profile is suspended or you move?', html: `<p>If your profile is stuck or suspended, fix the one you have. Google says not to create a second one while it is suspended. Moved? Change the address on the same profile, unless you run a restaurant, hotel or similar place.</p>
<h3>Verification is stuck</h3>
<ol><li><b>Less than 5 business days?</b> Wait for the review to finish.</li>
<li><b>Waiting for a postcard?</b> Most codes arrive within 14 days. Don't ask for a second one while you wait: that cancels the first. After 30 days a code stops working: ask for a new one or try another method you are offered.</li>
<li><b>Do you see Get verified again?</b> Google could not fully verify you. Try again, with another method if you have one.</li>
<li><b>Do you see Review issues?</b> Your video was not accepted. Select it and follow the steps on the screen.</li>
<li><b>Tried every method you were offered?</b> Contact support from <a href="https://support.google.com/business/answer/7107242?hl=en" rel="noopener">Google's verification page</a>.</li></ol>
<h3>The profile is suspended</h3>
<p>Can't add or claim other profiles either? Your Google account may be restricted. Appeal that first, on its My accounts page.</p>
<ol><li><b>Read the guidelines and fix the profile first,</b> such as extra words in the name or a wrong address.</li>
<li><b>Collect your proof:</b> business registration, licence, tax certificate or a utility bill. The name and address must match the profile.</li>
<li><b>Open the appeals tool</b> from <a href="https://support.google.com/business/answer/4569145?hl=en" rel="noopener">Google's page on suspended profiles</a>, with the account that manages the profile.</li>
<li><b>Attach everything before you submit.</b> You can only appeal once.</li>
<li><b>Wait for the email.</b> It <a href="https://support.google.com/business/answer/13597551?hl=en" rel="noopener">can take up to 5 business days</a>. Refused? You can ask for an additional review and add new proof.</li></ol>
<h3>The business moved</h3>
<ul><li><b>Restaurant, hotel, entertainment venue or similar?</b> <a href="https://support.google.com/business/answer/13762416?hl=en" rel="noopener">Google rejects address changes for these</a>. Once you have moved, mark the old profile permanently closed and create a new one. Not moved, but the address is wrong? Contact Google.</li>
<li><b>Customers never visit you?</b> Keep your address hidden and update your service area.</li></ul>
<p>Any other business that moved:</p>
<ol><li><b>Wait until the new place is ready.</b> A shop needs its permanent sign, and must be able to serve customers there. Closed for more than 7 days in between? Set <b>Temporarily closed</b> under <b>Hours</b>, then <a href="https://support.google.com/business/answer/15300196?hl=en" rel="noopener">mark it reopened</a> when you open.</li>
<li><b>Change the address:</b> <b>Edit profile</b>, <b>Location</b>, then <b>Edit</b> next to Business location. Check the map pin, then <b>Save</b>.</li>
<li><b>Verify again.</b> <a href="https://support.google.com/business/answer/3039617?hl=en" rel="noopener">Google requires it after a move</a>.</li>
<li><b>Look again later.</b> Changes usually show in about 10 minutes, but <a href="https://support.google.com/business/answer/2853879?hl=en" rel="noopener">can take up to 30 days</a>.</li>
<li><b>Update your website</b> and other listings on the day you move.</li></ol>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>Every step in this guide comes from Google Business Profile Help, checked on 11 December 2026. The part on stuck verification, suspended profiles and moving was checked on 25 December 2026. Google changes its screens and rules from time to time, so follow what your own profile shows.</p>
<ul><li><a href="https://support.google.com/business/answer/13763036?hl=en" rel="noopener">Business Profile eligibility</a></li>
<li><a href="https://support.google.com/business/answer/9157481?hl=en" rel="noopener">Service-area businesses</a> and <a href="https://support.google.com/business/answer/3038177?hl=en" rel="noopener">guidelines for representing your business</a></li>
<li><a href="https://support.google.com/business/answer/2911778?hl=en-MY" rel="noopener">Add or claim your Business Profile</a> and <a href="https://support.google.com/business/answer/4566671?hl=en" rel="noopener">request ownership of a profile</a></li>
<li><a href="https://support.google.com/business/answer/7107242?hl=en" rel="noopener">Verify your business</a> and <a href="https://support.google.com/business/answer/14271705?hl=en" rel="noopener">video verification</a></li>
<li><a href="https://support.google.com/business/answer/3039617?hl=en" rel="noopener">Edit your Business Profile</a> and <a href="https://support.google.com/business/answer/3474122?hl=en" rel="noopener">tips to get more reviews</a>, plus the <a href="https://support.google.com/contributionpolicy/answer/7400114?hl=en" rel="noopener">Google Maps review policy</a></li>
<li><a href="https://support.google.com/business/answer/7091?hl=en" rel="noopener">How to improve your local ranking on Google</a> and <a href="https://support.google.com/business/answer/9918094?hl=en" rel="noopener">Performance metrics</a></li></ul>` },
    ],
    faqs: [
      // Google's announcement: "Google My Business" is being renamed "Google Business Profile" (checked 23 Dec 2026),
      // blog.google/company-news/outreach-and-initiatives/small-business/helping-european-small-businesses-grow-and-succeed/
      { q: 'Is Google My Business the same as Google Business Profile?', a: 'Yes. Google Business Profile is the new name for Google My Business. You can manage a single profile directly on Google Search and Google Maps, and it is still free.' },
      { q: 'Can I use my company email instead of Gmail?', a: 'Yes. A Google Account can use any email address, including your company email, so you do not need a Gmail address to manage a Business Profile.' },
      { q: 'What if a former employee owns our Google Business Profile?', a: 'Open business.google.com/add, enter your business name and address, select the existing listing, choose Request access and submit the form. The owner has 3 days to reply. If nobody replies, Google may offer a claim option. For a service-area business with no shop or office, contact Google support instead.' },
      { q: 'Can I choose postcard verification?', a: 'Only if Google offers mail for your profile. Google picks the verification methods for each business, and they cannot be changed.' },
      { q: 'Why did my verification video fail?', a: 'Open Review issues to see the reason Google gives. Then record a new video that shows everything from the first one, plus what was missing.' },
      { q: 'How do I show a one-day holiday closure?', a: 'Set special hours for that date in your profile, and mark it closed. Your regular weekly hours stay the same.' },
      { q: 'Does a call in Performance mean someone spoke to us?', a: 'No. Google counts taps on the call button in your profile. Check your own call records to see how many calls really happened.' },
    ],
    cta: { pill: 'XpertForge', title: 'A website built for Google', note: 'With help setting up an eligible Business Profile.', href: '/website-design/', label: 'Website design in Malaysia' },
    related: ['local-seo-malaysia', 'keyword-research-seo-malaysia', 'seo-malaysia-guide'],
  },
  {
    // Keyword research (Google Malaysia, monthly searches / difficulty, 8 Dec 2026): ecommerce website design malaysia 90 / 9,
    // ecommerce website malaysia 90 / 30, ecommerce website in malaysia 70 / 24, malaysia ecommerce website builder 70 / 20,
    // ecommerce website price malaysia 40 / 31. No numbers are shown on the page. Plan: business/plans/blog/2026-12-ecommerce-website-malaysia-outline.md.
    // Shopify, WooCommerce, Stripe and PayNet facts rechecked on their own pages on 11 Dec 2026. Platform prices are dated examples only.
    // SEOXpert shop builds have NO published price: always "Get a quote". This guide owns ecommerce website design and shop costs;
    // general website prices and packages stay with website-design-price-malaysia and website-design-packages-malaysia.
    slug: 'ecommerce-website-malaysia', tag: 'Online shops', art: 'shop', date: '2026-12-11', updated: '2026-12-31',
    h1: 'Ecommerce website design in Malaysia: options and costs',
    title: 'Ecommerce Website Design in Malaysia: Options and Costs',
    description: 'Compare hosted builders, WooCommerce and custom shop builds in Malaysia. See RM pricing, payment fees and what to include in a website design quote.',
    card: 'Three ways to build an online shop in Malaysia, what the first year can cost, payment fees, and what to put in a quote.',
    short: `There are three main ways to build an online shop in Malaysia: a hosted shop builder such as Shopify, WooCommerce on your own WordPress hosting, or a shop built for you. As a price example, Shopify Basic lists RM89 a month when billed yearly, or RM99 billed monthly (checked on 11 December 2026). WooCommerce itself is free, but you budget for hosting, any paid extensions and payment fees. For a shop built by SEOXpert, ask us for a quote and tell us your products, checkout and delivery needs.`,
    sections: [
      { id: 'options', h: 'Which ecommerce website builder or custom build suits your shop?', html: `<h3>A hosted shop builder</h3>
<p>You pay the platform a monthly fee, and it runs the shop for you. Shopify Basic, for example, includes an online store, checkout and hosting (<a href="https://www.shopify.com/my/pricing" rel="noopener">Shopify Malaysia pricing</a>). It suits an owner who wants to add products and manage orders in one place.</p>
<h3>WooCommerce on WordPress</h3>
<p>WooCommerce adds a shop to a WordPress website. The core is free, with no monthly subscription. You choose your own host, and paid extensions are optional (<a href="https://woocommerce.com/pricing/" rel="noopener">WooCommerce pricing</a>). It suits a business that already runs WordPress.</p>
<h3>A shop built for you</h3>
<p>Consider a custom build if your shop needs a workflow your chosen platform cannot handle, such as orders that need approval from two people. Ask the builder to show which of your needs the standard platform already covers. We quote work like this on its scope. See <a href="/web-app-development-malaysia/">custom checkout and customer dashboards</a>.</p>
<p>Not sure you need your own shop yet? Compare <a href="/blog/ecommerce-platforms-malaysia/">e-commerce platforms in Malaysia</a> first: marketplaces, TikTok Shop and your own website.</p>
<div class="btable" tabindex="0" role="region" aria-label="Three ways to build an online shop compared"><table><thead><tr><td></td><th scope="col">Hosted builder</th><th scope="col">WordPress shop</th><th scope="col">Built for you</th></tr></thead><tbody>
<tr><th scope="row">Who hosts it</th><td>The platform</td><td>A host you choose</td><td>Agree in the quote</td></tr>
<tr><th scope="row">Who sets up checkout</th><td>You, in the platform</td><td>You or your developer</td><td>The builder</td></tr>
<tr><th scope="row">What you supply</th><td>Products, photos, prices, delivery rules</td><td>The same, plus updates to WordPress and its extensions</td><td>Products, photos, prices, delivery rules</td></tr>
<tr><th scope="row">Monthly platform fee</th><td>Yes</td><td>No (hosting and extensions extra)</td><td>Agree in the quote</td></tr>
</tbody></table></div>` },
      { id: 'first-year', h: 'What would the first year cost?', html: `<p>Here is a simple example with one platform, using Shopify Basic's regular prices on its Malaysia page, checked on 11 December 2026. It is arithmetic, not a quote.</p>
<div class="btable" tabindex="0" role="region" aria-label="Example: one year of Shopify Basic"><table><thead><tr><th scope="col">Billing</th><th scope="col">Price a month</th><th scope="col">12 months</th></tr></thead><tbody>
<tr><th scope="row">Billed yearly</th><td>RM89</td><td>RM1,068</td></tr>
<tr><th scope="row">Billed monthly</th><td>RM99</td><td>RM1,188</td></tr>
</tbody></table></div>
<p>Both totals are for the plan only. Payment fees, paid apps, design work and any tax come on top. Shopify also runs starting offers from time to time, so check its page on the day you sign up.</p>
<h3>WooCommerce</h3>
<p>Put hosting and paid extensions on separate lines in your budget. WooCommerce's own pricing page estimates US$25 to US$350 a month of hosting for most stores, and US$29 to US$299 a year for each paid extension. Your payment provider charges its own fees. For what hosting should include, read <a href="/blog/cloud-hosting-malaysia/">what cloud hosting covers in Malaysia</a>.</p>
<h3>A shop built for you</h3>
<p>Ask every company you talk to for the same three numbers, so the quotes are easy to compare:</p>
<ul class="bcheck"><li><b>The one-off build</b>, paid once</li>
<li><b>The recurring costs</b>, such as hosting, domain and any plan, a month or a year</li>
<li><b>The costs that grow with orders</b>, such as payment fees</li></ul>` },
      { id: 'payment-costs', h: 'What does it cost to take an order in Malaysia?', html: `<p>Ask which payment methods your customers use, and whether the checkout you are offered supports them. With FPX, buyers choose a participating bank and pay through online banking. PayNet lists RM1 to RM30,000 a payment from a personal account and RM2 to RM1,000,000 from a corporate account, and the bank may set a lower limit (<a href="https://paynet.my/personal-solutions/fpx.html" rel="noopener">PayNet FPX</a>).</p>
<ul><li><b>The payment provider's fee.</b> Stripe Malaysia's standard fee for a domestic card payment is 3% + RM1 until 31 January 2027 (<a href="https://stripe.com/en-my/pricing" rel="noopener">Stripe Malaysia pricing</a>) and 1.7% + RM0.50 from 1 February 2027 (<a href="https://support.stripe.com/questions/lower-standard-payment-fees-in-malaysia-from-1-february-2027" rel="noopener">Stripe's notice</a>). On a RM100 sale, that fee alone is RM4 until 31 January and RM2.20 from 1 February.</li>
<li><b>The platform's own fee.</b> Check it as a separate line. Shopify Basic lists a 2% fee when you use a third-party payment provider, which adds RM2 on that same RM100 sale (manual payments, such as a bank transfer you confirm yourself, are excluded). The provider's rate alone can understate your cost.</li></ul>
<p>Fees differ a lot between providers and payment methods. Our <a href="/blog/payment-gateway-malaysia/">guide to Malaysian payment gateway fees and methods</a> compares published rates.</p>
<div class="btip"><b>Good to know</b>For the websites and web apps we build, we set up Stripe for one-time payments by card or FPX, with GrabPay on request. Subscriptions that renew by themselves are paid by card.</div>
<h3 id="shopify-full-year">What does Shopify cost in a full year?</h3>
<p>For a small shop, the payment fees can cost about as much as the plan. This <b>Example</b> adds them to the <a href="#first-year">plan-only total above</a>: Shopify Basic, billed yearly, with 20 orders a month. Each order is RM100 including delivery, paid by a Malaysian card.</p>
<div class="btable fit slim" tabindex="0" role="region" aria-label="Example: a full year of Shopify Basic with 240 orders"><table><thead><tr><th scope="col">Cost</th><th scope="col">How we counted it</th><th scope="col">One year</th></tr></thead><tbody>
<tr><th scope="row">Plan</th><td>RM89 × 12 months</td><td>RM1,068</td></tr>
<tr><th scope="row">Shopify's fee</th><td>2% of RM24,000 in sales</td><td>RM480</td></tr>
<tr><th scope="row">Card fee</th><td>1.7% of RM24,000, plus RM0.50 × 240 orders</td><td>RM528</td></tr>
<tr><th scope="row">Paid apps</th><td>None in this example</td><td>RM0</td></tr>
<tr><th scope="row">Total</th><td>Before the domain and SST</td><td><b>RM2,076</b></td></tr>
</tbody></table></div>
<ul><li><b>Why Shopify's 2% applies.</b> It is charged when you use another company's payment provider. Malaysia is not on <a href="https://help.shopify.com/en/manual/payments/shopify-payments/supported-countries" rel="noopener">Shopify's list of countries for its own Shopify Payments</a>. Cash on delivery and bank transfers you confirm yourself are <a href="https://help.shopify.com/en/manual/your-account/manage-billing/billing-charges/types-of-charges/third-party-charges/third-party-transaction-fees" rel="noopener">not charged this fee</a>.</li>
<li><b>The card fee</b> uses Stripe Malaysia's standard rate from 1 February 2027. At its rate until 31 January 2027, the card fee would be RM960 and the total RM2,508. Your provider's rate can differ.</li>
<li><b>Domain.</b> Shopify says its domains <a href="https://www.shopify.com/my/domains" rel="noopener">typically start at US$9 a year</a>. You can also connect one you already own.</li>
<li><b>SST.</b> Shopify <a href="https://help.shopify.com/en/manual/your-account/manage-billing/billing-charges/types-of-charges/taxes/billing-taxes-india-malaysia-singapore-thailand" rel="noopener">adds it to its fees</a> for shops in Malaysia, on your bill. Your payment provider may charge tax too.</li>
<li><b>Apps.</b> Each RM50 a month you spend on apps adds RM600 a year.</li></ul>
<p>With 40 orders a month the fees double, so the same sum comes to RM3,084.</p>
<p>The next plan, Grow, is RM235 a month billed yearly and lowers Shopify's fee to 1%. It costs RM1,752 a year more (RM146 × 12) and saves 1% of your sales. On that fee alone, it pays back once you sell more than RM175,200 a year.</p>
<p>Shopify's prices were read on 25 December 2026, without the starting offer or any credits, and Stripe's fees on 31 December 2026.</p>` },
      { id: 'quote', h: 'What should you put in a shop build quote?', html: `<p>A clear brief gets you clear, comparable quotes. Include these four things:</p>
<ol><li><b>Products and variations.</b> Give the number of products and the number of choices on each. A shirt in three sizes can need its own stock count, photo or price for each size (<a href="https://woocommerce.com/document/variable-product/" rel="noopener">WooCommerce variable products</a>).</li>
<li><b>Delivery areas and rates.</b> Say where you deliver and what buyers should see at checkout. For example, if you charge one rate for Selangor and another for Sabah, ask for a checkout test with an address in each. Shipping zones decide which methods and rates a buyer sees, based on their address (<a href="https://woocommerce.com/document/setting-up-shipping-zones/" rel="noopener">WooCommerce shipping zones</a>).</li>
<li><b>Customer details.</b> Say what happens to names, phone numbers and addresses after an order: who can see them and how long you keep them. Plan your privacy notice, access and storage with Malaysia's personal data protection principles in mind, including Notice and Choice, Security and Storage (<a href="https://www.pdp.gov.my/en/principles-of-personal-data-protection/" rel="noopener">Personal Data Protection Commissioner</a>).</li>
<li><b>Who needs access after checkout.</b> List who needs to see or handle orders: customers, staff, delivery partners. Ask which of these the standard platform already covers, so the quote only includes custom work you really need.</li></ol>
<p>Ready to ask? <a href="/contact/">Request a quote for an online shop</a>.</p>` },
      { id: 'how-we-build', h: 'How does SEOXpert build online shops?', html: `<p>Our XpertForge packages (Starter, Business and Growth) are for business websites. Online shops and booking systems get their own quote, because their size and checkout work differ a lot from one business to the next. We agree the plan and the dates with you before we start.</p>
<ul class="bcheck"><li>Full keyword research with XpertCore, before anything is designed</li>
<li>Pages planned for Google and AI search from day one</li>
<li>Stripe checkout by card or FPX, with GrabPay on request</li>
<li>Customer logins, staff order screens and payment links when you need them</li></ul>
<p>Once the shop is built, it has to be found: our <a href="/blog/ecommerce-seo-malaysia/">ecommerce SEO guide for Malaysia</a> covers category pages, product pages and free listings on Google.</p>
<p>See <a href="/website-design/">website design in Malaysia</a> for how we plan and build, and the <a href="/packages/">packages and prices</a> for business websites. For a shop, <a href="/contact/">get a quote</a>.</p>` },
      { id: 'sources', h: 'Where these prices come from', html: `<p>Every price and fee in this guide was read on the provider's own page on 11 December 2026, the full-year Shopify example on 25 December 2026 and Stripe's fees on 31 December 2026. Prices and plans change, so check the latest version before you sign up.</p>
<ul><li><a href="https://www.shopify.com/my/pricing" rel="noopener">Shopify pricing, Malaysia</a></li>
<li><a href="https://woocommerce.com/pricing/" rel="noopener">WooCommerce pricing</a>, <a href="https://woocommerce.com/document/variable-product/" rel="noopener">variable products</a> and <a href="https://woocommerce.com/document/setting-up-shipping-zones/" rel="noopener">shipping zones</a></li>
<li><a href="https://stripe.com/en-my/pricing" rel="noopener">Stripe pricing, Malaysia</a> and <a href="https://support.stripe.com/questions/lower-standard-payment-fees-in-malaysia-from-1-february-2027" rel="noopener">lower fees from 1 February 2027</a></li>
<li><a href="https://paynet.my/personal-solutions/fpx.html" rel="noopener">PayNet: FPX</a></li>
<li><a href="https://www.pdp.gov.my/en/principles-of-personal-data-protection/" rel="noopener">Personal Data Protection Commissioner: principles of personal data protection</a></li></ul>` },
    ],
    faqs: [
      { q: 'Does RM89 a month buy a finished online shop?', a: 'No. RM89 is the monthly price of Shopify Basic when billed yearly, checked on 11 December 2026. Design work, paid apps and payment fees are extra.' },
      { q: 'Can I add a shop to my WordPress website?', a: 'Yes. WooCommerce adds a shop to WordPress, and its core is free. Budget for hosting, any paid extensions you choose and any fees your payment provider charges.' },
      { q: 'Can customers pay from a Malaysian bank account?', a: 'Yes, if your checkout supports FPX. Buyers choose a participating bank and pay through its online banking.' },
      { q: 'Can I charge different delivery rates for Sabah and Peninsular Malaysia?', a: 'Yes. In WooCommerce you set up shipping zones and give each zone its own delivery methods and rates. Buyers only see the options for their address.' },
      { q: 'Does an XpertForge package include an online shop?', a: 'No. Starter, Business and Growth are business website packages. Online shops and booking systems get their own quote.' },
    ],
    cta: { pill: 'XpertForge', title: 'Planning an online shop? Tell us what you sell', href: '/contact/', label: 'Get a quote' },
    related: ['payment-gateway-malaysia', 'cloud-hosting-malaysia', 'website-design-price-malaysia'],
  },
  {
    // Keyword research (XpertForesight live data, Google Malaysia, English, 12-month average, 19 Nov 2026):
    // seo keyword research / keyword research seo / keyword research and seo 320 (difficulty 79, last 3 months 437),
    // keyword research for seo / keyword research in seo 260 (79, last 3 months 160), keyword research 110 (91), keyword tool 260 (73),
    // google keyword planner 1,600 (54), keyword planner 480 (65), free keyword research tools 50 (90), keyword research tools 90 (100),
    // best seo tools 2,900 (12-month average inflated by a Feb to May 2026 spike; last 3 months about 77).
    // Only these numbers may be quoted. The worked example shows them as checked on 19 November 2026.
    // XpertForesight facts come from the xpertinsight repo (src/foresight.js: Easy wins = difficulty under 30 and at least 100 searches).
    // No XpertForesight prices here on purpose: the /seo-tools/ page shows them. Never name other paid SEO tools or our data provider.
    slug: 'keyword-research-seo-malaysia', tag: 'Keyword research', art: 'keywords', date: '2026-11-19', updated: '2026-12-27',
    h1: 'How to do keyword research for SEO in Malaysia',
    title: 'Keyword Research for SEO in Malaysia: A Step by Step Guide',
    description: 'How to do keyword research for SEO in Malaysia, step by step: seed words, search intent, searches and difficulty, local words, AI questions and the free tools to use.',
    card: 'Find the words your customers really type, pick the ones you can win, and turn them into pages. Free tools included.',
    short: `Keyword research is finding the words people really type into Google, and the questions they ask AI tools, when they look for what you sell, then choosing which of them each page of your website should answer. For a small business in Malaysia it comes down to seven steps: list your seed words, check what each search wants, compare how often it is searched with how hard it is to rank, add the local words people use (English and Malay, and places such as Kuala Lumpur or Petaling Jaya), collect the questions people ask, group the keywords into pages, and track the results. You can do all of it for free with Google's own tools. A research tool such as <a href="/seo-tools/">XpertForesight</a> makes it faster.`,
    sections: [
      { id: 'what-is-keyword-research', h: 'What is keyword research?', html: `<p>A keyword is the word or phrase someone types into a search engine, such as "acne treatment" or "birthday cake delivery". Keyword research is the work of finding those words for your business, before you write or change a page.</p>
<p>It matters because businesses often describe themselves one way while customers search another. A clinic may call itself an "aesthetic dermatology centre" while its patients type "acne treatment". If the page never uses the customer's words, Google has less to match it with.</p>
<p>Good keyword research answers three questions for every page on your website:</p>
<ul class="bcheck"><li><b>What do people type</b> when they want this?</li>
<li><b>What do they want to find</b> when they type it?</li>
<li><b>Can a website like ours realistically appear</b> for it?</li></ul>
<p>Google's own <a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">SEO Starter Guide</a> makes the same point: think about the different words people might use to find your content, because people who are new to a topic often use different words from experts.</p>` },
      { id: 'seed-words', h: '1. What would your customers type?', html: `<p>Start with seed words: the plain, short words for what you sell. You do not need a tool for this step.</p>
<ol><li>List every product or service you want to be found for, one per line.</li>
<li>Next to each one, write how a customer would say it. Ask your staff what customers say on the phone or on WhatsApp.</li>
<li>Add the problem the customer has, not only the service, for example "pimples that keep coming back" next to "acne treatment".</li>
<li>Type each seed word into Google and note the suggestions that appear as you type. <a href="https://support.google.com/websearch/answer/7368877" rel="noopener">Google explains</a> that these predictions reflect real searches made on Google, shaped by language, location and trending interest.</li></ol>
<div class="btip"><b>Tip</b>Keep the list short at the start: five to ten seed words for a small business is plenty. Every seed word will grow into many keyword ideas in the next steps.</div>` },
      { id: 'search-intent', h: '2. What does each search want?', html: `<p>Two searches can share words and still want very different things. This is called search intent, and matching it matters more than matching the exact words.</p>
<div class="btable" tabindex="0" role="region" aria-label="The four kinds of search intent"><table><thead><tr><th scope="col">Intent</th><th scope="col">What the person wants</th><th scope="col">The page that fits</th></tr></thead><tbody>
<tr><th scope="row">Informational</th><td>To learn something, such as "how to do keyword research"</td><td>A guide or a blog post</td></tr>
<tr><th scope="row">Commercial</th><td>To compare before buying, such as "best keyword tool"</td><td>A comparison, a service page with prices</td></tr>
<tr><th scope="row">Transactional</th><td>To buy or book now, such as "order cake online"</td><td>A product, booking or contact page</td></tr>
<tr><th scope="row">Navigational</th><td>To reach one website, such as "google keyword planner"</td><td>That website's own page (hard for anyone else to win)</td></tr>
</tbody></table></div>
<p>The quickest way to check intent is to search the keyword yourself and look at page 1. If Google shows guides, people want to learn. If it shows shops and price pages, they want to buy. Build the kind of page Google already shows.</p>` },
      { id: 'searches-and-difficulty', h: '3. How many searches, and how hard?', html: `<p>Two numbers help you choose between keywords:</p>
<ul><li><b>Searches a month</b> (also called search volume): how many times people search the keyword in a month, usually an average over the last 12 months.</li>
<li><b>Keyword difficulty</b> estimates how hard it is to reach page 1 of Google. Many tools use a scale from 0 to 100. A higher score means a harder keyword, but tools calculate it differently.</li></ul>
<p>A new or small website usually does best with keywords that have a fair number of searches and a low difficulty, and with longer, more exact searches such as "wedding cake delivery Petaling Jaya" rather than "cake". They bring fewer visitors, but the visitors are closer to buying, and you can win them sooner.</p>
<div class="btip"><b>Watch the trend, not only the average</b>A 12-month average can hide a spike. Look at the last few months too, and at the yearly pattern: many searches in Malaysia rise and fall around festive seasons, school holidays and sales. <a href="https://trends.google.com/trends/" rel="noopener">Google Trends</a> shows this pattern for free.</div>
<p>Bigger is not always better. A keyword with a small number of searches from people ready to book is often worth more than a big one from people who only want to read.</p>` },
      { id: 'local-words', h: '4. Which local words do people use?', html: `<p>Malaysians search in more than one way, so a keyword list built only from your own English can miss a lot.</p>
<ul class="bcheck"><li><b>English and Malay.</b> Check the Malay words for your service as well as the English ones, and see which one Google shows more results for. Some customers mix both in one search.</li>
<li><b>British and American spelling.</b> People type both "optimisation" and "optimization", "colour" and "color". Check both spellings in your research.</li>
<li><b>Place names.</b> If customers come to you, or you go to them, add the places they search with, such as Kuala Lumpur, Selangor or Petaling Jaya, and "near me".</li>
<li><b>Short forms.</b> People type "KL", "PJ" or "aircon" instead of the full words.</li>
<li><b>Malaysia only.</b> Always look at searches for Malaysia, not worldwide. A keyword that is big in another country can be tiny here.</li></ul>
<p>For more on being found in your area, read our <a href="/blog/local-seo-malaysia/">local SEO guide for Malaysia</a>.</p>` },
      { id: 'questions-for-ai', h: '5. What questions do people ask?', html: `<p>More and more people ask full questions, both on Google and in AI tools such as ChatGPT, Gemini, Perplexity and the AI answers in Google. Questions are also the easiest way to plan useful content.</p>
<ul><li><b>People also ask.</b> The box of questions on Google's results page shows what people want to know next.</li>
<li><b>Autocomplete.</b> Type "how", "what", "can" or "is" before your seed word and read the suggestions.</li>
<li><b>Your own inbox.</b> The questions customers ask you every week on WhatsApp and email are the best ones of all.</li></ul>
<p>Use them three ways: as question-style headings on your pages, as a questions section at the end of a page, and as blog posts. Then ask the same questions in a few AI tools every month to see which businesses get named. Our <a href="/blog/ai-seo-malaysia/">AI SEO guide</a> explains how to write answers that AI tools can quote.</p>` },
      { id: 'keywords-into-pages', h: '6. How do you turn keywords into pages?', html: `<p>Keywords are only useful once they have a home. Give each page <b>one main keyword</b>, add the close variations and questions that mean the same thing, and do not make two pages that chase the same search.</p>
<p>Searches that only change the word order, such as "seo keyword research" and "keyword research seo", usually show almost the same results on Google, so they belong on one page, not two. To check, search both and compare page 1.</p>
<div class="btable" tabindex="0" role="region" aria-label="Example keyword plan for a small business website"><table><thead><tr><th scope="col">Page</th><th scope="col">Main keyword</th><th scope="col">Also answers</th></tr></thead><tbody>
<tr><th scope="row">Home</th><td>What you do + Malaysia</td><td>Your business name, your main service in plain words</td></tr>
<tr><th scope="row">A service page</th><td>The service + your area</td><td>Its price, how it works, the questions people ask before they book</td></tr>
<tr><th scope="row">A blog post</th><td>One question people ask</td><td>The follow-up questions from People also ask</td></tr>
<tr><th scope="row">Contact</th><td>Your business name + contact</td><td>Opening hours, where you are, how to book</td></tr>
</tbody></table></div>
<p>Then use the main keyword where it matters: in the page title, the main heading, the first sentence, the page address and a description. Write naturally. Google's guide warns that repeating keywords over and over is tiring for readers and goes against its spam policies.</p>` },
      { id: 'tracking', h: '7. How do you know it is working?', html: `<p>Keyword research is not done once. Check how your pages do, then adjust.</p>
<ul><li><b>Google Search Console</b> is free. Its <a href="https://support.google.com/webmasters/answer/7576553" rel="noopener">Performance report</a> shows the searches your website appeared for, how often (impressions), how often people clicked, and your average position.</li>
<li><b>Track your main keywords every week.</b> Positions move up and down; look at the trend over a few months, not one day.</li>
<li><b>Look for surprises.</b> Search Console often shows searches you never planned for. If one brings visitors, give it a better answer, or its own page.</li>
<li><b>Repeat the research every few months.</b> New questions appear and old ones fade.</li></ul>
<p>SEO takes months, not days, and nobody can promise a ranking. What keyword research gives you is a clear plan, so the work goes into the searches that matter.</p>` },
      { id: 'free-tools', h: 'Can you do keyword research for free?', html: `<p>Yes. Google's own tools cover the basics, and they are free:</p>
<ul><li><b>Google Search Console.</b> The real searches your website already appears for. The best place to start once your website is live.</li>
<li><b>Google Keyword Planner.</b> Inside Google Ads, it gives keyword ideas from a word or a website, with estimated monthly searches and ad costs. Google calls it a <a href="https://business.google.com/en-all/ad-tools/keyword-planner/" rel="noopener">free keyword search tool</a> for advertisers, though it asks you to finish setting up a Google Ads account, including billing details, first (<a href="https://support.google.com/google-ads/answer/7337243" rel="noopener">Google Ads Help</a>). It is made for advertisers, so its "competition" column is about advertisers bidding on ads, not about how hard it is to rank in the normal results.</li>
<li><b>Google Trends.</b> How interest in a search rises and falls over time and from place to place. It shows a score from 0 to 100, not real search counts (<a href="https://support.google.com/trends/answer/4365533" rel="noopener">Google Trends Help</a>), so use it for timing and comparison, not for numbers.</li>
<li><b>Google Search itself.</b> Autocomplete, People also ask and the related searches at the bottom of page 1.</li></ul>
<p>The free route works, but it is slow: you copy words between tools by hand, and none of them gives a ranking difficulty score.</p>` },
      { id: 'xpertforesight', h: 'Where does XpertForesight fit?', html: `<p><a href="/seo-tools/">XpertForesight</a> is our own SEO research tool. It puts the steps above in one place, for Malaysia and 11 more countries, in English (and in Malay for Malaysia):</p>
<ul class="bcheck"><li><b>Keyword overview:</b> searches a month, difficulty, cost per click, who is on page 1 of Google and the People also ask questions, for any keyword.</li>
<li><b>Keyword ideas:</b> up to 100 ideas from one starting word, with 12-month trends and filters. <b>Easy wins</b> shows ideas with a difficulty under 30 and at least 100 searches a month. <b>Questions</b> and <b>Buyers</b> pick out questions and buying searches.</li>
<li><b>Keyword gap:</b> keywords a competitor is on Google for and you are not. Our <a href="/blog/seo-competitor-analysis/">SEO competitor analysis guide</a> shows how to use it.</li>
<li><b>AI questions:</b> the questions people ask about a topic, ready for AI answer checks and blog posts.</li>
<li><b>XpertBlueprint:</b> one click runs every scan for a website and our AI writes an SEO plan with keywords it can realistically rank for.</li></ul>
<p>It is made for agencies, freelancers and business owners who do their own SEO. Rather have it done for you? Every <a href="/website-design/">XpertForge Starter, Business and Growth website</a> starts with full keyword research with XpertCore, and our <a href="/seo-services-malaysia/">SEO services in Malaysia</a> keep the research going every month.</p>` },
      { id: 'worked-example', h: 'A worked example with real numbers', html: `<p>Here is the keyword research behind this guide. These are real numbers from XpertForesight for Google Malaysia in English, checked on 19 November 2026. Searches are a 12-month average and will change.</p>
<div class="btable notes" tabindex="0" role="region" aria-label="Keyword research for this guide, Google Malaysia, 19 November 2026"><table><thead><tr><th scope="col">Keyword</th><th scope="col">Searches a month</th><th scope="col">Difficulty</th><th scope="col">What it told us</th></tr></thead><tbody>
<tr><th scope="row">seo keyword research</th><td>320</td><td>79</td><td>Almost the same results as "keyword research seo" and "keyword research and seo": one page for all three</td></tr>
<tr><th scope="row">keyword research for seo</th><td>260</td><td>79</td><td>Same topic, same page. This became the title</td></tr>
<tr><th scope="row">keyword research</th><td>110</td><td>91</td><td>Fewer searches and harder: not worth chasing on its own</td></tr>
<tr><th scope="row">keyword tool</th><td>260</td><td>73</td><td>Most people want a tool to use, not a guide: a better fit for our <a href="/seo-tools/">XpertForesight page</a></td></tr>
<tr><th scope="row">google keyword planner</th><td>1,600</td><td>54</td><td>Big, but people want Google's own tool: answered in a section, not targeted</td></tr>
<tr><th scope="row">free keyword research tools</th><td>50</td><td>90</td><td>Small and hard: answered in the free tools section</td></tr>
</tbody></table></div>
<p>For help setting up Google Keyword Planner and reading its numbers, see our <a href="/blog/google-keyword-planner-malaysia/">Google Keyword Planner guide</a>.</p>
<p>One more lesson from the same research: "best seo tools" shows a 12-month average of 2,900 searches a month, but most of them came in a spike from February to May 2026. The last three months averaged about 77. Planning around the average would have been a mistake.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>The keyword numbers come from XpertForesight (Google Malaysia, English), checked on 19 November 2026. The facts about Google's tools come from Google's own pages, checked on the same day:</p>
<ul><li><a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">Google Search Central: SEO Starter Guide</a></li>
<li><a href="https://support.google.com/websearch/answer/7368877" rel="noopener">Google Search Help: How Google autocomplete predictions work</a></li>
<li><a href="https://support.google.com/google-ads/answer/7337243" rel="noopener">Google Ads Help: Use Keyword Planner</a> and <a href="https://business.google.com/en-all/ad-tools/keyword-planner/" rel="noopener">Google Keyword Planner</a></li>
<li><a href="https://support.google.com/trends/answer/4365533" rel="noopener">Google Trends Help: FAQ about Google Trends data</a></li>
<li><a href="https://support.google.com/webmasters/answer/7576553" rel="noopener">Search Console Help: Performance report</a></li></ul>` },
    ],
    faqs: [
      { q: 'What is keyword research?', a: 'Keyword research is finding the words and questions people really type into Google and AI tools when they look for what you offer, then choosing which ones each page of your website should answer.' },
      { q: 'Can I do keyword research for free?', a: 'Yes. Google Search Console shows the searches your website already appears for, Google Keyword Planner gives ideas with estimated monthly searches, Google Trends shows how interest changes over time, and Google Search itself shows autocomplete and People also ask questions. A research tool such as XpertForesight is faster and adds a difficulty score.' },
      { q: 'How do I do keyword research as a beginner?', a: 'List five to ten seed words for what you sell, type them into Google to see suggestions and questions, check what page 1 shows for each one, pick the ones with a fair number of searches and a low difficulty, then give each page one main keyword.' },
      { q: 'Is keyword research difficult?', a: 'The basics are not. Anyone who knows their customers can list seed words and check Google. The harder part is judging which keywords a website can realistically win, which is where a difficulty score and a look at page 1 help.' },
      { q: 'Can ChatGPT do SEO?', a: 'AI tools can help you brainstorm seed words, questions and page ideas, and they can draft text. They do not reliably know how often something is searched in Malaysia, so check their ideas against real search data, and have a person check every page before it goes live.' },
      { q: 'What are the best keyword research tools?', a: 'Start with Google\'s free tools: Search Console, Keyword Planner, Trends and Google Search itself. For more speed and a difficulty score in one place, use a research tool such as our own XpertForesight, which also finds easy wins, keyword gaps and AI questions.' },
      { q: 'How do I find SEO keywords for my business?', a: 'Write down how customers describe what you sell, type those words into Google, read the suggestions and People also ask questions, add the local words and place names customers use, then check searches and difficulty before you choose.' },
    ],
    cta: { pill: 'XpertForesight', title: 'Keyword ideas, easy wins and AI questions in one tool', href: '/seo-tools/', label: 'See XpertForesight' },
  },
  {
    // Keyword research (XpertForesight live data, Google Malaysia, English, 12-month average, 19 Nov 2026):
    // competitor analysis 590 (difficulty 51; page 1 is general business guides, none Malaysian, none SEO-specific),
    // competitor research and analysis 590, competitor analysis example(s) 70 (25), competitor analysis template / format 50 (14),
    // seo competitor analysis / competitor analysis seo 40, seo tools for competitor analysis 30, what is competitor analysis 30,
    // how to do competitor analysis 20 (56), keyword competitor analysis 20 (66). No numbers are shown on the page.
    // The worked example is an example bakery with no figures. The "set aside" list mirrors realRivals() in xpertinsight lib/foresight.js.
    // XpertForesight has no backlink tool: never say it does. Competitor tracking in XpertRank is Plus and up (`locked` in packages.ts).
    slug: 'seo-competitor-analysis', tag: 'Competitor analysis', art: 'rivals', date: '2026-11-19', updated: '2026-12-27',
    h1: 'SEO competitor analysis: a step by step guide (with a template)',
    title: 'SEO Competitor Analysis: Step-by-Step Guide and Template',
    description: 'How to do an SEO competitor analysis, step by step: find your real search competitors, compare keywords, pages, links, site health and AI answers. Free template inside.',
    card: 'Find the websites you really compete with on Google, see why they rank, and turn it into a plan with a free template.',
    short: `SEO competitor analysis means studying the websites that appear on Google for the searches you want, to see why they rank and what you can do better. It takes six steps: find your real search competitors (set aside marketplaces, directories, Wikipedia and social media), find the keywords they rank for and you do not (a keyword gap), study their best pages, see who links to them, compare their site health and speed with yours, and check which businesses AI answers name. Then turn what you found into a short plan. A free template you can copy is below.`,
    sections: [
      { id: 'what-is-seo-competitor-analysis', h: 'What is SEO competitor analysis?', html: `<p>A normal competitor analysis looks at the businesses you compete with: their prices, products and marketing. An <b>SEO competitor analysis</b> looks at the websites you compete with on Google, and sometimes they are not the same.</p>
<ul><li><b>Business competitors</b> sell what you sell. You know most of them already.</li>
<li><b>Search competitors</b> appear on page 1 for the searches you want. They can be a business across town, a blog, a news website or a guide that sells nothing at all.</li></ul>
<p>For SEO, search competitors matter most, because they hold the places you want. The goal is not to copy them. It is to understand what Google shows for your searches, find what is missing, and build something more useful.</p>` },
      { id: 'find-real-competitors', h: '1. Who are your real search competitors?', html: `<ol><li>Write down five to ten of your most important keywords. Our <a href="/blog/keyword-research-seo-malaysia/">keyword research guide</a> shows how to choose them.</li>
<li>Search each one on Google in Malaysia, in a private browser window so your own history does not change the results, and note every website on page 1.</li>
<li>Count how often each website appears. The ones that show up for several of your keywords are your real search competitors.</li>
<li>Keep three to five of them. More than that is hard to study well.</li></ol>
<h3>Which websites to set aside</h3>
<p>Some websites appear for almost every search but are not competitors you can learn from as a business website. Set aside:</p>
<ul class="bcheck"><li><b>Marketplaces</b> such as Shopee and Lazada</li>
<li><b>Directories and listing websites</b></li>
<li><b>Wikipedia, dictionaries and translation websites</b></li>
<li><b>Question and forum websites</b> such as Quora and Reddit</li>
<li><b>Social media</b> such as Facebook, Instagram, YouTube and TikTok</li></ul>
<p>You may still want a listing on some of them, but you cannot become them, so they tell you little about what your own website should do. XpertForesight's Domain overview works the same way: it leaves out marketplaces, reference and translation websites, forums and social media, and only counts a website as a competitor when it shares real keywords with yours.</p>` },
      { id: 'keyword-gap', h: '2. Which keywords are you missing?', html: `<p>A <b>keyword gap</b> is the list of searches a competitor appears for and you do not. It is often the fastest way to find new pages worth writing.</p>
<h3>The free way</h3>
<ul><li>For each competitor, open their main pages and read the page titles and headings. They usually show the keywords the page is built for.</li>
<li>Search your keywords and note which competitor pages appear and you do not.</li>
<li>Check Google Search Console for your own website: searches where you appear on page 2 or 3 are close gaps.</li></ul>
<h3>With a tool</h3>
<p>The Keyword gap tool in <a href="/seo-tools/">XpertForesight</a> compares your website with a competitor and lists the keywords they are on Google for and you are not, with searches a month and difficulty for each one.</p>
<div class="btip"><b>Tip</b>Do not chase every gap. Keep the keywords that match what you sell, that your customers would really search, and that have a difficulty your website can manage.</div>` },
      { id: 'best-pages', h: '3. Which of their pages work best?', html: `<p>Open the competitor pages that appear for your keywords and study them as a customer would. For each page, note:</p>
<ul><li><b>Does it answer the search quickly?</b> Is there a short, direct answer near the top?</li>
<li><b>What does it cover</b> that your page does not: prices, steps, photos, a questions section, areas served?</li>
<li><b>How is it organised?</b> Clear headings, lists and tables, or one long block of text?</li>
<li><b>How fresh is it?</b> Is there a date, and are the facts still true?</li>
<li><b>What does it ask you to do next?</b> Call, WhatsApp, book, buy?</li></ul>
<h3>Find the content gap</h3>
<p>The most useful finding is often what <b>nobody</b> on page 1 answers well yet. Google's guide to <a href="https://developers.google.com/search/docs/fundamentals/creating-helpful-content" rel="noopener">helpful, people-first content</a> asks whether a page adds real value compared with other pages in the results, and warns that rewording what others already say falls short. So use competitors to see the bar, then add what only you can: your own experience, photos, prices and answers.</p>` },
      { id: 'backlinks', h: '4. Who links to them?', html: `<p>Links from other websites (backlinks) are one of the signals that a website is trusted. Look at where your competitors are mentioned and linked from:</p>
<ul><li>Search each competitor's business name on Google and note the websites that mention them: news, associations, suppliers, events, local guides.</li>
<li>Ask whether you could be mentioned there too: a supplier's list of partners, an industry association, a local event you take part in.</li>
<li>Check your own links in Google Search Console. Its <a href="https://support.google.com/webmasters/answer/9049606" rel="noopener">Links report</a> shows the websites that link to you most, your most linked pages and the words used in those links. It only shows your own website, so seeing a competitor's full list of links needs a backlink tool.</li></ul>
<div class="btip"><b>Never do this</b>Do not buy links to change search rankings. Google's <a href="https://developers.google.com/search/docs/essentials/spam-policies" rel="noopener">spam policies</a> say that paying for links, or trading goods or services for them, to change rankings goes against its rules. A few real links from relevant websites are worth far more.</div>` },
      { id: 'site-health', h: '5. Is their website healthier than yours?', html: `<p>Two websites with the same words can still rank differently if one is slow or hard to use. Compare these for each competitor and for your own website:</p>
<ul class="bcheck"><li><b>Speed on phones.</b> Run the main pages through <a href="https://pagespeed.web.dev/" rel="noopener">PageSpeed Insights</a>, which reports how a page performs on mobile and desktop (<a href="https://developers.google.com/speed/docs/insights/v5/about" rel="noopener">about PageSpeed Insights</a>).</li>
<li><b>Core Web Vitals.</b> Google's <a href="https://developers.google.com/search/docs/appearance/core-web-vitals" rel="noopener">Core Web Vitals</a> measure loading, how quickly a page responds and whether the layout jumps around.</li>
<li><b>Phone layout.</b> Open each website on your own phone. Can you read it and tap the buttons easily?</li>
<li><b>Secure address.</b> Does the site use HTTPS? Check the connection details in your browser.</li>
<li><b>Broken pages and links.</b> Click around: missing pages and dead links cost trust.</li></ul>
<p>For your own website, a site audit finds these problems page by page. XpertForesight includes the weekly XpertCore site audit, and our <a href="/seo-audit-malaysia/">SEO audit in Malaysia</a> page explains what it checks and how we fix it.</p>` },
      { id: 'ai-answers', h: '6. Who do AI answers name?', html: `<p>Many people now ask AI tools instead of searching. Check who gets named there too:</p>
<ol><li>Write down the questions your customers ask, such as "Which company offers this service in Kuala Lumpur?"</li>
<li>Ask them in a few AI tools, such as ChatGPT, Gemini, Perplexity and the AI answers in Google.</li>
<li>Note which competitors are named, and which of their pages are shown as sources.</li>
<li>Open those pages. They are usually clear, well organised and full of plain facts.</li></ol>
<p>The same SEO basics apply to AI Overviews and AI Mode. To qualify, Google must have indexed the page and be able to show a short preview in search results. Your site must also be included in <a href="https://support.google.com/webmasters/answer/16908024?hl=en" rel="noopener">Search generative AI</a> in Search Console. Google includes sites by default. XpertForesight's AI questions tool finds the questions people ask about a topic. Read our <a href="/blog/ai-seo-malaysia/">AI SEO guide</a> for how to write answers AI tools can quote.</p>` },
      { id: 'make-a-plan', h: 'How do you turn it into a plan?', html: `<p>An analysis is only useful if it changes what you do. Sort what you found into four groups, then pick three to five actions for the next month or two:</p>
<ul><li><b>Quick fixes</b> on pages you already have: better titles, a direct answer at the top, missing questions, lighter photos.</li>
<li><b>New pages</b> for keyword gaps and content gaps that match what you sell.</li>
<li><b>Links to earn</b> from suppliers, associations and local websites where competitors are mentioned.</li>
<li><b>Technical fixes</b> for speed, phone layout and broken links.</li></ul>
<p>Start with what takes the least effort for the most value, usually quick fixes on pages that are already close to page 1. Repeat the analysis every three months or so: competitors change too. SEO takes months, and nobody can promise a ranking, but a clear plan puts your time where it counts.</p>` },
      { id: 'template', h: 'A free SEO competitor analysis template', html: `<p>Download the template below, or copy this table into a spreadsheet or a document (select it, copy, then paste). Fill in one row for your website and one for each competitor. The first row says what to write in each column.</p>
<div class="btable wide" tabindex="0" role="region" aria-label="SEO competitor analysis template"><table><thead><tr><th scope="col">Competitor</th><th scope="col">Keywords on page 1</th><th scope="col">Top pages</th><th scope="col">Content gaps</th><th scope="col">Backlinks</th><th scope="col">Site health</th><th scope="col">AI answers</th><th scope="col">What we do next</th></tr></thead><tbody>
<tr><th scope="row">What to write</th><td>Which of your keywords they appear for on page 1</td><td>Their pages that appear most, and why they work</td><td>What they answer that you do not, and what nobody answers well</td><td>Where they are mentioned and linked from</td><td>Speed on phones, phone layout, https, broken links</td><td>Whether AI tools name them, and for which questions</td><td>One to three actions for your own website</td></tr>
<tr><th scope="row">Your website</th><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><th scope="row">Competitor 1</th><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><th scope="row">Competitor 2</th><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><th scope="row">Competitor 3</th><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
</tbody></table></div>
<p><a class="btn" href="/templates/seo-competitor-analysis-template.csv" download data-track="competitor-template-csv">Download the template (CSV, opens in Excel or Google Sheets)</a></p>` },
      { id: 'worked-example', h: 'What does an SEO competitor analysis example look like?', html: `<p>Here is how the template might look for an example bakery in Petaling Jaya that sells birthday and wedding cakes. The competitors and findings are examples only.</p>
<div class="btable wide" tabindex="0" role="region" aria-label="Example SEO competitor analysis for a bakery"><table><thead><tr><th scope="col">Competitor</th><th scope="col">Keywords on page 1</th><th scope="col">Top pages</th><th scope="col">Content gaps</th><th scope="col">Backlinks</th><th scope="col">Site health</th><th scope="col">AI answers</th><th scope="col">What we do next</th></tr></thead><tbody>
<tr><th scope="row">Another bakery's website</th><td>e.g. most of the birthday cake searches in its area</td><td>e.g. a cake menu with prices and real photos</td><td>e.g. no page about delivery areas or how early to order</td><td>e.g. mentioned by a few local food blogs</td><td>e.g. slow on phones because of large photos</td><td>e.g. named for one "where to buy" question</td><td>Write a delivery areas page, add order times to every cake page, keep photos light</td></tr>
<tr><th scope="row">A recipe blog</th><td>e.g. "how to" cake questions</td><td>e.g. step by step recipes</td><td>e.g. no answer for people who want to buy instead of bake</td><td>e.g. many links from other food websites</td><td>e.g. fast, but full of ads</td><td>e.g. quoted for baking questions</td><td>A search competitor, not a business one: answer buyer questions instead of recipes</td></tr>
<tr><th scope="row">A marketplace listing</th><td>e.g. many cake searches</td><td>e.g. product listings</td><td>Not useful to compare</td><td>Not useful to compare</td><td>Not useful to compare</td><td>Not useful to compare</td><td>Set aside: keep a listing if it sells, but do not plan the website around it</td></tr>
</tbody></table></div>
<p>The plan for the bakery would be three actions: a delivery areas page, order times on every cake page, and lighter photos. Small, clear steps like these are the point of the exercise.</p>` },
      { id: 'tools', h: 'Which tools help with competitor analysis?', html: `<h3>Free tools</h3>
<ul><li><b>Google Search</b> in a private window: who is on page 1 for each keyword.</li>
<li><b>Google Search Console:</b> your own searches, positions and links.</li>
<li><b>PageSpeed Insights:</b> speed for your pages and theirs.</li>
<li><b>Google Trends:</b> how interest in your searches changes over the year.</li></ul>
<h3>XpertForesight</h3>
<p><a href="/seo-tools/">XpertForesight</a>, our own SEO research tool, does the research steps in one place: <b>Domain overview</b> shows any website's keywords, estimated visits and real competitors, <b>Keyword gap</b> lists what a competitor ranks for and you do not, <b>Keyword ideas</b> and <b>AI questions</b> fill in the gaps, and <b>XpertBlueprint</b> runs every scan and writes an SEO plan. PDF reports make it easy for agencies to share the findings.</p>
<h3>Done for you</h3>
<p>Our <a href="/seo-services-malaysia/">SEO services in Malaysia</a> (XpertRank) include competitor tracking on Google page 1 from the Plus plan up, with a weekly technical audit and monthly AI answer checks. See the <a href="/seo-packages-malaysia/">SEO packages and prices</a>.</p>` },
      { id: 'sources', h: 'Where this guide comes from', html: `<p>We checked Google's AI search guidance and spam policies on 26 December 2026 and the other pages on 19 November 2026.</p>
<ul><li><a href="https://developers.google.com/search/docs/fundamentals/creating-helpful-content" rel="noopener">Google Search Central: Creating helpful, reliable, people-first content</a></li>
<li><a href="https://developers.google.com/search/docs/essentials/spam-policies" rel="noopener">Google Search Central: Spam policies for Google web search</a></li>
<li><a href="https://support.google.com/webmasters/answer/9049606" rel="noopener">Search Console Help: Links report</a></li>
<li><a href="https://developers.google.com/search/docs/appearance/core-web-vitals" rel="noopener">Google Search Central: Understanding Core Web Vitals</a></li>
<li><a href="https://developers.google.com/speed/docs/insights/v5/about" rel="noopener">About PageSpeed Insights</a></li>
<li><a href="https://developers.google.com/search/docs/fundamentals/ai-optimization-guide" rel="noopener">Google Search Central: SEO for AI search</a></li></ul>` },
    ],
    faqs: [
      { q: 'What is competitor analysis in SEO?', a: 'It is studying the websites that appear on Google for the searches you want: which keywords they rank for, which pages work best, who links to them, how healthy their website is and whether AI answers name them. Then you use what you learn to improve your own website.' },
      { q: 'How do I find my SEO competitors?', a: 'Search your five to ten most important keywords on Google in Malaysia and note the websites on page 1. The ones that appear for several keywords are your real search competitors. Set aside marketplaces, directories, Wikipedia, forums and social media.' },
      { q: 'What should an SEO competitor analysis include?', a: 'The keywords each competitor is on page 1 for, their best pages, content gaps, where they get links from, their site health and speed, and whether AI tools name them. End with a few clear actions for your own website.' },
      { q: 'Is there a free SEO competitor analysis template?', a: 'Yes. This guide has a free template you can download as a CSV file for Excel or Google Sheets, or copy as a table, with columns for keywords on page 1, top pages, content gaps, backlinks, site health, AI answers and what to do next.' },
      { q: 'Should I copy what my competitors do?', a: 'No. Use them to see what Google already shows, then add what is missing and what only you can offer: your own experience, photos, prices and answers. Google says pages that only reword others add little value.' },
      { q: 'How often should I do an SEO competitor analysis?', a: 'A full one every three months or so is enough for most small businesses, with a quick look at page 1 for your main keywords every month.' },
      { q: 'Can I see which keywords a competitor ranks for?', a: 'Partly for free, by searching your keywords and reading their page titles and headings. For a full list, use a research tool: the Domain overview and Keyword gap tools in XpertForesight show a website\'s keywords and the ones you are missing.' },
    ],
    cta: { pill: 'XpertForesight', title: 'Find your real competitors and your keyword gap', href: '/seo-tools/', label: 'See XpertForesight' },
  },
  {
    // Keyword research (our own research tool, Google Malaysia, 19 Nov 2026): payment gateway malaysia 1,600, payment gateway in malaysia 1,300,
    // malaysia payment gateway 1,300, stripe payment gateway malaysia 90, online payment gateway malaysia 70, cheapest payment gateway malaysia 50,
    // best payment gateway malaysia 40. See the Sources section for the providers' pages and dates checked.
    // We only set up Stripe: never say we have used the other gateways. A provider with no published fees says "fees on request".
    slug: 'payment-gateway-malaysia', tag: 'Payments', art: 'payments', date: '2026-11-19', updated: '2026-12-31',
    h1: 'Payment gateways in Malaysia: fees, methods and how to choose',
    title: 'Payment Gateway in Malaysia: Fees, Methods and How to Choose',
    description: 'Payment gateways in Malaysia compared: fees at Stripe, Billplz, toyyibPay, CHIP, senangPay and HitPay for cards, FPX and e-wallets, plus iPay88, Fiuu and eGHL.',
    card: 'See how payment gateways work and how Malaysians pay. Compare nine gateways, with published fees from six.',
    short: `A payment gateway is the service that takes a customer's payment on your website and sends the money to your bank account. In Malaysia it should accept the ways people here pay: cards, FPX online banking, e-wallets such as Touch 'n Go eWallet, GrabPay, ShopeePay and Boost, and DuitNow QR. Businesses here use gateways such as Stripe, Billplz, toyyibPay, CHIP, senangPay, HitPay, iPay88, Fiuu (formerly Razer Merchant Services) and eGHL. There is no single best one: compare the fee for the way your customers pay, how fast the money reaches you, any yearly fee, the documents you need and how it connects to your website. Fees can change. See the sources below for the dates we checked them.`,
    sections: [
      { id: 'what-is-a-payment-gateway', h: 'What is a payment gateway?', html: `<p>A payment gateway is the part of an online payment that sits between your customer, their bank or e-wallet, and your business. When a customer clicks Pay, the gateway shows the payment page, sends the payment to the right bank or wallet, tells your website whether it worked, and later pays the money into your bank account, minus its fee.</p>
<p>For a business owner, it does four jobs:</p>
<ul class="bcheck"><li><b>Shows the payment page</b> with the payment methods you switched on.</li>
<li><b>Checks the payment</b> with the card network, bank or e-wallet.</li>
<li><b>Tells your website</b> the result, so an order is confirmed or access unlocks.</li>
<li><b>Pays you out</b> on a schedule, called settlement.</li></ul>
<div class="btip"><b>Good to know</b>The gateway's fee is usually taken before the money is paid out, so what reaches your bank is the payment minus the fee. Count that in your prices.</div>` },
      { id: 'payment-methods', h: 'Which payment methods do Malaysians use?', html: `<p>Customers in Malaysia expect more than cards. A good payment page in Malaysia offers most of these:</p>
<h3>Credit and debit cards</h3><p>Visa and Mastercard everywhere, plus MyDebit, the local debit card network, and others such as American Express on some gateways. Cards are also the usual way to pay for subscriptions that renew by themselves.</p>
<h3>FPX online banking</h3><p>FPX lets customers pay straight from their online banking. It is run by PayNet with Malaysian banks (<a href="https://docs.stripe.com/payments/fpx" rel="noopener">Stripe's FPX page</a> explains it). Customers pick their bank, log in and approve. Gateways charge separately for B2C (personal accounts) and B2B (company accounts).</p>
<h3>E-wallets</h3><p>Touch 'n Go eWallet, GrabPay, ShopeePay and Boost are among the e-wallets Malaysian gateways list. Each gateway supports a different set, so check the ones your customers use.</p>
<h3>DuitNow QR</h3><p>DuitNow QR is Malaysia's national QR code standard: one QR code that works with participating banking and e-wallet apps (<a href="https://knowledgebase.paynet.my/hc/en-us/articles/49581289084185-What-is-DuitNow-QR" rel="noopener">PayNet explains it here</a>). Online, the customer scans a QR code shown on the payment page.</p>
<h3>Buy now, pay later</h3><p>Some gateways add instalment options such as Atome or PayLater by Grab. On the pricing pages below, these two are listed at 5% or more per payment, far above most card and FPX fees, so only switch them on if your customers want them.</p>` },
      { id: 'gateways-in-malaysia', h: 'Which payment gateways are used in Malaysia?', html: `<p>These are the gateways businesses in Malaysia most often compare. We set up <b>Stripe</b> for the websites and web apps we build, so we describe the others only from their own published pages. The figures below are standard published rates.</p>
<h3>Stripe</h3><p><b>Methods:</b> cards (domestic and international), FPX, GrabPay and Alipay. <b>Fees until 31 January 2027:</b> 3% + RM1.00 for domestic cards and for FPX, 4% + RM1.00 for international cards, GrabPay 3%. <b>Fees from 1 February 2027:</b> 1.7% + RM0.50 for domestic cards, 1.3% + RM0.50 for FPX, 3.7% + RM0.50 for international cards, GrabPay 2% (<a href="https://support.stripe.com/questions/lower-standard-payment-fees-in-malaysia-from-1-february-2027" rel="noopener">Stripe's notice</a>). Currency conversion, if needed, adds 2% before and after that date. Stripe says it charges no setup, monthly or hidden fees. Subscriptions use Stripe Billing, which adds 0.7% of billing volume (<a href="https://stripe.com/en-my/pricing" rel="noopener">Stripe pricing</a>). <b>May suit:</b> businesses that want one-time payments, subscriptions, payment links, receipts and a billing portal from one provider, or sell to customers abroad. In the <a href="#fees-compared">example below</a>, its FPX fee is higher than at most of the local gateways, before and after the change. Its domestic card fee is the highest of the six until 31 January 2027 and in the middle from 1 February 2027. Stripe asks for your Business Registration Number before you can take FPX (<a href="https://docs.stripe.com/payments/fpx" rel="noopener">Stripe FPX</a>).</p>
<h3>Billplz</h3><p><b>Methods:</b> FPX, cards and e-wallets through DuitNow QR (e-wallets and its Auto-Deduct option need a separate application). <b>Fees, free Basic plan:</b> FPX RM1.25 (B2C), cards in ringgit (MYR) 1.8%, e-wallets 1.5%. A Standard plan at RM999 a year lowers B2C FPX to RM0.75 and MYR cards to 1.5%. Billplz pays out FPX payments the next business day and card payments three business days after the transaction (<a href="https://main.billplz.com/pricing" rel="noopener">Billplz pricing</a>). <b>May suit:</b> businesses that collect mostly by FPX and want a flat fee per payment.</p>
<h3>toyyibPay</h3><p><b>Methods:</b> FPX, cards (with toyyibPay's partners) and DuitNow QR. <b>Fees:</b> on the Standard plan, FPX RM1.00 (B2C) or RM2.00 (B2B). Cards are offered through toyyibPay's partners: local cards 1.50% and foreign cards 3.5%, with a RM100 onboarding fee and RM100 a year from the second year. DuitNow QR is "1.00% or RM 1.00 per transaction", as its page puts it, subject to the provider's approval. Its Santai plan charges RM0.00 for FPX B2C, only for non-profit organisations (<a href="https://www.toyyibpay.com/pricing-plans/" rel="noopener">toyyibPay pricing</a>). <b>May suit:</b> small businesses and non-profits that mainly take FPX.</p>
<h3>CHIP</h3><p><b>Methods:</b> FPX, cards, DuitNow QR and e-wallets (Touch 'n Go, GrabPay, ShopeePay). <b>Fees:</b> FPX RM1.00 (B2C) or RM2.00 (B2B); local credit cards 2.0%, local debit cards 1.0%, foreign cards 3.0%; DuitNow QR 1.0%; e-wallets 1.4%. CHIP says it charges no setup, monthly or annual fees. Its pricing page also says transaction fees are subject to 8% SST, in a note beside its buy now, pay later rates, so ask CHIP which fees it covers (<a href="https://www.chip-in.asia/pricing" rel="noopener">CHIP pricing</a>). <b>May suit:</b> businesses that want low flat FPX fees and no fixed costs.</p>
<h3>senangPay</h3><p><b>Methods:</b> FPX, cards, e-wallets and buy now, pay later. <b>Fees:</b> a yearly plan, Starter RM199 a year (online banking and e-wallets) or Advance RM349 a year (all payment options and API integration), with promotions from time to time. FPX is RM1 or 1.5%, local cards RM0.65 or 2.5%, e-wallets RM0.65 or 1.5%, whichever is higher in each case (<a href="https://senangpay.com/pricing/" rel="noopener">senangPay pricing</a>). <b>May suit:</b> sellers who want payment forms and a product catalogue, including social media sellers without a website.</p>
<h3>HitPay</h3><p><b>Methods:</b> cards, FPX, DuitNow QR and many e-wallets. <b>Online fees:</b> domestic cards 1.2% + RM1, international cards 3% + RM1 (2% more for a foreign currency), FPX RM2.50 per payment, DuitNow 1.2%, WeChat Pay 1.5%, Touch 'n Go 1.9%, GrabPay 2%, ShopeePay 2.2% and Alipay 2.7%. There are no setup or monthly fees. Payment links, invoices, recurring billing and most plugins add 0.2% per payment. The Shopify Payments app adds 0.5% (<a href="https://hitpayapp.com/my/pricing" rel="noopener">HitPay pricing</a>). <b>May suit:</b> businesses that take bigger payments by Malaysian card, because its card fee is a lower percentage with RM1 added (see the example below). Above RM125, the base FPX fee is lower than HitPay's domestic card fee.</p>
<h3>iPay88</h3><p>iPay88 joined the NTT DATA group in 2015 (<a href="https://www.nttdata.com/global/en/news/press-release/2015/september/2015/ipay88-of-malaysia-joins-ntt-data-group" rel="noopener">NTT DATA</a>), and ipay88.com now opens NTT DATA Payment Services' ADAPTIS e-commerce page. <b>Methods:</b> cards including Visa, Mastercard, MyDebit, UnionPay, American Express, Diners Club and JCB, online banking, e-wallets, 0% instalment plans and buy now, pay later (<a href="https://my.nttdatapay.com/en/payment-services/adaptis-e-commerce" rel="noopener">ADAPTIS e-commerce</a>). <b>Fees:</b> on request; no rates are published there.</p>
<h3>Fiuu (formerly Razer Merchant Services)</h3><p>Razer Merchant Services announced its new name, Fiuu, in March 2024 (<a href="https://www.lowyat.net/2024/318327/fiuu-razer-fintech-merchant-services/" rel="noopener">Lowyat.NET</a>). <b>Methods:</b> FPX (B2C and B2B), e-wallets, DuitNow, Apple Pay, Google Pay, instalments and buy now, pay later, and it says it offers over 110 payment methods across Southeast Asia (<a href="https://fiuu.com/" rel="noopener">Fiuu</a>). <b>Fees:</b> on request.</p>
<h3>eGHL</h3><p>eGHL is the online payment gateway of GHL Systems, which became NTT DATA Payment Services in November 2024 (<a href="https://fintechnews.my/50468/payments-remittance-malaysia/ntt-data-adaptis/" rel="noopener">Fintech News Malaysia</a>). Its Shopify app is now listed as ADAPTIS Payment Gateway (eGHL) (<a href="https://apps.shopify.com/eghl-payment-gateway" rel="noopener">Shopify App Store</a>). <b>Fees:</b> on request; we found no published rates.</p>` },
      { id: 'fees-compared', h: 'Payment gateway fees compared', html: `<p>Published fees use two shapes: a flat amount per payment (like RM1.00), or a percentage, sometimes with a small amount added. Flat fees cost the same on a big payment as on a small one; percentages grow with the payment. That is why the cheapest payment gateway in Malaysia depends on how your customers pay and how much they spend.</p>
<div class="btable" tabindex="0" role="region" aria-label="Published payment gateway fees in Malaysia"><table><thead><tr><th scope="col">Gateway</th><th scope="col">Malaysian cards</th><th scope="col">FPX (B2C)</th><th scope="col">E-wallets and DuitNow QR</th><th scope="col">Fixed fees</th></tr></thead><tbody>
<tr><th scope="row">Stripe until 31 January 2027</th><td>3% + RM1.00</td><td>3% + RM1.00</td><td>GrabPay 3%</td><td>None (Billing 0.7% for subscriptions)</td></tr>
<tr><th scope="row">Stripe from 1 February 2027</th><td>1.7% + RM0.50</td><td>1.3% + RM0.50</td><td>GrabPay 2%</td><td>None (Billing 0.7% for subscriptions)</td></tr>
<tr><th scope="row">Billplz Basic</th><td>1.8% (MYR)</td><td>RM1.25</td><td>E-wallets 1.5%</td><td>None (Standard plan RM999 a year)</td></tr>
<tr><th scope="row">toyyibPay Standard</th><td>1.50% (through partners)</td><td>RM1.00</td><td>DuitNow QR 1.00% or RM1.00</td><td>Cards: RM100 onboarding, RM100 a year from year two</td></tr>
<tr><th scope="row">CHIP</th><td>Credit 2.0%, debit 1.0%</td><td>RM1.00</td><td>E-wallets 1.4%, DuitNow QR 1.0%</td><td>None (ask about 8% SST)</td></tr>
<tr><th scope="row">senangPay</th><td>2.5%, at least RM0.65</td><td>1.5%, at least RM1</td><td>1.5%, at least RM0.65</td><td>RM199 or RM349 a year</td></tr>
<tr><th scope="row">HitPay</th><td>1.2% + RM1</td><td>RM2.50</td><td>DuitNow 1.2%, e-wallets 1.5% to 2.7%</td><td>None (links, invoices and most plugins add 0.2%, Shopify 0.5%)</td></tr>
<tr><th scope="row">iPay88, Fiuu, eGHL</th><td colspan="4">Fees on request</td></tr>
</tbody></table></div>
<h3>An example with real numbers</h3>
<p>Here is what one payment would cost at those published rates, before any SST or software fees. It is arithmetic, not a quote.</p>
<div class="btable" tabindex="0" role="region" aria-label="Example fee on one payment"><table><thead><tr><th scope="col">Gateway</th><th scope="col">RM100 by FPX</th><th scope="col">RM1,000 by FPX</th><th scope="col">RM100 by Malaysian credit card</th><th scope="col">RM1,000 by Malaysian credit card</th></tr></thead><tbody>
<tr><th scope="row">Stripe until 31 January 2027</th><td>RM4.00</td><td>RM31.00</td><td>RM4.00</td><td>RM31.00</td></tr>
<tr><th scope="row">Stripe from 1 February 2027</th><td>RM1.80</td><td>RM13.50</td><td>RM2.20</td><td>RM17.50</td></tr>
<tr><th scope="row">Billplz Basic</th><td>RM1.25</td><td>RM1.25</td><td>RM1.80</td><td>RM18.00</td></tr>
<tr><th scope="row">toyyibPay Standard</th><td>RM1.00</td><td>RM1.00</td><td>RM1.50</td><td>RM15.00</td></tr>
<tr><th scope="row">CHIP</th><td>RM1.00</td><td>RM1.00</td><td>RM2.00</td><td>RM20.00</td></tr>
<tr><th scope="row">senangPay</th><td>RM1.50</td><td>RM15.00</td><td>RM2.50</td><td>RM25.00</td></tr>
<tr><th scope="row">HitPay</th><td>RM2.50</td><td>RM2.50</td><td>RM2.20</td><td>RM13.00</td></tr>
</tbody></table></div>
<div class="btip"><b>Before you compare</b>Add any yearly or onboarding fee, check which plan the rate belongs to, and ask about SST, refund fees and chargeback fees. Check the provider's latest fees before you sign up.</div>` },
      { id: 'how-to-choose', h: 'How to choose a payment gateway', html: `<p>Start from your customers, not from the gateway. Then check these points for each one you consider:</p>
<ul><li><b>Fees for the methods your customers use.</b> If most pay by FPX, a flat FPX fee matters most. If most pay by card, compare card percentages. Work it out with your own average payment, like the example above.</li>
<li><b>Payment methods.</b> Make sure the cards, banks and e-wallets your customers use are included, and whether some need a separate application.</li>
<li><b>Settlement time.</b> How soon the money reaches your bank. Published examples range from the next business day to several business days, and can differ by method.</li>
<li><b>Setup, monthly and yearly fees.</b> Some gateways have none, some charge a yearly plan, some charge to switch on cards.</li>
<li><b>Documents needed.</b> Expect to be asked for your SSM registration, a bank account in the business name (or the owner's name for a sole proprietor), the owner's IC and a website or page that shows your terms and refund policy. senangPay, for example, lists bank statements, proof of address and policy pages (<a href="https://guide.senangpay.com/required-documents-to-register" rel="noopener">senangPay documents</a>), and HitPay asks for an SSM Business Profile (<a href="https://docs.hitpayapp.com/onboarding/requirements-my" rel="noopener">HitPay requirements</a>).</li>
<li><b>Subscriptions.</b> If customers pay every month, check that the gateway supports payments that renew by themselves, and with which methods.</li>
<li><b>How it connects.</b> Plugins for your shop platform, payment links, or an API for a custom website or web app.</li></ul>
<div class="btip"><b>Avoid this</b>Do not pick on the lowest headline rate alone. A gateway that is cheaper on cards can cost more on FPX, and a low rate can sit behind a yearly fee.</div>` },
      { id: 'how-it-connects', h: 'How does a gateway connect to a website?', html: `<p>There are four common ways, from simplest to most flexible:</p>
<ol><li><b>Payment link.</b> The gateway gives you a link to its own payment page. You put it on a button or send it in a message. No code on your website.</li>
<li><b>Plugin.</b> For shop platforms and website builders, many gateways offer a plugin you switch on and fill in with your account keys.</li>
<li><b>Hosted checkout page.</b> Your website asks the gateway to open a payment page for this exact order, the customer pays there and comes back to your website. The price is set on your server, so nobody can change it in the browser.</li>
<li><b>Embedded form or API.</b> The payment form sits inside your own page. This gives the most control, and needs the most care.</li></ol>
<p>Whichever way you choose, your website should only treat an order as paid when the gateway confirms it. Gateways do this with a message to your server, called a webhook, which your server checks before it confirms the order or unlocks access.</p>` },
      { id: 'security-basics', h: 'Is a payment gateway safe for your customers?', html: `<p>A good set up keeps the risky part away from your website. Card payments must follow a security standard called PCI DSS. <a href="https://docs.stripe.com/security/guide" rel="noopener">Stripe explains</a> that a business that handles card details itself can face more than 300 security controls, while low risk integrations send the payment details straight to Stripe without passing through the business's servers.</p>
<ul class="bcheck"><li><b>Use a hosted payment page.</b> The customer types their card details on the gateway's own page, so the details never touch your website.</li>
<li><b>Use HTTPS everywhere.</b> Check the connection details in your browser for both your website and the payment pages.</li>
<li><b>Keep secret keys on the server.</b> Never put a gateway's secret key in your website's pages.</li>
<li><b>Check every webhook.</b> Confirm it really came from the gateway before you mark an order as paid.</li>
<li><b>Keep your own records small.</b> Store the order and the gateway's payment reference, never full card numbers.</li></ul>
<p>Read how we build websites in layers in <a href="/website-development/#secure">website development</a>.</p>` },
      { id: 'how-we-set-up-stripe', h: 'How we set up Stripe payments', html: `<p>For the websites and web apps we build, we set up Stripe. seoxpert.my uses Stripe to take card and FPX payments only. Your customers pay on Stripe's own secure payment page, and your website never sees their card details.</p>
<ul class="bcheck"><li><b>Card and FPX</b> on one payment page, with GrabPay on request</li>
<li><b>One-time payments</b> for a product, a service or a booking</li>
<li><b>Subscriptions</b> that renew monthly or yearly by card (FPX and GrabPay are for single payments)</li>
<li><b>Payment links</b> you can send in a message</li>
<li><b>Receipts by email</b> from Stripe, and a billing portal where customers change their card or plan</li>
<li><b>Prices checked on the server</b> and every payment confirmed by a checked webhook before an order or access goes through</li></ul>
<p>Payments, logins and dashboards are quoted on their scope. See <a href="/web-app-development-malaysia/">web app and payment gateway development in Malaysia</a>. For a business website, our website design packages start from ${px(starter)}: see the <a href="/packages/">packages and prices</a>. Online shops and booking systems get their own quote.</p>` },
      { id: 'sources', h: 'Where these fees come from', html: `<p>We checked the published rates of all six gateways, and Stripe's notice of its lower fees, on 31 December 2026. Fees and plans change, so check the latest version before you sign up.</p>
<ul><li><a href="https://stripe.com/en-my/pricing" rel="noopener">Stripe pricing, Malaysia</a> and <a href="https://stripe.com/en-my/pricing/local-payment-methods" rel="noopener">Stripe local payment methods pricing</a></li>
<li><a href="https://support.stripe.com/questions/lower-standard-payment-fees-in-malaysia-from-1-february-2027" rel="noopener">Stripe: lower standard payment fees in Malaysia from 1 February 2027</a></li>
<li><a href="https://docs.stripe.com/payments/fpx" rel="noopener">Stripe: FPX payments</a> and <a href="https://docs.stripe.com/payments/grabpay" rel="noopener">Stripe: GrabPay payments</a></li>
<li><a href="https://main.billplz.com/pricing" rel="noopener">Billplz pricing</a></li>
<li><a href="https://www.toyyibpay.com/pricing-plans/" rel="noopener">toyyibPay pricing plans</a></li>
<li><a href="https://www.chip-in.asia/pricing" rel="noopener">CHIP pricing</a></li>
<li><a href="https://senangpay.com/pricing/" rel="noopener">senangPay pricing</a></li>
<li><a href="https://hitpayapp.com/my/pricing" rel="noopener">HitPay pricing, Malaysia</a></li>
<li><a href="https://my.nttdatapay.com/en/payment-services/adaptis-e-commerce" rel="noopener">NTT DATA Payment Services: ADAPTIS e-commerce</a> (where ipay88.com leads)</li>
<li><a href="https://fiuu.com/" rel="noopener">Fiuu</a> and <a href="https://apps.shopify.com/eghl-payment-gateway" rel="noopener">ADAPTIS Payment Gateway (eGHL) on the Shopify App Store</a></li>
<li><a href="https://knowledgebase.paynet.my/hc/en-us/articles/49581289084185-What-is-DuitNow-QR" rel="noopener">PayNet: What is DuitNow QR?</a></li>
<li><a href="https://docs.stripe.com/security/guide" rel="noopener">Stripe: integration security guide</a></li></ul>` },
    ],
    faqs: [
      { q: 'What is the cheapest payment gateway in Malaysia?', a: 'It depends on how your customers pay. For FPX, CHIP and toyyibPay (Standard plan) publish a flat RM1.00 per B2C payment, and Billplz RM0.75 on its Standard plan, which costs RM999 a year. For cards, the published percentages differ by gateway and plan. Work it out with your own average payment and add any yearly fee. Check the latest rates before you choose.' },
      { q: 'Does Stripe work in Malaysia?', a: 'Yes. Businesses in Malaysia can take cards, FPX and GrabPay with Stripe. Until 31 January 2027, its published fees are 3% + RM1.00 for domestic cards and FPX and 3% for GrabPay. From 1 February 2027, they are 1.7% + RM0.50 for domestic cards, 1.3% + RM0.50 for FPX and 2% for GrabPay. There is no setup or monthly fee. Stripe asks for a Business Registration Number before you can take FPX.' },
      { q: 'Do I need SSM registration to use a payment gateway?', a: 'Usually, yes. Most gateways ask for your SSM registration, a bank account in the business name (or the owner\'s name for a sole proprietor) and the owner\'s IC. Check each gateway\'s own list of documents before you apply.' },
      { q: 'Can customers pay a subscription with FPX?', a: 'Not with Stripe: FPX and GrabPay are for single payments, so subscriptions renew by card. Other gateways have their own rules, so ask before you choose.' },
      { q: 'Will my website see my customers\' card details?', a: 'Not if you use a hosted payment page. The customer types their card details on the gateway\'s own page, and your website only receives the result.' },
      { q: 'Which payment gateway does SEOXpert set up?', a: 'Stripe, with card and FPX (GrabPay on request), one-time payments, subscriptions, payment links, receipts and a billing portal. seoxpert.my itself takes card and FPX only.' },
    ],
    cta: { pill: 'Payments', title: 'Stripe payments set up on your website or web app', href: '/web-app-development-malaysia/', label: 'Web app development' },
  },
  {
    slug: 'cloud-hosting-malaysia', tag: 'Cloud hosting', art: 'cloud', date: '2026-11-15', updated: '2026-12-27',
    h1: 'Cloud hosting in Malaysia: what it is, and when it is free',
    title: 'Cloud Hosting in Malaysia: What It Is and When It Is Free',
    description: 'Cloud hosting in Malaysia in plain words: what it is, how it differs from shared hosting, what to check before you pay, and when free cloud hosting is real.',
    card: 'What cloud hosting is, how it differs from shared hosting, and when free cloud hosting is real.',
    short: `Cloud hosting keeps your website on a network of many computers instead of one, so it stays fast and online even when one of them has a problem or many people visit at once. Free cloud hosting is real, but it usually comes with limits or as part of another service. At SEOXpert, free high speed cloud hosting is included with every paid XpertRank plan on websites we build${offerOn() ? `, and every website we build that is ordered by ${offer.endsText} gets ${hostMonths} months of free high speed cloud hosting` : ''}. We do not sell hosting on its own.`,
    sections: [
      { id: 'what-is-cloud-hosting', h: 'What is cloud hosting?', html: `<p>Every website lives on a computer that is always switched on and connected to the internet. That computer is called a server, and renting space on one is called hosting.</p>
<p>With older kinds of hosting, your website sits on one server in one building. With <b>cloud hosting</b>, your website is kept on a network of many servers, often in many places. When someone opens your website, the network answers from a server that is close to them and free to respond.</p>
<p>For a business owner, that means three things:</p>
<ul class="bcheck"><li><b>Speed.</b> Pages are sent from a place near the visitor, so they open quickly.</li>
<li><b>Staying online.</b> If one server has a problem, another one answers instead.</li>
<li><b>Room to grow.</b> A busy day, such as a sale or a post that gets shared, does not slow the website down the way it can on one small server.</li></ul>` },
      { id: 'cloud-vs-shared', h: 'Cloud hosting compared with shared hosting', html: `<p>Shared hosting is the most common cheap hosting. Your website shares one server with many other websites. It works, and for a small website it can be enough, but you share the speed too: when a neighbour is busy, your website can slow down.</p>
<div class="btable" tabindex="0" role="region" aria-label="Shared hosting compared with cloud hosting"><table><thead><tr><td></td><th scope="col">Shared hosting</th><th scope="col">Cloud hosting</th></tr></thead><tbody>
<tr><th scope="row">Where the website lives</th><td>One server, shared with many websites</td><td>A network of many servers</td></tr>
<tr><th scope="row">If a server has a problem</th><td>The website can go offline</td><td>Another server answers</td></tr>
<tr><th scope="row">Busy days</th><td>Can slow down</td><td>Handles more visitors at once</td></tr>
<tr><th scope="row">Visitors far away</th><td>Everyone is served from one place</td><td>Served from a place near them</td></tr>
</tbody></table></div>
<p>Neither kind makes a badly built website fast. Heavy pictures and too many add-ons slow a website down on any hosting. Good hosting and a well built website work together. See how we build for speed in <a href="/website-development/">website development</a>.</p>` },
      { id: 'what-to-check', h: 'What to check in cloud hosting in Malaysia', html: `<p>Hosting plans are sold with long lists of technical words. These are the questions that matter for a business website in Malaysia:</p>
<ul><li><b>Is your website served from somewhere near your customers?</b> A network with a location in or near Malaysia answers local visitors faster. This matters more than where the hosting company has its office.</li>
<li><b>Is the security certificate included?</b> It lets your site use HTTPS. Without it, browsers warn visitors that the website is not secure. Open the site and check the connection details in your browser.</li>
<li><b>Are backups made for you?</b> Ask how often, and how you get a copy back if something breaks.</li>
<li><b>Who watches if the website goes offline?</b> Many plans leave that to you.</li>
<li><b>What does it cost after the first year?</b> Some plans are cheap at the start and renew at a much higher price. Read the renewal price before you pay.</li>
<li><b>Who do you call when something breaks?</b> With hosting bought on its own, the answer is often you.</li></ul>
<div class="btip"><b>Good to know</b>Your domain name (your address, like yourbusiness.com.my) and your hosting are two different things. Both have renewal dates, and a website goes offline if either one runs out.</div>` },
      { id: 'free-cloud-hosting', h: 'Is free cloud hosting real?', html: `<p>Yes, but it helps to know which kind you are looking at.</p>
<h3>Free plans from hosting companies</h3>
<p>Some cloud companies offer a free plan. These are real and can be very good, but they are made for people who can set up and look after a website themselves. They usually have limits, and there is nobody to call when something goes wrong.</p>
<h3>Free hosting that comes with another service</h3>
<p>Here the hosting is included in something else you pay for, such as a website build or a monthly SEO plan. You do not pay for it separately, and the people who built the website also look after where it lives.</p>
<p>That second kind is how we do it${offerOn() ? `. Every website we build that is ordered by ${offer.endsText} gets <b>${hostMonths} months of free high speed cloud hosting</b>. After that, the hosting stays free while you keep a paid XpertRank plan, and if you stop XpertRank during those ${hostMonths} months, your hosting still runs until they end` : ': websites we build get free high speed cloud hosting with every paid XpertRank plan'}. ${buyer.handover} See the <a href="/packages/">packages and prices</a>.</p>
<div class="btip"><b>Before you choose free</b>Ask what happens when the free period ends, what the limits are, and who fixes it if the website goes down. Free hosting with nobody looking after it can cost more in lost customers than paid hosting.</div>` },
      { id: 'hosting-and-google', h: 'Does hosting help you rank on Google?', html: `<p>Hosting alone does not put a website on page 1, and nobody can promise that. But it does affect two things Google and your visitors both care about:</p>
<ul><li><b>Speed.</b> Google measures how quickly real pages load, and uses it as one of many signals. Visitors also leave slow pages, especially on mobile data.</li>
<li><b>Being online.</b> A website that is often down cannot be visited by customers or read by Google.</li></ul>
<p>The words on your pages and how well they answer what people search for still matter most. Read our <a href="/blog/seo-malaysia-guide/">guide to SEO in Malaysia</a> for the full picture.</p>` },
      { id: 'how-we-do-it', h: 'How SEOXpert includes cloud hosting', html: `<p>We build websites and look after them every month. We do not sell hosting on its own. For websites we build, the hosting is part of the service:</p>
<ul class="bcheck"><li>High speed cloud hosting, included with every paid XpertRank plan${offerOn() ? `, and for the first ${hostMonths} months with the launch offer` : ''}</li>
<li>Backups, uptime watch and security, included</li>
<li>Your domain and SSL certificate renewal dates shown in your XpertInsight dashboard, with a warning when one is close</li>
<li>Speed checked with Google's own speed scores, on phone and computer</li>
<li>One team for the website, the hosting and the monthly SEO work</li></ul>
${careTable}
<p>See our <a href="/website-maintenance/">website maintenance services</a> for what each plan does every month, or read <a href="/blog/website-maintenance-malaysia/">what website maintenance costs in Malaysia</a>.</p>` },
    ],
    faqs: [
      { q: 'What is cloud hosting in simple words?', a: 'Your website is kept on a network of many computers instead of one, so it loads from a place near each visitor and stays online if one computer has a problem.' },
      { q: 'Is cloud hosting better than shared hosting?', a: 'For most business websites, yes: it handles busy days better and is less likely to go offline. A small website can still run well on shared hosting if it is built well.' },
      { q: 'Is free cloud hosting safe to use?', a: 'It can be. Check the limits, what happens when the free period ends, and who fixes the website if it goes down.' },
      { q: 'Does SEOXpert sell cloud hosting on its own?', a: 'No. High speed cloud hosting is included with every paid XpertRank plan, for websites we build.' },
      { q: 'Does my hosting need to be in Malaysia?', a: 'Not exactly. What matters is that your website is served from a place near your customers. A cloud network with a location in or near Malaysia does that.' },
    ],
    cta: { pill: 'XpertRank', title: 'High speed cloud hosting, included with your website care', href: '/packages/', label: 'See packages and prices' },
    related: ['website-maintenance-malaysia', 'website-design-price-malaysia', 'register-domain-name-malaysia'],
  },
  {
    // Timings come only from Google's own help pages, read again on 31 Dec 2026. Google removed its "four months to a year" line in 2026: never quote it as current.
    // The 30 days is about a new profile showing consistently, never about its position.
    slug: 'local-seo-malaysia', tag: 'Local SEO', art: 'local', date: '2026-11-11', updated: '2026-12-31',
    h1: 'Local SEO in Malaysia: how to be found in your area',
    title: 'Local SEO in Malaysia: How to Be Found in Your Area',
    description: 'Local SEO in Malaysia in six steps: what you can do for free, what Google says about timing, and when it makes sense to hire someone.',
    card: 'A step by step guide to help people near you find your business on Google and Google Maps.',
    short: 'Local SEO is the work of helping people near you find your business when they search with a place in mind, such as a service in Kuala Lumpur, Selangor or Petaling Jaya, or simply "near me". It comes down to six steps: say clearly where you work, complete your Google Business Profile, keep your details the same everywhere, earn real reviews, give each service something useful to say, and make it easy to get in touch. A small local business can probably do much of this itself. There is no fixed time for it to work, so think in months, not days.',
    sections: [
      { id: 'what-is-local-seo', h: 'What local SEO means, and who needs it', html: `<p>Some searches are about a topic, like "how to clean an air conditioner". Others are about a place: "aircon service Petaling Jaya", "tuition centre near me", "dentist open now". For the second kind, Google shows results in two places: a map with a short list of businesses, and the normal list of websites below it. Our <a href="/blog/keyword-research-seo-malaysia/">keyword research guide</a> shows how to find the place words your customers search with.</p>
<p>Local SEO is the work that helps your business appear in both. It matters most if customers come to you, or you go to them:</p>
<ul><li>Shops, restaurants, cafes and salons</li><li>Clinics, dentists and other health services</li><li>Tuition centres, schools and studios</li><li>Contractors, repair services, movers and cleaners</li><li>Professional offices such as lawyers and accountants</li></ul>
<p>If you sell only online to customers anywhere, normal SEO matters more. Start with our <a href="/blog/seo-malaysia-guide/">guide to SEO in Malaysia</a>.</p>` },
      { id: 'how-google-picks', h: 'How does Google choose local results?', html: `<p><a href="https://support.google.com/business/answer/7091" rel="noopener">Google explains</a> that local results are based mainly on three things. Knowing them shows you where to put your effort.</p>
<h3>Relevance</h3><p>How well your business matches what was searched. If someone searches "wedding cake" and your profile and website only say "bakery", Google has less to go on. Describe what you actually offer, in the words customers use.</p>
<h3>Distance</h3><p>How far your business is from the person searching, or from the place they named. You cannot change where you are, but you can say clearly which areas you cover.</p>
<h3>Prominence</h3><p>How well known and trusted your business looks. Reviews, mentions on other websites and a website with real, useful content all add to it.</p>
<div class="btip"><b>Good to know</b>Nobody can pay Google to rank higher in the free local results.</div>` },
      { id: 'say-where-you-work', h: '1. Say clearly where you work', html: `<p>Google cannot guess your area, and neither can a customer who lands on your website. Write it in plain words, in the places people look:</p>
<ul><li><b>Your home page.</b> One clear sentence near the top: what you do and where.</li>
<li><b>Each service page.</b> Mention the areas that service covers, naturally, once or twice.</li>
<li><b>Your contact page and footer.</b> Your address if customers visit you, or your service area if you go to them.</li></ul>
<p>A sentence like "We repair and service air conditioners for homes and offices in Petaling Jaya and the rest of Selangor" tells both people and search engines exactly what they need to know. Compare that with "We provide quality solutions for all your needs", which says nothing.</p>
<div class="btip"><b>Avoid this</b>Do not copy the same page twenty times with only the town name changed. Pages like that add nothing for the reader, and search engines are built to ignore them. Only name places you really serve, and give each page something real to say.</div>` },
      { id: 'google-business-profile', h: '2. Complete your Google Business Profile', html: `<p>A Google Business Profile is the box with your name, hours, phone number, photos and reviews that shows on Google Search and Google Maps. It is free from Google, and for local searches it is often the first thing a customer sees.</p>
<h3>Setting it up</h3>
<ol><li>Sign in to Google Business Profile with the Google account you want to own it. Use a business account you will keep, not a staff member's personal one.</li>
<li>Search for your business name. If a profile already exists, claim it instead of making a second one.</li>
<li>Choose your <b>main category</b> carefully. It is one of the strongest signals of what you do. Pick the most specific one that fits, then add a few extra categories if they are true.</li>
<li>Add your address if customers visit you. If you travel to customers and do not receive them at your premises, set a service area and hide the address.</li>
<li>Verify the profile. Google offers different ways to confirm you are the owner, and you need to finish this step before the profile goes fully live.</li></ol>
<p>Want every step in detail, including claiming a profile someone else manages and what a verification video should show? Read our <a href="/blog/google-business-profile-malaysia/">step-by-step guide to creating and verifying a Google Business Profile</a>.</p>
<h3>Filling it in properly</h3>
<ul><li><b>Hours,</b> including special hours for public holidays and festive seasons, so nobody turns up to a closed door.</li>
<li><b>Phone number and website,</b> the same as on your website.</li>
<li><b>Services or products,</b> listed one by one with short descriptions.</li>
<li><b>Real photos</b> of your work, your team and your premises. Customers trust real pictures far more than stock images.</li>
<li><b>A short description</b> in plain words: what you do, who it is for and where.</li></ul><p>If your business qualifies, the <a href="/packages/">Starter, Business and Growth packages</a> include help setting up a Google Business Profile. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes. Want help with the rest? See our <a href="/seo-services-malaysia/">local SEO services in Malaysia</a>, or read <a href="#diy-or-hire">what to do yourself and when to hire someone</a>.</p>` },
      { id: 'same-details-everywhere', h: '3. Keep your details the same everywhere', html: `<p>Your business name, address and phone number appear in many places: your website, your Google profile, your Facebook page, map apps, directories and old listings you may have forgotten about. When they disagree, both customers and search engines become less sure which one is right.</p>
<ul class="bcheck"><li>Write your name, address and phone number once, exactly as you want them, and use that version everywhere.</li>
<li>Search for your business name and old phone numbers to find listings that need updating.</li>
<li>When you move or change numbers, update your website and Google profile first, then the rest.</li>
<li>Follow <a href="https://support.google.com/business/answer/12756178?hl=en" rel="noopener">Google's steps for duplicate profiles</a>. If you created a second profile by mistake, check which one to remove. If both profiles are on Google Maps for the same business, suggest an edit there to request a merge.</li></ul>` },
      { id: 'real-reviews', h: '4. Earn real reviews, and reply to them', html: `<p>Reviews help people choose between businesses that look similar, and they are part of how prominent your business appears. Give every customer the same invitation, whether their experience was good or bad.</p>
<h3>How to ask</h3>
<ul><li>Ask for an honest review at the same point each time, such as after you complete an order.</li>
<li>Send the direct review link from your Google profile, so it takes one tap.</li>
<li>Keep the message short and personal, for example: "Thank you for choosing us. If you have a minute, a short review on Google would help other customers find us."</li></ul>
<h3>How to reply</h3>
<p>Reply to every review, good or bad. Thank people by name for good ones. For a bad one, stay calm, say sorry for the experience, and offer to sort it out privately. Future customers read the replies as much as the reviews.</p>
<div class="btip"><b>Never do this</b>Do not buy reviews, write your own, or offer discounts or gifts in return for reviews. All of these go against Google's rules, can get reviews removed, and customers often spot them.</div>` },
      { id: 'useful-content', h: '5. Give each service something useful to say', html: `<p>A website with one short page about everything gives Google very little to match against. A page for each main service, written for the customer, gives it much more.</p>
<p>A good service page answers the questions a customer has before they call:</p>
<ul><li>What exactly do you do, and what is not included?</li><li>Which areas do you cover?</li><li>How does it work, step by step?</li><li>What do customers usually ask before they book?</li><li>How do they get in touch, and how soon will you reply?</li></ul>
<p>Add real photos of real jobs where you can. A blog helps too: short posts that answer the questions customers ask you every week keep giving Google something new and useful to find.</p>` },
      { id: 'make-contact-easy', h: '6. Make it easy to get in touch', html: `<p>A local search usually ends with a call, a message or directions. Every extra step between a search and a conversation loses customers.</p>
<ul class="bcheck"><li>A phone number people can tap to call on a phone</li><li>A WhatsApp button, since that is how many people prefer to reach a business</li><li>A short contact form for people who would rather write</li><li>Your opening hours, near the contact details</li><li>A website that loads quickly on mobile data</li></ul>
<p>Starter, Business and Growth include a WhatsApp button and a contact page. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes. See <a href="/website-design/">website design in Malaysia</a>.</p>` },
      { id: 'how-long', h: 'How long does local SEO take?', html: `<p>There is no fixed time. On help pages we checked on 31 December 2026, Google gives times for single steps, not for local SEO as a whole. They range from minutes for most changes to your profile to several months for some changes to a website.</p>
<div class="btable" tabindex="0" role="region" aria-label="The six local SEO steps: who can do them, cost and timing"><table><thead><tr><th scope="col">Step</th><th scope="col">What you do</th><th scope="col">Who can do it</th><th scope="col">Cost in money</th><th scope="col">When you may notice something</th></tr></thead><tbody>
<tr><th scope="row">1. Your area</th><td>Write where you work on your home, service and contact pages</td><td>You, or whoever looks after your website</td><td>Google charges nothing. Your web person may charge</td><td>A few hours to several months, <a href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide" rel="noopener">Google's range for website changes</a></td></tr>
<tr><th scope="row">2. Google profile</th><td>Create or claim it, verify it and fill it in</td><td>You</td><td>Free</td><td><a href="https://support.google.com/business/answer/7107242?hl=en" rel="noopener">Verification reviews</a> take up to 5 business days, rarely longer. A new profile can take <a href="https://support.google.com/business/answer/2911778?hl=en" rel="noopener">up to 30 days to show consistently</a></td></tr>
<tr><th scope="row">3. Same details</th><td>Correct your name, address and phone number wherever they appear</td><td>You</td><td>Free on your Google profile. Other listings set their own terms</td><td>Google usually reviews <a href="https://support.google.com/business/answer/3038311?hl=en" rel="noopener">profile changes</a> within 10 minutes, but it can take up to 30 days</td></tr>
<tr><th scope="row">4. Reviews</th><td>Send your review link and reply to what people write</td><td>You or your staff</td><td>Free. Never pay for a review</td><td>Google's checks can hold a new review back for <a href="https://support.google.com/business/answer/10313341?hl=en" rel="noopener">a few days</a>. <a href="https://support.google.com/business/answer/3474050?hl=en" rel="noopener">Your replies</a> are usually checked within 10 minutes, but it can take up to 30 days</td></tr>
<tr><th scope="row">5. Service pages</th><td>Write a useful page for each main service</td><td>You, a writer or an SEO company</td><td>Nothing if you write and add them yourself. Otherwise, ask for a price</td><td>The same range as step 1</td></tr>
<tr><th scope="row">6. Easy contact</th><td>Add a tap to call number, a WhatsApp button and your hours</td><td>You, or whoever looks after your website</td><td>Google charges nothing. Your web person may charge</td><td>The buttons work as soon as they are live on your website</td></tr>
</tbody></table></div>
<p>A new profile can take up to 30 days to appear consistently. That does not tell you how high it will show, which still depends on <a href="#how-google-picks">relevance, distance and prominence</a>.</p>
<p>For website changes, Google suggests waiting a few weeks before you judge them. It also says some changes make no noticeable difference. If that happens, improve the page and try again.</p>` },
      { id: 'diy-or-hire', h: 'Do it yourself or hire someone?', html: `<p>Google says that if you run a small local business, you can <a href="https://developers.google.com/search/docs/fundamentals/do-i-need-seo" rel="noopener">probably do much of the work yourself</a>. Start by <a href="/blog/google-business-profile-malaysia/">setting up your Google Business Profile</a>, because it is free and nobody knows your business better than you do.</p>
<h3>Do it yourself if</h3><ul><li>You can set aside time to ask for reviews, reply to them and keep your hours and photos current.</li>
<li>You are happy to write about your own services.</li>
<li>You can change the words on your website, or someone already does that for you.</li></ul>
<h3>Hire someone if</h3><ul><li>You do not have the time.</li>
<li>Your website needs technical fixes, keyword research or more writing than you can do yourself.</li>
<li>You are planning a new website or a redesign. Google calls that a great time to hire and says that, for a redesign, the earlier the better.</li></ul>
<h3>Before you pay anyone</h3>
<ul class="bcheck"><li>Ask what they will change and why, and ask to see every change.</li>
<li>Ask what results they expect, by when, and how they will measure them. Expect an estimate, not a guarantee.</li>
<li>Get <a href="https://support.google.com/business/answer/7163406?hl=en" rel="noopener">the services and their costs in writing</a>.</li>
<li>Walk away if they guarantee first place. Google says no one can.</li></ul>
<h3>What we do, and for whom</h3>
<p>Our <a href="/seo-services-malaysia/">monthly SEO services in Malaysia</a>, called XpertRank, are only for websites and landing pages we build. They cost ${px(basic)} to ${px(elite)} a month${rankNote(true)}. Which plan fits depends on the size of your website, and your plan renews monthly or yearly until you cancel.</p>
<p>XpertRank covers your website: target keywords, on-page edits, new blog posts and a weekly technical audit.</p>
<p>${shop.outside}</p>` },
      { id: 'is-it-working', h: 'How to tell if it is working', html: `<p>You do not need expensive tools to see whether local SEO is helping. Two free tools from Google cover most of it:</p>
<ul><li><b>Google Business Profile performance</b> shows how many people found your profile, and how often people tapped Call, requested directions or clicked through to your website. See <a href="/blog/google-business-profile-malaysia/#performance">what the Business Profile Performance numbers mean</a>.</li>
<li><b>Google Search Console</b> shows which searches your website appeared for and how often people clicked.</li></ul>
<p>The simplest check of all: ask every new customer how they found you, and keep a note. Then compare the numbers month by month, not day by day.</p>` },
      { id: 'mistakes', h: 'Common local SEO mistakes to avoid', html: `<ul><li><b>A half finished Google profile</b> with no hours, no photos and the wrong category.</li>
<li><b>Different phone numbers</b> on the website, Google and Facebook.</li>
<li><b>Stuffing town names</b> into every sentence, or making copies of one page for many towns.</li>
<li><b>Ignoring reviews,</b> especially the unhappy ones.</li>
<li><b>A website that is slow or hard to use on a phone,</b> which is where most local searches happen.</li>
<li><b>Never updating anything,</b> so holiday hours, prices and photos go out of date.</li></ul>` },
    ],
    faqs: [
      { q: 'If I hire someone, who should own my Google Business Profile?', a: 'You should. Add the person or company as a manager with their own Google Account, so you never share your password. <a href="https://support.google.com/business/answer/3403100?hl=en" rel="noopener">Google says</a> managers can do most jobs, but only owners can add or remove users or remove the profile.' },
      { q: 'Can I ask Google to look at my changed page sooner?', a: 'You can ask, but it may not be quick. If you are an owner or full user of your website in Google Search Console, use its URL Inspection tool. <a href="https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl" rel="noopener">Google says</a> a visit can take from a few days to a few weeks, asking again for the same page does not speed it up, and a visit does not guarantee the page will show.' },
      { q: 'Do I need a website for local SEO?', a: 'A Google Business Profile can work alone, but a clear website gives Google and customers far more to go on: what you do, where you work and how to reach you.' },
      { q: 'Should I list every town on my website?', a: 'No. Name the places you really serve, and give each page something useful to say. A long list of towns with nothing behind it does not help.' },
      { q: 'Can I show on Google Maps without a shop address?', a: 'Yes. If you travel to your customers, you can set a service area in your Google Business Profile and hide your address.' },
      { q: 'Can you promise I will show first on Google Maps?', a: 'No. Nobody controls Google. We build a clear website that says where you work and makes contact easy, which gives you the best chance.' },
    ],
    cta: { pill: 'XpertForge', title: 'A website that says clearly where you work', href: '/website-design/', label: 'Website design in Malaysia' },
  },
  {
    slug: 'website-design-kuala-lumpur-selangor', pic: 'guide-website-design-kuala-lumpur-selangor-2', tag: 'Website design', art: 'city', date: '2026-11-11', updated: '2026-12-31',
    h1: 'Website design in Kuala Lumpur and Selangor',
    title: 'Website Design in Kuala Lumpur and Selangor | SEOXpert',
    description: `Website design for businesses in Kuala Lumpur, Selangor and Petaling Jaya, from ${fmt(starter)} paid once. See what you get, websites we have built and a checklist.`,
    card: 'What a business in Kuala Lumpur, Selangor or Petaling Jaya gets from us, what it costs, websites we have built, and a checklist to use before you pay.',
    short: `SEOXpert designs, writes and builds websites for businesses in Kuala Lumpur, Selangor and Petaling Jaya. A website costs ${px(starter)} for up to 5 pages, ${px(business)} for up to 10 or ${px(growth)} for up to 20, paid once. The writing, the keyword research and the Google and AI search setup are included, and the price is the same wherever you are.`,
    sections: [
      { id: 'what-you-get', h: 'What does a business in KL or Selangor get?', html: `<p>You get a complete website. We are a founder led <a href="/">website design company in Malaysia</a>. We plan your pages, write the words, design every page by hand and code it in house, with no outsourcing. Starter, Business and Growth all include:</p>
<ul class="bcheck"><li><b>The writing.</b> <a href="/ai-seo-advisor/">XpertCore, our own AI SEO advisor</a>, drafts it from full keyword research, and our experts check and refine every page.</li>
<li><b>Google and AI search setup</b> on every page, planned before the design starts.</li>
<li><b>Light pages that load quickly on phones.</b> See what goes into our <a href="/website-development/">website development</a>.</li>
<li><b>Easy ways to reach you:</b> a WhatsApp button, a contact page and a business email address on your domain, forwarded to your inbox.</li>
<li><b>Google tools:</b> Search Console and Analytics set up for you, and help setting up your Google Business Profile if your business qualifies.</li>
<li><b>Your own blog,</b> with 2, 5 or 10 posts written at launch.</li>
<li><b>${buyer.fixes}.</b></li></ul>
<p>Not sure how many pages you need? <a href="/contact/">Describe your business to us</a> and we will count them with you.</p>` },
      { id: 'clear-price', h: 'Our packages are the same in KL and Selangor', html: `<p>Our website builds are called XpertForge. What changes the price is the work, not where you are:</p>${buildTable}
<p>Pages and blog posts together, that is ${parseInt(starter.short, 10)}, ${parseInt(business.short, 10)} or ${parseInt(growth.short, 10)} pages in total. You pay once, in full, before we start, and website builds are not refunded. See our <a href="/refunds/">refund policy</a>. Only need one page for a campaign? The landing page costs ${px(landing)}, paid once. It includes 1 page, setup, Google Ads setup and 7 days of fixes.</p>
${offerOn() ? `<p><b>These are launch prices until ${offer.endsText}.</b> After that, ${starter.name} costs ${px(starter, 'new')}, ${business.name} ${px(business, 'new')}, ${growth.name} ${px(growth, 'new')} and the landing page ${px(landing, 'new')}.</p>` : ''}
<p>Your domain name (your website address) is not included. You pay for it, and it is registered in your name. We guide you to buy it, or we buy it for you and transfer it to you.</p>
<p>See <a href="/blog/website-design-packages-malaysia/">which web design package fits</a>, or read the full <a href="/blog/website-design-price-malaysia/">web design price guide for Malaysia and Kuala Lumpur</a>.</p>` },
      { id: 'our-work', h: 'Can you see websites we have built?', html: `<p>Yes. Open these on your own phone and judge for yourself:</p>
<ul><li><b><a href="https://cosmolinkos.com/" rel="noopener">CosmolinkOS</a>:</b> a product website with an animated 3D home page, guides, a glossary and a waitlist.</li>
<li><b><a href="https://xpertstocks.com/" rel="noopener">XpertStocks</a>:</b> a web app with free Bursa Malaysia stock tools, guides and a glossary, built as fast static pages.</li>
<li><b>seoxpert.my:</b> the website you are reading now, built the same way.</li></ul>
<p>All three are our own projects, designed and built by us. See pictures of the <a href="/website-design/#work">website design we have built</a>, or read how seoxpert.my is doing on Google in our <a href="/case-studies/">SEO case study</a>.</p>` },
      { id: 'how-it-works', h: 'How does it work, and how long does it take?', html: `<ol><li><b>Send us a message</b> by WhatsApp, email, chat or the <a href="/contact/">contact form</a>. Tell us what your business does and what your website should help with.</li>
<li><b>Choose your package.</b> We suggest the size that fits. Once your payment is confirmed, we email you within one working day to plan your website with you.</li>
<li><b>Give us your details</b> in a short call or a simple form: your business information, your logo and your photos. No photos yet? We use good stock photos.</li>
<li><b>Check your first draft.</b> We refine it in your revision rounds (${buyer.rounds}). ${buyer.revision}</li>
<li><b>Launch.</b> Your website goes live with the Google and AI setup in place.</li></ol>
<p>${buyer.times}, counted from the day we have your details. These are usual times, not a promise. See <a href="/packages/#after-pay">what happens after you pay</a>.</p>` },
      { id: 'do-you-need-to-meet', h: 'Do you need to meet in person?', html: `<p>No. We are based in Malaysia and work remotely with businesses in Kuala Lumpur, Selangor, Petaling Jaya and across Malaysia. You can do everything by WhatsApp, email or chat, with a short call if you would rather talk than fill in a form.</p>` },
      { id: 'before-you-start', h: 'What should a local business website do?', html: `<p>Give it one main job, because that shapes every page:</p>
<ul><li><b>Calls and WhatsApp messages,</b> for services people need soon, like repairs.</li>
<li><b>Bookings or enquiries,</b> for clinics, studios, tuition and professional services.</li>
<li><b>Trust,</b> for businesses where customers check you out before they call, like contractors and consultants.</li>
<li><b>Visits,</b> for shops, cafes and restaurants.</li></ul>
<p>Then get three local details right:</p>
<ul><li><b>Say where you work.</b> Name the areas you really serve on your home page, service pages and contact page. You do not need a copy of the same page for every town. See our guide to <a href="/blog/local-seo-malaysia/">local SEO in Malaysia</a>.</li>
<li><b>Get your Google Maps details right.</b> If customers come to you, show your address; Google asks for a permanent sign there. If you only go to them, hide it and list the areas you serve. Check <a href="/blog/google-business-profile-malaysia/#qualify">whether your business qualifies</a>, then <a href="/blog/google-business-profile-malaysia/">set up a Google Business Profile</a>.</li>
<li><b>Show your registered details.</b> A company (Sdn. Bhd. or Bhd.) or an LLP (PLT) must show its registered name and number on its website. See <a href="/blog/company-website-malaysia/#company-details">which company details to show</a>.</li></ul>` },
      { id: 'after-launch', h: 'Who looks after your website after launch?', html: `<p>You choose. <a href="/website-maintenance/">XpertRank</a>, our expert SEO service, is optional. It costs from ${px(basic)} a month for websites we build${rankNote()}.${offerOn() ? ' With the launch offer, Starter, Business and Growth include free months of XpertRank.' : ''} We check your website every few days, fix what we find, and add on-page SEO edits and new SEO blog posts every month.</p>
<p>${buyer.hosting} ${buyer.handover}</p>
<p>${buyer.edits} Your content and your data are yours either way.</p>` },
      { id: 'the-checklist', h: 'Checklist: before you pay any web designer', html: `<p>Use it with every quote you get, including ours:</p>
<ul class="bcheck"><li>I know the one main job of my website</li><li>The website will say clearly where I work</li><li>I have the full price in writing, in ringgit, and I know when I pay</li><li>I know what is paid once and what is paid every month or year</li><li>The writing is included and planned around real searches</li><li>Their websites load quickly and work well on my phone</li><li>Every page is planned for Google and AI search before design</li><li>I know whose name the domain is registered in, and who has the content and the accounts</li><li>I know who looks after the website after launch</li></ul>
<p>For questions to ask and warning signs to watch for, read <a href="/blog/choose-web-design-company-malaysia/">how to choose a web design company in Malaysia</a>.</p>` },
    ],
    faqs: [
      { q: 'Do you charge more for website design in Kuala Lumpur?', a: `No. With SEOXpert a website costs ${px(starter)} to ${px(growth)}, paid once, wherever you are. See the full <a href="/blog/website-design-price-malaysia/">web design price guide for Malaysia and Kuala Lumpur</a>.` },
      { q: 'My business has an old website. Can you rebuild it?', a: 'Yes. Send us the address and tell us what is not working. Our redesign guide shows <a href="/blog/website-redesign-malaysia/#fix-or-redesign">whether to fix or redesign your website</a>. If it needs more than a fix, we build you a new one with XpertForge.' },
      { q: 'Do you build online shops and booking websites?', a: 'Yes. They get their own quote. We agree the plan and the dates with you before we start.' },
      { q: 'What should I prepare before I contact a designer?', a: 'Decide the one main job of your website, then gather your logo, real photos, a list of your services, the areas you serve and the questions customers ask you most.' },
      { q: 'How do I start?', a: 'Just <a href="/contact/">send us a message</a>. Tell us a little about your business and what you would love your website to do, and we will happily suggest the package that fits you best.' },
    ],
    cta: { pill: 'XpertForge', title: 'Website design', price: px(starter), unit: 'paid once', href: '/packages/', label: 'See packages' },
    related: ['website-design-price-malaysia', 'website-design-packages-malaysia', 'local-seo-malaysia'],
  },
  {
    slug: 'website-design-packages-malaysia', tag: 'Packages', art: 'packages', date: '2026-11-11', updated: '2026-12-27',
    h1: 'Website design packages in Malaysia: which one fits?',
    title: `Multi-Page Web Design Packages in Malaysia from ${fmt(starter)}`,
    description: `Compare web design packages in Malaysia. A landing page starts at ${fmt(landing)}. Multi-page builds start at ${fmt(starter)} and include writing, keyword research and SEO.`,
    card: 'Starter, Business or Growth? What each web design package includes, how long it takes and who it suits.',
    short: `Our multi-page web design packages in Malaysia are ${starter.name} (${px(starter)}, up to 5 pages), ${business.name} (${px(business)}, up to 10 pages) and ${growth.name} (${px(growth)}, up to 20 pages). Each one is paid once, and highly rankable content, keyword research, and Google and AI search optimisation are included in all three. Starter, Business and Growth also have a blog. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes. To choose a website design package, count the pages you need.`,
    sections: [
      { id: 'side-by-side', h: 'Web design packages compared: Starter, Business and Growth', html: `<p>Our <a href="/website-design/">website design</a> builds are called XpertForge. Prices are in ringgit and paid once, and design and coding are one price: see what our <a href="/website-development/">website development packages</a> build into the code.</p>${buildTable}
<p>The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes. Starter, Business and Growth include:</p>${inEvery}` },
      { id: 'whats-included', h: 'What is included in every web design package?', html: `<p>The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes. Starter, Business and Growth come with:</p>
<ul class="bcheck">${build.all.map((x) => `<li>${x}</li>`).join('')}</ul>
<p><b>How long it takes:</b> ${buyer.times}, ${buyer.from}. ${buyer.revision}</p>
${offerOn() ? `<p><b>Launch offer, until ${offer.endsText}:</b> ${offer.text}</p>` : ''}
<p>${buyer.domain} ${buyer.bigger}</p>` },
      { id: 'what-counts-as-a-page', h: 'What counts as a page?', html: `<p>A page is one address on your website with its own topic, such as your home page, your about page or one service. Most businesses need a few pages that every website has, plus one for each main thing they sell:</p>
<ul><li><b>Home:</b> what you do, for whom and where, and how to get in touch.</li>
<li><b>About:</b> who is behind the business and why customers can trust you.</li>
<li><b>One page for each main service or product.</b></li>
<li><b>Contact:</b> every way to reach you, with your hours.</li>
<li><b>Questions:</b> the answers customers ask for before they buy.</li></ul>
<p>For what to put on each one, see our guide to <a href="/blog/company-website-malaysia/">what goes on a company website</a>.</p>
<p>Starter, Business and Growth include a blog, with 2, 5 and 10 posts at launch respectively. Those posts are in addition to the website pages. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes.</p>` },
      { id: 'count-your-pages', h: 'Which website design package do I need? Three examples', html: `<p>These are examples, to show how the counting works.</p>
<h3>A home tuition service: ${starter.name}</h3>
<p>Home, About, Subjects, Fees and how it works, Contact. That is 5 pages, which fits ${starter.name}. The 2 blog posts at launch could answer questions parents ask, like how to choose a tutor.</p>
<h3>An air conditioning company: ${business.name}</h3>
<p>Home, About, Contact, Questions, plus a page each for installation, servicing, repair, chemical wash, gas top up and commercial work. That is 10 pages, which fits ${business.name}. One page per service means each one can answer the searches for that service.</p>
<h3>A renovation company: ${growth.name}</h3>
<p>Home, About, Contact, Questions, a page for each type of renovation, and pages showing finished projects. That can easily pass 10 pages, so ${growth.name}, with up to 20, gives room to grow.</p>
<div class="btip"><b>Tip</b>One clear topic per page is easier to find than one long page about everything. If a service matters to your business, it deserves its own page.</div>` },
      { id: 'why-a-blog', h: 'Why the blog matters', html: `<p>Your pages say what you sell. Your blog answers everything customers wonder about before they buy: how much things cost, how to choose, what to watch out for. Those questions are searched every day, and each good answer is another way for people to find you.</p>
<p>Blog posts also help with AI tools, which look for clear, direct answers to quote. The posts written at launch give your blog a start, and an XpertRank plan adds new ones every month.</p>` },
      { id: 'revision-rounds', h: 'How revision rounds work', html: `<p>A revision round is one batch of changes you ask for after seeing the design and writing. ${starter.name} includes 2 rounds, and ${business.name} and ${growth.name} include 3.</p>
<p>To get the most from each round, collect all your changes in one list before you send them, and ask anyone else who needs to approve the website to add theirs to the same list. Clear, complete feedback in one go gives a better result than many small messages.</p>` },
      { id: 'add-xpertrank', h: 'Adding XpertRank after launch', html: `<p>After launch you can add XpertRank, our optional expert SEO service, with free high speed cloud hosting for the websites we build. With every plan we actively check your website every few days, fix what we find, and make SEO and AI search improvements when they are needed. Our <a href="/seo-packages-malaysia/">SEO packages</a> page compares every plan.</p>${careTable}
<p>Your care plan can be as big as your website, not bigger: ${basic.name} fits any XpertForge website, ${plus.name} needs Business or Growth, and ${pro.name} and ${elite.name} need Growth. Pay yearly and you get ${yearly.text}.</p>
<p>The <a href="/packages/#plan">plan picker</a> on the packages page adds it up for you.</p><p>See what the monthly <a href="/website-maintenance/">website maintenance and SEO service</a> includes, or see every <a href="/packages/">web design and SEO package, with prices</a>.</p>` },
      { id: 'still-not-sure', h: 'Between two sizes?', html: `<p>Think about the next year, not only launch day. If you plan to add services, or want a page for each type of job you do, the bigger size gives you room.</p>
<p>If you are still unsure, <a href="/contact/">tell us about your business</a> and we will say honestly which size fits. If a smaller package is enough, we will tell you.</p>
<p>We work remotely with businesses in Kuala Lumpur, Selangor, Petaling Jaya and across Malaysia, at the same prices. See what our <a href="/blog/website-design-kuala-lumpur-selangor/">website design in Kuala Lumpur and Selangor</a> includes, and read what affects the <a href="/blog/website-design-price-malaysia/">web design price in Malaysia and Kuala Lumpur</a>.</p>` },
    ],
    faqs: [
      { q: 'What is the cheapest website design package?', a: `${landing.name} is the cheapest at ${px(landing)}, paid once. ${starter.name} is our cheapest multi-page build at ${px(starter)}.` },
      { q: 'Is the price paid once or every month?', a: `The website build is paid once. XpertRank, our expert SEO service, is separate and optional, from ${px(basic)} a month${rankNote()}. It is a subscription that renews monthly (or yearly) until you cancel. ${terms.cancel}` },
      { q: 'Do blog posts count as pages?', a: 'Starter, Business and Growth include 2, 5 and 10 blog posts respectively, in addition to the website pages. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes.' },
      { q: 'Do all packages include the writing?', a: 'Starter, Business and Growth include highly rankable content and full keyword research. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes.' },
      { q: 'Can I take a small website with the biggest care plan?', a: `No. A care plan can be as big as the website, not bigger. ${starter.name} takes ${basic.name}.` },
      { q: 'Is SEO included in the web design package?', a: `Starter, Business and Growth include keyword research, a page plan around those keywords and search setup on every page. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes. Monthly SEO after launch is separate and optional: compare the <a href="/packages/">web design and SEO packages</a>.` },
      { q: 'Is hosting included?', a: `${buyer.hosting} ${buyer.handover}` },
      { q: 'How long does each package take?', a: `${buyer.times}, ${buyer.from}. These are usual times, not a promise.` },
      { q: 'Do you offer web design packages in Kuala Lumpur and Selangor?', a: 'Yes. We work remotely with businesses in Kuala Lumpur, Selangor, Petaling Jaya and across Malaysia, at the same prices. You do not need to meet in person.' },
    ],
    cta: { pill: 'XpertForge', title: 'Compare the packages and build your plan', href: '/packages/', label: 'See packages' },
    related: ['website-design-price-malaysia', 'website-design-kuala-lumpur-selangor', 'choose-web-design-company-malaysia'],
  },
  {
    slug: 'website-design-price-malaysia', tag: 'Website design', art: 'price', date: '2026-11-11', updated: '2026-12-31',
    h1: 'Web design price in Malaysia and Kuala Lumpur: what does it cost?',
    title: 'Website Design Price in Malaysia and Kuala Lumpur | SEOXpert',
    description: `Web design price in Malaysia and Kuala Lumpur: ${fmt(starter)} to ${fmt(growth)} with SEOXpert, paid once, writing and SEO included. See what changes the price and the yearly costs.`,
    card: `A new business website in Malaysia costs from ${px(starter)}, paid once. The price depends mostly on how many pages you need.`,
    short: `The price of website design in Malaysia, including Kuala Lumpur and Selangor, depends mostly on how many pages you need, whether the writing is included, and extra features such as booking or online payments. At SEOXpert a business website costs ${px(starter)} to ${px(growth)}, paid once. We work remotely, so the price is the same wherever you are in Malaysia. Highly rankable content, keyword research, and Google and AI search optimisation are included with Starter, Business and Growth. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes. When you compare quotes, compare what is included, not only the price.`,
    sections: [
      { id: 'what-changes-the-price', h: 'What changes the price of a website?', html: `<p>Website design prices in Malaysia vary widely from one company to the next, which makes quotes hard to compare. Most of the cost is the amount of work, and five things decide how much work there is.</p>
<h3>How many pages you need</h3><p>A five page website for a new business is far less work than a twenty page website with a blog. Each page needs planning, writing, design and checking.</p>
<h3>Who writes the words</h3><p>Many quotes leave the writing to you. Writing is slow, and a website with thin writing is hard to find. A quote that includes proper writing will look higher, but it saves you weeks.</p>
<h3>Whether search is planned in</h3><p>Keyword research, titles, descriptions, headings and structured data take time to do properly. Some quotes charge extra for this, and some skip it.</p>
<h3>Custom design or a template</h3><p>An off-the-shelf template is quicker and cheaper to start with. A design made for your business takes longer, but fits your brand and your content. Thinking of doing it yourself? <a href="/blog/website-builder-or-web-designer-malaysia/">Compare a website builder with a web designer</a>. Who you hire matters too: compare a <a href="/blog/freelance-web-designer-or-company-malaysia/">freelance web designer or a company</a>.</p>
<h3>How many rounds of changes you get</h3><p>Every round of changes is more work, so most companies set a number. Check it before you agree.</p>` },
      { id: 'package-prices', h: 'Our website design prices in Malaysia', html: `<p>Our website builds are called XpertForge. The three multi-page builds are paid once.</p>${buildTable}
<p>The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes. Starter, Business and Growth include:</p>${inEvery}
<p>You can compare them on the <a href="/packages/">packages and prices</a> page, in ringgit (RM) or US dollars.</p><p>See how our <a href="/website-design/">website design in Malaysia</a> works, from the first call to launch.</p>` },
      { id: 'kuala-lumpur', h: 'Is web design more expensive in Kuala Lumpur?', html: `<p>Not with us. We work remotely with businesses in Kuala Lumpur, Selangor, Petaling Jaya and across Malaysia, and the price is the same everywhere: ${px(starter)} to ${px(growth)}, paid once. What changes the price is the work (the pages, the writing, the search planning and the rounds of changes), not where you are. If many of your customers come over from Singapore, read our guide to <a href="/blog/website-design-johor-bahru/">website design in Johor Bahru</a>.</p>
<p>Choosing a designer in KL? See our <a href="/blog/website-design-kuala-lumpur-selangor/">website design in Kuala Lumpur and Selangor</a>, with a short checklist to use before you pay.</p>` },
      { id: 'costs-to-ask-about', h: 'Costs to ask about before you agree', html: `<p>The build price is only part of what a website costs. Whoever you work with, ask about these before you sign:</p>
<ul><li><b>Domain name.</b> Your address on the web is renewed every year with a registrar. Ask who pays, and make sure it is registered in your name.</li>
<li><b>Hosting.</b> Where the website lives, and what it costs each month or year.</li>
<li><b>Business email.</b> Email addresses on your own domain are often a separate service: see <a href="/blog/business-email-malaysia/">what business email costs</a>.</li>
<li><b>Changes after launch.</b> What it costs to update a price, a photo or a page later.</li>
<li><b>Photos and licences.</b> Whether stock photos, fonts or paid plugins are included.</li></ul>
<p>With us, websites we build get free high speed cloud hosting with every paid XpertRank plan${offerOn() ? ` (and for the first ${hostMonths} months after launch with the launch offer)` : ''}. Changes, new blog posts and active checks are part of that plan.</p>` },
      { id: 'monthly-cost', h: 'How much does a website cost after launch?', html: `<p>A website needs looking after once it is live. With us that is optional, and it is called XpertRank. It costs ${px(basic)} to ${px(elite)} a month for websites we build${rankNote(true)} and includes free high speed cloud hosting, backups, security, active checks every few days with fixes, SEO and AI search optimisation when needed, new blog posts and a monthly Google and AI visibility report.</p>${careTable}
<p>If you pay yearly you get ${yearly.text}. These prices are for websites we build. Read more in our guide to <a href="/blog/website-maintenance-malaysia/#what-it-costs">website maintenance cost in Malaysia</a>.</p>` },
      { id: 'cheap-or-good-value', h: 'A cheap website or a good value one?', html: `<p>A very low price usually means something has been left out. It might be the writing, the search planning, the phone testing, or any help after launch. None of that shows on day one, but all of it shows over the following months, when the website brings few enquiries.</p>
<p>A good value website is one that pays for itself: people can find it, understand it quickly and get in touch easily. When you compare two quotes, line them up against the same list of what is included, and ask about anything missing.</p>` },
      { id: 'which-package', h: 'Which website design package fits your business?', html: `<ul><li><b>${starter.name}</b> suits a first website: who you are, what you do and how to reach you, in up to 5 pages.</li>
<li><b>${business.name}</b> suits a growing business that needs a page for each service, in up to 10 pages.</li>
<li><b>${growth.name}</b> suits a bigger website with many services, products or projects to show, in up to 20 pages.</li></ul>
<p>For worked examples, read <a href="/blog/website-design-packages-malaysia/">web design packages compared</a>. Not sure? <a href="/contact/">Tell us about your business</a> and we will say honestly which size fits.</p>` },
    ],
    faqs: [
      { q: 'How much does a website cost in Malaysia?', a: `With SEOXpert a website costs ${px(starter)} to ${px(growth)}, paid once, depending mostly on how many pages you need.` },
      { q: 'Is the price paid once or every month?', a: `The website build is paid once. XpertRank, our expert SEO service, is separate and optional, from ${px(basic)} a month${rankNote()}. It is a subscription that renews monthly (or yearly) until you cancel. ${terms.cancel}` },
      { q: 'Is the writing included in the price?', a: 'Starter, Business and Growth include highly rankable content. We write answer first copy for each page and our experts check it. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes.' },
      { q: 'Do I have to take a monthly plan?', a: `No. XpertRank is optional. If you choose it, it is a subscription that renews monthly (or yearly) until you cancel. ${terms.cancel}` },
      { q: 'Are the prices in ringgit?', a: 'Yes. Prices are available in RM and US dollars. You can switch currencies on the packages page.' },
      { q: 'How much does a website cost per year in Malaysia?', a: `With us the build is paid once, so there is no yearly fee for the website itself. Your domain name renews at its own price, paid by you. ${buyer.hosting} ${buyer.handover} XpertRank is optional, from ${px(basic)} a month${rankNote()}.` },
      { q: 'How long does a website take?', a: `${buyer.times}, ${buyer.from}. These are usual times, not a promise.` },
    ],
    cta: { pill: 'XpertForge', title: 'Get a website', price: px(starter), href: '/packages/', label: 'See packages' },
    related: ['website-design-packages-malaysia', 'website-design-kuala-lumpur-selangor', 'website-maintenance-malaysia'],
  },
  {
    slug: 'seo-malaysia-guide', tag: 'SEO', art: 'results', date: '2026-11-11', updated: '2026-12-28',
    h1: 'SEO in Malaysia: how search engine optimisation works',
    title: 'SEO in Malaysia: How Search Engine Optimisation Works',
    description: 'SEO in Malaysia in plain words: how Google finds pages, keyword research, on page and technical SEO, content, links, local SEO and the free tools to start with.',
    card: 'How Google finds and ranks pages, and what you can do about it: keywords, pages, speed, content and links.',
    short: 'SEO (search engine optimisation) is the work of making your website easy for Google to find, understand and show to people who are searching. It has five parts: knowing what people search for (keyword research), clear and well built pages (on page and technical SEO), useful content that keeps growing, being trusted by other websites, and being visible in your area (local SEO).',
    sections: [
      { id: 'what-is-seo', h: 'What is SEO?', html: `<p>SEO stands for search engine optimisation, also spelled search engine optimization.</p>
<p>When someone searches Google for something you sell, Google chooses which websites to show and in what order. SEO is everything you do to help Google choose yours: the right words, clear pages, a fast website and genuinely useful answers.</p>
<p>It is not a trick, and it is not instant. Nobody can buy a place in the normal results, and nobody can honestly promise page 1. What you can do is make your website the clearest, most useful answer you can, and keep improving it.</p>` },
      { id: 'how-google-works', h: 'How does Google find and rank pages?', html: `<p>Google works in three steps, and SEO helps with each one.</p>
<ol><li><b>Finding.</b> Google follows links and reads sitemaps to discover pages. A page nothing links to may never be found. Is yours missing? <a href="/seo-audit-malaysia/#not-on-google">Check these steps in order</a>.</li>
<li><b>Understanding.</b> When Google crawls a page, it reads the content and may add it to its index. Clear titles, headings and writing make this easy. Words hidden inside pictures make it hard.</li>
<li><b>Ranking.</b> When someone searches, Google picks the pages it thinks answer best, looking at how relevant, useful and trustworthy each one seems, and whether it works well on the device being used.</li></ol>` },
      { id: 'keyword-research', h: 'Keyword research: start with what people type', html: `<p>Keyword research means finding the words people actually use when they search for what you offer. Businesses often describe themselves one way while customers search another. A company may say "climate control solutions" while customers type "aircon service".</p>
<p>Give each important search its own page, and match what the searcher wants: someone searching a price wants prices, someone searching "how to" wants steps. Our <a href="/blog/keyword-research-seo-malaysia/">keyword research for SEO guide</a> walks through it step by step, with free tools. Starter, Business and Growth include full keyword research with XpertCore before anything is designed. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes.</p>` },
      { id: 'on-page-seo', h: 'On page SEO: the part inside your pages', html: `<p>On page SEO is the work done on the pages themselves. It is the part you control most.</p>
<ul><li><b>One clear topic per page</b>, chosen from what people actually search for.</li>
<li><b>A title</b> that says plainly what the page is about. It helps Google choose the headline people see in search results.</li>
<li><b>A description</b> that sums up the page in a sentence or two, often shown under the title.</li>
<li><b>Headings</b> in a sensible order that read like the questions people ask.</li>
<li><b>Answer first writing:</b> a short, plain answer at the top, then the detail.</li>
<li><b>Links between your pages</b> with words that say where the link goes.</li>
<li><b>Pictures with alt text</b> that describes them, for screen readers and search engines.</li></ul>
<div class="btip"><b>Example</b>A weak title: "Home". A strong one: "Aircon Service in Petaling Jaya | Your Business Name". The second tells people and Google exactly what they will find.</div>` },
      { id: 'technical-seo', h: 'Technical SEO: the part under the bonnet', html: `<p>Technical SEO is about how the website is built. Visitors rarely see it, but it decides how easily Google can read your pages and how well they work on a phone.</p>
<ul class="bcheck"><li>Fast pages, especially on phones and mobile data</li><li>A layout that works on every screen size</li><li>A secure address (https)</li><li>A sitemap that lists every page for search engines</li><li>Clean, readable page addresses</li><li>Structured data: labels in the code that state the facts about your business</li><li>No broken links or missing pages</li></ul>
<p>This is the heart of our <a href="/website-development/">website development</a> work: we build websites to be read easily by Google and AI tools from the first line of code. For an online shop, the same labels can carry price and stock: see our <a href="/blog/ecommerce-seo-malaysia/">ecommerce SEO guide</a>.</p>` },
      { id: 'helpful-content', h: 'Content that deserves to rank', html: `<p>Google says it aims to reward content made to help people, not content made only to rank. In practice that means:</p>
<ul><li>Answer the question fully, but get to the point.</li><li>Show real experience: your own photos, your own process, what you have learned doing the work.</li><li>Keep it accurate and up to date. Old prices and old opening hours cost trust.</li><li>Write for one reader at a time, in plain words.</li></ul>
<p>A blog is the easiest way to keep adding useful content. Each post that answers a real customer question is another way to be found.</p>` },
      { id: 'links', h: 'Links from other websites', html: `<p>When other websites link to yours, it is a sign that you are worth knowing about. Quality matters far more than quantity. A few links from relevant, real websites are worth more than many from unrelated ones.</p>
<p>Good links usually come from real relationships: suppliers and partners, industry associations, local news, events you take part in, and directories your customers actually use. Buying links to change search rankings goes against Google's rules and can hurt your website.</p>` },
      { id: 'local-seo', h: 'Local SEO: being found in your area', html: `<p>If customers come to you, or you go to them, local SEO helps people nearby find you, including on Google Maps. The basics: say clearly where you work, complete your free Google Business Profile, keep your details the same everywhere, and earn real reviews.</p>
<p>Our <a href="/blog/local-seo-malaysia/">local SEO guide</a> goes through it step by step.</p>` },
      { id: 'starts-with-the-website', h: 'Why SEO starts with how the website is built', html: `<p>A website designed first and fixed for search later often needs pages rewritten or drawn again, so you pay twice. Our guide to <a href="/blog/seo-and-website-design/">SEO and website design</a> shows who decides what, and what to settle before the design starts.</p>
<p>Want it done for you? See our <a href="/website-design/">website design in Malaysia</a>, our <a href="/seo-services-malaysia/">SEO services in Malaysia</a>, the <a href="/seo-audit-malaysia/">weekly technical SEO audit</a>, and <a href="/seo-packages-malaysia/">SEO packages and prices</a>.</p>` },
      { id: 'how-long', h: 'How long does SEO take?', html: `<p>SEO is slow by nature. Google needs time to find and trust new pages, and how long it takes depends on how many others compete for the same searches and how much useful content you have. Think in months, not days, and be wary of anyone who promises fast results. To see who you are up against for your own searches, follow our <a href="/blog/seo-competitor-analysis/">SEO competitor analysis guide</a>.</p>
<p>Search visibility also builds on itself, which is why a website needs looking after once it is live. Read more in <a href="/blog/website-maintenance-malaysia/">website maintenance in Malaysia</a>. More and more people also ask AI tools instead of searching, and the same clear website helps there too. See <a href="/blog/ai-seo-malaysia/">what AI SEO is</a>.</p>` },
      { id: 'free-tools', h: 'Free tools to start with', html: `<ul><li><b>Google Search Console:</b> which searches you appear for, which pages are found, and any problems Google sees.</li>
<li><b>Google Business Profile:</b> your listing on Google Search and Maps.</li>
<li><b>PageSpeed Insights:</b> how fast a page is, and what slows it down.</li>
<li><b>Google Analytics:</b> how many people visit and what they do on your website.</li></ul>` },
    ],
    faqs: [
      { q: 'What is the difference between on page SEO and technical SEO?', a: 'On page SEO is the content of each page: topic, title, headings and writing. Technical SEO is how the website is built: speed, phone layout, security, sitemap and structured data.' },
      { q: 'What is keyword research?', a: 'Finding the words people actually type when they search for what you offer, so each page can answer a real search.' },
      { q: 'Can SEO be added to a website later?', a: 'Yes, but it is harder and usually costs more, because pages often need to be rewritten or rebuilt.' },
      { q: 'How long does SEO take to show results?', a: 'Think in months, not days. It depends on how many others compete for the same searches and how much useful content you have.' },
      { q: 'Can anyone guarantee page 1 on Google?', a: 'No. Nobody controls Google. An honest company promises the work, not the ranking.' },
    ],
    cta: { pill: 'XpertForge', title: 'A website planned for search from day one', href: '/website-design/', label: 'Website design in Malaysia' },
  },
  {
    slug: 'ai-seo-malaysia', pic: 'guide-ai-seo-malaysia-2', tag: 'AI search', art: 'ai', date: '2026-11-11', updated: '2026-12-27',
    h1: 'What is AI SEO, and does it work for businesses in Malaysia?',
    title: 'What Is AI SEO, and Does It Work? For Malaysian Businesses',
    description: 'AI SEO means making your website easy for AI tools like ChatGPT and Gemini to read, trust and quote. How it works, how to write for it, and how to check it.',
    card: 'AI SEO means making your website easy for AI tools to read, trust and quote. Here is how.',
    short: 'AI SEO means making your website easy for AI tools such as ChatGPT, Gemini, Perplexity and the AI answers in Google to read, understand and quote. It works best as an addition to normal SEO, not a replacement. Clear facts, short direct answers, good structure and the same details everywhere help with both.',
    sections: [
      { id: 'how-ai-search-is-different', h: 'How is AI search different?', html: `<p>On Google, people type a few words and choose from a list of links. With an AI tool, people ask a full question, like "Which web design company should I use for a small clinic?", and get one written answer, often naming only a few sources or businesses.</p>
<p>That changes the goal. It is no longer only about being on the list. It is about being one of the sources the answer is built from. To be used, your website has to be easy to read and safe to quote.</p>` },
      { id: 'where-answers-come-from', h: 'Where do AI answers get their information?', html: `<p>Different tools work in different ways, but most answers come from a mix of two sources:</p>
<ul><li><b>What the tool learned in training,</b> from a very large amount of text read in the past.</li>
<li><b>A live search of the web,</b> where the tool reads current pages and often shows links to them.</li></ul>
<p>The AI answers inside Google draw on pages Google has found. So the basics still apply: if search engines cannot find and understand your pages, AI tools are less likely to use them.</p>` },
      { id: 'what-ai-tools-look-for', h: 'What makes a website easy for AI to quote', html: `<ul><li><b>Clear facts.</b> What you do, where, what it costs and how to reach you, written plainly on the page, not hidden in pictures.</li>
<li><b>Short answer blocks.</b> A direct answer at the top of the page, before the detail.</li>
<li><b>Headings that read like questions</b> people actually ask.</li>
<li><b>One topic per page.</b> A page about everything is hard to quote for anything.</li>
<li><b>Structured data.</b> Labels in the code that state the facts, such as your business name, your services and your questions and answers.</li>
<li><b>An AI ranking file.</b> A short, plain summary of your website for AI tools. It is a new idea and not every tool reads it yet, but it is quick to add.</li></ul>` },
      { id: 'write-to-be-quoted', h: 'How to write pages AI tools can quote', html: `<p>AI tools reward clear writing over clever writing. Compare these two openings for an example bakery:</p>
<div class="btip"><b>Hard to quote</b>Welcome to our world of passion, where every creation tells a story crafted with love.</div>
<div class="btip"><b>Easy to quote</b>We bake custom birthday and wedding cakes in Petaling Jaya. Orders need three days notice, and you can order by WhatsApp or through our website.</div>
<p>The second one answers what, where and how in two sentences. A person or an AI can repeat it accurately. A few habits help every page:</p>
<ul><li>Put the answer in the first sentence or two.</li><li>Use real names for things: your services, your areas, your product names.</li><li>Use lists and tables for steps, options and prices.</li><li>Add a questions section with the questions customers really ask.</li></ul>` },
      { id: 'same-facts-everywhere', h: 'Keep your facts the same everywhere', html: `<p>AI tools compare what they find in different places. If your website, your Google Business Profile and your social media pages give different phone numbers, hours or services, the tool has to guess, and it may get it wrong or leave you out.</p>
<p>Check your main facts once and keep them the same everywhere: business name, what you do, where you work, how to contact you and your hours.</p>` },
      { id: 'check-how-ai-sees-you', h: 'How to check what AI tools say about you', html: `<p>You can test this yourself in a few minutes:</p>
<ol><li>Open two or three AI tools, such as ChatGPT, Gemini and Perplexity.</li>
<li>Ask the questions your customers would ask, for example "Who offers this service in my area?" or "What does this business do?" using your business name.</li>
<li>Note what is said, and whether any facts are wrong or missing.</li>
<li>Fix the source: make the facts clear on your website and your Google profile.</li></ol>
<p>Answers change over time and from one person to the next, so check again every month or two rather than relying on one test. To see which competitors AI answers name instead of you, follow step 6 of our <a href="/blog/seo-competitor-analysis/">SEO competitor analysis guide</a>.</p>` },
      { id: 'does-it-work', h: 'Does AI SEO work?', html: `<p>It helps, with honest limits. Nobody can promise that an AI tool will name your business, because the companies that make those tools decide how they choose sources, and they change it often.</p>
<p>What you can control is how clear, consistent and well structured your website is. The good news is that most of the same work also helps on Google. Be careful with anyone who guarantees results in AI answers.</p>` },
      { id: 'other-names', h: 'Other names you may hear', html: `<p>AI SEO goes by several names. GEO means generative engine optimisation (also spelled generative engine optimization). AEO means answer engine optimisation. Some people say LLM optimisation, after the large language models behind the AI tools. They all describe the same idea: helping AI tools understand and use your content.</p>` },
      // GEO or SEO (25 Dec 2026). Every fact is about Google Search only, from Google's AI optimization guide
      // (updated 2 Dec 2026) and the Search Console help page on the Generative AI performance report. Never write it wider: other AI tools do not publish the same rules.
      { id: 'geo-or-seo', h: 'GEO or SEO: is there a difference?', html: `<p>For Google, GEO is part of SEO. Its guide says: "From Google Search's perspective, optimizing for generative AI search is optimizing for the search experience, and thus still SEO" (<a href="https://developers.google.com/search/docs/fundamentals/ai-optimization-guide" rel="noopener">Google's guide to AI search</a>). That covers Google only. ChatGPT and Perplexity are run by other companies and choose their sources in their own way.</p>
<p>The two words are still useful, because they look at different results:</p>
<div class="btable fit slim" tabindex="0" role="region" aria-label="SEO and GEO compared"><table><thead><tr><th scope="col">Compare</th><th scope="col">SEO</th><th scope="col">GEO</th></tr></thead><tbody>
<tr><th scope="row">Goal</th><td>Be found in the search results</td><td>Be named or linked in a written AI answer</td></tr>
<tr><th scope="row">Where</th><td>Google and other search engines</td><td>AI Overviews and AI Mode on Google, and tools such as ChatGPT</td></tr>
<tr><th scope="row">What Google needs</th><td>A page it can find, read and index</td><td>A page Google has indexed and can show with a snippet (a short preview text), on a website you have not switched off for AI features in Search Console</td></tr>
<tr><th scope="row">How to check</th><td>Search Console: clicks, impressions (times your link was shown) and position</td><td>Search Console for Google. For other tools, ask them your customers' questions</td></tr>
</tbody></table></div>
<h3>What does Google say you can skip?</h3>
<p>For Google Search, its guide says you don't need AI text files, special markup for AI, content cut into tiny pieces or pages rewritten just for AI systems. It still calls structured data a good idea as part of normal SEO. What it does ask for is useful content of your own, on pages Google can read.</p>
<h3>Where can you see AI search in Search Console?</h3>
<p>Open the Generative AI performance report, under the performance reports. It shows clicks and impressions from AI Overviews and AI Mode, by page, country, device and date. Google says it reached all properties worldwide by 31 August 2026. If you can't see it, your website usually hasn't had enough impressions there yet, or it is switched off for AI features. The report leaves out the Gemini app (<a href="https://support.google.com/webmasters/answer/16984139?hl=en" rel="noopener">Search Console Help</a>, checked on 25 December 2026).</p>` },
      { id: 'how-we-do-it', h: 'How we build it in', html: `<p>We plan Starter, Business and Growth websites for Google and AI search before design begins. <a href="/ai-seo-advisor/">XpertCore, our own AI SEO advisor</a>, drafts the page plan, headings and answer first copy, and adds structured data and an AI ranking file. Then our experts check and refine every page. The landing page includes 1 page, setup, Google Ads setup and 7 days of fixes.</p>
<p>After launch, every XpertRank plan includes active checks every few days with SEO and AI search (LLM) optimisation when needed, plus a monthly Google and AI visibility report, so you can see how you are doing in both places. AI SEO builds on normal SEO, so it is part of our <a href="/seo-services-malaysia/">SEO services</a> too.</p><p>To have it done for you every month, see our <a href="/ai-seo-services-malaysia/">AI SEO services in Malaysia</a>.</p>` },
    ],
    faqs: [
      { q: 'Is AI SEO different from normal SEO?', a: 'It builds on normal SEO. The basics are the same: clear pages, good structure and useful answers. AI SEO adds short answer blocks, consistent facts, structured data and an AI ranking file.' },
      { q: 'Does Google still matter now that people use AI tools?', a: 'Yes. People still use Google, and more and more of them also ask AI tools. A website should be easy to find in both.' },
      { q: 'What is an AI ranking file?', a: 'It is a short text file that sums up your website for AI tools: who you are, what you offer and where the key pages are.' },
      { q: 'How can I see what AI tools say about my business?', a: 'Ask a few AI tools the questions your customers would ask, note any wrong or missing facts, and fix them on your website and Google profile.' },
      { q: 'Can you guarantee an AI tool will recommend my business?', a: 'No, and nobody honestly can. We make your website clear, well structured and easy to quote, which gives it the best chance.' },
    ],
    cta: { pill: 'XpertCore', title: 'See how our AI SEO advisor guides every page', href: '/ai-seo-advisor/', label: 'How XpertCore works' },
  },
  {
    // 2026-12-25: additions only, nothing rewritten. Added: what moves the cost and what a quote
    // should list (inside the cost section), the WordPress jobs table (inside the WordPress section), the online shop section and one question.
    // WordPress and WooCommerce facts were read on their own pages on 25 Dec 2026 (links on the page). The first six headings stay as they are: the picture reads them.
    // SEO round 2026-11-25: this guide OWNS "website maintenance malaysia", "website maintenance", cost, what-is, how often,
    // the checklist and the one WordPress section. The service page /website-maintenance/ owns "website maintenance service(s)",
    // packages and plans: link up to it with those words, never copy its headings or FAQ questions.
    slug: 'website-maintenance-malaysia', tag: 'Website maintenance', art: 'care', date: '2026-11-11', updated: '2026-12-27',
    h1: 'Website maintenance in Malaysia: cost, checklist and what it covers',
    title: 'Website Maintenance Malaysia: Monthly Cost and Checklist',
    description: `Website maintenance in Malaysia: XpertRank costs ${fmt(basic)} to ${fmt(elite)} a month${rankShort()} for websites we build. What it covers, plus a checklist.`,
    card: 'What website maintenance costs in Malaysia, what it covers, how often it is done, and a checklist of questions to ask before you pay.',
    short: `Website maintenance is the regular work that keeps a website safe, fast, up to date and easy to find after it goes live: backups, security and uptime checks, fixes, content changes, new content and search improvements. In Malaysia, our website maintenance plan, XpertRank, costs ${px(basic)} to ${px(elite)} a month for websites we build${rankNote(true)}, with free high speed cloud hosting. Every plan includes expert SEO, checks every few days and a live report dashboard. It is a subscription that you can cancel any time from your XpertInsight dashboard.`,
    sections: [
      { id: 'what-is-website-maintenance', h: 'What is website maintenance?', html: `<p>Website maintenance is the regular work that keeps a website working, safe, up to date and easy to find after it goes live. Some people call it web maintenance, website support or site maintenance. It covers the checks, fixes, backups, content changes and search improvements that stop a website from slowly going out of date.</p>
<p>A website is not finished on launch day. Details change, links break, forms stop sending and competitors keep publishing. Maintenance is how those things get noticed and put right while they are still small.</p>` },
      { id: 'what-it-covers', h: 'What does website maintenance include?', html: `<p>A full website maintenance plan covers eight jobs. This is the scope of work to look for, and how XpertRank handles each one:</p>
<ul><li><b>Hosting.</b> A fast, reliable home for your website. Free high speed cloud hosting is included with XpertRank on websites we build.</li>
<li><b>Backups.</b> Regular backups help you restore an earlier version of your website if something goes wrong.</li>
<li><b>Uptime watch and security.</b> Someone notices when the website is down or at risk.</li>
<li><b>Active checks and fixes.</b> We check the website every few days, fix what we find, and make SEO and AI search (LLM) improvements when they are needed.</li>
<li><b>Changes.</b> New prices, new photos, new opening hours, new offers: ${mEdits} on-page SEO edits a month, by plan.</li>
<li><b>New content.</b> ${mPosts} new SEO blog posts a month, by plan, that answer customer questions, so the website keeps growing.</li>
<li><b>Search health.</b> ${mKw} target keywords, by plan, optimised for Google and AI search and tracked every week, and pages that are not ranking yet are improved.</li>
<li><b>Reporting.</b> A website maintenance report you can read: your live <a href="/website-report-dashboard/">XpertInsight dashboard</a> and a monthly XpertRecap PDF show what was done and how your website is doing.</li></ul>` },
      { id: 'what-it-costs', h: 'How much does website maintenance cost in Malaysia?', html: `<p><b>Our four plans cost between ${px(basic)} and ${px(elite)} a month for a website we build.</b> Every plan includes expert SEO, not only upkeep. The table shows what each one does.</p>
<h3>Website maintenance cost per month</h3>
${maintTable}
<p>XpertRank includes free high speed cloud hosting for websites we build. For a website built elsewhere, we can <a href="/website-design/">rebuild it with XpertForge</a> before starting XpertRank. ${shop.keepSite}</p>
<h3>Website maintenance cost per year</h3>
<p>Pay yearly and you get ${yearly.text}: 12 months for the price of ${yearly.pay}. That is ${px(basic, 'year')} to ${px(elite, 'year')} a year for a website we build${rankNote(true)}.</p>
<h3>What is not in the monthly fee</h3>
<ul><li>Your domain name. You pay for it, and it is registered in your name.</li>
<li>Standalone hosting. We only host websites we build.</li>
<li>A new website or a <a href="/blog/website-redesign-malaysia/">website redesign</a>. That is an <a href="/packages/">XpertForge website package</a>, paid once.</li>
<li>Online shops, bookings and web apps, which are quoted on their scope.</li></ul>
<h3>What makes website maintenance cost more or less?</h3>
<p>Compare these five things before you compare the numbers:</p>
<ul><li><b>How much is done each month.</b> Our own plans differ by this, as the table above shows: how many on-page SEO edits and new SEO blog posts we publish each month, and how many target keywords we track every week.</li>
<li><b>What the website runs on.</b> A <a href="#wordpress">WordPress website</a> has WordPress itself, a theme and plugins to update and test. A website with none of these has less to look after.</li>
<li><b>Whether it sells online.</b> An <a href="#online-shop">online shop</a> should get a test order after every update.</li>
<li><b>What is inside the price.</b> Hosting, backups and SEO can be included or billed on top. With XpertRank on a website we build, all three are included.</li>
<li><b>How the work is counted.</b> A fixed monthly plan, a block of hours, or a bill for each job. Ask which one it is, and what an extra change costs.</li></ul>
<h3>What should a website maintenance quote list?</h3>
<p>A fair quote puts the work, the limits and how to stop in writing. Look for these six lines, then use our <a href="#checklist">10 questions</a> before you pay:</p>
<ul class="bcheck"><li><b>The monthly work, in numbers.</b> How many changes, new pages or posts, or hours you get.</li>
<li><b>What counts as extra, and its price.</b> For example a new page, a redesign or an online shop.</li>
<li><b>Updates and backups.</b> Who updates the website software, how often backups are made, where the copies are kept, and whether a backup has ever been put back as a test.</li>
<li><b>Hosting and domain.</b> Whether they are in the price, and whose name the domain is registered in.</li>
<li><b>Logins and handover.</b> Who holds the logins, and what you receive if you stop.</li>
<li><b>Term and notice.</b> Any minimum period, and how to cancel.</li></ul>
<p>With XpertRank most of these are public before you ask. The monthly work and the price are on each plan, the extras are listed under "What is not in the monthly fee" above, and our answers on hosting, cancelling and ownership are in the checklist.</p>
<p>Website maintenance prices in Malaysia vary a lot from one company to the next, and so does what is included, so compare the work you get each month, not only the number. The <a href="#checklist">checklist below</a> helps.</p>` },
      { id: 'how-often', h: 'How often should a website be maintained?', html: `<p><b>Little and often.</b> A website that is only looked at when something breaks has usually been broken for a while. With XpertRank, a website is checked every few days, measured every week and improved every month:</p>
<div class="btable fit" role="region" aria-label="How often each website maintenance task is done"><table><thead><tr><th>How often</th><th>What is done</th></tr></thead><tbody>
<tr><td>Every day</td><td>Your XpertInsight dashboard reads your visitors, Google search data, speed and uptime.</td></tr>
<tr><td>Every few days</td><td>Our team checks the website is online and fast, tests forms and links, and fixes what we find.</td></tr>
<tr><td>Every week</td><td>Your keyword positions are checked, and a <a href="/seo-audit-malaysia/">technical SEO audit</a> runs on up to ${mAudit} pages, by plan.</td></tr>
<tr><td>Every month</td><td>${mEdits} on-page SEO edits and ${mPosts} new SEO blog posts, by plan. AI tools are asked ${mAi} of the questions your customers ask. Backlinks are checked (every week on Pro and Elite). Your XpertRecap PDF report is ready.</td></tr>
<tr><td>Ongoing</td><td>Regular backups, uptime watch and security. Your domain and SSL certificate renewal dates sit in your dashboard, which warns you when one is close.</td></tr>
</tbody></table></div>` },
      { id: 'what-goes-wrong', h: 'What happens if you do not maintain your website?', html: `<p><b>Small problems pile up quietly, and visitors notice before you do.</b> This is why website maintenance is important:</p>
<ul><li>A contact form stops sending, and enquiries disappear without anyone knowing.</li>
<li>A page slows down after a large photo is added, and people leave before it loads.</li>
<li>A price, a phone number or opening hours go out of date.</li>
<li>A link breaks after a page is moved, and visitors hit a dead end.</li>
<li>Search visibility slips while competitors keep publishing and improving.</li></ul>
<p>Each of these costs customers. Regular checks catch them while they are small.</p>` },
      { id: 'wordpress', h: 'Does a WordPress website need maintenance?', html: `<p><b>Yes. A WordPress website needs regular updates to WordPress itself, its theme and its plugins, plus backups and security checks.</b> WordPress runs on a database, a login page and add-on plugins, and each part gets new versions. WordPress says so in its own guide: "You should always update WordPress to the latest version" (<a href="https://wordpress.org/documentation/article/updating-wordpress/" rel="noopener">WordPress documentation</a>). So if your website runs on WordPress, make sure someone owns those updates: you, your developer or your hosting company.</p>
<h3>What does WordPress maintenance include?</h3>
<p>Six jobs. Each one comes from WordPress's own guides, which we read on 25 December 2026:</p>
<div class="btable fit" role="region" aria-label="What WordPress maintenance includes"><table><thead><tr><th>Job</th><th>What WordPress says</th></tr></thead><tbody>
<tr><td>WordPress updates</td><td>Small and security updates of WordPress itself install by themselves on most websites. Big new versions usually do too on websites first set up on WordPress 5.6 or later. On older websites someone usually has to click Update Now. The Updates screen in WordPress shows your setting.</td></tr>
<tr><td>Plugins and theme</td><td>Keep every plugin updated and delete the ones you no longer use. Before a WordPress update, check that your plugins and theme work with the new version.</td></tr>
<tr><td>Backups</td><td>Your posts and comments sit in a database. Your pictures, theme and plugins sit in files. You need a copy of both to put a website back. WordPress suggests a backup once a week for a small website and every day for one with a lot of new posts, and "always before an upgrade".</td></tr>
<tr><td>PHP and database</td><td>This is the software your hosting runs. On 25 December 2026, WordPress recommended PHP 8.3, MariaDB 10.11 or MySQL 8.4, or a newer version of each, plus HTTPS. It warns that older versions which have reached the end of their life "may expose your site to security vulnerabilities". Your hosting company provides these, so ask which versions you are on.</td></tr>
<tr><td>Logins</td><td>A strong password for the admin accounts, with two-step login switched on.</td></tr>
<tr><td>A check afterwards</td><td>After a WordPress update, open the website and make sure everything still works.</td></tr>
</tbody></table></div>
<p>Sources: <a href="https://wordpress.org/documentation/article/updating-wordpress/" rel="noopener">Updating WordPress</a>, <a href="https://developer.wordpress.org/advanced-administration/upgrade/upgrading/" rel="noopener">Upgrading WordPress</a>, <a href="https://developer.wordpress.org/advanced-administration/security/backup/" rel="noopener">WordPress Backups</a>, <a href="https://developer.wordpress.org/advanced-administration/security/hardening/" rel="noopener">Hardening WordPress</a> and <a href="https://wordpress.org/about/requirements/" rel="noopener">WordPress requirements</a>.</p>
<p>A hosting bill often does not cover all six. WordPress's security guide says web hosts are often responsible for the server a website sits on, and not for the application you choose to install on it. So ask your hosting company which of these jobs it does, and who does the rest. If the website has already been broken into, read <a href="/blog/website-hacked-what-to-do-malaysia/">what to do first when a website is hacked</a>.</p>
<p>Websites we build work differently. Every XpertForge website is built into secure static files, with no database and no admin login on the live website when we build and manage it with XpertRank, so there is no password to guess and no plugin to fall out of date. Our team makes changes in the code and publishes them. <a href="/website-development/#secure">See how our websites are secured</a>.</p>
<p>${shop.outside}</p>` },
      { id: 'hosting', h: 'Is website maintenance the same as hosting?', html: `<p><b>No. Hosting is the place your website lives; maintenance is the work done on it.</b> A hosting bill keeps the website online, but it does not check your forms, update your prices, write new content or improve your pages for search.</p>
<p>We do not sell hosting on its own. ${buyer.hosting} Read more in <a href="/blog/cloud-hosting-malaysia/">cloud hosting in Malaysia</a>.</p>` },
      { id: 'online-shop', h: 'What extra maintenance does an online shop need?', html: `<p><b>The same upkeep as any website, plus a test order after every update.</b> An online shop has more parts that can stop working without anyone noticing: the cart, the checkout, the payment page, delivery fees, tax and the emails a customer gets after paying.</p>
<p>WooCommerce, the shop plugin for WordPress, sets out this routine in its own guide, <a href="https://woocommerce.com/document/how-to-update-woocommerce/" rel="noopener">How to update WooCommerce</a>, which we read on 25 December 2026:</p>
<ol><li>Check for updates about once a month, and sooner when an update fixes a security problem.</li>
<li>Make a fresh backup first.</li>
<li>Try the updates on a test copy of the shop first, called a staging site: the shop plugin, its add-ons, the payment gateway and the theme together.</li>
<li>Then put the live shop in Coming soon mode, so nobody pays halfway through, and update it: the shop plugin first, then its add-ons, the theme and the payment gateway. If WooCommerce asks for a database update, run that too.</li>
<li>Then open a few product pages, add a product to the cart, place a test order, and check delivery, tax, payment and the order emails. If all is well, switch Coming soon mode off.</li></ol>
<p>The same test order is worth doing on any online shop, whatever it is built with. On top of the updates come the shop's own changes: new products, prices, stock and delivery fees.</p>
<p>With SEOXpert, online shops are quoted on their scope, so their upkeep is not part of the XpertRank prices above. Read our guides to <a href="/blog/ecommerce-website-malaysia/">ecommerce website design in Malaysia</a> and <a href="/blog/payment-gateway-malaysia/">payment gateways in Malaysia</a>.</p>` },
      { id: 'seo', h: 'Does website maintenance include SEO?', html: `<p><b>Not always, so ask before you pay.</b> Keeping a website running and helping it get found are two different jobs, and a plan can do one without the other. XpertRank is our expert SEO service and monthly website maintenance in one: keyword research and an SEO plan, target keywords optimised for Google and AI search (LLM) and tracked every week, on-page SEO edits, new SEO blog posts and a weekly technical SEO audit. See our <a href="/seo-services-malaysia/">SEO services in Malaysia</a>.</p>
<p>Nobody can promise rankings. For websites we build, every paid XpertRank plan has one promise in writing: "If none of your tracked keywords reaches Google's top 50 in your first month, we refund that month of XpertRank in full."</p>` },
      { id: 'do-it-yourself', h: 'Can you maintain a website yourself?', html: `<p><b>Yes, if the website is small and you have the time each week.</b> A simple routine:</p>
<ol><li>Send a test message through your contact form.</li>
<li>Open your main pages on a phone and check that they load quickly.</li>
<li>Click through your menu and footer links to find any that are broken.</li>
<li>Check that your prices, phone number and opening hours are still right.</li>
<li>Save a backup copy, and update your website software if it has any.</li>
<li>Look at Google Search Console for pages with problems and searches you are starting to appear for.</li>
<li>Add or improve one page or post that answers a real customer question.</li></ol>
<p>The hard part is doing it every week, for years. Paying only when something breaks can look cheaper, but nobody is watching in between, so problems are found late. If you would rather do your own SEO research, <a href="/seo-tools/">XpertForesight, our SEO research tool</a>, is made for that. If you would rather hand all of it over, that is what XpertRank is for.</p>` },
      { id: 'checklist', h: 'Website maintenance checklist: 10 questions to ask before you pay', html: `<p>Use this checklist with any website maintenance company in Malaysia, including us. Our own answer follows each question.</p>
<ol><li><b>What exactly is done every month?</b> With XpertRank it is written on the plan: ${mEdits} on-page SEO edits, ${mPosts} new SEO blog posts and ${mKw} target keywords tracked, by plan.</li>
<li><b>How often is the website checked?</b> Every few days, with a technical SEO audit every week.</li>
<li><b>Who does the work?</b> Our own team, in house.</li>
<li><b>Are backups included?</b> Yes. Regular copies of your website are saved with every XpertRank plan.</li>
<li><b>Is hosting included, or billed separately?</b> ${buyer.hosting}</li>
<li><b>Is SEO included?</b> Yes. It is the main part of XpertRank.</li>
<li><b>How will I see what was done?</b> In your live XpertInsight dashboard, and in a monthly XpertRecap PDF.</li>
<li><b>Is there a contract, and how do I cancel?</b> XpertRank is a subscription. ${terms.cancel}</li>
<li><b>Do you look after websites you did not build?</b> ${shop.outside}</li>
<li><b>Who owns the website, the content and the domain?</b> ${buyer.owner}</li></ol>` },
      { id: 'choosing-a-plan', h: 'How do you choose a plan size?', html: `<p>Choose by how often your website needs to change and how fast you want it to grow:</p>
<ul><li><b>${basic.name}</b> keeps the website healthy, with a few changes and a new blog post each month. It fits any XpertForge website.</li>
<li><b>${plus.name}</b> keeps it growing, with more changes, more posts and more target keywords optimised and tracked. It needs a Business or Growth website.</li>
<li><b>${pro.name}</b> grows it faster, with more changes, posts and keywords. It needs a Growth website.</li>
<li><b>${elite.name}</b> is our biggest plan, with the most changes, posts and keywords. It needs a Growth website.</li></ul>
<p>A plan can be as big as your website, not bigger, because a small website does not need the biggest plan.</p>
<p>XpertRank is optional. If you want it, <a href="/website-maintenance/#xpertrank">compare our website maintenance packages</a>, or look at the live numbers from our own website in our <a href="/case-studies/">SEO case study</a>.</p>` },
    ],
    faqs: [
      { q: 'How much does it cost to pay someone to maintain a website?', a: `Per month, with SEOXpert, ${px(basic)} to ${px(elite)} a month for a website we build${rankNote(true)}. Every plan includes checks every few days, fixes, new SEO content and a live report dashboard. Other companies set their own prices, so compare what is included.` },
      { q: 'How much does website maintenance cost per year?', a: `Paid yearly, XpertRank is ${px(basic, 'year')} to ${px(elite, 'year')} a year for a website we build${rankNote(true)}. That is 12 months for the price of ${yearly.pay}.` },
      { q: 'Do I need website maintenance if my website is already live?', a: 'It is your choice, but a live website still needs someone to look after it. Forms stop sending, details go out of date and search visibility slips while competitors keep publishing. Maintenance is how those problems are caught while they are small.' },
      { q: 'What do you call someone who maintains websites?', a: 'Usually a webmaster or a web developer. Many small businesses use a <a href="/website-maintenance/">website maintenance company</a> instead, so one team handles the checks, the fixes and the new content. That is what our website maintenance services do.' },
      { q: 'Is website maintenance a contract? Can I cancel?', a: `XpertRank is a subscription. It renews every month, or every year if you pay yearly, until you cancel. ${terms.cancel}` },
      { q: 'What happens if my website goes down or something breaks?', a: 'With XpertRank we keep backups, watch uptime and check your website every few days, and we fix what we find. On a website we build, every version is kept, so we can put an earlier version back quickly.' },
      { q: 'Do you offer WordPress maintenance?', a: 'No. XpertRank is for websites and landing pages we build, and those do not run on WordPress. They are published as static files when we build and manage them, so there is no WordPress or plugin to keep updated. We can <a href="/website-design/">rebuild your website with XpertForge</a>, then look after it with XpertRank. To keep your WordPress website, make sure someone owns its updates, backups and checks.' },
      { q: 'Does website maintenance guarantee better rankings?', a: 'No. Nobody can promise rankings. Maintenance keeps your website healthy and improves the pages that are not ranking yet.' },
    ],
    cta: { pill: 'XpertRank', title: 'Website maintenance with expert SEO', price: px(basic), unit: 'a month', note: `For websites we build.${rankLaunch() ? ` Launch price for our first ${rankFirst} XpertRank clients.` : ''}`, href: '/website-maintenance/', label: 'See website maintenance' },
    related: ['cloud-hosting-malaysia', 'website-design-price-malaysia', 'seo-malaysia-guide'],
  },
  {
    slug: 'choose-web-design-company-malaysia', tag: 'Choosing', art: 'choose', date: '2026-11-11', updated: '2026-12-26',
    h1: 'How to choose a web design company in Malaysia',
    title: 'How to Choose a Web Design Company in Malaysia | SEOXpert',
    description: 'Choose a web design company in Malaysia by checking real work, a clear price, a plan for search, who does the work, what you own and who looks after the website.',
    card: 'What to check, what to ask and which warning signs to watch for before you pick a web design company.',
    short: 'Choose a web design company in Malaysia by checking six things: live work you can visit, a clear price with the writing included, a plan for Google and AI search from the start, who actually does the work, what you will own, and who looks after the website after launch. Then ask the same questions to every company you talk to.',
    sections: [
      { id: 'write-a-brief', h: 'Before you start: write a short brief', html: `<p>Still deciding whether to build it yourself? Read <a href="/blog/website-builder-or-web-designer-malaysia/">website builder or web designer</a> first. A short brief makes every conversation faster and every quote easier to compare. Half a page is enough:</p>
<ul><li>What your business does, and what makes it different.</li><li>The one main job of the website: calls, bookings, enquiries or trust.</li><li>The pages you think you need.</li><li>What you already have: logo, photos, text.</li><li>Your budget and when you would like to launch.</li></ul>
<p>Replacing a site? Include a list of old pages to keep, using our <a href="/blog/website-redesign-malaysia/">website redesign checklist</a>.</p>
<p>Send the same brief to every company you talk to, so you are comparing like with like.</p>` },
      { id: 'look-at-real-work', h: '1. Look at live work you can visit', html: `<p>Pictures of websites are easy to fake. Ask for links to live websites and open them on your phone:</p>
<ul class="bcheck"><li>Does it load quickly on mobile data?</li><li>Can you tell what the business does within a few seconds?</li><li>Is it easy to call, message or book?</li><li>Does it still look right a year or two after launch?</li></ul>
<p>We only show work we built ourselves. You can see it on our <a href="/website-design/#work">website design we have built</a> page, and this website is built the same way.</p>` },
      { id: 'get-a-clear-price', h: '2. Get a clear price', html: `<p>A good web design company can tell you the price and what it includes before a long sales call. Check these points:</p>
<ul><li>Is the writing included, or do you have to supply every word?</li><li>How many pages do you get?</li><li>How many rounds of changes are included?</li><li>Is anything charged every month or year, and is it optional?</li></ul>
<p>Our prices are public on the <a href="/packages/">packages and prices</a> page, and our <a href="/blog/website-design-packages-malaysia/">web design packages guide</a> shows which size fits. Read more in <a href="/blog/website-design-price-malaysia/">website design price in Malaysia</a>.</p>` },
      { id: 'ask-about-search', h: '3. Ask how they plan for search', html: `<p>A website nobody can find does not help your business. Ask how the company plans for Google and for AI tools. A good answer mentions keyword research before design, one clear topic per page, titles and descriptions, fast pages and structured data.</p>
<p>If search is described as an extra to add later, expect to pay for it twice. See what to settle first in <a href="/blog/seo-and-website-design/">SEO and website design</a>, or read more in our <a href="/blog/seo-malaysia-guide/">guide to SEO in Malaysia</a>.</p>` },
      { id: 'who-does-the-work', h: '4. Ask who actually does the work', html: `<p>Some companies sell the website and pass the work to someone else. That is not always bad, but you should know, because it affects quality, speed and who answers when something goes wrong. Still open to one person instead of a team? See <a href="/blog/freelance-web-designer-or-company-malaysia/">freelance web designer or a company</a>.</p>
<p>Ask who will plan, write, design and build your website, and who you will talk to. At SEOXpert every website is designed and coded in house and personally planned and overseen. There is no outsourcing and no white labelling. See what you get from our <a href="/">web design company in Malaysia</a>, or read <a href="/about/">more about us</a>.</p>` },
      { id: 'what-you-own', h: '5. Ask what you will own', html: `<ul><li><b>Domain name:</b> registered in your name, and who renews it.</li><li><b>Content:</b> the words and photos made for your website.</li><li><b>Accounts:</b> access to tools like Google Search Console and Google Analytics.</li></ul>
<p>Clear answers now prevent problems later, for example if you ever change providers.</p>` },
      { id: 'ask-what-happens-after', h: '6. Ask what happens after launch', html: `<p>Websites need hosting, updates, backups and fixes, and they need new content to keep growing. Ask who does that work, what it costs, how you ask for a change and how quickly it happens.</p>
<p>With us, that is <a href="/website-maintenance/">XpertRank</a>, our optional expert SEO service, with free high speed cloud hosting for websites we build. We actively check your website every few days, fix what we find and make SEO and AI search improvements when needed.</p>
<p>Not sure what to ask about the months after launch? Use our <a href="/blog/website-maintenance-malaysia/#checklist">website maintenance checklist</a>.</p>` },
      { id: 'questions-to-ask', h: 'Ten questions to ask any web design company', html: `<ol><li>Can I see live websites you built, and visit them on my phone?</li><li>What is the full price, and what exactly does it include?</li><li>Who writes the words, and is keyword research included?</li><li>How do you plan each page for Google and AI search?</li><li>How many pages and rounds of changes do I get?</li><li>Who will do the work, and who will I talk to?</li><li>How long will it take, and what do you need from me?</li><li>Will the domain name be in my name?</li><li>What happens after launch, and what does it cost each month?</li><li>How do I ask for a change, and how fast is it done?</li></ol>` },
      { id: 'red-flags', h: 'Warning signs to watch for', html: `<ul><li><b>Promises of page 1.</b> Nobody controls Google or AI tools. Honest companies promise the work, not the ranking.</li>
<li><b>No price until a call.</b> It can mean the price depends on what they think you can pay.</li>
<li><b>Reviews you cannot check.</b> Look for names, links and real websites.</li>
<li><b>No live examples,</b> only pictures or mockups.</li>
<li><b>Vague answers about who does the work</b> or who owns the domain name.</li>
<li><b>Pressure to decide today.</b> A good company is happy to give you time.</li></ul>` },
    ],
    faqs: [
      { q: 'Is a website design agency different from a web design company?', a: 'No. Website design agency, website design company and web design company usually mean the same thing: a team that plans, designs and builds websites. Use the same checks for all of them.' },
      { q: 'Should I choose the cheapest quote?', a: 'Not by price alone. Compare what is included: the writing, the number of pages, the search setup and the care after launch.' },
      { q: 'What should I prepare before I contact a web design company?', a: 'A short brief: what your business does, the main job of the website, the pages you need, what you already have, and your budget.' },
      { q: 'Do you outsource the work?', a: 'No. Every SEOXpert website is designed and coded in house and personally planned and overseen.' },
      { q: 'Can a web design company guarantee I will rank first?', a: 'No. Nobody can promise a ranking. A good company builds a clear, fast, well structured website and looks after it over time.' },
    ],
    cta: { pill: 'XpertForge', title: 'See what we build, and what it costs', href: '/website-design/', label: 'Website design in Malaysia' },
    related: ['landing-page-examples-malaysia', 'ecommerce-website-malaysia', 'website-hacked-what-to-do-malaysia'],
  },
];

export const postUrl = (p: Post) => `/blog/${p.slug}/`;
export const niceDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
