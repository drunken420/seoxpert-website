// Parts of the guide /blog/restaurant-website-malaysia/ (W-374, 25 Dec 2026). Styles: src/styles/restaurant-layouts.css (classes start with grs).
// Plain HTML text, so Google and AI crawlers read every label. The site styles every <p>, <b>, <a> and <code> in a guide, so these use only <div> and <span>.
// Everything here is an example drawn for the guide. We have no restaurant client to show, and nothing here suggests one: no restaurant names, no places.
// No prices: a price is shown as the word "Price", never as a number.

// The same browser frame as the company guide's layouts (classes glay-*, src/styles/company-layouts.css).
const frame = (kind: string, label: string, body: string, caption: string) => `<figure class="glay glay-${kind}">
<div class="glay-win"><div class="glay-top"><span class="glay-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="glay-ex">Example: ${label}</span></div>
<div class="glay-pg">
${body}
</div></div>
<figcaption>${caption}</figcaption>
</figure>`;
const lines = '<span class="glay-t" aria-hidden="true"></span>';
const dish = (name: string, note: string) => `<span class="grs-dish"><span class="grs-dn">${name}</span><span class="grs-dp">Price</span><span class="grs-dd">${note}</span></span>`;

export const restaurantLayouts = {
  // The first screen on a phone: what a hungry person needs before they scroll.
  phone: `<figure class="grs">
<div class="grs-phone"><span class="grs-ear" aria-hidden="true"></span>
<div class="grs-scr">
<span class="grs-ex">Example: the first phone screen</span>
<div class="grs-top"><span class="glay-logo">Logo</span><span class="grs-open">Open now, until 10 pm</span></div>
<span class="grs-hl">Your name, the food you serve and your area</span>
<span class="grs-ph">Photo of the dish you are known for</span>
<div class="grs-acts"><span class="on">See the menu</span><span>Book a table</span><span>Directions</span><span>Order delivery</span></div>
<span class="grs-foot">Hours today · Address · Parking</span>
</div></div>
<figcaption>Example of a first phone screen. Whether you are open, what you serve, where you are and four buttons, all before the first scroll.</figcaption>
</figure>`,

  // A menu written as text: sections, dish names, a short description and a price for every dish.
  // Not called "menu": the class glay-menu is the small navigation row inside the drawings, and it squeezed the whole figure.
  menu: frame('dishes', 'a menu written as text', `<div class="grs-tabs"><span class="on">Mains</span><span>Sides</span><span>Drinks</span><span>Desserts</span></div>
<div class="grs-cols"><div class="glay-col"><span class="glay-h">Mains</span><div class="grs-list">${dish('Dish name', 'What is in it, in one line')}${dish('Dish name', 'Spicy · Contains nuts')}${dish('Dish name', 'Vegetarian')}</div></div>
<div class="glay-col"><span class="glay-h">Drinks</span><div class="grs-list">${dish('Drink name', 'Hot or iced')}${dish('Drink name', 'Size')}</div></div></div>
<div class="glay-b tint">Menu last updated: the date · Prices in ringgit</div>`,
    'Example of a menu page. Every dish has a name, a short description and a price as typed text, in sections a customer can jump between.'),

  // One page: everything a small cafe needs, in the order people ask for it.
  one: frame('one', 'a one-page cafe website', `<div class="glay-nav"><span class="glay-logo">Logo</span><span class="glay-btn">Book a table</span></div>
<div class="glay-hero"><div class="glay-say"><span class="glay-hl">What you serve and where</span>${lines}<span class="glay-acts"><span class="glay-btn inv">Menu</span><span class="glay-btn ring">Directions</span></span></div><div class="glay-ph">Photo of your food</div></div>
<div class="glay-row c3"><span class="glay-chip">Open now</span><span class="glay-chip">Dine in</span><span class="glay-chip">Delivery</span></div>
<span class="glay-h">Menu, typed out with prices</span>
<div class="glay-row c2"><span class="glay-b">Food</span><span class="glay-b">Drinks</span></div>
<div class="glay-row c2"><span class="glay-b tint">Opening hours and holiday hours</span><span class="glay-b tint">Map, parking and how to get here</span></div>
<span class="glay-h">Photos of the place</span>
<div class="glay-row c3"><span class="glay-b top">Inside</span><span class="glay-b top">Outside</span><span class="glay-b top">Dishes</span></div>
<div class="glay-dock"><span>WhatsApp</span><span>Call</span><span>Delivery apps</span></div>`,
    'Example layout for a one-page cafe website. Menu, hours, map and photos sit on one page, with the booking buttons always in reach.'),

  // Five pages: each one answers a search of its own.
  five: frame('five', 'a five-page restaurant website', `<div class="glay-nav"><span class="glay-logo">Logo</span><span class="glay-menu"><span>Home</span><span>Menu</span><span>Events</span><span>About</span><span>Visit us</span></span></div>
<div class="grs-pages"><span class="grs-pg"><span class="grs-pn">Home</span><span>Open now, your best dish, the main buttons</span></span>
<span class="grs-pg"><span class="grs-pn">Menu</span><span>Every dish as text, with prices and sections</span></span>
<span class="grs-pg"><span class="grs-pn">Events and catering</span><span>Group sizes, set menus, how to enquire</span></span>
<span class="grs-pg"><span class="grs-pn">About</span><span>Your story, your kitchen, your certificates</span></span>
<span class="grs-pg"><span class="grs-pn">Visit us</span><span>Hours, map, parking, booking, delivery links</span></span></div>
<div class="glay-b dk">The same hours, address and booking button at the foot of every page</div>`,
    'Example layout for a five-page restaurant website. Each page has one job, and the hours, address and booking button repeat on every page.'),
};
