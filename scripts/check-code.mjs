import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { onRequestPost as checkout } from '../functions/api/checkout.js';
import { build, offer } from '../src/data/packages.ts';

const origin = 'https://example.pages.dev';
const stripe = 'https://stripe.example/v1';
const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_example';
const unavailable = { ok: false, message: 'This code is unavailable. Ask SEOXpert for a new code.' };
const pick = { status: 200, body: { ok: true, pick: true } };
const rejected = { status: 200, body: unavailable };
const freeSession = { url: checkoutUrl, amount_total: 0, total_details: { amount_discount: 2500 } };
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

function fixture(t, reply = () => Response.json({ data: [promo('vip')] }), session = () => Response.json(freeSession)) {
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
  t.after(() => {
    for (const call of calls.filter(({ url }) => new URL(url).pathname.endsWith('/checkout/sessions'))) {
      assert.ok([...call.body.keys()].every((key) => key.split('[')[0] !== 'payment_method_types'),
        'Stripe must select the eligible payment methods');
    }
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
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), pick);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'basic' }), rejected);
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

for (const [pkg, input, item, cur, bill] of [
  ['basic', { item: 'elite', cur: 'USD', bill: 'year' }, 'basic', 'USD', 'month'], // a free code never starts a yearly plan (Mythos L2)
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
  test('Stripe lookup ' + name + ' matches the selection-dependent reply and never logs code text', async (t) => {
    const f = fixture(t, reply);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), pick);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'basic' }), rejected);
    assert.equal(f.calls.length, 2);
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
    assert.deepEqual(await f.redeem({ code: 'AHSAN14' }), pick);
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'trial' }), rejected);
    assert.equal(f.calls.length, 4);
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


test('FREE-ABC passes the agreed format and an absent promotion asks for a package', async (t) => {
  const f = fixture(t, () => Response.json({ data: [] }));
  assert.deepEqual(await f.redeem({ code: 'free-abc' }), pick);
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


test('exact coupon field ignores metadata, unknown shapes and conflicting legacy fields', async (t) => {
  const promotions = [
    promo('basic', { promotion: { coupon: 'other' }, metadata: { pkg: 'basic', note: pkgCoupon('basic') } }),
    promo('basic', { promotion: { coupon: 'other' }, coupon: pkgCoupon('basic') }),
    promo('basic', { promotion: { coupon: { other: pkgCoupon('basic') } } }),
    promo('basic', { promotion: { source: { coupon: pkgCoupon('basic') } } }),
  ];
  const f = fixture(t, () => Response.json({ data: [promotions.shift()] }));
  for (let n = 0; n < 4; n++) {
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'basic' }), rejected);
  }
  assert.equal(f.calls.length, 4);
});

test('successful Checkout must show a zero total and a positive numeric discount', async (t) => {
  const sessions = [
    { url: checkoutUrl },
    { ...freeSession, total_details: { amount_discount: 0 } },
    { ...freeSession, total_details: { amount_discount: '2500' } },
    { ...freeSession, amount_total: 1 },
  ];
  const f = fixture(t, () => Response.json({ data: [promo('basic')] }), () => Response.json(sessions.shift()));
  for (let n = 0; n < 4; n++) {
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'basic' }), rejected);
  }
  assert.equal(f.calls.length, 8);
  assert.equal(f.calls.filter(({ url }) => url.pathname.endsWith('/checkout/sessions')).length, 4);
  assert.deepEqual(f.logs, Array(4).fill('code: rejected: not free promo_example'));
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

test('Checkout URL must be absolute HTTPS on the exact Stripe host', async (t) => {
  const urls = ['/c/pay/example', checkoutUrl.replace('https:', 'http:'), checkoutUrl.replace('.com', '.com.example'),
    checkoutUrl.replace('.com', '.com:8443'), checkoutUrl.replace('checkout.stripe.com', 'user@checkout.stripe.com'),
    'https://pay.stripe.com/c/pay/example', 'blob:' + checkoutUrl];
  const f = fixture(t, () => Response.json({ data: [promo('basic')] }), () => Response.json({ ...freeSession, url: urls.shift() }));
  for (let n = 0; n < 7; n++) {
    assert.deepEqual(await f.redeem({ code: 'AHSAN14', item: 'basic' }), rejected);
  }
  assert.equal(f.calls.length, 14);
});

test('any coupon must match exactly and applies only to the Trial and four XpertRank tiers', async (t) => {
  let actualCoupon = pkgCoupon('basic');
  const f = fixture(t, () => Response.json({ data: [promo('any', {
    promotion: { coupon: actualCoupon }, metadata: { pkg: 'any', note: pkgCoupon('any') },
  })] }));
  assert.deepEqual(await f.redeem({ code: 'ANYONE', item: 'basic' }), rejected);
  assert.equal(f.calls.length, 1);
  actualCoupon = pkgCoupon('any');
  for (const item of ['trial', 'basic', 'plus', 'pro', 'elite']) {
    assert.equal((await f.redeem({ code: 'ANYONE', item })).body.go, checkoutUrl);
    assert.equal(f.calls.at(-1).body.get('metadata[item]'), item);
  }
  for (const item of ['growth', 'fs_plus', 'vip', 1]) {
    assert.deepEqual(await f.redeem({ code: 'ANYONE', item }), rejected);
  }
  assert.equal(f.calls.length, 15);
});

test('unrouted codes ask for a package alike and all post-selection failures get the same reply', async (t) => {
  const f = fixture(t, ({ url }) => {
    const code = url.searchParams.get('code');
    if (code === 'ANYONE') return Response.json({ data: [promo('any')] });
    if (code === 'CLOSED') return Response.json({ data: [promo('basic', { active: false })] });
    if (code === 'CANNOT') return Response.json({ data: [promo('basic')] });
    return Response.json({ data: [] });
  }, () => Response.json({ url: checkoutUrl, amount_total: 2500, total_details: { amount_discount: 0 } }));
  for (const code of ['ANYONE', 'ABSENT', 'CLOSED', 'CANNOT']) {
    assert.deepEqual(await f.redeem({ code }), pick);
  }
  const failures = [];
  for (const code of ['ABSENT', 'CLOSED', 'CANNOT']) failures.push(await f.redeem({ code, item: 'basic' }));
  assert.deepEqual(failures, [rejected, rejected, rejected]);
  assert.equal(f.calls.filter(({ url }) => url.pathname.endsWith('/promotion_codes')).length, 7);
});

const payScript = readFileSync(new URL('../public/js/pay.js', import.meta.url), 'utf8');
const pickMessage = 'Now pick a package below. Your code will be used.';

function browser({ hash = '', oldCode = '', respond = () => pick.body } = {}) {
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
    document: page, window, sessionStorage, location, history, URLSearchParams, AbortController,
    MutationObserver: class { observe() {} },
    addEventListener: events.addEventListener, requestAnimationFrame: (fn) => fn(),
    fetch: async (path, options) => {
      calls.push({ path, body: JSON.parse(options.body), signal: options.signal });
      const result = path === '/api/code' ? await respond() : { ok: true, url: checkoutUrl };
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
  const b = browser({ oldCode: 'OLD-CODE', respond: () => pick.body });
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

test('page entry omits item, Trial picks trial, and the picker submits its current tier', async () => {
  const b = browser({ respond: () => b.calls.length === 1 ? pick.body : unavailable });
  const general = b.box(b.anchor);
  general.input.value = 'EXAMPLE-ABC';
  general.form.emit('submit');
  await b.flush();
  assert.deepEqual(b.calls[0].body, { code: 'EXAMPLE-ABC', bill: 'month', cur: 'RM' });
  assert.equal(general.message.textContent, pickMessage);
  b.pay(b.trial);
  await b.flush();
  assert.deepEqual(b.calls[1].body, { code: 'EXAMPLE-ABC', item: 'trial', bill: 'month', cur: 'RM' });
  assert.equal(b.box(b.trial).message.textContent, unavailable.message);
  const picker = b.box(b.picker);
  b.picker.dataset.pay = 'elite';
  picker.input.value = 'EXAMPLE-ABC';
  picker.form.emit('submit');
  await b.flush();
  assert.deepEqual(b.calls[2].body, { code: 'EXAMPLE-ABC', item: 'elite', bill: 'year', cur: 'RM' });
  const trial = b.box(b.trial);
  trial.input.value = 'EXAMPLE-NEW';
  trial.form.emit('submit');
  await b.flush();
  assert.equal(b.calls[3].body.item, 'trial');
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

test('a code checkout is monthly and closes after 31 minutes (Mythos L1, L2)', async (t) => {
  const f = fixture(t, () => Response.json({ data: [promo('basic')] }));
  const before = Math.floor(Date.now() / 1000);
  assert.deepEqual(await f.redeem({ code: 'AHSAN14', bill: 'year' }), { status: 200, body: { ok: true, go: checkoutUrl } });
  const body = f.calls[1].body;
  assert.equal(body.get('line_items[0][price_data][recurring][interval]'), 'month');
  assert.equal(body.get('metadata[bill]'), 'month');
  const expires = Number(body.get('expires_at'));
  assert.ok(expires >= before + 31 * 60 && expires <= before + 31 * 60 + 5, 'expires_at about 31 minutes ahead');
});

test('paid build Checkout uses the catalog price on both sides of the cutoff', async (t) => {
  const cutoff = Date.parse(offer.ends);
  t.mock.timers.enable({ apis: ['Date'], now: cutoff - 1 });
  const f = fixture(t);
  for (const offset of [-1, 0]) {
    t.mock.timers.setTime(cutoff + offset);
    for (const tier of build.tiers) {
      for (const [cur, key] of [['RM', 'rm'], ['USD', 'usd']]) {
        const body = await f.checkout({ item: tier.id, cur, amount: 1 });
        const expected = tier[offset < 0 ? key : key + 'New'];
        assert.equal(body.get('line_items[0][price_data][unit_amount]'), String(expected * 100));
        assert.equal(body.get('line_items[0][price_data][currency]'), cur === 'USD' ? 'usd' : 'myr');
      }
    }
  }
});

test('paid checkout has no expiry and keeps yearly billing', async (t) => {
  const f = fixture(t);
  const body = await f.checkout({ item: 'basic', bill: 'year' });
  assert.equal(body.has('expires_at'), false);
  assert.equal(body.get('line_items[0][price_data][recurring][interval]'), 'year');
});
