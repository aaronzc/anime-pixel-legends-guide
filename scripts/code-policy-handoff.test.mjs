import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { parse, serialize } from "parse5";
import { validCheckDate } from "../src/lib/code-authority.mjs";
import { buildPayloadTruth } from "./copy-truth.mjs";
import {
  auditBuiltCodesPage,
  auditCodesPayload,
  codeDisplayStatus,
  workingCodesFromPayload,
} from "./code-publication-audit.mjs";

const payload = JSON.parse(readFileSync("src/data/codes.json", "utf8"));
const passes = JSON.parse(readFileSync("src/data/game-passes.json", "utf8"));
const html = existsSync("out/codes.html") ? readFileSync("out/codes.html", "utf8") : "";

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const attr = (n, k) =>
  (n.attrs || []).find((a) => !a.namespace && !a.prefix && a.name === k)?.value;
const text = (n) =>
  n.nodeName === "#text"
    ? n.value
    : ["script", "style"].includes(n.nodeName)
      ? ""
      : (n.childNodes || []).map(text).join("");
function nodes(n, p) {
  return [...(p(n) ? [n] : []), ...(n.childNodes || []).flatMap((c) => nodes(c, p))];
}
function one(ns, label) {
  assert.equal(ns.length, 1, label);
  return ns[0];
}
function corruptHtml(mutate) {
  const d = parse(html);
  mutate(d);
  return serialize(d);
}
function currentClone() {
  return structuredClone(payload);
}
function row(p) {
  return p.codes.find((r) => r.string === "UPDATE1");
}
function checkCounts(p) {
  assert.equal(
    buildPayloadTruth(p, passes).activeCodes.length,
    p.codes.filter((r) => String(r.status || "").toLowerCase() === "active").length,
  );
  assert.equal(workingCodesFromPayload(p).length, p.codes.length);
}

test("handoff pristine counts share the publication engine", () => checkCounts(payload));

test("handoff single report never earns Active display", () => {
  const p = currentClone();
  const r = row(p);
  r.independent_confirmations = 1;
  assert.equal(codeDisplayStatus(r), "reported");
  // A demoted row must carry its verify-in-game line, or the audit rejects it.
  assert.match(auditCodesPayload(p).errors.join(";"), /needs its verify_in_game line/);
  r.verify_in_game = "Verify in-game.";
  assert.equal(auditCodesPayload(p).errors.length, 0);
});

test("handoff under-threshold active row renders as reported", () => {
  const p = currentClone();
  const r = row(p);
  r.independent_confirmations = 1;
  assert.equal(codeDisplayStatus(r), "reported");
});

test("handoff status check disagrees with independent_confirmations", () => {
  const p = currentClone();
  const r = row(p);
  r.status = "check";
  assert.equal(codeDisplayStatus(r), "reported");
});

test("built page rejects Active label when display is reported", () => {
  if (!html) return;
  const p = currentClone();
  const r = row(p);
  r.independent_confirmations = 1;
  const bad = corruptHtml((doc) => {
    const tr = nodes(doc, (n) => {
      if (n.nodeName !== "tr") return false;
      const code = nodes(
        n,
        (c) => c.nodeName === "code" && /\bcode-cell\b/.test(attr(c, "class") || ""),
      )[0];
      return code && norm(text(code)) === "UPDATE1";
    })[0];
    assert.ok(tr, "UPDATE1 row required");
    const cells = (tr.childNodes || []).filter((n) => ["td", "th"].includes(n.nodeName));
    cells[2].childNodes = [{ nodeName: "#text", value: "Active", parentNode: cells[2] }];
  });
  assert.ok(
    auditBuiltCodesPage(bad, p).errors.some((e) => /UPDATE1.*status/i.test(e)),
  );
});

for (const date of [
  "2026-02-30T03:41:56.000Z",
  "2026-11-31",
  "99/99/2026",
  "31 November 2026",
]) {
  test(`invalid publisher calendar ${date}`, () => assert.equal(validCheckDate(date), false));
}
for (const date of [
  "2024-02-29",
  "2026-11-21T03:41:56.000Z",
  "11/21/2026",
  "21 November 2026",
  "November 21, 2026",
]) {
  test(`valid publisher calendar ${date}`, () => assert.equal(validCheckDate(date), true));
}

test("pristine actual codes export passes scoped binding", () => {
  if (!html) return;
  assert.deepEqual(auditBuiltCodesPage(html, payload).errors, []);
});