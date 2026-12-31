import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { test } from 'node:test';
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { orderMail } from '../functions/api/order-mail.js';
import { build, care } from '../src/data/packages.ts';
import { runInNewContext } from 'node:vm';
import { createCheckout, item as checkoutItem, onRequestGet as payButtons, onRequestPost as checkout } from '../functions/api/checkout.js';
import { onRequestGet as paidDetails } from '../functions/api/paid-details.js';
import { onRequestPost as webhook } from '../functions/api/stripe-webhook.js';

const origin = 'https://example.pages.dev';
const stripe = 'https://stripe.example/v1';
const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_example';
const unavailable = { ok: false, message: 'This code is unavailable. Ask SEOXpert for a new code.' };
const rejected = { status: 200, body: unavailable };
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
  test('Stripe lookup ' + name + ' uses the same reply with or without selection and never logs code text', async (t) => {
    const f = fixture(t, reply);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), rejected);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'trial' }), rejected);
    assert.equal(f.calls.length, 2);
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
  for (const [code, respond] of [['!', () => unavailable], ['EXAMPLE-ABC', () => unavailable],
    ['EXAMPLE-ABC', () => { throw Error('offline'); }]]) {
    const b = browser({ respond });
    for (const marker of [b.anchor, b.trial]) {
      const entry = b.box(marker);
      entry.input.value = code;
      entry.form.emit('submit');
      await b.flush();
      assert.equal(entry.message.textContent, unavailable.message);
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
for (const [item, expected] of Object.entries(buildReturns)) {
  for (const cur of ['RM', 'USD']) {
    test('only the checkout return changes for ' + item + ' in ' + cur, async (t) => {
      t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-31T12:00:00+08:00') });
      const f = fixture(t);
      const body = await f.checkout({ item, cur, plan: 'care:3', cancel_url: 'https://example.invalid/', extra: '#other' });
      assert.equal(f.calls.length, 1);
      assert.deepEqual(body.getAll('cancel_url'), [origin + '/packages/?plan=build:' + expected.plan + '#plan']);
      // Restore just the old address and compare every encoded byte, including order and duplicate fields.
      body.set('cancel_url', origin + '/packages/#plan');
      assert.equal(createHash('sha256').update(body.toString()).digest('hex'), expected[cur]);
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
        assert.equal(body.get('expires_at'), expiry === null ? null : String(cutoff / 1000 + expiry));
      }
    }
  });
}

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
async function exerciseCheckout({ cur, launch, scenario, quote }) {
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

function checkInChrome(dir, html, at, options) {
  assert.ok(chrome, 'Set CHROME_PATH to run the browser checkout test');
  const fixturePath = join(dir, 'picker-test.html');
  const scripts = ['packages', 'pay'].map(name => readFileSync(new URL('../public/js/' + name + '.js', import.meta.url), 'utf8'));
  const body = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  writeFileSync(fixturePath, '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'"><body>' +
    body + '<script>Date.now = () => ' + at + '; sessionStorage.setItem("sx-payon","1");</script>' +
    scripts.map(s => '<script>' + s + '</script>').join('') +
    '<script>(' + exerciseCheckout + ')(' + JSON.stringify(options) + ').then(() => document.body.textContent = "PASS", e => document.body.textContent = e.message)</script>');
  const output = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--user-data-dir=' + join(dir, 'chrome'), ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    '--virtual-time-budget=2000', '--dump-dom', pathToFileURL(fixturePath).href],
    { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4 * 1024 * 1024 });
  assert.equal(output.match(/<body>([^<]*)<\/body>/)?.[1], 'PASS');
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
      assert.ok(chrome, 'Set CHROME_PATH to run the lead tap check');
      const fixturePath = join(dir, 'lead-taps-' + analytics + '.html');
      writeFileSync(fixturePath, '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'">' +
        `<body data-wa="${site.whatsapp}" data-tel="${site.phone.tel}">` + page + '<script>' + setup(analytics) + '</script><script>' + ui + '</script>' +
        '<script>(' + exerciseLeadTaps + ')(' + JSON.stringify({ analytics, secrets }) + ').then(() => document.body.textContent = "PASS", e => document.body.textContent = e.message)</script>');
      // No name can be looked up, so even a link that slipped past the page's own stop could not reach WhatsApp.
      const output = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND',
        '--user-data-dir=' + join(dir, 'chrome-' + analytics), ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
        '--virtual-time-budget=5000', '--dump-dom', pathToFileURL(fixturePath).href],
        { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4 * 1024 * 1024 });
      assert.equal(output.match(/<body[^>]*>([^<]*)<\/body>/)?.[1], 'PASS');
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
