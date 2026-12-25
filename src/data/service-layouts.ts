// Parts of the guide /blog/website-design-for-service-businesses/ (W-374, 25 Dec 2026). Styles: src/styles/service-layouts.css (classes start with gsv).
// Plain HTML text, so Google and AI crawlers read every label. The site styles every <p>, <b>, <a> and <code> in a guide, so these use only <div> and <span>.
// Everything here is an example drawn for the guide: nothing can be typed or sent. No company names. No prices: a price is shown as a label, never as a number.

// ---------- Two example quote forms: an aircond job and a consultant ----------
// Each field is a question the business needs answered before it can quote. The answer inside the box is an example answer.
const field = (label: string, answer: string) => `<div class="gsv-f"><span class="gsv-l">${label}</span><span class="gsv-a">${answer}</span></div>`;
const pick = (label: string, options: string[], on: number) => `<div class="gsv-f"><span class="gsv-l">${label}</span><span class="gsv-pick">${options.map((o, n) => `<span${n === on ? ' class="on"' : ''}>${o}</span>`).join('')}</span></div>`;
const form = (label: string, title: string, fields: string, button: string, after: string) => `<div class="gsv-form"><span class="gsv-ex">Example: ${label}</span><span class="gsv-t">${title}</span>
${fields}
<span class="gsv-btn">${button}</span><span class="gsv-n">${after}</span></div>`;

// ---------- One example page for one service, from top to bottom ----------
// The same browser frame as the company guide's layouts (classes glay-*, src/styles/company-layouts.css).
const lines = '<span class="glay-t" aria-hidden="true"></span>';

export const serviceLayouts = {
  forms: `<figure class="gsv">
<div class="gsv-two">
${form('aircond job', 'Get a quote', [
    pick('What do you need?', ['Servicing', 'Repair', 'New unit'], 0),
    field('How many units?', '3'),
    pick('Type of unit', ['Wall', 'Cassette', 'Not sure'], 0),
    field('Area', 'Petaling Jaya'),
    pick('Where is it?', ['House', 'Condo', 'Office or shop'], 1),
    field('Your name and WhatsApp number', 'Name, 01X-XXX XXXX'),
  ].join('\n'), 'Send my request', 'What happens next: we reply on WhatsApp with a price and two time slots.')}
${form('consultant', 'Ask for a first call', [
    field('What do you need help with?', 'Our accounts are six months behind'),
    field('Your company, and what it does', 'Trading company, 12 staff'),
    pick('When do you need it?', ['This month', 'In 3 months', 'No date yet'], 0),
    field('Your name, work email and phone', 'Name, email, 01X-XXX XXXX'),
    pick('Best time to call you', ['Morning', 'Afternoon', 'After 6 pm'], 0),
  ].join('\n'), 'Request a call', 'What happens next: a 20-minute call, then a written fee proposal.')}
</div>
<figcaption>Two example quote forms. Each one asks only what the business needs to give a first price, and says what happens after you send it.</figcaption>
</figure>`,

  page: `<figure class="glay glay-svc">
<div class="glay-win"><div class="glay-top"><span class="glay-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="glay-ex">Example: a page for one service</span></div>
<div class="glay-pg">
<div class="glay-nav"><span class="glay-logo">Logo</span><span class="glay-menu"><span>Services</span><span>Areas</span><span>Our work</span></span><span class="glay-btn">WhatsApp</span></div>
<div class="glay-band"><span class="glay-say"><span class="glay-hl">One service, and where you do it</span>${lines}</span><span class="glay-acts"><span class="glay-btn inv">Get a quote</span><span class="glay-btn ring">Call</span></span></div>
<div class="glay-row c3"><span class="glay-chip">Price from</span><span class="glay-chip">Call-out charge</span><span class="glay-chip">Usual time</span></div>
<div class="gsv-cols"><div class="glay-col"><span class="glay-h">What is included</span><div class="gsv-ticks"><span>Step or part</span><span>Step or part</span><span>Step or part</span></div></div>
<div class="glay-col"><span class="glay-h">What changes the price</span><div class="gsv-ticks plain"><span>Size or number</span><span>Access or height</span><span>Parts needed</span></div></div></div>
<span class="glay-h">Photos of real jobs</span>
<div class="glay-row c3"><span class="glay-b top">Before and after</span><span class="glay-b top">Type of job, area</span><span class="glay-b top">Type of job, area</span></div>
<div class="glay-row c2"><span class="glay-b tint">Areas for this service</span><span class="glay-b tint">Licence or registration number</span></div>
<div class="glay-ask"><span class="glay-hl">Request a quote</span><span class="glay-field">Service</span><span class="glay-field">Area</span><span class="glay-field">WhatsApp number</span><span class="glay-btn inv">Send</span></div>
</div></div>
<figcaption>Example layout for one service page. The service and area come first, then the price, what is included, real photos, and a short quote form.</figcaption>
</figure>`,
};
