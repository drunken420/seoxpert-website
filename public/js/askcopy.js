/* The "Copy the message" button on the guide /blog/freelance-web-designer-or-company-malaysia/ (loaded only on that guide,
   from src/pages/blog/[slug].astro). It copies the text shown in the box, and nothing else: no fetch, no storage, no analytics. */
(function () {
  var text = document.getElementById('askm-t'), btn = document.getElementById('askm-copy'), say = document.getElementById('askm-say');
  if (!text || !btn || !say) return;
  var timer = 0;
  // Emptied first, so the same words are read out again after a second press.
  function tell(t) { clearTimeout(timer); say.textContent = ''; timer = setTimeout(function () { say.textContent = t; }, 60); }
  function oldCopy() { // for browsers without the clipboard API, and for pages not on https
    var t = document.createElement('textarea'), ok = false;
    t.value = text.textContent; t.setAttribute('readonly', ''); t.setAttribute('aria-hidden', 'true');
    t.style.position = 'fixed'; t.style.top = '0'; t.style.left = '0'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(t); btn.focus({ preventScroll: true });
    return ok;
  }
  function done(ok) { tell(ok ? 'Message copied. Paste it, then fill in the gaps.' : 'Copying is blocked in this browser. Select the message above and copy it yourself.'); }
  btn.addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) navigator.clipboard.writeText(text.textContent).then(function () { done(true); }, function () { done(oldCopy()); });
    else done(oldCopy());
  });
  btn.hidden = false; // the script is running, so the button can work
})();
