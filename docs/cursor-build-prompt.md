# Build task — anime-pixel-legends-guide

You are building this site inside an existing toolchain scaffold (copied from a sibling portfolio site; the parent has already re-pointed identity files and replaced all site-specific payloads). Host project path: /Users/aaronzc/works/agentworks/roblox/anime-pixel-legends-guide

READ FIRST, IN ORDER:
1. docs/site-build-spec.md — the complete contract. Every route, title, H1, module order, fact source, gate and acceptance command is there. It is the only authority; do not invent routes, facts, numbers or pages it does not name.
2. src/data/*.json — frozen payloads the parent wrote from live official APIs and dated public reports (games, group, badges (empty), game-passes, codes, community-facts, media-manifest). Pages render from these; you may NOT edit these files. `git diff --quiet -- src/data` must stay green. If a spec module asks for a fact the payload does not carry, STOP and report — never invent a key.
3. src/lib/routes.ts + src/lib/site.ts + docs/locales.contract.json — already re-pointed to this site (11 routes, origin anime-pixel-legends-guide-8du.pages.dev, entities 127888232241302 / 10774764208 / 52278791). Do not change paths, order, entity ids or the origin.

WHAT ALREADY EXISTS (keep working): toolchain scripts/, src/components/, i18n loader, fonts, eslint/tsconfig, public/_headers, ads.txt, public/media/* image files.

WHAT YOU MUST BUILD:
- src/lib/i18n/messages/en.json — full dictionary keyed by page path and block for all 11 routes per spec §2–§3. This is where ALL prose lives.
- src/lib/i18n/content.ts, messages/types.ts — re-point to this site's routes/entities/fingerprint paths.
- Page components under src/app/(english)/ for: /, /codes, /wiki, /game-passes, /heroes, /modes, /pets, /guilds, /about, /privacy, /contact. The sibling's old task-route directories were removed; the remaining wrappers (page.tsx, codes, game-passes, about, privacy, contact) still carry STALE sibling prose — rewrite them per this spec. Follow src/views/PageView.tsx and the existing page wrappers' module-driven pattern; reuse PageShell/Section/TitleBand/FaqBlock/CopyButton/StatusMark/TableFilter/JsonLd/ExternalLink components.
- scripts/*: re-point every site-bound expected array, media filename, anchor id, entity id and identity string listed in spec §5. Derive expectations from ROUTES (no hardcoded URL counts; sitemap expectation = ROUTES.length × LOCALES.length). Any path pointing at /home/agent/... must become a repo-local script.
- scripts/make-mark-assets.py: draw the NEW original mark per spec §4 (geometric gold pixel-star crest, cyan bolt notch, dark indigo field), regenerate all icon assets + media/og-card.png, then set ICON_VERSION in src/lib/site.ts to "v-" + sha256(public/mark.svg)[:8].
- npm run assets is NOT wired here; no live collector may run inside prebuild.

RULES (violations fail the release):
- Every visible string in the dictionary; page components contain no literal sentences.
- No competitor/site names or links in body copy; one provenance sentence in the footer; dates only, never cadence promises; banned-string list in spec §1.5.
- Counts on pages must equal rendered rows: 16 code rows (7 active + 9 disputed), 8 passes (7 for sale, 1 not), 90 hero rows, 9 modes. Active totals 800,000 Gems / 95,000 Ore / 1,900 Crest Rolls come from the payload summary — never typed inline.
- A single-source code renders "Reported", never "Active"; confirmed rows render "Active"; disputed rows render "Disputed" with the dated disagreement sentence.
- No hero HP/ATK/Stars numbers anywhere.
- English-only: no switcher, no hreflang, no locale prefixes.
- Do not git commit, do not push, do not create GitHub/Cloudflare resources.

FINISH CRITERIA (run and make all green, fix until they are):
export NEXT_PUBLIC_SITE_URL="https://anime-pixel-legends-guide-8du.pages.dev"
npm run lint && npm run typecheck && npm run prebuild && npx next build && npm run postbuild && npm run test:depth && git diff --quiet -- src/data
Then run the full negative chain: npm run qa:frozen
Also grep -ri "wake-up-an-animal|Wake Up An Animal|FixEyeGames|throwaseed|suzy|find-the-anomaly" src/ out/ scripts/ public/ — zero hits outside docs/ reference notes.
Stop and report if any spec line contradicts another or a required fact is missing from the payloads.
