Execute ROUND B only. Scope (docs/cursor-build-prompt.md item 3 + remaining dictionary):

1. Add pages blocks to src/lib/i18n/messages/en.json for /heroes /modes /pets /guilds /about /privacy /contact per docs/site-build-spec.md §2 metadata and §3 module order. Facts only from src/data/*.json (frozen).
2. Page components under src/app/(english)/ for all 11 routes per spec §2: rewrite the stale wrappers (index page.tsx, codes, game-passes, about, privacy, contact) and CREATE page.tsx for /wiki /heroes /modes /pets /guilds following the existing wrappers' module-driven pattern (read src/views/PageView.tsx first; reuse components; add the data cases this site needs — heroes 90-row table with filters, codes two status tables, modes table, pass table with per-row icons). No literal sentences in components; every string from the dictionary.
3. Rendered attributes of images equal intrinsic sizes from src/data/media-manifest.json (767x432 promo frames, 512x512 game icon, 150x150 pass icons; shrink with CSS only). promo-summon.png must NOT render anywhere.
4. Do NOT touch scripts/ gates this round. Do not git commit.

Checks before replying: npm run typecheck passes; node -e "JSON.parse(...en.json)" passes. Reply BUILDER_RB_DONE plus the list of page.tsx files and the en.json pages./ key count (must be 11).
