// Parts of the guide /blog/company-website-malaysia/ (W-334, 23 Dec 2026). Styles: src/styles/company-layouts.css (classes start with glay).
// Plain HTML text, so Google and AI crawlers read every label. The site styles every <p>, <b>, <a> and <code> in a guide, so the layouts use only <div> and <span>.

// ---------- Company guide: four example home page layouts ----------
// Each is a small page drawn with real HTML and CSS inside a browser frame. The pill in the frame says "Example".
// No company names and no places. The words inside the blocks are the section names a reader would plan for.
const frame = (kind: string, label: string, body: string, caption: string) => `<figure class="glay glay-${kind}">
<div class="glay-win"><div class="glay-top"><span class="glay-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="glay-ex">Example: ${label}</span></div>
<div class="glay-pg">
${body}
</div></div>
<figcaption>${caption}</figcaption>
</figure>`;
const lines = '<span class="glay-t" aria-hidden="true"></span>';

export const companyLayouts = {
  // A local service business (air-con servicing): the phone number and WhatsApp come first, and stay in reach at the bottom.
  local: frame('local', 'local service business', `<div class="glay-nav"><span class="glay-logo">Logo</span><span class="glay-btn">Call now</span></div>
<div class="glay-hero"><div class="glay-say"><span class="glay-hl">What you do and where you work</span>${lines}<span class="glay-acts"><span class="glay-btn inv">Call</span><span class="glay-btn ring">WhatsApp</span></span></div><div class="glay-ph">Photo of your team at work</div></div>
<div class="glay-row c3"><span class="glay-chip">Google reviews</span><span class="glay-chip">Years open</span><span class="glay-chip">Licences</span></div>
<span class="glay-h">Services and areas</span>
<div class="glay-row c3"><span class="glay-b">Servicing</span><span class="glay-b">Repairs</span><span class="glay-b">Installation</span></div>
<div class="glay-row c2"><span class="glay-b tint">Areas you cover</span><span class="glay-b tint">Prices from</span></div>
<div class="glay-ask"><span class="glay-hl">Request a quote</span><span class="glay-field">Name</span><span class="glay-field">Phone</span><span class="glay-btn inv">Send</span></div>
<div class="glay-dock"><span>Call</span><span>WhatsApp</span><span>Directions</span></div>`,
    'Example layout for a local service business. The phone number and WhatsApp come first, then services and areas, then a short quote form.'),

  // A professional firm (accounting): calm and word-led. No big photo: who you help, proof, services as a list, and the people.
  firm: frame('firm', 'professional firm', `<div class="glay-nav mid"><span class="glay-logo">Logo</span><span class="glay-menu"><span>Services</span><span>People</span><span>Guides</span><span>Contact</span></span></div>
<div class="glay-intro"><span class="glay-hl">Who you help and what you do for them</span>${lines}<span class="glay-btn">Book a consultation</span></div>
<div class="glay-row c3 marks"><span class="glay-mark">Licence</span><span class="glay-mark">Member body</span><span class="glay-mark">Years in practice</span></div>
<div class="glay-cols firm"><div class="glay-col"><span class="glay-h">Services</span><div class="glay-list"><span>Tax</span><span>Audit</span><span>Bookkeeping</span><span>Company secretary</span></div></div>
<div class="glay-col"><span class="glay-h">Partners</span><div class="glay-people"><span><i></i>Name and qualifications</span><span><i></i>Name and qualifications</span><span><i></i>Name and qualifications</span></div></div></div>
<div class="glay-quote">What a client says about working with you</div>
<span class="glay-h">Guides and updates</span>
<div class="glay-row c3"><span class="glay-b top">Guide</span><span class="glay-b top">Guide</span><span class="glay-b top">Update</span></div>
<div class="glay-b dk">Office, hours and contact</div>`,
    'Example layout for a professional firm. Who you help comes first, then licences and memberships, services as a list, and the people behind the firm.'),

  // A supplier or manufacturer selling to other businesses: a catalogue. Ranges down the side, products in a grid, quote form last.
  supplier: frame('supplier', 'supplier or manufacturer', `<div class="glay-nav"><span class="glay-logo">Logo</span><span class="glay-menu"><span>Products</span><span>Industries</span><span>Quality</span></span><span class="glay-btn">Request a quote</span></div>
<div class="glay-band"><span class="glay-hl">What you make and who buys it</span><span class="glay-stats"><span>Minimum order</span><span>Lead time</span><span>Delivery</span></span></div>
<div class="glay-cols side"><div class="glay-side"><span class="glay-h">Product ranges</span><span>Range one</span><span>Range two</span><span>Range three</span><span>Range four</span></div>
<div class="glay-grid"><span class="glay-prod"><i></i>Product</span><span class="glay-prod"><i></i>Product</span><span class="glay-prod"><i></i>Product</span><span class="glay-prod"><i></i>Spec sheet</span><span class="glay-prod"><i></i>Spec sheet</span><span class="glay-prod"><i></i>Spec sheet</span></div></div>
<div class="glay-certs"><span class="glay-h">Certificates and standards</span><span class="glay-seals"><span>Certificate</span><span>Certificate</span><span>Test report</span></span></div>
<div class="glay-b tint">Industries you supply</div>
<div class="glay-ask wide"><span class="glay-hl">Request a quote</span><span class="glay-field">Product</span><span class="glay-field">Quantity</span><span class="glay-btn inv">Send</span></div>`,
    'Example layout for a supplier or manufacturer. Product ranges and spec sheets fill the page, with certificates below and a quote form at the end.'),

  // A business with several branches: a finder. Pick an area, see the map and the list, then go to that branch's own page.
  branches: frame('branches', 'several branches', `<div class="glay-nav"><span class="glay-logo">Logo</span><span class="glay-menu"><span>Services</span><span>Branches</span><span>About</span></span></div>
<div class="glay-find"><span class="glay-hl">Find your nearest branch</span><span class="glay-pick">Choose an area</span></div>
<div class="glay-cols map"><div class="glay-map"><i></i><i></i><i></i><i></i><span>Map of every branch</span></div>
<div class="glay-brs"><div class="glay-br"><span class="glay-bn">Branch</span><span>Address and hours</span><span class="glay-btn">Call</span></div><div class="glay-br"><span class="glay-bn">Branch</span><span>Address and hours</span><span class="glay-btn">Call</span></div><div class="glay-br"><span class="glay-bn">Branch</span><span>Address and hours</span><span class="glay-btn">Call</span></div></div></div>
<span class="glay-h">The same services at every branch</span>
<div class="glay-row c4"><span class="glay-b">Service</span><span class="glay-b">Service</span><span class="glay-b">Service</span><span class="glay-b">Service</span></div>
<div class="glay-pages"><span class="glay-h">One page for each branch</span><span class="glay-links"><span>Branch page</span><span>Branch page</span><span>Branch page</span></span></div>
<div class="glay-b dk">Head office, careers and contact</div>`,
    'Example layout for a business with several branches. The branch finder comes first, then the map and list, then a page for each branch.'),
};
