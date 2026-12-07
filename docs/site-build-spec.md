# Site Build Spec — Anime Pixel Legends Guide

Version: 1.0 (2026-12-07). Author: 鲁班 (parent). Builder: host coding agent — implement EXACTLY this contract. Stop and report on any self-contradiction; do not guess.

## 0. Identity, evidence and posture

- site_type: `game_demand_hub` (Roblox turn-based anime hero collector, fan guide), English-only launch on the day-one i18n framework.
- Entity (official games API, live read 2026-12-07): **[UPD3] Anime Pixel Legends**, place `127888232241302`, universe `10774764208`, developer group **FairsGames** (`52278791`), created 2026-11-05T05:55:17.95Z (UTC), store record updated 2026-12-07T01:19:50.962Z (UTC), RPG / Turn-based RPG, 24-player servers, MorphToR15. At read time: Visits 6,416,804 · Playing 83,164 · Favorites 20,936 · Votes 18,824▲ / 408▼ (live counts, not a window statistic).
- Badges: the official badge endpoint returns an empty list (2026-12-07). There is no badge page and no badge claim anywhere on the site.
- Trend verdict: ledger `do`, re-checked 2026-12-07; visits roughly sextupled between the scout pull and the build re-check (1.1M → 6.4M in two days).
- Suggest evidence (2026-12-07, reached=True, n_queries_used=2): bare seed → `anime pixel legends codes`, `anime pixel legends wiki`, `anime pixel legends roblox codes`; fallback seed → `anime pixel legends roblox`.
- SERP verdict (full P0 re-check, 2026-12-07): **contested via race exception**. Eleven close-match dedicated fan domains, ALL registered 2026-12-01..05 (RDAP dates; 2–6 days old; sitemaps of 10 / 22 / 31 URLs). The `codes` slot holds generic publishers (four) + one 5-day-old fan site. roblox.com holds slot 1 of the bare query. Mature dedicated incumbents: zero.
- Executable wedge (stated before entry): (1) a dated codes table that publishes the disagreement between its sources — seven rows active (four two-source confirmed, three single-report), nine disputed (one dated list says they stopped paying 2–3 December 2026) — instead of a flat "all working" wall; (2) the complete official store table (8 passes, live R$ prices, verbatim developer effect copy, one not-for-sale row) read the same day; (3) system pages for World Boss / Boss Rush / Elemental Rush / Secret Boss / Infinite Mode / Duels / Guilds named by the official UPD3 listing, each bound to the listing sentence rather than to invented numbers.
- Domain: NOT purchased (owner buys). Launch origin = `https://anime-pixel-legends-guide-8du.pages.dev` (CF-assigned subdomain, already set in `src/lib/site.ts`). The origin literal lives ONLY in `src/lib/site.ts`; `next.config.ts` and scripts import/read it there — never hold a second copy.
- Capture vs durable: capture-first micro-hub, 11 routes, real facts only.

## 1. Non-negotiable content rules (portfolio standing contract)

1. Every visible string in `src/lib/i18n/messages/en.json` keyed by page path and block. No literal sentence longer than a short label inside page components. One locale = no switcher, no hreflang alternates.
2. No competitor names or links in body copy. ONE footer sentence for provenance: "Figures come from the official Roblox listing, store records and public player reports, checked on the dates shown." Never per-row publisher tags, never a cadence promise ("daily", "every hour", "we re-check"). Publish check DATES only.
3. Status vocabulary for community claims: `official`, `community`, `single report`, `disputed`. Each community/disputed row carries a verify-in-game line where it matters. Never label unsourced advice official.
4. A stated count must equal what the page renders: 16 code rows (7 active + 9 disputed), 0 confirmed-expired, 8 passes (7 for sale, 1 not), 90 documented hero rows, 9 named modes (Story battles, Raids, World Boss, Boss Rush, Elemental Rush, Secret Boss, Infinite Mode, Live duels, Guild boss), 3 named guild features (boss, weekly quests, shop). The listing's promise is "90+ heroes"; prose says 90 documented against the 90+ the listing promises — never "exactly 90 heroes exist".
5. Banned visible strings (any casing): `competitor`, `wedge`, `source-count`, `unowned`, `fan wiki`, `our sources`, `sourced`, `sourced material`, `TBD`, `主公`, `scoreboard`, `freshness gap`, `other sites`, `no one else`, `we cannot confirm`, `← Home`, `guide grouping only`, raw endpoint text, `pub-1751212163990879` visible as text, `daily`, `re-checked every`. Footer identity: "Anime Pixel Legends Guide" + scope line "Independent fan guide for the Roblox game by FairsGames." NO affiliation disclaimer sentence elsewhere.
6. Dates shown carry their calendar and timezone where the source gives one: pass records display as `9 Nov 2026, 17:45 UTC` style from `created`/`updated` (store record dates — never worded as patch or launch claims). Codes display `Checked 7 December 2026`. The official description's UPD3 label is quoted as the listing's own wording.

## 2. Route table — exact metadata

| path | role | title | H1 | meta description (exact) |
|---|---|---|---|---|
| / | home dashboard (450) | Anime Pixel Legends on Roblox — Codes, Wiki, Heroes and Passes | Anime Pixel Legends Guide | A player guide to Anime Pixel Legends on Roblox: dated codes, all eight game passes with live prices, the 90-documented hero roster, and every boss mode the UPD3 listing names. |
| /codes | task (450, table-driven, complete rows) | Anime Pixel Legends Codes (December 2026) | Anime Pixel Legends Codes | Anime Pixel Legends codes checked 7 December 2026: seven reported working, nine disputed after the UPD3 milestone drop, what each pays in Gems, Ore and Crest Rolls, and how to redeem them. |
| /wiki | task/overview (450, links every task page) | Anime Pixel Legends Wiki: Loop, Systems and UPD3 | Anime Pixel Legends Wiki | What Anime Pixel Legends is and how the loop runs: summoning, rarities, awakening, raids to ABYSS, the global World Boss, guilds, pets, trading and offline rewards. |
| /game-passes | purchase (650) | Anime Pixel Legends Game Passes: Prices and What to Buy First | Anime Pixel Legends Game Passes | All eight Anime Pixel Legends game passes with live Robux prices from the store record, the developer's own effect text, and which ones to buy first. |
| /heroes | task (450, table-driven, 90 rows) | Anime Pixel Legends Heroes: Rarities, Roles and the 90-Hero Roster | Anime Pixel Legends Heroes | The Anime Pixel Legends hero roster as documented on 7 December 2026: 90 units from Rare to Divine, sorted by tier, role, element and rarity, with status labels. |
| /modes | task (450, table-driven) | Anime Pixel Legends Modes: Raids, World Boss, Rushes and Duels | Anime Pixel Legends Game Modes | Every battle mode in Anime Pixel Legends: story fights, raids to ABYSS difficulty, the global World Boss, Boss Rush, Elemental Rush, the secret boss, Infinite Mode and duels. |
| /pets | support (350) | Anime Pixel Legends Pets: Beast Eggs, Shinies and Bag Limits | Anime Pixel Legends Pets | How pets work in Anime Pixel Legends: hatching Beast Eggs, hunting shinies, the 100-slot bag the store copy documents, and what players still have to verify in-game. |
| /guilds | support (350) | Anime Pixel Legends Guilds: Boss, Weekly Quests and Guild Shop | Anime Pixel Legends Guilds | The guild systems Anime Pixel Legends names on its listing — a guild boss, weekly quests and a guild shop — what is documented about each, and what is still unknown. |
| /about | policy (300) | About This Guide — Anime Pixel Legends Guide | About This Guide | What this independent Anime Pixel Legends guide covers, how its figures are dated, and where game or account problems actually belong. |
| /privacy | policy (300) | Privacy Policy — Anime Pixel Legends Guide | Privacy Policy | How this Anime Pixel Legends fan guide handles visitor data, scripts installed and links to Roblox, effective 7 December 2026. |
| /contact | policy (300) | Contact and In-Game Help — Anime Pixel Legends Guide | Contact and In-Game Help | Where feedback about this guide goes, and where Roblox or Anime Pixel Legends account and purchase problems must go instead. |

Nav (from `src/lib/routes.ts`, already re-pointed): Home first, then wedges `/codes /wiki /game-passes` contiguous, then `/heroes /modes /pets /guilds`. MORE must NOT render (empty). `/wiki` is the overview page (`OVERVIEW_PATH`) and links all six task pages. Footer: About/Privacy/Contact + official links.

## 3. Page modules (ordered). Facts come ONLY from `src/data/*.json` frozen payloads — you may NOT edit those files.

### /codes
1. TitleBand: H1 + eyebrow "Checked 7 December 2026 · UPD3" (date, not cadence).
2. Summary line rendered from payload `summary`: 16 tracked rows — 7 reported active, 9 disputed, 0 confirmed expired.
3. Working codes table (`codes.json.codes` rows with status=active), columns Code | Gems | Ore | Crest Rolls | Status | First reported. Rows in payload order: 40KCCU, 30KCCU, 20KCCU, MAINT, THANKYOUCCU!, JUSTICEFORCRYUX!, Sorryreset!. Status cells: confirmed → "Active", single_report → "Reported". Trailing-! rows keep the ! in the string cell. Copy button per code (native clipboard + localised feedback).
4. Combined payout block rendered from `summary.active_totals`: the seven active rows add up to 800,000 Gems, 95,000 Ore and 1,900 Crest Rolls. The numbers come from the payload cells; the rendered totals equal the sum of the rendered rows (100+100+200+100+150+100+50 k).
5. Disputed block (`status=disputed`, 9 rows): UPDATE3!, THANKS1K, QOLUPDATE, SORRY4BUGS, THANKYOU1, UPDATE2, RELEASE, PIXELLEGENDS, THANK YOU. One intro sentence stating the disagreement: one dated public list still shows these paying, another dated 7 December 2026 reports they stopped paying on 2–3 December when the milestone codes went live. Same columns; Status cell "Disputed". Verify-in-game line once for the block.
6. Expired block: `expired: []` + `expired_note` — "No code has been confirmed dead by two independent sources as of 7 December 2026." Not "there are no expired codes ever".
7. Redeem steps (`codes.json.redemption.steps`, 5 ordered steps: More → Rewards → Codes tab → exact string incl. ! → Redeem; payouts show Gems, Ore and Crest Rolls; once per account).
8. Why a code fails (`codes.json.failure_cases`, 4 rows: exact-string/!, disputed meaning, once per Roblox account, box load timing).
9. What the rewards are for: one paragraph — Gems and Ore are the currencies the store itself prices against (VIP pays +25% gems and a daily 500-gem gift), Crest Rolls tie to the listing's crest system. Player judgement, no provenance narration.
10. Next-step links (visible, contextual): → /game-passes (INSTANT CREST ROLL rolls hundreds of crests), → /heroes, → /wiki. FAQ: none invented — omit FAQ schema.

### /wiki — THE OVERVIEW PAGE (ships as a deliverable, ≥450 visible words)
Must contain, in order: (a) background: what the game is (anime-inspired pixel-hero collector, turn-based RPG), publisher FairsGames, place ID 127888232241302, 24-player servers, created 5 November 2026, the listing title carries [UPD3] — all from `games.json`; (b) core loop in order: summon heroes and roll crests → build a team from the roster → fight story battles auto or manual, firing ultimates yourself → gear up and awaken → raids, the World Boss and the rushes keep paying gear and currency → pets, trading and guild work feed the same loop; (c) rules and limits: raids keep their own speed even with 2x SPEED, Mythic keeps its cutscene even with SKIP SUMMON ANIMATION, codes redeem once per Roblox account, offline rewards accrue while away, HATCH ALL is not on sale in the current store record; (d) every element the listing names, one line each: Heroes (90+), Rarity ladder (Rare→Divine, Mythic in store copy), Awakening, Gear/bags, Crests, Raids (ABYSS), World Boss, Boss Rush, Elemental Rush, Secret Boss, Infinite Mode, Guilds (boss/weekly quests/shop), Pets/Beast Eggs/shinies, Trading + Auction House, Duels, Auto/manual battles, Offline rewards, Codes via the developer Discord; (e) links INTO EVERY task page — /codes /game-passes /heroes /modes /pets /guilds — smoke asserts all six anchors exist. Media: `listing-hero.png` in the opening band, caption "Promotional art from the official Roblox listing, read 7 December 2026." FAQ none.

### /game-passes (650 words — decision support, not prose restatement)
1. Table of all 8 rows from `game-passes.json` (ascending price; the not-for-sale row last): Pass (its own icon bound to the row) | Price (R$) | What it does (developer's own description text verbatim) | Status (For sale / Not for sale). Seven for sale, R$99–R$399.
2. What each pass does NOT do (from the dev copy): 2x SPEED excludes raids; SKIP SUMMON ANIMATION keeps the Mythic cutscene; BIGGER BAG is gear slots only (250 base → 500), MORE PET STORAGE is pet slots only (100 → 200); HATCH ALL is a convenience row that is not purchasable in this store record; 2x DROPS doubles equipment drop chance (story, raids, secret boss) — it does not raise rarity odds anywhere the store text says otherwise.
3. Bundle arithmetic executed from payload cells and rendered: cheapest first pair = INSTANT CREST ROLL + SKIP SUMMON ANIMATION = R$198; all seven for-sale passes together = R$1,243; VIP at R$199 is the only recurring-income row (+25% gems, daily 500 gems, gold tag); the two R$99 rows are the cheapest entries. State only numbers the rendered rows show.
4. What happens if you buy nothing: codes pay Gems/Ore/Crest Rolls (link /codes); the bag caps only bite at 250 gear / 100 pets (store text); free play reaches every mode — speed and instant rolls are conveniences, not gates (label as advice).
5. Re-confirm price in the in-game store before buying (Robux prices shown are store records checked 7 Dec 2026).
6. Next links: /codes (free rewards first), /modes (what 2x DROPS feeds). FAQ none.

### /heroes (table-driven, complete rows)
1. Official frame band: the listing promises 90+ heroes from Rare up to Secret and Divine; Mythic is named in the store's own pass text; the documented roster below covers 90 heroes as of 7 December 2026, community status.
2. Distribution chips rendered from `community-facts.json.distributions` — rarity: Rare 18 · Epic 26 · Legendary 26 · Mythic 15 · Secret 4 · Divine 1 (sums to 90 and equals row counts); tier: S 15 · A 27 · B 30 · C 18; role and element likewise. Every chip figure equals a count over the rendered rows.
3. Roster table (`heroes`, 90 rows): Hero | Tier | Rarity | Role | Element | Skill | Status. No HP/ATK/Stars numbers anywhere (source figures looked derived and are excluded on purpose — do not restore them). Status label once per block: "Single report — verify in-game." Table filtering may reuse the sibling's TableFilter component.
4. Awakening block (labelled): the listing's own word is "Awaken them"; the SKIP SUMMON ANIMATION store text confirms summon cutscenes; reports say awakening materials drop from named raids (one example names a Twin Devils raid medal) — single report, verify in-game before planning a farm.
5. Media: `promo-awaken.png`, caption "AWAKEN YOUR HEROES — promotional art from the official listing."
6. Next links: /modes (where raid drops are reported), /game-passes (crest and summon passes). FAQ none.

### /modes (table-driven)
1. Mode table (9 rows; every row traceable to the official listing sentences + labelled community note where used): Story battles (auto or manual, fire ultimates yourself) · Raids (team up, up to ABYSS difficulty, own speed) · World Boss (global — every server fights together) · Boss Rush · Elemental Rush · Secret Boss (equipment drops named by the 2x DROPS store text) · Infinite Mode · Live duels (challenge other players) · Guild boss (guild members together — details on /guilds).
2. Status column per row: all nine are official-named by the listing; any payoff/detail beyond the listing sentence is `community` or `single report`; unknown cells say "not published".
3. Media: `promo-secrets.png`, caption "UNLOCK SECRETS — promotional art from the official listing."
4. Next links: /guilds, /heroes. FAQ none.

### /pets (support, 350)
1. Official frame: hatch pets and Beast Eggs, hunt for shinies (listing). The MORE PET STORAGE + HATCH ALL store rows are the official window on the limits: +100 pet slots to a 100 base (200 max); HATCH ALL "hatch every egg that is ready with one tap" — currently not on sale.
2. Honest gap block: no dated public source documents egg types, hatch timers or shiny rates — cells say "not published", never an invented rate.
3. Advice block (labelled): redeem codes first (Gems buy convenience), pets live inside the same bag-limit story as gear (point at the BIGGER BAG / MORE PET STORAGE rows).
4. Declared media: none — the listing frames cover summoning/awakening/guilds, not pets; adding one would be filler.
5. Next links: /game-passes, /codes. FAQ none.

### /guilds (support, 350)
1. Official trio, each one fact from the listing sentence: guild boss (members take it together), weekly quests, guild shop.
2. Known / still-unknown block: boss name, health, mechanics, rewards, reset cadence, guild size and creation cost are not documented by dated public sources — render as explicit "not published" rows; that honesty is the page's real answer, checked 7 December 2026.
3. Weekly quests + shop: same shape; what they pay is not published.
4. Media: `promo-guild.png`, caption "BUILD YOUR GUILD — promotional art from the official listing."
5. Next links: /modes (the guild boss sits beside the World Boss), /game-passes. FAQ none.

### /about (policy modules: scope, how figures are dated, ownership, official destinations)
Identity + scope (fan guide for the Roblox game by FairsGames), what it covers, the date model (each volatile block shows its check date), game/account/purchase problems belong to Roblox support and the developer group (links: official game page, group page, https://en.help.roblox.com/hc/en-us). The listing points players to the developer's Discord — the invite sits on the Roblox page's Social Links; reference that destination, never a fabricated invite URL. No fake inbox, no invented author.

### /privacy (modules: data handling, scripts, cookies, third parties, effective date)
Describe the ACTUAL shipped state: no ad units served (ads.txt ownership only, Auto ads off), no first-party analytics enabled on this deployment at launch — verify against the built HTML before finalising wording; Cloudflare/Next static hosting note; links to Roblox are third-party navigation. Effective date 7 December 2026.

### /contact (modules: guide feedback, game help routing)
Corrections reach the guide through the Roblox community; there is no mailbox yet — say so plainly (no fabricated address). Game bugs/suggestions → FairsGames group and the official game page; account/billing → Roblox help. All three links real: official game URL, group URL, https://en.help.roblox.com/hc/en-us.

## 4. Footer / media / SEO inventory

- Footer per route: exactly one `<main>` one `<footer>`; site identity line; grouped internal links (all 8 primary + 3 policy, localized labels from dictionary); official links (game page, group page) `target="_blank"` + `rel="noopener noreferrer"`; the ONE provenance sentence; no ads, no raw URLs as link text.
- Media (already placed in `public/media/`, hashes in `src/data/media-manifest.json` — the contract lists exactly these files):
  - `game-icon.png` 512×512 — home `<main>` identity chip (M1). Rendered width/height attributes = intrinsic 512×512; shrink with CSS only.
  - `listing-hero.png` 767×432 — /wiki opening band. `promo-awaken.png` 767×432 — /heroes. `promo-secrets.png` 767×432 — /modes. `promo-guild.png` 767×432 — /guilds.
  - `pass-2100116130.png pass-2094393419.png pass-2074504677.png pass-2075542770.png pass-2075980738.png pass-2075380687.png pass-2075926651.png pass-2079236311.png` — 150×150, one per /game-passes row, bound to that row's name (M6). Rendered attrs 150×150.
  - `promo-summon.png` — kept in `public/media/` but declared unused (manifest carries the reason). It must NOT render on any page.
  - Badge icons: none — the game has no badges (badges.json note). No page mentions badges.
  - Alt text: meaningful, non-empty, from the dictionary. All files locally served.
- Mark/favicon: NEW original mark — rewrite `scripts/make-mark-assets.py` to draw a geometric gold pixel-star crest with a cyan bolt notch on dark indigo (no game art, no anime figure). Regenerate `mark.png/svg`, `favicon.svg`, `icon-96/192.png`, `apple-touch-icon.png`, `favicon.ico`, `media/og-card.png` (1200×630, this site's name). Then set `ICON_VERSION = "v-" + sha256(public/mark.svg)[:8]` (SVG bytes, not png). Byte-check: the new `mark.png`/`og-card.png` sha256 must differ from `/home/agent/works/roblox/wake-up-an-animal-guide/public/` equivalents.
- SEO: one origin from `site.ts`; every page unique title/desc/canonical; sitemap 11 URLs, lastmod 2026-12-07 from the declared table (CST calendar rule from sibling), zero hreflang alternates (one locale); robots + llms.txt via the existing writers; OG card `/media/og-card.png`, og:image/site_name this site only. Tripwire: `grep -ri "wake-up-an-animal|Wake Up An Animal|FixEyeGames|throwaseed|suzy|find-the-anomaly" src/ out/ scripts/ public/` — zero hits outside docs/ reference notes.
- AdSense trio: `public/ads.txt` keeps pub-1751212163990879 (ownership only), Auto ads OFF, no ad slots/placeholders anywhere; privacy copy must match that.

## 5. Gate re-pointing (sibling residue — every file below hardcodes the old site; re-point to THIS site's tables, keep the gate logic intact)

`scripts/`: nav-audit.test.mjs, nav-negative-tests.mjs, media-footer.contract.json + media-footer suites (use the §4 file list — the 8 pass icons, the four rendered promo frames, game-icon; `promo-summon.png` declared-unused), official-facts-audit.mjs + official-facts-negative-tests.mjs (entity ids 127888232241302 / 10774764208 / 52278791; 8 passes with prices 99/99/149/149/149/199/399 and one not-for-sale; 16 code rows; zero badges), code-publication-audit.mjs/.test.mjs/negative-tests (verdicts from payload: confirmed 4, single_report 3, disputed 9; `publishable_new_codes` empty — no row may show "Active" on a single source; single-report rows render "Reported"), copy-truth.test.mjs + copy-truth-negative-tests.mjs (counts 16/7/9/8/90/9; ban list §1.5 plus this site's tells: any "all working codes" claim, any per-row publisher name, any "we check daily"), lastmod-gate.mjs (replace the sibling history simulation with this site's manifest==route-table gate: drift/future-date/missing-route/determinism mutations), route-parity.mjs, site-identity-audit.mjs/.test.mjs ("Anime Pixel Legends Guide", FairsGames scope line), static-smoke.mjs (routes array per §2, TITLE_H1 pairs per §2, media names, anchor ids, origin import from site.ts, word floors §2, /wiki links all six task pages), locale-audit.mjs/negative, gen-sitemap-lastmod.mjs (route table + CST rule), gen-llms-config.mjs, final-gate-negative-tests.mjs, make-mark-assets.py, check-native-arch.cjs (keep), src/lib/i18n/content.ts + messages/types.ts + index.ts (fingerprint paths), src/app/sitemap.ts, global-not-found.tsx, (english)/layout.tsx, globals.css comments. Expected arrays derive from ROUTES (never a hardcoded URL count): sitemap `<loc>` count = ROUTES.length × LOCALES.length = 11; alternates = 0 while one locale.
A case whose mutation cannot be applied is a FAILED case. Negative suites must assert THIS site's routes (/, /codes, /wiki, /game-passes, /heroes, /modes, /pets, /guilds) and THIS site's entity ids (127888232241302 / 10774764208 / 52278791).

## 6. Acceptance (all must pass before commit; run from repo root)

```
export NEXT_PUBLIC_SITE_URL="https://anime-pixel-legends-guide-8du.pages.dev"
npm run lint && npm run typecheck && npm run prebuild && npx next build && npm run postbuild
npm run test:depth   # vendored scripts/verify_page_depth_local.py
python3 /home/agent/.hermes/profiles/luban/skills/site-build-spec/scripts/verify_page_depth.py . --json
node scripts/static-smoke.mjs
```
After deploy (parent): `python3 /home/agent/.hermes/profiles/luban/scripts/check_no_competitor_refs.py --origin "https://anime-pixel-legends-guide-8du.pages.dev"`.
Depth floors (visible `<main>` words, built export): task 450 (/codes /wiki /heroes /modes), purchase 650 (/game-passes), home 450, support 350 (/pets /guilds), policy 300 (/about /privacy /contact). Table pages additionally render complete rows: 16/16 codes, 8/8 passes, 90/90 heroes, 9/9 modes.
Also: `git diff --quiet -- src/data` after build (no collector drift); `out/` fresh (mtime check); exactly one served locale; zero hreflang; canonical host == anime-pixel-legends-guide-8du.pages.dev on every rendered page; no sibling string anywhere in `out/`.

## 7. Out of scope (do not build)

/script or exploit content · /badges or any badge mention · a standalone /tier-list page (tier lives as one labelled column on /heroes) · hero numeric stats (excluded by §3 — do not "restore" them) · /updates page (two dated notes fold into /wiki and /codes) · extra locales · ads slots, Web Analytics enablement, AdSense submission, GSC submits · any new dependency without lockfile regeneration · video embeds · the developer Discord invite URL (point at the listing's Social Links instead).

## 8. One release batch

One commit: `Anime Pixel Legends guide: 11 routes, dated codes with disputed block, live pass table, 90-hero roster, English dictionary launch`. Parent handles push + Pages deployment. Builder: do not push, do not create repos or Pages projects.
