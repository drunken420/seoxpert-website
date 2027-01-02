import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { test } from 'node:test';
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { orderMail } from '../functions/api/order-mail.js';
import { build, care, money, rankContinue, rankRenewed, trial, yearly } from '../src/data/packages.ts';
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

// The launch prices ended on 2 January 2027 (Suhen: "lets increase the prices today"). They never come back in an answer, on a page or in a checkout.
const oldPrices = { landing: { rm: 599, usd: 139 }, starter: { rm: 799, usd: 199 }, business: { rm: 1499, usd: 349 }, growth: { rm: 2499, usd: 549 },
  basic: { rm: 99, usd: 25 }, plus: { rm: 199, usd: 45 }, pro: { rm: 349, usd: 79 }, elite: { rm: 599, usd: 139 } };
const clocks = [Date.parse('2027-01-20T12:00:00+08:00'), cutoff - 1, cutoff].map((when) => new Date(when));

test('chat quotes the same website and SEO prices before and after the offer, in Malaysia and abroad', async () => {
  const { checkReply, priceFacts } = await import('../src/lib/chat-ai.js');
  for (const at of clocks) {
    const facts = priceFacts(at);
    assert.equal(facts.includes('6 months of free high speed cloud hosting'), at.getTime() < cutoff);
    assert.doesNotMatch(facts.replace('There is no launch price and no discount for the first clients.', ''), /launch price|first 10|1 February/i);
    for (const tier of [...build.tiers, ...care.tiers]) {
      for (const [cur, key] of [['RM', 'rm'], ['USD', 'usd']]) {
        assert.ok(facts.includes(money(tier[key], cur)), tier.name + ' in the facts');
        for (const factor of tier.kw ? [1, yearly.pay] : [1]) {
          const quote = (amount) => tier.name + ' is ' + money(amount * factor, cur) + (factor === 1 ? '' : ' a year');
          assert.deepEqual(checkReply(quote(tier[key]), at), []);
          assert.ok(checkReply(quote(oldPrices[tier.id][key]), at).length, quote(oldPrices[tier.id][key]));
        }
      }
    }
  }
  // Right amounts for the wrong product, and amounts that are no longer a price.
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
  for (const at of clocks) for (const [b, c] of [['starter', 'basic'], ['business', 'basic'], ['growth', 'plus']]) {
    const total = money(site(b).rm + plan(c).rm, 'RM'), B = site(b).name.split(' ').pop(), C = plan(c).name.split(' ').pop();
    for (const quote of [`${total} for ${B} plus the first month of ${C}.`, `Together, ${B} and ${C}: ${total}.`, `The ${B} package is ${money(site(b).rm, 'RM')} and the ${C} plan is ${money(plan(c).rm, 'RM')} a month.`,
      `${B} is a one-time ${money(site(b).rm, 'RM')}, and hosting stays free with a paid plan from ${money(plan('basic').rm, 'RM')} a month.`]) assert.deepEqual(checkReply(quote, at), [], quote);
  }
});

test('the chat announces no price rise and no discount, and reads MYR and keyword counts (GPT look, 2 January 2027)', async () => {
  const { checkReply, systemPrompt } = await import('../src/lib/chat-ai.js');
  const [basic, plus] = care.tiers, rm = (n) => 'RM' + n.toLocaleString('en-US');
  for (const text of ['From 1 February, prices will increase.', 'Our prices will go up soon.', 'The price rises in February.', 'We offer 20% off XpertRank Basic if you order today.', 'You get a discount if you order now.', 'Our prices will increase when the launch offer ends.', 'Pay yearly and get 50% off XpertRank.', `For ${plus.kw} keywords, XpertRank starts at ${rm(basic.rm)} a month.`,
    `For ${plus.kw} keywords, XpertRank costs ${rm(basic.rm)} a month.`, `XpertRank Plus is MYR ${basic.rm} per month.`, `XpertRank Plus is rm${basic.rm} a month.`, `XpertRank Plus is ${basic.rm} ringgit a month.`, `SEO for ${basic.kw} keywords is ${rm(plus.rm)} a month.`])
    for (const at of ['2027-01-20T12:00:00+08:00', '2027-02-03T12:00:00+08:00']) assert.ok(checkReply(text, new Date(at)).length, text);
  for (const text of ["Prices won't go up in February.", 'Prices will not change in February.', 'Nothing changes about the price in February.', 'Only the extras change in February, not the prices.', 'Prices stay the same in February, but the free extras change.', 'The free extras end on 31 January 2027, and the price does not rise.', `For ${plus.kw} keywords, XpertRank costs from ${rm(plus.rm)} a month.`, `XpertRank starts at ${rm(basic.rm)} a month, and the plan with ${plus.kw} keywords is ${rm(plus.rm)} a month.`, 'No, the prices do not go up in February.', 'The price goes up if you need more pages.', 'The price will go up if you choose more keywords.', 'We do not offer discounts.', 'Will prices go up? No price rise is planned.', 'There is no discount code.',
    `For ${plus.kw} keywords, XpertRank costs ${rm(plus.rm)} a month.`, `XpertRank Plus is MYR ${plus.rm} per month.`, `XpertRank starts from ${rm(basic.rm)} a month for ${basic.kw} to 50 keywords.`, `XpertRank covers 10 to 50 keywords, from ${rm(basic.rm)} a month.`,
    `For ${basic.kw} keywords it is ${rm(basic.rm)} a month, and for ${plus.kw} keywords it is ${rm(plus.rm)} a month.`, 'Paid yearly you get 12 months for the price of 10, about 17% off.'])
    assert.deepEqual(checkReply(text, new Date('2027-01-20T12:00:00+08:00')), [], text);
  const facts = systemPrompt({ llms: '- Order by 31 January 2027.', faqs: [{ ready: true, q: 'Is hosting included?', a: 'Yes, hosting for 6 months from launch.' }, { ready: true, q: 'Who writes?', a: 'Our team.' }] }, new Date('2027-02-01T00:05:00+08:00'));
  assert.doesNotMatch(facts, /hosting for 6 months from launch/);
  assert.match(facts, /Our team\./);
});

test('the chat knows one price: no launch price, no first clients, no rise in February', async () => {
  const { checkReply, systemPrompt } = await import('../src/lib/chat-ai.js');
  const refused = (text, at) => assert.ok(checkReply(text, at).length, 'let through: ' + text);
  const fine = (text, at) => assert.deepEqual(checkReply(text, at), [], text);
  for (const at of clocks) {
    const brief = systemPrompt({}, at);
    assert.match(brief, /Quote only the prices in the facts/);
    assert.equal(brief.split(rankContinue).length, 2, 'what is paid after the free months, once');
    assert.ok(!brief.includes(rankRenewed), 'the sentence about an earlier price is for the terms only');
    for (const text of ['You get the launch price if you order now.', 'You keep the launch price at every renewal.', 'Starter has a launch price until 31 January 2027.', 'You will never lose your launch price.', 'The price is lower for our first 10 XpertRank clients.',
      'Our first ten clients pay less.', 'Prices go up on 1 February 2027.', 'The price of Starter rises on 1 February.', 'Starter is RM799 until 31 January 2027, then RM1,199.', 'Basic is RM99 a month until 31 January 2027.']) refused(text, at);
    for (const text of [rankContinue, 'There is no launch price any more.', 'The launch prices have ended.', "We don't have a launch price.", 'The price is the same for every client.', 'No, there is no limit to the first 10 clients.',
      'XpertRank Basic is RM199 a month. Bigger plans go up to RM1,199 a month.', 'Starter is RM1,199. After launch you pay RM199 a month.']) fine(text, at);
    for (const [cur, key] of [['RM', 'rm'], ['USD', 'usd']]) for (const [factor, unit] of [[1, 'a month'], [yearly.pay, 'a year']]) for (const tier of care.tiers) {
      const [was, now] = [oldPrices[tier.id][key], tier[key]].map((n) => money(n * factor, cur));
      // The old price is wrong, also when only the sentence before it has the name.
      refused(`${tier.name} is one of our plans. It is ${was} ${unit}.`, at);
      fine(`${tier.name} is one of our plans. It is ${now} ${unit}.`, at);
      refused(`${tier.name} includes ${tier.kw} target keywords. It costs ${was} ${unit} for ${tier.kw} keywords.`, at);
      fine(`${tier.name} includes ${tier.kw} target keywords. It costs ${now} ${unit} for ${tier.kw} keywords.`, at);
      // Another plan's keyword count in the next sentence means that other plan.
      for (const other of care.tiers) if (other !== tier) for (const priced of care.tiers) {
        const text = `${tier.name} is ${now} ${unit} for ${tier.kw} keywords. For ${other.kw} keywords, the price is ${money(priced[key] * factor, cur)} ${unit}.`;
        (priced === other ? fine : refused)(text, at);
      }
    }
    // The examples that the rules give, and every price line of the facts.
    for (const [example] of brief.matchAll(/"[^"\n]*(?:RM|US\$)\d[^"\n]*"|^- Xpert(?:Rank|Forge) .*$/gm)) fine(example, at);
  }
  // The sentence without a name is about something else, or about both packages before it.
  const plus = 'XpertRank Plus is RM399 a month.';
  for (const text of [plus + ' The next plan up is RM699 a month.', plus + ' Our SEO plans start from RM199 a month.', plus + ' XpertRank costs RM199 to RM1,199 a month.', plus + ' The website is RM1,999 one-time.', plus + ' The XpertInsight pass is RM25 for 14 days.',
    plus + ' Paid yearly, it is RM3,990 a year.', 'XpertRank Basic is RM199 a month. Plus, you get hosting. It is US$49 a month abroad.', 'Business with Plus suits you. It is RM1,999 one-time, then RM399 a month.', 'Business with Plus suits you. That makes RM2,398 for the website and the first month.',
    'Starter is RM1,199 one-time. After launch you pay RM199 a month.', 'XpertRank Plus is US$89 (RM399) a month.', 'A landing page is RM799.']) fine(text, clocks[0]);
});

test('chat check gives the known answer on every built sentence', async () => {
  const { checkReply } = await import('../src/lib/chat-ai.js');
  const { chatSentences } = await import('./chat-sentences.mjs');
  const missed = [];
  let count = 0;
  chatSentences(oldPrices, (wrong, at, sentence) => { count++; if (!!checkReply(sentence, at).length !== wrong) missed.push((wrong ? 'let through: ' : 'refused: ') + sentence); });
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

test('the chat leaves out the January offer while the site copy is from January, never a price', async () => {
  const { systemPrompt } = await import('../src/lib/chat-ai.js');
  const after = new Date(cutoff), faqs = [{ ready: true, q: 'How much is Starter?', a: 'Example answer: RM1,199.' }];
  assert.ok(systemPrompt({ faqs }, after).includes('Example answer: RM1,199.'));
  const brief = systemPrompt({ faqs: [...faqs, { ready: true, q: 'Until when?', a: 'Until 31 January 2027.' }] }, after);
  assert.ok(brief.includes('Example answer: RM1,199.') && !brief.includes('Until when?'));
});

test('chat refreshes the brief at midnight even with a January copy of the site', async (t) => {
  const { getBrief } = await import('../functions/api/chat.js');
  t.mock.timers.enable({ apis: ['Date'], now: cutoff - 1000 });
  let reads = 0;
  const env = { ASSETS: { fetch: async (request) => {
    reads++;
    return request.url.endsWith('.txt') ? new Response('Example summary\n- Starter costs RM1,199.\n- Launch offer: free hosting.')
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
  assert.match(after, /Example summary\n- Starter costs RM1,199\.\n/);
  assert.doesNotMatch(after.replaceAll(kept, ''), /launch offer extras|6 months of free high speed|Launch offer: free hosting|31 January 2027/i);
  await read();
  assert.equal(reads, 4);
});

// 2027-01-02 (W-469): one note per enquiry for the dashboard, and nothing about a person in it.
const live = 'https://seoxpert.my', enquiryAt = Date.parse('2027-01-05T10:00:00+08:00');
const mailOk = async () => Response.json({ id: 'example' });
async function enquire(t, { from = 'form', at = live, mail = mailOk, store, fields = {}, context = {} } = {}) {
  const notes = [], mails = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), 'https://api.resend.com/emails', 'only the mail service is called');
    mails.push(JSON.parse(options.body));
    return mail();
  });
  t.mock.method(console, 'log', () => {});
  const put = async (key, value, options) => { notes.push({ key, value, ...options }); };
  const env = { RESEND_API_KEY: 'example', ANTHROPIC_API_KEY: 'example', ENQUIRY_KV: store === undefined ? { put } : store,
    ASSETS: { fetch: async () => { throw Error('no facts in this test'); } } }; // the chat stops after the lead: no AI is asked
  const headers = { origin: at, referer: at + '/contact/', 'CF-Connecting-IP': '203.0.113.' + ++nextIp };
  const person = { name: 'Example Person', email: 'person@example.com', biz: 'Example Cafe', site: 'cafe.example', message: 'Example message', need: 'Website redesign', ...fields };
  let body;
  if (from === 'form') {
    body = new FormData();
    for (const [name, value] of Object.entries(person)) body.append(name, value);
  } else {
    headers['content-type'] = 'application/json';
    body = JSON.stringify({ page: '/packages/', messages: [{ role: 'user', text: 'I want a website redesign, write to person@example.com' }], ...fields });
  }
  const { onRequestPost } = await import('../functions/api/' + (from === 'form' ? 'contact' : 'chat') + '.js?enquiry'); // its own copy: no facts left over from another test
  const response = await onRequestPost({ request: new Request(at + '/api/' + from, { method: 'POST', headers, body }), env, ...context });
  return { notes, mails, status: response.status, body: await response.json() };
}

test('an enquiry leaves one note with no personal details, which ends 150 days later', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: enquiryAt });
  const form = await enquire(t);
  assert.deepEqual(form.body, { ok: true });
  assert.equal(form.mails.length, 2);
  const chat = await enquire(t, { from: 'chat' });
  assert.equal(chat.mails.length, 1, 'the chat was emailed to us');
  const expiration = Date.parse('2027-06-04T10:00:00+08:00') / 1000;
  // The whole note is compared, so anything added to it fails here.
  for (const [notes, metadata] of [[form.notes, { at: enquiryAt, from: 'form', need: 'Website redesign' }], [chat.notes, { at: enquiryAt, from: 'chat' }]]) {
    assert.equal(notes.length, 1);
    const { key, ...rest } = notes[0];
    assert.match(key, new RegExp('^enquiry:' + (9999999999999 - enquiryAt) + '-[0-9a-f]{8}$'));
    assert.deepEqual(rest, { value: '', expiration, metadata });
  }
  const odd = await enquire(t, { fields: { need: 'person@example.com' } });
  assert.equal(odd.notes[0].metadata.need, 'Not sure yet', "only the form's own choices");
  t.mock.timers.tick(1);
  const later = await enquire(t);
  assert.ok(later.notes[0].key < form.notes[0].key, 'the newest note comes first');
});

test('no note without a sent mail, for a bot, for a chat already passed on, or outside seoxpert.my', async (t) => {
  for (const from of ['form', 'chat']) {
    for (const mail of [async () => new Response('', { status: 500 }), async () => { throw Error('offline'); }]) {
      const failed = await enquire(t, { from, mail });
      assert.deepEqual([failed.mails.length, failed.notes.length], [1, 0], from + ': the mail failed');
    }
    for (const at of ['https://example.seoxpert-site.pages.dev', 'https://seoxpert-site.pages.dev', 'http://localhost:4321', 'https://www.seoxpert.my']) {
      const other = await enquire(t, { from, at });
      assert.ok(other.mails.length > 0, from + ' at ' + at + ': the mail goes');
      assert.equal(other.notes.length, 0, from + ' at ' + at);
    }
  }
  const bot = await enquire(t, { fields: { sx_hold: 'x' } });
  assert.deepEqual([bot.body, bot.mails.length, bot.notes.length], [{ ok: true }, 0, 0]);
  const again = await enquire(t, { from: 'chat', fields: { sent: ['person@example.com'] } });
  assert.deepEqual([again.mails.length, again.notes.length], [0, 0]);
  const question = await enquire(t, { from: 'chat', fields: { messages: [{ role: 'user', text: 'How much is a website?' }] } });
  assert.deepEqual([question.mails.length, question.notes.length], [0, 0]);
});

test('a missing, broken or slow store changes nothing for the visitor', async (t) => {
  let tries = 0;
  const stores = [null, { put: async () => { tries++; throw Error('store down'); } }, { put: () => { tries++; throw Error('store down'); } }, {}];
  for (const from of ['form', 'chat']) {
    const good = await enquire(t, { from });
    assert.equal(good.notes.length, 1);
    for (const store of stores) {
      const bad = await enquire(t, { from, store });
      assert.deepEqual([bad.status, bad.body, bad.mails.length], [good.status, good.body, good.mails.length], from);
    }
    // Cloudflare finishes the note after the answer: a store that never answers holds nobody up.
    const waiting = [];
    const slow = await enquire(t, { from, store: { put: () => new Promise(() => {}) }, context: { waitUntil: (work) => waiting.push(work) } });
    assert.deepEqual([slow.status, slow.body, waiting.length], [good.status, good.body, 1], from + ': slow store');
  }
  assert.equal(tries, 4, 'one try each, never a second');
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
  // The hashes are from before the prices went up (2 January 2027): only the amount is new, every other byte is the same.
  const key = cur === 'RM' ? 'rm' : 'usd';
  assert.deepEqual(body.getAll(amountField), [String(build.tiers.find((tier) => tier.id === item)[key] * 100)]);
  body.set(amountField, String(oldPrices[item][key] * 100));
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
        assert.equal(Number(body.get(amountField)), tier[key] * 100, 'the same price before and after the offer');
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
    assert.equal(Number(call.body.get(amountField)), 17900);
    assert.equal(Number(call.body.get('expires_at')), cutoff / 1000);
  }
  assert.equal(quote.launch, true);
  assert.equal(quote.amount, 17900);
  assert.equal(quote.currency, 'USD');
});

test('the date changes the extras, never the price; a payment page opened at the old price is honoured', async () => {
  const { item } = await import('../functions/api/checkout.js');
  for (const b of build.tiers) for (const [cur, key] of [['MYR', 'rm'], ['USD', 'usd']]) {
    const [january, february] = [cutoff - 1000, cutoff].map((at) => item(b.id, cur, at));
    assert.deepEqual([january.amount, january.launch, february.amount, february.launch], [b[key] * 100, true, b[key] * 100, false], b.id);
    // Opened before 2 January 2027 at the old price, paid after it: the buyer's email shows what was paid and keeps the extras.
    const old = oldPrices[b.id][key];
    const mail = orderMail({ created: Date.parse('2027-01-02T09:00:00+08:00') / 1000, customer_email: 'buyer@example.com', metadata: { kind: 'build', item: b.id, launch: 'true' }, currency: cur.toLowerCase(), amount_subtotal: old * 100, amount_total: old * 100 }, new Date('2027-01-03T08:00:00+08:00'));
    for (const body of [mail.text, mail.html]) {
      assert.ok(body.includes(money(old, key === 'rm' ? 'RM' : 'USD')), b.id + ' old amount');
      assert.ok(!body.includes(money(b[key], key === 'rm' ? 'RM' : 'USD')), b.id + ' not the new amount');
      assert.match(body, /6 months of free high speed cloud hosting/);
      if (b.free) assert.ok(body.includes(b.free), b.id + ' free months');
    }
  }
});

test('the email about a bigger plan says that it renews, and nothing about a launch price', () => {
  for (const bill of ['month', 'year']) for (const at of [cutoff - 1000, cutoff]) {
    const m = orderMail({ created: at / 1000, customer_email: 'buyer@example.com', metadata: { kind: 'upgrade', item: 'plus', built: 'us', bill }, currency: 'myr', amount_subtotal: 39900, amount_total: 39900 }, new Date(at));
    for (const body of [m.text, m.html]) {
      assert.match(body, /renews automatically every/);
      assert.doesNotMatch(body, /launch price|earlier, lower price/i);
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
    const read = new Set();
    for (const bill of ['month', 'year']) {
      const yearly = bill === 'year', per = yearly ? ' a year' : ' a month';
      box.querySelector('[data-pk-bill] [data-b=' + bill + ']').click();
      for (const [id, gift] of Object.entries(gifts)) {
        box.querySelector('[data-pick-set="build"] [data-id="' + id + '"]').click();
        for (const plan of box.querySelectorAll('[data-pick-set="care"] button:not([data-i="-1"]):not(.off)')) {
          plan.click();
          read.add(plan.dataset.id);
          const live = box.querySelector('[data-sum="list"]').textContent.includes('Launch offer:');
          const text = box.querySelector('[data-sum="terms"]').textContent;
          const price = plan.querySelector('span[data-rm]').textContent + per;
          const label = id + ', ' + plan.dataset.id + ', ' + bill + ': ' + text;
          equal(plan.getAttribute('aria-pressed'), 'true', 'plan chosen, ' + label);
          equal(plan.querySelector('[data-unit]').textContent, per.trim(), 'unit, ' + label);
          equal(/free months? (is|are) XpertRank/.test(text), live && !!gift, 'free months, ' + label);
          if (live) equal(text.includes(gift), true, 'free plan, ' + label);
          equal(text.includes(plan.dataset.name + (gift && live ? ' is charged at ' : ' is a subscription that starts after launch. It is charged at ')
            + price + '. It renews ' + bill + 'ly until you cancel.'), true, 'price, ' + label);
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
  equal(before !== expected, pass || scenario === 'price', 'only these fixtures start at a different price'); // otherwise only the offer extras differ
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

async function exerciseOffer({ way, end, tiers, months, answer, pass }) {
  const find = (s) => document.querySelector(s);
  const equal = (a, b, label) => { if (a !== b) throw new Error(label + ': ' + a + ' instead of ' + b); };
  if (way === 'contact') {
    const chat = find('#chatpanel');
    chat.innerHTML = answer;
    const hints = [...document.querySelectorAll('input[data-hint]')];
    for (const [key, cur, mark] of [['hint', 'rm', 'RM'], ['hintUsd', 'usd', 'US$']]) {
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
    // packages.js did not load: the offer still leaves at midnight, and the whole page follows one currency.
    const show = (cur, later) => {
      const price = (tier, times = 1) => (cur === 'RM' ? 'RM' : 'US$') + (tier[cur.toLowerCase()] * times).toLocaleString('en-US');
      tiers.forEach((tier, i) => {
        const card = document.querySelectorAll('[data-pk] .pkcard')[i];
        equal(card.querySelector('.pkprice span').textContent, price(tier), tier.id + ' card');
        if (tier.kw) equal(card.querySelector('.pkyear .m span').textContent, price(tier, months), tier.id + ' a year');
        equal(find('#planpicker [data-id="' + tier.id + '"] span[data-rm]').textContent.startsWith(cur === 'RM' ? 'RM' : 'US$'), true, tier.id + ' in the plan box');
      });
      equal([...document.querySelectorAll('.lede span[data-rm]')].map(el => el.textContent).join(' '), ['landing', 'starter', 'basic'].map(id => price(tiers.find(t => t.id === id))).join(' '), 'introduction');
      for (const el of document.querySelectorAll('.pktprice span, .pktrial [data-pay-price]')) equal(el.textContent, cur === 'RM' ? pass.rm : pass.usd, 'pass');
      equal(!!find('.pkgift'), !later, 'gifts');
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
      return (cur === 'RM' ? 'RM' : 'US$') + (tier[cur.toLowerCase()] * (annual ? months : 1)).toLocaleString('en-US');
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
    equal(!!find('.pkgift'), live, 'gift');
    equal(/free months? (?:is|are) XpertRank/.test(sum('terms').textContent), live, 'terms');
    equal(sum('list').textContent.includes('Launch offer:'), live, 'summary');
    const main = find('main').cloneNode(true);
    main.querySelectorAll('[hidden], script, style').forEach(el => el.remove());
    equal(/launch offer|31 January 2027|6 months (?:of )?free/i.test(main.textContent), live, 'offer words');
    equal(/launch price|1 Feb(?:ruary)? 2027/i.test(main.textContent), false, 'one price for everybody');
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
    let respond;
    window.fetch = () => new Promise(resolve => { respond = resolve; });
    const quote = { json: async () => ({ ok: true, currency: 'USD', prices: { USD: business.usd * 100, MYR: business.rm * 100 }, amount: business.usd * 100, launch: true, url: '#checkout' }) };
    pay.click();
    respond(quote);
    await new Promise(resolve => setTimeout(resolve, 0));
    equal(location.hash, '', 'the buyer confirms the other terms first');
    equal(pay.previousElementSibling.textContent.includes('Press Pay again'), true, 'message');
    check(true, 'USD', 'year');
    window.dispatchEvent(new Event('pageshow'));
    both(true);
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
  const scripts = options.way === 'plain' ? [] : [...(fast ? ['ui'] : []), 'packages', 'pay'].map(name => readFileSync(new URL('../public/js/' + name + '.js', import.meta.url), 'utf8'));
  const body = html.match(/<body\b[^>]*>[\s\S]*?(?=<\/body>)/i)[0].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const currency = html.match(/<script\b[^>]*data-currency[^>]*>([\s\S]*?)<\/script>/i)[1];
  const exercise = options.way ? exerciseOffer : exerciseCheckout;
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

test('built landing card, MYR Offer and checkout agree across the February switch', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'seoxpert-feb-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const f = fixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: cutoff - 7200000 });
  for (const [at, rm, usd] of [[cutoff - 7200000, 799, 179], [cutoff + 1000, 799, 179]]) {
    t.mock.timers.setTime(at);
    // Build the real Astro route at the same time as the checkout handler, in an isolated output directory.
    execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { mock } from 'node:test';
      mock.timers.enable({ apis: ['Date'], now: Number(process.argv[1]) });
      const { build } = await import('astro');
      await build({ outDir: process.argv[2], publicDir: process.argv[3], logLevel: 'error' });
    `, String(at), dir, join(dir, 'empty-public')], { stdio: 'pipe' });
    const html = readFileSync(join(dir, 'packages/index.html'), 'utf8');
    if (at < cutoff) await t.test('February contact choices and a saved January chat answer', browserOptions, () => {
      const { faqs } = JSON.parse(readFileSync(join(dir, 'chat.json'), 'utf8'));
      const answer = faqs.find(f => f.q === 'Do your web design packages include SEO?').a;
      checkInChrome(dir, readFileSync(join(dir, 'contact/index.html'), 'utf8'), cutoff, {
        way: 'contact', answer, tiers: [...build.tiers, ...care.tiers],
      });
    });
    // Every ready chat answer (also on the questions page) passes the chat's own check.
    const { faqs: ready } = JSON.parse(readFileSync(join(dir, 'chat.json'), 'utf8'));
    const { checkReply } = await import('../src/lib/chat-ai.js');
    for (const cur of ['rm', 'usd']) for (const { q, a } of ready) {
      const text = a.replace(/<span[^>]*data-rm="([^"]*)"[^>]*data-usd="([^"]*)"[^>]*>[^<]*<\/span>/g, (_, rm, usd) => cur === 'rm' ? rm : usd).replace(/<[^>]+>/g, '');
      assert.deepEqual(checkReply(text, new Date(at)).filter((problem) => !/pages in total/.test(problem)), [], q); // FAQ answers may give the website pages alone
    }
    const termsPage = readFileSync(join(dir, 'terms/index.html'), 'utf8');
    assert.ok(termsPage.includes(rankRenewed), 'the terms keep the sentence for people who started before');
    assert.ok(termsPage.includes(rankContinue), 'the terms say what is paid after the free months');
    // One price for everybody since 2 January 2027: these words and amounts are on no page, in no answer and not in the AI ranking file.
    const gone = Object.entries(oldPrices).flatMap(([id, old]) => { const t = [...build.tiers, ...care.tiers].find((x) => x.id === id); return [[t.name, old.rm, 'RM'], [t.name, old.usd, 'USD']]; });
    for (const file of globSync('**/*.{html,txt,json}', { cwd: dir }).filter((name) => !/^(?:picker-test\.html$|chrome\b)/.test(name))) { // not this test's own files
      const raw = readFileSync(join(dir, file), 'utf8'), text = raw.replace(/<[^>]+>/g, '');
      assert.doesNotMatch(raw, /launch prices?\b|first (?:10|ten) (?:XpertRank )?clients|from 1 Feb|prices? (?:go(?:es)? up|rises?|run until)|class="(?:pkwas|pkn|pklater)"|data-(?:rm|usd)(?:-y)?-n=/i, file);
      for (const [name, was, cur] of gone) for (const join of [': ', ' ', ' is ', ' costs ']) assert.ok(!text.includes(name + join + money(was, cur) + ' ') && !text.includes(name + join + money(was, cur) + '.'), file + ': old price of ' + name);
    }
    for (const way of at < cutoff ? ['open', 'plain', 'timer', 'pageshow', 'visibilitychange', 'fast'] : ['open']) {
      await t.test('February prices on ' + way, browserOptions, () => {
        checkInChrome(dir, html, ['open', 'fast'].includes(way) ? cutoff : at, {
          way, end: cutoff, tiers: [...build.tiers, ...care.tiers], months: yearly.pay, pass: { rm: money(trial.rm, 'RM'), usd: money(trial.usd, 'USD') },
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
      // A price that changed while the page was open is shown before anybody pays.
      await t.test(cur + ' price changed on the server', browserOptions, () => {
        const prices = { MYR: quote.prices.MYR + 10000, USD: quote.prices.USD + 10000 };
        checkInChrome(dir, html, at, { cur, launch: serverLaunch, scenario: 'price', quote: { ...quote, prices, amount: prices[quote.currency] } });
      });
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
