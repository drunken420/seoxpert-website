import { createCheckout, ready } from './checkout.js';
import { allowAttempt, findPromotion, normaliseCode, pickItem } from './_code.js';
import { lookupIp } from './paid-details.js';

const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
const pickPackage = { ok: true, pick: true };
const unavailable = { ok: false, message: 'This code is unavailable. Ask SEOXpert for a new code.' };
const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...(status === 405 ? { allow: 'POST' } : {}) },
});

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return json(unavailable, 405);
  const { origin, hostname } = new URL(request.url);
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (request.headers.get('origin') !== origin || mediaType !== 'application/json') return json(unavailable);
  const ip = request.headers.get('CF-Connecting-IP') || (loopback.has(hostname) ? 'local' : '');
  if (!ip) return json(unavailable);

  try {
    // IPv6 is counted per /64, so rotating addresses can't dodge the limit (Mythos M1, 5 Dec 2026).
    if (!(await allowAttempt(lookupIp(ip), env.CHAT_KV))) return json(unavailable, 429);
  } catch {
    console.log('code: rejected: rate limit unavailable');
    return json(unavailable);
  }

  const body = await request.json().catch(() => null);
  const code = normaliseCode(body?.code);
  if (!code) {
    console.log('code: invalid format');
    return json(unavailable);
  }
  if (!ready(env, request.url)) return json(unavailable);

  const hasSelection = body.item != null && body.item !== '';
  try {
    const promotion = await findPromotion(env, code);
    const item = promotion && pickItem(promotion.pkg, body.item);
    if (item?.fragment) return json({ ok: true, go: 'https://foresight.seoxpert.my/join/#' + item.fragment + '=' + code });
    if (item?.id) {
      const checkout = await createCheckout(env, origin, { item: item.id, cur: body.cur, bill: body.bill }, { promotion });
      if (checkout.ok) return json({ ok: true, go: checkout.url });
    } else if (promotion && hasSelection) {
      console.log('code: rejected: item');
    }
  } catch {
    // Stripe errors and fetch exceptions can include the query string.
    console.log('code: rejected: Stripe unavailable');
  }
  // Before a selection, any code that did not route gets the same prompt.
  return json(hasSelection ? unavailable : pickPackage);
}
