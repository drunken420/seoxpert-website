import { money } from '../../src/data/packages.ts';
import { myt } from '../../src/lib/team-mail.js';

const SESSION_ID = /^cs_(live|test)_[A-Za-z0-9]{10,200}$/;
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

function paymentStatus(session, intent, charge) {
  if (session.payment_status === 'paid') return 'Paid';
  if (session.payment_status === 'no_payment_required') return 'No payment required';
  if (session.status === 'expired' || charge?.status === 'failed'
    || ['canceled', 'requires_payment_method'].includes(intent?.status)) return 'Not completed';
  return session.status === 'complete' ? 'Waiting for your bank' : 'Not completed';
}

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
    const stripe = env.STRIPE_API || 'https://api.stripe.com/v1';
    const expand = new URLSearchParams();
    expand.append('expand[]', 'payment_intent.latest_charge');
    expand.append('expand[]', 'payment_intent.payment_method');
    const response = await fetch(`${stripe}/checkout/sessions/${id}?${expand}`, {
      headers: { Authorization: `Bearer ${key}` },
      redirect: 'error',
    });
    if (response.status === 404) return notFound();
    if (!response.ok) return unavailable();
    const session = await response.json();
    if (session.status === 'open' && session.payment_status === 'unpaid') return notFound();
    if (session.id !== id || !Number.isSafeInteger(session.created)
      || !Number.isSafeInteger(session.amount_total) || session.amount_total < 0
      || !['myr', 'usd'].includes(session.currency)) return unavailable();

    const intent = session.payment_intent;
    const charge = intent?.latest_charge;
    const method = intent?.payment_method;
    const chargeDetails = charge?.payment_method_details;
    const details = {
      date: myt(new Date(session.created * 1000)),
      amount: money(session.amount_total / 100, session.currency === 'myr' ? 'RM' : 'USD'),
      orderNumber: id.slice(-12),
      status: paymentStatus(session, intent, charge),
    };
    if ((chargeDetails?.type ?? method?.type) === 'fpx') {
      const bank = chargeDetails?.fpx?.bank ?? method?.fpx?.bank;
      const transactionId = chargeDetails?.fpx?.transaction_id;
      details.bank = Object.hasOwn(FPX_BANKS, bank) ? FPX_BANKS[bank] : null;
      details.fpxTransactionId = typeof transactionId === 'string' ? transactionId : null;
    }
    return json(details);
  } catch {
    return unavailable();
  }
}
