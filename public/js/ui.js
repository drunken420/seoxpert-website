(function () {
  /* header height first, before the word wrapping below changes the page, so the browser lays the page out once (2026-11-19 speed review) */
  var head = document.querySelector('.site-head');
  function hh() { document.documentElement.style.setProperty('--head-h', head.offsetHeight + 'px'); }
  hh(); window.addEventListener('resize', hh);
  /* headings reveal word by word: wrap each word (and each inline element, kept whole) in a span */
  [].forEach.call(document.querySelectorAll('main h2.rv'), function (h) {
    var i = 0, kids = [].slice.call(h.childNodes);
    kids.forEach(function (n) {
      if (n.nodeType === 3) { var f = document.createDocumentFragment(); n.textContent.split(/(\s+)/).forEach(function (w) { if (!w) return; if (/^\s+$/.test(w)) { f.appendChild(document.createTextNode(w)); return; } var s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i++); s.textContent = w; f.appendChild(s); }); h.replaceChild(f, n); }
      else if (n.nodeType === 1 && n.tagName !== 'BR') { var s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i++); h.replaceChild(s, n); s.appendChild(n); }
    });
    h.classList.add('wr');
  });
  var rv = [].slice.call(document.querySelectorAll('.rv'));
  if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' }); rv.forEach(function (el) { io.observe(el); }); } else rv.forEach(function (el) { el.classList.add('in'); });
  /* cards: a soft light follows the pointer */
  document.addEventListener('pointermove', function (e) { var c = e.target.closest && e.target.closest('.fcard,.rcard,.way,.stc'); if (!c) return; var r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); }, { passive: true });
  /* FAQ chat */
  var log = document.getElementById('chatlog'), src = [].slice.call(document.querySelectorAll('#faqsrc p')), btns = [].slice.call(document.querySelectorAll('.qlist button')), tmr = 0;
  function ask(i, instant) {
    btns.forEach(function (b, j) { b.setAttribute('aria-pressed', String(j === i)); });
    /* phones: the answer opens right under the question, and a second tap closes it */
    var old = document.querySelector('.qlist .qa'), was = old && old.previousElementSibling === btns[i]; if (old) old.remove();
    if (was && !instant) { btns[i].setAttribute('aria-pressed', 'false'); return; }
    var qa = document.createElement('div'); qa.className = 'qa'; qa.innerHTML = src[i].classList.contains('ph') ? '<span class="ph">' + src[i].innerHTML + '</span>' : src[i].innerHTML; btns[i].after(qa);
    clearTimeout(tmr); log.innerHTML = '';
    var me = document.createElement('div'); me.className = 'bub me'; me.textContent = btns[i].textContent.replace(/^\d+/, ''); log.appendChild(me);
    var ai = document.createElement('div'); ai.className = 'bub ai'; ai.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; log.appendChild(ai);
    tmr = setTimeout(function () { ai.innerHTML = src[i].classList.contains('ph') ? '<span class="ph">' + src[i].innerHTML + '</span>' : src[i].innerHTML; }, instant ? 0 : 750);
  }
  btns.forEach(function (b, i) { b.addEventListener('click', function () { ask(i); }); });
  if (btns.length) ask(0, true);
})();

(function () {
  var b = document.querySelector('.burger'), m = document.getElementById('mmenu'); if (!b || !m) return;
  function set(open) { b.setAttribute('aria-expanded', String(open)); m.hidden = !open; document.documentElement.classList.toggle('menu-open', open); }
  b.addEventListener('click', function () { set(m.hidden); });
  m.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
})();

/* Chat helper. Typed questions go to our AI assistant (/api/chat, a Cloudflare Pages Function that answers only from this
   website's own facts; Suhen 2026-11-16). Picked questions answer instantly from our own questions and answers (/chat.json,
   fetched when the chat first opens), and so does every question while the AI is off, busy or not set up. */
(function () {
  var panel = document.getElementById('chatpanel'); if (!panel) return;
  var log = panel.querySelector('.cp-log'), chips = panel.querySelector('.cp-chips'), form = panel.querySelector('.cp-form'), input = form.querySelector('input'), fab = document.querySelector('.chatfab');
  var data = null, loading = null, index = [], asked = {}, greeting = null, started = null, dq = {}, da = {};
  var hist = [], sent = [], aiOn = true, busy = false, contactNotice = '', mailDown = false, wantsPerson = false;
  var chatId = window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'chat-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12); // so a retry never emails our team twice
  var cannotPass = 'I can\'t pass messages to our team right now.', already = 'Our team already has your email. To add something, use <a href="/contact/">the contact page</a>.';
  var EMAIL = /(^|[\s<>()[\]:;,"“”‘’])(\*\*?|'|)([A-Z0-9_%+&-][A-Z0-9!#$%&'*+^_~.-]*@(?:[A-Z0-9-]+\.)+[A-Z]{2,})\2(?=[.。．｡]*(?:$|[\s<>()[\]:;,!?"'“”‘’*/\\|…–—，、！？；：）]))/i, UNSURE = /[^\s@\/(<]@[^\s@]+[.。．｡][^\s@\d]{2,}/; // the same as findEmail and unsureEmail in src/lib/chat-ai.js
  function uniq(a) { return a.filter(function (w, i) { return a.indexOf(w) === i; }); }
  var STOP = 'a an and are as at be by can do does for from how i in is it me my of on or our that the this to we what when who will with you your about have has get any there much myself offer offers provide sell need want also just like'.split(' ');
  // words that mean the same thing for matching
  var SAME = { price: 'cost', prices: 'cost', costs: 'cost', pricing: 'cost', fee: 'cost', fees: 'cost', charge: 'cost', rm: 'cost', ringgit: 'cost', cheap: 'cost', expensive: 'cost', budget: 'cost',
    host: 'hosting', hosted: 'hosting', server: 'hosting', maintain: 'care', maintenance: 'care', xpertrank: 'care', support: 'care', looked: 'care', monthly: 'care', month: 'care',
    rank: 'google', ranking: 'google', rankings: 'google', seo: 'google', search: 'google', chatgpt: 'ai', gemini: 'ai', perplexity: 'ai', llm: 'ai', builder: 'xpertcore',
    redo: 'redesign', revamp: 'redesign',  revisions: 'revision', edit: 'revision', edits: 'revision', promise: 'guarantee', guaranteed: 'guarantee', mobile: 'phone', responsive: 'phone', schema: 'structured', markup: 'structured', update: 'change', updates: 'change',
    animation: '3d', animations: '3d', effects: '3d', demos: '3d', xpertlab: '3d', usd: 'dollar', discount: 'yearly', annual: 'yearly', year: 'yearly',
    portfolio: 'built', examples: 'built', site: 'website', sites: 'website', websites: 'website', webpage: 'page', pages: 'page', look: 'care', after: 'care',
    another: 'else', other: 'else', someone: 'else', elsewhere: 'else', existing: 'else', agency: 'else', previous: 'else', team: 'founder', owner: 'founder', who: 'founder', blogs: 'blog', posts: 'blog', articles: 'blog', start: 'start', begin: 'start', process: 'start', steps: 'start', area: 'areas', location: 'areas', overseas: 'areas', abroad: 'areas', international: 'areas', worldwide: 'areas', world: 'areas', global: 'areas', remote: 'areas', remotely: 'areas', countries: 'areas', country: 'areas', build: 'start', make: 'start', create: 'start', new: 'start' };
  // a few questions people ask in many ways: these phrases go straight to their answer
  var INTENT = [[/guarantee|promise|page (1|one)|first page|top of google|number one|#1/, 'Can you guarantee first page on Google?'], [/someone else|another (company|agency|developer|designer)|built elsewhere|wordpress|wix|shopify|already have a (web)?site/, 'Can you look after a website built by someone else?'], [/^(?!.*\b(hosting|domain|care|month(ly)?|usd|dollars?)\b)(.*\b(how much|web ?sites?|web ?pages?|landing|web design|xpertforge)\b|what (does|will|would) (it|this) cost\b|(what('?s| are| is| do| does)? )?(your |the |you )?(new |current |feb(ruary)? )?(costs?|prices?|pricing|fees?|charges?)( list)?( (from|in|after) .*)?[^a-z]*$|.*\bprice list\b)/, 'How much does a website cost?', 1], [/overseas|abroad|international|worldwide|outside malaysia|other countr|remote|which areas|where do you work/, 'Which areas do you work in?'], [/(want|need|like) (to )?(build|make|create|get|have) (a |my |an )?(new )?(web)?site|new website/, 'How does a website project start?']];
  // A question for a price, however it is put. What it is for decides the answer, in the order below; the website price above comes last.
  // The 1 at the end of a rule: only in a question for a price.
  var PRICE = /\bhow much\b(?! (time|longer|work|content|traffic)\b)|^(?!.*\b(why|worth|decides?|depends?|includes?|included|differen\w*|discounts?|extra|hidden|refunds?|pa(y|id) once|per click|shows?|dollars?|usd)\b).*\b(costs?|prices?|pricing|fees?|quotes?|cheapest|charges|(you|u) charge|(your|seo) rates|what (do|will|would) (i|we) pay)\b/;
  INTENT.splice(2, 0,
    [/\b((build|mak|creat|develop|design)(e|ing)?|custom\S*|bespoke)( (?!(and|with|plus|how|what|web ?sites?|sites?|pages?|use|using)\b)[\w-]+){0,5} (apps?|applications?|dashboards?|tools?|systems?|platforms?|portals?|software|products?|something|anything|one|version),?( (?!(i|we|would|and|with|plus|how|what)\b)[\w-]+){0,4} (like|similar to|such as|same as)( (the|your))? xpertinsight\b/, 'How much does a web app or dashboard cost?', 1],
    [/^((?!.*\bxpertinsight\b)|(?=.*(\b(apps?|applications?|dashboards?|something|one),?( [\w-]+){0,2} (like|similar to|such as|same as)( (the|your))? xpertinsight\b|\bxpertinsight([ -](style|type)|-like)\b))).*(\b((build|mak|creat|develop|design)(e|ing)?|custom\S*|bespoke|tailor\S*)( (?!(and|with|plus)\b)[\w-]+){0,5} (apps?|applications?|dashboards?)\b|\b(apps?|applications?|dashboards?) ((?!for\b)[\w-]+ ){0,2}(built|made|created|developed|designed)\b)/, 'How much does a web app or dashboard cost?', 1],
    [/\b(go(es|ing)? up|increas\w*|ris(e|es|ing)|(new|later|feb(ruary)?) prices?)\b/, 'Will the prices go up?', 1],
    [/^(?=.*(\bxpertforesight\b|\b(seo|keywords?|research)( research| analysis)? (tools?|software)\b)).*\b(trial|try|pass)\b/, 'Can I try XpertForesight first?', 1],
    [/\bxpertforesight\b|\b(seo|keywords?|research)( research| analysis)? (tools?|software)\b|\btools? (for|to) .*\b(seo|keywords?|research)\b/, 'How much does XpertForesight cost?', 1],
    [/\b(pass|trial)\b|\btry\b.*\b(xpertinsight|dashboard)\b|^(?!.*\b(web ?sites?|landing)\b).*\b14[ -]?days?\b/, 'Can I try XpertInsight first?', 1],
    [/\bxpertinsight\b|\b(seo|report|reporting) dashboards?\b/, 'Does XpertInsight cost extra?', 1],
    [/\b(apps?|applications?|dashboards?)\b/, 'How much does a web app or dashboard cost?', 1],
    [/\bxpertrank (basic|plus|pro|elite)\b/, 'How much do SEO services cost in Malaysia?', 1],
    [/\b(maintenance|maintain|xpertrank)\b/, 'How much do your website maintenance plans cost?', 1],
    [/^(?=.*\bseo\b).*\blanding\b/, 'Is the website price paid once or every month?', 1],
    [/^(?=.*\bseo\b).*\bweb(site)? design\b|\bweb ?sites? ?(and|with|plus|&|\+) (\w+ )?seo\b|\bseo ?(and|with|plus|&|\+) (a )?(new )?web ?site\b/, 'How much do web design and SEO cost together?', 1],
    [/^(?=.*\bseo\b).*\bpackages?\b|\b\d+ (target )?keywords\b/, 'How much is an SEO package in Malaysia?', 1],
    [/\bseo\b|\bai search\b|\brank(ing)?\b.*\bgoogle\b|\bgoogle rank/, 'How much do SEO services cost in Malaysia?', 1],
    [/^(?!.*\b(hosting|domain|care)\b).*\bmonth(ly)?\b/, 'Is the website price paid once or every month?', 1]
  );
  // An answer with launch prices also gives the later ones it holds (px and offerHtml in src/data/packages.ts), each with its date, whatever day
  // the visitor asks about. Marked as part of the offer, so the page takes that half away when the offer ends (afterOffer in src/layouts/Base.astro).
  function bothPrices(html) {
    var d = document.createElement('div'); d.innerHTML = html;
    if (!d.querySelector('[data-rm-n]')) return html;
    [].forEach.call(d.querySelectorAll('[data-pk-offer]'), function (el) { el.parentNode.replaceChild(document.createTextNode(el.getAttribute('data-after') || ''), el); });
    [].forEach.call(d.querySelectorAll('[data-rm-n]'), function (el) {
      ['rm', 'usd'].forEach(function (cur) { el.setAttribute('data-' + cur, el.getAttribute('data-' + cur + '-n')); el.removeAttribute('data-' + cur + '-n'); });
      el.textContent = el.getAttribute('data-rm');
    });
    var priced = d.innerHTML.split(/\.\s+(?=[A-Z<])/).filter(function (s) { return /data-rm=/.test(s); }).join('. ').replace(/\.?\s*$/, '.'); // only the sentences with a price
    return html + '<span data-pk-offer> <br><br>' + (data.from ? 'The prices above are launch prices until ' + esc(data.until) + '. <b>From ' + esc(data.from) : '<b>After the launch offer') + ':</b> ' + priced + '</span>';
  }
  function letters(t) { return t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function words(t) { return t.toLowerCase().replace(/how much/g, 'cost').replace(/who (are|is) (you|seoxpert|behind)/g, 'founder').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function (w) { return w.length > 1 && STOP.indexOf(w) < 0; }).map(function (w) { var b = w.length > 3 ? w.replace(/s$/, '') : w; return SAME[w] || SAME[b] || b; }); }
  function contact() {
    var parts = [];
    var wa = data ? data.whatsapp : document.body.dataset.wa && 'https://wa.me/' + document.body.dataset.wa;
    if (wa) parts.push('on <a href="' + wa + '">WhatsApp</a>');
    if (data && data.phone && /^tel:\+\d+$/.test(data.phone.href)) {
      parts.push('by phone at <a href="' + data.phone.href + '" data-track="Call SEOXpert">' + esc(data.phone.display) + '</a>');
    }
    if (data && data.email) parts.push('by <a href="' + data.email + '">email</a>');
    var page = '<a href="/contact/">the contact page</a>';
    return parts.length ? parts.join(', ') + ' or through ' + page : 'through ' + page;
  }
  function bubble(cls, html) { var d = document.createElement('div'); d.className = 'bub ' + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function esc(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; }
  function plain(html) { var d = document.createElement('div'); d.innerHTML = html; return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
  // The AI writes a little Markdown: **bold**, [links](/path/), short lists. Everything else is shown as plain text,
  // and links may only point at this website, an email address or an approved tool page.
  function md(t) {
    var h = esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (all, txt, url) {
      // Compare the whole outside address with /chat.json before shortening any local link.
      var ok = data && Array.isArray(data.links) ? data.links : [], i = ok.length;
      while (i--) if (ok[i] === url && /^https:\/\/[^\s"'<>\\]+$/.test(url)) return '<a href="' + url + '">' + txt + '</a>';
      // Reject double slashes, quotes, backslashes and brackets (esc already encoded < and >).
      url = url.replace(/^https?:\/\/(www\.)?seoxpert\.my(?=\/|$)/, '') || '/';
      return /^(?!.*(?:\/\/|&(?:lt|gt);))(\/|mailto:)[^"'<>\\]*$/.test(url) ? '<a href="' + url + '">' + txt + '</a>' : txt;
    });
    var out = [], list = false;
    h.split(/\n/).forEach(function (l) {
      var m = l.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)/);
      if (m) { if (!list) { out.push('<ul>'); list = true; } out.push('<li>' + m[1] + '</li>'); return; }
      if (list) { out.push('</ul>'); list = false; }
      if (l.trim()) out.push('<p>' + l + '</p>');
    });
    if (list) out.push('</ul>');
    return out.join('');
  }
  function load() {
    if (loading) return loading;
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 10000); // a stuck load can be tried again
    loading = fetch('/chat.json', ctl ? { signal: ctl.signal } : undefined).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) {
      index = d.faqs.map(function (f) { return { f: f, q: words(f.q), a: words(f.t) }; });
      // rare words count for more than common ones like "website"
      index.forEach(function (it) { uniq(it.q).forEach(function (w) { dq[w] = (dq[w] || 0) + 1; }); uniq(it.a).forEach(function (w) { da[w] = (da[w] || 0) + 1; }); });
      data = d; clearTimeout(tm);
    }).catch(function (e) { clearTimeout(tm); loading = null; throw e; });
    return loading;
  }
  // The chips under the chat: ONE row that scrolls sideways (Suhen 2026-11-16: the old topic area looked crowded).
  // Next questions first, then "Topics" (opens the topic row) and "Talk to a person".
  function chip(label, fn, cls) { var b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.addEventListener('click', fn); chips.appendChild(b); return b; }
  function show(list) {
    chips.innerHTML = ''; chips.scrollLeft = 0;
    list.forEach(function (f) { if (typeof f === 'string') chip(f, function () { ask(f); }); else chip(f.q, function () { ask(f.q, f); }); });
    chip('Topics', topics, 'tp');
    chip('Talk to a person', person, 'tp');
    chips.scrollLeft = 0;
  }
  function topics() {
    chips.innerHTML = ''; chips.scrollLeft = 0;
    chip('← Back', function () { show([]); }, 'tp bk');
    data.topics.forEach(function (t) { chip(t, function () { topic(t); }); });
    var a = document.createElement('a'); a.href = '/faq/'; a.className = 'tp'; a.textContent = 'All questions'; chips.appendChild(a);
    chips.scrollLeft = 0;
  }
  function person() {
    bubble('me', 'Talk to a person');
    wantsPerson = !contactNotice && !sent.length;
    var r = contactNotice ? contactNotice + ' Please reach us ' + contact() + '.' : sent.length ? already
      : 'Happy to help. Type your <b>email</b> and a short note here, or use <a href="/contact/">the contact page</a>.';
    bubble('ai', r); hist.push({ role: 'user', text: 'I would like to talk to a person.' }, { role: 'assistant', text: plain(r) });
    show([]); input.placeholder = wantsPerson ? 'Your email and a short note' : 'Type your question'; input.focus();
  }
  function topic(t) {
    bubble('me', esc(t)); var list = data.faqs.filter(function (f) { return f.topic === t; });
    bubble('ai', '<b>' + esc(t) + '</b><br>Pick a question, or type your own.'); show(list.filter(function (f) { return !asked[f.q]; }).slice(0, 5));
  }
  function related(f) { return data.faqs.filter(function (o) { return o !== f && o.topic === f.topic && !asked[o.q]; }).slice(0, 3); }
  function answer(text, pick) {
    // The greeting and the email address are not part of the question.
    var hi = /^(hi|hello|hey|good (morning|afternoon|evening))\b( there\b)?[\s,.!]*/, said = text.replace(/\S*@\S*/g, ' ').toLowerCase().replace(/search engine optimi[sz]ation/g, 'seo').trim(), t = said.replace(hi, ''), asks = PRICE.test(t), w = words(t), best = pick || null, score = pick ? 9 : 0;
    if (!pick && letters(t)) { best = data.faqs.filter(function (f) { return letters(f.q) === letters(t); })[0] || null; score = best ? 9 : 0; } // one of our own questions, word for word
    if (!best) INTENT.some(function (it) { if (it[2] && !asks || !it[0].test(t)) return false; best = data.faqs.filter(function (f) { return f.q === it[1]; })[0] || null; score = best ? 9 : 0; return !!best; });
    if (!best) index.forEach(function (it) { var s = 0; uniq(w).forEach(function (x) { if (it.q.indexOf(x) >= 0) s += 2 / Math.sqrt(dq[x]); else if (it.a.indexOf(x) >= 0) s += 1 / Math.sqrt(da[x]); }); if (s > score) { score = s; best = it.f; } });
    if (!pick && /\b(contact|whatsapp|call|talk|speak|human|person|reach)\b/.test(t) && score < 4) return [contactNotice + ' Please reach us ' + contact() + '.', null];
    if (!pick && score < 1.3 && hi.test(said)) return ['Hello. Ask me about website design, prices, website maintenance or how we work.', null];
    if (best && score >= 1.3) { asked[best.q] = 1; return [best.ready ? (pick ? best.a : bothPrices(best.a)) : 'We are still finalising this answer. Reach us ' + contact() + ' and we will tell you directly.', best]; }
    return ['I do not have a ready answer for that yet. Reach us ' + contact() + ' or tap Topics below.', null];
  }
  function track(name) { try { if (window.gtag) window.gtag('event', name, { place: 'chat' }); } catch (e) {} }
  // Ask the AI. Resolves with its answer, or rejects (then the instant answers take over).
  function askAi(email) {
    if (!aiOn) return Promise.reject(new Error('off'));
    var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 30000);
    return fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl ? ctl.signal : undefined, body: JSON.stringify({ messages: hist.slice(-16), page: location.pathname, sent: sent, chat: chatId, mail: mailDown ? 'down' : '', cur: window.__sxCur === 'USD' ? 'USD' : 'RM' }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { clearTimeout(tm); d.status = r.status; return d; }); })
      .then(function (d) {
        if (email && sent.indexOf(email) < 0) {
          mailDown = d.lead !== true && d.known !== true;
          // Counted at the first confirmation, also when an earlier try had arrived without the browser hearing it.
          if (!mailDown) { sent.push(email); track('generate_lead'); }
        }
        if (d.mail === 'off') mailDown = true; // our own mail key is missing: nothing typed here can reach the team
        if (d.ok && d.reply) return d;
        var off = d.error === 'off' || d.status === 404 || d.status === 405;
        if (off || d.error === 'key') aiOn = false; // not set up here: instant answers only
        var err = new Error(off ? 'off' : d.error || 'ai'); err.lead = d.lead; err.known = d.known; throw err;
      }, function (e) { clearTimeout(tm); if (email && sent.indexOf(email) < 0) mailDown = true; throw e; });
  }
  function ask(text, pick) {
    if (busy) return; busy = true;
    bubble('me', esc(text)); var ai = bubble('ai', '<span class="dots"><i></i><i></i><i></i></span>'); chips.innerHTML = '';
    hist.push({ role: 'user', text: text });
    var t0 = Date.now(), email = ((text.match(EMAIL) || [])[3] || '').toLowerCase(), unsure = !pick && !email && UNSURE.test(text);
    var known = email && sent.indexOf(email) >= 0; // the server sends each email address to the team once per chat
    var passed = 'We passed your message to our team. To add something, use <a href="/contact/">the contact page</a>.';
    function done(html, suggestions, reply) {
      ai.innerHTML = html;
      if (!reply && window.sxCur) window.sxCur.paint(); // RM or USD, like the rest of the page
      hist.push({ role: 'assistant', text: reply || plain(ai.innerHTML) }); // the words on the screen: the visitor's currency, and today's price after the offer
      show(suggestions || []); wantsPerson = false; input.placeholder = 'Type your question';
      busy = false; log.scrollTop = log.scrollHeight;
    }
    function noted(html, note) { return html + (note ? '<small class="cp-note">' + note + '</small>' : ''); }
    // Our own ready answers. `lead` true: the server sent the message to the team before the AI failed.
    function instant(lead, off) {
      var r = answer(text, pick), next = r[1] ? related(r[1]) : [];
      if (lead) { done(r[1] ? noted(r[0], passed) : passed, next); return; }
      if (!pick && !known && (email || unsure || wantsPerson)) { unconfirmed(r, next, off); return; }
      if (known && !r[1]) { done(already); return; }
      done(noted(r[0], known ? already : ''), next);
    }
    // Nobody told us that the message arrived: help with the question if we can, then say so (the end of the bubble is what the visitor sees).
    // `off`: it was never sent, so we know that it did not arrive.
    function unconfirmed(r, next, off) {
      var message = !email ? cannotPass : off ? 'Sorry, your message did not reach our team.' : 'Sorry, we can\'t be sure your message reached our team.';
      contactNotice = cannotPass;
      done((r[1] ? r[0] + '<br><br>' : '') + message + ' Please reach us ' + contact() + '.', next);
    }
    if (pick) { setTimeout(function () { instant(); }, 380); return; }
    askAi(email).then(function (d) {
      contactNotice = mailDown ? cannotPass : '';
      known = known || d.known === true;
      if (email && !known && d.lead !== true) { var r = answer(text); unconfirmed(r, r[1] ? related(r[1]) : []); return; }
      var note = d.lead === true ? passed : known ? already : !wantsPerson && !unsure ? '' : mailDown ? cannotPass + ' Please reach us ' + contact() + '.'
        : unsure ? 'We could not read your email address for certain, so we did not pass it on. Please type only your email address, or use <a href="/contact/">the contact page</a>.' : 'To hear from our team, type your email here.';
      ai.classList.add('md');
      done(noted(md(d.reply), note), d.suggestions, d.reply);
    }, function (e) {
      var lead = !!e && e.lead === true;
      known = known || !!e && e.known === true;
      contactNotice = lead ? '' : cannotPass;
      setTimeout(function () { instant(lead, !!e && e.message === 'off'); }, Math.max(0, 380 - (Date.now() - t0)));
    });
  }
  function welcome() {
    if (started) return started;
    if (!greeting) greeting = bubble('ai', '');
    greeting.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
    started = load().then(function () {
      greeting.innerHTML = 'Hello. Ask me anything about our websites, prices or SEO, and I will point you to the right package.';
      if (busy) return;
      var pop = ['How much does a website cost?', 'Can you look after a website built by someone else?', 'Is hosting included?', 'Can you guarantee first page on Google?'];
      show(pop.map(function (q) { return data.faqs.filter(function (f) { return f.q === q; })[0]; }).filter(Boolean));
    }, function () {
      started = null;
      greeting.innerHTML = 'The answers did not load. Press Send to try again, or reach us ' + contact() + '.';
    });
    return started;
  }
  function open() {
    panel.hidden = false; if (fab) fab.setAttribute('aria-expanded', 'true');
    welcome();
    if (window.matchMedia('(min-width: 901px)').matches) input.focus();
  }
  function close() { panel.hidden = true; if (fab) { fab.setAttribute('aria-expanded', 'false'); } }
  // load the answers early when someone shows interest in the chat button
  if (fab) ['pointerenter', 'focus', 'touchstart'].forEach(function (ev) { fab.addEventListener(ev, function () { load().catch(function () {}); }, { passive: true, once: true }); });
  /* phones: keep the chat button out of the way while the homepage "Build it" box is on screen */
  var promptBox = document.getElementById('prompt');
  // On phones the chat button steps aside while it would cover something to tap: the homepage prompt box, a pay button,
  // the plan summary buttons or the footer (Back to top) (2026-11-19 review). It comes back as soon as they scroll away.
  if (fab && 'IntersectionObserver' in window) {
    var cover = [].slice.call(document.querySelectorAll('#prompt, [data-pay], [data-sum="send"], .fbar')), inView = [];
    var tuck = function () { fab.classList.toggle('tuck', inView.length > 0 && window.matchMedia('(max-width: 900px)').matches && panel.hidden); };
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { var k = inView.indexOf(e.target); if (e.isIntersecting && k < 0) inView.push(e.target); else if (!e.isIntersecting && k > -1) inView.splice(k, 1); }); tuck(); });
    cover.forEach(function (el) { io.observe(el); });
  }
  document.addEventListener('click', function (e) { var o = e.target.closest('[data-chat-open]'); if (o) { e.preventDefault(); if (panel.hidden) open(); else if (o === fab) close(); } else if (e.target.closest('.cp-x')) { close(); if (fab) fab.focus(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { close(); if (fab) fab.focus(); } });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var draft = input.value, v = draft.trim(); if (!v) { welcome(); return; }
    function send() { if (input.value === draft) input.value = ''; ask(v.slice(0, 600)); }
    // Keep the draft in the field until the quick answers are available.
    busy = true;
    welcome().then(function () {
      busy = false;
      if (data) send();
      else if (!panel.hidden) input.focus();
    });
  });
  // the mouse wheel moves the chip row sideways
  chips.addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && chips.scrollWidth > chips.clientWidth) { chips.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
})();

/* Our work: play a short silent loop of the real website over its screenshot, only while it is on screen.
   The screenshot stays as the picture for search engines, slow connections and people who prefer no motion. */
(function () {
  var shots = document.querySelectorAll('.workshot[data-vid]'); if (!shots.length || !window.IntersectionObserver) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) {
    var a = e.target, v = a.querySelector('video');
    if (e.isIntersecting && !v) { var img = a.querySelector('img'), wrap = document.createElement('span'); wrap.className = 'shot'; img.parentNode.insertBefore(wrap, img); wrap.appendChild(img);
      v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.preload = 'auto'; v.poster = img.currentSrc || img.src; // the screenshot, if the video stalls
      ['webm', 'mp4'].forEach(function (t) { var s = document.createElement('source'); s.src = a.dataset.vid + '.' + t; s.type = 'video/' + t; v.appendChild(s); });
      v.addEventListener('playing', function () { v.classList.add('on'); }); wrap.appendChild(v); }
    if (v) { if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); }
  }); }, { rootMargin: '100px' });
  [].forEach.call(shots, function (a) { io.observe(a); });
})();

/* Inner page banners: a soft glow follows the pointer and the picture tilts towards it. Mouse only; decoration. */
(function () {
  var h = document.querySelector('[data-phero]'); if (!h || !window.matchMedia) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover)').matches) return;
  var art = h.querySelector('.hart'), raf = 0, ev = null;
  function run() { raf = 0; var r = h.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    h.style.setProperty('--mx', x + 'px'); h.style.setProperty('--my', y + 'px'); h.style.setProperty('--on', '1');
    if (art) { art.style.setProperty('--px', (x / r.width * 2 - 1).toFixed(3)); art.style.setProperty('--py', (y / r.height * 2 - 1).toFixed(3)); } }
  h.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; ev = e; if (!raf) raf = requestAnimationFrame(run); }, { passive: true });
  h.addEventListener('pointerleave', function () { h.style.setProperty('--on', '0'); if (art) { art.style.setProperty('--px', '0'); art.style.setProperty('--py', '0'); } });
})();

/* Top menu dropdowns (Services, Explore): click or keyboard opens one, Escape or a click elsewhere closes it. Hover works without this. */
(function () {
  var all = [].slice.call(document.querySelectorAll('.mdrop'));
  all.forEach(function (d) {
    var b = d.querySelector('button');
    function set(on) { b.setAttribute('aria-expanded', String(on)); d.classList.toggle('shut', !on && d.matches(':hover')); }
    d._set = set;
    b.addEventListener('click', function () { var on = b.getAttribute('aria-expanded') !== 'true'; all.forEach(function (o) { if (o !== d) o._set(false); }); set(on); });
    d.addEventListener('mouseleave', function () { d.classList.remove('shut'); });
    document.addEventListener('click', function (e) { if (!d.contains(e.target)) set(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && b.getAttribute('aria-expanded') === 'true') { set(false); b.focus(); } });
  });
})();

/* Homepage XpertLab teaser: animations run only while it is on screen; the dotted globe's script loads when it comes near */
(function () {
  var labs = document.querySelector('.labs'); if (!labs || !('IntersectionObserver' in window)) return; var loaded = false;
  function load(src, done) { var s = document.createElement('script'); s.src = src; s.onload = done; document.head.appendChild(s); }
  new IntersectionObserver(function (es) { labs.classList.toggle('vis', es[0].isIntersecting); }).observe(labs);
  new IntersectionObserver(function (es, io) { if (!es[0].isIntersecting || loaded) return; loaded = true; io.disconnect(); load('/js/land.js', function () { load('/js/lab-teaser.js'); }); }, { rootMargin: '300px 0px' }).observe(labs);
})();
/* Google Analytics: every link and button press is sent as a "button_click" event with its words (button), where it sits
   on the page (place), where it goes (link) and the page it was pressed on (page). Give an element data-track="name" to
   name it yourself. Nothing is sent when analytics is not set up.
   Leads (2026-12-24): a tap on a link to OUR WhatsApp number also sends "whatsapp_click" and a tap on a link to OUR phone
   number also sends "call_click", once per tap. Our dashboard counts these two names as leads. Our numbers are read from
   the page (<body data-wa data-tel>, from src/config.ts), and these two events carry only the place.
   Nothing a visitor typed may leave with an event (2026-12-24, when the events first really reached Google):
   - "link" never has the part after "?". Phone, WhatsApp and email links send only their kind (tel:, https://wa.me/, mailto:).
   - Words that hold an email address or a phone number are not sent; the tag name goes instead.
   - Chat answers and question chips are written by the AI or come from what the visitor asked, so their words are replaced
     by a fixed name, and a chat answer's address is sent only when our own menus link to that same page. */
(function () {
  function place(el) {
    var s = el.closest('header,footer,nav,.chatpanel,section[id],section[class],aside,form'); if (!s) return 'page';
    if (s.tagName === 'HEADER') return 'header'; if (s.tagName === 'FOOTER') return 'footer'; if (s.classList.contains('chatpanel')) return 'chat';
    if (s.tagName === 'NAV' && s.closest('.mmenu')) return 'phone_menu'; if (s.tagName === 'NAV') return s.getAttribute('aria-label') || 'nav';
    return s.id || (s.className.split(' ').filter(function (c) { return c && c !== 'band' && c !== 'solid' && c !== 'tint' && c !== 'rv'; })[0]) || 'section';
  }
  var WA = /^wa\.me\.?$/;
  // Compare the actual number, ignoring only telephone formatting and a ready message.
  // Other wa.me paths (e.g. /message/...) and extra dial characters are different destinations.
  function lead(a) {
    var own = document.body.dataset; if (!a) return '';
    if (a.protocol === 'tel:') return own.tel && a.pathname.replace(/[\s().-]/g, '') === own.tel ? 'call_click' : '';
    return /^https?:$/.test(a.protocol) && WA.test(a.hostname) && !a.port && own.wa &&
      a.pathname.replace(/\/$/, '') === '/' + own.wa ? 'whatsapp_click' : '';
  }
  function menus(path) { return [].some.call(document.querySelectorAll('header a[href],footer a[href]'), function (x) { return x.getAttribute('href') === path; }); }
  // Where a press goes, without anything a visitor could have typed. ai: the link sits in a chat answer.
  function address(el, ai) {
    var h = el.getAttribute('href') || '', p = el.protocol; if (!h) return '';
    if (p && p !== location.protocol && !/^https?:$/.test(p)) return p; // tel:, mailto: and the like: never the number or address
    if (WA.test(el.hostname)) return 'https://wa.me/';
    h = h.split('?')[0]; var i = h.indexOf('#');
    if (i > -1 && (ai || !/^#[\w-]*$/.test(h.slice(i)))) h = h.slice(0, i); // "#section" stays, "#code=..." does not
    return /@/.test(h) || (ai && !menus(h)) ? '' : h.slice(0, 200);
  }
  // The page's own address as we built it, never the address bar: a mistyped address (our 404 page) can hold anything.
  function here() { var c = document.querySelector('link[rel="canonical"]'); return c ? new URL(c.href).pathname : ''; }
  // One press. "click" is the normal one. "auxclick" is any other mouse button: the middle one on a link opens it in a new
  // tab, so it counts exactly like a normal press (2026-12-25); a right click only opens the browser's menu and counts nothing.
  function press(e) {
    var el = e.target.closest && e.target.closest('a,button,summary,[data-track]'); if (!el || !window.gtag) return;
    var a = e.target.closest('a[href]'), kind = lead(a);
    // our own chat controls (Topics, Talk to a person, Back, All questions) carry the class "tp" and keep their words
    var chat = el.classList.contains('tp') ? null : el.closest('.cp-log,.cp-chips'), log = !!chat && chat.classList.contains('cp-log');
    if (e.type === 'click' || (e.button === 1 && a)) {
      var head = el.querySelector('h3,b,strong'), words = (el.getAttribute('data-track') || el.getAttribute('aria-label') || (head ? head.textContent : el.textContent) || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (chat) words = log ? 'chat link' : 'chat question';
      else if (/@|\d(?:[\s().+\u2010-\u2015-]*\d){6}/.test(words) ||
        (words.includes('?') && (WA.test(el.hostname) || /^(tel|mailto):$/.test(el.protocol)))) words = '';
      gtag('event', 'button_click', { button: words || el.tagName.toLowerCase(), place: place(el), link: address(el, log), page: here() });
      if (kind) gtag('event', kind, { place: place(a) });
    }
    // Google's separate outbound-click listener reads the full href when the press bubbles back to document, for a
    // normal press and for the other mouse buttons alike. Keep private destinations out of it, whichever button it was.
    // The browser still follows the original link, including its message.
    if (a && ((WA.test(a.hostname) && (!kind || a.search || a.hash)) || (/^(tel|mailto):$/.test(a.protocol) && (a.search || log)))) {
      a.addEventListener(e.type, function (event) { event.stopPropagation(); }, { once: true });
    }
  }
  document.addEventListener('click', press, true);
  document.addEventListener('auxclick', press, true);
})();

// Anchor links (Suhen 2026-11-15): some pages grow while you scroll (demos start, pictures load), which pushed a #section
// down after the browser had jumped to it. If the visitor has not scrolled by themselves, line the section up again,
// after a page load with #section and after pressing a link to a #section on the same page.
(function () {
  var moved = false;
  ['wheel', 'touchstart', 'keydown'].forEach(function (t) { addEventListener(t, function () { moved = true; }, { passive: true }); });
  function align(id) {
    if (!id || id === 'main' || id === 'top') return;
    moved = false;
    [700, 1500, 2600].forEach(function (ms) {
      setTimeout(function () {
        var el = document.getElementById(id); if (!el || moved || el.closest('[hidden]')) return;
        var head = (document.querySelector('header') || { offsetHeight: 70 }).offsetHeight, top = el.getBoundingClientRect().top;
        if (Math.abs(top - head - 16) > 30) el.scrollIntoView({ behavior: 'auto', block: 'start' });
      }, ms);
    });
  }
  align(decodeURIComponent(location.hash.slice(1)));
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || e.defaultPrevented) return;
    var id = decodeURIComponent(a.getAttribute('href').slice(1)); if (id) setTimeout(function () { align(id); }, 0);
  });
})();

// Phones: the chat button waits until the visitor scrolls a little, so it never sits on the opening words (Suhen 2026-11-16 polish).
(function () {
  var root = document.documentElement, on = false;
  function check() { var s = window.scrollY > 240; if (s !== on) { on = s; root.classList.toggle('scrolled', s); } }
  check(); window.addEventListener('scroll', check, { passive: true });
})();
