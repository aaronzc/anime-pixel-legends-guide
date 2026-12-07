/** Fail-closed artifact cases: mutate a COPY of out/ and require the full smoke to reject it. */
import { readFileSync, writeFileSync, existsSync, cpSync, mkdirSync, rmSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const ROOT = process.cwd();

function edit(root, route, from, to) {
  const file = join(root, "out", `${route.slice(1)}.html`);
  const before = readFileSync(file, "utf8");
  assert.ok(before.includes(from), `${route}: "${from}" not found`);
  const after = before.replaceAll(from, to);
  assert.notEqual(after, before, `${route}: "${from}" edit was a no-op`);
  writeFileSync(file, after);
}
function patchJson(root, rel, fn) {
  const file = join(root, rel);
  const data = JSON.parse(readFileSync(file, "utf8"));
  fn(data);
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

const cases = [
  {
    id: "pass-shows-invented-price",
    mutate: (r) => edit(r, "/game-passes", ">R$99<", ">R$888<"),
    error: /price cell|not in the frozen payload|Robux amount|expected/i,
  },
  {
    id: "pass-description-rewritten",
    mutate: (r) => edit(r, "/game-passes", "Double the chance of every equipment drop", "Triple the chance of every equipment drop"),
    error: /effect text|not match its own official/,
  },
  {
    id: "code-string-shadowed",
    mutate: (r) => edit(r, "/codes", "40KCCU", "40KCCUX"),
    error: /missing code string|code-cell missing|codes table/i,
  },
  {
    id: "active-total-tampered",
    mutate: (r) => edit(r, "/codes", "800,000", "900,000"),
    error: /active totals|800,000/i,
  },
  {
    id: "place-id-removed-from-wiki",
    mutate: (r) => edit(r, "/wiki", "127888232241302", "000000000000000"),
    error: /place id 127888232241302 not stated|127888232241302/,
  },
  {
    id: "hero-removed",
    mutate: (r) => edit(r, "/heroes", "Soul King", "Soul Queen"),
    error: /missing hero|Soul King/,
  },
  {
    id: "pass-count-shortened",
    mutate: (r) => patchJson(r, "src/data/game-passes.json", (d) => { d.passes = d.passes.slice(0, 7); }),
    error: /expected exactly 8 passes/,
  },
  {
    id: "badge-added",
    mutate: (r) => patchJson(r, "src/data/badges.json", (d) => { d.badges = [{ id: 1, name: "Fake" }]; d.n_badges = 1; }),
    error: /expected 0 badges/,
  },
  {
    id: "code-disputed-made-active",
    mutate: (r) => patchJson(r, "src/data/codes.json", (d) => { const row = d.codes.find((c)=>c.status==='disputed'); row.status='active'; row.publication_verdict='confirmed'; row.independent_confirmations=2; }),
    error: /expected 7 active|expected 9 disputed|n_active|n_disputed|active totals/i,
  },
];

function copy(root) {
  mkdirSync(root, { recursive: true });
  for (const folder of ["src", "scripts", "public", "out", "docs"]) {
    cpSync(join(ROOT, folder), join(root, folder), { recursive: true });
  }
  for (const file of ["package.json", "package-lock.json", "next.config.ts"]) {
    if (existsSync(join(ROOT, file))) cpSync(join(ROOT, file), join(root, file));
  }
  for (const dep of ["parse5", "entities", "css-tree", "mdn-data", "source-map-js"]) {
    const src = join(ROOT, "node_modules", dep);
    if (existsSync(src)) cpSync(src, join(root, "node_modules", dep), { recursive: true });
  }
}

const temp = mkdtempSync(join(tmpdir(), "apl-official-neg-"));
let failed = 0;
for (const c of cases) {
  const root = join(temp, c.id);
  copy(root);
  try { c.mutate(root); } catch (e) { console.error(`FAIL ${c.id}: case threw ${e.message}`); failed += 1; continue; }
  const r = spawnSync(process.execPath, [join(root, "scripts/static-smoke.mjs")], { cwd: root, env: process.env, encoding: "utf8", timeout: 180000 });
  const out = `${r.stdout}\n${r.stderr}`;
  if (r.status === 0 || !c.error.test(out)) {
    console.error(`FAIL ${c.id}: smoke did not fail as expected (exit ${r.status})`);
    console.error(out.slice(-800));
    failed += 1;
  } else {
    console.log(`ok   ${c.id}`);
  }
}
rmSync(temp, { recursive: true, force: true });
if (failed) process.exit(1);
console.log(`official-facts negative tests passed (${cases.length} cases)`);
