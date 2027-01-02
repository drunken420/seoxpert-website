import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { test } from 'node:test';
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { orderMail } from '../functions/api/order-mail.js';
import { build, care, money, rankFull, rankContinue, rankRenew, rankRenewed, trial, yearly } from '../src/data/packages.ts';
import { runInNewContext } from 'node:vm';
import { createCheckout, item as checkoutItem, onRequestGet as payButtons, onRequestPost as checkout } from '../functions/api/checkout.js';
import { onRequestGet as paidDetails } from '../functions/api/paid-details.js';
import { onRequestPost as contact } from '../functions/api/contact.js';
import { findEmail, unsureEmail } from '../src/lib/chat-ai.js';
import { site as company } from '../src/config.ts';
import { onRequestPost as webhook } from '../functions/api/stripe-webhook.js';

const origin = 'https://example.pages.dev';
const stripe = 'https://stripe.example/v1';
const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_example';
const unavailable = { ok: false, message: 'This code is unavailable. Ask SEOXpert for a new code.' };
const retryCode = 'We could not check your code. Please try again.';
const rejected = { status: 200, body: unavailable };
const notChecked = { status: 503, body: { ok: false, retry: true, message: retryCode } };
const paidSession = { url: checkoutUrl, amount_total: 2500 };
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

function fixture(t, reply = () => Response.json({ data: [promo('vip')] }), session = () => Response.json(paidSession)) {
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
    return call.url.pathname.endsWith('/promotion_codes') ? reply(call) : session(call);
  });
  const request = (path, body, overrides, method = 'POST', host = origin) => {
    const headers = new Headers({ origin: host, 'CF-Connecting-IP': ip, 'content-type': 'application/json' });
    for (const [key, value] of Object.entries(overrides || {})) {
      if (value === null) headers.delete(key);
      else headers.set(key, value);
    }
    return new Request(host + path, { method, headers, body: method === 'POST' ? new TextEncoder().encode(JSON.stringify(body)) : undefined });
  };
  return {
    calls, logs, env, request,
    async redeem(body, headers, method, host) {
      assert.equal(typeof codeModule.onRequest, 'function', 'the code endpoint must exist');
      const response = await codeModule.onRequest({ request: request('/api/code', body, headers, method, host), env });
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
      assert.match(response.headers.get('content-type'), /^application\/json/);
      return { status: response.status, body: await response.json() };
    },
    async checkoutResponse(body) {
      const response = await checkout({ request: request('/api/checkout', body), env });
      assert.equal(response.status, 200);
      return response.json();
    },
    async checkout(body) {
      const result = await this.checkoutResponse(body);
      assert.equal(result.url, checkoutUrl);
      assert.equal(result.ok, true);
      return calls.at(-1).body;
    },
  };
}

function paymentKeys(name, check) {
  test('payment keys for ' + name, async (t) => {
    let row = 0;
    const f = fixture(t, undefined, ({ url, method }) => method === 'POST' ? Response.json(paidSession) : Response.json({
      id: url.pathname.split('/').at(-1), created: 1700000000, amount_total: 2500, currency: 'myr', payment_status: 'paid',
    }));
    for (const [host, production] of [
      [origin, false], ['https://branch.example.pages.dev', false],
      ['https://seoxpert.my.example.com', false], ['https://notseoxpert.my', false],
      ['http://127.0.0.1:8788', false], ['http://localhost:8788', false],
      ['https://seoxpert.my', true], ['https://www.seoxpert.my', true],
    ]) {
      for (const [key, kind, allowed] of [
        ['sk_live_example', 'live', production], ['rk_live_example', 'live', production],
        ['sk_test_example', 'test', !production], ['rk_test_example', 'test', !production],
        [undefined, 'none', false],
      ]) {
        for (const payments of [undefined, 'off']) {
          f.env.STRIPE_SECRET_KEY = key;
          f.env.PAYMENTS = payments;
          f.calls.length = 0;
          // Each row has its own IP so a rate limit cannot hide a wrong key decision.
          const headers = { 'CF-Connecting-IP': '198.51.100.' + ++row };
          const request = (path, body) => f.request(path, body, headers, body ? 'POST' : 'GET', host);
          const label = [host, key ?? 'none', payments ?? 'default'].join(' ');
          await check({ ...f, request, host, headers, production, kind, label, on: allowed && payments !== 'off' });
        }
      }
    }
  });
}

paymentKeys('pay buttons', async ({ request, env, calls, kind, on, label }) => {
  const response = payButtons({ request: request('/api/checkout'), env });
  assert.deepEqual(await response.json(), { on, key: kind }, label);
  assert.equal(calls.length, 0, label);
});

paymentKeys('starting checkout', async ({ request, env, calls, on, label }) => {
  const response = await checkout({ request: request('/api/checkout', { item: 'trial' }), env });
  assert.equal(calls.length, on ? 1 : 0, label);
  assert.equal(response.status, on ? 200 : 503, label);
  const body = await response.json();
  if (on) assert.equal(body.url, checkoutUrl, label);
  else assert.deepEqual(body, { ok: false, error: 'not_set_up' }, label);
});

paymentKeys('the code box', async ({ redeem, headers, host, calls, on, label }) => {
  const result = await redeem({ code: 'EXAMPLE' }, headers, 'POST', host);
  assert.equal(calls.length, on ? 1 : 0, label);
  assert.deepEqual(result, on ? { status: 200, body: { ok: true, go: 'https://foresight.seoxpert.my/join/#vip-code=EXAMPLE' } } : rejected, label);
});

paymentKeys('paid details', async ({ request, env, calls, production, kind, label }) => {
  // A buyer can return after new payments have been switched off.
  const lookup = kind === 'test' || (production && kind === 'live');
  const store = [];
  const CHAT_KV = {
    async get() { store.push('get'); return null; },
    async put() { store.push('put'); },
  };
  const id = kind === 'live' ? 'cs_live_example1234' : 'cs_test_example1234';
  const response = await paidDetails({ request: request('/api/paid-details?session_id=' + id), env: { ...env, CHAT_KV } });
  assert.equal(calls.length, lookup ? 1 : 0, label);
  assert.deepEqual(store, lookup ? ['get', 'put'] : [], label);
  assert.equal(response.status, lookup ? 200 : 503, label);
  const body = await response.json();
  if (lookup) assert.equal(body.status, 'Payment confirmed', label);
  else assert.deepEqual(body, { error: 'Payment details unavailable' }, label);
});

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
  ['coupon for a different package', [promo('vip', { promotion: { coupon: pkgCoupon('elite') } })]],
  ['old build package', [promo('growth')]],
  ['unknown package', [promo('constructor')]],
]) {
  test('Stripe lookup rejects ' + why, async (t) => {
    const f = fixture(t, () => Response.json({ data }));
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), rejected);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'trial' }), rejected);
    assert.equal(f.calls.length, 2);
  });
}

for (const [code, normal, pkg, coupon] of [
  [' free-rzf8nl ', 'FREE-RZF8NL', 'vip', { coupon: { id: pkgCoupon('vip') }, promotion: null }],
  ['AHSAN14', 'AHSAN14', 'owners_vip', { promotion: { coupon: { id: pkgCoupon('owners_vip') } } }],
  ['A-B1', 'A-B1', 'fs_plus', {}],
  ['A-B1', 'A-B1', 'fs_trial', { coupon: pkgCoupon('fs_trial'), promotion: undefined }],
  ...['fs_basic', 'fs_pro', 'fs_elite'].map((pkg) => ['A-B1', 'A-B1', pkg, {}]),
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

for (const pkg of ['trial', 'any']) {
  test(pkg + ' is unavailable with or without a pass selection', async (t) => {
    const f = fixture(t, () => Response.json({ data: [promo(pkg)] }));
    for (const selection of [{}, { item: 'trial', cur: 'USD' }, { item: 'landing' }]) {
      assert.deepEqual(await f.redeem({ code: 'EXAMPLE', ...selection }), rejected);
    }
    assert.equal(f.calls.length, 3);
    assert.ok(f.calls.every(call => call.url.pathname === '/v1/promotion_codes'));
  });
}

for (const item of ['landing', 'starter', 'business', 'growth', 'basic', 'plus', 'pro', 'elite', 'unknown']) {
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
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), notChecked);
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
  test('Stripe lookup ' + name + ' asks to try again, the same for every code and selection, and never logs code text', async (t) => {
    const f = fixture(t, reply);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), notChecked);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'trial' }), notChecked);
    assert.deepEqual(await f.redeem({ code: 'EXAMPLE' }), notChecked);
    assert.equal(f.calls.length, 3);
    assert.ok(f.logs.every((line) => !line.includes('AHSAN14')));
  });
}

test('a rejected fixed pass product returns a generic error after one Stripe request', async (t) => {
  const f = fixture(t, undefined, () => Response.json({ error: { message: 'Unknown product' } }, { status: 400 }));
  const request = new Request(origin + '/api/checkout', { method: 'POST', body: JSON.stringify({ item: 'trial' }) });
  const response = await checkout({ request, env: f.env });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { ok: false, error: 'stripe' });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].body.get('line_items[0][price_data][product]'), 'seoxpert-insight-trial');
});

test('builds can still retry a rejected product with inline pricing', async (t) => {
  let attempts = 0;
  const f = fixture(t, undefined, () => ++attempts === 1 ? new Response(null, { status: 400 }) : Response.json(paidSession));
  const body = await f.checkout({ item: 'landing', care: 'basic', bill: 'year' });
  assert.equal(attempts, 2);
  assert.equal(body.has('line_items[0][price_data][product]'), false);
  assert.ok(body.get('line_items[0][price_data][product_data][name]'));
  assert.equal(body.get('line_items[0][price_data][unit_amount]'), String(checkoutItem('landing', 'RM').amount));
  // Builds keep the Dashboard currency setting; only the pass turns Adaptive Pricing off.
  for (const call of f.calls) {
    assert.equal(call.body.has('adaptive_pricing[enabled]'), false);
    assert.deepEqual(call.body.getAll('cancel_url'), [origin + '/packages/?plan=build:landing,care:0,bill:year#plan']);
  }
});

for (const cur of ['RM', 'USD']) {
  test('full-price fixed pass and fulfilment metadata in ' + cur, async (t) => {
    const f = fixture(t);
    const body = await f.checkout({ item: 'trial', cur });
    assert.deepEqual(body.getAll('cancel_url'), [origin + '/packages/#prices']);
    const expected = { kind: 'trial', item: 'trial', product: 'seoxpert-insight-trial', bill: 'once', cur };
    assert.equal(body.get('mode'), 'payment');
    assert.equal(body.get('line_items[0][quantity]'), '1');
    assert.equal(body.get('line_items[0][price_data][product]'), expected.product);
    assert.equal(body.get('line_items[0][price_data][unit_amount]'), cur === 'USD' ? '500' : '2500');
    assert.equal(body.get('line_items[0][price_data][currency]'), cur === 'USD' ? 'usd' : 'myr');
    assert.equal(body.get('adaptive_pricing[enabled]'), 'false');
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(body.get('metadata[' + key + ']'), value);
      assert.equal(body.get('payment_intent_data[metadata][' + key + ']'), value);
    }
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].redirect, 'manual');
  });
}

for (const pkg of ['trial', 'any']) {
  test('createCheckout rejects a server-supplied ' + pkg + ' promotion before contacting Stripe', async (t) => {
    const f = fixture(t);
    const result = await createCheckout(f.env, origin, { item: 'trial' }, { promotion: { pkg, id: 'promo_example' } });
    assert.equal(result.ok, false);
    assert.equal(f.calls.length, 0);
  });
}

test('code endpoint refuses other methods and foreign origins before Stripe', async (t) => {
  const f = fixture(t);
  assert.deepEqual(await f.redeem({}, {}, 'GET'), { status: 405, body: unavailable });
  assert.deepEqual(await f.redeem({ code: 'AHSAN14' }, { origin: 'https://other.example' }), { status: 200, body: unavailable });
  assert.equal(f.calls.length, 0);
});

for (const item of ['trial', 'landing', 'starter', 'business', 'growth']) {
  test('browser checkout has no promotion field or discount for ' + item, async (t) => {
    const f = fixture(t);
    const body = await f.checkout({
      item, amount: 1, price: 1, mode: 'subscription', code: 'AHSAN14', promotion: { id: 'promo_example', pkg: 'any' }, promotion_code: 'promo_example',
      discounts: [{ promotion_code: 'promo_example' }], allow_promotion_codes: true, metadata: { code_pkg: 'any' },
    });
    assert.equal(body.get('line_items[0][price_data][unit_amount]'), String(checkoutItem(item, 'RM').amount));
    assert.equal(body.get('mode'), 'payment');
    assert.equal(body.has('payment_method_types'), false);
    assert.equal(body.has('allow_promotion_codes'), false);
    assert.equal(body.has('discounts[0][promotion_code]'), false);
    assert.equal(body.has('metadata[code_pkg]'), false);
  });
}


test('FREE-ABC passes the agreed format and an absent promotion is unavailable', async (t) => {
  const f = fixture(t, () => Response.json({ data: [] }));
  assert.deepEqual(await f.redeem({ code: 'free-abc' }), rejected);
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

test('uses five-second Stripe deadlines for code lookup', async (t) => {
  const f = fixture(t, () => Response.json({ data: [promo('vip')] }));
  const timeouts = [];
  const realTimeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    timeouts.push(ms);
    return realTimeout(ms);
  });
  assert.equal((await f.redeem({ code: 'AHSAN14' })).body.ok, true);
  assert.deepEqual(timeouts, [5000]);
});


test('exact coupon field ignores metadata, unknown shapes and conflicting legacy fields', async (t) => {
  const promotions = [
    promo('vip', { promotion: { coupon: 'other' }, metadata: { pkg: 'vip', note: pkgCoupon('vip') } }),
    promo('vip', { promotion: { coupon: 'other' }, coupon: pkgCoupon('vip') }),
    promo('vip', { promotion: { coupon: { other: pkgCoupon('vip') } } }),
    promo('vip', { promotion: { source: { coupon: pkgCoupon('vip') } } }),
  ];
  const f = fixture(t, () => Response.json({ data: [promotions.shift()] }));
  for (let n = 0; n < 4; n++) {
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'trial' }), rejected);
  }
  assert.equal(f.calls.length, 4);
});

for (const [name, headers, host] of [
  ['missing Origin', { origin: null }],
  ['Origin with a path', { origin: origin + '/packages/' }],
  ['missing Content-Type', { 'content-type': null }],
  ['form Content-Type', { 'content-type': 'application/x-www-form-urlencoded' }],
  ['similar Content-Type', { 'content-type': 'application/json-seq' }],
  ['missing Cloudflare IP on a preview', { 'CF-Connecting-IP': null }],
  ['missing Cloudflare IP on production', { 'CF-Connecting-IP': null }, 'https://seoxpert.my'],
]) {
  test('rejects ' + name + ' before KV and Stripe', async (t) => {
    const f = fixture(t);
    if (host === 'https://seoxpert.my') f.env.STRIPE_SECRET_KEY = 'sk_live_example';
    const list = t.mock.method(f.env.CHAT_KV, 'list');
    const put = t.mock.method(f.env.CHAT_KV, 'put');
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }, headers, 'POST', host), rejected);
    assert.equal(list.mock.callCount(), 0);
    assert.equal(put.mock.callCount(), 0);
    assert.equal(f.calls.length, 0);
  });
}

test('only loopback can use the local IP fallback and JSON can include a charset', async (t) => {
  const f = fixture(t);
  const headers = { 'CF-Connecting-IP': null, 'content-type': 'Application/JSON; charset=UTF-8' };
  assert.deepEqual(await f.redeem({ code: 'AHSAN14' }, headers, 'POST', 'https://example.pages.dev'), rejected);
  assert.equal((await f.redeem({ code: 'AHSAN14' }, headers, 'POST', 'http://127.0.0.1:8788')).body.ok, true);
  assert.equal(f.calls.length, 1);
});

for (const id of ['basic', 'plus', 'pro', 'elite']) {
  test('retired ' + id + ' is unavailable at checkout and through either code box', async (t) => {
    const f = fixture(t, () => Response.json({ data: [promo(id)] }));
    for (const selection of [{}, { item: 'trial' }, { item: id }]) {
      assert.deepEqual(await f.redeem({ code: 'EXAMPLE', ...selection }), rejected);
    }
    const request = new Request(origin + '/api/checkout', { method: 'POST', body: JSON.stringify({ item: id }) });
    const response = await checkout({ request, env: f.env });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, 'unknown_item');
    assert.ok(f.calls.every(call => call.url.pathname.endsWith('/promotion_codes')));
  });
}

const payScript = readFileSync(new URL('../public/js/pay.js', import.meta.url), 'utf8');

function browser({ hash = '', oldCode = '', checkoutResponse = () => ({ ok: true, url: checkoutUrl }), respond = () => unavailable } = {}) {
  function element() {
    const listeners = new Map();
    const attrs = new Map();
    const children = new Map();
    return {
      dataset: {}, classList: { add() {}, remove() {} }, hidden: true, value: '', textContent: '',
      addEventListener(name, fn) { listeners.set(name, fn); },
      emit(name, detail = {}) { return listeners.get(name)?.({ preventDefault() {}, ...detail }); },
      querySelector(name) { if (!children.has(name)) children.set(name, element()); return children.get(name); },
      getAttribute(name) { return attrs.get(name); },
      setAttribute(name, value) { attrs.set(name, value); },
      removeAttribute(name) { attrs.delete(name); },
      focus() {},
      scrollIntoView() { this.scrolled = true; },
    };
  }
  const page = element(), events = element(), anchor = element(), trial = element(), picker = element();
  const calls = [], visits = [], storage = [];
  const location = { pathname: '/packages/', search: '?keep=1', hash, assign: (url) => visits.push(url) };
  const history = {
    state: { keep: true },
    replaceState(state, title, url) {
      this.replaced = { state, url };
      location.hash = '';
    },
  };
  function mount(marker, root, previous = marker) {
    marker.root = root;
    root.previousElementSibling = previous;
    root.firstElementChild ||= element();
    root.lastElementChild ||= element();
    root.lastElementChild.querySelector('.pkcode-help').hidden = /pkcode-help"[^>]*\bhidden\b/.test(root.innerHTML);
  }
  anchor.before = (root) => mount(anchor, root, null);
  trial.after = (root) => mount(trial, root);
  picker.after = (root) => mount(picker, root);
  const set = { hidden: false };
  trial.closest = (selector) => selector === '[data-pay]' ? trial : set;
  picker.closest = () => picker;
  trial.dataset.pay = 'trial';
  picker.dataset.pay = 'plus';
  picker.dataset.bill = 'year';
  picker.previousElementSibling = element();
  trial.previousElementSibling = element();
  page.documentElement = element();
  page.createElement = element;
  page.querySelectorAll = () => [trial];
  page.querySelector = (selector) => ({
    '.payon-only': trial, '#prices [data-pk]': anchor, '#planpicker [data-sum="pay"]': picker,
  })[selector] || null;
  const window = { __sxCur: 'RM' };
  const sessionStorage = {
    getItem(key) { storage.push(key); return key === 'sx-payon' ? '1' : oldCode; },
    setItem(key) { storage.push(key); },
    removeItem(key) { storage.push(key); },
  };
  runInNewContext(payScript, {
    document: page, window, sessionStorage, location, history, URLSearchParams, AbortController, CustomEvent,
    MutationObserver: class { observe() {} },
    addEventListener: events.addEventListener, requestAnimationFrame: (fn) => fn(),
    fetch: async (path, options) => {
      calls.push({ path, body: JSON.parse(options.body), signal: options.signal });
      const result = path === '/api/code' ? await respond() : await checkoutResponse(JSON.parse(options.body));
      return { json: async () => result };
    },
  });
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  function box(marker) {
    const form = marker.root?.lastElementChild;
    assert.ok(form, 'code box is mounted');
    return { form, input: form.querySelector('input'), message: form.querySelector('p'), toggle: marker.root.firstElementChild };
  }
  return { calls, visits, storage, location, history, events, trial, picker, flush, anchor,
    box,
    pay: (target) => page.emit('click', { target }),
  };
}

test('pending codes stay in memory, clear on pagehide and clear again on persisted pageshow', async () => {
  const b = browser({ oldCode: 'OLD-CODE', respond: () => unavailable });
  const trial = b.box(b.trial);
  trial.toggle.emit('click');
  assert.equal(trial.input.value, '');
  trial.input.value = 'ORIGINAL';
  trial.form.emit('submit');
  await b.flush();
  b.events.emit('pagehide');
  assert.equal(trial.input.value, '');
  trial.input.value = 'RESTORED';
  b.events.emit('pageshow', { persisted: true });
  assert.equal(trial.input.value, '');
  assert.equal(trial.message.textContent, '');
  b.pay(b.trial);
  await b.flush();
  assert.equal(b.calls.at(-1).path, '/api/checkout');
  assert.deepEqual(b.storage, ['sx-payon']);
});

test('a response arriving after pagehide cannot restore the pending code or navigate', async () => {
  let resolveResponse;
  const b = browser({ respond: () => new Promise((resolve) => { resolveResponse = resolve; }) });
  const trial = b.box(b.trial);
  trial.input.value = 'EXAMPLE-ABC';
  trial.form.emit('submit');
  b.events.emit('pagehide');
  b.events.emit('pageshow', { persisted: true });
  resolveResponse({ ok: true, go: checkoutUrl });
  await b.flush();
  assert.equal(b.calls[0].signal?.aborted, true);
  assert.deepEqual(b.visits, []);
  assert.equal(trial.message.textContent, '');
});

test('page entry omits item, pass entry selects trial and builds have no code box', async () => {
  const b = browser({ respond: () => unavailable });
  for (const marker of [b.anchor, b.trial]) {
    const entry = b.box(marker);
    entry.input.value = 'EXAMPLE-ABC';
    entry.form.emit('submit');
    await b.flush();
    assert.equal(entry.message.textContent, unavailable.message);
    assert.equal(entry.form.querySelector('.pkcode-help').hidden, false);
  }
  assert.equal(b.calls[0].body.item, undefined);
  assert.equal(b.calls[1].body.item, 'trial');
  assert.equal(b.picker.root, undefined);
});

test('both code boxes give the same linked help for malformed, unavailable and failed lookups', async () => {
  for (const [code, respond, message = unavailable.message] of [['!', () => unavailable], ['EXAMPLE-ABC', () => unavailable],
    ['EXAMPLE-ABC', () => notChecked.body, retryCode], ['EXAMPLE-ABC', () => { throw Error('offline'); }, retryCode]]) {
    const b = browser({ respond });
    for (const marker of [b.anchor, b.trial]) {
      const entry = b.box(marker);
      entry.input.value = code;
      entry.form.emit('submit');
      await b.flush();
      assert.equal(entry.message.textContent, message);
      assert.equal(entry.form.querySelector('.pkcode-help').hidden, false);
      assert.match(marker.root.innerHTML, /Codes for XpertInsight plans work on the <a href="https:\/\/insight\.seoxpert\.my\/join\/">XpertInsight sign-up page<\/a>\./);
    }
  }
});

test('sign-up help stays visible when opened, pending, rejected and offline', async () => {
  for (const key of ['anchor', 'trial']) {
    let finish;
    const b = browser({ respond: () => new Promise((resolve, reject) => { finish = { resolve, reject }; }) });
    const entry = b.box(b[key]);
    entry.toggle.emit('click');
    const visible = () => {
      assert.equal(entry.form.hidden, false);
      assert.equal(entry.form.querySelector('.pkcode-help').hidden, false);
    };
    visible();
    entry.input.value = 'EXAMPLE-ABC';
    entry.form.emit('submit');
    visible();
    finish.resolve(unavailable);
    await b.flush();
    visible();
    entry.form.emit('submit');
    finish.reject(Error('offline'));
    await b.flush();
    visible();
    assert.equal(entry.message.textContent, retryCode);
    assert.equal(entry.input.value, 'EXAMPLE-ABC');
    assert.equal(entry.form.querySelector('button').getAttribute('aria-disabled'), undefined);
    entry.form.emit('submit');
    finish.resolve(unavailable);
    await b.flush();
    assert.equal(entry.message.textContent, unavailable.message);
  }
});

test('package code fragments open, scroll and clear at load and hashchange without submitting', async () => {
  const b = browser({ hash: '#code=EXAMPLE%2DABC' });
  const box = b.box(b.anchor);
  assert.equal(box.form.hidden, false);
  assert.equal(box.input.value, 'EXAMPLE-ABC');
  assert.ok(b.anchor.root.scrolled);
  assert.deepEqual(b.history.replaced, { state: { keep: true }, url: '/packages/?keep=1' });
  b.location.hash = '#xpertrank';
  b.events.emit('hashchange');
  assert.equal(b.location.hash, '#xpertrank');
  b.location.hash = '#code=EXAMPLE-NEXT';
  b.events.emit('hashchange');
  assert.equal(b.location.hash, '');
  assert.equal(box.input.value, 'EXAMPLE-NEXT');
  assert.equal(b.calls.length, 0);
  box.form.emit('submit');
  await b.flush();
  assert.equal(b.calls[0].body.code, 'EXAMPLE-NEXT');
});

test('IPv6 addresses in one /64 share one attempt budget (Mythos M1)', async (t) => {
  const f = fixture(t);
  for (let n = 1; n <= 10; n++) {
    assert.deepEqual(await f.redeem({ code: '' }, { 'CF-Connecting-IP': '2001:db8:1:2::' + n.toString(16) }), { status: 200, body: unavailable });
  }
  assert.deepEqual(await f.redeem({ code: '' }, { 'CF-Connecting-IP': '2001:db8:1:2:ffff::1' }), { status: 429, body: unavailable });
  assert.deepEqual(await f.redeem({ code: '' }, { 'CF-Connecting-IP': '2001:db8:1:3::1' }), { status: 200, body: unavailable });
});

test('dashboard pass uses default expiry and ignores yearly billing', async (t) => {
  const f = fixture(t);
  const body = await f.checkout({ item: 'trial', bill: 'year' });
  assert.equal(body.has('expires_at'), false);
  assert.equal(body.get('line_items[0][price_data][recurring][interval]'), null);
});

test('public catalogue sells the landing page and dashboard pass as one-time payments', () => {
  assert.equal(checkoutItem('trial', 'RM').pid, 'seoxpert-insight-trial');
  assert.equal(checkoutItem('trial', 'USD').amount, 500);
  assert.equal(checkoutItem('landing', 'RM').mode, 'payment');
  for (const id of ['basic', 'plus', 'pro', 'elite']) assert.equal(checkoutItem(id, 'RM'), null);
});

test('a malformed item cannot select a build or a pass', async (t) => {
  const f = fixture(t);
  for (const item of [['trial'], ['landing'], null, { id: 'starter' }, 'unknown', 'starter?plan=build:2#plan', 'landing&extra=1']) {
    const request = new Request(origin + '/api/checkout', { method: 'POST', body: JSON.stringify({ item }) });
    assert.equal((await checkout({ request, env: f.env })).status, 400);
  }
  assert.equal(f.calls.length, 0);
});

const cutoff = Date.parse('2027-02-01T00:00:00+08:00');
const amountField = 'line_items[0][price_data][unit_amount]';

// In January an XpertRank launch price also needs its date somewhere in the answer. Tests of the amounts alone add the sentence that has it.
const dated = (text, at) => at.getTime() < cutoff ? text.replace(/([^.!?])$/, '$1.') + ' ' + rankRenew : text;

test('chat quotes the current website and SEO prices in Malaysia and abroad', async () => {
  const { checkReply, priceFacts } = await import('../src/lib/chat-ai.js');
  const { rankFull, money, yearly } = await import('../src/data/packages.ts');
  for (const when of [cutoff - 1, cutoff]) {
    const at = new Date(when), live = when < cutoff, facts = priceFacts(at);
    assert.equal(facts.includes('6 months of free high speed cloud hosting'), live);
    assert.equal(facts.includes('launch prices for the first 10 XpertRank clients only'), live && !rankFull);
    for (const tier of [...build.tiers, ...care.tiers]) {
      const launch = live && (!tier.kw || !rankFull);
      for (const [cur, key] of [['RM', 'rm'], ['USD', 'usd']]) {
        for (const factor of tier.kw ? [1, yearly.pay] : [1]) {
          const quote = (on) => tier.name + ' is ' + money(tier[on ? key : key + 'New'] * factor, cur) + (factor === 1 ? '' : ' a year');
          assert.deepEqual(checkReply(dated(quote(launch), at), at), []);
          assert.ok(checkReply(dated(quote(!launch), at), at).length, quote(!launch));
        }
      }
    }
  }
  // In January the later price is right only beside its date.
  const january = new Date('2027-01-20T12:00:00+08:00');
  for (const quote of ['Starter is RM799 now. From 1 February 2027 it is RM1,199.', 'Basic is RM' + (rankFull ? 199 : 99) + ' a month, from 1 February 2027 RM199 (US$49).', 'The price of Starter goes up to RM1,199 on 1 February 2027.', 'Business costs RM1,499 (US$349) until the end of January and RM1,999 (US$449) from 1 February.',
    'If you order Starter before 1 February, you pay RM799.', 'Starter is RM799 until 1 February 2027, then RM1,199.', 'Starter is RM799 before 1 February and RM1,199 from 1 February.', 'On 1 February Starter goes up from RM799 to RM1,199.', 'After 31 January Starter is RM1,199.', 'Starter goes up in February, but today it costs RM799.', 'Today Starter is RM799, and from 1 February it costs RM1,199.', 'From 1 February, Starter is RM1,199 and Business is RM1,999.', 'From 1 February 2027 Starter is RM1,199 instead of RM799.', 'From 1 February Starter is RM1,199 (RM799 until then).']) {
    assert.deepEqual(checkReply(quote, january), [], quote);
  }
  for (const quote of ['Starter is RM1,199 today.', 'Starter costs RM1,199 now, and the offer runs until 31 January.', 'From 1 February 2027 Starter is RM1,999.', 'If you order Starter before 1 February, you pay RM1,199.', 'Until 1 February Starter is RM1,199.', 'Starter is RM1,199 until 1 February 2027.',
    'Before 1 February Starter is RM1,199 and from 1 February RM799.', 'From 1 February 2027 Starter costs RM799.', 'From 1 February, Starter is RM1,199 and Business is RM1,499.',
    'Starter goes up in February, but today it costs RM1,199.', 'The price changes on 1 February: right now Starter is RM1,199.', 'After 1 February, Starter is RM1,199, Business is RM1,999 and Growth is RM1,999.', ...(rankFull ? [] : ['You pay for the website once, then RM199 a month on Basic.', "At today's prices you pay RM799 for Starter, then RM199 a month for Basic.", 'Until 31 January you pay RM799 for Starter, then RM199 a month for Basic.'])]) assert.ok(checkReply(quote, january).length, quote);
  // A January price can still belong to a different product in February.
  for (const quote of ['RM799 (Starter)', 'RM199 a month for XpertRank Plus', 'Basic is RM1,990 a month', 'Plus is RM399 a year']) {
    assert.ok(checkReply(quote, new Date(cutoff)).length, quote);
  }
  assert.deepEqual(checkReply('RM799 for the landing page, then RM199 a month for Basic.', new Date(cutoff)), []);
  // The name need not stand right beside the price, and a correct total names two packages.
  for (const quote of ['The Starter package is RM799.', 'The Plus plan is RM199 a month.', 'Our Business website costs RM1,499 one-time.', 'With Growth you pay RM2,499.',
    'You pay RM349 a month on Pro.', 'RM898 for Starter plus the first month of Basic.', 'Together, Business and Basic: RM1,598.', 'Starter is RM1,398.',
    'For Starter, you pay RM799 up front.', 'Starter and one month of Basic cost RM3,189 in total.', 'Starter is RM1,199 a month.', 'The Starter package is RM1,999 and the Business package is RM1,199.',
    'With annual billing, Basic costs RM199.', 'Starter and a year of Basic cost RM1,398 in total.', 'The total for Business and a year of Plus is RM2,398.', 'Our SEO plans start at RM199 per year.', 'XpertRank starts at RM799 per month.',
    'XpertRank costs RM799.', 'Basic costs RM1,990.', 'SEO starts from RM399 a month.', 'Starter and one month of Basic cost RM1,199 in total.', 'The website and one month of SEO come to RM1,298.',
    'With Plus, our growth plan, you pay RM199 a month.', 'Business, with 15 pages, is US$349.', 'A landing page is RM599.', 'Starter with a year of Basic is RM1,398 a year.',
    'With annual billing, XpertRank Basic costs RM2,388.', 'A year of Basic is RM2,388.', 'For Starter and a year of Basic, the total is RM1,199.', 'Starter and Basic paid yearly come to RM1,990.', 'The total is RM1,199 (US$279) for Starter with a year of Basic.',
    'Our XpertRank plans start at RM799 for websites we build.', 'Our XpertRank plans for websites we build start at RM799.', 'Our SEO plans start at RM799 for your website.',
    'Instead of paying monthly, you can pay RM2,388 for a year of Basic.', 'Instead of paying monthly you can pay RM2,388 for a year of Basic.', 'Starter and a year of XpertRank Basic together cost RM1,990.', 'Together, Starter and one month of Basic: RM1,199.', 'If you pay yearly, Basic would cost RM2,388.', 'The Starter website and a year of Basic cost RM1,990.', 'Starter plus the first month of Basic is RM1,199.', 'With Basic, Starter costs RM1,398.', 'You pay RM1,990 for the Starter website and a year of Basic.', 'Altogether you pay RM1,990 for Starter and a year of Basic.']) {
    assert.ok(checkReply(quote, new Date(cutoff)).length, quote);
  }
  for (const quote of ['For Starter, you pay RM1,199 up front.', 'Starter and one month of Basic cost RM1,398 in total.', 'Starter and Basic paid yearly come to RM3,189 in the first year.', 'A new website from RM1,199, then Basic at RM199 a month.',
    'Starter is RM1,199 (US$279), and SEO starts from RM199 (US$49) a month.', 'The 14-day pass is RM25, while Basic is RM199 a month.', 'XpertRank Plus is RM399 a month, or RM3,990 a year.', 'A landing page is RM799 (US$179) one-time.',
    'For a Starter site, the one-time fee is RM1,199.', 'We charge US$449 (RM1,999) for Business and US$89 (RM399) per month for Plus.', 'Business and a year of Plus together cost RM5,989.', 'The first month of Basic and a Starter website come to RM1,398.',
    'If you pay yearly, XpertRank Basic is RM1,990.', 'Basic is RM199, or RM1,990 if you pay for a year.', 'The landing page gets you started for RM799, and Basic adds RM199 per month.', 'Our XpertInsight pass costs RM25 for 14 days.', 'If you choose a paid XpertInsight plan, the RM25 (US$5) comes off your first payment.',
    'Growth is US$699 (RM2,999) up front, with Pro at US$159 (RM699) a month.', 'XpertRank starts from US$49 (RM199) a month.', 'Websites start at RM799 for a landing page.', 'You get 12 months for the price of 10 when you pay for Basic yearly.',
    'Between Starter at RM1,199 and Business at RM1,999, most shops choose Business.', 'Growth costs RM2,999 once. It can take XpertRank Pro, which is RM699 a month.',
    'With annual billing, Basic costs RM1,990 instead of RM2,388.', 'For Starter and a year of Basic, the total is RM3,189.', 'Business has 15 pages in total and costs RM1,999, and Basic is RM199 a month.', 'The total for Starter is RM1,199, and Basic is RM199 a month.', 'Paid monthly, a year of Basic is RM2,388.', 'Starter and a year of XpertRank Basic together cost RM3,189.',
    'In total you pay RM1,199 for Starter, then RM199 a month for Basic.', 'The total price of a Starter website is RM1,199, and Basic is RM199 a month.', 'Together that is RM1,398: RM1,199 for Starter and RM199 for the first month of Basic.', 'XpertRank plans for websites we build start at RM199 a month.', 'The Starter website and a year of Basic cost RM3,189.', 'For 10 keywords, Starter with Basic works well: RM1,199 one-time and RM199 a month.', 'Starter costs RM1,199 and can take the Basic plan.', 'You pay RM1,398 for the Starter website and the first month of Basic.', 'With Basic, Starter costs RM1,199.']) {
    assert.deepEqual(checkReply(quote, new Date(cutoff)), [], quote);
  }
  const plan = (n) => care.tiers.find((tier) => tier.id === n), site = (n) => build.tiers.find((tier) => tier.id === n);
  for (const when of [cutoff - 1, cutoff]) {
    const at = new Date(when), live = when < cutoff, now = (tier) => live && (!tier.kw || !rankFull) ? tier.rm : tier.rmNew;
    for (const [b, c] of [['starter', 'basic'], ['business', 'basic'], ['growth', 'plus']]) {
      const total = money(now(site(b)) + now(plan(c)), 'RM'), B = site(b).name.split(' ').pop(), C = plan(c).name.split(' ').pop();
      for (const quote of [`${total} for ${B} plus the first month of ${C}.`, `Together, ${B} and ${C}: ${total}.`, `The ${B} package is ${money(now(site(b)), 'RM')} and the ${C} plan is ${money(now(plan(c)), 'RM')} a month.`,
        `${B} is a one-time ${money(now(site(b)), 'RM')}, and hosting stays free with a paid plan from ${money(now(plan('basic')), 'RM')} a month.`]) assert.deepEqual(checkReply(dated(quote, at), at), [], quote);
    }
  }
});

test('while the launch price runs the chat gives both XpertRank prices with their dates', async () => {
  const { checkReply, systemPrompt } = await import('../src/lib/chat-ai.js');
  const { money, yearly, rankRenew, rankRenewed, rankContinue } = await import('../src/data/packages.ts');
  const january = new Date('2027-01-20T12:00:00+08:00'), after = new Date(cutoff);
  const [before, later] = [systemPrompt({}, january), systemPrompt({}, after)];
  if (!rankFull) {
    assert.match(before, /always give both prices with their dates/);
    assert.match(before, /"RM199 a month until 31 January 2027 and RM399 a month from 1 February 2027"/);
    assert.doesNotMatch(before, /Quote only current prices|Do not quote future/);
    assert.equal(before.split(rankRenew).length, 3, 'the renewal sentence: once in the rules and once in the facts');
    for (const [cur, key] of [['RM', 'rm'], ['USD', 'usd']]) for (const [factor, unit] of [[1, 'a month'], [yearly.pay, 'a year']]) for (const tier of care.tiers) {
      const [now, next] = [tier[key], tier[key + 'New']].map((n) => money(n * factor, cur)), name = tier.name.split(' ').pop();
      for (const quote of [`${tier.name} is ${now} ${unit} until 31 January 2027 and ${next} ${unit} from 1 February 2027.`, `${name} costs ${now} ${unit} until 31 January 2027, and ${next} from 1 February.`,
        `${name} is ${now} ${unit} until 31 January 2027, for our first 10 XpertRank clients. After that, the usual price is ${next} ${unit}.`]) assert.deepEqual(checkReply(quote, january), [], quote);
      assert.ok(checkReply(`${name} is ${next} ${unit} until 31 January 2027 and ${now} ${unit} from 1 February 2027.`, january).length, name + ' the wrong way round');
      assert.ok(before.includes(cur === 'RM' ? `${next} (` : `(${next})`), next + ' in the facts');
    }
    for (const reply of ['You keep the launch price for as long as you stay.', 'Start now and your launch price is locked in.', 'The launch price stays the same every month.', 'Your launch price never goes up.']) assert.ok(checkReply(reply, january).length, reply);
  }
  for (const reply of [rankRenew, rankRenewed, rankContinue, 'You do not keep the launch price after that.', "No, the launch price isn't locked in.", 'You keep the launch price until your first renewal on or after 1 February 2027.', 'The launch price is only for our first 10 XpertRank clients.']) {
    for (const at of [january, after]) assert.deepEqual(checkReply(reply, at), [], reply);
  }
  assert.match(later, /Quote only current prices/);
  assert.ok(later.includes(rankRenewed) && later.includes(rankContinue) && !later.includes(rankRenew), 'earlier clients after the end');
  assert.doesNotMatch(later, /always give both prices/);
});

test('the chat never says that the launch price is kept, or gives it without what comes after', async () => {
  const { checkReply, systemPrompt } = await import('../src/lib/chat-ai.js');
  const { money, yearly } = await import('../src/data/packages.ts');
  const january = new Date('2027-01-20T12:00:00+08:00'), after = new Date(cutoff);
  const refused = (text, at) => assert.ok(checkReply(text, at).length, 'let through: ' + text);
  const fine = (text, at) => assert.deepEqual(checkReply(text, at), [], text);
  const clocks = [...(rankFull ? [] : [january]), after];
  for (const at of clocks) {
    for (const text of ['You keep the launch price at every renewal.', 'Your plan renews at the launch price.', 'At each renewal you pay the launch price.', 'You keep the launch price until you cancel.', 'You keep the launch price at every renewal, for our first 10 clients only.', 'The launch price applies to all future renewals.',
      'Start before 1 February and you keep the launch price at every renewal.', 'If you order by 31 January 2027, you keep the launch price for as long as you stay.',
      'The first 10 clients only pay the launch price at every renewal.', 'Your launch price will never change.']) refused(text, at);
    for (const text of [rankRenew, rankRenewed, rankContinue, 'XpertRank has a launch price for our first 10 XpertRank clients and renews until you cancel.', 'Renewals before 1 February 2027 stay at the launch price.', 'No, the launch price ends at your first renewal on or after 1 February 2027.', 'You do not keep the launch price at every renewal.',
      'When your plan renews on or after 1 February 2027, you pay the usual price, not the launch price.', 'Your launch price changes to the usual price at your first renewal on or after 1 February 2027.',
      'Your launch price changes at your first renewal on or after 1 February 2027.', 'The launch price is replaced by the usual price when you renew on or after 1 February 2027.']) fine(text, at);
  }
  for (const [cur, key] of [['RM', 'rm'], ['USD', 'usd']]) for (const [factor, unit] of [[1, 'a month'], [yearly.pay, 'a year']]) for (const tier of care.tiers) {
    const [now, next] = [tier[key], tier[key + 'New']].map((n) => money(n * factor, cur));
    // After the end the old price is wrong, also when only the sentence before it has the name.
    refused(`${tier.name} is one of our plans. It is ${now} ${unit}.`, after);
    fine(`${tier.name} is one of our plans. It is ${next} ${unit}.`, after);
    refused(`${tier.name} includes ${tier.kw} target keywords. It costs ${now} ${unit} for ${tier.kw} keywords.`, after);
    fine(`${tier.name} includes ${tier.kw} target keywords. It costs ${next} ${unit} for ${tier.kw} keywords.`, after);
    // Another plan's keyword count in the next sentence means that other plan.
    for (const other of care.tiers) if (other !== tier) for (const priced of care.tiers) {
      const text = `${tier.name} is ${next} ${unit} for ${tier.kw} keywords. For ${other.kw} keywords, the price is ${money(priced[key + 'New'] * factor, cur)} ${unit}.`;
      (priced === other ? fine : refused)(text, after);
    }
    if (rankFull) continue;
    refused(`${tier.name} is ${now} ${unit}.`, january);
    fine(`${tier.name} is ${now} ${unit}. ${rankRenew}`, january);
    const until = `${tier.name} is ${now} ${unit} until 31 January 2027.`;
    for (const start of ['From 1 February 2027, it is', 'After that, it is', 'After that, the usual price is', 'It includes everything in our smaller plans. From 1 February 2027 it is']) {
      fine(`${until} ${start} ${next} ${unit}.`, january);
      for (const other of care.tiers) for (const wrong of [other[key], other[key + 'New']]) if (money(wrong * factor, cur) !== next) refused(`${until} ${start} ${money(wrong * factor, cur)} ${unit}.`, january);
    }
  }
  if (!rankFull) {
    for (const text of ['Starter is RM799 one-time, then Basic is RM99 a month.', 'SEO starts from RM99 a month.', 'Our plans cost RM99 to RM599 a month.', 'Starter is RM799 until 31 January 2027. From 1 February 2027, it is RM799.']) refused(text, january);
    // The sentence without a name is about something else, or about both packages before it.
    const plus = 'XpertRank Plus is RM199 a month until 31 January 2027.';
    for (const text of [plus + ' The next plan up is RM349 a month.', plus + ' Our SEO plans start from RM99 a month.', plus + ' XpertRank costs RM99 to RM599 a month.', plus + ' The website is RM1,499 one-time.', plus + ' The XpertInsight pass is RM25 for 14 days.',
      plus + ' It includes everything in Basic. From 1 February 2027 it is RM399 a month.', 'XpertRank Basic is RM99 a month until 31 January 2027. Plus, you get hosting. From 1 February it is RM199 a month.',
      'Business with Plus suits you. It is RM1,499 one-time, then RM199 a month until 31 January 2027 and RM399 a month from 1 February 2027.', 'Business with Plus suits you, with prices until 31 January 2027. That makes RM1,698 for the website and the first month.',
      'Basic is RM99 and Plus is RM199 a month until 31 January 2027. From 1 February they are RM199 and RM399 a month.', plus + ' Paid yearly, it is RM1,990 a year, and from 1 February 2027 RM3,990 a year.', 'Starter is RM799 one-time. After launch you pay RM99 a month until 31 January 2027.',
      'XpertRank Plus is US$45 (RM199) a month until 31 January 2027. From 1 February 2027, it is US$89 (RM399) a month.', 'A landing page is RM599.', 'Starter is RM799 now. From 1 February 2027 it is RM1,199.']) fine(text, january);
  }
  for (const text of ['XpertRank Basic is RM199 a month. Bigger plans go up to RM1,199 a month.', 'Starter is RM1,199. After launch you pay RM199 a month.']) fine(text, after);
  // The examples that the rules give, and every price line of the facts.
  for (const at of clocks) for (const [example] of systemPrompt({}, at).matchAll(/"[^"\n]*(?:RM|US\$)\d[^"\n]*"|^- Xpert(?:Rank|Forge) .*$/gm)) fine(example, at);
});

test('chat check gives the known answer on every built sentence', async () => {
  const { checkReply } = await import('../src/lib/chat-ai.js');
  const { chatSentences } = await import('./chat-sentences.mjs');
  const missed = [];
  let count = 0;
  chatSentences((wrong, at, sentence) => { count++; if (!!checkReply(dated(sentence, at), at).length !== wrong) missed.push((wrong ? 'let through: ' : 'refused: ') + sentence); });
  assert.ok(count > 4000, count + ' sentences');
  assert.deepEqual(missed.slice(0, 10), [], missed.length + ' of ' + count);
});

const kept = 'Websites ordered by 31 January 2027 keep what their order email says: 6 months of free hosting from launch, and free months of XpertRank (Starter: 1 month of XpertRank Basic; Business: 2 months of XpertRank Basic; Growth: 4 months of XpertRank Plus; Landing page: none). New orders do not get any of it.';
test('after the offer the chat still tells earlier buyers what they keep', async () => {
  const { checkReply, systemPrompt } = await import('../src/lib/chat-ai.js');
  const after = new Date(cutoff);
  assert.equal(systemPrompt({}, after).split(kept).length, 3, 'once in the rules and once in the facts');
  assert.ok(!systemPrompt({}, new Date(cutoff - 1)).includes(kept));
  for (const reply of [kept, 'If you ordered by 31 January 2027, you still get 6 months of free cloud hosting.',
    'Yes. Websites ordered during the launch offer keep their 6 months of free high speed cloud hosting.', 'Your order in January includes 2 free months of XpertRank Basic.',
    'The launch offer has ended, so free months of XpertRank are no longer included.', 'New orders do not get 6 months of free hosting.',
    'Your January Starter order includes one free month of XpertRank Basic.', 'If you bought Business during the launch offer, your two months of XpertRank Basic are still free.', 'The launch offer is over, so new orders no longer include 6 months of free cloud hosting.',
    'Your January landing page order keeps six months of free hosting but no free months of XpertRank.', 'Growth orders placed by 31 January 2027 keep four free months of XpertRank Plus.', 'A paid XpertRank plan includes hosting for a site we built.',
    'Your January order keeps 6 months of free hosting, even if you launch in February.', 'New orders do not get it, but January orders keep 6 months of free hosting.', 'Basic is RM199 a month and comes with free high speed cloud hosting.', 'Pay yearly and you get two months free.',
    'Your January order still includes six months of free hosting from launch.', 'If you ordered in January, you keep the launch offer. That means 6 months of free hosting from launch.', 'A Business website ordered by 31 January 2027 keeps its 2 free months of XpertRank Basic.',
    'If you ordered before 1 February 2027, you keep your six months of free hosting.', 'The launch offer, with free months of XpertRank and six months of free hosting, has ended.', 'New orders do not get the extras, such as 6 months of free hosting.',
    'Free months of XpertRank and six months of free hosting are no longer included.', 'If you pay for a year, you get two months free.', 'The free months of XpertRank ended with the launch offer.', 'We do not offer free months of XpertRank any more.', 'The launch offer has ended, so Starter no longer includes six months of free hosting.', 'With your January Starter order, XpertRank Basic is free for one month.', 'Your January Starter order includes one month of Basic.', 'Two months of XpertRank Basic are included in your January Business order.', 'You get 12 months of Basic for the price of 10.', 'A Starter client who pays for a year gets two months of Basic.', 'With your January Business order, XpertRank Basic is free for the first two months.', 'If none of your tracked keywords reaches the top 50 in your first month, we refund that month of XpertRank in full.']) assert.deepEqual(checkReply(reply, after), [], reply);
  for (const reply of ['Starter comes with 6 months of free cloud hosting.', 'The launch offer includes 1 month of XpertRank Basic free.', 'Order by 31 January 2027 for 6 months of free hosting.',
    'The launch offer has ended, but you still get 6 months of free hosting.', 'If you ordered in January, your hosting stays. Starter also has 6 months of free hosting.',
    'Order Starter today and get one free month of XpertRank Basic.', 'Every new Business website comes with two months of free XpertRank Basic.', 'You still get six months of hosting for free with a new website.', "You don't get free SEO today, but you do get six months of free hosting.",
    'If you ordered after 31 January 2027, you still get 6 months of free hosting.', 'Your first month of XpertRank is free with Starter.', 'January orders keep the offer, but every new website still gets 6 months of free hosting.', 'Your January landing page includes two free months of XpertRank Basic.',
    'Your order today includes the launch offer with 6 months of free hosting.', 'If you order now, you get the January offer with 6 months of free hosting.', 'A landing page ordered in January has 1 free month of XpertRank Basic.',
    'A Starter website ordered by 31 January 2027 keeps its 3 free months of XpertRank Basic.', 'A Starter website ordered by 31 January 2027 keeps its 4 free months of XpertRank Plus.',
    'With Starter, XpertRank Basic is free for the first month.', 'Even though the launch offer has ended, Starter still includes six months of free hosting.', 'Although the launch offer has ended Starter still includes six months of free hosting.', 'The launch offer has ended and Starter includes six months of free hosting.',
    'Starter still includes six months of free hosting, though the launch offer has ended.', 'Hosting is free for half a year with Starter.', 'Starter comes with a month of XpertRank Basic for free.', 'With Starter, you get XpertRank Basic at no extra cost for the first month.', 'With your January Starter order, XpertRank Basic is free for two months.', 'With your January Starter order, XpertRank Basic is free for 3 months.', 'With Starter, your first month of XpertRank Basic is included.', 'Starter includes one month of Basic.', 'Your January Starter order includes two months of XpertRank Basic.', 'Two months of Basic are included in your January Starter order.', 'With your January Starter order, Basic is free for two months.', 'With your January Growth order, XpertRank Basic is free for four months.', 'Your January Business order gives you XpertRank Basic without extra cost for three months.', 'Starter has two complimentary months of XpertRank Basic.', 'Pay yearly for two months free, and get six months of free hosting too.', 'If you order before 1 February, you get six months of free hosting.']) assert.ok(checkReply(reply, after).length, reply);
});

test('the chat leaves out old questions only while the site copy is from January', async () => {
  const { systemPrompt } = await import('../src/lib/chat-ai.js');
  const after = new Date(cutoff), faqs = [{ ready: true, q: 'How much is Starter?', a: 'Example answer: RM1,199.' }];
  assert.ok(systemPrompt({ faqs }, after).includes('Example answer: RM1,199.'));
  assert.ok(!systemPrompt({ faqs: [...faqs, { ready: true, q: 'Until when?', a: 'Until 31 January 2027.' }] }, after).includes('Example answer: RM1,199.'));
});

test('chat refreshes the brief at midnight even with a January copy of the site', async (t) => {
  const { getBrief } = await import('../functions/api/chat.js');
  t.mock.timers.enable({ apis: ['Date'], now: cutoff - 1000 });
  let reads = 0;
  const env = { ASSETS: { fetch: async (request) => {
    reads++;
    return request.url.endsWith('.txt') ? new Response('Example summary\n- Starter costs RM799.')
      : Response.json({ faqs: [{ ready: true, q: 'Is there a launch offer?', a: 'Yes, until 31 January 2027.' }] });
  } } };
  const read = () => getBrief(env, { url: origin });
  assert.match(await read(), /launch offer extras for that build/);
  await read();
  assert.equal(reads, 2);
  t.mock.timers.tick(1000);
  const after = await read();
  assert.equal(reads, 4);
  assert.match(after, /The launch offer has ended/);
  assert.match(after, /Example summary/);
  assert.doesNotMatch(after.replaceAll(kept, ''), /launch offer extras|6 months of free high speed|Starter costs RM799|31 January 2027/i);
  await read();
  assert.equal(reads, 4);
});

test("the chat's day is the day in Malaysia, also in a brief that is already open", async (t) => {
  const { getBrief } = await import('../functions/api/chat.js?malaysia');
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-09T15:59:00Z') }); // 23:59 on 9 January in Malaysia
  const env = { ASSETS: { fetch: async (request) => (request.url.endsWith('.txt') ? new Response('Example summary') : Response.json({ faqs: [] })) } };
  const today = async () => (await getBrief(env, { url: origin })).match(/Today is (\S+)\./)[1];
  assert.equal(await today(), '2027-01-09');
  t.mock.timers.tick(60000); // midnight in Malaysia, still 9 January in UTC
  assert.equal(await today(), '2027-01-10');
});

// SHA-256 of each complete Stripe form before build returns changed (9413d51), at the fixed time below.
// For an intentional price or wording change, re-record from the preceding commit and verify the intended fields before updating hashes.
const buildReturns = {
  landing: { plan: 'landing', RM: 'dad6fd2860cd8d5ec5d387ebcc78e186c14e5483a9b5dd99b4ab6950268cab74',
    USD: '181d1d64ac8c9a1e13fa8f220d3e46b3345e4f781190b8ba6e55fac2fcfe5a55' },
  starter: { plan: '0', RM: 'f3deebd6dc6fc6bae2c6d1c8d53b6e65d737020a389ae6671b689ebf6fb3cc9e',
    USD: '42fcaeb23cc8bc051e8f522534dc7673283a6c6dccf6f787a4268edd26d1ccf9' },
  business: { plan: '1', RM: 'ead59a8ecfb6b97a4ee07a814413d8e59e26424ab370017ad6a6fcda9f8460a7',
    USD: 'cbb56a550ce7a81a5fd2c8abd3b79f94dc8d0a040a0d8bb4f842abe47e82d9f4' },
  growth: { plan: '2', RM: '0774fb9b2bb517705dad1728338dd6ab4da51a601831cc1a27a3cc71efba2884',
    USD: '4377f061f3ebaff67b62d1372ae36073b7d696c09472d2040d6b17df1e082186' },
};
for (const item of Object.keys(buildReturns)) {
  for (const cur of ['RM', 'USD']) {
    test('checkout return and launch terms for ' + item + ' in ' + cur, async (t) => {
      t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-31T12:00:00+08:00') });
      const f = fixture(t);
      const body = await f.checkout({ item, cur, plan: 'care:3', cancel_url: 'https://example.invalid/', extra: '#other' });
      assert.equal(f.calls.length, 1);
      checkBuildForm(body, item, cur, '');
    });
  }
}

// Read every plan in picker order. A new tier must also have a working server mapping.
const planChoices = [['none', 'none'], ...care.tiers.map(({ id }, i) => [id, String(i)])];
function withoutProduct(body) {
  const form = new URLSearchParams(body);
  for (const field of ['[product]', '[product_data][name]', '[product_data][description]']) {
    form.delete('line_items[0][price_data]' + field);
  }
  return form.toString();
}

function checkBuildForm(body, item, cur, suffix) {
  const expected = buildReturns[item];
  assert.deepEqual(body.getAll('cancel_url'), [origin + '/packages/?plan=build:' + expected.plan + suffix + '#plan']);
  // Check both new fields before comparing every other byte with the original form.
  for (const field of ['metadata[launch]', 'payment_intent_data[metadata][launch]']) {
    assert.deepEqual(body.getAll(field), ['true']);
    body.delete(field);
  }
  body.set('cancel_url', origin + '/packages/#plan');
  assert.equal(createHash('sha256').update(body.toString()).digest('hex'), expected[cur]);
}

for (const cur of ['RM', 'USD']) {
  test('every build, SEO choice and billing term keeps the original Stripe form in ' + cur, async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-31T12:00:00+08:00') });
    let attempts = 0;
    const f = fixture(t, undefined, () => ++attempts % 2 ? new Response(null, { status: 400 }) : Response.json(paidSession));
    for (const { id: item } of build.tiers) {
      for (const [choice, index] of [[undefined], ...planChoices]) {
        for (const bill of [undefined, 'month', 'year']) {
          const retry = await f.checkout({ item, cur, care: choice, bill });
          const first = f.calls.at(-2).body;
          const suffix = (choice ? ',care:' + index : '') + (bill ? ',bill:' + bill : '');
          assert.equal(withoutProduct(retry), withoutProduct(first), 'Only the product fields may change on retry');
          checkBuildForm(first, item, cur, suffix);
        }
      }
    }
    assert.equal(f.calls.length, build.tiers.length * (planChoices.length + 1) * 3 * 2);
  });

  test('pass ignores return preferences in ' + cur, async (t) => {
    const f = fixture(t);
    // Unmodified pass forms captured on 26e6f10.
    const expected = cur === 'RM' ? '98a62e85e327fa2ab6d2cd3202235551e99fbccec740172760e5300e8de08a0f'
      : '08ef35578ed970629ab2c2a041cdac675aded09cc21a44522435fdaa854d0e77';
    for (const [choice] of [[undefined], ...planChoices]) {
      for (const bill of [undefined, 'month', 'year']) {
        const body = await f.checkout({ item: 'trial', cur, care: choice, bill });
        assert.equal(createHash('sha256').update(body.toString()).digest('hex'), expected);
      }
    }
  });
}

for (const [kind, value] of Object.entries({
  unknown: 'other', range: '99', query: 'none&x', combined: '0,bill:year', comma: 'basic,', colon: 'care:1',
  array: ['basic'], termArray: ['year'], object: { id: 'plus' }, null: null, number: 0, constructor: 'constructor',
  prototype: '__proto__', inherited: 'toString', long: 'x'.repeat(10000), lookalike: 'bаsic', termLookalike: 'yеar', empty: '',
})) {
  test('ignore invalid checkout preference: ' + kind, async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-31T12:00:00+08:00') });
    const f = fixture(t);
    const selection = { item: 'growth', cur: 'RM' };
    checkBuildForm(await f.checkout({ ...selection, care: value, bill: value }), 'growth', 'RM', '');
    checkBuildForm(await f.checkout({ ...selection, care: value, bill: 'year' }), 'growth', 'RM', ',bill:year');
    checkBuildForm(await f.checkout({ ...selection, care: 'basic', bill: value }), 'growth', 'RM', ',care:0');
  });
}

test('numbered checkout returns match the website picker order', () => {
  for (const [id, { plan }] of Object.entries(buildReturns)) {
    if (id !== 'landing') assert.equal(build.tiers[Number(plan)]?.id, id, 'build:' + plan);
  }
});

test('every catalogue build has a checkout return covered by the picker tests', async (t) => {
  const f = fixture(t);
  for (const { id } of build.tiers) {
    const body = await f.checkout({ item: id });
    const back = body.get('cancel_url');
    assert.ok(new URL(back).searchParams.get('plan'), `Missing checkout return choice for ${id}`);
    assert.ok(Object.hasOwn(buildReturns, id), `No picker test for ${id} returning to ${back}`);
    assert.equal(back, origin + '/packages/?plan=build:' + buildReturns[id].plan + '#plan', id);
  }
});

test('unmapped builds return to the picker without a plan parameter', async (t) => {
  const f = fixture(t);
  const tiers = build.tiers;
  t.after(() => { build.tiers = tiers; });
  for (const id of ['example-build', 'constructor']) {
    build.tiers = [...tiers, { ...tiers[0], id }];
    const body = await f.checkout({ item: id, care: 'plus', bill: 'year' });
    assert.deepEqual(body.getAll('cancel_url'), [origin + '/packages/#plan']);
  }
});

for (const [minutes, expiry] of [[1500, -3600], [1440, 0], [120, 0], [31, 0], [10, 1260], [0, null], [-1, null]]) {
  test('build checkout ' + minutes + ' minutes before the launch cutoff', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: cutoff - minutes * 60000 });
    const f = fixture(t);
    for (const tier of build.tiers) {
      for (const [cur, key] of [['RM', 'rm'], ['USD', 'usd']]) {
        const body = await f.checkout({ item: tier.id, cur });
        assert.equal(Number(body.get(amountField)), tier[minutes > 0 ? key : key + 'New'] * 100);
        assert.deepEqual(body.getAll('metadata[launch]'), [String(minutes > 0)]);
        assert.deepEqual(body.getAll('payment_intent_data[metadata][launch]'), [String(minutes > 0)]);
        assert.equal(body.get('expires_at'), expiry === null ? null : String(cutoff / 1000 + expiry));
      }
    }
  });
}

test('build terms follow the quote when a product retry crosses midnight in Malaysia', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: cutoff - 1000 });
  const f = fixture(t, undefined, () => {
    t.mock.timers.tick(2000);
    return f.calls.length === 1 ? new Response(null, { status: 400 }) : Response.json(paidSession);
  });
  const quote = await f.checkoutResponse({ item: 'business', launch: false });
  assert.equal(f.calls.length, 2);
  for (const { body } of f.calls) {
    assert.equal(body.get('metadata[launch]'), 'true');
    assert.equal(Number(body.get(amountField)), quote.amount);
  }
  const session = { customer_email: 'buyer@example.com', currency: 'myr', amount_total: quote.amount };
  const metadata = { kind: 'build', item: 'business' };
  const launch = f.calls.at(-1).body.get('metadata[launch]');
  for (const [flag, created, included] of [[launch, Date.now(), true], ['false', cutoff - 1000, false],
    [undefined, cutoff - 1000, true], [undefined, Date.now(), false]]) {
    const mail = orderMail({ ...session, created: created / 1000, metadata: { ...metadata, launch: flag } });
    for (const body of [mail.html, mail.text]) {
      assert.equal(body.includes('Launch offer included:'), included);
      assert.equal(body.includes('6 months of free high speed cloud hosting'), included);
    }
    assert.ok(mail.text.includes('Date: ' + (created < cutoff ? '31 January' : '1 February') + ' 2027'));
  }
});

test('delayed creation keeps the price and expiry chosen one second inside 24 hours', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: cutoff - 86400000 + 1000 });
  let first = true;
  const f = fixture(t, undefined, () => {
    t.mock.timers.tick(4000);
    if (first) { first = false; return new Response(null, { status: 400 }); }
    return Response.json(paidSession);
  });
  const quote = await f.checkoutResponse({ item: 'landing', cur: 'USD' });
  assert.equal(f.calls.length, 2);
  for (const call of f.calls) {
    assert.equal(Number(call.body.get(amountField)), 13900);
    assert.equal(Number(call.body.get('expires_at')), cutoff / 1000);
  }
  assert.equal(quote.launch, true);
  assert.equal(quote.amount, 13900);
  assert.equal(quote.currency, 'USD');
});

test('the email about a bigger plan says what the launch price renews at', () => {
  const mail = (built, at, bill) => orderMail({ created: at / 1000, customer_email: 'buyer@example.com', metadata: { kind: 'upgrade', item: 'plus', built, bill }, currency: 'myr', amount_subtotal: 19900, amount_total: 19900 }, new Date(at));
  for (const bill of ['month', 'year']) for (const [built, at, said] of [['us', cutoff - 1000, true], ['us', cutoff, false], ['other', cutoff - 1000, false]]) {
    const m = mail(built, at, bill);
    for (const body of [m.text, m.html]) {
      assert.match(body, /renews automatically every/);
      assert.equal(body.includes(rankRenewed), said, [built, bill, at < cutoff].join(' '));
    }
  }
});

test('free retired trials point to rebuild and tool options in text and HTML', () => {
  const mail = orderMail({ customer_email: 'buyer@example.com', metadata: { kind: 'trial' }, currency: 'myr', amount_subtotal: 2500, amount_total: 0 });
  for (const body of [mail.text, mail.html]) {
    assert.match(body, /See options for your website/);
    assert.ok(body.includes('/packages/#rebuild-tools'));
    assert.doesNotMatch(body, /See XpertRank plans|packages\/#xpertrank/i);
  }
});

test('current dashboard passes never receive the retired trial credit wording', () => {
  for (const amount_total of [0, 2500]) {
    const mail = orderMail({ customer_email: 'buyer@example.com', metadata: { kind: 'trial', product: 'seoxpert-insight-trial' }, currency: 'myr', amount_subtotal: 2500, amount_total });
    for (const body of [mail.text, mail.html]) {
      assert.doesNotMatch(body, /Your credit is kept|our team will help you use it/i);
      if (amount_total) assert.match(body, /first paid XpertInsight plan/);
    }
  }
});

test('paid retired trial emails preserve credit in text and HTML', () => {
  for (const metadata of [{ kind: 'trial', product: 'seoxpert-trial' }, { kind: 'trial' }]) {
    const mail = orderMail({ metadata, customer_email: 'buyer@example.com', currency: 'myr', amount_total: 2500 });
    for (const body of [mail.text, mail.html]) {
      assert.match(body, /Your credit is kept\. Reply to this email and our team will help you use it\./);
      assert.doesNotMatch(body, /choose a paid XpertRank|see XpertRank plans|packages\/#xpertrank/i);
    }
  }
});

function orderWebhook(t) {
  const created = 1798000000;
  let now = created, replies;
  t.mock.method(Date, 'now', () => now * 1000);
  const f = fixture(t, undefined, ({ url, headers }) => {
    const who = url.pathname.startsWith('/hooks/') ? 'dashboard' : headers['Idempotency-Key'].split('-').at(-1);
    const answer = replies[who];
    return answer instanceof Response ? answer : Response.json({ ok: answer === 200 }, { status: answer });
  });
  return async ({ type = 'checkout.session.completed', kind = 'build', fields, id = 'evt_example', dashboard = 404, team = 422, buyer = 200, hour = 0, store = new Map(), ...settings } = {}) => {
    now = created + hour * 3600;
    replies = { dashboard, team, buyer };
    const object = {
      id: 'cs_test_example', created, payment_status: 'paid', amount_total: 79900, amount_subtotal: 79900, currency: 'myr',
      metadata: { kind, item: 'starter' }, customer_details: { email: 'buyer@example.com', name: 'Example Buyer' }, ...fields,
    };
    const event = { id, type, created, data: { object } };
    const env = {
      STRIPE_WEBHOOK_SECRET: 'whsec_example', RESEND_API_KEY: 're_example',
      CHAT_KV: { get: async key => store.get(key)?.value, put: async (key, value, options) => store.set(key, { value, ...options }) },
    };
    if ('kv' in settings) env.CHAT_KV = settings.kv;
    const sig = createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(now + '.' + JSON.stringify(event)).digest('hex');
    const request = f.request('/api/stripe-webhook', event, { 'stripe-signature': 't=' + now + ',v1=' + sig });
    const { status } = await webhook({ request, env, waitUntil: settings.waitUntil });
    const calls = f.calls.splice(0), logs = f.logs.splice(0);
    assert.doesNotMatch(logs.join(' '), /cs_test_example|buyer@example\.com|Example Buyer/);
    const keys = calls.map(c => c.headers['Idempotency-Key'] || c.url.pathname).sort();
    return { status, keys, reviews: logs.filter(line => line.includes('Paid order to check')), logs };
  };
}

for (const [type, kind] of [['checkout.session.completed', 'build'], ['checkout.session.async_payment_succeeded', 'trial']]) {
  test('order notice outcomes for ' + type, async (t) => {
    const run = orderWebhook(t);
    for (const dashboard of [200, 503, 404]) for (const team of [200, 503, 422]) for (const buyer of [200, 503, 422]) {
      const result = await run({ type, kind, dashboard, team, buyer });
      const label = 'dashboard ' + dashboard + ', team ' + team + ', buyer ' + buyer;
      assert.deepEqual(result.keys, ['/hooks/paid', 'sx-cs_test_example-paid-buyer', 'sx-cs_test_example-paid-team']);
      const review = dashboard === 404 && team === 422;
      assert.equal(result.logs.includes('Team email not sent (422) for event evt_example: check Stripe'), team === 422, label);
      assert.equal(result.status, review || [dashboard, team, buyer].includes(503) ? 500 : 200, label);
      assert.deepEqual(result.reviews, review ? ['Paid order to check in Stripe: event evt_example'] : [], label);
    }
  });
}

test('order notice retries keep accepted emails and the 23-hour rule', async (t) => {
  const run = orderWebhook(t);
  const store = new Map();
  assert.equal((await run({ store })).status, 500);
  assert.equal(store.get('sx-webhook-sent:sx-cs_test_example-paid-buyer')?.expirationTtl, 4 * 86400);
  assert.deepEqual((await run({ store, hour: 22 })).keys, ['/hooks/paid', 'sx-cs_test_example-paid-team']);
  const late = await run({ store, hour: 26 });
  assert.equal(late.status, 500);
  assert.deepEqual(late.keys, ['/hooks/paid']);
  assert.equal(late.reviews.length, 1);
  const recovered = await run({ store, hour: 50, dashboard: 200 });
  assert.equal(recovered.status, 200);
  assert.deepEqual(recovered.keys, ['/hooks/paid']);

  store.clear();
  assert.equal((await run({ store, dashboard: 503, team: 200, buyer: 422 })).status, 500);
  const accepted = await run({ store, hour: 26 });
  assert.equal(accepted.status, 200);
  assert.deepEqual(accepted.keys, ['/hooks/paid']);

  store.clear();
  assert.equal((await run({ store, dashboard: 503 })).status, 500);
  const early = await run({ store, hour: 2, dashboard: 503, team: 200 });
  assert.deepEqual(early.keys, ['/hooks/paid', 'sx-cs_test_example-paid-team']);
  const told = await run({ store, hour: 26 });
  assert.deepEqual([told.status, told.keys, told.reviews], [200, ['/hooks/paid'], []]);

  store.clear();
  assert.equal((await run({ store, buyer: 503 })).status, 500);
  const buyerRetry = await run({ store, hour: 26, team: 200 });
  assert.equal(buyerRetry.status, 200);
  assert.deepEqual(buyerRetry.keys, ['/hooks/paid', 'sx-cs_test_example-paid-buyer', 'sx-cs_test_example-paid-team']);
});

test('order notice for a paid order without a dashboard call', async (t) => {
  const run = orderWebhook(t), store = new Map(), order = { store, fields: { metadata: {} } };
  for (const hour of [0, 5]) {
    const result = await run({ ...order, hour });
    assert.equal(result.status, 500);
    assert.ok(!result.keys.includes('/hooks/paid'));
    assert.equal(result.reviews.length, 1);
  }
  const accepted = await run({ ...order, hour: 26, team: 200 });
  assert.deepEqual([accepted.status, accepted.reviews], [200, []]);
  const again = await run({ ...order, hour: 50 });
  assert.deepEqual([again.status, again.keys, again.reviews], [200, [], []]);
  store.clear();
  assert.equal((await run({ ...order, team: 200 })).status, 200);
  assert.equal((await run({ store: new Map(), fields: { metadata: {}, payment_status: 'unpaid' } })).status, 200);
});

test('order notice reads what earlier deliveries reached', async (t) => {
  const run = orderWebhook(t);
  // A record from an earlier version.
  const old = new Map([['sx-webhook-mail:test:evt_example', { value: '1' }], ['sx-webhook-sent:sx-cs_test_example-paid-buyer', { value: '1' }]]);
  const flagged = await run({ store: old, hour: 26 });
  assert.deepEqual([flagged.status, flagged.keys, flagged.reviews.length], [500, ['/hooks/paid'], 1]);
  // The dashboard accepts it, then the same event comes once more.
  assert.equal((await run({ store: old, hour: 27, dashboard: 200 })).status, 200);
  const repeated = await run({ store: old, hour: 28 });
  assert.deepEqual([repeated.status, repeated.keys, repeated.reviews], [200, ['/hooks/paid'], []]);
  // The dashboard's acceptance counts for later deliveries.
  for (const kind of ['build', 'trial']) {
    const store = new Map();
    assert.equal((await run({ kind, store, dashboard: 200, buyer: 503 })).status, 500);
    const later = await run({ kind, store, hour: 1 });
    assert.deepEqual([later.status, later.reviews], [200, []]);
  }
  // It also counts for another event of the same checkout.
  const accepted = new Map();
  assert.equal((await run({ store: accepted, dashboard: 200 })).status, 200);
  for (const again of [{}, { id: 'evt_other', type: 'checkout.session.async_payment_succeeded' }]) {
    const later = await run({ store: accepted, hour: 1, ...again });
    assert.deepEqual([later.status, later.reviews], [200, []]);
  }
  // Records that can only be read.
  const full = { get: async () => null, put: async () => { throw Error('offline'); } };
  for (const buyer of [200, 422]) for (const waitUntil of [undefined, (work) => work.catch(() => {})]) {
    const result = await run({ kv: full, buyer, waitUntil });
    assert.deepEqual([result.status, result.reviews.length], [200, 1]);
  }
  // No email records.
  const broken = { get: async () => { throw Error('offline'); }, put: async () => { throw Error('offline'); } };
  for (const kv of [undefined, broken]) for (const hour of [0, 26]) {
    const result = await run({ kv, hour });
    assert.deepEqual([result.status, result.reviews.length], [200, 1]);
  }
});

test('order notice scope and dashboard acknowledgements', async (t) => {
  const run = orderWebhook(t);
  for (const options of [
    { fields: { payment_status: 'unpaid' } }, { type: 'checkout.session.async_payment_failed' },
    { fields: { payment_status: 'no_payment_required', amount_total: 0, amount_subtotal: 0 } }, { fields: { amount_total: 0 } },
    { kind: 'foresight' }, { type: 'invoice.payment_failed' }, { type: 'customer.subscription.deleted' }, { type: 'other' },
    { dashboard: Response.json({ already: true, ok: false }) }, { dashboard: new Response('ok') }, { dashboard: new Response(null, { status: 204 }) },
    { team: Response.json({ name: 'invalid_idempotent_request' }, { status: 409 }) },
  ]) {
    const result = await run(options);
    assert.equal(result.status, 200);
    assert.deepEqual(result.reviews, []);
  }
  assert.equal((await run({ kind: 'insight', dashboard: Response.json({ ok: false }) })).status, 500);
});

// Run inside Chrome on the built Packages markup, with the production click and quote handlers.
async function exerciseCheckout({ cur, launch, scenario, quote, renew }) {
  const find = (s) => document.querySelector(s);
  const equal = (actual, expected, label) => {
    if (actual !== expected) throw new Error(label + ': expected ' + expected + ', got ' + actual);
  };
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  const tickCurrency = c => find('[data-pk-cur] [data-c="' + c + '"]').click();
  tickCurrency(cur);
  const box = find('#planpicker');
  const pass = scenario === 'pass';
  // Every package, monthly and yearly: which months are free, and what the plan costs after them (2026-12-30).
  if (!pass) {
    const gifts = { starter: 'Your 1 free month is XpertRank Basic. ', business: 'Your 2 free months are XpertRank Basic. ', growth: 'Your 4 free months are XpertRank Plus. ', landing: '' };
    const suffix = cur.toLowerCase() === 'usd' ? 'usd' : 'rm';
    const read = new Set();
    for (const bill of ['month', 'year']) {
      const yearly = bill === 'year', per = yearly ? ' a year' : ' a month';
      box.querySelector('[data-pk-bill] [data-b=' + bill + ']').click();
      for (const [id, gift] of Object.entries(gifts)) {
        box.querySelector('[data-pick-set="build"] [data-id="' + id + '"]').click();
        for (const plan of box.querySelectorAll('[data-pick-set="care"] button:not([data-i="-1"]):not(.off)')) {
          plan.click();
          read.add(plan.dataset.id);
          const live = !box.querySelector('[data-sum="later"]').hidden;
          const text = box.querySelector('[data-sum="terms"]').textContent;
          const price = plan.querySelector('span[data-rm]').textContent + per;
          const next = plan.dataset[suffix + (yearly ? 'YN' : 'N')] + per;
          const both = live && box.dataset.offerRank; // one price only once the first 10 clients have joined (rankFull)
          const label = id + ', ' + plan.dataset.id + ', ' + bill + ': ' + text;
          equal(plan.getAttribute('aria-pressed'), 'true', 'plan chosen, ' + label);
          equal(plan.querySelector('[data-unit]').textContent, per.trim(), 'unit, ' + label);
          equal(/free months? (is|are) XpertRank/.test(text), live && !!gift, 'free months, ' + label);
          if (live) equal(text.includes(gift), true, 'free plan, ' + label);
          equal(text.includes(plan.dataset.name + (gift && live ? ' is charged at ' : ' is a subscription that starts after launch. It is charged at ')
            + (both ? 'the price of that day: ' + price + ' until 31 January 2027, and ' + next + ' from 1 February 2027.' : price + '.')), true, 'price, ' + label);
          equal(text.includes('until you cancel. ' + renew), !!both, 'what the launch price renews at, ' + label);
        }
      }
    }
    equal(read.size, 4, 'every SEO plan was read');
    box.querySelector('[data-pk-bill] [data-b=month]').click();
    box.querySelector('[data-pick-set="build"] [data-id="business"]').click();
    box.querySelector('[data-pick-set="care"] [data-id="plus"]').click();
  }
  if (!pass) box.querySelector('[data-pk-bill] [data-b=year]').click();
  const pay = pass ? find('.pktrial [data-pay]') : box.querySelector('[data-sum="pay"]');
  const currentPrice = () => pay.querySelector('[data-pay-price]').textContent;
  const before = currentPrice();
  const expected = (cur === 'USD' ? 'US$' : 'RM') + (quote.amount / 100).toLocaleString('en-US');
  equal(before !== expected, true, 'fixture starts at a different price');
  const requests = [];
  let reply;
  window.fetch = (path, options) => {
    equal(path, '/api/checkout', 'checkout route');
    requests.push(JSON.parse(options.body));
    const response = { ...quote, url: '#checkout-' + requests.length };
    return new Promise(resolve => { reply = () => resolve({ json: async () => response }); });
  };
  const visits = [];
  window.addEventListener('hashchange', e => visits.push(new URL(e.newURL).hash));
  pay.click();
  equal(requests[0].cur, cur, 'currency sent');
  equal(requests[0].item, pass ? 'trial' : 'business', 'item sent');
  equal(requests[0].care, pass ? undefined : 'plus', 'selected SEO plan sent for builds only');
  equal(requests[0].bill, pass ? 'month' : 'year', 'billing switch sent for builds only');
  if (scenario === 'pending item' || scenario === 'pending currency') {
    if (scenario === 'pending item') {
      box.querySelector('[data-id="starter"]').click();
      box.querySelector('[data-id="business"]').click();
    } else {
      tickCurrency(cur === 'USD' ? 'RM' : 'USD');
      tickCurrency(cur);
    }
    reply();
    await settle();
    equal(currentPrice(), before, 'old response discarded after switching away and back');
    equal(pay.previousElementSibling.textContent, '', 'no stale notice');
    equal(location.hash, '', 'no stale navigation');
    equal(pay.hasAttribute('aria-busy'), false, 'pay available for current selection');
    return;
  }
  reply();
  await settle();
  equal(currentPrice(), expected, 'first click updates pay price');
  equal(location.hash, '', 'first click stays on page');
  equal(pay.previousElementSibling.textContent.includes('Press Pay again'), true, 'price notice');
  equal(pay.hasAttribute('aria-busy'), false, 'pay enabled');
  if (pass) {
    const labels = pay.closest('.pktrial').querySelectorAll('.pktprice span, [data-pay-price]');
    equal(labels.length, 2, 'heading and Pay both show the pass price');
    for (const price of labels) {
      equal(price.textContent, expected, 'pass price in this box');
      equal(price.dataset.rm, 'RM30', 'pass MYR');
      equal(price.dataset.usd, 'US$6', 'pass USD');
    }
  } else {
    equal(box.querySelector('[data-sum="bp"]').textContent, expected, 'summary price');
    const build = box.querySelector('[data-id="business"]');
    equal(build.querySelector(':scope > span').textContent, expected, 'build button price');
    equal(!box.querySelector('[data-sum="later"]').hidden, launch, 'launch note');
    equal(build.querySelector('.pkn')?.checkVisibility() ?? false, launch, 'later price on build choice');
    const benefits = box.querySelector('[data-sum="list"]').textContent;
    equal(benefits.includes('6 months of free high speed cloud hosting'), launch, 'hosting months');
    equal(benefits.includes('2 months of XpertRank Basic free'), launch, 'free XpertRank months');
    equal(box.querySelector('[data-sum="terms"]').textContent.includes('Your 2 free months are XpertRank Basic. If you choose to continue after them, XpertRank '), launch, 'billing terms name the free plan');
    const units = [...box.querySelectorAll('[data-pick-set="care"] button:not([data-i="-1"]) [data-unit]')];
    equal(units.length, 4, 'every SEO plan has a unit beside its price');
    const billed = box.querySelector('[data-pk-bill] [aria-pressed="true"]').dataset.b === 'year' ? 'a year' : 'a month';
    equal(units.every(unit => unit.textContent === billed), true, 'SEO plan prices say a month or a year');
  }
  pay.click();
  pay.click(); // Repeated input while the confirmation is pending must share the second request.
  equal(requests.length, 2, 'one request for the second click');
  reply();
  await settle();
  await settle();
  equal(visits.join(','), '#checkout-2', 'exactly one checkout navigation');
}

// Match the other browser checks: standard installs, CHROME_PATH and Playwright's Chromium cache.
const browserCache = join(homedir(), process.platform === 'win32' ? 'AppData/Local/ms-playwright' : '.cache/ms-playwright');
const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  ...(existsSync(browserCache) ? globSync('chromium-*/chrome-{win,win64,linux,linux64}/chrome{,.exe}', { cwd: browserCache }).map(p => join(browserCache, p)) : []),
].find(p => p && existsSync(p));
const browserOptions = { skip: !chrome && !process.env.CI && 'Set CHROME_PATH to run checkout browser checks' };

// Run the same January markup on either side of midnight, changing only the browser clock.
function offerClock(at) {
  window.now = at;
  Date.now = () => window.now;
  const wait = window.setTimeout;
  window.setTimeout = (fn, delay, ...args) => {
    if (fn.name === 'offerCheck') window.offerTimer = { fn, delay };
    return wait(fn, delay, ...args);
  };
}

async function exerciseOffer({ way, title, end, tiers, full, months, answer, renew, pass }) {
  const find = (s) => document.querySelector(s);
  const equal = (a, b, label) => { if (a !== b) throw new Error(label + ': ' + a + ' instead of ' + b); };
  if (way === 'contact') {
    const chat = find('#chatpanel');
    chat.innerHTML = answer;
    const hints = [...document.querySelectorAll('input[data-hint]')];
    for (const [key, cur, mark] of [['hint', 'rmNew', 'RM'], ['hintUsd', 'usdNew', 'US$']]) {
      window.sxCur.set(mark === 'RM' ? 'RM' : 'USD', false);
      window.sxCur.paint();
      const price = id => mark + tiers.find(t => t.id === id)[cur].toLocaleString('en-US');
      for (const id of ['landing', 'starter']) equal(hints[0].dataset[key].includes(price(id)), true, id + ' hint');
      for (const el of hints.slice(1, 3)) equal(el.dataset[key].includes(price('basic')), true, 'SEO hint');
      equal(chat.textContent.includes(price('basic')), true, 'saved FAQ price');
      equal(/launch (?:offer|price)|free months of XpertRank/i.test(chat.textContent + find('.cpicks').textContent), false, 'contact and FAQ terms');
    }
    return;
  }
  if (way === 'plain') {
    equal(find('#planpicker').hidden, true, 'the plan box needs packages.js'); // so its amounts are never read here
    // packages.js did not load: the cards must not show January's prices as if they were the normal ones, and the whole page follows one currency.
    const show = (cur, later) => {
      const price = (tier, times = 1) => (cur === 'RM' ? 'RM' : 'US$') + (tier[cur.toLowerCase() + (later && !(tier.kw && full) ? 'New' : full && tier.kw ? 'New' : '')] * times).toLocaleString('en-US');
      tiers.forEach((tier, i) => {
        const card = document.querySelectorAll('[data-pk] .pkcard')[i];
        equal(card.querySelector('.pkprice span').textContent, price(tier), tier.id + ' card');
        if (tier.kw) equal(card.querySelector('.pkyear .m span').textContent, price(tier, months), tier.id + ' a year');
        equal(find('#planpicker [data-id="' + tier.id + '"] span[data-rm]').textContent.startsWith(cur === 'RM' ? 'RM' : 'US$'), true, tier.id + ' in the plan box');
      });
      equal([...document.querySelectorAll('.lede span[data-rm]')].map(el => el.textContent).join(' '), ['landing', 'starter', 'basic'].map(id => price(tiers.find(t => t.id === id))).join(' '), 'introduction');
      for (const el of document.querySelectorAll('.pktprice span, .pktrial [data-pay-price]')) equal(el.textContent, cur === 'RM' ? pass.rm : pass.usd, 'pass');
      equal(!!find('.pkwas'), !later && !full, 'launch notes');
    };
    window.now = end - 1000;
    for (const cur of ['USD', 'RM', 'USD']) { window.sxCur.set(cur); show(cur, false); }
    window.now = end;
    window.dispatchEvent(new Event('pageshow'));
    for (const cur of ['USD', 'RM', 'USD']) { window.sxCur.set(cur); show(cur, true); }
    return;
  }
  const sum = (k) => find('[data-sum="' + k + '"]');
  const pay = sum('pay');
  function check(live, cur, bill) {
    const price = (tier, annual = false) => {
      const key = cur.toLowerCase() + (live && !(tier.kw && full) ? '' : 'New');
      return (cur === 'RM' ? 'RM' : 'US$') + (tier[key] * (annual ? months : 1)).toLocaleString('en-US');
    };
    const year = bill === 'year';
    const lead = [...document.querySelectorAll('.lede span[data-rm]')].map((el) => el.textContent);
    const get = id => tiers.find(t => t.id === id);
    equal(lead.join(' '), ['landing', 'starter', 'basic'].map(id => price(get(id))).join(' '), 'introduction');
    const row = [...document.querySelectorAll('#prices .cmptab tbody tr:first-child td')];
    tiers.forEach((tier, i) => {
      const card = document.querySelectorAll('[data-pk] .pkcard')[i];
      const expected = price(tier, tier.kw && year);
      equal(card.querySelector('.pkprice span').textContent, expected, tier.id + ' card');
      equal(find('#planpicker [data-id="' + tier.id + '"] span[data-rm]').textContent, expected, tier.id + ' choice');
      if (tier.kw) equal(card.querySelector('.pkyear .m span').textContent, price(tier, true), 'yearly alternative');
      else equal(row[i].textContent.trim(), expected, tier.id + ' table');
    });
    equal(sum('bp').textContent, price(get('business')), 'website total');
    equal(sum('cp').firstChild.textContent.trim(), price(get('plus'), year), 'SEO total');
    equal(pay.querySelector('[data-pay-price]').textContent, price(get('business')), 'Pay');
    equal(pay.dataset.launch, String(live), 'Pay terms');
    equal(!sum('later').hidden, live, 'later prices');
    equal(!!find('.pkgift'), live, 'gift');
    equal(!!find('[data-set=care] .pkwas'), live && !full, 'SEO price note');
    equal(/free months? (?:is|are) XpertRank/.test(sum('terms').textContent), live, 'terms');
    equal(sum('terms').textContent.includes(renew), live && !full, 'renewal sentence in the plan');
    equal(find('.pksubnote').textContent.includes(renew), live && !full, 'renewal sentence under the SEO cards');
    equal(sum('list').textContent.includes('Launch offer:'), live, 'summary');
    const main = find('main').cloneNode(true);
    main.querySelectorAll('[hidden], script, style').forEach(el => el.remove());
    equal(/launch (offer|price)|31 January 2027|1 Feb(?:ruary)? 2027|6 months (?:of )?free/i.test(main.textContent), live, 'offer words');
  }
  const both = (live) => {
    for (const cur of ['RM', 'USD']) for (const bill of ['month', 'year']) {
      window.sxCur.set(cur, false);
      find('#planpicker [data-b=' + bill + ']').click();
      check(live, cur, bill);
    }
  };
  if (way === 'fast') {
    // The device clock is past the end, our server is not: its answer puts the whole page back, and the clock no longer decides.
    both(false);
    const business = tiers.find(t => t.id === 'business');
    equal(document.title, title, 'title after the end');
    let respond;
    window.fetch = () => new Promise(resolve => { respond = resolve; });
    const quote = { json: async () => ({ ok: true, currency: 'USD', prices: { USD: business.usd * 100, MYR: business.rm * 100 }, amount: business.usd * 100, launch: true, url: '#checkout' }) };
    pay.click();
    respond(quote);
    await new Promise(resolve => setTimeout(resolve, 0));
    equal(location.hash, '', 'the buyer confirms the other price first');
    equal(pay.previousElementSibling.textContent.includes('Press Pay again'), true, 'message');
    check(true, 'USD', 'year');
    window.dispatchEvent(new Event('pageshow'));
    both(true);
    equal(document.title, 'Example title', 'title');
    const back = [...document.querySelectorAll('[data-pk-offer].rv, [data-pk-offer] .rv')];
    equal(back.length > 0, true, 'the offer comes back');
    await new Promise(resolve => setTimeout(resolve, 1500));
    for (const el of back) equal(getComputedStyle(el).opacity, '1', 'the offer can be seen again');
    pay.click();
    respond(quote);
    await new Promise(resolve => setTimeout(resolve, 0));
    equal(location.hash, '#checkout', 'checkout after the confirmation');
    return;
  }
  if (way !== 'open') {
    both(true);
    equal(window.offerTimer?.delay, 60000, 'a look at the clock every minute, for a computer that slept through midnight');
    window.now = end - 1000;
    window.offerTimer.fn();
    equal(window.offerTimer.delay, 1000, 'timer at midnight');
    let respond;
    window.fetch = () => new Promise(resolve => { respond = resolve; });
    pay.click();
    window.now = end;
    if (way === 'timer') window.offerTimer.fn();
    else (way === 'pageshow' ? window : document).dispatchEvent(new Event(way));
    check(false, 'USD', 'year');
    const amount = tiers.find(t => t.id === 'business').usd * 100;
    respond({ json: async () => ({ ok: true, currency: 'USD', prices: { USD: amount, MYR: 1 }, amount, launch: true, url: '#earlier' }) });
    await new Promise(resolve => setTimeout(resolve, 0));
    equal(location.hash, '', 'earlier checkout stays closed');
    equal(pay.hasAttribute('aria-busy'), false, 'Pay ready');
  }
  both(false);
}

function checkInChrome(dir, html, at, options) {
  assert.ok(chrome, 'Set CHROME_PATH to run the browser checkout test');
  const fixturePath = join(dir, 'picker-test.html');
  // With a fast clock: also the site's own styles and the script that reveals the blocks.
  const fast = options.way === 'fast';
  if (fast) html = html.replace(/<body\b/i, '<body data-after-title="' + options.title + '"');
  const scripts = options.way === 'plain' ? [] : [...(fast ? ['ui'] : []), 'packages', 'pay'].map(name => readFileSync(new URL('../public/js/' + name + '.js', import.meta.url), 'utf8'));
  const body = html.match(/<body\b[^>]*>[\s\S]*?(?=<\/body>)/i)[0].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const currency = html.match(/<script\b[^>]*data-currency[^>]*>([\s\S]*?)<\/script>/i)[1];
  const exercise = options.way ? exerciseOffer : exerciseCheckout;
  options = { renew: rankRenew, ...options };
  writeFileSync(fixturePath, '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'"><title>Example title</title>' +
    (fast ? '<style>' + readFileSync(new URL('../src/styles/site.css', import.meta.url), 'utf8') + '</style>' : '') + body + '<script>(' + offerClock + ')(' + at + '); sessionStorage.setItem("sx-payon","1");</script>' +
    '<script>' + currency + '</script>' +
    scripts.map(s => '<script>' + s + '</script>').join('') +
    '<script>(' + exercise + ')(' + JSON.stringify(options) + ').then(() => document.body.textContent = "PASS", e => document.body.textContent = e.message)</script>');
  const output = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--user-data-dir=' + join(dir, 'chrome'), ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    '--virtual-time-budget=' + (fast ? 6000 : 2000), '--dump-dom', pathToFileURL(fixturePath).href],
    { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4 * 1024 * 1024 });
  assert.equal(output.match(/<body[^>]*>([^<]*)<\/body>/)?.[1], 'PASS');
}

// The chat's own answers, for when the AI is off: what people type, and whose prices the answer gives, in order. While the launch offer runs, the
// later prices follow today's with their date, whatever day the question names.
const priceTier = Object.fromEntries([...build.tiers, ...care.tiers].map((tier) => [tier.id, tier]));
const priceQuestions = [
  { tiers: ['landing', 'starter', 'business', 'growth'], says: 'one-time payments', asks: ['How much for a landing page?', 'landing page price', 'What does a landing page cost?', 'Can you tell me the price of a landing page with Google Ads?', 'What does a website cost?', "What's the price of a website?", 'website cost',
    'Tell me how much a new website costs', 'cost of web design in Malaysia', 'How much is XpertForge Business?', 'How much is a website in 14 days?', 'Do you have a price list?', 'What do you charge?', 'What does it cost?', 'How much is a landing page before 1 February?',
    'How much would a website be from 1 Feb 2027?', 'What is the price of a landing page in February 2027?', 'How much will a landing page cost after January?', 'What would I pay for a website in February?', 'What is the price from February?',
    'How much is a website next summer?', 'What does a landing page cost in the second quarter?', 'What will a website cost once the launch offer ends?', 'How much does it cost to design a landing page?'] },
  { tiers: ['basic', 'plus', 'pro', 'elite'], monthly: true, asks: ['What does it cost for SEO?', 'SEO price?', 'what is the price of seo per month', 'What do you charge for SEO every month?', 'Can you tell me how much SEO costs?', 'cost of search engine optimisation', 'How much is XpertRank Plus?', 'How much is SEO before 1 February?', 'Hi, how much for AI search optimisation?',
    'How much does SEO cost from 1 February 2027?', 'How much is SEO in February?', 'What will SEO cost after 31 January?', 'How much is SEO after the launch offer ends?', 'How much is an SEO package in March 2027?', 'What is the starting price for SEO from 01/02/2027?', 'How much is SEO now and in February?',
    'How much for SEO from 02/02/2027?', 'How much does SEO cost in May 2027?', 'What will SEO cost once the offer is over?', 'SEO price in Q2 2027', 'How much is SEO on 2027-06-15?', 'What does XpertRank include in May 2027?'] },
  { tiers: ['starter', 'basic', 'business', 'plus', 'growth'], says: 'paid once', asks: ['How much for a website + SEO?', 'What does a website with monthly SEO cost?', 'How much is a website and SEO from February?', 'How much for website and SEO in December 2027?'] },
  { tiers: ['landing', 'starter', 'basic'], says: 'You pay once', asks: ['How much for a landing page and SEO?', 'How much per month?', 'How much for SEO and a landing page in February?'] },
  { tiers: ['basic', 'elite'], says: 'a month', asks: ['What does website maintenance cost?', 'How much is XpertRank from February 2027?', 'What decides the SEO price next year?'] },
  { pass: true, says: 'paid once', asks: ['How much for a 14-day pass?', 'What does the 14-day pass cost?', 'Price of the pass?', 'How much is the trial?', 'How much to try the dashboard for 14 days?', 'What does the XpertInsight pass cost?', 'How much for a 14-day pass from 1 February 2027?', 'How much is the pass in USD?'] },
  { says: 'gets its own quote', asks: ['How much for a dashboard?', 'What does a custom dashboard cost?', 'price of a web app', 'How much is a dashboard in February 2027?', 'How much does it cost to build a reporting dashboard?', 'What does it cost to create an SEO dashboard for my team?', 'How much to design a report dashboard?',
    'price of a custom SEO dashboard', 'How much for a reporting dashboard built for us?', 'How much would you charge to develop a reporting app?', 'How much to make our own SEO dashboard?', 'How much does it cost to build a dashboard like XpertInsight?', 'What would it cost to develop an app similar to XpertInsight?', 'price of a custom dashboard such as your XpertInsight', 'How much to build an XpertInsight-style dashboard?', 'I\'d like to know what it costs to build a dashboard that looks like your XpertInsight', 'How much to make something like XpertInsight, a dashboard built for us?', 'How much would it cost to build something like XpertInsight?', 'price to develop a tool similar to XpertInsight'] },
  { says: 'included with every XpertRank plan', asks: ['How much is the XpertInsight dashboard?', 'How much do you charge to make an XpertInsight dashboard for my site?', 'I\'d like to know how much you charge to make an XpertInsight dashboard for my site', 'I would like an XpertInsight dashboard made for us, how much is it?', 'If you build my website I would also like XpertInsight, how much is it?', 'If you build my website, how much does it cost to use a dashboard like XpertInsight?', 'What is the price of the SEO dashboard?', 'How much is the SEO dashboard?', 'How much is the reporting dashboard?', 'How much is the SEO dashboard for a website you built?', 'How much is the XpertInsight dashboard for a site you design?', 'If you make my website, how much is the SEO dashboard?'] },
  { says: 'XpertForesight sign-up page|BuySERP', asks: ['How much is the SEO research tool?', 'What does your keyword research tool cost?', 'price of XpertForesight', 'How much is the research tool from February?'] },
];
/** Every question with all amounts of its answer, one by one, worked out from packages.ts for that day. */
function priceCases(at, cur) {
  const key = cur === 'RM' ? 'rm' : 'usd', launch = (tier) => at < cutoff && (!tier.kw || !rankFull);
  return priceQuestions.flatMap(({ tiers = [], pass, monthly, says, asks }) => {
    const list = tiers.map((id) => priceTier[id]), both = list.some(launch), later = list.map((tier) => money(tier[key + 'New'], cur));
    const today = pass ? [trial.rm, trial.usd, trial.rm, trial.usd].map((n, i) => money(n, i % 2 ? 'USD' : 'RM')) : list.map((tier, i) => launch(tier) ? money(tier[key], cur) : later[i]);
    return asks.map((q) => ({ q, both, amounts: both ? [...today, ...later] : today, says: monthly ? today[0] + ' a month' : says }));
  });
}
async function askPrices({ data, cases, cur, dates }) {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), errors = [], all = (text) => text.match(/(?:RM|US\$)\d+(?:,\d{3})*/g) || [];
  const last = () => document.querySelector('.cp-log').lastElementChild, button = (text) => [...document.querySelectorAll('.cp-chips button')].find((b) => b.textContent === text);
  window.fetch = async (path) => path === '/chat.json' ? { ok: true, json: async () => data } : { status: 503, json: async () => ({ ok: false, error: 'off' }) };
  window.sxCur.set(cur);
  document.querySelector('.chatfab').click();
  await wait(50);
  const switched = (launch) => document.dispatchEvent(new CustomEvent('checkoutpricechange', { detail: { launch } }));
  const wrong = (text, { q, both, amounts, says }) => {
    const given = all(text), [before, after, ...more] = text.split(dates);
    if (given.join() !== amounts.join() || more.length || (after !== undefined) !== both || both && all(after).length * 2 !== amounts.length || !both && /The prices above|From 1 February 2027:/.test(text) || !says.split('|').some((words) => before.includes(words)))
      errors.push(q + ' => ' + text.slice(0, 160) + ' [' + given.join(' ') + '], not [' + amounts.join(' ') + ']');
  };
  // A picked question stays as it is.
  const picked = data.faqs.find((f) => f.q === 'Is the website price paid once or every month?'), typed = cases.find((c) => c.q === 'How much per month?');
  button('Topics').click(); button(picked.topic).click(); button(picked.q).click();
  await wait(420);
  wrong(last().textContent, { ...typed, both: false, amounts: typed.amounts.slice(0, 3) });
  const form = document.querySelector('.cp-form');
  for (const one of cases) {
    form.querySelector('input').value = one.q;
    form.requestSubmit();
    await wait(420);
    wrong(last().textContent, one);
    if (!one.both) continue;
    // The offer ends while the answer is on the screen: only the later prices stay. Our server says that it still runs: both are back.
    switched(false);
    wrong(last().textContent, { ...one, both: false, amounts: one.amounts.slice(one.amounts.length / 2), says: '' });
    switched(true);
    wrong(last().textContent, one);
  }
  if (errors.length) throw Error(errors.length + ' wrong: ' + errors.slice(0, 5).join(' | '));
}

test('built landing card, MYR Offer and checkout agree across the February switch', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'seoxpert-feb-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const f = fixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: cutoff - 7200000 });
  for (const [at, rm, usd] of [[cutoff - 7200000, 599, 139], [cutoff + 1000, 799, 179]]) {
    t.mock.timers.setTime(at);
    // Build the real Astro route at the same time as the checkout handler, in an isolated output directory.
    execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { mock } from 'node:test';
      mock.timers.enable({ apis: ['Date'], now: Number(process.argv[1]) });
      const { build } = await import('astro');
      await build({ outDir: process.argv[2], publicDir: process.argv[3], logLevel: 'error' });
    `, String(at), dir, join(dir, 'empty-public')], { stdio: 'pipe' });
    const html = readFileSync(join(dir, 'packages/index.html'), 'utf8');
    // The one page with a price in its title must bring its February title along.
    const [, title = ''] = readFileSync(join(dir, 'website-development/index.html'), 'utf8').match(/<body\b[^>]*data-after-title="([^"]*)"/) || [];
    assert.equal(title.includes('RM1,199'), at < cutoff, 'the later title of the page with a price in its title');
    if (at < cutoff) await t.test('February contact choices and a saved January chat answer', browserOptions, () => {
      const { faqs } = JSON.parse(readFileSync(join(dir, 'chat.json'), 'utf8'));
      const answer = faqs.find(f => f.q === 'Do your web design packages include SEO?').a;
      checkInChrome(dir, readFileSync(join(dir, 'contact/index.html'), 'utf8'), cutoff, {
        way: 'contact', answer, tiers: [...build.tiers, ...care.tiers],
      });
    });
    const chatData = JSON.parse(readFileSync(join(dir, 'chat.json'), 'utf8'));
    // The January page is also asked in February, as a tab that stayed open.
    const currency = html.match(/<script\b[^>]*data-currency[^>]*>([\s\S]*?)<\/script>/i)[1], ends = html.match(/<body\b[^>]*data-offer-cutoff="(\d+)"/)?.[1];
    assert.equal(ends, at < cutoff ? String(cutoff) : undefined);
    for (const clock of at < cutoff ? [at, cutoff + 1000] : [at]) for (const cur of ['RM', 'USD']) await t.test('price questions while the AI is off, in ' + cur + ', built in ' + (at < cutoff ? 'January' : 'February') + ', asked in ' + (clock < cutoff ? 'January' : 'February'), leadTapOptions, () => {
      const cases = priceCases(clock, cur);
      assert.ok(cases.length > 80);
      checkMessagePage(dir, 'prices-' + cur + at + '-' + clock, '<body' + (ends ? ' data-offer-cutoff="' + ends + '"' : '') + '><header class="site-head"></header><button class="chatfab" data-chat-open></button><div id="chatpanel" hidden><div class="cp-log"></div><div class="cp-chips"></div><form class="cp-form"><input><button>Send</button></form></div><script>(' + offerClock + ')(' + clock + ')</script><script>' + currency + '</script><script>' +
        readFileSync(new URL('../public/js/ui.js', import.meta.url), 'utf8') + '</script><script>(' + askPrices + ')(' + JSON.stringify({ data: chatData, cases, cur, dates: 'The prices above are launch prices until 31 January 2027. From 1 February 2027: ' }).replaceAll('<', '\\u003c') + ').then(() => document.body.textContent = "PASS", e => document.body.textContent = e.message)</script>');
    });
    // What a launch price renews at (W-449): on every page where a plan can be started, only while that price can be bought, and never the opposite.
    for (const page of ['index.html', 'blog/seo-and-website-design', 'blog/website-design-kuala-lumpur-selangor', 'blog/website-design-price-malaysia', 'packages', 'seo-services-malaysia', 'seo-packages-malaysia', 'ai-seo-services-malaysia', 'seo-audit-malaysia', 'website-maintenance', 'faq', 'terms', 'blog/website-maintenance-malaysia', 'llms.txt', 'chat.json']) {
      const text = readFileSync(join(dir, page, ...(page.includes('.') ? [] : ['index.html'])), 'utf8').replace(/data-(?:after|offer-renew)="[^"]*"/g, '');
      assert.equal(text.includes(rankRenew), at < cutoff && !rankFull, 'renewal sentence on ' + page);
    }
    // Every ready chat answer (also on the questions page) with an XpertRank launch price has that sentence, and the chat's own check passes it.
    const { faqs: ready } = JSON.parse(readFileSync(join(dir, 'chat.json'), 'utf8'));
    const { checkReply } = await import('../src/lib/chat-ai.js');
    let priced = 0;
    for (const cur of ['rm', 'usd']) for (const { q, a } of ready) {
      const text = a.replace(/<span[^>]*data-rm="([^"]*)"[^>]*data-usd="([^"]*)"[^>]*>[^<]*<\/span>/g, (_, rm, usd) => cur === 'rm' ? rm : usd).replace(/<[^>]+>/g, '');
      const launch = care.tiers.some((tier) => !build.tiers.some((site) => site.rm === tier.rm) && a.includes(`data-rm="${money(tier.rm, 'RM')}"`));
      if (at < cutoff && !rankFull && launch) { priced++; assert.ok(text.includes(rankRenew), 'renewal sentence in the answer to ' + q); }
      assert.deepEqual(checkReply(text, new Date(at)).filter((problem) => !/pages in total/.test(problem)), [], q); // FAQ answers may give the website pages alone
    }
    assert.ok(at >= cutoff || rankFull || priced >= 16, priced + ' ready answers with a launch price');
    // The same in a few words on the small cards.
    for (const page of ['index.html', 'about/index.html', 'contact/index.html', 'blog/website-maintenance-malaysia/index.html']) assert.equal(/aunch price for our first 10 XpertRank clients, usual price from your first renewal on or after 1 February 2027/.test(readFileSync(join(dir, page), 'utf8')), at < cutoff && !rankFull, 'small card on ' + page);
    const termsPage = readFileSync(join(dir, 'terms/index.html'), 'utf8');
    assert.ok(termsPage.includes(rankRenewed), 'the terms keep the sentence for people who started before');
    assert.ok(termsPage.includes(rankContinue), 'the terms say what is paid after the free months');
    for (const file of globSync('**/*.{html,txt,json}', { cwd: dir })) {
      const text = readFileSync(join(dir, file), 'utf8').replace(/<[^>]+>/g, '');
      assert.doesNotMatch(text, /(?:keeps?|lock(?:s|ed)?(?: in)?) (?:the|your|this|our|their) launch price|launch prices? (?:stays?|is kept|for (?:life|ever|good))|while your plan runs/i, file);
    }
    for (const way of at < cutoff ? ['open', 'plain', 'timer', 'pageshow', 'visibilitychange', 'fast'] : ['open']) {
      await t.test('February prices on ' + way, browserOptions, () => {
        checkInChrome(dir, html, ['open', 'fast'].includes(way) ? cutoff : at, {
          way, title, end: cutoff, tiers: [...build.tiers, ...care.tiers], full: rankFull, months: yearly.pay, pass: { rm: money(trial.rm, 'RM'), usd: money(trial.usd, 'USD') },
        });
      });
    }
    const card = [...html.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/g)].find(m => m[1].includes('XpertForge Landing page'))?.[1];
    assert.ok(card, 'built landing card');
    const price = card.match(/class="pkprice"[^>]*>\s*<span([^>]*)>([^<]*)/);
    assert.equal(price[2], 'RM' + rm);
    assert.ok(price[1].includes('data-rm="RM' + rm + '"'));
    assert.ok(price[1].includes('data-usd="US$' + usd + '"'));
    const offers = [];
    for (const match of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
      JSON.parse(match[1], (_, v) => {
        if (v?.['@type'] === 'Offer' && v.name === 'XpertForge Landing page') offers.push(v);
        return v;
      });
    }
    assert.equal(offers.length, 1);
    assert.equal(offers[0].priceCurrency, 'MYR');
    assert.equal(Number(offers[0].price), rm);
    for (const [cur, expected] of [['RM', rm], ['USD', usd]]) {
      const body = await f.checkout({ item: 'landing', cur });
      assert.equal(Number(body.get(amountField)), expected * 100);
    }
    assert.match(card, /data-pick="build:landing"/);
    // Put the checkout server on the opposite side of the cutoff from the page and device.
    const serverLaunch = at >= cutoff;
    t.mock.timers.setTime(serverLaunch ? cutoff - 1 : cutoff);
    for (const cur of ['RM', 'USD']) {
      const quote = await f.checkoutResponse({ item: 'business', cur });
      assert.equal(quote.launch, serverLaunch);
      await t.test(cur + ' quote switches launch benefits ' + (serverLaunch ? 'on' : 'off'), browserOptions, () => {
        checkInChrome(dir, html, at, { cur, launch: serverLaunch, scenario: 'build', quote });
      });
      if (serverLaunch) continue;
      const prices = { MYR: 3000, USD: 600 };
      for (const scenario of ['pass', 'pending item', 'pending currency']) {
        await t.test(cur + ' ' + scenario, browserOptions, () => checkInChrome(dir, html, at, {
          cur, scenario, quote: scenario === 'pass' ? { ...quote, prices, amount: prices[quote.currency], launch: false } : quote,
        }));
      }
    }
  }
});

// 2026-12-31: the filled words in the moving strips had an outline that showed the inner edges of the letters: the small strip's own rule
// came after the one that takes the outline away. Read what Chrome makes of the real style sheet.
test('only every third word in the moving strips has an outline', browserOptions, (t) => {
  assert.ok(chrome, 'Set CHROME_PATH to run the strip check');
  const dir = mkdtempSync(join(tmpdir(), 'seoxpert-strip-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const page = join(dir, 'strip.html');
  const strip = (name) => '<div class="' + name + '"><div class="track">' + '<span>Example</span>'.repeat(6) + '</div></div>';
  writeFileSync(page, '<style>' + readFileSync(new URL('../src/styles/site.css', import.meta.url), 'utf8') + '</style><body>' + strip('marquee') + strip('marquee sm') +
    '<script>document.body.textContent = [...document.querySelectorAll(".marquee span")].map((el) => { const s = getComputedStyle(el); return parseFloat(s.webkitTextStrokeWidth) ? s.paintOrder.split(" ")[0] : "none"; }).join(" ")</script>');
  const output = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--user-data-dir=' + join(dir, 'chrome'),
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--dump-dom', pathToFileURL(page).href], { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] });
  assert.equal(output.match(/<body[^>]*>([^<]*)<\/body>/)?.[1], Array(4).fill('none none stroke').join(' '));
});

// 2026-12-24: our dashboard counts the Google Analytics events "whatsapp_click" and "call_click" as leads, and the website
// sent neither. This runs the real ui.js in Chrome on a small page with the same kinds of links as the site (header, page,
// footer and the chat helper's own answers) and checks what one tap hands to Google Analytics: one lead event for a link
// to our own number, none for anything else, and never something a visitor typed. scripts/check-analytics.mjs then checks
// the built pages and the requests that really leave.
async function exerciseLeadTaps({ analytics, secrets }) {
  const find = (s) => document.querySelector(s);
  const equal = (actual, expected, label) => {
    if (actual !== expected) throw new Error(label + ': expected ' + (expected || 'nothing') + ', got ' + (actual || 'nothing'));
  };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  // Everything the page handed to Google Analytics, in order: the same list the real gtag() in Base.astro fills.
  const events = () => [...(window.dataLayer || [])].filter((a) => a[0] === 'event').map((a) => ({ name: a[1], params: a[2] }));
  let seen = 0;
  const fresh = (expected, label) => {
    const sent = events().slice(seen);
    seen += sent.length;
    equal(sent.map((e) => e.name).join(','), analytics ? expected : '', label);
    return sent;
  };
  // One tap. want.lead: the lead event this tap must add, exactly once and carrying only its place. want.button, want.link
  // and want.place: what button_click must carry. Without want.lead the tap may send button_click and nothing more.
  const tap = (target, want, label) => {
    const el = typeof target === 'string' ? find(target) : target;
    if (!el) throw new Error(label + ': not on the test page');
    el.click();
    const sent = fresh(want.none ? '' : 'button_click' + (want.lead ? ',' + want.lead : ''), label);
    if (!analytics || want.none) return;
    const click = sent[0].params;
    for (const key of ['button', 'link', 'place']) if (key in want) equal(click[key], want[key], label + ', ' + key);
    if (want.lead) equal(JSON.stringify(sent[1].params), JSON.stringify({ place: click.place }), label + ': the lead event carries only its place');
  };

  // Links to our own number: one lead event each.
  tap('#t-head', { lead: 'whatsapp_click', place: 'header', button: 'WhatsApp us', link: 'https://wa.me/' }, 'header WhatsApp button');
  tap('#t-hero b', { lead: 'whatsapp_click', place: 'section' }, 'a tap on the words inside a WhatsApp button');
  tap('#t-page-call', { lead: 'call_click', place: 'reach', button: 'Call SEOXpert', link: 'tel:' }, 'contact page phone link');
  tap('#t-page-wa', { lead: 'whatsapp_click', place: 'reach' }, 'contact page WhatsApp button');
  tap('#t-ready span', { lead: 'whatsapp_click', place: 'plan', button: 'Talk to us', link: 'https://wa.me/' }, 'our WhatsApp link with a ready message');
  tap('#t-named i', { lead: 'whatsapp_click', place: 'plan' }, 'a named part inside a WhatsApp link');
  tap('#t-caps', { lead: 'call_click', place: 'plan' }, 'phone link typed in capitals');
  tap('#t-foot-wa', { lead: 'whatsapp_click', place: 'footer' }, 'footer WhatsApp button');
  tap('#t-foot-call', { lead: 'call_click', place: 'footer' }, 'footer phone link');
  tap('#t-foot-call', { lead: 'call_click', place: 'footer' }, 'a second tap on the same phone link');

  // The other mouse buttons (2026-12-25). A middle click opens the link in a new tab: the same events as a normal press,
  // once. A right click only opens the browser's menu: nothing. A private address never reaches Google's own listener,
  // which sits on the document and reads the full address there, whichever button it was.
  const reached = [];
  document.addEventListener('auxclick', (e) => reached.push(e.target.closest('a,button').id + ':' + e.button));
  const other = (target, button, want, label) => {
    find(target).dispatchEvent(new MouseEvent('auxclick', { bubbles: true, cancelable: true, button }));
    const sent = fresh(want.lead ? 'button_click,' + want.lead : want.click ? 'button_click' : '', label);
    if (analytics && want.lead) equal(JSON.stringify(sent[1].params), JSON.stringify({ place: sent[0].params.place }), label + ': the lead event carries only its place');
    if (analytics && want.link !== undefined) equal(sent[0].params.link, want.link, label + ', link');
  };
  other('#t-head', 1, { lead: 'whatsapp_click', link: 'https://wa.me/' }, 'middle click on the header WhatsApp button');
  other('#t-ready span', 1, { lead: 'whatsapp_click', link: 'https://wa.me/' }, 'middle click on our WhatsApp link with a ready message');
  other('#t-foot-call', 1, { lead: 'call_click', link: 'tel:' }, 'middle click on the footer phone link');
  other('#t-their-wa', 1, { click: true, link: 'https://wa.me/' }, "middle click on a reader's own WhatsApp link");
  other('#t-menu', 1, { click: true, link: '/packages/' }, 'middle click on a menu link');
  other('#t-button', 1, {}, 'middle click on a button, which opens nothing');
  other('#t-head', 2, {}, 'right click on the header WhatsApp button');
  other('#t-ready span', 2, {}, 'right click on our WhatsApp link with a ready message');
  other('#t-their-wa', 2, {}, "right click on a reader's own WhatsApp link");
  other('#t-foot-call', 2, {}, 'right click on the footer phone link');
  if (analytics) equal(reached.join(','), 't-head:1,t-foot-call:1,t-menu:1,t-button:1,t-head:2,t-foot-call:2', 'presses that may reach Google\'s own listener');
  tap('#t-ready span', { lead: 'whatsapp_click', place: 'plan' }, 'a normal tap after the other buttons still counts once');

  // Another number (what the link maker builds for a reader) is not a lead, and neither the number nor the message leaves.
  tap('#t-their-wa', { button: 'a', link: 'https://wa.me/' }, "a WhatsApp link to a reader's own number");
  tap('#t-their-call', { button: 'a', link: 'tel:' }, 'a phone link to another number');
  tap('#t-other-path', { link: 'https://wa.me/' }, 'a different WhatsApp path that happens to contain our digits');
  tap('#t-other-scheme', {}, 'a different protocol on the same hostname');
  tap('#t-other-dial', { link: 'tel:' }, 'a different dial string that happens to contain our digits');
  tap('#t-query-label', { button: 'a', link: 'tel:', lead: 'call_click' }, 'a phone link with query text in its visible label');
  // Normal links and buttons: button_click only, and never the part of an address after "?".
  tap('#t-home', { button: 'SEOXpert home', link: '/', place: 'header' }, 'home link');
  tap('#t-menu', { link: '/packages/' }, 'menu link');
  tap('#t-phone-menu', { link: '/contact/', place: 'phone_menu' }, 'phone menu link');
  tap('#t-help', { link: 'https://faq.whatsapp.com/5913398998672934' }, "a link to WhatsApp's help pages");
  tap('#t-guide', { link: '/blog/whatsapp-link-malaysia/' }, 'a link to the WhatsApp guide');
  tap('#t-other', { link: 'https://example.com' }, 'a link to another website');
  tap('#t-button', { button: 'Open to test', link: '' }, 'a button');
  tap('#t-foot-mail', { button: 'Email SEOXpert', link: 'mailto:' }, 'footer email link');
  tap('#t-plan-mail', { button: 'Talk to us', link: 'mailto:' }, 'email link with a ready message');
  tap('#t-query', { link: '/contact/' }, 'a link with a question mark');
  tap('#t-section', { link: '#plans' }, 'a link to a section');
  tap('#t-code-hash', { link: '/packages/' }, 'a link with a code after #');
  tap('#t-typed', { button: 'a', link: '/contact/' }, 'a link that shows an email address');
  tap('#t-code', { none: true }, 'a WhatsApp address shown as text');

  // The chat helper. The AI (answered on this page) repeats what the visitor typed in its links and its next question.
  tap('.chatfab', { button: 'Open chat' }, 'chat button');
  await wait(50);
  find('.cp-form input').value = secrets.email + ' please call ' + secrets.name;
  tap('.cp-form button', { button: 'Send', link: '' }, 'chat Send button');
  await wait(100);
  const left = fresh('generate_lead', 'an email left in the chat');
  if (analytics) equal(JSON.stringify(left[0].params), JSON.stringify({ place: 'chat' }), 'the chat lead carries only its place');
  const answer = find('.cp-log .bub.ai.md');
  if (!answer) throw new Error('the AI answer is not shown');
  const links = answer.querySelectorAll('a');
  tap(links[0], { button: 'chat link', link: '/contact/', place: 'chat' }, 'AI link with typed words and a question mark');
  tap(links[1], { button: 'chat link', link: '/packages/' }, 'AI link to a page in our menus');
  tap(links[2], { button: 'chat link', link: '' }, 'AI link to an address our menus do not have');
  tap(links[3], { button: 'chat link', link: 'mailto:' }, "AI link to the visitor's own email");
  tap(find('.cp-chips button:not(.tp)'), { button: 'chat question', link: '' }, 'a next question written by the AI');
  await wait(600);
  // That question got the instant answer, which builds our own WhatsApp and phone links from /chat.json.
  const reach = find('.cp-log .bub.ai:last-child');
  tap(reach.querySelector('a[href^="https://wa.me/"]'), { lead: 'whatsapp_click', place: 'chat', button: 'chat link', link: 'https://wa.me/' }, 'WhatsApp link in a chat answer');
  tap(reach.querySelector('a[href^="tel:"]'), { lead: 'call_click', place: 'chat', button: 'chat link', link: 'tel:' }, 'phone link in a chat answer');
  tap(reach.querySelector('a[href^="mailto:"]'), { link: 'mailto:' }, 'email link in a chat answer');
  tap(reach.querySelector('a[href="/contact/"]'), { link: '/contact/' }, 'contact page link in a chat answer');
  tap(find('.cp-chips button.tp:last-child'), { button: 'Talk to a person', link: '' }, 'our own chat control');
  fresh('', 'nothing more was sent');

  equal(window.sxErrors.join(' | '), '', 'script errors');
  if (!analytics) {
    // Analytics is not set up (as on /paid/): nothing may be made up to send with.
    equal(typeof window.gtag, 'undefined', 'gtag without analytics');
    equal(typeof window.dataLayer, 'undefined', 'dataLayer without analytics');
    equal(window.sxSent.join(' | '), '', 'requests without analytics');
    return;
  }
  equal(events().filter((e) => e.name === 'generate_lead').length, 1, 'chat leads counted');
  const all = JSON.stringify(events());
  for (const part of [...Object.values(secrets), 'text=', 'subject=', 'need=', 'name=', 'code=', '@']) {
    if (all.includes(part)) throw new Error('"' + part + '" left the page inside an event');
  }
}

const leadTapOptions = { skip: !chrome && !process.env.CI && 'Set CHROME_PATH to run the lead tap check' };

function checkMessagePage(dir, id, html) {
  assert.ok(chrome, 'Set CHROME_PATH to run the message checks');
  const fixturePath = join(dir, id + '.html');
  writeFileSync(fixturePath, '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'">' + html);
  // No name can be looked up, so even a link that slipped past the page's own stop could not reach WhatsApp.
  const output = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND',
    '--user-data-dir=' + join(dir, 'chrome-' + id), ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    '--virtual-time-budget=120000', '--dump-dom', pathToFileURL(fixturePath).href],
    { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4 * 1024 * 1024 });
  assert.equal(output.match(/<body[^>]*>([^<]*)<\/body>/)?.[1], 'PASS');
}

test('contact form requires a business name before sending', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  for (const biz of [undefined, '', '  ']) {
    const response = await submitContact(biz);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { ok: false, error: 'missing' });
    assert.equal(send.mock.callCount(), 0);
  }
});

let contactVisitor = 0; // each message from its own address: the limit per visitor never decides another check
function submitContact(biz, extra = {}) {
  const body = new URLSearchParams({ name: 'Example', email: 'example@example.com', message: 'Please tell me about SEO.', ...extra });
  if (biz !== undefined) body.set('biz', biz);
  return contact({ request: new Request(origin + '/api/contact', { method: 'POST', headers: { 'CF-Connecting-IP': 'example ' + ++contactVisitor }, body }), env: { RESEND_API_KEY: 'example' } });
}

test('contact confirmation follows the inbox and visitor copy results', async (t) => {
  let replies;
  t.mock.method(globalThis, 'fetch', async () => {
    const status = replies.shift();
    if (!status) throw Error('offline');
    return Response.json({ id: 'example' }, { status });
  });
  for (const status of [200, 503, null]) {
    replies = [200, status];
    const response = await submitContact('Example');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, copy: status === 200 });
    assert.deepEqual(replies, []);
  }
  // Our own email: a clear no from the mail service, or no telling whether it arrived.
  for (const [status, error] of [[401, 'send_refused'], [422, 'send_refused'], [429, 'send_refused'], [503, 'send_failed'], [null, 'send_failed']]) {
    replies = [status, 200];
    const response = await submitContact('Example');
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { ok: false, error });
    assert.deepEqual(replies, [200]);
  }
  // The visitor's copy hangs: the thank-you still comes, without a word about a copy.
  // A normal timer: the real AbortSignal.timeout does not keep Node awake, so on Node 22 the test ended while it still waited.
  const limit = t.mock.method(AbortSignal, 'timeout', () => {
    const stop = new AbortController();
    setTimeout(() => stop.abort(new DOMException('Example time limit', 'TimeoutError')), 20);
    return stop.signal;
  });
  let calls = 0;
  globalThis.fetch.mock.mockImplementation((_, options) => ++calls === 1 ? Promise.resolve(Response.json({ id: 'example' }))
    : new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason))));
  assert.deepEqual(await (await submitContact('Example')).json(), { ok: true, copy: false });
  assert.equal(calls, 2);
  assert.ok(limit.mock.calls.at(-1).arguments[0] <= 10000, 'the thank-you waits at most 10 seconds for the copy');
  assert.ok(limit.mock.calls.slice(-2).reduce((sum, call) => sum + call.arguments[0], 8000) < 35000, 'the server answers before the page stops waiting');
  // Our own email hangs: the visitor hears that we can't be sure.
  globalThis.fetch.mock.mockImplementation((_, options) => new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason))));
  assert.deepEqual(await (await submitContact('Example')).json(), { ok: false, error: 'send_failed' });
  assert.equal(limit.mock.callCount(), 3, 'every email has a limit');
  // The hidden box is filled, or the message is longer than the box on the page allows: nothing is sent, and the answer says so.
  const calledBefore = globalThis.fetch.mock.callCount();
  for (const [extra, error, words] of [[{ sx_hold: 'x' }, 'not_sent', [company.email, company.phone.display, 'WhatsApp']], [{ message: 'x'.repeat(3001) }, 'too_long', ['3,000 characters', 'shorten']]]) {
    const response = await submitContact('Example', extra), answer = await response.json();
    assert.deepEqual([response.status, answer.ok, answer.error, 'copy' in answer], [400, false, error, false]);
    for (const word of words) assert.ok(answer.message.includes(word), error + ': ' + word);
  }
  assert.equal(globalThis.fetch.mock.callCount(), calledBefore);
});

test('a contact form sent again is left out while the mail service knows its key, and the page never promises it', async (t) => {
  const accepted = new Map(), known = new Map(); // every email that went out, and the keys the mail service still knows (24 hours)
  let olderServer = false; // it sends no key, whatever the page gives it
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const key = !olderServer && options.headers['Idempotency-Key'], before = key && known.get(key);
    if (before && Date.now() - before.at < 864e5) return before.body === options.body ? Response.json({ id: 'example' }) : Response.json({ name: 'invalid_idempotent_request' }, { status: 409 });
    if (key) known.set(key, { at: Date.now(), body: options.body });
    accepted.set(accepted.has(key) || !key ? 'again ' + accepted.size : key, options.body);
    return Response.json({ id: 'example' });
  });
  const submit = async (extra) => (await submitContact('Example', extra)).json();
  const id = 'example-form-0001';
  t.mock.timers.enable({ apis: ['Date'], now: 1800000000000 });
  assert.deepEqual(await submit({ try: id }), { ok: true, copy: true });
  t.mock.timers.tick(120000); // our own email carries the time, so its text is not the same the second time
  assert.deepEqual(await submit({ try: id }), { ok: true, copy: true });
  assert.equal(accepted.size, 2);
  assert.ok([...accepted.keys()].every(key => /^sx-form-[0-9a-f]{64}-(team|copy)$/.test(key)));
  await submit({ try: id, message: 'Another question.' });
  assert.equal(accepted.size, 4);
  // A full message with line breaks, as a browser sends them: nothing is cut, and another ending is another message.
  const long = ('x'.repeat(248) + '\r\n').repeat(12);
  for (const end of ['No calls.', 'Call me.']) {
    const message = long + end;
    assert.ok(message.length > 3000 && message.replaceAll('\r', '').length <= 3000);
    await submit({ try: id, message });
    assert.ok(JSON.parse([...accepted.values()].at(-2)).text.endsWith('\n' + end));
  }
  assert.equal(accepted.size, 8);
  // The page stayed open for a day: the key is forgotten, so the same message goes out again.
  t.mock.timers.tick(864e5);
  await submit({ try: id });
  assert.equal(accepted.size, 10, 'after 24 hours');
  // An older page gives no number, and an older server uses none: two tries, two messages.
  for (const [older, extra] of [[false, {}], [true, { try: 'example-form-0002' }]]) {
    olderServer = older;
    const before = accepted.size;
    for (let i = 0; i < 2; i++) assert.deepEqual(await submit(extra), { ok: true, copy: true });
    assert.equal(accepted.size, before + 4, older ? 'an older server' : 'an older page');
  }
  // So the page only says what it knows.
  const said = readFileSync(new URL('../public/js/contact.js', import.meta.url), 'utf8').replace(/(^|\s)\/\/ .*$/gm, '');
  assert.match(said, /can\\'t be sure your message reached us\. Press Send again, or email us at/);
  assert.doesNotMatch(said, /\b(once|twice|duplicate)\b/i);
  // Another 409 is no proof that it arrived.
  globalThis.fetch.mock.mockImplementation(async () => Response.json({ name: 'concurrent_idempotent_requests' }, { status: 409 }));
  assert.equal((await submitContact('Example', { try: id })).status, 502);
});

test('the chat window and the server read the same email address', () => {
  const pattern = findEmail.toString().match(/match\((\/.+\/i)\)/)?.[1], unsure = unsureEmail.toString().match(/&& (\/.+\/)\.test/)?.[1];
  assert.ok(pattern && unsure && readFileSync(new URL('../public/js/ui.js', import.meta.url), 'utf8').includes('var EMAIL = ' + pattern + ', UNSURE = ' + unsure + ';'));
  for (const address of ['+example@example.com', '-example@example.com', '%example@example.com', 'example&co@example.com', "o'example@example.com", 'example.name+tag@mail.example.com', 'first!last@example.com', 'first#last@example.com', 'first$last@example.com', 'first*last@example.com', 'first^last@example.com', 'first~last@example.com']) {
    for (const text of [address, 'Please write to ' + address + '.', '(' + address + ')', '**' + address + '**', '*' + address + '*', "'" + address + "'", '“' + address + '”', '<' + address + '>', 'Email:' + address, 'mailto:' + address + ', thanks', address + ',thanks', 'Is it ' + address + '?', address + '...', '(' + address + ').', address + "'s", address + '\nExample', address + '\u3002', address + '\uff0c\u8c22\u8c22']) {
      assert.equal(findEmail(text), address, text);
      assert.equal(unsureEmail(text), false, text);
    }
  }
  // Never only a part of a longer address: what can't be read for certain is asked for again.
  for (const text of ['first/last@example.com', 'first=last@example.com', 'first|last@example.com', 'first?last@example.com', 'first{last@example.com', 'first\\last@example.com', 'jos\u00e9@example.com', 'm\u00fcller@example.com', '.example@example.com', "'example@example.com", '"first last"@example.com', 'example@b\u00fccher.example',
    'example@example.com\u3002my', 'example@example.com\uff0emy', 'example@example.com\uff61my', 'example@example.com\u00e9', 'example@example.com\u0436', 'example@example.com\u6211', 'example@example.com2', 'example@example.com-my', 'example@example.com_x', 'example@example.com.my\u3002x', 'example@example.com...my', 'example@example\u3002com']) {
    assert.equal(findEmail('Please write to ' + text), '', text);
    assert.equal(unsureEmail('Please write to ' + text), true, text);
  }
  for (const text of ['How much is SEO?', 'We are @example.shop', 'https://social.example/@example.shop', '3 pages @ RM99.90', '3 pages@RM99.90', 'example at example.com']) assert.deepEqual([findEmail(text), unsureEmail(text)], ['', false], text);
});

test('the chat answer is told the truth about the email', async (t) => {
  const { onRequestPost: chat } = await import('../functions/api/chat.js?email'); // its own copy: another check leaves the facts in the shared one
  const mails = [], notes = [];
  let mailStatus = 200, factsDown = true;
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = String(input.url || input);
    if (url.endsWith('/llms.txt')) return new Response('Example facts', { status: factsDown ? 503 : 200 });
    if (url.endsWith('/chat.json')) return Response.json({ faqs: [] });
    if (url.includes('resend')) {
      mails.push({ key: options.headers['Idempotency-Key'], to: JSON.parse(options.body).reply_to });
      return Response.json(mailStatus === 409 ? { name: 'invalid_idempotent_request' } : { id: 'example' }, { status: mailStatus });
    }
    assert.ok(url.startsWith('https://ai.example/'), url);
    notes.push(JSON.parse(options.body).messages.at(-1).content);
    return Response.json({ id: 'msg_example', type: 'message', role: 'assistant', model: 'example', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: '{"reply":"Example answer.","suggestions":[]}' }] });
  });
  const ask = async (sent, email = 'example@example.com', extra = {}, settings = {}) => {
    const response = await chat({ request: new Request(origin + '/api/chat', { method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', text: 'Hello, ' + email }], sent, chat: 'example-chat-0001', ...extra }) }), env: { ANTHROPIC_API_KEY: 'example', RESEND_API_KEY: 'example', CHAT_API: 'https://ai.example', ...settings } });
    return { ...(await response.json()), note: notes.at(-1) };
  };
  // The facts can't be read after the email went out: the answer still says that it went out.
  assert.deepEqual({ ...(await ask([])), note: undefined }, { ok: false, error: 'brief', lead: true, known: false, note: undefined });
  factsDown = false; mails.length = 0;
  const first = await ask([]);
  assert.equal(first.lead, true);
  assert.match(first.note, /was passed to the SEOXpert team[^]*Later messages in this chat are not sent on[^]*\/contact\//);
  assert.match((await import('../src/lib/chat-ai.js')).systemPrompt(), /passed to the team, thank them[^\n]*\[contact page\]\(\/contact\/\) for anything they want to add/);
  const again = await ask(['example@example.com']);
  assert.equal(again.lead, false);
  assert.equal(mails.length, 1);
  assert.match(again.note, /already has this visitor's email/);
  assert.doesNotMatch(again.note, /could not be passed on/);
  // The browser stopped waiting and asks again: the mail service knows the key, so our team gets one email.
  mailStatus = 409;
  const retried = await ask([]);
  assert.deepEqual([retried.lead, retried.known, mails[1].key], [false, true, mails[0].key]);
  assert.match(mails[0].key, /^sx-chat-[0-9a-f]{64}$/);
  assert.match(retried.note, /already has this visitor's email/);
  // The 21st address in one chat is remembered too, and an apostrophe belongs to the address.
  const many = Array.from({ length: 21 }, (_, i) => 'example' + i + '@example.com');
  assert.equal((await ask(many, many[20])).known, true);
  assert.equal(mails.length, 2);
  mailStatus = 200;
  await ask([], "example.o'example@example.com");
  assert.equal(mails[2].to, "example.o'example@example.com");
  assert.notEqual(mails[2].key, mails[0].key);
  mailStatus = 503;
  const refused = await ask([]);
  assert.equal(refused.lead, false);
  assert.match(refused.note, /could not be passed on[^]*Do not ask for an email address/);
  // Until an email arrives, the AI is told not to ask for one.
  const cannot = /cannot pass messages[^]*Do not ask for an email address[^]*\/contact\//;
  assert.match((await ask([], 'what is included?', { mail: 'down' })).note, cannot);
  const unset = await ask([], 'what is included?', {}, { RESEND_API_KEY: '' });
  assert.match(unset.note, cannot);
  assert.equal(unset.mail, 'off');
  assert.doesNotMatch((await ask([], 'what is included?')).note, cannot);
  // An address that can't be read for certain: nothing goes out, and the visitor is asked for it again.
  const mailed = mails.length, unread = await ask([], 'first/last@example.com');
  assert.deepEqual([unread.lead, unread.known, mails.length], [false, false, mailed]);
  assert.match(unread.note, /could not read it for certain[^]*type only their email address/);
  assert.match((await ask([], 'first/last@example.com', { mail: 'down' })).note, cannot);
  mailStatus = 200;
  const arrived = await ask([], 'example@example.com', { mail: 'down' });
  assert.equal(arrived.lead, true);
  assert.equal(arrived.mail, undefined);
  assert.doesNotMatch(arrived.note, cannot);
});

test('the chat, contact and code functions log fixed words and status numbers only', async (t) => {
  const { onRequestPost: chat } = await import('../functions/api/chat.js?logs');
  const typed = 'Example Person example.person@example.com EXAMPLE-CODE', logs = [];
  let answers;
  t.mock.method(console, 'log', (...args) => logs.push(args.join(' ')));
  for (const other of ['warn', 'error', 'info']) t.mock.method(console, other, (...args) => logs.push(other + ' ' + args.join(' ')));
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = String(input.url || input);
    if (url.endsWith('/llms.txt')) return new Response('Example facts');
    if (url.endsWith('/chat.json')) return Response.json({ faqs: [] });
    if (!url.startsWith('https://ai.example/')) throw Error(typed);
    const next = answers.shift();
    if (typeof next === 'number') return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: typed } }, { status: next });
    if (!next) throw Error(typed);
    return Response.json({ id: 'msg_example', type: 'message', role: 'assistant', model: 'example', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: JSON.stringify({ reply: next, suggestions: [] }) }] });
  });
  const ask = async (...list) => {
    answers = list; logs.length = 0;
    await chat({ request: new Request(origin + '/api/chat', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', text: typed }], page: '/' + typed, chat: 'example-chat-0002' }) }),
      env: { ANTHROPIC_API_KEY: 'example', RESEND_API_KEY: 'example', CHAT_API: 'https://ai.example' } });
    return [...logs];
  };
  const wrong = 'Starter is RM1 for ' + typed;
  assert.deepEqual(await ask(wrong, 'Example answer.'), ['chat fact check: asked again']);
  assert.deepEqual(await ask(wrong, wrong), ['chat fact check: asked again', 'chat fact check: failed twice']);
  assert.deepEqual(await ask(400), ['chat error: ai 400']);
  assert.deepEqual(await ask(401), ['chat error: key 401']);
  assert.deepEqual(await ask(null, null), ['chat error: ai no status']);
  logs.length = 0;
  await submitContact('Example', { name: typed, message: typed, try: 'example-form-0003' });
  await submitContact('Example', { name: typed, sx_hold: typed });
  assert.deepEqual(logs, []);
  // Every log line in these files is a fixed text, or a fixed text with our own label and a status number.
  for (const file of ['chat', 'contact', 'code', '_code']) {
    const lines = readFileSync(new URL('../functions/api/' + file + '.js', import.meta.url), 'utf8').match(/console\.\w+\(.*?\);/g) || [];
    for (const line of lines) assert.match(line, /^console\.log\('[^']+'(, status, Number\(e\?\.status\) \|\| 'no status')?\);$/, file + '.js');
  }
});

// Real DOM, form submissions and focus, with all replies supplied by this page.
async function exerciseMessages({ retry, copy, personFirst, faqs }) {
  const find = (s) => document.querySelector(s);
  const json = (value) => ({ ok: true, status: 200, json: async () => value });
  const wait = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));
  const errors = [];
  const check = (ok, label) => { if (!ok) errors.push(label); };
  const posts = [], leads = [];
  let load, reply, enquiries = 0, form1 = null, refusal = '';
  window.gtag = (_, name) => { if (name === 'generate_lead') leads.push(name); };
  window.fetch = async (path, options) => {
    if (path === '/chat.json') return new Promise((resolve, reject) => { load = resolve; options?.signal?.addEventListener('abort', () => reject(Error('stopped'))); });
    if (path === '/api/chat') {
      posts.push(JSON.parse(options.body));
      if (!reply) throw Error('offline');
      return json(reply);
    }
    if (path === find('#cform').action) {
      const id = options.body.get('try');
      if (form1 === null) {
        form1 = id;
        if (personFirst) return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(Error('stopped')))); // no answer at all
        throw Error('the answer got lost');
      }
      if (refusal) return { ok: false, status: 400, json: async () => ({ ok: false, error: refusal, message: '<b>Example</b>' }) };
      check(/^[\w-]{16,64}$/.test(id) && id === form1, 'the same form keeps its number'); check(options.body.get('need') === 'Website design', 'the choice is sent');
      enquiries++;
      return json({ ok: true, copy });
    }
    throw Error('unexpected request');
  };

  const f = find('#cform'), biz = f.elements.biz;
  let shown = 0;
  find('.cstatus').scrollIntoView = () => { shown++; };
  biz.value = '  ';
  f.elements.email.focus();
  f.requestSubmit();
  check(!enquiries && document.activeElement === biz && biz.getAttribute('aria-invalid') === 'true' &&
    /business name/i.test(find('.cstatus').textContent) && f.elements.message.value === 'Example question', 'business name and draft');
  biz.value = 'Example';
  f.requestSubmit();
  // The spam check takes a second here: what was written when Send was pressed is what we send.
  const spam = f.querySelector('.cf-turnstile');
  const locked = () => [biz, f.elements.message].every(x => x.readOnly) && [...f.elements.need].every(x => x.disabled) && f.querySelector('button').disabled;
  check(locked(), 'no edits while sending');
  find('[data-need]').click();
  check(f.elements.need.value === 'Website design', 'no other choice while sending');
  if (spam) {
    check(form1 === null, 'nothing is sent before the spam check');
    f.requestSubmit();
    spam.innerHTML = '<input type="hidden" name="cf-turnstile-response" value="example">';
    await wait(400);
    check(form1 !== null && locked(), 'sent once after the spam check, still without edits');
  }
  await wait(personFirst ? 35500 : 0);
  check(!locked() && !biz.readOnly && !f.elements.need[0].disabled && !f.querySelector('button').disabled, 'the form can be changed and sent again');
  const status = find('.cstatus'), ways = () => status.querySelector('a[href="mailto:contact@seoxpert.my"]') && status.querySelector('a[href="https://wa.me/60123456789"]');
  check(status.textContent === "We can't be sure your message reached us. Press Send again, or email us at contact@seoxpert.my or WhatsApp us." && ways() && !leads.length && !f.querySelector('.cdone') && shown === 1, 'a lost answer, brought into view');
  for (const [error, words] of [['not_sent', 'Sorry, that did not send. Please email us at contact@seoxpert.my or WhatsApp us instead.'], ['too_long', 'Your message is longer than 3,000 characters. Please shorten it and press Send again.']]) {
    refusal = error;
    f.requestSubmit();
    await wait();
    check(status.textContent === words && status.classList.contains('err') && !!ways() === (error === 'not_sent') && !f.querySelector('.cdone') && !leads.length && !locked(), 'nothing was sent: ' + error);
  }
  refusal = '';
  f.requestSubmit();
  await wait();
  const thanks = find('.cdone');
  check(enquiries === 1 && thanks && document.activeElement === thanks && thanks.getAttribute('role') === 'status' &&
    thanks.getAttribute('aria-live') === 'polite' && document.getElementById(thanks.getAttribute('aria-describedby')) === thanks.querySelector('p'), 'thank-you focus and announcement');
  check(thanks?.textContent.includes('Your message is on its way to us.') &&
    thanks.textContent.includes('We have also sent a copy to your email.') === copy, 'visitor copy');
  leads.length = 0;

  const form = find('.cp-form'), input = form.querySelector('input');
  const send = (text) => { input.focus(); input.value = text; form.requestSubmit(); };
  const last = () => find('.cp-log').lastElementChild;
  const person = () => {
    const button = find('.cp-chips button:last-child');
    check(button?.textContent === 'Talk to a person', 'person button');
    button?.click();
  };
  const routes = () => last().querySelector('a[href="/contact/"]') && last().querySelector('a[href^="https://wa.me/"]') &&
    !/will reply|we passed/i.test(last().textContent);
  const question = 'Can you help? example@example.com';
  const facts = json({ faqs: [{ topic: 'Prices', q: 'How much does a website cost?', a: 'Example price answer.<span data-rm=" RM1" data-usd=" US$1"> RM1</span>', t: 'Example price answer.', ready: true }], topics: [], whatsapp: 'https://wa.me/123' });
  find('.chatfab').click();
  if (faqs) {
    // The website's own questions: a greeting never changes the answer.
    load(json({ faqs, topics: [], whatsapp: 'https://wa.me/123' }));
    await wait();
    // Asked for a person while our mail key is missing: the note points to the ways that work.
    person();
    reply = { ok: true, lead: false, known: false, mail: 'off', reply: 'Example answer.' };
    send('Can you do my bakery?');
    await wait(450);
    check(/^Example answer\./.test(last().textContent.trim()) && routes() && /can't pass messages/.test(last().textContent) && !/type your email/i.test(last().textContent), 'a person, without a mail key');
    reply = { ok: false, error: 'ai', lead: false, known: false };
    for (const question of ['How much does a website cost?', 'Is hosting included?', 'How long does a website take?', 'Do I own my website?']) {
      send(question);
      await wait(450);
      const answer = last().textContent;
      check(answer.length > 40 && !/^(I do not have a ready answer|Hello\.)/.test(answer), 'an answer to: ' + question);
      send('Hi, ' + question);
      await wait(450);
      check(last().textContent === answer, 'the same answer after a greeting: ' + question);
      send('Good morning! ' + question + ' example@example.com');
      await wait(450);
      check(last().textContent.startsWith(answer) && /can't be sure/.test(last().textContent), 'the answer beside a greeting and an email: ' + question);
    }
    // Our mail key is missing: after the first answer nothing asks for an email.
    reply = { ok: true, lead: false, known: false, mail: 'off', reply: 'Example answer.' };
    send('What is included?');
    await wait(450);
    person();
    check(routes() && !/type your email/i.test(last().textContent) && !/email/i.test(input.placeholder), 'no invitation without a mail key');
    // Each of our own questions gets its own answer, and a price question the price it asks for.
    reply = { ok: false, error: 'ai', lead: false, known: false };
    const text = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.trim(); };
    const cases = faqs.map(({ q }) => [q, q]);
    for (const [q] of [...cases]) if (/^How much/.test(q)) cases.push(['Hi, ' + q, q], ['Good morning! ' + q.replace('?', ''), q]);
    const website = 'How much does a website cost?';
    cases.push(['How much for an SEO package?', 'How much is an SEO package in Malaysia?'], ['How much does a web app cost?', 'How much does a web app or dashboard cost?'], ['Hello, how much is XpertForesight?', 'How much does XpertForesight cost?'],
      ['How much is website maintenance?', 'How much do your website maintenance plans cost?'], ['How much is a website for my bakery?', website], ['How much does a website cost in Malaysia?', website], ['How much are your services?', website], ['How much?', website], ['Hi, prices?', website],
      ['How much does it cost to set up a website?', website], ['How much would a website cost us?', website], ['How much for a landing page with Google Ads setup?', website], ['How much is SEO?', 'How much do SEO services cost in Malaysia?'],
      ['How much for a website with SEO?', 'How much do web design and SEO cost together?'], ['How much is the XpertInsight pass?', 'Can I try XpertInsight first?'], ['How much is XpertInsight?', 'Does XpertInsight cost extra?'], ['How much is XpertRank?', 'How much do your website maintenance plans cost?']);
    for (const [typed, q] of cases) {
      send(typed);
      await wait(400);
      const own = faqs.find(f => f.q === q).a, said = last().textContent.trim();
      check(own.includes('data-rm-n') ? said.startsWith(text(own) + ' After the launch offer: ') : said === text(own), 'its own answer: ' + typed);
    }
    if (errors.length) throw Error(errors.join(', '));
    return;
  }
  if (personFirst) {
    // The first load hangs: after 10 seconds the visitor can press Send again, with the words still there.
    send('What is included?');
    await wait(10500);
    check(!posts.length && input.value === 'What is included?' && /try again/i.test(last().textContent), 'a load that hangs');
    form.requestSubmit();
    reply = { ok: true, lead: false, reply: 'Example answer.' };
    load(facts);
    await wait(450);
    check(posts.length === 1 && last().textContent.trim() === 'Example answer.', 'answer after a load that hung');
    // Asked for a person, then no email: the answer stays and the chat still asks for the email.
    person();
    check(/type your email/i.test(last().textContent) && /email/i.test(input.placeholder), 'person prompt asks for the email');
    send('How much is a website for my bakery?');
    await wait(450);
    check(last().textContent.includes('Example answer.') && /type your email/i.test(last().textContent) && !/sure|did not reach/i.test(last().textContent), 'a person, without an email');
    person();
    reply = null;
    send('Please help me');
    await wait(450);
    check(routes() && /can't pass messages/i.test(last().textContent), 'a person, while the AI fails');
    // The team has the email, then the AI fails: nothing sounds as if the email was lost.
    reply = { ok: true, lead: true, reply: 'Example answer.' };
    send(question);
    await wait(450);
    reply = null;
    send('How much does a website cost? example@example.com');
    await wait(450);
    check(last().textContent.includes('Example price answer.') && /already has your email/.test(last().textContent) && !/sure|did not reach|can't pass/i.test(last().textContent), 'the same email with a ready answer');
    send('Can someone call example@example.com');
    await wait(450);
    check(/^Our team already has your email\./.test(last().textContent.trim()) && !/sure|did not reach|can't pass/i.test(last().textContent), 'the same email without a ready answer');
    // An email whose confirmation never came back: the chat stops asking for emails until one is confirmed, and the enquiry is counted once.
    check(leads.length === 1, 'one enquiry so far');
    send('Can you help? late@example.com');
    await wait(450);
    check(routes() && /can't be sure/.test(last().textContent) && leads.length === 1, 'no confirmation');
    reply = { ok: true, lead: false, reply: 'Example answer.' };
    send('What is included?');
    await wait(450);
    check(posts.at(-1).mail === 'down', 'the server is told that emails do not arrive');
    person();
    check(routes() && /can't pass messages/.test(last().textContent) && !/email/i.test(input.placeholder), 'no email asked for after a lost confirmation');
    reply = { ok: true, lead: false, known: true, reply: 'Example answer.' };
    send('Can you help? late@example.com');
    await wait(450);
    check(/already has your email/.test(last().textContent) && leads.length === 2, 'the recovered confirmation is counted');
    send('Can you help? late@example.com');
    await wait(450);
    check(leads.length === 2 && posts.at(-1).mail === '' && posts.at(-1).sent.includes('late@example.com'), 'counted once');
    // The AI key fails after a lost confirmation: we don't know, so we don't say that it did not arrive.
    reply = { ok: false, error: 'key', lead: false, known: false };
    send('Hi, how much does a website cost? +new@example.com');
    await wait(450);
    check(/^Example price answer\./.test(last().textContent.trim()) && /can't be sure/.test(last().textContent) && !/did not reach/.test(last().textContent) && leads.length === 2, 'a greeting with a question, and a failed answer');
    send('Hi there');
    await wait(450);
    check(/^Hello\. Ask me about/.test(last().textContent.trim()), 'a greeting alone');
    if (errors.length) throw Error(errors.join(', '));
    return;
  }
  // Prices on the screen can differ from the ones in chat.json (currency, end of the offer): the AI must hear the ones on the screen.
  if (!retry) window.sxCur = { get: () => 'USD', on() {}, paint() { for (const el of document.querySelectorAll('#chatpanel [data-usd]')) el.textContent = el.dataset.usd; } };
  send(question);
  if (retry) {
    load({ ok: false });
    await wait();
    check(!posts.length && input.value === question && /try again/i.test(last().textContent) && document.activeElement === input, 'retry question');
    form.requestSubmit();
  }
  reply = retry ? { ok: false, error: 'ai', lead: true } : { ok: true, lead: true, reply: 'Example answer.' };
  load(facts);
  await wait(450);
  check(posts.length === 1 && posts[0].messages.length === 1 && posts[0].messages[0].role === 'user' &&
    posts[0].messages[0].text === question && !posts[0].sent.length && !input.value && leads.length === 1, 'first question');
  check(last().textContent.includes('We passed your message to our team. To add something, use the contact page.') && last().querySelector('.cp-note a[href="/contact/"], a[href="/contact/"]'), 'confirmed message, and where to add something');
  if (retry) {
    person();
    check(/already has your email/.test(last().textContent) && !/can't pass/i.test(last().textContent), 'a person, after a confirmed message and a failed answer');
  }
  if (!retry) {
    check(last().textContent.includes('Example answer.'), 'AI answer with a confirmed message');
    // An address we can't read for certain: the answer stays, and the chat asks for the address again.
    reply = { ok: true, lead: false, known: false, reply: 'Example answer.' };
    send('Can you help? first/last@example.com');
    await wait(450);
    check(/^Example answer\.We could not read your email address for certain, so we did not pass it on\. Please type only your email address/.test(last().textContent.trim()) && last().querySelector('.cp-note a[href="/contact/"]') && leads.length === 1, 'an address that is not certain');
    posts.splice(1);
    // The same email again: the team has it, so the server sends nothing. The answer stays and nothing sounds like a failure.
    reply = { ok: true, lead: false, reply: 'Example second answer.' };
    send('Did you get example@example.com? How long does it take?');
    await wait(450);
    check(last().textContent.includes('Example second answer.') && /already has your email/.test(last().textContent) &&
      !/sure|did not reach/i.test(last().textContent) && posts[1].sent.join() === 'example@example.com' && leads.length === 1, 'the same email again');
    posts.splice(1);
    person();
    check(/already has your email/.test(last().textContent) && !/email/i.test(input.placeholder), 'a person, when the team has the email');
    check(document.activeElement === input && !/will reply|we passed/i.test(last().textContent), 'person prompt');
    for (const result of [{ ok: true, lead: false, reply: 'We passed it on.' }, null, { ok: false, error: 'off' }]) {
      reply = result;
      send('Please help second@example.com');
      await wait(450);
      check(routes() && /can't be sure|did not reach/i.test(last().textContent) && leads.length === 1, 'contact choices after sending');
      if (result?.ok) {
        // An ordinary question works again, but nothing says that our team can be reached from here.
        reply = { ok: true, lead: false, reply: 'Example answer.' };
        send('What is included?');
        await wait(450);
        person();
        check(routes() && /can't pass messages/.test(last().textContent) && !/email/i.test(input.placeholder), 'no email asked for while it cannot be passed on');
        posts.splice(2);
        reply = { ok: true, lead: false, reply: 'We passed it on.' };
        send('How much does a website cost? second@example.com');
        await wait(450);
        check(/^Example price answer\..*can't be sure your message reached our team.*Contact page/is.test(last().textContent.trim()) || /^Example price answer\.[^]*can't be sure[^]*reach us/i.test(last().textContent.trim()), 'the answer first, the warning last');
        posts.splice(2);
        check(posts[1]?.messages.every((m, i) => m.role === (i % 2 ? 'assistant' : 'user')) && posts[1].messages.length % 2 === 1, 'conversation order');
        person();
        check(routes() && !/email/i.test(input.placeholder), 'contact choices after an unconfirmed message');
      }
    }
    const heard = JSON.stringify(posts.at(-1).messages);
    check(heard.includes('US$1') && !heard.includes('RM1'), 'the AI hears the price on the screen');
    person();
    check(routes() && /can't pass messages/i.test(last().textContent) && document.activeElement === input && !/email/i.test(input.placeholder), 'ready answers');
    send('third@example.com');
    await wait(450);
    check(routes() && posts.length === 4 && leads.length === 1, 'email with ready answers');
    send('How much does a website cost? third@example.com');
    await wait(450);
    check(routes() && /did not reach/.test(last().textContent) && last().textContent.includes('Example price answer.'), 'a ready answer beside the failure');
  } else {
    // The AI failed once after the message was sent on; when it works again, the chat offers the email again.
    reply = { ok: true, lead: false, reply: 'Example answer.' };
    send('What is included?');
    await wait(450);
    check(last().textContent.trim() === 'Example answer.', 'plain AI answer');
    reply = { ok: false, error: 'ai', lead: true };
    send('How much does a website cost? fourth@example.com');
    await wait(450);
    check(last().textContent.includes('Example price answer.') && last().textContent.includes('We passed your message to our team.') && leads.length === 2, 'a ready answer beside a confirmed message');
  }
  if (errors.length) throw Error(errors.join(', '));
}

test('chat and contact confirmations with keyboard submission', leadTapOptions, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'seoxpert-messages-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const scripts = ['ui', 'contact'].map(name => readFileSync(new URL('../public/js/' + name + '.js', import.meta.url), 'utf8'));
  const page = '<body data-wa="60123456789"><header class="site-head"></header><button class="chatfab" data-chat-open></button>' +
    '<div id="chatpanel" hidden><div class="cp-log"></div><div class="cp-chips"></div><form class="cp-form"><input><button>Send</button></form></div>' +
    '<form id="cform" action="/api/contact" novalidate><input name="name" value="Example"><input name="email" value="example@example.com">' +
    '<input name="biz" required><input type="radio" name="need" value="Website design" checked><input type="radio" name="need" value="XpertRank"><textarea name="message">Example question</textarea><button type="submit">Send</button><p class="cstatus" role="status"></p></form><button data-need="XpertRank"></button>';
  // The same questions as chat.json: the homepage's own, then the rest (src/lib/faq.ts reads them the same way).
  const { more } = await import('../src/data/faq-more.ts');
  const lower = readFileSync(new URL('../src/fragments/home-lower.html', import.meta.url), 'utf8');
  const answers = [...lower.split('id="faqsrc"')[1].matchAll(/<p(?: class="ph")?>([\s\S]*?)<\/p>/g)];
  const faqs = [...[...lower.matchAll(/<button[^>]*data-q="\d+"><b>\d+<\/b>([^<]+)<\/button>/g)].map((m, i) => ({ q: m[1], a: answers[i][1] })), ...more.map(({ q, a }) => ({ q, a }))]
    .map(({ q, a }) => ({ topic: 'Example', q, a, t: a.replace(/<[^>]+>/g, ''), ready: true }));
  assert.ok(faqs.length > 80);
  for (const options of [{ retry: false, copy: false }, { retry: true, copy: true }, { personFirst: true, copy: true }, { faqs, copy: true }]) {
    await t.test(options.faqs ? 'greetings with the real questions' : options.personFirst ? 'a person first, a load that hangs, the same email again' : options.retry ? 'retry and visitor copy' : 'first question and contact choices', () => {
      checkMessagePage(dir, 'messages-' + (options.faqs ? 'faqs' : options.personFirst ? 'person' : options.retry), (options.personFirst ? page.replace('<button type="submit">', '<div class="cf-turnstile"></div><button type="submit">') : page) + scripts.map(s => '<script>' + s + '</script>').join('') +
        '<script>(' + exerciseMessages + ')(' + JSON.stringify(options).replaceAll('<', '\\u003c') + ').then(() => document.body.textContent = "PASS", e => document.body.textContent = e.message)</script>');
    });
  }
});

test('one whatsapp_click or call_click per tap on our own number, and nothing typed leaves in an event', async (t) => {
  const { site, whatsappLink, phoneLink, emailLink } = await import('../src/config.ts');
  assert.match(whatsappLink, /^https:\/\/wa\.me\/\d+$/);
  assert.match(phoneLink, /^tel:\+\d+$/);
  const dir = mkdtempSync(join(tmpdir(), 'seoxpert-leads-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ui = readFileSync(new URL('../public/js/ui.js', import.meta.url), 'utf8');
  // What a visitor might type. None of it may show up in an event.
  const secrets = { name: 'Example Person', email: 'example.person@example.com', number: '60123456789', spoken: '345 6789', message: 'Hello' };
  const theirs = `https://wa.me/${secrets.number}?text=Hello%20from%20Example%20Person`;
  const chatData = {
    whatsapp: whatsappLink, email: emailLink, phone: { display: site.phone.display, href: phoneLink }, topics: ['Prices'],
    faqs: [{ q: 'How much does a website cost?', a: '<p>See the packages page.</p>', t: 'See the packages page.', ready: true, topic: 'Prices' }],
  };
  const aiAnswer = {
    ok: true, lead: true, suggestions: ['Is ' + secrets.name + ' ready?'],
    reply: `Thanks. See [${secrets.name}](/contact/?name=Example%20Person), [our packages](/packages/#xpertrank), [a guide](/blog/example-person/) or [write to you](mailto:${secrets.email}).`,
  };
  // The same shapes as the built pages (src/layouts/Base.astro, contact.astro and the plan picker), kept small.
  const page = `<header class="site-head band"><div class="wrap"><a class="brand" id="t-home" href="/" aria-label="SEOXpert home">SEOXpert</a>
<nav class="menu" aria-label="Main"><a id="t-menu" href="/packages/">Packages</a></nav>
<a class="btn sm" id="t-head" href="${whatsappLink}">WhatsApp us</a>
<button class="burger" type="button" aria-label="Menu" aria-expanded="false" aria-controls="mmenu"><i></i></button></div>
<nav class="mmenu" id="mmenu" aria-label="Main, phone" hidden><a class="btn mm-cta" id="t-phone-menu" href="/contact/">Contact us</a></nav></header>
<main id="main"><section class="band"><h1>Example</h1><a class="btn" id="t-hero" href="${whatsappLink}"><b>WhatsApp</b> us</a></section>
<section class="band" id="reach"><div class="way"><h3>Phone and WhatsApp</h3><p><a class="cmail" id="t-page-call" href="${phoneLink}" data-track="Call SEOXpert">Call ${site.phone.display}</a></p>
<a class="btn" id="t-page-wa" href="${whatsappLink}" data-track="WhatsApp SEOXpert">WhatsApp us</a></div></section>
<section class="band" id="plan"><a id="t-ready" href="${whatsappLink}?text=Hello%20SEOXpert%2C%20I%20would%20like%20this%20plan"><span>Talk to us</span></a>
<a id="t-named" href="${whatsappLink}"><i data-track="WhatsApp">WhatsApp</i></a><a id="t-caps" href="${phoneLink.toUpperCase()}" data-track="Call SEOXpert">Call</a>
<a id="t-plan-mail" href="${emailLink}?subject=My%20SEOXpert%20plan&amp;body=Hello%20SEOXpert">Talk to us</a>
<a id="t-query" href="/contact/?need=trial#form">Try the pass</a> <a id="t-section" href="#plans">See plans</a> <a id="t-code-hash" href="/packages/#code=EXAMPLE1">Use a code</a></section>
<article><p><a id="t-help" href="https://faq.whatsapp.com/5913398998672934" rel="noopener">WhatsApp's click to chat guide</a>
<a id="t-guide" href="/blog/whatsapp-link-malaysia/">How to create a WhatsApp link</a> <a id="t-other" href="https://example.com">Another website</a>
<a id="t-their-wa" href="${theirs}">${theirs}</a> <a id="t-their-call" href="tel:+${secrets.number}">Call 012-${secrets.spoken}</a> <a id="t-typed" href="/contact/">${secrets.email}</a>
<a id="t-other-path" href="https://wa.me/message/${site.whatsapp}">Message</a>
<a id="t-other-scheme" href="ftp://wa.me/${site.whatsapp}">Other</a>
<a id="t-other-dial" href="${phoneLink}*">Another dial string</a>
<a id="t-query-label" href="${phoneLink}?text=Hello">Call?text=Hello</a>
<code id="t-code">https://wa.me/60XXXXXXXXX</code> <button type="button" id="t-button">Open to test</button></p></article></main>
<footer class="foot band"><div class="wrap"><a class="btn sm" id="t-foot-wa" href="${whatsappLink}" data-track="WhatsApp us">WhatsApp us</a>
<div class="fcontact"><a id="t-foot-call" href="${phoneLink}" data-track="Call SEOXpert">Call ${site.phone.display}</a><a id="t-foot-mail" href="${emailLink}" data-track="Email SEOXpert">${site.email}</a></div></div></footer>
<button class="chatfab" type="button" data-chat-open aria-label="Open chat" aria-controls="chatpanel" aria-expanded="false"></button>
<div class="chatpanel" id="chatpanel" role="dialog" aria-label="Chat with SEOXpert" hidden><div class="cp-head"><button class="cp-x" type="button" aria-label="Close chat">&times;</button></div>
<div class="cp-log" aria-live="polite"></div><div class="cp-chips"></div>
<form class="cp-form" autocomplete="off"><input type="text" maxlength="600" placeholder="Type your question" aria-label="Your question"><button type="submit">Send</button></form></div>`;
  // Before ui.js runs: no link may really open, the chat's requests are answered here (the AI first, then "off" so the
  // instant answers take over), and anything else that tries to leave the page is written down. With analytics on, gtag()
  // is the one Base.astro puts on window.
  const setup = (analytics) => `window.sxErrors = []; window.sxSent = []; var sxChats = 0;
addEventListener('error', function (e) { sxErrors.push(e.message); });
addEventListener('unhandledrejection', function (e) { sxErrors.push(String(e.reason)); });
document.addEventListener('click', function (e) { if (e.target.closest('a')) e.preventDefault(); }, true);
window.fetch = function (url) {
  if (url === '/chat.json') return Promise.resolve({ ok: true, json: function () { return Promise.resolve(${JSON.stringify(chatData)}); } });
  if (url === '/api/chat' && ++sxChats === 1) return Promise.resolve({ status: 200, json: function () { return Promise.resolve(${JSON.stringify(aiAnswer)}); } });
  if (url === '/api/chat') return Promise.resolve({ status: 503, json: function () { return Promise.resolve({ ok: false, error: 'off' }); } });
  sxSent.push(String(url)); return Promise.reject(new Error('no network in this test'));
};
navigator.sendBeacon = function (url) { sxSent.push(String(url)); return true; };
${analytics ? 'window.dataLayer = window.dataLayer || []; function gtag() { dataLayer.push(arguments); } window.gtag = gtag;' : ''}`;
  for (const analytics of [true, false]) {
    await t.test('analytics ' + (analytics ? 'on' : 'off'), leadTapOptions, () => {
      checkMessagePage(dir, 'lead-taps-' + analytics,
        `<body data-wa="${site.whatsapp}" data-tel="${site.phone.tel}">` + page + '<script>' + setup(analytics) + '</script><script>' + ui + '</script>' +
        '<script>(' + exerciseLeadTaps + ')(' + JSON.stringify({ analytics, secrets }) + ').then(() => document.body.textContent = "PASS", e => document.body.textContent = e.message)</script>');
    });
  }
});

// 2026-12-23 (GPT go-live review of PR #101): bad zeros made a broken link, and "Link copied." stayed after the link changed.
test('WhatsApp link maker: number rules, messages and stale confirmations', async () => {
  const element = () => ({
    value: '', textContent: '', hidden: false, attrs: {}, on: {}, classList: { add() {}, remove() {} }, focus() {},
    setAttribute(name, value) { this.attrs[name] = value; }, addEventListener(name, fn) { this.on[name] = fn; },
  });
  const parts = Object.fromEntries(['num', 'msg', 'link', 'err', 'note', 'say', 'copy', 'open'].map((id) => ['wam-' + id, element()]));
  const inside = { '.wam-form': { ...element(), hidden: true }, '.wam-nojs': element() };
  const box = { querySelector: (name) => inside[name] };
  const timers = new Map(), copies = [], opened = [];
  let nextTimer = 0;
  const page = { activeElement: null, getElementById: (id) => (id === 'wam' ? box : parts[id]) };
  runInNewContext(readFileSync(new URL('../public/js/walink.js', import.meta.url), 'utf8'), {
    document: page,
    window: { isSecureContext: true, open: (url) => opened.push(url) },
    navigator: { clipboard: { writeText: (text) => new Promise((done) => copies.push({ text, done })) } },
    setTimeout: (fn) => { timers.set(++nextTimer, fn); return nextTimer; }, clearTimeout: (id) => timers.delete(id),
  });
  const flush = () => { const due = [...timers.values()]; timers.clear(); due.forEach((fn) => fn()); };
  const settle = () => new Promise((done) => setImmediate(done));
  const { 'wam-num': num, 'wam-msg': msg, 'wam-link': link, 'wam-err': err, 'wam-say': say, 'wam-copy': copy, 'wam-open': open } = parts;
  const type = (box, value) => { box.value = value; box.on.input(); };
  const leave = () => num.on.blur();
  assert.deepEqual([inside['.wam-form'].hidden, inside['.wam-nojs'].hidden], [false, true]);

  for (const [typed, digits] of [
    ['012-345 6789', '60123456789'], ['+60 12-345 6789', '60123456789'], ['0060 12 345 6789', '60123456789'],
    ['+60 (0)12 345 6789', '60123456789'], ['011-1234 5678', '601112345678'], ['03-1234 5678', '60312345678'], ['+1 202 555 0123', '12025550123'], ['+65 8123 4567', '6581234567'],
  ]) { type(num, typed); assert.equal(link.textContent, 'https://wa.me/' + digits, typed); }
  type(msg, 'A & B #1?');
  assert.equal(link.textContent, 'https://wa.me/6581234567?text=A%20%26%20B%20%231%3F');
  type(msg, '');

  leave();
  for (const typed of ['000123456789', '6000123456789', '+60 00 12 345 6789', '12-345 6789', '0012-345 6789', '11-1234 5678', '12', '1234567890123456', '012-abc 6789']) {
    type(num, typed); flush();
    assert.doesNotMatch(link.textContent, /wa\.me/, typed);
    assert.notEqual(err.textContent, '', typed);
    assert.equal(num.attrs['aria-invalid'], 'true', typed);
    copy.on.click(); open.on.click();
  }
  assert.deepEqual([copies.length, opened.length], [0, 0]);

  type(num, '0123456789'); flush();
  assert.equal(say.textContent, 'Your link is ready.');
  copy.on.click(); copies.at(-1).done(); await settle(); flush();
  assert.equal(copies.at(-1).text, 'https://wa.me/60123456789');
  assert.equal(say.textContent, 'Link copied.');
  type(msg, 'New words');
  assert.equal(say.textContent, '', 'a changed link is not the copied one');
  flush();
  assert.equal(say.textContent, 'Your link is ready.');
  copy.on.click(); type(num, '0129999999'); copies.at(-1).done(); await settle(); flush();
  assert.notEqual(say.textContent, 'Link copied.', 'a late copy result belongs to the old link');
  type(num, '12'); flush(); type(num, '0123456789'); type(num, '12'); flush();
  assert.equal(say.textContent, '', 'no "ready" beside an error');
  assert.notEqual(err.textContent, '');

  // Leaving the number box shows its error and moves the buttons, so a press must not take the cursor out of the box first.
  for (const button of [copy, open]) for (const [active, held] of [[num, true], [msg, false]]) {
    let stopped = false; page.activeElement = active;
    button.on.mousedown({ preventDefault() { stopped = true; } });
    assert.equal(stopped, held);
  }
});

// 2026-12-24: the message to copy on the freelancer guide. It must copy exactly what is shown, say so only when it worked, and keep the button hidden without the script.
test('Copy the message: exact words, fallback and honest status', async () => {
  const run = async ({ secure = true, allow = true, command = true }) => {
    const say = { textContent: '' }, text = { textContent: 'Hi, one\n\nPages: [two]' }, copies = [], made = [], timers = [];
    const btn = { hidden: true, focus() {}, addEventListener(name, fn) { this[name] = fn; } };
    const ids = { 'askm-t': text, 'askm-copy': btn, 'askm-say': say };
    runInNewContext(readFileSync(new URL('../public/js/askcopy.js', import.meta.url), 'utf8'), {
      document: {
        getElementById: (id) => ids[id],
        createElement: () => { const el = { style: {}, value: '', setAttribute() {}, select() {} }; made.push(el); return el; },
        body: { appendChild() {}, removeChild() {} },
        execCommand: () => { if (command) copies.push(made.at(-1).value); return command; },
      },
      window: { isSecureContext: secure },
      navigator: { clipboard: { writeText: (t) => (allow ? (copies.push(t), Promise.resolve()) : Promise.reject(new Error('blocked'))) } },
      setTimeout: (fn) => timers.push(fn), clearTimeout: () => { timers.length = 0; },
    });
    assert.equal(btn.hidden, false, 'the button shows once the script runs');
    btn.click(); await new Promise((done) => setImmediate(done)); timers.forEach((fn) => fn());
    return { copies, said: say.textContent };
  };
  for (const way of [{}, { secure: false }, { allow: false }]) {
    const { copies, said } = await run(way);
    assert.deepEqual(copies, ['Hi, one\n\nPages: [two]']); assert.match(said, /^Message copied\./);
  }
  for (const way of [{ secure: false, command: false }, { allow: false, command: false }]) {
    const { copies, said } = await run(way);
    assert.deepEqual(copies, []); assert.match(said, /^Copying is blocked/);
  }
});
