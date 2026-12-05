/** Fail-closed artifact cases: mutate a COPY of out/ and require the full smoke to reject it. */
import { readFileSync, writeFileSync, existsSync, cpSync, mkdirSync, rmSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const ROOT = process.cwd();

/** Replace every literal `from` in a built page; a no-op is a case defect. */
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
    mutate: (r) => edit(r, "/game-passes", ">116<", ">888<"),
    error: /price cell|not in the frozen payload|Robux amount/,
  },
  {
    id: "pass-description-rewritten",
    mutate: (r) => edit(r, "/game-passes", "Gold VIP tag, +20% money", "Gold VIP tag, +50% money"),
    error: /effect text|not match its own official/,
  },
  {
    id: "badge-share-hand-edited",
    mutate: (r) => edit(r, "/badges", "0.614", "0.999"),
    error: /win-rate cell/,
  },
  {
    id: "badge-count-edited",
    mutate: (r) => edit(r, "/badges", "3,104,034", "999,999"),
    error: /badge "First Wake-Up" count|not in the frozen payload/,
  },
  {
    id: "code-string-shadowed",
    mutate: (r) => edit(r, "/codes", "WAKEUP", "WAKEUPLONGER"),
    error: /!= payload \[WAKEUP, SNOWY\]|reward/,
  },
  {
    id: "place-id-removed-from-overview",
    mutate: (r) => edit(r, "/how-to-play", "122281262593872", "000000000000000"),
    error: /place id 122281262593872 not stated/,
  },
  {
    id: "fabricated-endings-framework-in-payload",
    mutate: (r) => patchJson(r, "src/data/community-facts.json", (d) => { d.endings = { rows: [] }; }),
    error: /fabricated events\/endings|events\/endings frameworks/,
  },
  {
    id: "badge-winrate-becomes-string",
    mutate: (r) => patchJson(r, "src/data/badges.json", (d) => { d.badges[0].winRatePercentage = "0.919"; }),
    error: /winRatePercentage must be a number/,
  },
  {
    id: "pass-count-shortened",
    mutate: (r) => patchJson(r, "src/data/game-passes.json", (d) => { d.passes = d.passes.slice(0, 7); }),
    error: /expected exactly 8 passes/,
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
    cpSync(join(ROOT, "node_modules", dep), join(root, "node_modules", dep), { recursive: true });
  }
}

const temp = mkdtempSync(join(tmpdir(), "official-facts-neg-"));
let failed = 0;
for (const c of cases) {
  const root = join(temp, c.id);
  copy(root);
  try {
    c.mutate(root);
  } catch (e) {
    console.error(`FAIL ${c.id}: case threw ${e.message}`);
    failed += 1;
    continue;
  }
  const r = spawnSync(process.execPath, [join(root, "scripts/static-smoke.mjs")], {
    cwd: root,
    env: process.env,
    encoding: "utf8",
    timeout: 180000,
  });
  const out = `${r.stdout}\n${r.stderr}`;
  if (r.status === 0 || !c.error.test(out)) {
    console.error(`FAIL ${c.id}: smoke did not fail as expected (exit ${r.status})`);
    console.error(out.slice(-600));
    failed += 1;
  } else {
    console.log(`ok   ${c.id}`);
  }
}
rmSync(temp, { recursive: true, force: true });
if (failed) process.exit(1);
console.log(`official-facts negative tests passed (${cases.length} cases)`);
