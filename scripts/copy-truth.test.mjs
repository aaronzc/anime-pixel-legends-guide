// Unit tests for the payload-derived public-copy truth rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BAN_FAMILIES,
  buildPayloadTruth,
  copyTruthFailures,
  domText,
} from "./copy-truth.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const passes = JSON.parse(readFileSync(join(ROOT, "src/data/game-passes.json"), "utf8"));
const codes = JSON.parse(readFileSync(join(ROOT, "src/data/codes.json"), "utf8"));
const truth = buildPayloadTruth(codes, passes);

test("payload truth: 8 passes, 7 for sale, cheapest 99 R$", () => {
  assert.equal(truth.passCount, 8);
  const purchasable = passes.passes.filter((p) => p.is_for_sale && typeof p.price_robux === "number");
  assert.equal(purchasable.length, 7);
  assert.equal(truth.cheapestPrice, 99);
  const expected = purchasable.map((p) => p.price_robux);
  const total = expected.reduce((a, b) => a + b, 0);
  for (const v of [...expected, total]) assert.ok(truth.robuxAmounts.has(v));
});

test("dom text does not insert a separator between inline elements", () => {
  const html = `<main><p>we will not <span>invent</span> numbers</p></main>`;
  assert.equal(domText(html), "we will not invent numbers");
});

test("research-process denial family catches invent phrasing", () => {
  const html = `<main><p>we will not invent numbers for this guide</p></main>`;
  const failures = copyTruthFailures(html, truth, "/");
  assert.ok(failures.some((f) => /research-process denial/i.test(f)));
});

test("code count claim must match payload active rows", () => {
  const html = `<main><p>There are nine reported working codes listed below.</p></main>`;
  const failures = copyTruthFailures(html, truth, "/");
  assert.ok(failures.some((f) => /code count/i.test(f)), failures.join("; "));
});

test("ban families are non-empty", () => {
  assert.ok(BAN_FAMILIES.length > 0);
});
