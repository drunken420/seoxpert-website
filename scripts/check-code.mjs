import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequestPost as checkout } from '../functions/api/checkout.js';

const origin = 'https://example.pages.dev';
const stripe = 'https://stripe.example/v1';
const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_example';
const unavailable = { ok: false, message: 'This code is unavailable. Ask SEOXpert for a new code.' };
const pkgCoupon = (pkg) => 'seoxpert-free-test' + (pkg === 'any' ? '' : '-' + pkg);
const promo = (pkg, extra = {}) => ({
  id: 'promo_example', active: true, max_redemptions: 1, times_redeemed: 0, expires_at: null,
  metadata: { pkg }, promotion: { coupon: pkgCoupon(pkg) }, ...extra,
});
let nextIp = 0;

const codeModule = await import('../functions/api/code.js').catch((error) => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.url?.endsWith('/functions/api/code.js')) return {};
  throw error;
});

function fixture(t, reply = () => Response.json({ data: [promo('vip')] })) {
  const calls = [], logs = [], values = new Map();
  const env = {
    STRIPE_API: stripe, STRIPE_SECRET_KEY: 'sk_test_example',
    CHAT_KV: {
      list: async ({ prefix, limit }) => {
        const keys = [...values.keys()].filter((name) => name.startsWith(prefix));
        return { keys: keys.slice(0, limit).map((name) => ({ name })), list_complete: keys.length <= limit };
      },
      put: async (key, value) => { values.set(key, value); },
    },
  };
  const ip = '192.0.2.' + ++nextIp;
  t.mock.method(console, 'log', (...args) => logs.push(args.join(' ')));
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const call = { url: new URL(url), ...options };
    calls.push(call);
    return call.url.pathname.endsWith('/promotion_codes') ? reply(call) : Response.json({ url: checkoutUrl });
  });
  const request = (path, body, headers, method = 'POST') => new Request(origin + path, {
    method, headers: { origin, 'CF-Connecting-IP': ip, ...headers },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
  return {
    calls, logs, env,
    async redeem(body, headers, method) {
      assert.equal(typeof codeModule.onRequest, 'function', 'the code endpoint must exist');
      const response = await codeModule.onRequest({ request: request('/api/code', body, headers, method), env });
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
      assert.match(response.headers.get('content-type'), /^application\/json/);
      return { status: response.status, body: await response.json() };
    },
    async checkout(body) {
      const response = await checkout({ request: request('/api/checkout', body), env });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true, url: checkoutUrl });
      return calls.at(-1).body;
    },
  };
}

for (const code of ['', 'ABC', 'FREE-ABC123!', '-AHSAN14', 'AHSAN14-', 'ABCDEFGHIJKLMNOPQRSTU', null]) {
  test('rejects invalid format before Stripe: ' + JSON.stringify(code), async (t) => {
    const f = fixture(t);
    assert.deepEqual(await f.redeem({ code }), { status: 200, body: unavailable });
    assert.equal(f.calls.length, 0);
  });
}

for (const [why, data] of [
  ['unknown', []],
  ['inactive', [promo('vip', { active: false })]],
  ['multiple redemptions allowed', [promo('vip', { max_redemptions: 2 })]],
  ['used', [promo('vip', { times_redeemed: 1 })]],
  ['expired', [promo('vip', { expires_at: 1 })]],
  ['wrong coupon', [promo('vip', { promotion: { coupon: 'another-kind' } })]],
  ['coupon for a different package', [promo('basic', { promotion: { coupon: pkgCoupon('elite') } })]],
  ['old build package', [promo('growth')]],
  ['unknown package', [promo('constructor')]],
]) {
  test('Stripe lookup rejects ' + why, async (t) => {
    const f = fixture(t, () => Response.json({ data }));
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), { status: 200, body: unavailable });
    assert.equal(f.calls.length, 1);
  });
}

for (const [code, normal, pkg, coupon] of [
  [' free-rzf8nl ', 'FREE-RZF8NL', 'vip', { coupon: { id: pkgCoupon('vip') }, promotion: null }],
  ['AHSAN14', 'AHSAN14', 'owners_vip', { source: { coupon: pkgCoupon('owners_vip') }, promotion: null }],
  ['A-B1', 'A-B1', 'fs_plus', {}],
  ...['fs_trial', 'fs_basic', 'fs_pro', 'fs_elite'].map((pkg) => ['A-B1', 'A-B1', pkg, {}]),
]) {
  test('Stripe lookup and fragment route for ' + pkg + ' with ' + code, async (t) => {
    const f = fixture(t, () => Response.json({ data: [promo(pkg, { expires_at: Math.floor(Date.now() / 1000) + 3600, ...coupon })] }));
    const fragment = pkg.startsWith('fs_') ? '#code=' : '#vip-code=';
    assert.deepEqual(await f.redeem({ code }), {
      status: 200, body: { ok: true, go: 'https://foresight.seoxpert.my/join/' + fragment + normal },
    });
    assert.equal(f.calls.length, 1);
    const call = f.calls[0];
    assert.equal(call.url.href, stripe + '/promotion_codes?code=' + normal + '&active=true&limit=1');
    assert.equal(call.method, 'GET');
    assert.equal(call.headers.Authorization, 'Bearer sk_test_example');
    assert.equal(call.redirect, 'manual');
    assert.ok(call.signal instanceof AbortSignal);
  });
}

for (const [pkg, input, item, cur, bill] of [
  ['basic', { item: 'elite', cur: 'USD', bill: 'year' }, 'basic', 'USD', 'year'],
  ['trial', { item: 'plus' }, 'trial', 'RM', 'once'],
  ['plus', {}, 'plus', 'RM', 'month'],
  ['pro', {}, 'pro', 'RM', 'month'],
  ['elite', {}, 'elite', 'RM', 'month'],
  ['any', { item: 'plus' }, 'plus', 'RM', 'month'],
  ['any', { item: 'trial' }, 'trial', 'RM', 'once'],
]) {
  test('server-applied promotion routes ' + pkg + ' to ' + item, async (t) => {
    const f = fixture(t, () => Response.json({ data: [promo(pkg)] }));
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', ...input }), { status: 200, body: { ok: true, go: checkoutUrl } });
    assert.equal(f.calls.length, 2);
    const call = f.calls[1];
    assert.equal(call.url.href, stripe + '/checkout/sessions');
    assert.equal(call.redirect, 'manual');
    assert.ok(call.signal instanceof AbortSignal);
    assert.equal(call.body.get('discounts[0][promotion_code]'), 'promo_example');
    assert.equal(call.body.has('allow_promotion_codes'), false);
    assert.equal(call.body.get('metadata[code_pkg]'), pkg);
    assert.equal(call.body.get('metadata[item]'), item);
    assert.equal(call.body.get('metadata[kind]'), item === 'trial' ? 'trial' : 'xpertrank');
    assert.equal(call.body.get('metadata[cur]'), cur);
    assert.equal(call.body.get('metadata[bill]'), bill);
    assert.equal(call.body.get('line_items[0][price_data][product]'), item === 'trial' ? 'seoxpert-trial' : 'seoxpert-xpertrank-' + item);
    assert.equal(call.body.get('line_items[0][price_data][currency]'), cur === 'USD' ? 'usd' : 'myr');
    if (bill !== 'once') {
      assert.equal(call.body.get('line_items[0][price_data][recurring][interval]'), bill);
      assert.equal(call.body.get('payment_method_collection'), 'if_required');
    }
    assert.ok(!call.body.toString().includes('AHSAN14'));
  });
}

test('any code with no selection asks the buyer to pick', async (t) => {
  const f = fixture(t, () => Response.json({ data: [promo('any')] }));
  assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), { status: 200, body: { ok: true, pick: true } });
  assert.equal(f.calls.length, 1);
});

for (const item of ['starter', 'business', 'growth', 'unknown']) {
  test('any code rejects ineligible selection ' + item, async (t) => {
    const f = fixture(t, () => Response.json({ data: [promo('any')] }));
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item }), { status: 200, body: unavailable });
    assert.equal(f.calls.length, 1);
  });
}

test('counts invalid attempts and refuses the eleventh before Stripe', async (t) => {
  const f = fixture(t);
  for (let attempt = 0; attempt < 9; attempt++) {
    assert.deepEqual(await f.redeem({ code: '' }), { status: 200, body: unavailable });
  }
  assert.equal((await f.redeem({ code: 'AHSAN14' })).body.ok, true);
  assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), { status: 429, body: unavailable });
  assert.equal(f.calls.length, 1);
});

test('honours an already exhausted shared KV count', async (t) => {
  const f = fixture(t);
  f.env.CHAT_KV.list = async () => ({ keys: Array.from({ length: 10 }, (_, n) => ({ name: 'remote:' + n })), list_complete: true });
  assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), { status: 429, body: unavailable });
  assert.equal(f.calls.length, 0);
});

for (const method of ['missing', 'list', 'put']) {
  test('fails closed on KV ' + method, async (t) => {
    const f = fixture(t);
    if (method === 'missing') delete f.env.CHAT_KV;
    else f.env.CHAT_KV[method] = async () => { throw Error('AHSAN14'); };
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), { status: 200, body: unavailable });
    assert.equal(f.calls.length, 0);
    assert.ok(f.logs.every((line) => !line.includes('AHSAN14')));
  });
}

for (const [name, reply] of [
  ['5xx', () => Response.json({ error: { message: 'AHSAN14' } }, { status: 503 })],
  ['unexpected redirect', () => Response.redirect('https://example.com')],
  ['network down', () => { throw TypeError('AHSAN14'); }],
  ['timeout', () => { throw new DOMException('AHSAN14', 'TimeoutError'); }],
  ['malformed JSON', () => new Response('AHSAN14')],
]) {
  test('Stripe lookup ' + name + ' returns generic copy and never logs code text', async (t) => {
    const f = fixture(t, reply);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), { status: 200, body: unavailable });
    assert.equal(f.calls.length, 1);
    assert.ok(f.logs.every((line) => !line.includes('AHSAN14')));
  });
}

for (const [name, reply] of [
  ['rejected', () => Response.json({ error: { message: 'AHSAN14' } }, { status: 400 })],
  ['timed out', () => { throw new DOMException('AHSAN14', 'TimeoutError'); }],
]) {
  test('discounted checkout ' + name + ' never falls back to a full-price or different product', async (t) => {
    const f = fixture(t);
    globalThis.fetch.mock.mockImplementation(async (url, options) => {
      f.calls.push({ url, ...options });
      return url.endsWith('/checkout/sessions') ? reply() : Response.json({ data: [promo('trial')] });
    });
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), { status: 200, body: unavailable });
    assert.equal(f.calls.length, 2);
    assert.ok(f.logs.every((line) => !line.includes('AHSAN14')));
  });
}

test('code endpoint refuses other methods and foreign origins before Stripe', async (t) => {
  const f = fixture(t);
  assert.deepEqual(await f.redeem({}, {}, 'GET'), { status: 405, body: unavailable });
  assert.deepEqual(await f.redeem({ code: 'AHSAN14' }, { origin: 'https://other.example' }), { status: 200, body: unavailable });
  assert.equal(f.calls.length, 0);
});

for (const item of ['trial', 'basic', 'plus', 'pro', 'elite', 'starter', 'business', 'growth']) {
  test('browser checkout has no promotion field or discount for ' + item, async (t) => {
    const f = fixture(t);
    const body = await f.checkout({
      item, code: 'AHSAN14', promotion: { id: 'promo_example', pkg: 'any' }, promotion_code: 'promo_example',
      discounts: [{ promotion_code: 'promo_example' }], allow_promotion_codes: true, metadata: { code_pkg: 'any' },
    });
    assert.equal(body.has('allow_promotion_codes'), false);
    assert.equal(body.has('discounts[0][promotion_code]'), false);
    assert.equal(body.has('metadata[code_pkg]'), false);
  });
}


test('FREE-ABC passes the agreed format but an absent promotion is unavailable', async (t) => {
  const f = fixture(t, () => Response.json({ data: [] }));
  assert.deepEqual(await f.redeem({ code: 'free-abc' }), { status: 200, body: unavailable });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url.searchParams.get('code'), 'FREE-ABC');
});

test('merges locally reserved attempts with a stale shared listing', async (t) => {
  const f = fixture(t);
  f.env.CHAT_KV.list = async () => ({
    keys: Array.from({ length: 9 }, (_, n) => ({ name: 'remote:' + n })),
    list_complete: true,
  });
  const responses = await Promise.all([f.redeem({ code: 'AHSAN14' }), f.redeem({ code: 'AHSAN14' })]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 429]);
  assert.equal(f.calls.length, 1);
});

test('uses five-second Stripe deadlines for lookup and discounted checkout', async (t) => {
  const f = fixture(t, () => Response.json({ data: [promo('basic')] }));
  const timeouts = [];
  const realTimeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    timeouts.push(ms);
    return realTimeout(ms);
  });
  assert.equal((await f.redeem({ code: 'AHSAN14' })).body.ok, true);
  assert.deepEqual(timeouts, [5000, 5000]);
});
