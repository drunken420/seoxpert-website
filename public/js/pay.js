// Pay buttons send the item and shown currency. The SEO plan and monthly or yearly choice are sent only for the return address and never affect the charge.
// Checkout works out the price, and the Packages code box sends codes to a separate, server-validated route.
(function () {
  if (document.querySelector('.payon-only')) {
    var on = null; try { on = sessionStorage.getItem('sx-payon'); } catch (x) {}
    if (on === '1') document.documentElement.classList.add('payon');
    if (on === null) fetch('/api/checkout', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (d) { var yes = !!(d && d.on); if (yes) document.documentElement.classList.add('payon'); try { sessionStorage.setItem('sx-payon', yes ? '1' : '0'); } catch (x) {} })
      .catch(function () {});
  }

  var unavailable = 'This code is unavailable. Ask SEOXpert for a new code.';
  var tryAgain = 'We could not check your code. Please try again.';
  var disclosures = new Map();
  var codeRequest;
  var checkoutBusy = false;
  var currencyVersion = 0;
  if (window.sxCur) window.sxCur.on(function () { currencyVersion++; });

  function eligible(item) { return item === 'trial'; }

  function payment(el) {
    var cur = window.__sxCur; if (!cur) try { cur = localStorage.getItem('sx-cur'); } catch (x) {}
    return { item: el.dataset.pay, care: el.dataset.care, bill: el.dataset.bill || 'month', cur: cur === 'USD' ? 'USD' : 'RM' };
  }

  function post(path, body, signal) {
    return fetch(path, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: signal,
    }).then(function (r) { return r.json(); });
  }

  function clearCode() {
    if (codeRequest) codeRequest.abort();
    codeRequest = null;
    disclosures.forEach(function (box) {
      box.input.value = '';
      box.message.textContent = '';
      box.submit.removeAttribute('aria-disabled');
      box.show(false);
    });
  }

  async function redeem(box, code, selection) {
    if (codeRequest || checkoutBusy) return;
    var request = new AbortController();
    codeRequest = request;
    box.submit.setAttribute('aria-disabled', 'true');
    disclosures.forEach(function (other) {
      other.message.textContent = '';
    });
    var leaving = false;
    try {
      var result = await post('/api/code', Object.assign({ code: code }, selection), request.signal);
      if (codeRequest !== request) return;
      if (result && result.ok && result.go) {
        box.message.textContent = 'Code accepted. Taking you there…';
        location.assign(result.go);
        leaving = true;
      } else {
        box.message.textContent = result && result.retry ? tryAgain : unavailable;
      }
    } catch (x) {
      if (codeRequest === request) {
        box.message.textContent = tryAgain;
      }
    } finally {
      if (!leaving && codeRequest === request) {
        codeRequest = null;
        box.submit.removeAttribute('aria-disabled');
      }
    }
  }

  function addCodeBox(anchor, placement) {
    var general = placement === 'page';
    var id = 'pkcode-' + placement;
    var root = document.createElement('div');
    root.className = 'pkcode payon-only';
    root.innerHTML = '<button type="button" class="pkcode-link" aria-expanded="false" aria-controls="' + id + '">Have a code?</button>' +
      '<form id="' + id + '" class="pkcode-form" hidden>' +
      '<label for="' + id + '-input">Your code</label>' +
      '<div class="pkcode-row"><input id="' + id + '-input" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="' + id + '-message">' +
      '<button class="pkcode-submit" type="submit">Use code</button></div>' +
      '<p class="pkcode-message" id="' + id + '-message" aria-live="polite"></p>' +
      '<p class="pkcode-message pkcode-help">Codes for XpertInsight plans work on the <a href="https://insight.seoxpert.my/join/">XpertInsight sign-up page</a>.</p></form>';
    if (general) anchor.before(root);
    else anchor.after(root);

    var toggle = root.firstElementChild, form = root.lastElementChild;
    var input = form.querySelector('input'), submit = form.querySelector('button'), message = form.querySelector('p');
    function show(open) {
      form.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    }
    var box = { root: root, input: input, submit: submit, message: message, show: show };
    disclosures.set(anchor, box);

    toggle.addEventListener('click', function () {
      var open = form.hidden;
      show(open);
      if (open) {
        input.focus();
      }
    });
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        show(false);
        toggle.focus();
      }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var currentPay = root.previousElementSibling;
      if (!general && !eligible(currentPay.dataset.pay)) return;
      var selection = payment(general ? anchor : currentPay);
      if (general) {
        var bill = document.querySelector('[data-pk-bill] [aria-pressed="true"]');
        selection.bill = bill ? bill.dataset.b : selection.bill;
      }
      redeem(box, input.value, selection);
    });
    return box;
  }

  if (/^\/packages\/?$/.test(location.pathname)) {
    var packages = document.querySelector('#prices [data-pk]');
    if (packages) {
      var entry = addCodeBox(packages, 'page');
      function readCodeFragment() {
        var code = new URLSearchParams(location.hash.slice(1)).get('code');
        if (code === null) return;
        history.replaceState(history.state, '', location.pathname + location.search);
        clearCode();
        entry.input.value = code;
        entry.root.classList.remove('payon-only');
        entry.show(true);
        requestAnimationFrame(function () { entry.root.scrollIntoView({ block: 'center' }); });
      }
      readCodeFragment();
      addEventListener('hashchange', readCodeFragment);
    }
    var trialButtons = Array.from(document.querySelectorAll('.pkset .pktrial [data-pay="trial"]'));
    var mountedTrial;
    function mountTrial() {
      var pay = trialButtons.find(function (button) { return !button.closest('.pkset').hidden; });
      if (!pay || pay === mountedTrial) return;
      if (mountedTrial) {
        var box = disclosures.get(mountedTrial);
        pay.after(box.root);
        disclosures.delete(mountedTrial);
        disclosures.set(pay, box);
      } else {
        addCodeBox(pay, 'trial');
      }
      mountedTrial = pay;
    }
    // The package tabs show copies of the Trial. Move a single disclosure so it keeps its state.
    mountTrial();
    var tabs = new MutationObserver(mountTrial);
    trialButtons.forEach(function (button) {
      tabs.observe(button.closest('.pkset'), { attributes: true, attributeFilter: ['hidden'] });
    });
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-pay]');
    if (!el || !el.dataset.pay) return;
    e.preventDefault();
    if (codeRequest || checkoutBusy || el.getAttribute('aria-busy') === 'true') return;
    var selection = payment(el);
    var requestedCurrencyVersion = currencyVersion;
    checkoutBusy = true;
    var price = el.querySelector('[data-pay-price]');
    var shown = price && price.textContent.trim();
    var currency = selection.cur === 'USD' ? 'USD' : 'MYR';
    function money(amount, currency) {
      return (currency === 'USD' ? 'US$' : 'RM') + (amount / 100).toLocaleString('en-US');
    }
    el.setAttribute('aria-busy', 'true'); el.classList.add('busy');
    function release() {
      el.removeAttribute('aria-busy');
      el.classList.remove('busy');
      checkoutBusy = false;
    }
    function stillSelected() {
      var current = payment(el);
      return current.item === selection.item && current.cur === selection.cur && currencyVersion === requestedCurrencyVersion &&
        el.querySelector('[data-pay-price]') === price;
    }
    function fallback() {
      var current = stillSelected();
      release();
      if (current) location.href = el.getAttribute('href') || '/contact/';
    }
    post('/api/checkout', selection)
      .then(function (d) {
        if (!stillSelected()) { release(); return; }
        if (!d || !d.ok || !d.url || d.currency !== currency || !d.prices ||
            !Number.isSafeInteger(d.prices.MYR) || !Number.isSafeInteger(d.prices.USD) ||
            d.amount !== d.prices[currency] || typeof d.launch !== 'boolean' || !price) { fallback(); return; }
        var prices = { MYR: money(d.prices.MYR, 'MYR'), USD: money(d.prices.USD, 'USD') };
        var priceChanged = shown !== prices[currency];
        var benefitsChanged = selection.item !== 'trial' && el.dataset.launch !== String(d.launch);
        if (selection.item === 'trial') {
          el.closest('.pktrial').querySelectorAll('.pktprice span[data-rm], [data-pay-price]').forEach(function (label) {
            label.dataset.rm = prices.MYR;
            label.dataset.usd = prices.USD;
            label.textContent = prices[currency];
          });
        } else {
          el.dispatchEvent(new CustomEvent('checkoutpricechange', { bubbles: true, detail: { MYR: prices.MYR, USD: prices.USD, launch: d.launch } }));
        }
        if (!priceChanged && !benefitsChanged) { location.href = d.url; return; }
        el.previousElementSibling.textContent = (priceChanged ? 'The price has changed to ' + prices.MYR + ' (' + prices.USD + ').' : 'The launch benefits have changed.') + ' Press Pay again to continue.';
        release();
      })
      .catch(fallback);
  });

  // Back from Checkout can restore the page as it was. Leave a fresh code box and usable pay buttons.
  addEventListener('pagehide', clearCode);
  addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    clearCode();
    if (checkoutBusy) location.reload();
  });
})();
