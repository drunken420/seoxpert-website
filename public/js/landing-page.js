/* /landing-page-design/ only (2026-12-25). Plain script, no modules; it loads on no other page.
   It sends nothing anywhere: it switches to the after-offer prices and words once the launch offer has ended, shows the slim order bar on phones, moves the chat button aside while the order card passes it,
   and turns the phone picture a little toward the pointer. The page reads and works in full without it. */
(function () {
  var d = document, root = d.documentElement;
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 0. After the launch offer's last day (Malaysia time), show the prices and words built for "after the offer", also when the site
        was not rebuilt on 1 February: the same way as the order step (data-offer-ends, packages.js). A page that stays open looks again
        at that very moment, when the browser brings it back (pageshow) and when its tab is shown again. The timer never waits longer than an
        hour: browsers cannot hold a wait of more than 24 days, and a computer that slept would come late. */
  var main = d.getElementById('main'), ends = main && main.getAttribute('data-offer-ends');
  if (ends) {
    var over = new Date(ends + 'T00:00:00+08:00').getTime() + 864e5, timer;
    var offerCheck = function () {
      clearTimeout(timer);
      var left = over - Date.now();
      if (left > 0) { timer = setTimeout(offerCheck, Math.min(left, 36e5)); return; }
      [].forEach.call(d.querySelectorAll('[data-la-on]'), function (el) { el.hidden = true; });
      [].forEach.call(d.querySelectorAll('[data-la-off]'), function (el) { el.hidden = false; });
    };
    offerCheck();
    addEventListener('pageshow', offerCheck);
    d.addEventListener('visibilitychange', offerCheck);
  }

  /* 1. Phones and tablets: the slim order bar shows once the order card has gone up out of view,
        and steps aside again when the footer arrives. */
  var bar = d.getElementById('la-bar'), card = d.getElementById('order'), foot = d.querySelector('footer.foot');
  if (bar && card) {
    var queued = false;
    var check = function () {
      queued = false;
      if (getComputedStyle(bar).display === 'none') return;
      var on = card.getBoundingClientRect().bottom < 0 && (!foot || foot.getBoundingClientRect().top > innerHeight - 40);
      bar.classList.toggle('on', on);
    };
    var ask = function () { if (!queued) { queued = true; requestAnimationFrame(check); } };
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    ask();
    /* The page keeps room at the bottom for the bar (scroll-padding-bottom in landing-page.css), so a control reached with the
       Tab key always ends up above the bar, never behind it. The room is the bar's own height, measured, so it also holds with enlarged text. */
    /* The bar also steps aside when its button cannot hold its own words (a very narrow screen, or text enlarged a lot). The order buttons in the page stay. */
    var room = function () {
      var btn = bar.querySelector('.btn');
      bar.classList.remove('la-nofit');
      var shown = getComputedStyle(bar).display !== 'none';
      if (shown && btn && (btn.scrollWidth > btn.clientWidth + 1 || bar.scrollWidth > bar.clientWidth + 1)) { bar.classList.add('la-nofit'); shown = false; }
      root.style.setProperty('--la-bar', shown ? Math.ceil(bar.offsetHeight + (parseFloat(getComputedStyle(bar).bottom) || 0) + 12) + 'px' : '0px');
    };
    addEventListener('resize', room);
    /* a change of text size moves no window edge, but it changes the page's height: measure again then too */
    if ('ResizeObserver' in window) new ResizeObserver(room).observe(root);
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(room);
    room();
  }

  /* 1b. Computers: while the order card rides up into place it passes the chat button (bottom right) on screens narrower
        than about 1400px. The price card stays; the chat button fades out for that stretch (never while the chat is open). */
  var fab = d.querySelector('.chatfab'), wide = window.matchMedia ? matchMedia('(min-width: 1000px)') : null;
  if (card && fab) {
    var dodge = function () {
      if (wide && !wide.matches) { fab.classList.remove('la-away'); return; }
      var c = card.getBoundingClientRect(), f = fab.getBoundingClientRect();
      var hit = f.width > 0 && c.left < f.right + 8 && c.right > f.left - 8 && c.top < f.bottom + 8 && c.bottom > f.top - 8;
      fab.classList.toggle('la-away', hit && fab.getAttribute('aria-expanded') !== 'true');
    };
    addEventListener('scroll', dodge, { passive: true });
    addEventListener('resize', dodge);
    requestAnimationFrame(dodge);
    /* a slow browser can deliver the scroll news late; a light look four times a second keeps the two apart anyway */
    setInterval(function () { if (!d.hidden && (!wide || wide.matches)) dodge(); }, 250);
  }

  /* 2. The product on its stand: it rests when it is off screen, and on a computer it turns a little toward the pointer. */
  var stage = d.querySelector('.la-stage'), tilt = d.querySelector('.la-tilt'), hero = d.querySelector('.la-hero');
  if (stage && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { es.forEach(function (e) { stage.classList.toggle('la-off', !e.isIntersecting); }); }).observe(stage);
  }
  if (stage && tilt && hero && !calm && window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var bx = 5, by = -15, tx = bx, ty = by, cx = bx, cy = by, run = false;
    var step = function () {
      cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
      tilt.style.setProperty('--rx', cx.toFixed(2) + 'deg');
      tilt.style.setProperty('--ry', cy.toFixed(2) + 'deg');
      if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.02 && !d.hidden && !stage.classList.contains('la-off')) requestAnimationFrame(step); else run = false;
    };
    var go = function () { if (!run) { run = true; requestAnimationFrame(step); } };
    hero.addEventListener('pointermove', function (e) {
      var r = stage.getBoundingClientRect();
      var px = Math.max(-1.6, Math.min(1.6, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
      var py = Math.max(-1.2, Math.min(1.2, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
      ty = by + px * 7; tx = bx - py * 5; go();
    }, { passive: true });
    hero.addEventListener('pointerleave', function () { tx = bx; ty = by; go(); });
  }
})();
