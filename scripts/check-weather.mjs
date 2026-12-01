// Browser checks for XpertLab. The caller supplies the built site and a DevTools session.
export async function checkWeather({ send, base, evalInPage, openPage }) {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  const boot = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${observeWeather})()` });
  try {
    await openPage(base + '/demos/');
    const failures = await evalInPage(`(${exerciseWeather})()`);
    for (const failure of failures) console.log('FAIL /demos/: ' + failure);
    return failures.length;
  } finally {
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: boot.result.identifier });
  }
}

function observeWeather() {
  const ctx = CanvasRenderingContext2D.prototype;
  const isWeather = surface => surface.canvas.matches('canvas.wx');
  const stats = window.weatherTest = { time: 0, draws: [], piles: 0, headerReads: 0, peak: 0 };
  const schedule = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => schedule(time => {
    stats.time = time;
    callback(time);
  });
  const clear = ctx.clearRect;
  ctx.clearRect = function (...args) {
    if (isWeather(this)) stats.draws.push(stats.time);
    return clear.apply(this, args);
  };
  const close = ctx.closePath;
  ctx.closePath = function () {
    if (isWeather(this) && document.querySelector('[data-demo="weather"]').dataset.sky === 'snow') stats.piles++;
    return close.call(this);
  };
  const stroke = ctx.stroke;
  ctx.stroke = function () {
    if (isWeather(this) && Math.abs(this.lineWidth - 1.6) < 0.01) {
      const alpha = this.strokeStyle.match(/^rgba\(255,\s*255,\s*255,\s*([.\d]+)\)$/)?.[1];
      stats.peak = Math.max(stats.peak, Number(alpha || 0));
    }
    return stroke.call(this);
  };
  const geometry = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () {
    if (this.matches('.site-head')) stats.headerReads++;
    return geometry.call(this);
  };
}

async function exerciseWeather() {
  const problems = [], stats = window.weatherTest;
  const find = selector => document.querySelector(selector);
  const pick = name => find('[data-wx="' + name + '"]').click();
  const whole = find('[data-whole="1"]');
  const stage = find('[data-demo="weather"]');
  const canvas = find('canvas.wx');
  const ctx = canvas.getContext('2d');
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const until = async (condition, timeout) => {
    const limit = performance.now() + timeout;
    while (!condition() && performance.now() < limit) await wait(35);
    return condition();
  };
  const view = node => node.scrollIntoView({ block: 'center', behavior: 'instant' });

  view(stage);
  if (!await until(() => stage.dataset.sky === 'snow', 2500)) problems.push('automatic weather did not start');
  whole.click();
  await wait(200);
  stats.draws.length = 0;
  stats.headerReads = 0;
  await wait(300);
  if (stats.draws.length < 4 || new Set(stats.draws).size !== stats.draws.length || stats.headerReads > 1) {
    problems.push('weather must draw once per frame and reuse the sticky header position');
  }

  const off = find('.wxoff');
  off.focus();
  off.click();
  if (document.activeElement !== whole) problems.push('Turn off must return focus to Whole page');

  whole.click();
  view(stage);
  stats.piles = 0;
  if (!await until(() => stats.piles > 0, 5000)) problems.push('snow fixture did not accumulate');
  window.scrollTo({ top: 0, behavior: 'instant' });
  await wait(100);
  pick('clear');
  stats.draws.length = 0;
  await wait(160);
  view(stage);
  await wait(160);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  if (stats.draws.length || pixels.some((value, i) => i % 4 === 3 && value)) problems.push('Clear must stop drawing and discard off-screen snow');

  find('[data-whole="0"]').click();
  view(stage);
  pick('storm');
  const site = find('.wxsite');
  if (site.getAnimations({ subtree: true }).some(animation => animation instanceof CSSTransition)) {
    problems.push('storm text and surfaces must change in the same paint');
  }
  if (!await until(() => stats.peak >= 0.7, 4500)) {
    problems.push('storm lightning fixture did not reach its peak');
  } else {
    const box = canvas.getBoundingClientRect(), scale = canvas.width / box.width;
    for (const el of site.querySelectorAll('strong, p, .wxbtn, .xp, .wxcards b, .wxcards small')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const pixels = ctx.getImageData((r.left - box.left + 1) * scale, (r.top - box.top + 1) * scale,
        (r.width - 2) * scale, (r.height - 2) * scale).data;
      if (pixels.some((value, i) => i % 4 === 3 && value)) {
        problems.push('lightning and rain must stay clear of storm text and buttons');
        break;
      }
    }
  }
  return problems;
}
