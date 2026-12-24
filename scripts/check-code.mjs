import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { orderMail } from '../functions/api/order-mail.js';
import { build } from '../src/data/packages.ts';
import { runInNewContext } from 'node:vm';
import { createCheckout, item as checkoutItem, onRequestPost as checkout } from '../functions/api/checkout.js';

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
    calls, logs, env,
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
  const body = await f.checkout({ item: 'landing' });
  assert.equal(attempts, 2);
  assert.equal(body.has('line_items[0][price_data][product]'), false);
  assert.ok(body.get('line_items[0][price_data][product_data][name]'));
  assert.equal(body.get('line_items[0][price_data][unit_amount]'), String(checkoutItem('landing', 'RM').amount));
  // Builds keep the Dashboard currency setting; only the pass turns Adaptive Pricing off.
  for (const call of f.calls) assert.equal(call.body.has('adaptive_pricing[enabled]'), false);
});

for (const cur of ['RM', 'USD']) {
  test('full-price fixed pass and fulfilment metadata in ' + cur, async (t) => {
    const f = fixture(t);
    const body = await f.checkout({ item: 'trial', cur });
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
    f.env.STRIPE_SECRET_KEY = 'sk_live_example';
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
  for (const item of [['trial'], ['landing'], null, { id: 'starter' }, 'unknown']) {
    const request = new Request(origin + '/api/checkout', { method: 'POST', body: JSON.stringify({ item }) });
    assert.equal((await checkout({ request, env: f.env })).status, 400);
  }
  assert.equal(f.calls.length, 0);
});

const cutoff = Date.parse('2027-02-01T00:00:00+08:00');
const amountField = 'line_items[0][price_data][unit_amount]';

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
    equal(box.querySelector('[data-sum="terms"]').textContent.includes('free launch-offer months'), launch, 'billing terms');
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
