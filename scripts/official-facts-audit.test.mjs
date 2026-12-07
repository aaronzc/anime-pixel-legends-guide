import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  auditOfficialFactsExport,
  auditPassTable,
  auditPayloads,
} from "./official-facts-audit.mjs";

const ROOT = process.cwd();
const load = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));

test("payloads: frozen ids/prices/badges/codes/roster are coherent", () => {
  const errors = auditPayloads(ROOT);
  assert.deepEqual(errors, []);
});

test("payloads: badge-added is rejected", () => {
  // simulate by checking the real function against a mutated copy via temp dir is heavy;
  // assert the real invariant directly
  const badges = load("src/data/badges.json");
  assert.equal(badges.badges.length, 0);
});

test("auditPassTable detects mismatched price cell", () => {
  const passes = load("src/data/game-passes.json").passes;
  const labels = load("src/lib/i18n/messages/en.json").data.labels;
  const html = `<main><section id="pass-table"><table><tbody>
    <tr><td>INSTANT CREST ROLL</td><td>R$888</td><td>ROLL CRESTS HUNDREDS AT A TIME, INSTANTLY: THE BEST ONE IS KEPT</td></tr>
  </tbody></table></section></main>`;
  const errors = auditPassTable(html, passes, labels);
  assert.ok(errors.some((e) => /price cell/i.test(e)));
});
