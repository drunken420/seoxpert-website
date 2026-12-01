# SEOXpert website (seoxpert.my)

History and long details: [docs/agents-history.md](docs/agents-history.md) (read it before changing an area it covers).

## Shared SEOXpert rules (the same in every SEOXpert repo)

Copied from the workspace file `C:\Websites\seoxpert\business\AGENTS.md` (Suhen 2026-11-26), which also has the tech stack, secrets, code protection, SEO and design rules. If you change a shared rule, change it there and in every repo. When a rule for this repo (further down) disagrees with a shared rule, the repo rule wins.

### How to work with Suhen
- Beginner with code, servers and the command line. Windows PC, Malaysia.
- Explain simply, in small chunks. One step per message when he must do something: say exactly what to click or type and what he should see.
- One short question at a time, only when it matters. Vague feedback: ask one question first.
- Summarise in one place; don't land many things at once.
- **Ask before anything hard to undo:** deleting, overwriting, first push, merging, deploys, DNS, Stripe or Cloudflare settings.
- For approvals: send a live preview link (pages.dev) and pictures, never only a pull request.
- Git identity: `drunken420` / `350644280+drunken420@users.noreply.github.com`.

### Releases
- Every change = new branch + pull request; tests must pass (see "How to test").
- **Never merge to `main` without Suhen saying "go live".** `main` auto-deploys to Cloudflare Pages.
- Never change a price without asking. Keep seoxpert-site `src/data/packages.ts` and xpertinsight `lib/prices.js` matching.
- Read this whole file before changing anything; record each new decision in it with the date.

### Wording rules (full list in `C:\Websites\seoxpert\business\HANDOVER.md` section 3)
- Product names: XpertForge, XpertRank, XpertInsight, XpertRecap, XpertForesight, XpertCore. Never "XpertCare". Never call XpertCore an "AI website builder".
- Never "ready-made"; never "unhackable" / "100% secure"; "no admin login" only for sites we build **and manage**.
- Customer emails signed "The Founder, SEOXpert". Never name outside tools (Ubersuggest, DataForSEO, the AI provider) to customers.
- Never use the old phone number or the Ara Damansara address. English only.
- Never invent clients, reviews, results or prices: use `[PLACEHOLDER]` and ask.
- Examples are called "example" (e.g. "example dashboard", "an example bakery"). Never say "made up", "made-up", "fictional" or "not a real business" anywhere on the website (Suhen 2026-11-30: "dont say made up business or not real anywhere on the website or dashboard or presentation just say example dashboard"). For our own real numbers say "Real numbers only" (Suhen picked it on a card). `npm test` fails on these words.
- Never promise rankings. The only exception is the exact money-back promise: "If none of your tracked keywords reaches Google's top 50 in your first month, we refund that month of XpertRank in full."

### How to test
| Command | What it does |
|---|---|
| `npm run dev` | Local preview at http://localhost:4321 |
| `npm test` | Builds the site and checks every page. Must end with "0 problem(s)" |
| `STRICT=1 npm test` | Same, and also fails on leftover placeholders. Run before going live |
| `OBFUSCATE=off npm run build` | Readable build for debugging only |

- `npm test` fails on a source map, an unobfuscated script, a broken link, a repeated id, or a title/description outside the limits.
- `npm test` also runs `scripts/check-contrast.mjs` (2026-11-30, after Suhen: "its hard to read this layer"): every page opens in headless Chrome (no npm package; `CHROME_PATH`, the usual install places or the Playwright cache) and all text on a dark band (`.dark`, `.pshort`) must reach WCAG AA (4.5:1, large text 3:1) against the band's lightest colour. No Chrome: it fails on CI and only warns on a PC. A new dark surface needs adding to `SURFACES` there.
- Every new kind of bug gets a permanent check in `scripts/check-site.mjs`.
- Before sending a preview: look at the changed pages at phone (390, 360), tablet (768) and desktop (~1366) widths; save pictures in `C:\Websites\seoxpert\business\release\<topic>-<YYYY-MM-DD>\`.
- After go-live: check the live pages yourself, then tell Suhen what is live and what was not checked.

## Hard rules
- The shared rules also cover testimonials and stats. Mark draft copy `[DRAFT]`.
- Hosting is included only for our builds with XpertRank or the build offer. Say "high speed cloud hosting included". No Trial hosting.
- Prices/terms only from `src/data/packages.ts`. Match dashboard limits/prices (`lib/plans.js`, `lib/fsplans.js`). Never show Xplorer or hidden tiers.
- RM first and for HTML, metadata, schema, bots and AI ranking file. Use `px`/price tokens or `fmt`. USD abroad via HTML-only `sx-cc`, then timezone; saved switch wins. Send shown currency to chat/checkout.
- Launch ends 31 January 2027. Show plain "From 1 February 2027: RMx" (USD too). Rebuild from 1 February; keep browser fallback and drop picker offer row.
- On eligible built-by-us XpertRank client 20, set `rankFull = true` and rebuild. Label all XpertRank launch prices with limit. Use `rankLaunch()`/`rankNote()`, never `offerOn()`.
- Launch builds get 6 months hosting from launch and Starter/Business/Growth get 1 Basic/2 Basic/4 Plus months. Say "free months of XpertRank"; opt-in after expiry, reminders 14/3/0 days before. Box-free banner; months on cards.
- Build totals incl. posts 7/15/30. Keep six extras in packages.ts (14 days of fixes), upgrade lines and Starter/Basic stars in both price sets/currencies. No "once" in prices.
- XpertForge builds sites. XpertRank is expert SEO for any site; never "monthly care", its old name or "who you serve". Say "highly rankable content". Check/fix every few days; speed belongs to development.
- Basic/Plus/Pro/Elite: lead with 10/20/30/50 Google/AI keywords, tracked weekly; 2/4/6/10 monthly edits. Keep core features, competitors Plus+, grey locks. XpertRadar Standard/Priority/Live. Yearly 12 for 10.
- Other sites use `rmOther`/`usdOther`, no offer, hosting or promise. Exact promise/badge only for paid XpertRank on our builds. Picker: Basic/Plus/Elite caps, own-site toggle, highlights, quote link. Never promise page 1.
- Trial: RM25/US$5, 14 days, 5 keywords, 20-page audit. Below care cards, dashboard card beneath; omit from picker. Paid credit on first monthly/yearly payment from Your plan, no deadline.
- XpertCore is our own AI SEO advisor, team use only. Keep kicker and builder→advisor redirect. XpertLab `/demos/`; XpertAdvice menu/breadcrumb only.
- Malaysia in titles/H1s/copy; name Kuala Lumpur, Selangor and Petaling Jaya. Based in Malaysia, remote worldwide. No other places or invented address; only XpertLab globe labels world landmarks/cities.
- Keep `/llms.txt` at that URL. In visible copy say "AI ranking file". English only, with the approved Malay privacy page as the exception.
- Preview and get Suhen’s yes before new designs/big changes. Purple #7B18C1. Never redraw `src/fragments/logo.svg` or `icon.svg`.

## SEO and content
- Use "website design"/"website maintenance" in relevant title/H1/URL/description. Home owns Malaysia company query; `/website-design/` design, `/seo-services-malaysia/` services and `#seo-expert`. Link costs to `/seo-packages-malaysia/` for packages/price/optimisation terms; qualify from-price in description only.
- One H1, title 20–65 chars, description 70–170, answer first, question H2s, schema matches copy. Add pages to menu/footer, `Related.astro`, in-copy links, `llms.txt.ts`, keyword `footLines`. Redirects in `_redirects` + `_routes.json` exclusions (100 max). `/2025/*` → `/blog/`.
- Keep "Build your website", "Grow it", Explore, FAQ, mobile Company (About, FAQ) and one fixed phone Contact button. No "Monthly care", "AI builder" or "Website building" menu label.
- Page dates: real go-live edits in `src/data/updated.ts`. Sync schema/sitemap; date case studies in copy. Keep the visible 'Updated <date>' lines on pages (Suhen 2026-11-30, '1a').
- FAQ picks match exact text; schema only true, finished answers (Home uses its ten). Update AI ranking facts. New guides atop `blog.ts`, Malaysia terms and links to four SEO pages.
- Keep "At a glance" art except on legal pages. Rerun `make-pics.cjs` on text/title/heading changes. No prices in art. Build comparison uses HTML.
- Case studies need permission, real numbers and dates. SEOXpert uses all-country Search Console, never Google Malaysia or Analytics visitor totals. Rank Guard says "Example"; refresh its still on changes.
- XpertInsight included with every XpertRank plan; XpertRecap six-page monthly PDF. No stand-alone sales on showcase/Suite. Example Bakery, no sample captions; `data-nosnippet`, match demo/PDF to dashboard. Uncropped shots, real phone ranges, no team/plan/test labels.
- XpertForesight is separate, early access, no refund promise. Never mention XpertAutopilot, hidden tiers, data/AI providers or competing paid tools. Plus "Recommended", no popularity claims. No `data-pk` on its cards; one MYR Offer per plan.
- One Suite per relevant page, Home’s only price summary. Data prices/launch terms only; no self-links or XpertInsight price/buy buttons. Trio only Home/About.
- Claim only real features. Custom SEO/AI builds from day one; security for sites we build/manage, no security numbers. Web apps only, quote by scope. XpertStocks: free Bursa tools/education, never tips.

## Buyer terms and privacy

- Share `buyer`/`terms`/`offer`/`trial` across surfaces. From client details: Starter/Business 1–2 weeks, Growth 2–4, revisions usually 2–3 working days. Agree bigger schedules up front. Email within one working day of payment.
- Clients own content/data/domain and pay for domain; guide purchase/transfer. Keep included hosting through expiry, then include only on our builds with paid XpertRank. Hand over site/app and guide migration at their cost. Client chooses editor. Never promise CMS/editing dashboard/admin panel/edit login. `edit-promises.mjs` build-only.
- Builds/Trials never renew. Plans renew monthly/yearly and run through paid time after cancellation. Cancel in Your plan or email for payment links. Sync terms/refunds per history. Claim by email within 14 days after month one; verify ranks, issue within 7 working days plus provider processing.
- Same-email paid XpertInsight/XpertRank gets 20% XpertForesight off next public-signup payment or first in Your plan unless Trial credit applies first. Never say how long. Keep eligible public codes; hide signed-in code box with credit/discount.
- Sync `/privacy/` and `/privasi/` same day; keep hreflang/lang. Name/link Google Analytics only. Keep consent pending Suhen; update actual data disclosures incl. pending/failed orders. Follow retention in history. Manual deletion within 30 days on request or 90 after plan ends; backups/history within 90 more. Keep legally required payment records. Never promise faster/automatic deletion.
- Legal pages: preserve links, drafts until approval, shared config, art-free hero, English UI labels on Malay.

## Safety, checkout and build
- Secrets only in `.env`/`.dev.vars` or Cloudflare secrets. Never print/commit secrets or use live Stripe keys on previews. Production pay buttons require live key and readiness; otherwise use contact. Never commit `ALERT_TO`.
- Server prices from packages.ts. Sell full upfront builds, Trial and built-elsewhere XpertRank. For our builds, start XpertRank by team link after launch. Collect name/company/site (optional site for builds). Codes only for Trial/XpertRank. Free codes product-scoped, 14-day invites, no card if zero due.
- Reject foreign origins and verify webhooks. Fulfil only paid, `no_payment_required` or async success. Pending/failed bank: team only. Subscribe to completion, both async events, renewal failure and cancellation. FPX/GrabPay one-time RM only. `/paid/` noindex, off sitemap; say "as soon as your payment is confirmed", never paid/booked/started.
- Resend keys per session/outcome. Only `invalid_idempotent_request` counts as sent. Retry missing credentials, transient failures and other 409s. Log permanent errors; try buyer after team error. Redact Stripe logs, return generic error, Bcc `ALERT_TO`.
- Auto-invite Trial/XpertRank. Forward build sessions (manual, no invite), failed renewals/cancellations without blocking. Dashboard verifies Stripe, needs hook bypass and owns Foresight emails; fallback on forwarding failure.
- Separate client layouts, shared team layout (MYT, test ribbon, PNG). No SVG/negative margins. Free invites omit personal name/founder note; order emails omit refund promise, hosting only for our builds.
- Hide WhatsApp until set. Preserve email/chat, `NEEDS`, spam checks, limits, Reply-To/visitor copy. GA4 only when configured, after page shows, no Tag Manager; track clicks.
- Chat: approved rules, packages, AI ranking file and FAQ only. Validate, fall back to FAQ on off/error. Own links/safe email only. Keep scrolling chips, caps, IPv6 /64, lead mail. Mock tests.
- Sync `_headers`/middleware CSP and safety headers. Try script CSP Report-Only. Extend security.txt before 18 Nov 2027. No Astro downgrade for build-only audit fix.
- Squash output only; preserve content, markup, links and schema; fonts `/f/`. Obfuscate own scripts after squash: FULL everyday, LIGHT animation (including new). Exclude vendor, land.js, inline and page/SEO content. Unique prefixes, fixed seed; preserve top-level names, properties, JS URLs and CSS classes. No source maps. Version plain `/js/` paths after build.

## Where things are
- `src/config.ts` — site settings.
- `src/layouts/Base.astro` — shared layout and SEO.
- `src/pages/`, `src/fragments/home-*.html` — routes and homepage copy.
- `src/components/`, `src/styles/` — shared UI and styles.
- `src/data/`, `src/lib/` — data and helpers.
- `functions/api/`, `functions/_middleware.js` — APIs and middleware.
- `public/js/`, `public/vendor/` — JS and three.js.
- `public/img/`, `public/work/` — media.
- `public/_headers`, `_routes.json`, `_redirects` — Cloudflare rules.
- `scripts/`, `astro.config.mjs` — build, tests and sitemap.

## Speed rule

- Pages work without 3D, Lighthouse mobile 95+. Phone 3D after touch/scroll, demos near view, pause on use, stills for reduced motion. Pause switch; videos in view only.
- Preload Sora/Inter with matched fallbacks; remeasure `size-adjust` on heading font/weight edits. 640/900/1200 art, high-priority guide art, fresh filenames on refresh. Clip overflow, px sizing, 1200px menu, scale past 1920px.

## Commands
See [How to test](#how-to-test).

## Releases (Suhen 2026-11-13)
- Hand branches to "Review and approve all changes" to combine on latest main and send previews. Owning thread merges only after "go live". Check deploy logs if missing live.
