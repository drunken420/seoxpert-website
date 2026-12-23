// The table "Published website prices in Malaysia, by type of site" in the guide /blog/website-design-price-malaysia/ (2026-12-23).
// These are OTHER companies' published one-off prices, never ours: ours come from packages.ts and stay in their own table below it.
// Proof, company by company: the business folder, plans/price-sources-2026-12-23.md. The page names no company.
// Rules: say "published prices", never average, typical, market or cheap. Read every price page again before a go-live that
// changes this file, and about every 3 months; then move `readOn` and correct the rows and the counts together.
export const market = {
  readOn: '23 December 2026',
  companies: 26,
  rows: [
    // One package can sit in both size rows, for example 5 to 8 pages. Each company counts once in a row.
    { id: 'landing', type: 'Landing page (one page)', low: 'RM399', high: 'RM12,000', seen: 13 },
    { id: 'five', type: 'Company website, about 5 pages', low: 'RM499', high: 'RM4,500', seen: 15 },
    { id: 'ten', type: 'Company website, about 10 pages', low: 'RM1,488', high: 'RM12,000', seen: 13 },
    { id: 'shop', type: 'Online shop', low: 'RM790', high: 'RM12,000', seen: 15 },
    { id: 'custom', type: 'Custom system or web app (starting prices)', low: 'RM1,800', high: 'RM28,000', seen: 6 },
  ],
  // What the two lowest prices leave out or cover. Read these again together with the prices.
  notes: 'The RM399 landing page also has a fee of RM199 a year, and the RM790 online shop is one page with up to 3 products.',
};
const five = market.rows.find((r) => r.id === 'five')!;
/** One sentence for the short answer and the first question. */
export const marketLine = `On ${market.readOn}, published one-off prices for a company website of about 5 pages ran from ${five.low} to ${five.high} across ${five.seen} companies that sell websites in Malaysia.`;
export const marketTable = `<div class="btable fit" tabindex="0" role="region" aria-label="Published website prices in Malaysia"><table><thead><tr><th scope="col">Type of site</th><th scope="col">Lowest to highest published price</th><th scope="col">Companies</th></tr></thead><tbody>
${market.rows.map((r) => `<tr><th scope="row">${r.type}</th><td>${r.low} to ${r.high}</td><td>${r.seen}</td></tr>`).join('\n')}
</tbody></table></div>`;
