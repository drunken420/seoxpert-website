// Stripe tells us here when something happens to a payment (Cloudflare Pages Function, runs at /api/stripe-webhook).
// We check the message really came from Stripe (its signature), then email contact@seoxpert.my so our team can start:
//   checkout.session.completed     checkout finished (Trial, XpertRank, a build, or a dashboard upgrade)
//   invoice.payment_failed         a monthly XpertRank payment failed (Stripe retries and emails the client itself)
//   customer.subscription.deleted  an XpertRank plan was cancelled
//   checkout.session.async_payment_succeeded / _failed  a bank payment that the bank confirms later (2026-11-30, FPX)
// Bank payments (FPX business banking) can finish checkout as "unpaid" and be confirmed minutes or hours later. Then
// checkout.session.completed only tells the team it is pending (no buyer email, no dashboard invite, no Tasks note),
// and the later async_payment_succeeded is handled exactly like a paid checkout.session.completed. Card, GrabPay and
// personal FPX are "paid" straight away; free test codes are "no_payment_required" and work as before.
// Stripe sends the client their receipt. We send a separate buyer email for Trial, XpertRank, build and upgrade orders.
// XpertInsight hears about build orders, failed payments and cancellations too (notify(), for its team Tasks board).
//
// Settings (Cloudflare Pages > Settings > Variables and Secrets): STRIPE_WEBHOOK_SECRET (whsec_..., from the webhook
// you add in Stripe for https://seoxpert.my/api/stripe-webhook) and RESEND_API_KEY (already there for the contact form).
import { orderMail } from './order-mail.js';
import { teamMail } from '../../src/lib/team-mail.js';

/** Our own payment alert (src/lib/team-mail.js layout): the amount big in the band, a status chip, Open in Stripe. */
export function paymentMail(ev, m) {
  const type = ev.type, failed = type === 'invoice.payment_failed' || type === 'checkout.session.async_payment_failed', ended = type === 'customer.subscription.deleted';
  const pending = !!m.pending;
  const tone = failed ? 'failed' : ended ? 'ended' : pending ? 'free' : m.free ? 'free' : 'paid';
  const money = m.rows.find((r) => r[0] === 'Paid' || r[0] === 'Amount');
  // "build:business" style ids read as a name ("Business"), so the title says what was bought in plain words
  const pretty = (s) => String(s ?? '').replace(/(?:build|care|xpertrank|trial|fs):([a-z_]+)/g, (_, id) => id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' '));
  const what = pretty((m.rows.find((r) => r[0] === 'For' || r[0] === 'Plan') || [])[1] || '');
  const name = (m.rows.find((r) => r[0] === 'Name') || [])[1];
  const email = m.reply || (m.rows.find((r) => r[0] === 'Email') || [])[1];
  return teamMail({
    tone, test: !ev.livemode, date: new Date((ev.created ?? ev.data.object.created) * 1000),
    kicker: failed ? 'Payment failed' : ended ? 'Plan cancelled' : pending ? 'Payment pending' : m.free ? 'Free test order' : 'New payment',
    title: what || m.subject, big: !ended && money && !m.free ? money[1] : '', sub: name ? `From ${name}` : '',
    chip: type === 'checkout.session.async_payment_failed' ? 'Not paid' : failed ? 'Stripe will retry' : ended ? 'Cancelled' : pending ? 'Waiting for the bank' : m.free ? 'Nothing charged' : 'Paid',
    actions: [[m.link, 'Open in Stripe'], email ? [`mailto:${email}`, 'Email them'] : null],
    rows: m.rows.filter((r) => r !== money || m.free).map((r) => (r[0] === 'Email' && r[1] ? [r[0], r[1], `mailto:${r[1]}`] : r[0] === 'For' || r[0] === 'Plan' ? [r[0], pretty(r[1])] : r)),
    note: String(m.next || '').replace(/^Next:\s*/, ''), // the box already says "Next step"
    foot: 'Sent by Stripe through seoxpert.my. Stripe emails the client their own receipt.',
  });
}
const FROM = 'SEOXpert <orders@seoxpert.my>'; // Suhen 2026-12-08: never hello@ ("i dont really like the email hello"); he picked orders@
const TO = 'contact@seoxpert.my';
// Suhen 2026-11-17: a copy of every purchase and free-code alert to his personal email as well. The address lives only in
// the Cloudflare Pages variable ALERT_TO (comma list allowed), never in this repo. Sent as a hidden copy (Bcc).
export const alertCopy = (env) => { const to = String(env.ALERT_TO || '').split(',').map((s) => s.trim()).filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)); return to.length ? { bcc: to } : {}; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n, c) => (String(c).toLowerCase() === 'usd' ? 'US$' : 'RM') + (n / 100).toLocaleString('en-US', { minimumFractionDigits: n % 100 ? 2 : 0 });

/** Stripe-Signature: t=<time>,v1=<hmac>. The HMAC-SHA256 of "<time>.<body>" with our secret must match, and be under 5 minutes old. */
export async function verify(body, header, secret, now = Date.now()) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')).filter((p) => p.length === 2 && p[0] === 't'));
  const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  const t = +parts.t; if (!t || !sigs.length || Math.abs(now / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${body}`)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sigs.some((s) => s.length === hex.length && [...s].reduce((d, ch, i) => d | (ch.charCodeAt(0) ^ hex.charCodeAt(i)), 0) === 0);
}

export const SUCCEEDED = 'checkout.session.async_payment_succeeded', ASYNC_FAILED = 'checkout.session.async_payment_failed';
const CHECKOUT_EVENTS = ['checkout.session.completed', SUCCEEDED, ASYNC_FAILED];
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isId = (value) => typeof value === 'string' && value.length > 0;
const isTimestamp = (seconds) => Number.isInteger(seconds) && seconds >= 0 && Number.isFinite(new Date(seconds * 1000).getTime());
const hasStrings = (object, keys) => keys.every((key) => object[key] == null || typeof object[key] === 'string');
const hasNumbers = (object, keys) => keys.every((key) => object[key] == null || Number.isFinite(object[key]));
const isMetadata = (value) => isRecord(value) && Object.values(value).every((item) => typeof item === 'string');

function validEvent(ev) {
  if (!isRecord(ev) || !isId(ev.type) || !isId(ev.id) || !isRecord(ev.data?.object)
    || (ev.livemode != null && typeof ev.livemode !== 'boolean')) return false;
  const o = ev.data.object;
  const checkout = CHECKOUT_EVENTS.includes(ev.type);
  const invoice = ev.type === 'invoice.payment_failed';
  const subscription = ev.type === 'customer.subscription.deleted';
  if (!checkout && !invoice && !subscription) return true;
  if (!isId(o.id) || !isTimestamp(ev.created ?? o.created)) return false;
  if (invoice) return hasStrings(o, ['customer_email', 'currency']) && hasNumbers(o, ['amount_due', 'attempt_count']);
  if (!isMetadata(o.metadata)) return false;
  if (subscription) return hasStrings(o, ['customer']);
  const { customer_details: customer, custom_fields: fields } = o;
  return (o.created == null || isTimestamp(o.created))
    && hasStrings(o, ['currency', 'payment_status', 'mode', 'payment_intent', 'subscription', 'customer_email'])
    && hasNumbers(o, ['amount_total', 'amount_subtotal'])
    && (customer == null || (isRecord(customer) && hasStrings(customer, ['email', 'name', 'phone'])))
    && (fields == null || (Array.isArray(fields) && fields.every((field) => isRecord(field)
      && hasStrings(field, ['key']) && (field.text == null || (isRecord(field.text) && hasStrings(field.text, ['value']))))));
}
/** A completed checkout stays pending until Stripe says "paid" or "no_payment_required" (2026-12-01). */
export const pendingCheckout = (ev) => ev.type === 'checkout.session.completed'
  && !['paid', 'no_payment_required'].includes(ev.data?.object?.payment_status);
/** A late bank confirmation reads exactly like a paid checkout from here on (same Checkout Session object). */
export const asPaid = (ev) => (ev && ev.type === SUCCEEDED ? { ...ev, type: 'checkout.session.completed' } : ev);

/** The email for one Stripe event, or null when we don't need to hear about it. */
export function mail(ev) {
  const o = ev.data && ev.data.object || {};
  const dash = (path) => `https://dashboard.stripe.com/${ev.livemode ? '' : 'test/'}${path}`;
  if (ev.type === 'checkout.session.completed' || ev.type === ASYNC_FAILED) {
    const m = o.metadata || {}, who = o.customer_details || {};
    // The boxes from checkout.js fields(): name, company, website (older payments had one box, website or business name).
    const box = {}; (o.custom_fields || []).forEach((f) => { if (f.text && f.text.value) box[f.key] = f.text.value; });
    const site = box.website || (m.slug ? `insight.seoxpert.my/${m.slug}/` : m.kind === 'build' ? 'None yet' : 'Not given');
    const what = { foresight: m.plan || 'XpertForesight', insight: 'XpertInsight (stand-alone)', trial: m.product === 'seoxpert-insight-trial' ? 'XpertInsight 14-day pass' : 'XpertRank Trial', xpertrank: 'XpertRank', build: 'XpertForge website build', upgrade: 'XpertRank upgrade from the XpertInsight dashboard' }[m.kind] || 'A payment';
    const rows = [['Paid', money(o.amount_total || 0, o.currency)], ['For', `${what}: ${m.item || ''}${m.bill && m.bill !== 'once' ? `, every ${m.bill}` : ''}`], ['Name', box.name || who.name], ['Company', box.company], ['Email', who.email], ['Phone', who.phone], ['Website', site]];
    const next = { trial: m.product === 'seoxpert-insight-trial' ? 'Next: confirm dashboard access for one website for 14 days. No SEO work is included.' : 'Next: set up their XpertInsight Trial (setup page, "Let the client set it up") and email them.', xpertrank: 'Next: check the signed XpertRank plan and build record, then confirm access in XpertInsight and email them.', build: 'Next: email them to start planning their website. It is paid in full.', upgrade: `Their dashboard (${m.slug || 'their link'}) switches to the new plan by itself. Nothing to change; maybe say thank you.` }[m.kind] || '';
    // A free test code (XpertInsight team home "Free test codes"): 100% off, so nothing was paid.
    const free = (o.amount_total || 0) === 0 && (o.amount_subtotal || 0) > 0;
    if (free) { rows[0] = ['Paid', `Nothing: a free test code took off ${money(o.amount_subtotal, o.currency)}`]; }
    const why = free ? (m.kind === 'build' ? 'A free test code was used, so nothing was paid. Check with them before starting any work.' : next) : next;
    const link = dash(o.payment_intent ? `payments/${o.payment_intent}` : o.subscription ? `subscriptions/${o.subscription}` : 'payments');
    const test = ev.livemode ? '' : ' (TEST)';
    if (ev.type === ASYNC_FAILED) { rows[0] = ['Amount', money(o.amount_total || 0, o.currency)]; return { subject: `Bank payment failed: ${what}, ${money(o.amount_total || 0, o.currency)}${test}`, reply: who.email, rows, next: 'The bank did not confirm this online banking payment, so nothing was paid and nothing was set up. You may want to email them to try again.', link }; }
    if (pendingCheckout(ev)) { rows[0] = ['Amount', money(o.amount_total || 0, o.currency)]; return { pending: true, subject: `Payment pending: ${what}, ${money(o.amount_total || 0, o.currency)}${test}`, reply: who.email, rows, next: m.kind === 'foresight' ? 'Checkout is complete and the online banking payment is waiting for their bank to confirm it. XpertForesight sets up their account by itself once it is confirmed; you get a "Bank payment failed" email if it does not go through.' : 'Checkout is complete and the online banking payment is waiting for their bank to confirm it. Do not start yet: you get a "New payment" email when it is confirmed, or a "Bank payment failed" email if it does not go through. (Ignore this if you already had a "New payment" email for this order.)', link }; }
    return { free, subject: `${free ? 'Free test order' : 'New payment'}: ${what}, ${money(o.amount_total || 0, o.currency)}${ev.livemode ? '' : ' (TEST)'}`, reply: who.email, rows, next: why, link: dash(o.payment_intent ? `payments/${o.payment_intent}` : o.subscription ? `subscriptions/${o.subscription}` : 'payments') };
  }
  if (ev.type === 'invoice.payment_failed') return { subject: `XpertRank payment failed${ev.livemode ? '' : ' (TEST)'}`, reply: o.customer_email, rows: [['Amount', money(o.amount_due || 0, o.currency)], ['Email', o.customer_email], ['Attempt', o.attempt_count]], next: 'Stripe tries again and emails the client. You may want to check in with them.', link: dash(`invoices/${o.id}`) };
  if (ev.type === 'customer.subscription.deleted' && (o.metadata || {}).kind === 'foresight') return { subject: `XpertForesight plan cancelled${ev.livemode ? '' : ' (TEST)'}`, rows: [['Plan', (o.metadata || {}).plan], ['Customer', o.customer]], next: 'Their XpertForesight account stops by itself at the end of the paid time. Nothing to change.', link: dash(`subscriptions/${o.id}`) };
  if (ev.type === 'customer.subscription.deleted') return { subject: `XpertRank plan cancelled${ev.livemode ? '' : ' (TEST)'}`, rows: [['Plan', (o.metadata || {}).item], ['Customer', o.customer]], next: 'Change their plan or end their account on the XpertInsight setup page.', link: dash(`subscriptions/${o.id}`) };
  return null;
}

const DEFAULT_INSIGHT_URL = 'https://insight.seoxpert.my';

function dashboardUrl(env, setting = 'INSIGHT_URL') {
  const value = String(env[setting] ?? '').trim();
  if (!value) return DEFAULT_INSIGHT_URL;
  if (/^https:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const allowedHost = /^(?:[a-z0-9-]+\.)*(?:seoxpert\.my|(?:xpertinsight|xpertforesight|seoxpert-site)\.pages\.dev)$/.test(url.hostname);
      if (allowedHost && !url.username && !url.password && !url.search && !url.hash) {
        return url.origin + url.pathname.replace(/\/+$/, '');
      }
    } catch { /* invalid URL */ }
  }
  console.log(`Stripe webhook: invalid ${setting}, using the default XpertInsight URL`);
  return DEFAULT_INSIGHT_URL;
}

// Use the fetch deadline even when the response stream does not observe the fetch signal.
async function readBeforeTimeout(signal, read) {
  if (signal.aborted) throw signal.reason;
  let onAbort;
  const timeout = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([timeout, read()]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

// Both dashboard hooks use the same retry contract. Keep upstream response details out of logs and emails.
async function dashboardHook(env, path, payload, f, ms) {
  let signal;
  try {
    signal = AbortSignal.timeout(ms);
    const r = await f(`${dashboardUrl(env)}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), redirect: 'manual', signal });
    if (r.status >= 300 && r.status < 400) {
      console.log(`hook ${path} redirected (${r.status}): check the /hooks Access Bypass`);
      return { retry: true, confirmed: false };
    }
    if ([202, 408, 425, 429].includes(r.status) || (r.status >= 500 && r.status < 600)) {
      console.log(`hook ${path} answered ${r.status} (retry)`);
      return { retry: true, confirmed: false };
    }
    if (r.status >= 400 && r.status < 500) {
      console.log(`Dashboard ${path} answered ${r.status}`);
      return { retry: false, confirmed: false, refused: true };
    }

    // A non-JSON reply is valid. A read failure or a timeout is a network error and should retry.
    const body = await readBeforeTimeout(signal, () => r.text());
    let j;
    try { j = JSON.parse(body); } catch { /* no JSON */ }
    const retry = j?.pending === true;
    if (retry || (r.ok && j?.ok === false)) {
      console.log(`hook ${path} answered ${r.status} (${retry ? 'pending, retry' : 'ok: false'})`);
    }
    const confirmed = !retry && !!((r.ok && j?.ok) || j?.already);
    return { retry, confirmed, refused: !retry && !confirmed && j?.ok === false };
  } catch {
    console.log(`hook ${path}: ${signal?.aborted ? 'timeout' : 'network error'}`);
    return { retry: true, confirmed: false };
  }
}

/** Ask the dashboard to fulfill the order. It reads the session from Stripe with its own key. */
export async function invite(env, session, f = fetch, ms = 8000) {
  return dashboardHook(env, '/hooks/paid', { session }, f, ms);
}

/** Send Stripe ids to XpertInsight for its team Tasks board. */
export async function notify(env, path, payload, f = fetch, ms = 4000) {
  return dashboardHook(env, path, payload, f, ms);
}

/** What XpertInsight hears about for its Tasks board: a website build order (shows as "not started yet"), and failed
 *  payments and cancellations (to follow up). Every other event: nothing, as before. */
export const LIVE_AGAIN = ['customer.subscription.updated', 'customer.subscription.resumed'];
export function tasksFor(ev) {
  const o = (ev && ev.data && ev.data.object) || {};
  if (ev.type === 'checkout.session.completed' && (o.metadata || {}).kind === 'build' && !pendingCheckout(ev)) return [['/hooks/paid', { session: o.id }]];
  if (ev.type === 'invoice.payment_failed' || ev.type === 'customer.subscription.deleted') return [['/hooks/event', { id: ev.id, object: o.id }]];
  // 2026-12-01 (Dashboards #94): a subscription that is live again reopens a locked dashboard. Hook only, no team email.
  if (LIVE_AGAIN.includes(ev.type) && isId(o.id)) return [['/hooks/event', { id: ev.id, object: o.id }]];
  return [];
}

/** Resend deduplicates the same key for 24 hours. Checkout emails are keyed by session and outcome, others by event. */
export function mailKey(ev, who, m = {}) {
  const o = (ev && ev.data && ev.data.object) || {};
  const checkout = ev.type === 'checkout.session.completed' || ev.type === ASYNC_FAILED;
  const what = ev.type === ASYNC_FAILED ? 'failed' : m.pending ? 'pending' : checkout ? 'paid' : ev.type;
  return `sx-${checkout ? o.id || ev.id : ev.id}-${what}-${who}`.slice(0, 256);
}

/** Resend's 409 answers (https://resend.com/docs/dashboard/emails/idempotency-keys): only "invalid_idempotent_request" means an
 *  email with this key was already accepted. "concurrent_idempotent_requests" (the first one is still being sent) or any
 *  other 409 is NOT a success: answer 500 so Stripe tries again. */
export async function alreadySent(res, signal) {
  if (!res || res.status !== 409) return false;
  const read = () => res.json().catch(() => ({}));
  const j = signal ? await readBeforeTimeout(signal, read) : await read();
  const sent = !!j && j.name === 'invalid_idempotent_request';
  if (sent) console.log('Resend 409: this email was already accepted earlier, counted as sent'); // a trail to check in Resend's logs
  return sent;
}

function retryableMailStatus(status) {
  const authFailed = status === 401 || status === 403;
  if (authFailed) console.log(`Stripe webhook: Resend rejected the API key (${status})`);
  return authFailed || status === 408 || status === 409 || status === 429 || status >= 500;
}

const MAIL_TIMEOUT = 4000;
const FORESIGHT_HOOK_TIMEOUT = 5000;
const FORESIGHT_DEADLINE = FORESIGHT_HOOK_TIMEOUT + MAIL_TIMEOUT;
const REPEAT_MAIL_AGE = 23 * 60 * 60 * 1000;
const MAIL_RECORD_TTL = 4 * 24 * 60 * 60; // Covers Stripe's three-day automatic retry window.
const MAIL_STATE_TIMEOUT = 250;

async function withMailState(state, operation) {
  let timer;
  try {
    const limit = new Promise((_, reject) => { timer = setTimeout(reject, MAIL_STATE_TIMEOUT); });
    return await Promise.race([limit, operation(state.kv)]);
  } catch {
    state.warn();
  } finally {
    clearTimeout(timer);
  }
}

const sentMarker = (key) => `sx-webhook-sent:${key}`;
const recordMailState = (state, key) => withMailState(state, (kv) => kv.put(key, '1', { expirationTtl: MAIL_RECORD_TTL }));

async function sendMail(env, key, body, ms) {
  const signal = AbortSignal.timeout(ms);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: FROM, ...body }),
    signal,
    // Never follow a redirect: only Resend's own answer may mark an email as sent (GPT review, 3 Dec 2026).
    redirect: 'manual', // Workers only allow follow or manual (the error mode threw a TypeError live, 3 Dec 2026); a 3xx simply isn't ok.
  });
  const sent = res.ok || await alreadySent(res, signal);
  if (signal.aborted) throw signal.reason;
  return { sent, status: res.status };
}

async function attemptMail(ev, env, m, who, body, ms, state) {
  const key = mailKey(ev, who, m);
  const marker = sentMarker(key);
  if (state.kv) {
    const deadline = performance.now() + ms;
    if (await withMailState(state, (kv) => kv.get(marker)) === '1') return true;
    // Keep the lookup, send and marker write within the email budget.
    ms = Math.floor(deadline - performance.now() - MAIL_STATE_TIMEOUT);
  }
  if (!env.RESEND_API_KEY || ms <= 0) return false;
  let result;
  try {
    result = await sendMail(env, key, body, ms);
  } catch { return false; }
  if (result.sent) {
    if (state.kv) await recordMailState(state, marker);
    return true;
  }
  const { status } = result;
  if (retryableMailStatus(status) || (who === 'team' && status < 400)) return false;
  if (who === 'team') {
    state.teamRefusal = status;
  } else {
    console.log(`Buyer email not sent (${status}) for event ${ev.id}: send it by hand`);
  }
  state.permanentFailure = true;
  return true;
}

async function sendOrderMails(ev, env, m, timeout, state) {
  if (!state.kv) state.warn();
  const to = env.CONTACT_TO || TO;
  const team = attemptMail(ev, env, m, 'team', {
    to: [to], ...alertCopy(env), ...(m.reply ? { reply_to: m.reply } : {}), subject: m.subject,
    text: m.rows.map((r) => `${r[0]}: ${r[1] ?? ''}`).join('\n') + `\n\n${m.next}\n${m.link}`, html: paymentMail(ev, m),
  }, timeout, state);
  const o = ev.data.object;
  // Keep the quoted launch terms in session metadata. The session date (or event date)
  // dates the receipt and supplies the offer decision only for older orders.
  const om = ev.type === 'checkout.session.completed' && !m.pending ? orderMail(o, new Date((o.created ?? ev.created) * 1000)) : null;
  const buyer = !om || attemptMail(ev, env, m, 'buyer', {
    to: [om.to], reply_to: to, subject: om.subject, text: om.text, html: om.html,
  }, timeout, state);
  const [teamDone, buyerDone] = await Promise.all([team, buyer]);
  if ((!teamDone || !buyerDone) && !env.RESEND_API_KEY) {
    console.log('Stripe webhook: RESEND_API_KEY is missing');
    return new Response('mail not configured', { status: 500 });
  }
  if (!teamDone) return new Response('mail failed', { status: 500 });
  if (!buyerDone) return new Response('buyer mail failed', { status: 500 });
  return new Response('ok');
}

const dashboardRetry = () => new Response('dashboard retry', { status: 500 });
const retryNote = (action) => `If the dashboard hook could not be reached for ${action}, check the /hooks Bypass. Stripe will retry temporary issues automatically.`;
const malformedEvent = () => {
  console.log('Stripe webhook: ignored a malformed signed event');
  return new Response('ok');
};

export async function onRequestPost({ request, env, waitUntil }) {
  const body = await request.text();
  if (!(await verify(body, request.headers.get('stripe-signature'), String(env.STRIPE_WEBHOOK_SECRET || '').trim()))) return new Response('bad signature', { status: 400 });
  let event;
  try { event = JSON.parse(body); } catch { return malformedEvent(); }
  if (!validEvent(event)) return malformedEvent();
  const ev = asPaid(event);
  const tasks = tasksFor(ev);
  const followUps = tasks.length ? Promise.all(tasks.map(([path, payload]) => notify(env, path, payload))) : undefined;
  return handle(ev, env, followUps, waitUntil);
}

async function handle(ev, env, followUps, waitUntil) {
  const m = mail(ev);
  if (!m) {
    // No email for this event (e.g. a subscription live again): still finish its dashboard follow-up, same retry contract.
    if (!followUps) return new Response('ok');
    const results = await followUps;
    return results.some((result) => result.retry) ? new Response('hook retry', { status: 500 }) : new Response('ok');
  }
  const o = ev.data.object;
  const kind = !m.pending && ev.type === 'checkout.session.completed' ? o.metadata.kind : '';
  let hook;
  let deadline = Infinity;
  if (kind === 'foresight') {
    // The dashboard owns Foresight emails when setup succeeds. Reserve time for our fallback alert.
    deadline = performance.now() + FORESIGHT_DEADLINE;
    hook = await invite(env, o.id, fetch, FORESIGHT_HOOK_TIMEOUT);
    if (hook.confirmed) return new Response('ok');
    m.next = `${retryNote('XpertForesight setup')} Open the XpertForesight team page to check the customer's plan.`;
  } else {
    const freeUpgrade = kind === 'upgrade' && m.free;
    // 2026-12-01 (agreed with the Dashboards manager): every dashboard upgrade, paid or free, goes to /hooks/paid so the
    // dashboard finishes it on the server even when the buyer closes the tab (free ones also get their 14-day stop).
    if (['trial', 'xpertrank', 'insight', 'upgrade'].includes(kind)) {
      hook = invite(env, o.id);
      m.next = kind === 'upgrade'
        ? `${m.next} ${retryNote(freeUpgrade ? 'XpertInsight free-plan setup' : 'XpertInsight plan change')}`
        : `${retryNote('automatic XpertInsight invite')} Check the customer's setup before sending an invite by hand.`;
      if (kind !== 'insight' && m.free && o.mode === 'subscription') {
        m.next += ' Free code: check in Stripe that this plan is set to cancel after 14 days.';
      }
    }
  }
  if (followUps) m.next += ` ${retryNote('XpertInsight follow-up')}`;

  const state = {
    kv: env.CHAT_KV,
    permanentFailure: false,
    teamRefusal: null,
    unavailable: false,
    warn() {
      if (state.unavailable) return;
      state.unavailable = true;
      console.log('Stripe webhook: email retry state unavailable; using Resend idempotency');
    },
  };
  // Honor existing hook-only markers, including emails that permanently failed.
  const key = `sx-webhook-mail:${ev.livemode ? 'live' : 'test'}:${ev.id}`;
  const skipMail = state.kv && (hook || followUps) && Date.now() - ev.created * 1000 > REPEAT_MAIL_AGE
    && await withMailState(state, (kv) => kv.get(key)) === '1';
  let emails;
  if (skipMail) {
    console.log('Stripe webhook: skipped repeat emails for a hook-only retry older than 23 hours');
    emails = new Response('ok');
  } else {
    const timeout = Math.min(MAIL_TIMEOUT, Math.floor(deadline - performance.now()));
    emails = timeout > 0 ? sendOrderMails(ev, env, m, timeout, state) : new Response('mail failed', { status: 500 });
  }

  const [res, inviteResult, followUpResults] = await Promise.all([emails, hook, followUps]);
  const retryHook = inviteResult?.retry || followUpResults?.some((result) => result.retry);
  const paid = ev.type === 'checkout.session.completed' && o.payment_status === 'paid' && !m.free && kind !== 'foresight';
  const results = [inviteResult, ...(followUpResults || [])].filter(Boolean);
  // One record per checkout, shared by every event about it.
  const dashboardMarker = `sx-webhook-dashboard:${o.id || ev.id}`;
  if (paid && (skipMail || !res.ok || state.teamRefusal !== null) && state.kv && results.some((result) => result.confirmed)) await recordMailState(state, dashboardMarker);
  // The dashboard or the team email confirms each paid order. An earlier delivery counts too.
  let review = paid && (skipMail || state.teamRefusal !== null) && (!results.length || results.some((result) => result.refused));
  if (review && state.kv) {
    const earlier = await Promise.all([sentMarker(mailKey(ev, 'team', m)), dashboardMarker].map((marker) => withMailState(state, (kv) => kv.get(marker))));
    review = !earlier.includes('1');
  }
  // Log only the event id, never the Checkout Session id or customer details.
  if (review) console.log(`Paid order to check in Stripe: event ${ev.id}`);
  if (state.teamRefusal) console.log(`Team email not sent (${state.teamRefusal}) for event ${ev.id}: check Stripe`);
  // One confirmation per buyer: ask for another delivery only with working email records.
  if (!res.ok || (!retryHook && (!review || state.unavailable))) return res;
  if (state.kv && state.permanentFailure) {
    // Preserve the 23-hour rule for permanent failures when only the hook needs a retry.
    const record = recordMailState(state, key);
    if (waitUntil && retryHook) waitUntil(record);
    else await record;
  }
  if (!retryHook && state.unavailable) return res;
  return dashboardRetry();
}
