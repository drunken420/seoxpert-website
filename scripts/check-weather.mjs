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
  const stats = window.weatherTest = { time: 0, draws: [], piles: 0, headerReads: 0, layers: new Set(), bolts: 0, pulses: [], now: 0 };
  const schedule = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => schedule(time => {
    stats.time = time;
    callback(time + stats.now);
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
    if (isWeather(this) && this.canvas.classList.contains('storm')) {
      const width = Math.round(this.lineWidth * 100);
      if (width <= 120) stats.layers.add(width);
      if (this.strokeStyle === '#fbfbff' && width === 135) stats.bolts++;
    }
    return stroke.call(this);
  };
  const setStyle = CSSStyleDeclaration.prototype.setProperty;
  CSSStyleDeclaration.prototype.setProperty = function (name, value, priority) {
    if (name === '--wx-flash') stats.pulses.push([stats.time + stats.now, Number(value)]);
    return setStyle.call(this, name, value, priority);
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
  const glow = node => Number(node.style.getPropertyValue('--wx-flash')) || 0;
  const visibleRain = node => {
    const box = canvas.getBoundingClientRect(), scale = canvas.width / box.width;
    const r = node.getBoundingClientRect();
    const pixels = ctx.getImageData((r.left - box.left) * scale, (r.top - box.top) * scale, r.width * scale, r.height * scale).data;
    return pixels.some((value, i) => i % 4 === 3 && value);
  };
  const advance = async untilDone => {
    for (let i = 0; i < 260 && !untilDone(); i++) {
      stats.now += 33;
      await new Promise(requestAnimationFrame);
    }
    return untilDone();
  };
  await wait(180);
  if (stats.layers.size !== 3 || !visibleRain(site.querySelector('.wxhero p'))) problems.push('Storm must draw three rain layers over box content');
  const boxRest = getComputedStyle(site).backgroundImage;
  if (!await advance(() => glow(site) > 0.5) || getComputedStyle(site).backgroundImage === boxRest || !stats.bolts) {
    problems.push('Storm must light the box background and draw a bolt');
  }
  stats.pulses.length = 0;
  whole.click();
  window.scrollTo({ top: 0, behavior: 'instant' });
  await wait(100);
  if (glow(site) || glow(document.body)) problems.push('Changing scope must clear the previous lightning');
  if (!await until(() => visibleRain(find('h1')), 800)) problems.push('Whole-page Storm must reach the content');
  if (ctx.getImageData(0, 0, canvas.width, canvas.height).data.some((value, i) => i % 4 === 3 && value > 41)) {
    problems.push('Storm rain and splashes must stay within 16% opacity even where they overlap');
  }
  const hero = find('.phero'), pageRest = getComputedStyle(hero).backgroundImage;
  if (!await advance(() => glow(document.body) > 0.5) || getComputedStyle(hero).backgroundImage === pageRest) {
    problems.push('Lightning must illuminate the page background');
  }
  if (!await advance(() => stats.pulses.length > 3 && !glow(document.body))) {
    problems.push('Whole-page Storm must light the background and fade back to rest');
  } else {
    const pulses = stats.pulses.map(([, level]) => level);
    const peak = pulses.indexOf(Math.max(...pulses));
    const smaller = pulses.slice(peak + 1).some((level, i) => i > 0 && level > pulses[peak + i] + 0.07);
    if (!smaller) problems.push('Lightning must have a dip followed by a smaller pulse');
    const first = stats.pulses.find(([time, level]) => level > 0);
    if (stats.pulses.at(-1)[0] - first[0] > 550) problems.push('Storm lightning must fade in under 550 ms');
  }
  find('.dmpause').click();
  await wait(120);
  const pulseCount = stats.pulses.length;
  stats.draws.length = 0;
  await wait(200);
  if (glow(document.body) || stats.pulses.length !== pulseCount || stats.draws.length) problems.push('Paused Storm must stay still without flashes');
  off.click();
  if (glow(document.body) || glow(site)) problems.push('Turn off must remove all lightning');
  return problems;
}
