// Every fixed sentence of the website check (2026-12-25, private step 1), and the names of the AI search readers.
// src/lib/site-check.js decides WHICH sentence is used. No sentence is written anywhere else, and no AI writes any.
// Rules for these words: plain English for a business owner, true for what the rule can prove (it reads one page, before any scripts run),
// no ranking promise, no outside tool names, no jargon without its plain word. scripts/check-site-check.mjs holds them to that.
// {braces} are filled with values read from the website. They are cleaned and cut first (plain() in site-check.js), and escaped where they are shown.

/** Names of the robots that read websites for AI SEARCH answers, each read on that company's own page on the date below.
    Only these count for "AI search tools are shut out". Robots that collect text to train AI (GPTBot, ClaudeBot, Google-Extended, CCBot and others)
    are the owner's own choice and never a finding. Left out as well: robots that open a page because one person asked (ChatGPT-User, Perplexity-User
    and others: most say robots.txt may not apply to them), and Googlebot, Bingbot and Applebot, which serve ordinary search too.
    Look at the pages again when a company changes its names, and move the date.
      OAI-SearchBot      https://developers.openai.com/api/docs/bots
      Claude-SearchBot   https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
      PerplexityBot      https://docs.perplexity.ai/docs/resources/perplexity-crawlers
      Meta-WebIndexer    https://developers.facebook.com/documentation/sharing/webmasters/web-crawlers
      Amzn-SearchBot     https://developer.amazon.com/docs/amazonbot/amazonbot
      DuckAssistBot      https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot
      MistralAI-Index    https://docs.mistral.ai/robots
    Google's AI answers have no name of their own: Googlebot serves them (https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers). */
export const aiReaders = {
  checked: '2026-12-25',
  names: ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'Meta-WebIndexer', 'Amzn-SearchBot', 'DuckAssistBot', 'MistralAI-Index'],
};

/** Other robots that owners may know by name. When robots.txt shuts out many, these are named first. */
export const knownRobots = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Baiduspider', 'bingbot', 'YandexBot', 'Applebot', 'facebookexternalhit', 'CCBot', 'Bytespider'];

/** The problems. `small` marks polish. Three parts, always in this order: what we saw, why it matters, how to fix it. */
export const findings = {
  no_https: {
    title: 'Your website does not open on a secure address',
    saw: 'https://{host}/ {value}. The plain http:// address did open.',
    why: 'Browsers mark a page like this "Not secure", and some visitors leave when they see that. Google prefers secure pages too.',
    how: 'Open https://{host}/ yourself first. If it does not open for you either, ask your hosting company to switch on a security certificate (SSL). Many include it at no extra cost. Then forward every http:// address to https://.',
  },
  https_back: {
    title: 'Your secure address sends people back to the plain one',
    saw: 'https://{host}/ forwards to {final}, which is not secure.',
    why: 'Browsers mark the page "Not secure", and some visitors leave when they see that. Google prefers secure pages too.',
    how: 'Turn the forward around: every http:// address should go to https://, and never back. Your hosting company can change this in a few minutes.',
  },
  cert_bad: {
    title: 'Your security certificate has a problem',
    saw: 'The certificate on https://{host}/ {reason}.',
    why: 'Browsers stop visitors with a full-page warning before they see your website.',
    how: 'Ask your hosting company to put a new certificate on {host} and to switch on automatic renewal, so it does not run out again.',
  },
  cert_name: {
    title: 'One of your two addresses has a certificate problem',
    saw: 'The certificate on https://{host}/ {reason}. Your website itself opens at {final}.',
    why: 'People who open the first address directly can get a security warning instead of your website.',
    how: 'Ask your hosting company for a certificate that covers {advice}',
  },
  https_typed: {
    title: 'One of your addresses does not open securely',
    saw: 'https://{host}/ {value}. Your website itself opens at {final}.',
    why: 'Browsers often try the secure address first, so people who type {host} can see an error instead of your website.',
    how: 'Ask your hosting company to put a security certificate on {host} as well, and to forward that address to {final}.',
  },
  http_open: {
    title: 'Your website also opens without the lock (http://)',
    saw: 'http://{host}/ opened and did not forward to the secure address (https://).',
    why: 'Anyone who follows an old http:// link gets a page that browsers mark "Not secure". Your website can also be found under two addresses.',
    how: 'Switch on "force HTTPS" (or "always use HTTPS") in your hosting or website settings, so every http:// address forwards to https:// for good (a 301 forward).',
  },
  noindex: {
    title: 'Your home page asks Google not to show it',
    saw: 'The page carries a "noindex" instruction {where}.',
    why: 'Google follows that instruction and leaves the page out of its results.',
    how: 'Remove the instruction, or turn off "hide from search engines" in your website settings. It is often left on from the time a website was being built.',
  },
  robots_google: {
    title: 'Your robots.txt file shuts Google out',
    saw: 'The file has the line "{rule}" for {agent}, and that covers your home page.',
    why: 'Google is not allowed to read your home page, so it cannot see what you offer.',
    how: 'Change that line in robots.txt so it only covers parts you really want to keep out, such as an admin area. An empty "Disallow:" line lets Google read everything.',
  },
  robots_down: {
    title: 'Your robots.txt file answered with an error',
    saw: 'When our reader asked for {address}, the answer was error {n}.',
    why: 'Google reads this file first. As long as it gets an error there, it can stop reading your website.',
    how: 'Open that address in your own browser. If you see an error too, ask your hosting company to repair it. A website without this file should answer "not found" (404), and that is fine.',
  },
  google_host: {
    title: 'The rules at this address keep Google out',
    saw: 'The robots.txt file there has the line "{rule}" for {agent}, and that covers your home page.',
    why: 'Google is not allowed to read your home page, so it cannot see what you offer.',
    how: 'That file belongs to the company behind the address, not to you. Ask that company whether Google can read your page, or use a web address of your own.',
  },
  canonical_other: {
    title: 'Your home page names another website as the main version',
    saw: 'The main-version tag (canonical) points to {value}.',
    why: 'The tag asks Google to show that address instead of this one.',
    how: 'If this is the website people should find, change the tag to {main}. It is usually in the SEO settings of your home page.',
  },
  phone_none: {
    title: 'Your home page is not set up for phone screens',
    saw: 'The page has no setting that fits it to a phone screen (the viewport tag). {value}',
    why: 'Phones then show the computer version shrunk down, and people have to zoom in to read. Google also looks at your pages the way a phone does.',
    how: 'Ask whoever looks after your website to add the viewport tag with "width=device-width", then look at the page on your own phone. If it still looks tiny, choose a newer design that fits phones by itself.',
  },
  title_missing: {
    title: 'Your home page has no title',
    saw: 'The title of the page is empty or missing.',
    why: 'The title is usually the blue line people see on Google. Without one, Google has to make something up from the page.',
    how: 'Write a title of 20 to 65 characters: what you sell and your area first, your name last.',
  },
  title_filler: {
    title: 'Your page title says nothing about your business',
    saw: 'The title is "{value}".',
    why: 'The title is usually the blue line people see on Google. This one does not say who you are or what you sell.',
    how: 'Write a title of 20 to 65 characters: what you sell and your area first, your name last.',
  },
  title_name_only: {
    title: 'Your page title is only your name',
    saw: 'The title is "{value}".{same}',
    why: 'The title is usually the blue line people see on Google. People who do not know your name yet look for what you sell and where.',
    how: 'Put your area in front of your name, and what you sell if your name does not say it yet. Keep the title between 20 and 65 characters.',
  },
  title_tiny: {
    title: 'Your page title is very short',
    saw: 'The title is "{value}" ({n} characters). A good length is 20 to 65.{wide}',
    why: 'The title is usually the blue line people see on Google. This one leaves most of that line empty.',
    how: 'Write a title of 20 to 65 characters: what you sell and your area first, your name last.',
  },
  title_short: {
    title: 'Your page title is short', small: true,
    saw: 'The title is "{value}" ({n} characters). A good length is 20 to 65.{wide}',
    why: 'The title is usually the blue line people see on Google. There is room for a few more words.',
    how: 'Use the room for what is still missing: what you sell, your area, what makes it special, and your name at the end.',
  },
  title_long: {
    title: 'Your page title is too long', small: true,
    saw: 'The title has {n} characters: "{value}". A good length is 20 to 65.{wide}{twice}',
    why: 'Google usually cuts long titles, so people may not see the end of yours.',
    how: 'Make it shorter. What you sell and your area belong at the front, your name at the end.',
  },
  desc_missing: {
    title: 'Your home page has no description{own} for Google',
    saw: 'The description (the meta description) {value}.',
    why: 'Google can show it as the text under your title. Without one, Google always picks words from the page by itself.',
    how: 'Write 70 to 170 characters that say what you offer, where, and why people choose you. It goes in the SEO settings of your home page. If your website builder has no place for it, leave it.',
  },
  desc_short: {
    title: 'Your description for Google is {very}short', small: true,
    saw: 'The description has {n} characters: "{value}". A good length is 70 to 170.{wide}',
    why: 'Google can show it as the text under your title. There is room to say more.',
    how: 'Add what you offer, where, and one reason to choose you.',
  },
  desc_long: {
    title: 'Your description for Google is too long', small: true,
    saw: 'The description has {n} characters. It starts with "{value}". A good length is 70 to 170.{wide}',
    why: 'Google usually cuts long descriptions, so people may not see the end of yours.',
    how: 'Put the most important words first and cut it to under 170 characters{half}.',
  },
  no_text: {
    title: 'Your words only appear after scripts run',
    saw: 'Before any scripts run, the page holds {n}{value}.',
    why: 'Google can run scripts, but not every reader does. A simple reader, such as some AI search tools, sees an almost empty page.',
    how: 'Send this line to whoever built your website: "Please send the finished page from the server (server rendering or static pages), so the words are there before any script runs."',
  },
  script_forward: {
    title: 'Your home page only forwards visitors with a script',
    saw: 'The page at {final} is almost empty. A script on it sends visitors on to another address.',
    why: 'A reader that does not run scripts stops at the empty page and never sees your website.',
    how: 'Ask your hosting company to forward the address on the server (a 301 forward), or to show your website on this address itself.',
  },
  framed: {
    title: 'Your home page only shows another page inside a frame',
    saw: 'The page itself holds {n}. What visitors see is another page inside a frame.',
    why: 'Google can count those words for the other address, not for yours. On phones, a framed page often does not fit the screen.',
    how: 'Move the website to your own address, or have your address forward to it (a 301 forward) instead of framing it.',
  },
  thin_text: {
    title: 'We found almost no words in your home page',
    saw: 'We counted {n} in the page itself, before any scripts run.',
    why: 'Google and AI search tools need words to understand what you offer. Words inside a picture are much harder for them to read.',
    how: 'Add a few short paragraphs as real text: what you sell, who it is for, where you are and how to order.{script}',
  },
  html_heavy: {
    title: 'The code of your home page is very big',
    saw: 'We stopped reading at 1 MB and the page was not finished. {value}',
    why: 'A phone has to load and work through all of it before the page is ready.',
    how: 'The usual cause is pictures or styles pasted into the page code. Ask whoever looks after your website to move them into their own files, and to make the pictures smaller.',
  },
  h1_none: {
    title: 'Your home page has no main heading',
    saw: 'We found no main heading (H1) with words in it.',
    why: 'One clear main heading tells visitors and Google at a glance what the page is about.',
    how: 'Turn the line that says what you offer into the main heading (H1, or "Heading 1" in your website editor).',
  },
  h1_many: {
    title: 'Your home page has {least}{n} main headings', small: true,
    saw: 'We counted {least}{n} headings marked as the main one (H1){value}.',
    why: 'When several main headings compete, the most important line does not stand out.',
    how: 'Keep one main heading that says what you offer. Mark the others as smaller headings (H2 or H3).',
  },
  h1_filler: {
    title: 'Your main heading does not say what you offer', small: true,
    saw: 'The only main heading (H1) on the page is "{value}".',
    why: 'The main heading tells visitors and Google at a glance what the page is about. This one could stand on any website.',
    how: 'Let the main heading say what you offer and where. The other line can stay as a smaller heading (H2 or H3).',
  },
  sitemap_missing: {
    title: 'We did not find a list of your pages (a sitemap)', small: true,
    saw: 'We looked in the usual places and found none. {value}',
    why: 'A sitemap helps Google find new pages, and pages that few others link to. A small website with every page in its menu can do without.',
    how: 'Many website builders have a switch for it in the SEO settings. If yours has none, ask whoever made your website to add a sitemap and to name it in robots.txt.',
  },
  ai_blocked: {
    title: 'Your robots.txt file shuts out AI search tools',
    saw: 'The file keeps out: {value}.',
    why: 'These readers fetch pages for AI search answers. When they are shut out, those tools cannot read your website, so they are less likely to mention it.',
    how: 'If you want to be found there, remove the lines that shut these readers out. You can still keep out the robots that only collect text to train AI.',
  },
  canonical_http: {
    title: 'Your page names the address without the lock as its main one', small: true,
    saw: 'The main-version tag (canonical) points to {value}, but the page opens on the secure address.',
    why: 'The tag tells Google which address to show. This one asks for the address that browsers mark "Not secure".',
    how: 'Change http:// to https:// in the tag. It often follows by itself when you set your website address to https:// in the website settings.',
  },
  canonical_broken: {
    title: 'The main address in your page code is written wrong',
    saw: 'The main-version tag (canonical) says "{value}". {means}',
    why: 'The tag tells Google which address to show. Written like this, it most likely leads nowhere.',
    how: 'Write the whole address in the tag: {main}. It is usually in the SEO settings of your home page.',
  },
  canonical_missing: {
    title: 'Your home page does not name its main address', small: true,
    saw: 'There is no main-version tag (canonical) on the page.',
    why: 'The same page can often be opened under more than one address. The tag tells Google which one to show.',
    how: 'Add the tag with {main} as the address. Many website builders do it by themselves or have a switch in the SEO settings. If yours has no place for it, leave it.',
  },
  lang_missing: {
    title: 'Your home page does not say which language it is in', small: true,
    saw: 'The page has no language setting (the lang tag).',
    why: 'Screen readers use it to pronounce your words, and browsers use it to offer a translation.',
    how: 'Set the language of the website, for example "en" for English, "ms" for Malay or "zh" for Chinese.',
  },
  lang_wrong: {
    title: 'The language setting of your home page is wrong', small: true,
    saw: 'The language setting (the lang tag) says "{value}". {means}',
    why: 'Screen readers use it to pronounce your words, and browsers use it to offer a translation.',
    how: 'Change it in the language settings of your website. {right}',
  },
  alt_missing: {
    title: 'Most of your pictures have no description', small: true,
    saw: '{n} of the {all} pictures in the page have no description (alt text).',
    why: 'People who cannot see the picture hear the description instead, and Google uses it to understand the picture.',
    how: 'Add a few words to each picture that say what it shows. Start with the pictures of what you sell.',
  },
};

/** Two results that end the check early: fix this first, nothing else can be seen until then. */
export const fixFirst = {
  error: {
    title: 'Your home page answers with an error',
    saw: 'When our reader asked for {final}, your website answered with error {n}.',
    why: 'If visitors and Google get the same answer, they cannot see your website at all.',
    how: 'Open the address in your own browser. If you see an error too, ask your hosting company what stopped the page. If it opens fine, your website may be blocking small checking programs like ours.',
  },
  nowhere: {
    title: 'This web address is not connected to a website',
    saw: 'When our reader asked for {final}, the answer was "Error {n}". It means that this address points nowhere.',
    why: 'Visitors and Google get an error at this address instead of your website.',
    how: '{value} If you changed something today, wait an hour and check again. Otherwise ask whoever looks after your web address (your domain) to connect it in the DNS settings.',
  },
  switched_off: {
    title: 'Your website looks switched off',
    saw: 'When our reader asked for {final}, the answer was error {n}, on a page from the company your website is built with.',
    why: 'If visitors and Google get the same answer, they cannot see your website at all.',
    how: 'Log in where you built your website. Check that the website is switched on and that your plan is still running.',
  },
  circle: {
    title: 'Your address keeps forwarding',
    saw: '{host} kept sending our reader from one address to the next, and no page came.',
    why: 'Google can get stuck in the same circle, and so can visitors.',
    how: 'Ask your hosting company to look at the forwarding rules. Usually two of them send people back and forth, for example with www. and without.',
  },
  https_dead: {
    title: 'Your website does not open',
    saw: 'http://{host}/ forwards to the secure address, and the secure address did not open for our reader.',
    why: 'If visitors get the same result, they cannot see your website at all.',
    how: 'Ask your hosting company to check the security certificate and the secure address (https).',
  },
};

/** Lines that are only a hint. They can never be a top problem. */
export const looks = {
  other_address: '{host} forwards to {final}. This report is about the page that opened there.',
  says_soon: 'Your page says "{value}". If that is about your website and it is open already, take it away.',
  typed_silent: '{value} did not answer our reader this time, but your website opened at {final}. Open the first address yourself to see whether it works.',
  contact_none: 'We did not see a phone, WhatsApp or email link, or a contact form, in the page itself. A chat box or a button that opens WhatsApp is fine too. If your page has none of these, add a link that people can tap.',
  contact_text: 'We saw {value} on the page, but only as text. Make it a link, so people can tap it instead of typing it over.',
  title_two: 'The code of your home page has {n} titles. Browsers show the first one, so that is the one we judged: "{value}". Keep the better one and remove the rest.',
  files_shut: 'Your robots.txt lets Google read this page, but the line "{rule}" keeps it away from some of the styles or pictures on it. Google may then not see the page the way visitors do. Ask whoever looks after your website to take that line out.',
  desc_two: 'Your home page has {n} descriptions for Google. We judged the best one, which starts with "{value}". Keep that one and remove the rest.',
  h1_long: 'Your main heading (H1) is a whole paragraph: "{value}". One short line works better.',
  title_same: 'Your page title holds little more than the name of your website: "{value}". If that does not say what you sell and where, add it.',
  title_over: 'Your page title has {n} characters: "{value}".{wide} That is just over 65, so Google may cut the last few. It is fine as long as the important words are in front.',
  desc_over: 'Your description for Google has {n} characters.{wide} That is just over 170, so Google may cut the last few. It is fine as long as the important words are in front.',
  builder_fields: 'We found no {value}. As far as we know, your website builder has no place for {those}, so there is nothing for you to fix there.',
  alt_empty: '{count} have no description (alt text). That is fine for decoration. Give the photos of your work or products a few words.{vague}',
  alt_none: 'None of the {all} pictures has a description (alt text). Give the photos of your work or products a few words.',
  alt_vague: '{count} have a description that says nothing, such as "{value}". Your website may fill that in by itself. If you can change it, say what the picture shows.',
  alt_same: '{count} have the same description: "{value}". Say what each one shows.',
  lang_other: 'The page says it is in {value}, but most of its words look {real}. Browsers can then offer the wrong translation, and screen readers use the wrong voice. If it is {real}, change the language setting to "{code}". If your website has no place for it, leave it.',
  heavy_builder: 'The code of this page is over 1 MB. Your website builder writes most of it, so you cannot shorten it by hand. Fewer sections, galleries and add-ons on the home page help.',
  chain: 'Our reader could not follow the security certificate to its end. Often only its middle part is missing: most browsers fill that in, but some apps and older phones show a warning. It can also mean that browsers do not trust it. Your hosting company can check it.',
  canonical_sister: 'The main-version tag points to {value}, an address with a similar name. That is fine if it is the one you want Google to show.',
  canonical_inner: 'The main-version tag points to {value}, another address on your website. That is fine if Google should show that one instead of this one. If you do not know that address, change the tag to {main}.',
  phone_other: 'We saw no phone-screen setting on this version of the page, but its code suggests that there is a separate version for phones. Open your website on a phone and check that it fits and has the lock (https://).',
  phone_sent: 'We saw no phone-screen setting on this version of the page. Its code sends phones to {value}{lock}. Open your website on a phone and check that everything fits.',
  ai_with_google: 'The same line in robots.txt also shuts out AI search tools.',
  ai_host: 'The rules at this address (robots.txt) shut out AI search tools: {value}. They belong to the company behind the address, so you cannot change them yourself.',
  ai_too: 'Your robots.txt file also shuts out AI search tools: {value}.',
};

/** Good to have, never a problem. */
export const extras = {
  ld_none: 'Facts for search engines (structured data): a small block of code that tells Google your business name and, if customers visit you, your address and opening hours. We saw none on this page. If your website has no place for it, leave it.',
  share_none: 'A picture for sharing: the picture people see when your link is sent in a chat or posted. The page does not name one.',
  llms_none: 'An AI ranking file (llms.txt): an optional short text that introduces your website to AI tools. We did not find one. If your website has no place for it, leave it.',
};

/** One line for each check that is fine. */
export const passes = {
  opens: 'Your home page opens',
  secure: 'It opens on a secure address (https)',
  google_tag: 'Nothing on the page hides it from Google',
  google_robots: 'Your robots.txt file lets Google in',
  google_robots_host: 'The rules at this address (robots.txt) let Google in',
  google_robots_bare: 'There are no rules (robots.txt) at this address. That is fine: Google may read everything',
  google_robots_none: 'You have no robots.txt file with rules. That is fine: Google may read everything',
  main_version: 'Your page names its main address: {value}',
  phone: 'The page has the setting that fits it to a phone screen',
  title: 'The page title has a good length: "{value}"',
  description: 'The description for Google has a good length',
  words: 'Your words are in the page itself, before any scripts run',
  weight: 'The page code is under 1 MB',
  heading: 'The page has one main heading',
  heading_is: 'The page has one main heading: "{value}"',
  sitemap: 'There is a list of your pages (a sitemap)',
  ai: 'Nothing shuts the AI search tools we know of out',
  ai_others: 'The AI search tools we know of may read your page. Your robots.txt shuts out {value}. That is fine if you chose it',
  language: 'The page says which language it is in',
  pictures: '{n} of the {all} pictures have a description',
  pictures_all: 'All {all} pictures have a description',
  picture: 'The picture on the page has a description',
};

/** The same checks when we could not see enough to judge. Never guessed. */
export const unchecked = {
  secure: 'Does the plain address forward to the secure one?',
  google_tag: 'Is the page hidden from Google by a tag?',
  google_robots: 'Does robots.txt let Google in?',
  main_version: 'Does the page name its main address?',
  phone: 'Is the page set up for phone screens?',
  title: 'The page title',
  description: 'The description for Google',
  words: 'Are your words in the page itself?',
  weight: 'The size of the page code',
  heading: 'The main heading',
  sitemap: 'Is there a list of your pages (a sitemap)?',
  ai: 'Does robots.txt let AI search tools in?',
  language: 'The language setting',
  pictures: 'Do the pictures have descriptions?',
  llms: 'Is there an AI ranking file (llms.txt)?',
  contact: 'Can people reach you from this page with one tap?',
  facts: 'Are there facts for search engines (structured data)?',
};

const byHand = 'Message us and we will look at your website by hand.'; // Suhen, 2026-12-25 (card W-381): "Yes, offer it (recommended)"
/** When there is no report. One honest heading and one way forward. */
export const stops = {
  empty: { title: 'No address yet', text: 'Please type your website address first. For example: example.com' },
  not_address: { title: 'That is not a website address', text: 'That does not look like a website address. Check the spelling and try again. For example: example.com' },
  private: { title: 'We cannot check that address', text: 'Please enter a public website address, like example.com.' },
  ours: { title: 'We cannot check that address', text: "That address cannot be checked. Please type your own website's address, like example.com." },
  own_home: { title: 'That is our own website', text: 'We hold our own home page to this same list before every release. Please type your own website address.' },
  social: { title: 'That is not your own website', text: 'That is {name} page, not your own website, so there is nothing we can check there. No website of your own yet? See what a first website involves.' },
  social_forward: { title: 'Your address leads to a page that is not yours', text: '{host} forwards to {name} page. There is no website of your own there to check yet. See what a first website involves.' },
  file: { title: 'That is a file, not a web page', text: "That address is a file, not a web page. Please enter your website's home page, like example.com." },
  not_found: { title: 'We could not find that website', text: 'We could not find a website at {host}. Check the spelling and try again, with www. in front and without it.' },
  no_answer: { title: 'We could not reach your website', text: 'Your website did not answer our reader, so we could not read the page. That does not have to mean that visitors have the same trouble, and it may be over in a few minutes. ' + byHand },
  slow: { title: 'Your website took too long to answer', text: 'Your website took more than 8 seconds to answer, so we could not read it. That is a problem in itself: many visitors leave before then. Please try again in a few minutes.' },
  blocked: { title: 'Your website turned our reader away', text: "Your website's security blocked our check, so we could not see the page. Real visitors and Google are usually let through. We do not guess, so there is no top 3 to show. " + byHand },
  keeps_out: { title: 'This website asks readers to stay out', text: 'This website asks our checker to stay out, so we stopped.' },
  robots_error: { title: 'We left this website alone', text: 'Its robots.txt file answered with an error. For a reader that nobody asked to come, that means "please stay out for now".' }, // the team command only
  robots_silent: { title: 'We left this website alone', text: 'Its robots.txt file did not answer. For a reader that nobody asked to come, that means "please stay out for now", so we did not open the home page.' }, // the team command only
  login: { title: 'This page asks for a login', text: 'This page asks for a login, so we cannot see what your visitors see. Please enter your public home page.' },
  holding: { title: 'There is almost nothing here yet', text: 'This is a "coming soon" page or an almost empty one, so there is little to check. If your website should be open by now, switch that page off, or ask whoever looks after your website why it is there.' },
  suspended: { title: 'Your website is switched off right now', text: 'What opened is a page from the hosting company. It says that the account is suspended, or that the website or its address has expired. Ask the hosting company why, and check again when your website is back.' },
  parked: { title: 'There is no website at this address yet', text: 'This page comes from the company that holds the web address, not from a website. If you have a website, have your web address (your domain) connected to it.' },
  lost_forward: { title: 'Your address forwards to an address that does not exist', text: '{host} forwards to {value}, and we could not find that address. Ask whoever looks after your website to look at that forward.' },
  bad_forward: { title: 'Your address forwards to a wrong address', text: 'Your website sends people on to an address that is not public or not written correctly, so no page can open there. Ask whoever looks after your website to look at that forward.' },
  cookie: { title: 'Your website kept sending our reader around', text: 'Your website seems to want a cookie before it shows the page. Our reader keeps none, so we could not see what your visitors see. They usually notice nothing. ' + byHand },
  unreadable: { title: 'We could not read the answer', text: 'Your website answered, but our reader could not read the page it sent. That may be over in a few minutes. ' + byHand },
  stopped_here: { title: 'This computer blocked the visit', text: 'The protection on this computer blocked the website. Leave it alone: do not look for another way to it.' }, // the team command only
  broken: { title: 'The check is not working right now', text: 'Something on our side went wrong. ' + byHand },
};

/** What a certificate can have wrong, after "The certificate on https://example.com/ ...". */
export const certReasons = {
  expired: 'has run out',
  name: 'was made for another address',
  unknown: 'does not come from a company that browsers trust',
  other: 'did not pass our check',
};

/** Languages in plain words. The check can tell English, Malay, Chinese and Tamil apart by their words or letters. */
export const tongues = { en: 'English', ms: 'Malay', id: 'Indonesian', zh: 'Chinese', ta: 'Tamil', ja: 'Japanese', ko: 'Korean', ar: 'Arabic' };

/** The long codes of the same languages. Browsers know them too, so they are no mistake. */
export const longCodes = { eng: 'en', msa: 'ms', may: 'ms', zsm: 'ms', zho: 'zh', chi: 'zh', cmn: 'zh', yue: 'zh', ind: 'id', tam: 'ta', jpn: 'ja', kor: 'ko', ara: 'ar' };

/** What people write in the language setting by mistake: [what it really means, the code they mean]. `real` marks codes that do belong to another language:
    those only count when the words on the page are clearly in English, Malay or Chinese. (ISO 639: https://www.loc.gov/standards/iso639-2/php/code_list.php) */
const country = 'That is a country, not a language.', word = 'Browsers only understand the short code of a language.';
export const langMistakes = {
  my: { means: 'That is the code for Burmese.', right: 'ms', real: true }, bm: { means: 'That is the code for Bambara, a language of West Africa.', right: 'ms', real: true },
  tw: { means: 'That is the code for Twi, a language of West Africa.', right: 'zh', real: true }, ch: { means: 'That is the code for Chamorro, a language of Guam.', right: 'zh', real: true },
  kr: { means: 'That is the code for Kanuri, a language of West Africa.', right: 'ko', real: true }, sg: { means: 'That is the code for Sango, a language of Central Africa.', right: 'en', real: true },
  uk: { means: 'That is the code for Ukrainian.', right: 'en', real: true },
  cn: { means: country, right: 'zh' }, hk: { means: country, right: 'zh' }, jp: { means: country, right: 'ja' }, us: { means: country, right: 'en' },
  zxx: { means: 'That means "no language".' }, und: { means: 'That means "not known".' }, mul: { means: 'That means "several languages".' }, mis: { means: 'That means "another language".' },
  english: { means: word, right: 'en' }, malay: { means: word, right: 'ms' }, melayu: { means: word, right: 'ms' }, bahasa: { means: word, right: 'ms' }, chinese: { means: word, right: 'zh' }, mandarin: { means: word, right: 'zh' },
  other: { means: word },
};

export const heads = {
  // Pieces of a "what we saw" line
  wide: ' A Chinese, Japanese or Korean character takes the room of two letters, so we count this as {n}.',
  codeOnly: 'That is the code alone, without any pictures.',
  pasted: 'Photos are pasted into the code itself: {n}, and they take up {part}% of what we read.',
  robotsSilent: 'Your robots.txt does not name one either.',
  noRobots: 'There is no robots.txt that names one.',
  robotsNames: 'Your robots.txt names {value}, but no sitemap opened there.',
  setLanguage: 'The code for {name} is "{code}".',
  anyLanguage: 'Examples are "en" for English, "ms" for Malay and "zh" for Chinese.',
  sameWords: ' Those are the same words as in your web address or your website name.',
  leftWords: ' The rest is example text that came with the website.',
  twice: ' It holds the same words twice.',
  half: ' (about 85 Chinese characters)',
  readAs: 'That does not start with https://, so it is read as {value}.',
  readTwice: 'It has a second http:// or https:// in it, so it is read as {value}.',
  noAddress: 'That is not a web address.',
  lockUnseen: 'Does your website open on a secure address (https)? Our reader got no answer there this time, and read the plain http:// page.',
  oddPort: 'The number behind the colon makes it another address than the one your website opens at.',
  byScript: ' If you see more words than that in your browser, a script adds them. Then ask whoever built your website to send the finished page from the server instead.',
  onceSafe: ' (once that address works)',
  coverBoth: 'both addresses, with www. and without, and to forward one to the other.',
  coverToo: '{host} as well, and to keep the forward to {final}.',
  tryOther: 'Try {value} too: one of the two may work.',
  noLock: ', an address without the lock (https://)',
  vague: ' Others only say something like "{value}".',
  cutOff: ' (we stopped reading at 1 MB)',
  maybe: ' A script may still change this, so check what your browser shows.',
  // Headings of the report
  three: '3 things to fix first',
  two: 'We found 2 things to fix',
  one: 'We found 1 thing to fix',
  none: 'Your home page passes the basics',
  threeText: 'We read your home page. Start with these three, in this order.',
  fewText: 'Nothing else we checked on this page needs fixing.',
  fewPartly: 'Nothing else we could check on this page needs fixing.',
  fewLooks: 'Nothing else we checked needs fixing, but there is something under "Worth a look".',
  polish: 'Your home page is in good shape',
  polishText: 'We only found small things to polish.',
  noneLooks: 'There is something under "Worth a look".',
  partly: 'We found nothing to fix in what we could check',
  partlyText: 'Some important things could not be checked this time. They are at the end of this report.',
  noneText: 'This check reads one page. The next gains are usually deeper: your other pages, the keywords you aim for, and the links to your website.',
  first: 'Fix this first',
  firstText: 'Nothing else can be checked until your home page opens.',
  small: 'Small fix',
  saw: 'What we saw', why: 'Why it matters', how: 'How to fix it',
  more: 'After those', passed: 'What looks fine', looks: 'Worth a look', extras: 'Good to have', unchecked: 'Not checked this time',
  end: 'This check reads one page: your home page. It is a first look, not a full audit, and it cannot promise rankings.',
};
