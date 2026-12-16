# SEOXpert website (seoxpert.my)
Every AI must also follow C:\Websites\hq\standards\WEBSITE-STANDARDS.md (section 0: pages fluid from 360 to 1920 px, checked with pictures at 360/768/1280/1920 before any preview or go-live).

Read this file and [relevant history](docs/agents-history.md) before edits. Date new decisions here.

## Shared rules
Sync shared edits with `C:\Websites\seoxpert\business\AGENTS.md` and all SEOXpert repos. Repo rules win.
- Use plain words and one summary. Give one step per message with exact clicks or text and what to expect.
- Clarify vague feedback using Suhen's question rules.
- Ask before deleting, overwriting, first push, merges, deploys, DNS, Stripe or Cloudflare changes.
- For approval, send a live pages.dev preview and pictures, never only a PR.
- Git: `drunken420` <`350644280+drunken420@users.noreply.github.com`>.
- Each change needs a new branch, PR and passing tests. `main` deploys to Cloudflare Pages; if live looks stale, check the Pages deploy log.
- Only the owning manager thread merges, and only after Suhen's literal 'go live'.
- Ask before price changes. Match `src/data/packages.ts` to xpertinsight's `lib/prices.js`.

### Wording
See `C:\Websites\seoxpert\business\HANDOVER.md` §3.
- Use product names often in copy, kickers and visuals. Never say "XpertCare" or call XpertCore an "AI website builder".
- Never say "ready-made", "unhackable" or "100% secure". Use "no admin login" only for sites we build and manage.
- Sign customer emails "The Founder, SEOXpert". Don't name outside tools to customers.
- Use English except on the approved Malay privacy page. Ban the old phone number and Ara Damansara address. Never use hello@ (Suhen 2026-12-08); automatic emails send from orders@seoxpert.my.
- Use `[PLACEHOLDER]` and ask for missing clients, reviews, results, stats or prices. Mark drafts `[DRAFT]`.
- Call demos "example". Never invent demo numbers. Never say "made up", "made-up", "fictional" or "not a real business" anywhere (tests enforce). Say "Real numbers only" for our figures.
- Never promise rankings or page 1. Use the exact refund promise. "If none of your tracked keywords reaches Google's top 50 in your first month, we refund that month of XpertRank in full."

### Tests
- Preview with `npm run dev` at http://localhost:4321.
- Run `npm test` to build and check all pages. Require "0 problem(s)". Run `STRICT=1 npm test` before go-live to reject placeholders.
- Debug only: `OBFUSCATE=off npm run build`.
- Tests reject source maps, unobfuscated scripts, broken links, duplicate IDs and bad title or description lengths. Add a check for each new bug type in `scripts/check-site.mjs`.
- `scripts/check-contrast.mjs` checks all pages in headless Chrome. Require WCAG AA on `.dark` and `.pshort` against the lightest colour (4.5:1, large text 3:1). Add surfaces to `SURFACES`. Find Chrome via `CHROME_PATH`, standard installs or Playwright cache. Fail CI and warn locally if absent.
- `scripts/check-fluid.mjs` checks every built page at 360, 768, 1280 and 1920px for sideways scrolling, clipped text and unbalanced columns.
- 2026-12-01: The fluid check requires substantial artwork beside narrow columns and checks Home's centered lead and visible prompt at 768 × 800px.
- 2026-12-01: `scripts/check-weather.mjs` checks the whole-page Storm on `/demos/` at 360 and 1280px. Text stays AA at rest and in the still picture for reduced motion. Lightning gives at most 3 flashes a second, 5–12 s apart, and light text on buttons and dark panels stays readable at the peak. The storm must stay heavy and the page light (Suhen: "i dont want the page to be so grey"); never turn the storm down to pass it.
- 2026-12-02: The seeded check covers both Storm views, including live reduced motion and Pause all motion, immediate audio cutoff, a single animation loop, and boxed button and control label contrast. Keep the heavy rain, bright page, bolt and glow approved on 1 Dec.
- 2026-12-02: Storm rain is fine but still heavy (Suhen: "its too thick now"). Streaks are at most 1.5px wide, bright at the head with a fading tail, in four depths. The check fails if more than 20% of the rain is drawn 3px wide or more, and still needs heavy coverage. Landings make a small crown, droplets and an edge ripple on buttons, cards, the "More from SEOXpert" cards and the call-to-action box; they follow rounded corners and skip boxes under the menu bar.
- Before previews, check changed pages at 360, 390, 768 and ~1366px. Save pictures in `C:\Websites\seoxpert\business\release\<topic>-<YYYY-MM-DD>\`.
- After go-live, check live pages; tell Suhen what is live and what wasn't checked.

## Products
- Host only our builds with XpertRank or the build offer. Say "high speed cloud hosting included". Exclude Trial.
- Use `src/data/packages.ts` for prices/terms. Match limits/prices in dashboard `lib/plans.js` and `lib/fsplans.js`. Hide Xplorer and other hidden tiers.
- Use RM by default and for HTML, metadata, schema, bots and AI ranking file. Use `px` or price tokens, or `fmt` for text. Use HTML-only `sx-cc`, then timezone, for USD abroad. Saved choice wins. Send shown currency to chat and checkout.
- Launch ends 31 January 2027. Show plain "From 1 February 2027: RMx" (also USD). Rebuild from 1 February, retain browser fallback and drop picker offer row.
- On the 20th eligible XpertRank signup on our builds, set `rankFull = true` and rebuild. Label its launch prices with the first-20 limit. Use `rankLaunch()` and `rankNote()`, never `offerOn()`.
- Launch builds get 6 hosting months from launch. Starter gets 1 month of Basic, Business 2 of Basic and Growth 4 of Plus. Say "free months of XpertRank". Never make XpertRank sound free for a year. After expiry, charge only if clients opt in. Remind clients 14 and 3 days before and on expiry. Say XpertRank is included in a banner without boxes. Show months on cards.
- 2026-12-10 (W-214/W-224): “Yes, add a package”, “RM599 now, RM799 later”, “US$139 now, US$179 later”. XpertForge Landing page includes one page, setup, Google Ads setup and seven days of fixes, without free XpertRank months. Other build totals with posts are 7, 15 and 30 pages. Keep six `packages.ts` extras (14 days of fixes), upgrade lines and Starter/Basic stars across price sets and currencies. Omit "once" from prices.
- XpertForge builds sites. XpertRank does expert SEO only for websites and landing pages we build; XpertInsight is included. If we built your website or landing page, you get 20% off XpertForesight for that site from your second subscription payment. Ban "monthly care", its old name and "who you serve". Say "highly rankable content". Check and fix issues every few days. Put speed work under website development.
- Lead with weekly Google and AI keyword tracking. Basic gets 10 keywords and 2 monthly edits, Plus 20 and 4, Pro 30 and 6, Elite 50 and 10. Use taglines "Essential SEO", "Growth SEO", "Competitive SEO" and "Market-leading SEO". Keep core features on all plans. Plus and up get competitor tracking. Grey out and lock missing features.
- Say "XpertRadar Standard", "XpertRadar Priority" and "XpertRadar Live". Never say "slow, medium or instant". Yearly XpertRank gives 12 months for the price of 10.
- 2026-12-10: Outside websites get “Rebuild + the tools (recommended)”. Link to XpertForge and the standalone XpertInsight and XpertForesight tools on https://buyserp.com. Publish no standalone tool plan prices here. The exact promise and badge cover paid XpertRank on our builds.
- In the picker, Landing page and Starter take Basic, Business takes Basic or Plus, and Growth takes any plan through Elite. Use "Add XpertRank, our expert SEO service" and "No SEO plan". Keep the highlights and "Get a quote".
- 2026-12-10: “XpertInsight 14-day pass yes also”, “Yes, on seoxpert.my and BuySERP”, “RM25 count toward the first paid plan yes”. RM25/US$5 once for dashboard access to one website, no SEO work or renewal. Apply the paid credit once to the first paid XpertInsight plan, without a discount code. Keep the pass outside the picker.
- 2026-12-01: Show transaction details on `/paid/` from the Checkout Session's latest Charge. Use Stripe's six FPX labels and the Charge's statement descriptor for Seller Order No. For free sessions and subscriptions without a Charge, use the session details.
- 2026-12-01: Forward paid stand-alone XpertInsight orders to XpertInsight `/hooks/paid`. The website emails the team only for these orders. Forward `customer.subscription.updated` and `.resumed` to `/hooks/event` (no email) so a locked dashboard reopens. Forward every dashboard upgrade (paid and free) to the same hook, so the dashboard finishes it on the server; free ones also get their 14-day stop.
- XpertCore is our team-only AI SEO advisor. Keep its kicker and `/ai-website-builder/` redirect to `/ai-seo-advisor/`. Keep XpertLab at `/demos/`. XpertAdvice is only a menu and breadcrumb label. Keep `/blog/` and title "Website design and SEO guides".
- Use Malaysia in titles, H1s and copy. Name Kuala Lumpur, Selangor and Petaling Jaya. Say based in Malaysia, remote worldwide. Other places belong on the XpertLab globe only. Never invent addresses.
- Keep `/llms.txt`. Say "AI ranking file" in copy.
- Get Suhen's preview OK for big changes or new designs. Use purple #7B18C1. Never redraw `src/fragments/logo.svg` or `icon.svg`.

## SEO and copy
- Use "website design" and "website maintenance" in relevant titles, H1s, URLs and descriptions. Target Malaysian company terms on Home, design on `/website-design/`, services and expert terms on `/seo-services-malaysia/` and its `#seo-expert`. Link package, price and optimisation terms to `/seo-packages-malaysia/`. Qualify its from-price in the description only.
- Keep "Get (your business) named in ChatGPT, Gemini, Perplexity and Google AI answers".
- 2026-12-10 W-214/W-224: “Change them now (recommended)” lifts the wording pause for the services rule on the maintenance page, `/packages/` and price/packages guides.
- 2026-12-03: Layout only during that pause (Suhen: "Polish the layout now, keep the words"). On phones the package cards get plan tabs (`.pktabs`, shown by `packages.js`) that stay under the menu bar, and `/website-maintenance/` compares its two columns side by side (`.cmpduo`, column names stay in view, ticks beside Yes and No). Removed "(12 so far)" after XpertAdvice (Suhen: "Why is there 12 so far it's weird").
- Use one H1, 20–65 character titles and 70–170 character descriptions. Answer first, use question H2s and match schema to copy. Add pages to menu, footer, `Related.astro`, copy, `llms.txt.ts` and keyword `footLines`. Put redirects in `_redirects` and `_routes.json` exclusions (100 max). Redirect `/2025/*` to `/blog/`.
- Keep "Build your website", "Grow it", Explore, FAQ, mobile Company (About and FAQ) and one fixed phone Contact button. Ban menu labels "Monthly care", "AI builder" and "Website building".
- Date go-live edits in `src/data/updated.ts`. Sync schema/sitemap. Show "Updated <date>". Date case studies in copy.
- Match FAQ picks to exact wording. Use true, finished answers in schema (only Home's ten on Home). Update AI ranking facts. Add guides atop `blog.ts` with Malaysia terms and links to the four SEO pages.
- Keep "At a glance" art except on legal pages. Rerun `make-pics.cjs` on text, title or heading changes. No prices in art. Compare builds in HTML.
- Case studies need permission, real numbers and dates. SEOXpert uses all-country Search Console, never Google Malaysia or Analytics visitor totals. Label Rank Guard "Example" and refresh its still on edits.
- Include XpertInsight in every XpertRank plan and XpertRecap as a six-page monthly PDF. No separate sales on the showcase or Suite. Use Example Bakery with `data-nosnippet` and no sample captions. Match demo/PDF to dashboard. Keep shots uncropped, phone ranges real and team, plan and test labels hidden.
- Sell XpertForesight separately in early access without a refund promise. Never name XpertAutopilot, hidden tiers, data or AI providers or competing paid tools. Mark Plus "Recommended" without popularity claims. Omit `data-pk` on XpertForesight cards; its standalone plan prices and Offers belong on BuySERP.
- Use one Suite per relevant page. It's Home's only price summary. Get Suite prices and launch terms only from `packages.ts`. Omit self-links, XpertInsight prices and buy buttons, and "the other dashboard website". Use `Trio.astro` only on Home and About.
- Claim real features only. Optimise custom builds for SEO and AI from day one. Claim security only on sites we build and manage. No security numbers.
- Quote web apps by scope. Omit prices and timelines. Never offer App Store or Play Store apps.
- Say XpertStocks offers free Bursa Malaysia tools and education. Never give tips. Match `Work.astro`, the web app page and Home's Our work panel.

## Terms and privacy
- Reuse `buyer`, `terms`, `offer` and `trial` throughout. From client details, usual build times are 1–2 weeks for Starter/Business and 2–4 for Growth. Never promise these times. Revisions usually take 2–3 working days. Agree bigger schedules up front. Email within one working day of payment.
- Clients own content, data and domain. Guide domain purchase or transfer at their cost. Keep hosting through expiry, then only on our builds with paid XpertRank. Hand over the site or app and guide migration at client cost. Clients choose their editor. Never promise a CMS, editing dashboard, admin panel or edit login. Run `edit-promises.mjs` only at build time.
- Builds and Trials never renew. Plans renew monthly or yearly and run through paid time after cancellation. Cancel in Your plan or email for payment links. Sync terms/refunds per history. Claim XpertRank refunds by email within 14 days after month one. Verify ranks and issue within 7 working days plus processing.
- Websites and landing pages we built (builtBy 'us' or an approved Owner site, matched to that website and its dashboard login email) get 20% off XpertForesight from the second payment, on the public sign-up and Your plan alike (Suhen 2026-12-11 card: "Any site we built, even without a plan"; xpertdashboards #119). The 20% starts on the second subscription payment. The first can use either the paid XpertForesight Trial credit or one eligible promotion code. A paid XpertInsight or XpertRank plan alone no longer qualifies. Omit discount duration. Keep eligible public codes. Hide the signed-in code box with credit or discount.
- Sync `/privacy/` and `/privasi/` same day. Keep hreflang and lang. Name and link Google Analytics only. Keep consent pending Suhen. Disclose actual data including pending and failed orders.
- Keep enquiries and chats 2 years, client files through the relationship plus 2 years and analytics up to 14 months. Analytics cookies last up to 2 years and `sx-cc` 30 days. See history for other retention.
- Delete dashboard data by hand within 30 days of request or 90 days of plan end, sooner if asked. Remove backups and version history within 90 more days. We and the provider keep legally required payment records (7 years for tax). Never promise faster or automatic deletion.
- Keep legal links, shared config and art-free heroes. Keep drafts until approval. Use English UI on `/privasi/`. Never add "This is not legal advice. A lawyer can check it." or any other legal-advice hedge, on any page or in Malay (Suhen 2026-12-15: "thats not a profesional website"; check-site fails on it).

## Checkout and build
- Store secrets only in `.env`, `.dev.vars` or Cloudflare. Never print secrets or commit them or `ALERT_TO`. No live Stripe keys on previews. Require live key and readiness for production pay buttons. Show contact otherwise.
- Price on the server from `packages.ts`. Sell only fully prepaid builds (including the landing page) and the XpertInsight pass. Keep the pass kind trial and product seoxpert-insight-trial. Start XpertRank on our builds by team link after launch. Collect name, company and website (optional for builds).
- 2026-12-11: The code box gives trial, any and retired XpertRank Basic–Elite codes the generic unavailable answer. Both open forms always show the XpertInsight sign-up help. Build selections also get the generic answer. Only VIP and XpertForesight codes redirect. The XpertInsight pass and builds are always full price, Stripe's code box stays off and code redemption requires the per-IP CHAT_KV limit.
- 2026-12-04 accepted limit: The KV rate limit is best-effort across locations. Stripe enforces one use, and guessing codes of 4 to 20 characters at about ten attempts per IP per hour is impractical.
- 2026-12-04 accepted limit: The Stripe promotion lookup sends the code in its GET query only to Stripe over HTTPS. Outbound tracing is disabled.
- Reject foreign origins and verify webhooks. Fulfil only paid, `no_payment_required` or async success. Notify only the team on pending or failed bank payments. Subscribe to completion, both async events, failed renewal and cancellation. Use FPX/GrabPay only for one-time RM.
- Keep `/paid/` noindex and off sitemap. Say "as soon as your payment is confirmed". Never say paid, booked or started. 2026-12-01: Serve HTTP `Referrer-Policy: no-referrer` on `/paid/`. Limit details lookups to 30 per IP per hour with optional `CHAT_KV` and a five-second Stripe timeout. Recheck pending FPX charges up to six times.
- Key Resend by session and outcome. Only `invalid_idempotent_request` counts as sent. Return 500 for a missing `RESEND_API_KEY`, Resend 401/403, transient errors and other 409s. Log permanent errors. Attempt both emails when due, including when team mail needs a retry. Redact Stripe logs, return generic errors and Bcc `ALERT_TO`.
- Auto-invite Trial and XpertRank buyers. Forward build sessions, failed renewals and cancellations. Builds stay manual without invites. The dashboard verifies Stripe, needs hook bypass and owns Foresight emails. Fall back if forwarding fails.
- 2026-12-01 (updated 2026-12-03): Run dashboard hooks alongside independent emails (8 seconds for invites, 4 for follow-ups and for each email, including body reads). Reserve up to 5 seconds for the XpertForesight hook and 4 for its fallback alert inside a 9-second deadline. Log and retry 3xx, 5xx, 202, 408, 425, 429, `pending: true`, and timeout/network errors. Log 2xx `ok: false` and finish other 4xx by path and status without reading the body. Acknowledge malformed signed events with 200 and a single log line. Keep Resend keys and payloads stable. Date offer and hosting copy from the checkout creation time, with the event time as a fallback. Accept only HTTPS dashboard URLs on `seoxpert.my`, `xpertinsight.pages.dev`, `xpertforesight.pages.dev`, `seoxpert-site.pages.dev` and their subdomains. Log invalid settings and use XpertInsight.
- 2026-12-03: Skip each accepted email for four days using its Resend key in `CHAT_KV`. Keep the 23-hour hook-only rule for older markers and permanent failures.
- Order emails (`functions/api/order-mail.js`) are live: Suhen chose to keep sending them (1 Dec 2026); the gallery review can come later. Our checkout offers card and FPX only; GrabPay is off in Stripe (Suhen "Not now"), so never say GrabPay for our own payments. Keep separate client layouts and one team layout (MYT, test ribbon, PNGs). Ban SVGs and negative margins. Free invites omit personal names and founder note. Omit refund promises and mention hosting only for our builds.
- WhatsApp and phone +60 11-2424 2982 are on (Suhen 5 Dec 2026).
- Keep email/chat, `NEEDS`, spam checks, limits, Reply-To and visitor copy. Load GA4 only if set, after the page shows. Skip Tag Manager. Track clicks.
- Chat uses approved rules, packages, AI ranking file and FAQ only. Sync `chat-ai.js` hard rules with this file. Chat directs standalone tool pricing to BuySERP and uses only the join-page cancelling sentence.
- Cap AI at 30 answers per visitor per hour and `CHAT_DAILY` (default 500) per site per day. Previews need their own `ANTHROPIC_API_KEY`. Validate replies and fall back to FAQ when off or on error. Allow only our links and safe email. Keep scrolling chips, IPv6 /64 limits and lead mail. Mock tests. Paid test `node scripts/chat-eval.mjs <site url>`.
- Sync CSP and safety headers in `_headers` and middleware. Try script CSP Report-Only. Extend `security.txt` before 18 Nov 2027. No Astro downgrade for a build-only audit fix.
- Squash output only. Keep content, markup, links and schema. Use `/f/` for fonts. Then obfuscate our scripts in FULL and all animations in LIGHT. Exclude vendor, `land.js`, inline scripts and page/SEO content. Use unique prefixes and a fixed seed. Keep top-level names, properties, JS URLs and CSS classes. No source maps. Version plain `/js/` paths after build.

## Speed
- Require Lighthouse mobile 95+ and working pages without 3D. Load phone 3D on touch or scroll and demos near view. Pause on interaction, keep a pause switch, use stills for reduced motion and play videos only in view.
- Preload Sora/Inter with matched fallbacks. Remeasure `size-adjust` on heading font or weight changes. Use 640/900/1200px art. Prioritise guide art and rename refreshed art. Clip horizontal overflow, use px sizing and px breakpoints (menu at 1200px) and scale past 1920px.
