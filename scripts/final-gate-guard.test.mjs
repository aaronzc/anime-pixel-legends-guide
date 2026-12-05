import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

for (const [mode, reason] of [["missing", /missing mandatory case proof: r-dollar-end/], ["false", /case proof returned false: r-dollar-end/]]) {
  test(`final artifact proof ${mode} aborts before every costly smoke`, () => {
    const r = spawnSync(process.execPath, [resolve("scripts/final-gate-negative-tests.mjs"), `--inject-proof-failure=${mode}`], { cwd: process.cwd(), encoding: "utf8", env: process.env });
    const log = `${r.stdout}\n${r.stderr}`;
    assert.ok(Number.isInteger(r.status) && r.status !== 0, "real runner must return a readable non-zero status");
    assert.match(log, reason, "must fail for the named proof, not unrelated setup");
    assert.doesNotMatch(log, /COSTLY_SMOKE/, "no costly gate may run after a missing or false proof");
  });
}
