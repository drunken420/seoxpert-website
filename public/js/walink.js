/* WhatsApp link maker on the guide /blog/whatsapp-link-malaysia/ (loaded only on that guide,
   from src/pages/blog/[slug].astro). It builds https://wa.me/<number>?text=<message> in the reader's own browser.
   Nothing typed here leaves the page: no fetch, no storage, no cookies and no analytics events. Typed text only ever goes
   into textContent and encodeURIComponent, never into innerHTML.
   Link format checked on WhatsApp's own help page, faq.whatsapp.com/5913398998672934, on 23 Dec 2026:
   "https://wa.me/whatsappphonenumber?text=urlencodedtext", the number "in international format", "Omit any zeroes,
   brackets, or dashes". */
(function () {
  var box = document.getElementById('wam'); if (!box) return;
  var form = box.querySelector('.wam-form'), nojs = box.querySelector('.wam-nojs'),
    num = document.getElementById('wam-num'), msg = document.getElementById('wam-msg'),
    out = document.getElementById('wam-link'), err = document.getElementById('wam-err'),
    note = document.getElementById('wam-note'), say = document.getElementById('wam-say'),
    copyBtn = document.getElementById('wam-copy'), openBtn = document.getElementById('wam-open');
  if (!form || !num || !msg || !out || !err || !note || !say || !copyBtn || !openBtn) return;
  var EMPTY = out.textContent; // "Type a number and your link shows here."
  var strict = false; // true once the reader has left the number box or pressed a button: from then on mistakes are shown
  var shown = '';     // the finished link on screen, or '' when there is none
  var timer = 0;
  var READY = 'Your link is ready.';

  // Number rules (brief, 23 Dec 2026): spaces, dashes, brackets and a plus sign are removed. "00" at the start (the
  // dialling-out code) is dropped. One "0" at the start becomes 60, Malaysia's country code. "+60 (0)12..." also loses
  // its extra 0, because no Malaysian number starts with 0 after the 60. A 0 still in front after that is a typing mistake:
  // no country code starts with 0. What is left must be 8 to 15 digits. A 1 in front is only the USA and Canada, whose
  // numbers always have 11 digits with the 1: any other length is a Malaysian number typed without its 0 or 60, like 12-345 6789.
  function clean(raw) {
    var d = raw.replace(/[\s\-\u2010-\u2015()+]/g, ''), fix = '';
    if (!d) return { bad: 'empty' };
    if (/\D/.test(d)) return { bad: 'chars' };
    if (d.slice(0, 2) === '00') d = d.slice(2);
    else if (d.charAt(0) === '0') { d = '60' + d.slice(1); fix = 'The 0 at the start became 60, the country code for Malaysia.'; }
    if (d.slice(0, 3) === '600') { d = '60' + d.slice(3); fix = 'We took out the 0 after 60. A link uses the country code, then the number without its first 0.'; }
    if (d.charAt(0) === '0' || d.slice(0, 3) === '600') return { bad: 'zeros' };
    if (d.length < 8 || d.length > 15) return { bad: 'length', n: d.length };
    if (d.charAt(0) === '1' && d.length !== 11) return { bad: 'code' };
    return { digits: d, fix: fix };
  }
  // The message goes through encodeURIComponent, so a space becomes %20 and a new line %0A. Half of a broken emoji would
  // make it throw, so those halves are removed and it is tried once more.
  function encode(t) {
    try { return encodeURIComponent(t); } catch (e) { return encodeURIComponent(t.replace(/[\uD800-\uDFFF]/g, '')); }
  }
  function make() {
    var r = clean(num.value); if (r.bad) return r;
    var t = msg.value.replace(/^\s+|\s+$/g, '');
    r.url = 'https://wa.me/' + r.digits + (t ? '?text=' + encode(t) : '');
    return r;
  }
  var WHY = {
    empty: 'Type your WhatsApp number first.',
    chars: 'Use numbers only. Spaces, dashes, brackets and a plus sign are fine.',
    zeros: 'There are too many zeros at the start. Type a Malaysian number like 012, or start with the country code.',
    code: 'Start a Malaysian number with 0 or 60. For another country, start with its country code.'
  };
  function why(r) {
    if (r.bad !== 'length') return WHY[r.bad];
    return 'That is ' + r.n + (r.n === 1 ? ' digit' : ' digits') + ' with the country code. A WhatsApp number has 8 to 15. Check it and try again.';
  }
  // The status line. It is emptied first, so the same words are read out again, and a message still waiting is dropped.
  function tell(t, wait) { clearTimeout(timer); say.textContent = ''; if (t) timer = setTimeout(function () { say.textContent = t; }, wait || 60); }

  // Shows the link, or the reason there is none. Returns the result so the buttons can use it.
  function draw(pressed) {
    var r = make();
    if (r.url) {
      out.textContent = r.url; out.classList.add('on');
      note.textContent = r.fix;
      err.textContent = ''; num.setAttribute('aria-invalid', 'false');
      if (r.url !== shown) { shown = r.url; if (say.textContent !== READY) tell(READY, 500); } // a new link: "Link copied." belongs to the old one
      return r;
    }
    out.textContent = EMPTY; out.classList.remove('on'); note.textContent = '';
    shown = ''; tell('');
    var show = strict && (r.bad !== 'empty' || pressed === true); // an empty box is a mistake only after a button press
    err.textContent = show ? why(r) : '';
    num.setAttribute('aria-invalid', show ? 'true' : 'false');
    return r;
  }
  // A button was pressed: show any mistake and put the cursor back in the number box.
  function press(btn) {
    strict = true;
    var r = draw(true);
    if (!r.url) num.focus();
    else if (btn && document.activeElement === num) btn.focus({ preventScroll: true, focusVisible: false }); // also closes a phone's keyboard
    return r;
  }
  // Leaving the number box shows its mistake, which moves the buttons down. So a press on a button keeps the cursor in the
  // box until the press is finished; otherwise the button would slide away from under the finger and the press would be lost.
  function hold(e) { if (document.activeElement === num) e.preventDefault(); }

  function oldCopy(text) { // for browsers without the clipboard API, and for pages not on https
    var t = document.createElement('textarea'), back = document.activeElement, ok = false;
    t.value = text; t.setAttribute('readonly', ''); t.setAttribute('aria-hidden', 'true');
    t.style.position = 'fixed'; t.style.top = '0'; t.style.left = '0'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(t);
    if (back && back.focus) back.focus();
    return ok;
  }
  function copied(ok, url) { if (url === shown) tell(ok ? 'Link copied.' : 'Copying is blocked in this browser. Select the link above and copy it yourself.'); }

  num.addEventListener('input', function () { draw(); });
  msg.addEventListener('input', function () { draw(); });
  num.addEventListener('blur', function () { if (num.value !== '') { strict = true; draw(); } });
  form.addEventListener('submit', function (e) { e.preventDefault(); press(); }); // Enter in the number box
  copyBtn.addEventListener('mousedown', hold); openBtn.addEventListener('mousedown', hold);
  copyBtn.addEventListener('click', function () {
    var r = press(copyBtn); if (!r.url) return;
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(r.url).then(function () { copied(true, r.url); }, function () { if (r.url === shown) copied(oldCopy(r.url), r.url); });
    } else copied(oldCopy(r.url), r.url);
  });
  openBtn.addEventListener('click', function () {
    var r = press(openBtn); if (!r.url) return;
    window.open(r.url, '_blank', 'noopener,noreferrer'); // the reader's own click opens WhatsApp's page in a new tab
  });

  // The script is running, so the form replaces the plain line that points to the manual steps.
  if (nojs) nojs.hidden = true;
  form.hidden = false;
  draw();
})();
