// "Last updated" date for each main page (Suhen's website standards: AI search tools and Google like a clear, true date).
// Shown under the breadcrumbs on inner pages and sent as dateModified in the page's structured data (Base.astro).
// RULE: when you change a page's words, set its date here to the day it goes live. Never move a date without a real change.
// Guides keep their own dates in src/data/blog.ts. First filled from the Git history on 2026-11-17.
export const updated: Record<string, string> = {
  '/': '2026-11-30',
  '/about/': '2026-12-08',
  '/ai-seo-advisor/': '2026-11-26',
  '/ai-seo-services-malaysia/': '2026-11-30',
  '/case-studies/': '2026-11-30',
  '/contact/': '2026-12-05',
  '/demos/': '2026-12-01',
  '/faq/': '2026-12-04',
  '/packages/': '2026-11-30',
  '/privacy/': '2026-12-01',
  '/privasi/': '2026-12-01',
  '/refunds/': '2026-12-08',
  '/seo-audit-malaysia/': '2026-11-30',
  '/seo-packages-malaysia/': '2026-12-08',
  '/seo-services-malaysia/': '2026-11-30',
  '/web-app-development-malaysia/': '2026-12-04',
  '/website-security/': '2026-12-11',
  '/website-design/': '2026-11-30',
  '/website-development/': '2026-11-30',
  '/website-maintenance/': '2026-11-30',
  '/website-report-dashboard/': '2026-11-19',
  '/seo-tools/': '2026-12-08',
  '/terms/': '2026-12-08',
  '/blog/': '2026-11-26',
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
