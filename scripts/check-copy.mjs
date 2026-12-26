// Source checks for guide and package facts. Run alone with node scripts/check-copy.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const guides = read('src/data/blog.ts');
const details = guides.split("id: 'company-details'")[1]?.split(/<h3>|\{ id: '/).slice(0, 2).join('') ?? '';
assert.doesNotMatch(details, /adding (the number|them there) is your choice|doesn['’]t mention websites/i, 'company guide: SSM name and number on websites are required, not a choice');
assert.match(details, /Sole owner or partnership[^<]*<\/th><td>[^<]*business name and registration number\. Required/i, 'company guide: the table row for registered businesses');
assert.match(details, /LLP \(PLT\)<\/th><td>Name and registration number\. Required/, 'company guide: the table row for LLPs');
assert.match(details, /company registration number\. Required/, 'company guide: the table row for companies');
assert.match(details, /you must show the business name and registration number/, 'company guide: the sentence for registered businesses');
assert.match(details, /pua-20200505-PUA140\.pdf[^<]*>rule 13\(2\)\(b\)/, 'company guide: the link to the rule');
assert.match(details, /Companies Act 2016/, 'company guide: the law for companies');

const hitPay = guides.match(/<h3>HitPay<\/h3>.*?<\/p>/)?.[0] ?? '';
assert.match(hitPay, /FPX RM2\.50 per payment/, 'payment guide: HitPay FPX fee');
assert.match(hitPay, /WeChat Pay 1\.5%.*Alipay 2\.7%/, 'payment guide: HitPay wallet fees');
assert.match(hitPay, /bigger payments by Malaysian card.*Above RM125, the base FPX fee is lower/, 'payment guide: who HitPay may suit');
assert.ok(/>HitPay<\/th><td>1\.2% \+ RM1<\/td><td>RM2\.50<\/td>.*1\.5% to 2\.7%.*Shopify.*0\.5%/.test(guides), 'payment guide: HitPay row in the fee table');
assert.ok(guides.includes('>HitPay</th><td>RM2.50</td><td>RM2.50</td><td>RM2.20</td><td>RM13.00</td>'), 'payment guide: HitPay worked examples');
