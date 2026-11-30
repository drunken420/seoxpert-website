// Checks the built site against SEOXpert's own rules. Run with: npm test
import fs from 'node:fs';
import path from 'node:path';

const dist = 'dist';
// Old launch offer terms (Suhen 2026-11-20): hosting is 6 months (was 1 year), free fixes 14 days (was 30).
const offerOld = [/\b(1|one|a) year (of )?free (high speed )?(cloud )?hosting/i, /\byear free (cloud )?hosting/i, /\b(30|thirty) days of free fix/i];
// Suhen 2026-11-30: the editing dashboard for handed-over websites is not built, so no page, llms.txt, chat.json or order email
// may promise one (or a CMS, or a login to edit the website). editPromises() lets denials and the XpertInsight dashboard through.
// Build time only, on our own text: the live chat never runs this heuristic (it relies on its rules 3 and 16).
const { editPromises } = await import('./edit-promises.mjs');
// Suhen 2026-11-30: "dont say made up business or not real anywhere ... just say example": examples are "example", never made up / fictional / not a real business.
const exampleWords = [/\bmade[- ]up\b/i, /\bfictional\b/i, /\bnot a real (business|bakery|company|client|website)\b/i, /\bnot real (websites?|data|business(es)?|compan(y|ies)|clients?)\b/i];
const banned = [/klang valley/i, /web hosting (plans?|packages?|services?)/i, /lorem ipsum/i, ...offerOld, ...exampleWords];
const pages = [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith('.html')) pages.push(p); } })(dist);

let errors = 0, placeholders = 0;
const fail = (p, msg) => { errors++; console.log(`FAIL ${p}: ${msg}`); };
for (const p of pages) {
  const html = fs.readFileSync(p, 'utf8');
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
  for (const re of banned) if (re.test(text)) fail(p, `banned wording ${re}`);
  for (const x of editPromises(text)) fail(p, `promises an editing dashboard, CMS or login to edit: "${x.slice(0, 140)}"`);
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  if (title.length < 20 || title.length > 65) fail(p, `title is ${title.length} characters (want 20 to 65)`);
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  if (desc.length < 70 || desc.length > 170) fail(p, `description is ${desc.length} characters (want 70 to 170)`);
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail(p, 'needs exactly one h1');
  if (!/<link rel="canonical"/.test(html)) fail(p, 'no canonical link');
  if (/fonts\.googleapis|cdnjs\.cloudflare/.test(html)) fail(p, 'loads files from another website');
  // ids must be unique on a page, and every "#section" link needs its section (2026-11-17: a dead "#plan" link sat on five pages)
  const idList = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const twice = [...new Set(idList.filter((x, i) => idList.indexOf(x) !== i))];
  if (twice.length) fail(p, `the same id is used more than once: ${twice.slice(0, 5).join(', ')}`);
  for (const m of html.matchAll(/href="#([^"]+)"/g)) if (!idList.includes(m[1])) fail(p, `link to #${m[1]} but nothing on the page has that id`);
  const n = (text.match(/\[(PLACEHOLDER|DRAFT)\]/g) || []).length; placeholders += n;
  if (n) console.log(`NOTE ${p}: ${n} placeholder(s) still to fill in`);
}
// llms.txt and chat.json also feed the AI chat (functions/api/chat.js)
for (const f of ['robots.txt', 'sitemap-index.xml', 'favicon.svg', 'llms.txt', 'chat.json']) if (!fs.existsSync(path.join(dist, f))) fail(f, 'missing');
for (const f of ['llms.txt', 'chat.json']) { const p = path.join(dist, f); if (fs.existsSync(p)) for (const re of offerOld) if (re.test(fs.readFileSync(p, 'utf8'))) fail(f, `old launch offer wording ${re}`); }
for (const f of ['llms.txt', 'chat.json']) { const p = path.join(dist, f); if (fs.existsSync(p)) for (const x of editPromises(fs.readFileSync(p, 'utf8'))) fail(f, `promises an editing dashboard, CMS or login to edit: "${x.slice(0, 140)}"`); }

// The AI chat's facts and fact check (src/lib/chat-ai.js), free to run: no AI call. The paid test with real answers is scripts/chat-eval.mjs.
{
  const { priceFacts, checkReply } = await import('../src/lib/chat-ai.js');
  const { build, care } = await import('../src/data/packages.ts');
  const facts = priceFacts();
  for (const t of build.tiers) { const n = t.short.match(/(\d+) pages in total/)[1]; if (!facts.includes(`${n} pages in total`)) fail('chat-ai.js', `${t.name}: total pages missing from the chat facts`); }
  for (const t of care.tiers) if (!facts.includes(`${t.kw} target keywords`)) fail('chat-ai.js', `${t.name}: keywords missing from the chat facts`);
  const bad = 'For the rebuild: RM799 (Starter, up to 5 pages), RM1,499 (Business, up to 10 pages) or RM2,499 (Growth, up to 20 pages). Pro is RM350 a month.';
  if (checkReply(bad).length !== 4) fail('chat-ai.js', 'the fact check missed a wrong page count or price: ' + JSON.stringify(checkReply(bad)));
  const good = 'XpertForge Growth is **RM2,499** for 30 pages in total (20 website pages + 10 blog posts), then XpertRank Pro **RM349** a month (US$79). Starter is 7 pages in total: up to 5 website pages and 2 blog posts.';
  if (checkReply(good).length) fail('chat-ai.js', 'the fact check flagged a correct answer: ' + JSON.stringify(checkReply(good)));
  // XpertForesight (2026-11-19): every price in the chat facts, a correct answer passes the fact check, and /seo-tools/ has one Offer per plan.
  const { foresight } = await import('../src/data/packages.ts');
  const fsAll = [foresight.trial, ...foresight.tiers];
  for (const t of fsAll) if (!facts.includes('RM' + t.rm.toLocaleString('en-US'))) fail('chat-ai.js', `${t.name}: price missing from the chat facts`);
  const fsGood = 'XpertForesight Basic is RM79 a month (US$19), Elite RM999, yearly RM790. The Trial is RM25 for 14 days, then your first Basic month is RM54.';
  if (checkReply(fsGood).length) fail('chat-ai.js', 'the fact check flagged a correct XpertForesight answer: ' + JSON.stringify(checkReply(fsGood)));
  // Launch offer terms (Suhen 2026-11-20): the fact check catches the old 1 year of hosting and 30 days of fixes, and lets the new ones through.
  const oldTerms = 'Growth comes with 4 months of XpertRank Plus free and 1 year of free high speed cloud hosting, plus 30 days of free fixes.';
  if (checkReply(oldTerms).length !== 2) fail('chat-ai.js', 'the fact check missed the old hosting or fixes terms: ' + JSON.stringify(checkReply(oldTerms)));
  const newTerms = 'Growth comes with 4 months of XpertRank Plus free and 6 months of free high speed cloud hosting, plus 14 days of free fixes.';
  if (checkReply(newTerms).length) fail('chat-ai.js', 'the fact check flagged the new offer terms: ' + JSON.stringify(checkReply(newTerms)));
  if (!facts.includes('6 months of free high speed cloud hosting') || !facts.includes('first 20 XpertRank clients')) fail('chat-ai.js', 'the chat facts miss the 6 months of hosting or the first 20 clients limit');
  const fsPage = path.join(dist, 'seo-tools', 'index.html');
  if (!fs.existsSync(fsPage)) fail('seo-tools', 'the /seo-tools/ page is missing');
  else {
    const nodes = [];
    const walkLd = (x) => { if (Array.isArray(x)) x.forEach(walkLd); else if (x && typeof x === 'object') { nodes.push(x); Object.values(x).forEach(walkLd); } };
    for (const m of fs.readFileSync(fsPage, 'utf8').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) walkLd(JSON.parse(m[1]));
    const app = nodes.find((x) => x['@type'] === 'SoftwareApplication');
    const want = fsAll.map((t) => t.rm).join(','), got = app ? [].concat(app.offers || []).map((o) => o.price).join(',') : '';
    if (got !== want) fail(fsPage, `the SoftwareApplication Offers should be priced ${want} (got ${got || 'none'})`);
  }
}
// Editing dashboard check (scripts/edit-promises.mjs, Suhen 2026-11-30): promises must be caught, honest lines must pass.
// Only sentences the heuristic really handles are listed here.
{
  const promise = ['Without XpertRank, you get a simple editing dashboard.', 'Log in to a dashboard to edit your website.', 'You can edit it yourself in a dashboard.', 'Your website comes with a CMS.', 'It has a content management system, so you can change your own text.', 'We hand it over with an admin panel.', "There's no need for a developer: our admin panel lets you change it.", 'Not every site needs it, but yours comes with a CMS.', "Not to worry: you'll get a CMS.", 'We give you a login to edit your website', 'You can log in and edit your website yourself', 'Your report dashboard lets you edit your website', 'No coding skills are needed to use the CMS we include', 'With XpertInsight you can log in and edit your website yourself'];
  const honest = ['We do not provide an editing dashboard.', 'There is no editing dashboard or CMS: without XpertRank, changes are made by you or by a developer you choose.', 'Your XpertInsight dashboard shows how your website is doing, and you can refresh it yourself every week.', 'Log in to your dashboard to see your monthly report.', 'Without XpertRank, changes are made by you or by a developer you choose.', 'An editing dashboard is not included.', "A CMS isn't part of it.", 'The editing dashboard is not built yet.', 'Instead of an editing dashboard, changes are made by you or a developer you choose.', 'A headless CMS is not used.', 'Your XpertInsight dashboard shows your keywords', 'We do not provide an editing dashboard, CMS or admin panel', 'Log in to see ranking updates and update your account details'];
  for (const x of promise) if (!editPromises(x).length) fail('edit-promises.mjs', `missed an editing dashboard or CMS promise: "${x}"`);
  for (const x of honest) if (editPromises(x).length) fail('edit-promises.mjs', `flagged an honest sentence: "${x}"`);
}

// Order email (functions/api/order-mail.js, Suhen 2026-11-30): a paid build email states the hand-over from packages.ts and never
// promises an editing dashboard or CMS.
{
  const { orderMail } = await import('../functions/api/order-mail.js');
  const { build, buyer } = await import('../src/data/packages.ts');
  const m = orderMail({ id: 'cs_test_handover', created: 1764460800, metadata: { kind: 'build', item: build.tiers[0].id }, customer_details: { email: 'buyer@example.com', name: 'Test Buyer' }, amount_total: build.tiers[0].rm * 100, amount_subtotal: build.tiers[0].rm * 100, currency: 'myr' });
  if (!m) fail('order-mail.js', 'a paid Starter build email did not render');
  else {
    if (!m.text.includes(buyer.handover)) fail('order-mail.js', 'the build email does not carry the hand-over words from packages.ts');
    for (const x of editPromises(m.html.replace(/<style[\s\S]*?<\/style>/g, ' ') + ' ' + m.text)) fail('order-mail.js', `promises an editing dashboard, CMS or login to edit: "${x.slice(0, 140)}"`);
  }
}

// Stripe webhook (functions/api/stripe-webhook.js, 2026-11-21): signed test events with a stand-in fetch, nothing leaves this PC.
// Build orders go to /hooks/paid, failed payments and cancellations to /hooks/event (ids only), other events nowhere,
// and a dashboard that is down or slow never changes the answer or the team email.
{
  const wh = await import('../functions/api/stripe-webhook.js');
  const { createHmac } = await import('node:crypto');
  const secret = 'whsec_check';
  let mailAnswer = null; // (request, n) => status for the n-th email, to test Resend answers
  const run = async (ev, insight = 'ok', waitUntil) => {
    const calls = [], realFetch = globalThis.fetch, realLog = console.log;
    globalThis.fetch = async (url, o = {}) => {
      calls.push({ url: String(url), body: o.body ? JSON.parse(o.body) : null, key: (o.headers || {})['Idempotency-Key'] });
      if (String(url).includes('insight.')) {
        if (insight === 'down') throw new Error('network down');
        if (insight === 'slow') return new Promise((_, no) => { const keep = setTimeout(() => {}, 10000); o.signal.addEventListener('abort', () => { clearTimeout(keep); no(new Error('timed out')); }); });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (String(url).includes('resend.com') && mailAnswer) { const k = mailAnswer(o, calls.filter((c) => c.url.includes('resend.com')).length); if (k) return new Response(JSON.stringify({ name: k.name || '' }), { status: k.status || k }); }
      return new Response('{}', { status: 200 });
    };
    console.log = () => {};
    try {
      const body = JSON.stringify(ev), t = Math.floor(Date.now() / 1000);
      const sig = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
      const request = new Request('https://seoxpert.my/api/stripe-webhook', { method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${sig}` } });
      const res = await wh.onRequestPost({ request, env: { STRIPE_WEBHOOK_SECRET: secret, RESEND_API_KEY: 're_check' }, waitUntil });
      return { status: res.status, calls };
    } finally { globalThis.fetch = realFetch; console.log = realLog; }
  };
  const hooks = (r, p) => r.calls.filter((c) => c.url.endsWith(p));
  const mails = (r) => r.calls.filter((c) => c.url.includes('resend.com'));
  const session = (kind, extra = {}) => ({ id: 'evt_s', type: 'checkout.session.completed', livemode: false, data: { object: { id: 'cs_test_1', mode: 'payment', amount_total: 79900, amount_subtotal: 79900, currency: 'myr', metadata: { kind, item: 'starter' }, customer_details: { email: 'buyer@example.com', name: 'Test' }, ...extra } } });
  const failed = { id: 'evt_f', type: 'invoice.payment_failed', livemode: false, data: { object: { id: 'in_1', amount_due: 19900, currency: 'myr', customer_email: 'c@example.com', attempt_count: 1 } } };
  const ended = { id: 'evt_d', type: 'customer.subscription.deleted', livemode: false, data: { object: { id: 'sub_1', customer: 'cus_1', metadata: { item: 'care:basic' } } } };
  const want = (ok, msg) => { if (!ok) fail('stripe-webhook.js', msg); };

  const b = await run(session('build'));
  want(b.status === 200, `build order answered ${b.status}`);
  want(hooks(b, '/hooks/paid').length === 1 && hooks(b, '/hooks/paid')[0].body.session === 'cs_test_1' && Object.keys(hooks(b, '/hooks/paid')[0].body).length === 1, 'a build order should send only {session} to /hooks/paid once');
  want(mails(b).length === 2, `a build order should still send the team email and the order email (sent ${mails(b).length})`);
  const bMail = mails(b)[0] && mails(b)[0].body.text || '';
  want(bMail.includes('Next: email them to start planning their website. It is paid in full.'), 'the build team email "Next" line changed');
  for (const how of ['down', 'slow']) {
    const r = await run(session('build'), how);
    want(r.status === 200 && mails(r).length === 2, `a ${how} dashboard broke the build order (status ${r.status}, ${mails(r).length} emails)`);
  }
  for (const [ev, name] of [[failed, 'failed payment'], [ended, 'cancellation']]) {
    const r = await run(ev);
    const h = hooks(r, '/hooks/event');
    want(r.status === 200, `${name} answered ${r.status}`);
    want(h.length === 1 && h[0].body.id === ev.id && h[0].body.object === ev.data.object.id && Object.keys(h[0].body).length === 2, `a ${name} should send only {id, object} to /hooks/event once`);
    want(mails(r).length === 1, `a ${name} should still send one team email (sent ${mails(r).length})`);
    want(!hooks(r, '/hooks/paid').length, `a ${name} must not call /hooks/paid`);
    const d = await run(ev, 'down');
    want(d.status === 200 && mails(d).length === 1, `a ${name} with the dashboard down answered ${d.status}`);
    // On Cloudflare the note runs after the answer (waitUntil)
    const later = []; const w = await run(ev, 'ok', (p) => later.push(p));
    want(w.status === 200 && later.length === 1, `a ${name} should hand its note to waitUntil`);
    await Promise.all(later);
  }
  // Other events keep their old behaviour: the Trial still invites through /hooks/paid, nothing goes to /hooks/event
  const tr = await run(session('trial', { amount_total: 2500, amount_subtotal: 2500, metadata: { kind: 'trial', item: 'trial:trial' } }));
  want(hooks(tr, '/hooks/paid').length === 1 && !hooks(tr, '/hooks/event').length, 'the Trial should call /hooks/paid once and never /hooks/event');
  const other = await run({ id: 'evt_o', type: 'invoice.paid', livemode: false, data: { object: { id: 'in_2' } } });
  want(other.status === 200 && !other.calls.length, 'an event we do not use should call nothing');
  want(wh.tasksFor(session('xpertrank')).length === 0, 'tasksFor should ignore checkouts that are not builds');
  // Bank payments confirmed later (FPX business banking, 2026-11-30): "unpaid" at checkout = only a "Payment pending"
  // team email (no buyer email, no invite, no Tasks note); async_payment_succeeded = exactly like a paid checkout;
  // async_payment_failed = one team email and nothing else. Free test codes ("no_payment_required") work as before.
  const pend = (kind, extra = {}) => session(kind, { payment_status: 'unpaid', ...extra });
  const late = (kind, type, extra = {}) => { const e = session(kind, { payment_status: type.endsWith('succeeded') ? 'paid' : 'unpaid', ...extra }); e.type = type; return e; };
  for (const kind of ['build', 'trial', 'foresight']) {
    const p = await run(pend(kind, { metadata: { kind, item: 'starter' } }));
    want(p.status === 200 && mails(p).length === 1 && /^Payment pending/.test(mails(p)[0].body.subject), `a pending ${kind} payment should send one "Payment pending" team email only (sent ${mails(p).length})`);
    want(!hooks(p, '/hooks/paid').length && !hooks(p, '/hooks/event').length, `a pending ${kind} payment must not tell XpertInsight anything yet`);
    const s = await run(late(kind, 'checkout.session.async_payment_succeeded', { metadata: { kind, item: 'starter' } }));
    want(s.status === 200 && hooks(s, '/hooks/paid').length === 1, `a late-confirmed ${kind} payment should reach /hooks/paid once like a paid checkout`);
    if (kind !== 'foresight') want(mails(s).length === 2 && /^New payment/.test(mails(s)[0].body.subject), `a late-confirmed ${kind} payment should send the team email and the buyer email (sent ${mails(s).length})`);
    const f = await run(late(kind, 'checkout.session.async_payment_failed', { metadata: { kind, item: 'starter' } }));
    want(f.status === 200 && mails(f).length === 1 && /^Bank payment failed/.test(mails(f)[0].body.subject) && !hooks(f, '/hooks/paid').length, `a failed bank payment for ${kind} should send one "Bank payment failed" team email and nothing else`);
  }
  // Same checkout twice (a Stripe retry, or completed then a stray late success): the email keys repeat, so Resend sends once.
  const k1 = await run(session('trial', { payment_status: 'paid', metadata: { kind: 'trial', item: 'trial:trial' } }));
  const k2 = await run(late('trial', 'checkout.session.async_payment_succeeded', { metadata: { kind: 'trial', item: 'trial:trial' } }));
  want(mails(k1).every((c) => c.key) && mails(k1).length === 2, 'every payment email should carry an Idempotency-Key');
  want(JSON.stringify(mails(k1).map((c) => c.key)) === JSON.stringify(mails(k2).map((c) => c.key)), 'the same checkout must reuse the same email keys');
  const kp = await run(pend('trial', { metadata: { kind: 'trial', item: 'trial:trial' } }));
  want(mails(kp)[0] && mails(kp)[0].key !== mails(k1)[0].key, 'the pending email must not block the later paid email');
  // Resend answers (2026-11-30 review): 409 on our team email = already sent -> the buyer email still goes out, answer 200;
  // a 503 on the buyer email -> answer 500 so Stripe tries again.
  const done409 = { status: 409, name: 'invalid_idempotent_request' }, busy409 = { status: 409, name: 'concurrent_idempotent_requests' };
  mailAnswer = (o, n) => (n === 1 ? done409 : 0);
  const r409 = await run(session('build', { payment_status: 'paid' }));
  want(r409.status === 200 && mails(r409).length === 2, `an "already sent" 409 on the team email should still send the buyer email (status ${r409.status}, ${mails(r409).length} emails)`);
  mailAnswer = (o, n) => (n === 1 ? busy409 : 0);
  const rBusyT = await run(session('build', { payment_status: 'paid' }));
  want(rBusyT.status === 500, `a "still sending" 409 on the team email must answer 500 so Stripe retries (got ${rBusyT.status})`);
  mailAnswer = (o, n) => (n === 2 ? busy409 : 0);
  const rBusyB = await run(session('build', { payment_status: 'paid' }));
  want(rBusyB.status === 500, `a "still sending" 409 on the buyer email must answer 500 (got ${rBusyB.status})`);
  mailAnswer = (o, n) => (n === 2 ? done409 : 0);
  const rDoneB = await run(session('build', { payment_status: 'paid' }));
  want(rDoneB.status === 200, `an "already sent" 409 on the buyer email should answer 200 (got ${rDoneB.status})`);
  mailAnswer = (o, n) => (n === 2 ? 422 : 0);
  const r422 = await run(session('build', { payment_status: 'paid' }));
  want(r422.status === 200, `a permanent buyer-email error (422) should answer 200 and be logged (got ${r422.status})`);
  mailAnswer = (o, n) => (n === 1 ? { status: 409 } : 0);
  const rNoName = await run(session('build', { payment_status: 'paid' }));
  want(rNoName.status === 500, `a 409 without a known name on the team email must answer 500 (got ${rNoName.status})`);
  mailAnswer = (o, n) => { if (n === 2) throw new Error('network down'); return 0; };
  const rThrow = await run(session('build', { payment_status: 'paid' }));
  want(rThrow.status === 500, `a buyer email that cannot be sent at all (network) must answer 500 (got ${rThrow.status})`);
  mailAnswer = (o, n) => (n === 2 ? 503 : 0);
  const r503 = await run(session('build', { payment_status: 'paid' }));
  want(r503.status === 500, `a 503 on the buyer email should answer 500 so Stripe retries (got ${r503.status})`);
  mailAnswer = null;
  const freeSub = await run(session('xpertrank', { mode: 'subscription', amount_total: 0, amount_subtotal: 26900, payment_status: 'no_payment_required', metadata: { kind: 'xpertrank', item: 'care:basic' } }));
  want(hooks(freeSub, '/hooks/paid').length === 1 && mails(freeSub).length === 1 && /^Free test order/.test(mails(freeSub)[0].body.subject), 'a free test code (no_payment_required) should still invite and send the "Free test order" team email, as before');
}
// /paid/ is shown before a bank payment may be confirmed (FPX business banking, 2026-11-30): never claim it went through.
{
  const paidPage = fs.readFileSync(path.join(dist, 'paid', 'index.html'), 'utf8');
  if (/payment (went through|was successful|has been received)|is booked|has started|is paid and|receipt straight away|This was a one-time payment/i.test(paidPage)) fail('dist/paid/index.html', 'the thank-you page must not say the order is paid, booked or started before the payment is confirmed (a bank payment can still be pending)');
}
// Code protection (scripts/obfuscate.mjs): no source maps anywhere, our scripts are obfuscated, three.js is left alone.
{
  const fs2 = await import('node:fs'), path2 = await import('node:path');
  const walk = (d) => fs2.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path2.join(d, e.name)) : [path2.join(d, e.name)]));
  for (const f of walk('dist')) {
    if (f.endsWith('.map')) fail(f, 'source map in the build: never ship source maps');
    if (/\.(js|html)$/.test(f) &&fs2.readFileSync(f, 'utf8').includes('sourceMappingURL') && !f.includes('vendor')) fail(f, 'sourceMappingURL found: never ship source maps');
  }
  if (process.env.OBFUSCATE !== 'off') for (const f of fs2.readdirSync('dist/js')) {
    if (f === 'land.js' || !f.endsWith('.js')) continue;
    const code = fs2.readFileSync(path2.join('dist/js', f), 'utf8'); // the hidden word list is rotated with push/shift at the top of every obfuscated file
    if (!(code.includes("['push']") && code.includes("['shift']"))) fail('js/' + f, 'script does not look obfuscated (did scripts/obfuscate.mjs run?)');
  }
}
console.log(`${pages.length} page(s) checked, ${errors} problem(s), ${placeholders} placeholder(s).`);
if (process.env.STRICT && placeholders) { console.log('STRICT: placeholders must be filled before going live.'); process.exit(1); }
process.exit(errors ? 1 : 0);
