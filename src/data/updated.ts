// "Last updated" date for each main page (Suhen's website standards: AI search tools and Google like a clear, true date).
// Shown under the breadcrumbs on inner pages and sent as dateModified in the page's structured data (Base.astro).
// RULE: when you change a page's words, set its date here to the day it goes live. Never move a date without a real change.
// Guides keep their own dates in src/data/blog.ts. First filled from the Git history on 2026-11-17.
export const updated: Record<string, string> = {
  '/': '2027-01-02',
  '/about/': '2027-01-02',
  '/ai-seo-advisor/': '2026-12-16',
  '/ai-seo-services-malaysia/': '2027-01-02',
  '/case-studies/': '2027-01-02',
  '/contact/': '2027-01-02',
  '/demos/': '2026-12-27',
  '/faq/': '2027-01-02',
  '/packages/': '2027-01-02',
  '/privacy/': '2026-12-22',
  '/privasi/': '2026-12-22',
  '/refunds/': '2026-12-22',
  '/seo-audit-malaysia/': '2027-01-02',
  '/seo-packages-malaysia/': '2027-01-02',
  '/seo-services-malaysia/': '2027-01-02',
  '/web-app-development-malaysia/': '2027-01-02',
  '/website-design/': '2027-01-02',
  '/website-development/': '2027-01-02',
  '/website-maintenance/': '2027-01-02',
  '/website-report-dashboard/': '2027-01-02',
  '/seo-tools/': '2027-01-02',
  '/terms/': '2027-01-02',
  '/blog/': '2027-01-02', // the guides page: move it with every new guide (check-site.mjs fails if a guide is newer)
  '/website-security/': '2026-12-21',
};

// What kind of page it is, for structured data (default WebPage).
export const pageType: Record<string, string> = {
  '/about/': 'AboutPage',
  '/contact/': 'ContactPage',
  '/case-studies/': 'CollectionPage',
  '/blog/': 'CollectionPage',
};

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const niceDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${months[m - 1]} ${y}`; };

// The same date in Malay, for /privasi/ (W-88, 2026-11-30): "30 November 2026".
const bulan = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export const tarikh = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${bulan[m - 1]} ${y}`; };
