# Build task — wake-up-an-animal-guide

You are building this site from scratch inside an existing toolchain scaffold (copied from a sibling portfolio site; the sibling's site-specific files were already cleared or re-pointed).

READ FIRST, IN ORDER:
1. docs/site-build-spec.md — the complete contract. Every route, title, H1, module order, fact source, gate and acceptance command is there. It is the only authority; do not invent routes, facts, numbers or pages it does not name.
2. src/data/*.json — frozen official payloads (games, badges, game-passes, codes, community-facts, group, media-manifest). Pages render from these; you may NOT edit these files (their facts were read live from official APIs; the gate `git diff --quiet -- src/data` must stay green).
3. src/lib/routes.ts + src/lib/site.ts — already re-pointed to this site. Do not change paths, order, entity ids or the origin.

WHAT ALREADY EXISTS (keep working): the toolchain scripts/, src/components/, i18n loader, fonts, eslint/tsconfig, public/_headers, ads.txt.

WHAT YOU MUST BUILD:
- src/lib/i18n/messages/en.json — full dictionary keyed by page path and block for all 11 routes per spec §2–§3 (this is where ALL prose lives).
- src/lib/i18n/content.ts, messages/types.ts — re-point to this site's routes/entities.
- 11 page components under src/app/(english)/ per spec §2 routes: /, /codes, /game-passes, /badges, /how-to-play, /animals, /zones, /instruments, /about, /privacy, /contact. Reuse the existing components (PageShell/Section/TitleBand/FaqBlock/CopyButton/WinRateMeter/StatusMark/JsonLd/ExternalLink...) the sibling pages used — read the sibling repo at /Users/aaronzc/works/agentworks/roblox/find-the-anomaly-guide/src/app/(english)/ for reference patterns ONLY; its prose, data and anchors are stale.
- scripts/*: re-point every site-bound expected array, media filename, anchor id, entity id and identity string in the gate suites listed in spec §5. Derive expectations from ROUTES (no hardcoded URL counts). Any path pointing at /home/agent/... must become a repo-local script.
- scripts/make-mark-assets.py: draw a NEW original mark for this site (spec §4), regenerate all icon assets.
- npm run assets is NOT wired here; no live collector may run inside prebuild.

RULES (violations fail the release):
- Every visible string in the dictionary; page components contain no literal sentences.
- No competitor/site names or links in body copy; one provenance sentence in the footer; dates only, never cadence promises; banned-string list in spec §1.5.
- Counts on pages must equal rendered rows (5 badges, 8 passes, 2 codes).
- English-only: no switcher, no hreflang, no locale prefixes.
- Do not git commit, do not push, do not create GitHub/Cloudflare resources.

FINISH CRITERIA (run and make all green, fix until they are):
export NEXT_PUBLIC_SITE_URL="https://wake-up-an-animal-guide-161.pages.dev"
npm run lint && npm run typecheck && npm run prebuild && npx next build && npm run postbuild && npm run test:depth && git diff --quiet -- src/data
Also grep -ri "find-the-anomaly\|Find The Anomaly\|anomalies\|suzy\|throwaseed" src/ out/ scripts/ — zero hits outside this spec's reference notes.
Stop and report if any spec line contradicts another or a required fact is missing from the payloads.
