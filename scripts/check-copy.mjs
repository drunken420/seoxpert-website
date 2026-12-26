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
