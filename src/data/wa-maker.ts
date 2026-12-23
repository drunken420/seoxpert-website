// Part of the guide /blog/whatsapp-link-malaysia/ (W-334, 23 Dec 2026). Styles: src/styles/wa-maker.css (classes start with wam).

// ---------- WhatsApp guide: the link maker ----------
// Works with public/js/walink.js. Until that script runs, the form is hidden and one plain line points to the manual steps,
// so a reader with JavaScript off (or a blocked script) is never left with a form that does nothing.
// That line links to #by-hand, the id of the writer's next section ("How do you write the link by hand?"). If that id
// ever changes, change it here too.
// Nothing typed is sent, saved or counted. `.btn`, `.btn.ghost` and `.vh` are the site's own classes (site.css).
export const waMaker = `<div class="wam" id="wam">
<p class="wam-nojs">The link maker needs JavaScript, which is off or blocked in this browser. You can still make your link by hand: <a href="#by-hand">follow the steps in the next part of this guide</a>.</p>
<form class="wam-form" novalidate autocomplete="off" hidden>
<div class="wam-in">
<div class="wam-f"><label for="wam-num">WhatsApp number</label>
<input id="wam-num" type="tel" inputmode="tel" autocomplete="off" spellcheck="false" maxlength="40" aria-describedby="wam-hint wam-err">
<p class="wam-hint" id="wam-hint">Malaysian numbers can start with 0, like 012. For another country, start with the country code.</p>
<p class="wam-err" id="wam-err" aria-live="polite"></p></div>
<div class="wam-f"><label for="wam-msg">Message <span class="wam-opt">(optional)</span></label>
<textarea id="wam-msg" rows="3" maxlength="600" aria-describedby="wam-mhint"></textarea>
<p class="wam-hint" id="wam-mhint">These words wait in the chat box, ready for your customer to send.</p></div>
</div>
<div class="wam-res" role="group" aria-labelledby="wam-rl">
<span class="wam-rl" id="wam-rl">Your link</span>
<p class="wam-link" id="wam-link" tabindex="0">Type a number and your link shows here.</p>
<p class="wam-note" id="wam-note"></p>
<div class="wam-acts"><button type="button" class="btn wam-b" id="wam-copy">Copy link</button><button type="button" class="btn ghost wam-b" id="wam-open">Open to test<span class="vh"> (opens in a new tab)</span></button></div>
<p class="wam-say" id="wam-say" role="status"></p>
</div>
</form>
</div>`;
