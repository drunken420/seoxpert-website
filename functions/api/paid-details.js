import { money } from '../../src/data/packages.ts';
import { myt } from '../../src/lib/team-mail.js';

const SESSION_ID = /^cs_(live|test)_[A-Za-z0-9]{10,200}$/;
const PER_HOUR = 30;
const STRIPE_TIMEOUT = 5000;
const lookups = new Map();
let currentHour;

const FPX_BANKS = {
  affin_bank: 'Affin Bank',
  agrobank: 'Agrobank',
  alliance_bank: 'Alliance Bank',
  ambank: 'AmBank',
  bank_islam: 'Bank Islam',
  bank_muamalat: 'Bank Muamalat',
  bank_of_china: 'Bank of China',
  bank_rakyat: 'Bank Rakyat',
  bsn: 'Bank Simpanan Nasional',
  cimb: 'CIMB Bank',
  deutsche_bank: 'Deutsche Bank',
  hong_leong_bank: 'Hong Leong Bank',
  hsbc: 'HSBC',
  kfh: 'Kuwait Finance House',
  maybank2e: 'Maybank2E',
  maybank2u: 'Maybank2u',
  ocbc: 'OCBC Bank',
  pb_enterprise: 'Public Bank (PB enterprise)',
  public_bank: 'Public Bank',
  rhb: 'RHB Bank',
  standard_chartered: 'Standard Chartered',
  uob: 'UOB',
};

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});
const notFound = () => json({ error: 'Not found' }, 404);
const unavailable = () => json({ error: 'Payment details unavailable' }, 502);

async function allowLookup(request, kv) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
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

  try {
    if (!(await allowLookup(request, env.CHAT_KV))) return json({ error: 'Payment details unavailable' }, 429);
    const stripe = env.STRIPE_API || 'https://api.stripe.com/v1';
    const expand = new URLSearchParams({ 'expand[]': 'payment_intent.latest_charge' });
    const response = await fetch(`${stripe}/checkout/sessions/${id}?${expand}`, {
      headers: { Authorization: `Bearer ${key}` },
      redirect: 'error',
      signal: AbortSignal.timeout(STRIPE_TIMEOUT),
    });
    if (response.status === 404) return notFound();
    if (!response.ok) return unavailable();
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
      amount: money(amount / 100, currency === 'myr' ? 'RM' : 'USD'),
      status: paymentStatus(session, charge, isFpx),
    };
    if (isFpx) {
      const bank = method.fpx?.bank;
      details.sellerOrderNumber = textOrNull(charge.statement_descriptor);
      details.fpxTransactionId = textOrNull(method.fpx?.transaction_id);
      details.bank = Object.hasOwn(FPX_BANKS, bank) ? FPX_BANKS[bank] : null;
    }
    return json(details);
  } catch {
    return unavailable();
  }
}
