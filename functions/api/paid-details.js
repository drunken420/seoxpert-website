import { money } from '../../src/data/packages.ts';
import { myt } from '../../src/lib/team-mail.js';
import { kindOf } from './checkout.js';

const SESSION_ID = /^cs_(live|test)_[A-Za-z0-9]{10,200}$/;
const PER_HOUR = 30;
const STRIPE_TIMEOUT = 5000;
const STRIPE_ERROR_TYPES = ['api_error', 'card_error', 'idempotency_error', 'invalid_request_error'];
const STRIPE_ERROR_CODES = ['resource_missing', 'permission_denied', 'secret_key_required', 'api_key_expired', 'rate_limit'];
const LOOKUP_ERROR_NAMES = ['AbortError', 'TimeoutError', 'TypeError'];
const errorLabel = (labels, value) => labels.find((label) => label === value) ?? 'other';
const lookups = new Map();
let currentHour;

// Stripe's FPX bank display names (Bank reference table in Stripe's FPX guide, read 1 Dec 2026:
// https://docs.stripe.com/payments/fpx/accept-a-payment?payment-ui=elements#bank-reference). The last four codes are on the
// Charge object but have no Stripe display name, so they use the bank's own name. Unknown codes fall back to the raw code.
const FPX_BANKS = {
  affin_bank: 'Affin Bank', agrobank: 'AGRONet', alliance_bank: 'Alliance Bank (Personal)', ambank: 'AmBank',
  bank_islam: 'Bank Islam', bank_muamalat: 'Bank Muamalat', bank_of_china: 'Bank of China', bank_rakyat: 'Bank Rakyat',
  bsn: 'BSN', cimb: 'CIMB Clicks', hong_leong_bank: 'Hong Leong Bank', hsbc: 'HSBC Bank', kfh: 'KFH',
  maybank2e: 'Maybank2E', maybank2u: 'Maybank2U', mbsb_bank: 'MBSB Bank', ocbc: 'OCBC Bank', public_bank: 'Public Bank',
  rhb: 'RHB Bank', standard_chartered: 'Standard Chartered', uob: 'UOB Bank',
  bnp_paribas: 'BNP Paribas', citibank: 'Citibank', deutsche_bank: 'Deutsche Bank', pb_enterprise: 'PB Enterprise',
};

// Seller Order No.: Stripe's FPX page says "If you don't provide a payment-level descriptor, Stripe uses the account-level
// statement descriptor" (https://docs.stripe.com/payments/fpx#statement-descriptors). Our checkout sets none (setting one
// would break card payments), and Charge.statement_descriptor can then be null, so show the account's descriptor.
// SEOXPERT.MY was read from a live charge on 1 Dec 2026; STATEMENT_DESCRIPTOR in Cloudflare overrides it if it ever changes.
const ACCOUNT_DESCRIPTOR = 'SEOXPERT.MY';

// Amounts with cents keep two decimals (RM799.50, never RM799.5); whole amounts stay as money() writes them.
const showAmount = (minor, cur) => (minor % 100 === 0 ? money(minor / 100, cur)
  : (cur === 'RM' ? 'RM' : 'US$') + (minor / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});
const notFound = () => json({ error: 'Not found' }, 404);
// 503, not 502: Cloudflare swaps a function's 502 for its own "error code: 502" page (seen live 3 Dec 2026).
const unavailable = () => json({ error: 'Payment details unavailable' }, 503);

/** One rate-limit key per IPv4 address, or per IPv6 /64 (one home or phone network), so rotating IPv6 addresses can't dodge a limit. */
export function lookupIp(ip) {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const prefix = head ? head.split(':') : [];
  if (tail !== undefined && prefix.length < 4) {
    const suffix = tail ? tail.split(':') : [];
    // A dotted IPv4 suffix takes up two hextets in an IPv6 address.
    const suffixLength = suffix.length + (tail.includes('.') ? 1 : 0);
    const zeros = Math.max(0, 8 - prefix.length - suffixLength);
    prefix.push(...Array(zeros).fill('0'), ...suffix);
  }
  return prefix.slice(0, 4).map((hextet) => hextet.replace(/^0+(?=[0-9a-f])/, '')).join(':');
}

async function allowLookup(request, kv) {
  const ip = lookupIp(request.headers.get('CF-Connecting-IP') || 'local');
  const hour = Math.floor(Date.now() / 3600000);
  if (hour !== currentHour) {
    lookups.clear();
    currentHour = hour;
  }
  const count = (lookups.get(ip) || 0) + 1;
  if (count > PER_HOUR || (count === 1 && lookups.size >= 5000)) return false;
  lookups.set(ip, count);

  // KV is shared but eventually consistent. The isolate also reserves a slot before any I/O.
  if (kv) {
    try {
      const key = `paid-details:ip:${ip}:${hour}`;
      const shared = Number(await kv.get(key)) || 0;
      if (shared >= PER_HOUR) return false;
      await kv.put(key, String(Math.max(shared + 1, count)), { expirationTtl: 3700 });
    } catch {
      // Keep the isolate limit if KV is unavailable or throttles a hot key.
    }
  }
  return true;
}

function paymentStatus(session, charge, isFpx) {
  if (session.payment_status === 'no_payment_required') return 'No payment required';
  if (charge) {
    if (charge.status === 'succeeded') return 'Payment confirmed';
    if (isFpx && (charge.status === 'pending' || charge.status === 'processing')) return 'Waiting for your bank';
    return 'Not completed';
  }
  return session.payment_status === 'paid' ? 'Payment confirmed' : 'Not completed';
}

const textOrNull = (value) => typeof value === 'string' && value ? value : null;

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  // Browser GET requests can omit Origin, so check Fetch Metadata when available too.
  if ((origin !== null && origin !== url.origin) || (fetchSite !== null && fetchSite !== 'same-origin')) {
    return json({ error: 'Payment details unavailable' }, 403);
  }
  const id = url.searchParams.get('session_id') || '';
  if (!SESSION_ID.test(id)) return notFound();
  const key = String(env.STRIPE_SECRET_KEY || '').trim();
  if (!key) return unavailable();
  if (kindOf(key) === 'live' && !/(^|\.)seoxpert\.my$/.test(url.hostname)) return unavailable();

  try {
    if (!(await allowLookup(request, env.CHAT_KV))) return json({ error: 'Payment details unavailable' }, 429);
    const stripe = env.STRIPE_API || 'https://api.stripe.com/v1';
    const expand = new URLSearchParams({ 'expand[]': 'payment_intent.latest_charge' });
    const response = await fetch(`${stripe}/checkout/sessions/${id}?${expand}`, {
      headers: { Authorization: `Bearer ${key}` },
      redirect: 'manual', // Workers only allow follow or manual (the error mode threw a TypeError live, 3 Dec 2026); a 3xx simply isn't ok.
      signal: AbortSignal.timeout(STRIPE_TIMEOUT),
    });
    if (response.status === 404) return notFound();
    if (!response.ok) {
      const err = (await response.json().catch(() => null))?.error;
      const type = errorLabel(STRIPE_ERROR_TYPES, err?.type);
      const code = errorLabel(STRIPE_ERROR_CODES, err?.code);
      console.log(`paid-details: Stripe answered ${response.status} ${type} ${code}`);
      return unavailable();
    }
    const session = await response.json();
    if (session.status === 'open' && session.payment_status === 'unpaid') return notFound();
    if (session.id !== id) return unavailable();

    const charge = session.payment_status === 'no_payment_required' ? null : session.payment_intent?.latest_charge;
    const { created, currency } = charge ?? session;
    const amount = charge ? charge.amount : session.amount_total;
    if (!Number.isSafeInteger(created) || !Number.isSafeInteger(amount)
      || amount < 0 || !['myr', 'usd'].includes(currency)) return unavailable();

    const method = charge?.payment_method_details;
    const isFpx = method?.type === 'fpx';
    const details = {
      date: myt(new Date(created * 1000)),
      amount: showAmount(amount, currency === 'myr' ? 'RM' : 'USD'),
      status: paymentStatus(session, charge, isFpx),
    };
    if (isFpx) {
      const bank = method.fpx?.bank;
      details.sellerOrderNumber = textOrNull(charge.statement_descriptor) || textOrNull(env.STATEMENT_DESCRIPTOR) || ACCOUNT_DESCRIPTOR;
      details.fpxTransactionId = textOrNull(method.fpx?.transaction_id);
      details.bank = Object.hasOwn(FPX_BANKS, bank) ? FPX_BANKS[bank] : textOrNull(bank);
    }
    return json(details);
  } catch (e) {
    console.log(`paid-details: lookup failed (${errorLabel(LOOKUP_ERROR_NAMES, e?.name)})`);
    return unavailable();
  }
}
