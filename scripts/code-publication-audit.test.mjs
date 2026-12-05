/**
 * Offline code publication tests (Find The Anomaly tier shape).
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  auditCodesPayload,
  auditBuiltCodesPage,
  loadCodes,
  codeDisplayStatus,
  workingCodesFromPayload,
} from "./code-publication-audit.mjs";

test("payload: two community code rows validate", () => {
  const payload = loadCodes();
  const { errors, working, count } = auditCodesPayload(payload);
  assert.equal(errors.length, 0, errors.join("; "));
  assert.equal(count, 2);
  assert.equal(working.length, 2);
});

test("display status: active needs >=2 confirmations + active field (UPDATE1 has 5); the spaced row stays reported", () => {
  const payload = loadCodes();
  const active = payload.codes.find((r) => r.string === "UPDATE1");
  assert.equal(codeDisplayStatus(active), "active");
  const single = payload.codes.find((r) => r.string === "UPDATE 1");
  assert.equal(codeDisplayStatus(single), "reported");
});

test("workingCodesFromPayload returns all code literals", () => {
  const payload = loadCodes();
  const rows = workingCodesFromPayload(payload);
  assert.equal(rows.length, 2);
  assert.ok(rows.some((r) => r.string === "UPDATE1"));
  assert.ok(rows.some((r) => r.string === "UPDATE 1"));
});

test("built page auditor rejects official-provenance prose", () => {
  const payload = loadCodes();
  const html = `<!doctype html><html><body><main><p>The developer officially published these codes.</p>
<table><thead><tr><th>Code</th><th>Reward</th><th>Status</th></tr></thead><tbody></tbody></table>
</main></body></html>`;
  const { errors } = auditBuiltCodesPage(html, payload);
  assert.ok(errors.some((e) => /official provenance/i.test(e)));
});