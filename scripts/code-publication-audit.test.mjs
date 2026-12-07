import assert from "node:assert/strict";
import test from "node:test";
import { auditCodesPayload, auditBuiltCodesPage, loadCodes, codeDisplayStatus, workingCodesFromPayload } from "./code-publication-audit.mjs";

test("payload: 16 code rows validate with expected tiers", () => {
  const payload = loadCodes();
  const res = auditCodesPayload(payload);
  assert.equal(res.errors.length, 0, res.errors.join("; "));
  assert.equal(res.count, 16);
  assert.equal(res.confirmed, 4);
  assert.equal(res.singleReport, 3);
  assert.equal(res.disputed, 9);
});

test("display status: confirmed active => active; single_report active => reported; disputed => disputed", () => {
  const payload = loadCodes();
  const confirmed = payload.codes.find((r) => r.publication_verdict === "confirmed");
  assert.equal(codeDisplayStatus(confirmed), "active");
  const single = payload.codes.find((r) => r.publication_verdict === "single_report");
  assert.equal(codeDisplayStatus(single), "reported");
  const disputed = payload.codes.find((r) => r.status === "disputed");
  assert.equal(codeDisplayStatus(disputed), "disputed");
});

test("publishable_new_codes is empty (no single-source promotion)", () => {
  const payload = loadCodes();
  assert.deepEqual(payload.publishable_new_codes, []);
});

test("workingCodesFromPayload returns all 16 rows", () => {
  const rows = workingCodesFromPayload(loadCodes());
  assert.equal(rows.length, 16);
});

test("built page auditor rejects official-provenance prose", () => {
  const payload = loadCodes();
  const html = `<!doctype html><html><body><main><p>The developer officially published these codes.</p>
<table><thead><tr><th>Code</th><th>Reward</th><th>Status</th></tr></thead><tbody></tbody></table>
</main></body></html>`;
  const { errors } = auditBuiltCodesPage(html, payload);
  assert.ok(errors.some((e) => /official provenance/i.test(e)));
});
