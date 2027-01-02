// Online payments (Cloudflare Pages Function, runs at /api/checkout). Suhen asked 2026-11-15; Stripe picked 2026-11-16.
// The browser sends the SEO plan and monthly or yearly choice only for the return address. They never affect the charge.
// The browser identifies the item and currency (RM or USD). The price always comes from src/data/packages.ts
// here on the server, so nobody can change it in their browser. We open a Stripe Checkout page and send the visitor there.
// Stripe shows the card and FPX online banking choices (GrabPay is off in Stripe, Suhen 1 Dec 2026 "Not now"), takes the payment and emails the receipt.
//
// Settings live in the Cloudflare Pages project (Settings > Variables and Secrets), never in this repo:
//   STRIPE_SECRET_KEY      required, from dashboard.stripe.com (sk_test_... while testing, sk_live_... when live)
//   STRIPE_WEBHOOK_SECRET  required for the payment emails (functions/api/stripe-webhook.js)
// While STRIPE_SECRET_KEY is missing this answers "not set up" and the pay buttons stay hidden (see ready() below).
//
// Public checkout sells XpertForge builds and the XpertInsight pass. The team starts XpertRank after launch.
import { build, trial, offerOn, offerCutoff, terms } from '../../src/data/packages.ts';

const STRIPE = 'https://api.stripe.com/v1';
const STRIPE_TIMEOUT = 5000;
/** How builds are paid online: 'off' (contact form only) or 'full' (the whole price before we start). */
export const BUILD_PAY = 'full'; // Suhen 2026-11-16: "make it 100% pay before we start"

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Stripe wants form fields, with nested names like line_items[0][price_data][currency]. */
export function form(obj, pre = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const name = pre ? `${pre}[${k}]` : k;
    if (typeof v === 'object') form(v, name, out); else out.append(name, String(v));
  }
  return out;
}

/** The thing being bought, with its price in sen or cents, worked out on the server only. */
export function item(id, cur, nowMs = Date.now()) {
  const currency = cur === 'USD' ? 'USD' : 'MYR';
  function quote(rm, usd) {
    const prices = { MYR: rm * 100, USD: usd * 100 };
    return { amount: prices[currency], currency, prices };
  }
  if (id === 'trial') return { kind: 'trial', launch: false, pid: trial.product, name: trial.name, text: trial.short, ...quote(trial.rm, trial.usd), mode: 'payment' };
  const b = build.tiers.find((t) => t.id === id);
  if (!b || BUILD_PAY !== 'full') return null;
  const launch = offerOn(new Date(nowMs)); // the launch offer extras (free months, free hosting), never the price
  const nowSec = Math.floor(nowMs / 1000);
  // Allow a minute for transport or a product retry above Stripe's 30-minute minimum.
  const expiresAt = launch ? Math.min(nowSec + 86400, Math.max(offerCutoff / 1000, nowSec + 1860)) : undefined;
  return { kind: 'build', launch, pid: `seoxpert-build-${b.id}`, name: b.name, text: `${b.short}. Paid in full before we start. ${terms.build}`, ...quote(b.rm, b.usd), mode: 'payment', expiresAt };
}

/** The line Stripe shows above its pay button for the pass or a prepaid build. */
export function submitText(it) {
  return it.kind === 'trial' ? trial.short : terms.build;
}

/** The boxes Stripe Checkout shows under the email: name, company and website. Keys stay the same for the payment email. */
export function fields(kind) {
  const box = (key, label, optional) => ({ key, type: 'text', optional: String(optional), label: { type: 'custom', custom: label } });
  return {
    0: box('name', 'Your full name', false),
    1: box('company', 'Company or business name', false),
    2: kind === 'build' ? box('website', 'Current website, if you have one', true) : box('website', 'Your website address', false),
  };
}

/** Are the pay buttons on? On seoxpert.my only with a live key (sk_live_...), so real visitors never meet Stripe's test
 *  mode; on previews (*.pages.dev) a test key is enough, so we can try a payment with Stripe's test card first.
 *  PAYMENTS=off in the Cloudflare settings turns them off everywhere. Nothing needs rebuilding when the keys change. */
export function ready(env, url) {
  const key = keyOf(env);
  if (!key || env.PAYMENTS === 'off') return false;
  const live = /(^|\.)seoxpert\.my$/.test(new URL(url).hostname);
  const liveKey = kindOf(key) === 'live';
  return live === liveKey;
}

/** The key as pasted into Cloudflare, without stray spaces or line breaks around it. */
const keyOf = (env) => String(env.STRIPE_SECRET_KEY || '').trim();
/** Which kind of key is set (never the key itself), so a wrong paste is easy to spot: live, test, publishable, other or none. */
const kindOf = (k) => (!k ? 'none' : /^[sr]k_live_/.test(k) ? 'live' : /^[sr]k_test_/.test(k) ? 'test' : /^pk_/.test(k) ? 'publishable' : 'other');
export { kindOf };

/** The pay buttons ask this once per visit (pay.js) and show themselves only when it says on. */
export function onRequestGet({ request, env }) {
  return json({ on: ready(env, request.url), key: kindOf(keyOf(env)) });
}

/** Same website only (Suhen 2026-11-17, like the contact form and the chat): the pay buttons on our own pages, never
    another website starting checkouts in our Stripe account. A request with no Origin (not from a browser page) is
    still answered, because the prices are always worked out here and nothing is charged until Stripe's page is paid. */
export function sameSite(request) {
  const o = request.headers.get('origin');
  if (!o) return true;
  try { return new URL(o).origin === new URL(request.url).origin; } catch { return false; }
}

export async function onRequestPost({ request, env }) {
  if (!sameSite(request)) return json({ ok: false, error: 'origin' }, 403);
  if (!ready(env, request.url)) return json({ ok: false, error: 'not_set_up' }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad_request' }, 400); }
  const { item, cur, care, bill } = body ?? {};
  const result = await createCheckout(env, new URL(request.url).origin, { item, cur, care, bill });
  return json(result, result.ok ? 200 : result.error === 'unknown_item' ? 400 : 502);
}

/** Shared Stripe transport. Keep credentials and upstream errors out of redemption responses. */
export function stripeFetch(env, path, options, signal = AbortSignal.timeout(STRIPE_TIMEOUT)) {
  return fetch((env.STRIPE_API || STRIPE) + path, {
    ...options, headers: { ...options.headers, Authorization: `Bearer ${keyOf(env)}` }, redirect: 'manual', signal,
  });
}

/** The website sells every item at its full package price. */
export async function createCheckout(env, origin, selection, { promotion } = {}) {
  const id = selection.item;
  const cur = selection.cur === 'USD' ? 'USD' : 'RM';
  const it = item(id, cur);
  if (!it || promotion) return { ok: false, error: 'unknown_item' };

  // Restore picker choices only. The payment is always for the quoted item alone.
  const choice = (list, key) => typeof key === 'string' && Object.hasOwn(list, key) ? list[key] : null;
  // PlanPicker.astro uses build.tiers and care.tiers positions (build:0/1/2 and care:0..3). Use Landing by name, never build:3 (rebuild explanation).
  const website = choice({ landing: 'build:landing', starter: 'build:0', business: 'build:1', growth: 'build:2' }, id);
  const seo = choice({ none: 'care:none', basic: 'care:0', plus: 'care:1', pro: 'care:2', elite: 'care:3' }, selection.care);
  const term = choice({ month: 'bill:month', year: 'bill:year' }, selection.bill);
  const query = website ? '?plan=' + [website, seo, term].filter(Boolean).join(',') : '';
  const back = it.kind === 'build' ? `/packages/${query}#plan` : '/packages/#prices';
  const meta = { item: id, kind: it.kind, cur, bill: 'once', ...(it.kind === 'trial' ? { product: trial.product } : { launch: String(it.launch) }) };
  const session = {
    mode: it.mode,
    // The dashboard checks the pass payment against the exact currency and amount quoted here.
    adaptive_pricing: it.kind === 'trial' ? { enabled: 'false' } : undefined,
    expires_at: it.expiresAt,
    line_items: { 0: { quantity: 1, price_data: { currency: it.currency.toLowerCase(), unit_amount: it.amount, product: it.pid } } },
    success_url: `${origin}/paid/?item=${encodeURIComponent(meta.item)}&kind=${it.kind}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: origin + back,
    // Stripe always asks for the email. We also ask for the name, the company and the website (Suhen 2026-11-16);
    // a new build may not have a website yet, so there it is optional. Stripe allows 3 custom fields, labels up to 50 letters.
    custom_fields: fields(it.kind),
    custom_text: { submit: { message: submitText(it) } },
    phone_number_collection: { enabled: 'true' },
    metadata: meta,
    customer_creation: 'always',
    payment_intent_data: { metadata: meta },
  };
  // Dashboard fulfilment requires the exact pass product. Only manually fulfilled builds may retry inline.
  const signal = AbortSignal.timeout(10000);
  const send = (body) => stripeFetch(env, '/checkout/sessions', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2026-10-28.endive' }, body: form(body),
  }, signal);
  try {
    let r = await send(session);
    if (it.kind === 'build' && r.status >= 400 && r.status < 500) {
      const pd = session.line_items[0].price_data;
      delete pd.product; pd.product_data = { name: it.name, description: it.text };
      r = await send(session);
    }
    const s = await r.json().catch(() => ({}));
    if (r.ok && s?.url) {
      return { ok: true, url: s.url, amount: it.amount, currency: it.currency, prices: it.prices, launch: it.launch };
    } else {
      const message = s?.error?.message;
      // Stripe can echo credentials in an error, including part of an invalid key.
      const safeMessage = typeof message === 'string'
        ? (keyOf(env) ? message.replaceAll(keyOf(env), '[redacted]') : message).replace(/\b(?:(?:sk|rk|pk)_(?:live|test)_|whsec_)[\w*-]+/g, '[redacted]')
        : 'No Checkout URL';
      console.log('Stripe checkout failed:', r.status, safeMessage);
    }
  } catch {
    console.log('Stripe checkout unavailable');
  }
  return { ok: false, error: 'stripe' };
}
