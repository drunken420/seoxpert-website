// Pay buttons (Suhen 2026-11-16, Stripe). The browser sends the item, shown currency and billing interval.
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
  var savedMessage = 'Code saved. Choose the Trial or an XpertRank plan below to use it.';
  var storageKey = 'sx-checkout-code';
  var disclosures = new Map();
  var savedCode = '';
  var codeBusy = false;
  var checkoutBusy = false;

  function eligible(item) { return /^(trial|basic|plus|pro|elite)$/.test(item); }

  function payment(el) {
    var cur = window.__sxCur; if (!cur) try { cur = localStorage.getItem('sx-cur'); } catch (x) {}
    return { item: el.dataset.pay, bill: el.dataset.bill || 'month', cur: cur === 'USD' ? 'USD' : 'RM' };
  }

  function post(path, body) {
    return fetch(path, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }).then(function (r) { return r.json(); });
  }

  function saveCode(code) {
    savedCode = code;
    try {
      if (code) sessionStorage.setItem(storageKey, code);
      else sessionStorage.removeItem(storageKey);
    } catch (x) {}
  }

  async function redeem(box, code, selection) {
    if (codeBusy || checkoutBusy) return;
    codeBusy = true;
    box.submit.setAttribute('aria-disabled', 'true');
    disclosures.forEach(function (other) { other.message.textContent = ''; });
    // Keep the verified code in memory too, so it still works when storage is blocked.
    saveCode('');
    var leaving = false;
    try {
      var result = await post('/api/code', Object.assign({ code: code }, selection));
      if (result && result.ok && result.go) {
        box.message.textContent = 'Code accepted. Taking you there…';
        location.assign(result.go);
        leaving = true;
      } else if (result && result.ok && result.pick) {
        saveCode(code.trim().toUpperCase());
        box.message.textContent = savedMessage;
      } else {
        box.message.textContent = unavailable;
      }
    } catch (x) {
      box.message.textContent = unavailable;
    } finally {
      if (!leaving) {
        codeBusy = false;
        box.submit.removeAttribute('aria-disabled');
      }
    }
  }

  function addCodeBox(pay, placement) {
    var id = 'pkcode-' + placement;
    var root = document.createElement('div');
    root.className = 'pkcode payon-only';
    root.innerHTML = '<button type="button" class="pkcode-link" aria-expanded="false" aria-controls="' + id + '">Have a code?</button>' +
      '<form id="' + id + '" class="pkcode-form" hidden>' +
      '<label for="' + id + '-input">Your code</label>' +
      '<div class="pkcode-row"><input id="' + id + '-input" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="' + id + '-message">' +
      '<button class="pkcode-submit" type="submit">Use code</button></div>' +
      '<p class="pkcode-message" id="' + id + '-message" aria-live="polite"></p></form>';
    pay.after(root);

    var toggle = root.firstElementChild, form = root.lastElementChild;
    var input = form.querySelector('input'), submit = form.querySelector('button'), message = form.querySelector('p');
    function show(open) {
      form.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    }
    var box = { root: root, input: input, submit: submit, message: message, show: show };
    disclosures.set(pay, box);

    toggle.addEventListener('click', function () {
      var open = form.hidden;
      show(open);
      if (open) {
        if (savedCode) {
          input.value = savedCode;
          message.textContent = savedMessage;
        }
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
      if (!eligible(currentPay.dataset.pay)) return;
      var selection = payment(currentPay);
      // The Trial box can start redemption before the buyer has chosen an item.
      if (selection.item === 'trial') {
        var bill = document.querySelector('[data-pk-bill] [aria-pressed="true"]');
        selection.bill = bill ? bill.dataset.b : selection.bill;
        delete selection.item;
      }
      redeem(box, input.value, selection);
    });
  }

  if (/^\/packages\/?$/.test(location.pathname)) {
    try { savedCode = sessionStorage.getItem(storageKey) || ''; } catch (x) {}
    var pickerPay = document.querySelector('#planpicker [data-sum="pay"]');
    if (pickerPay) addCodeBox(pickerPay, 'picker');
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
    if (codeBusy || checkoutBusy || el.getAttribute('aria-busy') === 'true') return;
    var selection = payment(el);
    var box = disclosures.get(el);
    if (savedCode && box && eligible(selection.item)) {
      box.input.value = savedCode;
      box.show(true);
      redeem(box, savedCode, selection);
      return;
    }

    checkoutBusy = true;
    var label = el.innerHTML;
    el.setAttribute('aria-busy', 'true'); el.classList.add('busy'); el.textContent = 'Opening secure payment…';
    function fallback() { el.removeAttribute('aria-busy'); el.classList.remove('busy'); el.innerHTML = label; checkoutBusy = false; location.href = el.getAttribute('href') || '/contact/'; }
    post('/api/checkout', selection)
      .then(function (d) { if (d && d.ok && d.url) location.href = d.url; else fallback(); })
      .catch(fallback);
  });

  // Back from Checkout can restore the page as it was. Leave a fresh code box and usable pay buttons.
  addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    codeBusy = false;
    disclosures.forEach(function (box) {
      box.input.value = savedCode;
      box.message.textContent = '';
      box.submit.removeAttribute('aria-disabled');
      box.show(false);
    });
    if (checkoutBusy) location.reload();
  });
})();
