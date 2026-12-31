// Part of the guide /blog/freelance-web-designer-or-company-malaysia/ (24 Dec 2026). Styles: src/styles/ask-message.css (classes start with askm).
// One message a reader copies and sends to every freelancer and company. It is plain text in a <pre>, because the build keeps the line breaks
// inside <pre> (scripts/squash.mjs), so what is copied is exactly what is shown. The gaps in [square brackets] are for the reader to fill in.
// Works with public/js/askcopy.js. Until that script runs, the button stays hidden and the text can still be selected by hand.
// Nothing is sent, saved or counted. `.btn` is the site's own class (site.css).
const message = `Hi, I need a website for [business name] in [town].

Pages: [for example home, services, prices, contact]
I have: [logo, photos, words]
I still need: [words, photos, domain name]
I would like it live by: [month]

Could you tell me:
1. Two live websites you worked on, and which parts you did
2. Who will do my work, and who steps in if they are away
3. The full price, what it covers and when each payment is due
4. What I receive at the end: logins, files and domain name
5. Who looks after the website later, and what that costs

Thank you, [your name]`;

export const askMessage = `<div class="askm" id="askm">
<pre class="askm-t" id="askm-t">${message}</pre>
<button type="button" class="btn askm-b" id="askm-copy" hidden>Copy the message</button>
<p class="askm-say" id="askm-say" role="status"></p>
</div>`;
