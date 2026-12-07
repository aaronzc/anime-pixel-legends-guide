Execute ROUND A only. Scope (docs/cursor-build-prompt.md items 1–2):

1. Rewrite src/lib/i18n/messages/en.json: keep the structural conventions of the existing file (pages./<route>.modules blocks keyed by module id, common, nav, footer, data.labels). DELETE every stale sibling key (routes /animals /zones /instruments /badges /how-to-play and wake-up strings). WRITE full blocks for: common/nav/footer/data.labels + pages / (home dashboard), /codes, /wiki, /game-passes — exactly per docs/site-build-spec.md §2 route metadata and §3 module order. All prose lives here; facts only from src/data/*.json (frozen — never edit).
2. Re-point src/lib/i18n/content.ts and src/lib/i18n/messages/types.ts to this site's routes/entities/fingerprint paths.
3. Do NOT touch scripts/, src/app pages, src/views/PageView.tsx (beyond nothing), or src/data/.

Checks before replying: node -e "JSON.parse(require('fs').readFileSync('src/lib/i18n/messages/en.json','utf8'))" passes; npx tsc --noEmit -p tsconfig.json may still fail on stale pages — that is acceptable this round; do not report it as a blocker.
Reply BUILDER_RA_DONE plus the top-level key list of en.json and the count of pages./ keys.
