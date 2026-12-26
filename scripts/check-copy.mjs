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
