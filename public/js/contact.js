/* Contact form: sends to /api/contact (a Cloudflare Pages Function), shows a thank-you on success. */
(function () {
  var f = document.getElementById('cform'); if (!f) return;
  var st = f.querySelector('.cstatus'), btn = f.querySelector('button[type=submit]');
  // "What do you need?": a short line under the choices says what the picked one is. A choice can also be picked from
  // the cards above the form (data-need) or from a link such as /contact/?need=trial.
  var hint = document.getElementById('chint'), radios = [].slice.call(f.querySelectorAll('input[name=need]'));
  var sending = false;
  // What is typed while we send would be lost with the thank-you, so the boxes wait for the answer too.
  function lock(on) {
    sending = on; btn.disabled = on;
    radios.forEach(function (x) { x.disabled = on; });
    ['name', 'email', 'biz', 'site', 'message'].forEach(function (n) { if (f.elements[n]) f.elements[n].readOnly = on; });
  }
  function pick(v) { if (sending) return; radios.forEach(function (x) { if (x.value === v) x.checked = true; }); show(); }
  function show() { var c = radios.filter(function (x) { return x.checked; })[0]; if (hint && c) hint.textContent = c.getAttribute(window.sxCur && window.sxCur.get() === 'USD' && c.hasAttribute('data-hint-usd') ? 'data-hint-usd' : 'data-hint') || ''; }
  if (window.sxCur) { window.sxCur.on(show); show(); } // the hint follows the RM / USD choice (prices by country, Suhen 2026-11-16)
  radios.forEach(function (x) { x.addEventListener('change', show); });
  [].forEach.call(document.querySelectorAll('[data-need]'), function (a) { a.addEventListener('click', function () { pick(a.getAttribute('data-need')); }); });
  var want = (/[?&]need=([a-z]+)/.exec(location.search) || [])[1];
  if (want) pick({ website: 'Website design', both: 'Website and XpertRank', seo: 'XpertRank for our XpertForge website', trial: 'XpertInsight 14-day pass' }[want] || 'Not sure yet');
  function say(t, cls) { st.textContent = t; st.className = 'cstatus ' + (cls || ''); }
  function fail(t, html) { say(t, 'err'); if (html) st.innerHTML += html; st.scrollIntoView({ block: 'nearest' }); } // on a phone this line can stand below the screen
  // The other ways to reach us, as links. Fixed words only: nothing typed and nothing from the server is ever put in as HTML.
  var wa = document.body.dataset.wa, ways = ' <a href="mailto:contact@seoxpert.my">contact@seoxpert.my</a>' + (wa ? ' or <a href="https://wa.me/' + wa + '">WhatsApp us</a>' : '');
  // Spam check (Cloudflare Turnstile, 2026-11-19): its script loads only when the form comes near the screen (600px) or a
  // box in it is used, so the page itself stays fast. Sending waits until the check has given its token.
  var ts = f.querySelector('.cf-turnstile'), tsOn = false;
  function loadTs() {
    if (!ts || tsOn) return; tsOn = true;
    var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; s.async = true; s.defer = true; document.head.appendChild(s);
  }
  if (ts) {
    // the check box takes space only while it asks the visitor to click (data-before/after-interactive-callback in contact.astro)
    window.sxTsShow = function () { ts.classList.add('on'); };
    window.sxTsHide = function () { ts.classList.remove('on'); };
    f.addEventListener('focusin', loadTs);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es, o) { if (es.some(function (x) { return x.isIntersecting; })) { o.disconnect(); loadTs(); } }, { rootMargin: '600px 0px' }).observe(f);
    else loadTs();
  }
  function token() { var t = f.querySelector('[name="cf-turnstile-response"]'); return t ? t.value : ''; }
  // waits up to 30 seconds for the token (the check may ask the visitor to tick a box), then calls go(true) or go(false)
  function ready(go) {
    if (!ts || token()) return go(true);
    loadTs(); say('Checking you are a real person…');
    var tries = 0, tm = setInterval(function () { if (token()) { clearInterval(tm); go(true); } else if (++tries > 100) { clearInterval(tm); go(false); } }, 300);
  }
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sending) return;
    var bad = null;
    ['name', 'email', 'biz', 'message'].forEach(function (n) {
      var el = f.elements[n], ok = el.value.trim() && (n !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()));
      el.setAttribute('aria-invalid', ok ? 'false' : 'true'); if (!ok && !bad) bad = el;
    });
    if (bad) {
      var message = 'Please fill in your name, email, business name and message.';
      if (bad.name === 'email' && bad.value) message = 'Please check your email address.';
      if (bad.name === 'biz') message = 'Please enter your company or business name.';
      say(message, 'err'); bad.focus(); return;
    }
    lock(true);
    ready(function (ok) {
      lock(false);
      if (ok) send();
      else fail('The spam check did not finish. Please complete it above the Send button, then press Send again.');
    });
  });
  // The same for every try from this page: the server uses it to leave out a second copy when our answer got lost. It can't always
  // (after 24 hours, or while an older version of the server still answers), so the words below never promise it.
  var tryId = window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'form-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  function send() {
    say('Sending…');
    var data = new FormData(f), why = ''; data.append('try', tryId);
    lock(true);
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 35000); // no answer: the visitor can press Send again
    fetch(f.action, { method: 'POST', body: data, headers: { Accept: 'application/json' }, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.ok) { why = j.error || ''; throw new Error(why || 'fail'); } return j; }); })
      .then(function (result) {
        clearTimeout(tm);
        var name = f.elements.name.value.trim().split(' ')[0];
        var copy = result.copy === true ? ' We have also sent a copy to your email.' : '';
        var d = document.createElement('div'); d.className = 'cdone'; d.tabIndex = -1;
        d.setAttribute('role', 'status'); d.setAttribute('aria-live', 'polite');
        d.setAttribute('aria-labelledby', 'cf-thanks'); d.setAttribute('aria-describedby', 'cf-result');
        f.appendChild(d); f.classList.add('sent');
        d.innerHTML = '<i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></i><b id="cf-thanks">Thanks, ' + name.replace(/[<>&"]/g, '') + '!</b><p id="cf-result">Your message is on its way to us.' + copy + '</p>';
        d.focus({ preventScroll: true }); f.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (window.gtag) gtag('event', 'generate_lead', { method: 'contact_form' });
      })
      .catch(function () { clearTimeout(tm); lock(false); if (window.turnstile && ts) try { window.turnstile.reset(ts); } catch (x) {}
        if (why === 'too_long') fail('Your message is longer than 3,000 characters. Please shorten it and press Send again.');
        else if (why && why !== 'send_failed') fail('Sorry, that did not send. Please email us at', ways + ' instead.');
        else fail('We can\'t be sure your message reached us. Press Send again, or email us at', ways + '.'); });
  }
})();
