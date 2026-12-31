// Packages: RM or USD switch, Build / XpertRank switch and the "build your plan" picker.
// The page is complete without this file: every price is already in the HTML in RM.
(function () {
  var all = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  // RM or USD: picked by the visitor's country (or their own choice) in the inline script at the end of Base.astro (window.sxCur)
  var cur = window.sxCur ? window.sxCur.get() : 'RM';
  if (cur !== 'USD') cur = 'RM';
  window.sxPk = true; // from here on this file writes the prices on the cards and in the plan picker (Base.astro leaves them alone)
  var key = function () { return cur === 'USD' ? 'usd' : 'rm'; };
  var bill = 'month'; // XpertRank: pay monthly, or yearly with 2 months free

  // Build / XpertRank switch (cards)
  all('[data-pk]').forEach(function (pk) {
    var kind = pk.querySelector('[data-pk-kind]'); if (!kind) return;
    var sets = all('.pkset', pk), btns = all('button', kind);
    function show(k) {
      btns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.k === k)); });
      sets.forEach(function (s) {
        s.hidden = s.dataset.set !== k;
        if (!s.hidden) s.dispatchEvent(new Event('packagegroupopen'));
      });
    }
    kind.hidden = false; pk.classList.add('switched');
    btns.forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.k); }); });
    show(['#xpertrank', '#rebuild-tools'].includes(location.hash) ? 'care' : 'build');
    pk.showKind = show;
  });

  // Plan picker
  var box = document.getElementById('planpicker'), sel = { build: 1, care: 1 };
  // Is the SEO plan the visitor's own choice? This is the only place that remembers it: true after a click on a plan (or on "No SEO plan"), or when
  // the address names one. While it is false the plan is the website's usual one, worked out from the website alone (usualCare), and planState()
  // leaves it out of the address. While it is true, switching websites no longer changes the plan, except for the size rule.
  var ownCare = false;
  var quotedLaunch, renderedLaunch;
  function pickerPrice(button) { return button.querySelector('span[data-rm]'); }
  function refreshPickerPrices() {
    var live = quotedLaunch;
    if (live === undefined) {
      var ends = box.dataset.offerEnds;
      live = !!ends && Date.now() < new Date(ends + 'T00:00:00+08:00').getTime() + 864e5;
    }
    if (live === renderedLaunch) return;
    renderedLaunch = live;
    all('.pkpick button[data-rm-n]', box).forEach(function (button) {
      var launchPrice = live && (!button.dataset.kw || !!box.dataset.offerRank);
      var label = pickerPrice(button);
      ['rm', 'usd', 'rm-y', 'usd-y'].forEach(function (attr) {
        var value = button.getAttribute('data-' + attr + (launchPrice ? '' : '-n'));
        if (value) label.setAttribute('data-' + attr, value);
      });
      label.textContent = label.getAttribute('data-' + key() + (bill === 'year' && button.dataset.kw ? '-y' : ''));
      button.querySelector('.pkn').hidden = !launchPrice;
    });
  }
  // The biggest care plan a website size can take: the same position, and the biggest website (Growth) takes every plan.
  function capFor(i) {
    var build = box.querySelector('[data-pick-set="build"] button[data-i="' + i + '"]');
    return { starter: 0, landing: 0, business: 1, growth: 3 }[build && build.dataset.id];
  }
  function sum(k) { return box.querySelector('[data-sum="' + k + '"]'); }
  function chosen(set) { return box.querySelector('[data-pick-set="' + set + '"] button[data-i="' + sel[set] + '"]'); }
  function isLanding() { return chosen('build').dataset.id === 'landing'; }
  // The landing page starts with "No SEO plan", Starter with Basic, Business and Growth with Plus (decided 2026-12-25).
  function usualCare() { return isLanding() ? -1 : Math.min(1, capFor(sel.build)); }
  function chooseBuild(index) { sel.build = index; if (!ownCare) sel.care = usualCare(); }
  function chooseCare(index) { ownCare = true; sel.care = index; }
  function plain(h) { return h.replace(/<[^>]+>/g, ''); }
  function draw() {
    if (!box) return;
    refreshPickerPrices();
    /* a care plan can be as big as the website, not bigger: Starter takes Basic, Business takes Basic or Plus, Growth takes any (Pro or Elite too) */
    var cap = capFor(sel.build);
    if (sel.care > cap) sel.care = cap;
    all('[data-pick-set="care"] button', box).forEach(function (b) { var off = +b.dataset.i > cap; b.classList.toggle('off', off); b.setAttribute('aria-disabled', String(off)); if (off) b.setAttribute('tabindex', '-1'); else b.removeAttribute('tabindex'); var n = b.querySelector('em'); if (n) n.hidden = !off; });
    ['build', 'care'].forEach(function (set) { all('[data-pick-set="' + set + '"] button', box).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.i === sel[set])); }); });
    var b = chosen('build'), c = sel.care < 0 ? null : chosen('care'), k = key();
    var yr = bill === 'year', per = yr ? 'a year' : 'a month';
    var bp = pickerPrice(b).dataset[k], cp = c ? pickerPrice(c).dataset[yr ? k + 'Y' : k] : '';
    sum('bn').textContent = b.dataset.name; sum('bp').innerHTML = bp;
    var live = renderedLaunch, lt = sum('later');
    if (lt) { lt.hidden = !live; if (live) lt.innerHTML = 'Launch prices until ' + box.dataset.offerText + '.' + (c && box.dataset.offerRank ? ' ' + box.dataset.offerRank : '') + ' From 1 February 2027: ' + b.dataset[k + 'N'] + (c && box.dataset.offerRank && c.dataset[(yr ? k + 'YN' : k + 'N')] ? ' and ' + c.dataset[(yr ? k + 'YN' : k + 'N')] + ' ' + per : '') + '.'; }
    sum('cn').innerHTML = c ? c.dataset.name + (c.dataset.kw ? '<em class="pksumkw">' + c.dataset.kw + ' target keywords</em>' : '') : 'No SEO plan'; /* keywords = the main difference (Suhen 2026-11-16) */ sum('cp').innerHTML = c ? cp + ' <small>' + per + '</small>' : (cur === 'USD' ? 'US$0' : 'RM0');
    var rows = (live ? ['<b>Launch offer:</b> ' + (b.dataset.free || box.dataset.hosting)] : []).concat(JSON.parse(b.dataset.rows)).concat(c ? JSON.parse(c.dataset.rows) : []).concat(b.dataset.id === 'landing' ? [] : JSON.parse(box.dataset.all)).concat(c ? ['Monthly Google + AI visibility report'] : []).concat(c && yr ? ['<b>Paid yearly:</b> 2 months free'] : []);
    // How it is paid (Suhen 2026-11-20: "its a subscription not a one time payment"): the website once, XpertRank renews until cancelled.
    var tm = sum('terms');
    if (tm) {
      // A build with free launch-offer months ("option A", Suhen 2026-11-20): the free months come first, and the subscription only
      // starts if the client chooses to continue, so say that plainly instead of "a subscription that starts after launch".
      // The free months are always the plan named with the package (packages.ts), also when a bigger plan is chosen for after them (2026-12-29).
      var optIn = c && live && b.dataset.free;
      var gift = optIn && b.dataset.free.match(/^(\d+) months? of (XpertRank \w+)/), one = gift && gift[1] === '1';
      // XpertRank costs what it costs on the day the client continues or starts (dashboard lib/prices.js, Suhen 2026-11-20). While the launch
      // price runs, both prices stand here: free months and builds often end after the launch prices do (2026-12-30).
      var np = c && live && box.dataset.offerRank && c.dataset[yr ? k + 'YN' : k + 'N'];
      var cost = !c ? '' : np ? ' the price of that day: ' + cp + ' ' + per + ' until ' + box.dataset.offerText + ', and ' + np + ' ' + per + ' from 1 February 2027' : ' ' + cp + ' ' + per;
      var renews = '. It renews ' + (yr ? 'yearly' : 'monthly') + ' until you cancel.' + (np ? ' ' + box.dataset.offerRenew : ''); // what a launch price renews at (W-449, 2026-12-31)
      var subLine = !c ? '' : optIn
        ? (gift ? 'Your ' + gift[1] + ' free month' + (one ? ' is ' : 's are ') + gift[2] : 'Your free launch-offer months of XpertRank come first') + '. If you choose to continue after ' + (one ? 'it' : 'them') + ', <b>' + c.dataset.name + '</b> is charged at' + cost + renews + (box.dataset.offerRemind ? ' ' + box.dataset.offerRemind : '')
        : '<b>' + c.dataset.name + ' is a subscription</b>' + ' that starts after launch. It is charged at' + cost + renews + ' ' + tm.dataset.cancel;
      var apart = isLanding() ? ' ' + JSON.parse(tm.dataset.apart)[c ? 2 : live ? 0 : 1] : ''; // the landing page: what its price leaves out (2026-12-31)
      tm.innerHTML = '<b>Website:</b> ' + tm.dataset.build + apart + (c ? ' ' + subLine : '');
    }
    // The money-back promise is about XpertRank, so the summary shows it only with an XpertRank plan (decided 2026-12-25). This is the only place that decides it.
    var seal = document.getElementById('promise');
    if (seal) { seal.hidden = !c; if (!c) seal.classList.remove('glow'); }
    sum('list').innerHTML = rows.map(function (r) { return '<li>' + r + '</li>'; }).join('');
    var msg = 'Hello SEOXpert, I would like this plan: ' + b.dataset.name + ' website (' + bp + ')' + (c ? ' with ' + c.dataset.name + ' (' + cp + ' ' + per + (yr ? ', paid yearly' : '') + ').' : ', no SEO plan.');
    // Pay and start (only when online payments are switched on, site.payments in src/config.ts; Suhen 2026-11-16).
    // A new website is paid in full before we start; its XpertRank plan starts after launch, through a link we send.
    var pay = sum('pay');
    if (pay) {
      pay.dataset.pay = b.dataset.id;
      // The payment page's back arrow brings back what goes along here. The plan goes along only when the visitor chose it (ownCare).
      if (ownCare) pay.dataset.care = c ? c.dataset.id : 'none'; else delete pay.dataset.care;
      pay.dataset.launch = String(live);
      pay.dataset.bill = bill;
      pay.previousElementSibling.textContent = '';
      pay.innerHTML = 'Pay <span data-pay-price>' + bp + '</span> and start';
    }
    var a = sum('send');
    if (box.dataset.wa) { a.href = 'https://wa.me/' + box.dataset.wa + '?text=' + encodeURIComponent(msg); a.textContent = 'Talk to us'; }
    else if (box.dataset.mail) { a.href = 'mailto:' + box.dataset.mail + '?subject=' + encodeURIComponent('My SEOXpert plan') + '&body=' + encodeURIComponent(msg); a.textContent = 'Talk to us'; }
  }
  if (box) {
    box.addEventListener('checkoutpricechange', function (event) {
      var quote = event.detail;
      quotedLaunch = quote.launch;
      refreshPickerPrices();
      var label = pickerPrice(chosen('build'));
      label.dataset.rm = quote.MYR;
      label.dataset.usd = quote.USD;
      label.textContent = label.dataset[key()];
      draw();
    });
    box.hidden = false;
    var sec = box.closest('[data-planbody]') || box.closest('section'); if (sec) sec.hidden = false;
    box.addEventListener('click', function (e) { var b = e.target.closest('.pkpick button'); if (!b || b.classList.contains('off')) return; (b.parentNode.getAttribute('data-pick-set') === 'build' ? chooseBuild : chooseCare)(+b.dataset.i); draw(); keep(); });
  }
  // The visitor's choice is kept in the page address (the ?plan= form), so coming Back, or opening the page again, shows the same
  // order: /packages/?plan=build:landing,care:none,bill:year#plan. Parts: build:landing or build:0 to 2, care:none or care:0 to 3,
  // bill:year. Nothing is saved in the browser's storage. Only a plan the visitor chose is written (ownCare); without a care part the plan
  // is still the website's usual one, and it is worked out again.
  function planState() {
    var parts = ['build:' + (isLanding() ? 'landing' : sel.build)];
    if (ownCare) parts.push('care:' + (sel.care < 0 ? 'none' : sel.care));
    if (bill === 'year') parts.push('bill:year');
    return parts.join(',');
  }
  function keep() {
    if (!box || !history.replaceState) return;
    var other = new URLSearchParams(location.search); other.delete('plan');
    var rest = other.toString();
    try { history.replaceState(history.state, '', location.pathname + '?plan=' + planState() + (rest ? '&' + rest : '') + location.hash); } catch (e) {}
    shownPlan = addressPlan();
  }
  function buildIndex(name) { return name === 'landing' ? Number(box.querySelector('[data-pick-set="build"] [data-id="landing"]').dataset.i) : Number(name); }
  function growBuild() { if (sel.care > capFor(sel.build)) sel.build = Math.min(sel.care, 2); }
  // "Choose ..." buttons on the cards fill in the picker
  function pick(value) {
    var choice = /^(?:build:(landing|[0-2])|care:([0-3]))$/.exec(value);
    if (!box || !choice) return false;
    if (choice[1]) chooseBuild(buildIndex(choice[1]));
    else { chooseCare(Number(choice[2])); growBuild(); }
    draw();
    return true;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-pick]'); if (!a || !box) return;
    if (pick(a.dataset.pick)) { keep(); e.preventDefault(); box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
  });

  // Currency
  var curBtns = all('[data-pk-cur] button');
  function setCur(c, save) {
    cur = c; window.__sxCur = c; // pay.js pays in the currency on screen
    curBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.c === c)); });
    all('span[data-rm][data-usd]').forEach(function (el) { el.textContent = el.getAttribute('data-' + key() + (bill === 'year' && el.hasAttribute('data-rm-y') ? '-y' : '')); });
    all('[data-unit]').forEach(function (el) { el.textContent = bill === 'year' ? 'a year' : 'a month'; });
    draw();
    linkPlans();
    if (save && window.sxCur) window.sxCur.set(c, true); // remembered, and the footer switch and other prices follow
  }
  // The XpertForesight plan buttons (FsPlans.astro). Their addresses come ready from src/data/tool-shop.ts, each with its own plan.
  // The sign-up page remembers the billing and the currency it is given, so they go along only when the visitor chose them here:
  // the billing after a press on the monthly / yearly switch, the currency when it was not just their country that decided it.
  // Base.astro knows the chosen currency (sxCur.chosen, asked each time the links are written): the saved choice, so one that
  // another tab or a later page changed or removed counts here at once, or a press here that the browser could not save.
  var planLinks = all('.fscards a[href*="?plan="]'), billChosen = false;
  function linkPlans() {
    var chosenCur = window.sxCur && window.sxCur.chosen ? window.sxCur.chosen() : ''; // a page from before this change has no chosen
    planLinks.forEach(function (a) {
      var u = new URL(a.href);
      u.searchParams.delete('bill'); u.searchParams.delete('cur');
      if (billChosen) u.searchParams.set('bill', bill);
      if (chosenCur === cur) u.searchParams.set('cur', cur);
      a.href = u.href;
    });
  }
  if (planLinks.length) {
    // Runs after the switch itself, and also when the visitor presses the currency that is already on.
    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-cur-switch] button,[data-pk-cur] button')) linkPlans();
    });
    // Another tab changed or removed the saved choice, or the browser shows this page again as it was left (going back):
    // Base.astro has already switched the shown currency to the chosen one, and the links follow here.
    if (window.sxCur && window.sxCur.onSaved) window.sxCur.onSaved(linkPlans); // a page from before this change has no onSaved
  }
  if (window.sxCur) window.sxCur.on(function (c) { if (c !== cur) setCur(c, false); }); // the footer switch
  all('[data-pk-curbar]').forEach(function (el) { el.hidden = false; });
  // Pay monthly or yearly (XpertRank)
  var billBtns = all('[data-pk-bill] button');
  all('[data-pk-bill]').forEach(function (el) { el.hidden = false; });
  function showBill() { billBtns.forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.b === bill)); }); document.documentElement.classList.toggle('pk-yearly', bill === 'year'); }
  billBtns.forEach(function (b) { b.addEventListener('click', function () { bill = b.dataset.b; billChosen = true; showBill(); setCur(cur); keep(); }); });
  curBtns.forEach(function (b) { b.addEventListener('click', function () { setCur(b.dataset.c, true); }); });

  // The one place that reads the choice from the page address. It runs when the page loads, when the browser brings the page back as it
  // was left (pageshow), and on Back or Forward between two addresses of this same page (popstate). It puts the picker back to its normal
  // start, applies the address, and only then draws the summary and the pay button, together.
  // Two forms: a plan alone (?plan=care:0 to care:3), or a website (?plan=build:0 to build:2, build:landing) with an optional care part and an optional
  // bill part after it, as keep() and the payment page's back arrow write it: build:0,care:2,bill:year. Anything else is ignored.
  var shownPlan; // the ?plan= the picker shows now
  function addressPlan() { var plans = new URLSearchParams(location.search).getAll('plan'); return plans.length === 1 ? plans[0] : ''; }
  function showAddress(event) {
    var plan = addressPlan(), changed = plan !== shownPlan;
    // A link to a part of this page (#plan) also sends popstate. The choice in the address is the same then, so nothing is touched.
    if (event && !changed) { if (event.persisted) setCur(cur, false); return; }
    shownPlan = plan;
    if (box) { ownCare = false; chooseBuild(1); bill = 'month'; }
    var asked = /^(?:care:([0-3])|build:(landing|[0-2])(?:,care:(none|[0-3]))?(?:,bill:(month|year))?)$/.exec(plan);
    if (asked && box) {
      if (asked[1]) { chooseCare(Number(asked[1])); growBuild(); } // a plan alone takes a website big enough for it
      else {
        chooseBuild(buildIndex(asked[2]));
        if (asked[3]) chooseCare(asked[3] === 'none' ? -1 : Number(asked[3])); // the website stays, and draw() caps the plan to it
        if (asked[4]) bill = asked[4];
      }
    }
    showBill();
    setCur(cur, false);
    if (plan === 'build:3' && !event) { // an old bookmark
      var explanation = document.getElementById('rebuild-tools');
      if (explanation) {
        explanation.closest('[data-pk]').showKind('care');
        location.replace('#rebuild-tools');
      }
    }
  }
  // Base.astro moves every price label to the later values together. Redraw the
  // selected term and replace the Pay label so an earlier pending quote is ignored.
  document.addEventListener('offerend', function () {
    quotedLaunch = false;
    setCur(cur, false);
  });
  document.addEventListener('offerback', function () {
    quotedLaunch = true;
    setCur(cur, false);
  });
  showAddress();
  addEventListener('pageshow', function (e) { if (e.persisted) showAddress(e); });
  addEventListener('popstate', showAddress);

  // Links that land in the right place (Suhen 2026-11-15): /packages/#xpertrank opens the XpertRank cards and scrolls to them,
  // and the "Backed by our money-back promise" chip shows the promise inside the plan summary. That summary is sticky on
  // computers, so the browser's own jump went past it: we scroll it into the middle of the screen and make it glow.
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  var pkc = document.querySelector('[data-pk]');
  if (location.hash === '#xpertrank' && pkc) setTimeout(function () { pkc.scrollIntoView({ behavior: 'auto', block: 'start' }); }, 60);
  // Links to this same page ("See the plans" = /packages/#xpertrank, "Compare the packages" = /packages/) used to do nothing
  // or jump to the top, because the browser does not reload a page for its own address (Suhen 2026-11-16). Open the right
  // set of cards and scroll to them instead.
  if (pkc) all('a[href]').forEach(function (a) {
    var u; try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
    if (u.origin !== location.origin || u.pathname !== location.pathname || (u.hash && u.hash !== '#xpertrank') || pkc.contains(a)) return;
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var care = u.hash === '#xpertrank';
      if (pkc.showKind) pkc.showKind(care ? 'care' : 'build');
      if (history.replaceState) history.replaceState(null, '', care ? '#xpertrank' : location.pathname + location.search);
      pkc.scrollIntoView({ behavior: reduce, block: 'start' });
    });
  });
  function showTerms() {
    var pm = document.getElementById('money-back'); if (!pm) return false;
    pm.scrollIntoView({ behavior: reduce, block: 'center' });
    pm.classList.remove('glow'); void pm.offsetWidth; pm.classList.add('glow');
    return true;
  }
  all('a[href="#promise"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var pm = document.getElementById('promise'); if (!pm) return;
      e.preventDefault();
      // With "No SEO plan" the summary has no promise to show: open the XpertRank cards at the same promise and its terms. The order stays as it is.
      if (pm.hidden) { pkc.showKind('care'); showTerms(); return; }
      var r = pm.getBoundingClientRect(), head = (document.querySelector('header') || { offsetHeight: 70 }).offsetHeight;
      if (r.top < head + 8 || r.bottom > innerHeight - 8) {
        var sum = pm.closest('.pksum'), sticky = sum && getComputedStyle(sum).position === 'sticky';
        // a sticky summary is taller than the screen and only shows its end at the bottom of the picker, so scroll there; otherwise centre the promise itself
        if (sticky) scrollTo({ top: scrollY + box.getBoundingClientRect().bottom - innerHeight + 32, behavior: reduce }); else pm.scrollIntoView({ behavior: reduce, block: 'center' });
      }
      pm.classList.remove('glow'); void pm.offsetWidth; pm.classList.add('glow');
    });
  });
  // The "Money-back promise included" chip on every XpertRank card goes to the promise under the cards (Suhen 2026-11-15)
  all('a[href="#money-back"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!showTerms()) return;
      e.preventDefault();
      if (history.replaceState) history.replaceState(null, '', '#money-back');
    });
  });
})();

// On phones, the package tabs and the XpertForesight dots follow the card in view.
(function () {
  var phone = window.matchMedia('(max-width:700px)');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.pkcards').forEach(function (row) {
    var cards = [].slice.call(row.querySelectorAll('.pkcard'));
    var prev = row.previousElementSibling, next = row.nextElementSibling;
    var tabs = prev && prev.hasAttribute('data-pk-tabs') ? [].slice.call(prev.querySelectorAll('button')) : [];
    var dots = next && next.classList.contains('pkswipe') ? [].slice.call(next.querySelectorAll('i')) : [];
    if (!cards.length || (!tabs.length && !dots.length)) return;
    var links = tabs.length ? cards.map(function (card) { return card.querySelectorAll('a[href]'); }) : [];
    var active = Math.max(0, cards.indexOf(row.querySelector('.pkcard.hot')));
    var timer;

    function select(index) {
      active = index;
      tabs.forEach(function (tab, i) {
        tab.setAttribute('aria-pressed', String(i === active));
        tab.tabIndex = i === active ? 0 : -1;
      });
      // Keep the other plans readable, while Tab and Shift+Tab stay with the selected plan.
      links.forEach(function (items, i) {
        items.forEach(function (link) {
          if (!phone.matches || i === active) link.removeAttribute('tabindex');
          else link.tabIndex = -1;
        });
      });
      dots.forEach(function (dot, i) { dot.classList.toggle('on', i === active); });
    }

    function settle() {
      clearTimeout(timer);
      if (!phone.matches || row.scrollWidth <= row.clientWidth) return;
      var center = row.getBoundingClientRect().left + row.clientWidth / 2;
      var best = 0, distance = Infinity;
      cards.forEach(function (card, i) {
        var rect = card.getBoundingClientRect();
        var delta = Math.abs(rect.left + rect.width / 2 - center);
        if (delta < distance) { best = i; distance = delta; }
      });
      select(best);
    }

    function show(index, smooth) {
      clearTimeout(timer);
      select(index);
      var inset = parseFloat(getComputedStyle(row).paddingLeft);
      var left = cards[index].getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft - inset;
      row.scrollTo({ left: left, behavior: smooth && !calm.matches ? 'smooth' : 'auto' });
    }

    // Safari versions without scrollend get a fresh check after the last snap frame.
    row.addEventListener('scrollend', settle);
    row.addEventListener('scroll', function () {
      clearTimeout(timer);
      timer = setTimeout(settle, 160);
    }, { passive: true });
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function (event) { show(i, event.detail > 0); });
      tab.addEventListener('keydown', function (event) {
        var firstLink = links[active][0];
        if (event.key === 'Tab' && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey && firstLink) {
          event.preventDefault();
          show(active, false);
          firstLink.focus();
          return;
        }
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        var index = i + (event.key === 'ArrowRight' ? 1 : -1);
        if (index < 0 || index >= tabs.length) return;
        event.preventDefault();
        show(index, false);
        tabs[index].focus({ preventScroll: true });
      });
    });

    function syncLayout() {
      clearTimeout(timer);
      if (tabs.length) prev.hidden = !phone.matches;
      if (!phone.matches) { select(active); return; }
      var focused = cards.findIndex(function (card) { return card.contains(document.activeElement); });
      show(focused < 0 ? active : focused, false);
      settle();
    }
    var group = row.closest('.pkset');
    if (group) group.addEventListener('packagegroupopen', syncLayout);
    if (phone.addEventListener) phone.addEventListener('change', syncLayout);
    else phone.addListener(syncLayout);
    syncLayout();
  });
})();

// On phones, the comparison links need room below both sticky headers.
(function () {
  var table = document.querySelector('.cmpduo');
  if (!table) return;
  var head = table.querySelector('thead');
  var siteHead = document.querySelector('.site-head');
  var phone = window.matchMedia('(max-width:700px)');
  function measure() {
    if (phone.matches) table.style.setProperty('--cmp-head-h', head.getBoundingClientRect().height + 'px');
  }
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(head);
  measure();
  table.addEventListener('focusin', function (event) {
    var link = event.target.closest('a');
    if (!link || !phone.matches) return;
    // A link can already be inside the viewport but behind a sticky header.
    requestAnimationFrame(function () {
      if (document.activeElement !== link) return;
      var edge = Math.max(siteHead.getBoundingClientRect().bottom, head.getBoundingClientRect().bottom);
      if (link.getBoundingClientRect().top < edge) {
        link.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' });
      }
    });
  });
})();
