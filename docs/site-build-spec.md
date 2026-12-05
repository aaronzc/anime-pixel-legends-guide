# Site Build Spec — Wake Up An Animal Guide

Version: 1.0 (2026-12-05). Author: 鲁班 (parent). Builder: host Cursor — implement EXACTLY this contract. Stop and report on any self-contradiction; do not guess.

## 0. Identity, evidence and posture

- site_type: `game_demand_hub` (Roblox incremental simulator fan guide), English-only launch on the day-one i18n framework.
- Entity (official games API, read 2026-12-05 06:35 CST): **Wake Up An Animal**, place `122281262593872`, universe `10775965400`, developer group **FixEyeGames** (`159493385`, 780,462 members, verified), created 2026-11-11T18:42:33.99Z (UTC), listing metadata updated 2026-12-03T15:50:55.909Z (UTC), Simulation / Incremental Simulator, 5-player servers, MorphToR15. Playing 5,137 · Visits 10,236,497 · Favorites 18,141 (live counts at read time, not a window statistic).
- Trend verdict: `do`, ledger `checked_at 2026-12-04T10:29:23Z` — game-lifetime window 0.205x Google Trends ("GPTs"), 16.0x own launch baseline.
- Suggest evidence (probe run 2026-12-05, reached=True): bare seed → `wake up an animal codes`, `wake up an animal roblox codes`, `wake up an animal script no key` (EXCLUDED intent — no script page), `wake up an animal roblox`; codes seed → `codes roblox`, `codes wiki`, `codes 2026`. `animals` seed is a real zero; `how to` returned off-topic rows only.
- SERP verdict (2026-12-03, cached `serp-wake-20261203.json`): contested, 4 independent hosts. Three dedicated fan domains registered 2026-11-26..29 rank on the bare query; `codes` held by 7+ dated publisher lists. Competitor sitemap audit (read 2026-12-05): fan-wiki A has 108 URLs over guide/codes/animals/instruments/training/zones/cash (no badges, no passes); fan-wiki B covers 19 routes x 6 locales but only 1 of 5 badges and 2 of 8 passes; fan-wiki C has 23 routes incl. updates/tier-list/script. Executable wedge: **complete live official tables nobody ships** — all 5 badges with official award counts/win rates on per-badge rows, all 8 passes with live R$ prices and verbatim effects, and a dated status-labelled codes table. Plus the naming race is only days old.
- Domain: NOT purchased (owner buys). Launch origin = `https://wake-up-an-animal-guide-161.pages.dev`. `SITE_FALLBACK_ORIGIN` already set in `src/lib/site.ts`; the origin literal lives ONLY in `src/lib/site.ts` — `next.config.ts` and `scripts/static-smoke.mjs` must import/read it from there, never hold their own literal.
- Capture vs durable: capture-first micro-hub, 11 routes, real facts only.

## 1. Non-negotiable content rules (portfolio standing contract)

1. Every visible string in `src/lib/i18n/messages/en.json` keyed by page path and block. No literal sentence longer than a short label inside page components. One locale = no switcher, no hreflang alternates.
2. No competitor names or links in body copy. ONE footer sentence for provenance: "Figures come from the official Roblox listing, badge and store records and public player reports, checked on the dates shown." Never per-row publisher tags, never a cadence promise ("daily", "every hour"). Publish check DATES only.
3. Status vocabulary for community claims: `official`, `community`, `single report`. Each community row carries one verify-in-game line where it matters. Never label unsourced advice official.
4. A stated count must equal what the page renders: 5 badges, 8 passes, 2 active codes, 0 expired codes (the table says so explicitly — absence with a date, not a claim there are no more codes ever), 8 zones (official), 41+ animals (official wording), 20 instruments (official wording).
5. Banned visible strings (any casing): `competitor`, `wedge`, `source-count`, `unowned`, `fan wiki`, `our sources`, `sourced material`, `TBD`, `主公`, `scoreboard`, `freshness gap`, `other sites`, `no one else`, `we cannot confirm`, `not affiliated boilerplate outside the footer`, `← Home`, raw endpoint text, `pub-1751212163990879` visible as text, `daily`, `re-checked every`. Footer identity: "Wake Up An Animal Guide" + scope line "Independent fan guide for the Roblox game by FixEyeGames." NO affiliation disclaimer sentence elsewhere.
6. Dates shown carry their calendar and timezone where the source gives one: pass/badge records display as `26 Nov 2026, 08:54 UTC` style (the full stamp survives in the payload); the badge win-rate note must say it is the badge API's lifetime award share, not per-roll drop odds.

## 2. Route table — exact metadata

| path | role | title | H1 | meta description (exact) |
|---|---|---|---|---|
| / | home dashboard (450 words) | Wake Up An Animal on Roblox — Codes, Passes, Badges & Animals | Wake Up An Animal Guide | A player guide to Wake Up An Animal on Roblox: working codes, all eight game passes with live prices, every badge with official award counts, and the animals and zones to chase. |
| /codes | task (450) | Wake Up An Animal Codes (December 2026) | Wake Up An Animal Codes | The Wake Up An Animal codes working as of 4 December 2026, what each one grants, how to redeem them in the Shop, and what to try when the box rejects one. |
| /game-passes | purchase (650) | Wake Up An Animal Game Passes: Prices and What to Buy First | Wake Up An Animal Game Passes | All eight Wake Up An Animal game passes with live Robux prices, exactly what each one does, which to buy first, and what free play already covers. |
| /badges | task (450, table-driven, complete rows) | Wake Up An Animal Badges: Award Counts and Win Rates | Wake Up An Animal Badges | The five official Wake Up An Animal badges with each award count, lifetime win rate and unlock condition, read from the Roblox badge records on 5 December 2026. |
| /how-to-play | support/overview (350) | How to Play Wake Up An Animal: Loop, Controls and Systems | How to Play Wake Up An Animal | What Wake Up An Animal is, how the wake-and-collect loop runs, and which controls, rarities and offline earnings a first-session player needs to know. |
| /animals | task (450) | Wake Up An Animal Animals: Rarities and the Collection | Wake Up An Animal Animals | How animals, rarities and the Animal Index work in Wake Up An Animal: the 41+ animals the game promises, the named ones players report, and the Secret and Rainbow families. |
| /zones | support (350) | Wake Up An Animal Zones: All Eight in Order | Wake Up An Animal Zones | Wake Up An Animal hides its animals across eight zones opened by Breath training. What is official about each one, and what players report, checked 5 December 2026. |
| /instruments | support (350) | Wake Up An Animal Instruments: Luck and the Music Shop | Wake Up An Animal Instruments | The 20 instruments of Wake Up An Animal, what luck actually changes, why instruments do not extend range, and the upgrade order players report. |
| /about | policy (300) | About This Guide — Wake Up An Animal | About This Guide | What this independent Wake Up An Animal guide covers, how its figures are dated, and where game or account problems actually belong. |
| /privacy | policy (300) | Privacy Policy — Wake Up An Animal Guide | Privacy Policy | How this Wake Up An Animal fan guide handles visitor data, scripts installed and links to Roblox, effective 5 December 2026. |
| /contact | policy (300) | Contact and In-Game Help — Wake Up An Animal Guide | Contact and In-Game Help | Where to send feedback about this guide and where Roblox or Wake Up An Animal account and purchase problems must go instead. |

Nav (already in `src/lib/routes.ts`): Home first, then wedges `/codes /game-passes /badges` contiguous, then `/how-to-play /animals /zones /instruments`. More menu must NOT render (empty). Footer: About/Privacy/Contact + official links.

## 3. Page modules (ordered). Facts come ONLY from `src/data/*.json` frozen payloads.

### /codes
1. TitleBand: H1 + "Working codes checked 4 December 2026" eyebrow (player date, not process talk).
2. Codes table (`codes.json` rows): columns Code | Reward | Status | First reported. Rows: WAKEUP (active; "1,000 Cash + 192 Breath"; reward caveat that the Breath amount scales per account — one line, from the payload note), SNOWY (active; "1 Lucky Throw (x1000 luck)" labelled single-report reward + verify-in-game). Copy button per code (native clipboard + localised feedback).
3. Expired block: "No code has been reported dead as of 4 December 2026." (state from payload `expired: []` + date; not "there are no expired codes ever").
4. Redeem steps (`codes.json.redemption.steps`, ordered, 5 steps, Shop→bottom→code box→Redeem).
5. Why a code fails (`codes.json.failure_cases`, 5 rows).
6. What the codes are for: one paragraph tying Cash/Breath to the loop (cash → pen/instruments, breath → distance). Player judgement, no provenance narration.
7. Next-step links (visible, contextual): → /game-passes (luck passes stack with the x1000 throw), → /animals, → /instruments. FAQ: none invented — omit FAQ schema.

### /game-passes (650 words — decision support, not prose restatement)
1. Table of all 8 passes from `game-passes.json`: Pass | Price (R$) | What it does (developer's own description text from payload) | Sale status. Winter Pass row notes created 26 Nov 2026 08:54 UTC (its record, not a patch claim).
2. What each pass does NOT do: Luck passes raise rarity not range (range = Breath); x2 Cash doubles money per animal but not luck; Winter Pass only matters with SNOWY animals. (All from official pass/listing text.)
3. Bundle arithmetic executed in the payload and rendered: x2+x4 LUCK = R$291 vs x8 LUCK R$388; VIP (R$299) bundles a daily x1000 luck throw + 20% money + tag; the cheapest first purchase is x2 Cash R$78 or WAKEUP code first. State numbers the rows actually show.
4. What happens if you buy nothing: free loop reaches every animal; passes scale speed (listing facts + label advice as advice).
5. Re-confirm price in the in-game store before buying (Robux prices shown are store records checked 5 Dec 2026).
6. Next links: /codes (free rewards first), /badges (Zone Collector as the long goal). FAQ none.

### /badges
1. H1 + "Official badge records read 5 December 2026" band.
2. Five rows (descending awardedCount): badge icon (its own file, alt = badge name), name, exact unlock line from payload, awardedCount (formatted 3,104,034 style), winRatePercentage (labelled "lifetime award share — how many players ever reached it, not your odds per throw"), pastDayAwardedCount, created date.
3. Reading the numbers: one block — First Wake-Up near-universal (0.919) vs Zone Collector 0.121 is the real long-game wall; the Frozen Kingdom badge proves zone 5's name.
4. Next links: /zones, /animals. FAQ none.

### /how-to-play — THE OVERVIEW PAGE (ships as a deliverable)
Must contain, in order: (a) what the game is + publisher + place ID (games.json); (b) the core loop in order: train Breath at fans → throw/play so the wake blast reaches sleeping animals → woken animals join and earn Cash (listing says even offline) → spend Cash on instruments (luck) and pen space → farther Breath reaches new zones; (c) run rules and limits: 5-player servers, no published end — collection is the endgame, 41+ animals/8 zones are the promise; (d) every element the listing names, one line each: Animals, Zones, Instruments, Breath, Luck, Cash/offline, Rarity families (Rare/Secret/Rainbow, Legendary per badge wording), Badges; (e) links INTO EVERY task page (/codes /game-passes /badges /animals /zones /instruments) — smoke asserts all six anchors exist. FAQ none.

### /animals
1. Official frame: 41+ animals across 8 zones; rarities Rare/Secret/Rainbow (listing) + Legendary (badge wording "or rarer" preserved verbatim in the badge tie-in line).
2. Named-animals table (community-facts.json `animals.named`): Animal | Zone | Rarity | Status. Blank cells stay "—"; single-report income figures NOT in this table (they are one playthrough; keep the claim out of a table a searcher will trust — mention in one caveat paragraph that players report income spans dollars to trillions per second, single-run figures, verify in-game).
3. The silhouette mechanic (community): unknown animals show dark until woken; Animal Index + Zone Collector badge link.
4. Next links: /zones, /badges. FAQ none.

### /zones
1. Official: 8 zones in a line, Breath sets reach (listing). Zone 5 = Frozen Kingdom (badge record).
2. Community rows: Cosmic Galaxy, Eternal Frost (12 animals, reported 28 Nov 2026), Echo Rift — each labelled community/single report; no invented numbers; breath thresholds cell says "not published".
3. Progression advice block (labelled advice): keep training Breath when waking repeats; upgrade instrument when new rows are all commons.
4. Next links: /animals, /game-passes (x2 BREATH row). FAQ none.

### /instruments
1. Official: 20 instruments boost Luck (listing). Luck changes rarity of woken animals, not range (three community reports agree + listing lists the systems separately — say the fact, cite nothing in body).
2. Honest gap block: no public source names all 20; the first purchases are wind instruments in the in-game music shop; the winter drop reportedly added three more (single community report — labelled).
3. Upgrade order block (advice label): WAKEUP cash → first instrument upgrade → alternate breath/instrument → best affordable before long breaks (community practice, labelled).
4. Pass interactions: x2/x4/x8 LUCK and VIP daily x1000 throw stack on luck (pass texts verbatim from payload).
5. Next links: /game-passes, /codes. FAQ none.

### /about (policy modules: scope, how figures are dated, ownership, official destinations)
Identity + scope (fan guide for the Roblox game by FixEyeGames), what it covers, the date model (each volatile block shows its check date), game/account/purchase problems belong to Roblox support and the developer group (links: official game page, group page, roblox.com/support). No fake inbox, no invented author.

### /privacy (modules: data handling, scripts, cookies, third parties, effective date)
Describe the ACTUAL shipped state: no ad units served (ads.txt ownership only, Auto ads off), no first-party analytics enabled on this deployment at launch — verify against the built HTML before finalising wording; Cloudflare/Next static hosting note; links to Roblox are third-party navigation. Effective date 5 December 2026.

### /contact (modules: guide feedback, game help routing)
Feedback route for the guide itself (none fabricated — state that corrections arrive via the Roblox community or the site's listing channel only when one exists; otherwise say the guide is updated on re-check and there is no mailbox yet — honest missing state); game bugs/suggestions → FixEyeGames group and Roblox page; account/billing → Roblox support (link). All three links real: official game URL, group URL, https://en.help.roblox.com/hc/en-us.

## 4. Footer / media / SEO inventory

- Footer per route: exactly one `<main>` one `<footer>`; site identity line; grouped internal links (all 8 primary + 3 policy, localized labels from dictionary); official links (game page, group page) `target="_blank"` + `rel="noopener noreferrer"`; the ONE provenance sentence; no ads, no raw URLs as link text.
- Media: `game-icon.png` (512²) in home `<main>` above the fold + header mark usage; `listing-hero.png` (768×432, caption says it is promotional art from the official listing); badge icons bound per row (5 files, `media/badge-<id>.png`). Passes/videos: declared `none` with the payload reasons. All files locally served, hashes in `media-manifest.json`. Alt text meaningful, non-empty, localized-keyed.
- Mark/favicon: NEW original mark for this site — rewrite `scripts/make-mark-assets.py` to draw a different mark (suggested: amber sunrise arc over a small sleeping-creature mound with a note glyph — geometric, no game art), regenerate `mark.png/svg`, `favicon.svg`, `icon-96/192.png`, `apple-touch-icon.png`, `media/og-card.png` (1200×630). The FIND-THE-ANOMALY eye mark must not ship. `check_no_competitor_refs`-style byte check: old `mark.png`/`og-card.png` sha256 must differ from the sibling repo's files.
- SEO: one origin from `site.ts`; every page unique title/desc/canonical; sitemap 11 URLs, lastmod from `SITEMAP_LAST_MODIFIED` (CST calendar rule from sibling), zero hreflang alternates (one locale); robots + llms.txt via the existing writers; OG card path `/media/og-card.png`, og:image/site_name updated to THIS site, no sibling URL anywhere in built HTML (tripwire: grep `find-the-anomaly|suzy|throwaseed|pages.dev` in `out/` must show only THIS project's pages.dev origin).
- AdSense trio: `public/ads.txt` keeps pub-1751212163990879 (ownership only), Auto ads OFF, no ad slots/placeholders anywhere; privacy copy must match that.

## 5. Gate re-pointing (sibling residue — every file below hardcodes the old site; re-point to THIS site's tables, keep the gate logic intact)

`scripts/`: nav-audit.test.mjs, nav-negative-tests.mjs, media-footer.contract.json + media-footer suites, official-facts-audit.mjs + official-facts-negative-tests.mjs, code-publication-audit.mjs/.test.mjs/negative-tests, copy-truth.test.mjs + negatives, lastmod-gate.mjs, route-parity.mjs, site-identity-audit.mjs/.test.mjs, static-smoke.mjs (routes array, origin import from site.ts, media names, anchor ids), locale-audit.mjs/negative, gen-sitemap-lastmod.mjs (route table + CST rule), gen-llms-config.mjs, final-gate-negative-tests.mjs, make-mark-assets.py, check-native-arch.cjs (keep), src/lib/i18n/content.ts + messages/types.ts + index.ts (fingerprint paths), src/app/sitemap.ts, global-not-found.tsx, (english)/layout.tsx, globals.css comments. Expected arrays derive from ROUTES (never a hardcoded URL count): sitemap `<loc>` count = ROUTES.length x LOCALES.length; alternates = 0 while one locale.
A case whose mutation cannot be applied is a FAILED case. Negative suites must assert THIS site's routes (/, /codes, /game-passes, /badges, /how-to-play, /animals, /zones, /instruments) and THIS site's entity ids (122281262593872 / 10775965400 / 159493385).

## 6. Acceptance (all must pass before commit; run from repo root)

```
export NEXT_PUBLIC_SITE_URL="https://wake-up-an-animal-guide-161.pages.dev"
npm run lint && npm run typecheck && npm run prebuild && npx next build && npm run postbuild
python3 /home/agent/.hermes/profiles/luban/skills/site-build-spec/scripts/verify_page_depth.py . --json   # via the vendored local copy: scripts/verify_page_depth_local.py
python3 /home/agent/.hermes/profiles/luban/scripts/check_no_competitor_refs.py --origin "$NEXT_PUBLIC_SITE_URL"   # run on the LIVE origin after deploy; also against out/ HTML
node scripts/static-smoke.mjs   # includes: one H1 per page, /how-to-play links all six task pages, 5 badge rows bind their icons, 8 pass rows bind prices, code count == rendered rows
```
Depth floors (shared contract, measured on built export `<main>` visible words): task 450, support 350, purchase 650, home 450, policy 300+modules. Table pages additionally render complete rows (5/5 badges, 8/8 passes, 2/2 codes).
Also: git diff --quiet -- src/data after build (no collector drift); `out/` fresh (mtime check); exactly one served locale; zero hreflang; canonical host == wake-up-an-animal-guide-161.pages.dev on every rendered page; no sibling string anywhere in `out/`.

## 7. Out of scope (do not build)

/script page or any script/exploit content · /tier-list (no own odds evidence) · /updates (one community report only; folded as dated notes) · extra locales · ads slots, Web Analytics enablement, AdSense submission, GSC submits · any new dependency without lockfile regeneration · hero video embeds.

## 8. One release batch

One commit with message: `Wake Up An Animal guide: 11 routes, live official badge/pass tables, dated codes, English dictionary launch`. Parent handles push + Cloudflare Pages project creation. Builder: do not push, do not create repos.
