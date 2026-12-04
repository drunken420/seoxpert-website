import { createCheckout, ready, sameSite } from './checkout.js';
import { allowAttempt, findPromotion, normaliseCode, pickItem } from './_code.js';

const unavailable = { ok: false, message: 'This code is unavailable. Ask SEOXpert for a new code.' };
const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...(status === 405 ? { allow: 'POST' } : {}) },
});

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return json(unavailable, 405);
  if (!sameSite(request)) return json(unavailable);

  try {
    if (!(await allowAttempt(request, env.CHAT_KV))) return json(unavailable, 429);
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

  try {
    const promotion = await findPromotion(env, code);
    if (!promotion) return json(unavailable);
    const item = pickItem(promotion.pkg, body.item);
    if (!item) {
      console.log('code: rejected: item');
      return json(unavailable);
    }
    if (item.pick) return json({ ok: true, pick: true });
    if (item.fragment) return json({ ok: true, go: 'https://foresight.seoxpert.my/join/#' + item.fragment + '=' + code });

    const origin = new URL(request.url).origin;
    const checkout = await createCheckout(env, origin, { item: item.id, cur: body.cur, bill: body.bill }, { promotion });
    return checkout.ok ? json({ ok: true, go: checkout.url }) : json(unavailable);
  } catch {
    // Stripe errors and fetch exceptions can include the query string.
    console.log('code: rejected: Stripe unavailable');
    return json(unavailable);
  }
}
