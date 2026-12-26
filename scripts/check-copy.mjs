// Source checks for guide and package facts. Run alone with node scripts/check-copy.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const guides = read('src/data/blog.ts');
const details = guides.split("id: 'company-details'")[1]?.split('<h3>Your privacy notice')[0] ?? '';
assert.doesNotMatch(details, /your choice|optional|doesn['’]t mention websites/i, 'SSM website disclosures');
assert.ok(/Sole owner or partnership[^<]*<\/th><td>[^<]*business name and registration number\. Required/i.test(details));
assert.ok(/pua-20200505-PUA140\.pdf[^<]*>rule 13\(2\)\(b\)/.test(details));
assert.ok(/company registration number\. Required/.test(details) && details.includes('Companies Act 2016'));

const hitPay = guides.match(/<h3>HitPay<\/h3>.*?<\/p>/)?.[0] ?? '';
assert.match(hitPay, /FPX RM2\.50 per payment/);
assert.match(hitPay, /WeChat Pay 1\.5%.*Alipay 2\.7%/);
assert.match(hitPay, /Above RM125, the base FPX fee is lower/);
assert.ok(/>HitPay<\/th><td>1\.2% \+ RM1<\/td><td>RM2\.50<\/td>.*1\.5% to 2\.7%.*Shopify.*0\.5%/.test(guides));
assert.ok(guides.includes('>HitPay</th><td>RM2.50</td><td>RM2.50</td><td>RM2.20</td><td>RM13.00</td>'));

const billplz = guides.match(/<h3>Billplz<\/h3>.*?<\/p>/)?.[0] ?? '';
assert.match(billplz, /FPX.*next business day.*card payments three business days after the transaction/i);
assert.doesNotMatch(billplz, /e-wallets and DuitNow QR 1\.5%/);
assert.ok(guides.includes('nine gateways, with published fees from six'));
assert.ok(!guides.includes('published fees from nine'));
for (const text of [guides, read('src/data/faq-more.ts'), read('src/pages/website-maintenance.astro')]) {
  assert.ok(!text.includes('nothing is lost') && text.includes('restore an earlier version'), 'Backup wording');
}
assert.equal(guides.split('Give every customer the same invitation, whether their experience was good or bad.').length - 1, 2);
assert.ok(!guides.includes('when the customer is happiest'));

for (const [point, oldWords, fact] of [
  ['AI search', /no extra requirements/, /Search generative AI.*Search Console/],
  ['Analytics', /Only events marked as key events/, /event or a key event.*Google Ads/],
  ['Duplicate profiles', /Close duplicate listings/, /12756178.*request a merge/],
  ['Connection details', /padlock/i, /HTTPS.*connection/],
  ['Indexing', /Google reads each page and stores/, /may add it to its index/],
  ['Page titles', /It is the blue link/, /helps Google choose the headline/],
  ['Links', /Do not buy links\.|Buying links goes against/, /Buying links to change search rankings/],
  ['Keyword difficulty', /Keyword difficulty<\/b>: a score from 0/, /tools calculate it differently/],
  ['Landing pages', /"(?:choose a landing page|be clear about|make it easy to contact you|keep it quick)|mobile device,"/, /6238826/],
]) {
  assert.ok(!oldWords.test(guides) && fact.test(guides), point);
}
