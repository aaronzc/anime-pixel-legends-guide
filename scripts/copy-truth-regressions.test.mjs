import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPayloadTruth, copyTruthFailures, domText } from "./copy-truth.mjs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const codes = JSON.parse(readFileSync(join(ROOT, "src/data/codes.json"), "utf8"));
const passes = JSON.parse(readFileSync(join(ROOT, "src/data/game-passes.json"), "utf8"));
const truth = buildPayloadTruth(codes, passes);
function failures(text, raw = false) {
  return copyTruthFailures(raw ? text : `<main><p>${text}</p></main>`, truth, raw ? "/llms.txt" : "/sample", { raw });
}
function rejected(text, expected, raw = false) {
  const errors = failures(text, raw);
  assert.ok(errors.some((error) => expected.test(error)), `${JSON.stringify(text)} wrongly passes: ${errors.join(" | ")}`);
}
for (const sample of ["The bundle costs 999 R$.", "For 999 R$, buy it.", "The bundle costs 999 R$each.", "The bundle costs 999 Robux."]) {
  test(`unpublished price rejected: ${sample}`, () => rejected(sample, /Robux amount|Robux.*total|price/i));
}
for (const sample of ["Thirteen reported working codes.", "Twenty reported working codes.", "A dozen reported working codes.", "Twelve reported working."]) {
  test(`typed working count rejected: ${sample}`, () => rejected(sample, /code count/i));
}
test("a non-zero count cannot be written as the expired count", () => rejected("Four expired codes.", /code count/i));
test("a non-zero count cannot be written as the disputed count", () => rejected("Two disputed codes.", /code count/i));
for (const sample of ["All nine are currently for sale, which is odd.", "Every one of the nine game passes costs Robux."]) {
  test(`total pass count cannot be waived by a nearby word: ${sample}`, () => rejected(sample, /game pass count/i));
}
test("cash total cannot impersonate a single reward", () => rejected("The reported Cash total is 10,000 Cash.", /Cash.*(?:total|sum)|total.*Cash/i));
test("pass total cannot impersonate a single price", () => rejected("All five together cost 299 Robux.", /Robux.*(?:total|sum)|total.*Robux/i));
for (const sample of ["We don’t publish numbers.", "We won’t guess the cash total.", "Never guess the amounts.", "Use the official codes list."]) {
  test(`public-process variant rejected: ${sample}`, () => rejected(sample, /research-process|official code/i));
}
test("llms wrong cheapest pass is rejected", () => rejected("VIP is the cheapest pass at 99 R$.", /cheapest/i, true));
test("llms wrong cheapest price is rejected", () => rejected("The cheapest pass costs 199 R$.", /cheapest/i, true));
for (const sample of ["The two passes raise what a run pays.", "VIP adds coins and Hard Mode skips Normal.", "None of the passes shows a price."]) {
  test(`valid scoped copy remains accepted: ${sample}`, () => assert.deepEqual(failures(sample), []));
}
test("no pass carries a price, so any priced cheapest claim is rejected", () =>
  rejected("VIP is the cheapest pass at 79 R$.", /cheapest|Robux amount/i));
for (const [key,value] of [["keywords","unofficial fan site"],["author","We do not publish numbers we cannot check"],["og:site_name","not affiliated with Roblox"],["og:image:alt","We won’t guess the cash total."]]) {
  test(`public metadata field is checked: ${key}`, () => {
    const html = `<html><head><meta name="${key}" content="${value}"></head><body><main></main></body></html>`;
    assert.ok(copyTruthFailures(html, truth, "/sample").some((s) => /public copy/.test(s)));
  });
}
test("ordinary encoded apostrophe decodes once", () => assert.equal(domText("<p>the game&#x27;s menu</p>"), "the game's menu"));
test("double-encoded visible entity is not decoded twice", () => assert.equal(domText("<p>the game&amp;apos;s menu</p>"), "the game&apos;s menu"));

// --- Review A round v16: eight false passes, all reproduced locally first. ---

test("aggregate claim with the total word AFTER the amount is caught", () =>
  rejected("10,000 Cash in total before you have sold a single tree.", /Cash total/));

test("expired count may not be written as 'N known codes have already stopped working'", () => {
  // The count written must be one the payload does NOT support. On an empty
  // codes payload that means any non-zero number.
  const written = truth.activeCodes.length === 0 ? 4 : truth.activeCodes.length;
  rejected(`${written} known codes have already stopped working.`, /code count/i);
});

test("'all the N game passes' is a total claim", () =>
  rejected("All the nine game passes are in this list.", /game pass count/i));

test("the cheapest price must be the price bound to the cheapest claim", () =>
  rejected("At 79 R$, the cheapest pass costs 99 R$.", /cheapest/i));

test("a comparison sentence cannot hide a wrong cheapest subject", () =>
  rejected("VIP, compared with Hard Mode, is the cheapest pass at 99 R$.", /cheapest/i));

test("JSON-LD caption is public copy", () => {
  const html = `<html><head><script type="application/ld+json">${JSON.stringify({
    "@type": "WebPage",
    primaryImageOfPage: { caption: "We won’t guess the cash total." },
  })}</script></head><body><main></main></body></html>`;
  assert.ok(copyTruthFailures(html, truth, "/sample").some((s) => /public copy/.test(s)));
});

test("a valid 'the two passes that raise' sentence stays accepted", () =>
  assert.deepEqual(failures("The two passes that raise what a sale pays."), []));

test("a valid 'three of the five passes overlap' sentence stays accepted", () =>
  assert.deepEqual(failures("Three of the five passes overlap with an upgrade track."), []));

test("a postfix aggregate is checked against the payload total", () => {
  // This codes payload pays Coins, not Cash, so its Cash total is 0: the postfix
  // branch accepts exactly that total and rejects any other figure.
  assert.equal(truth.cashTotal, 0);
  assert.deepEqual(failures(`${truth.cashTotal} Cash in total.`), []);
  rejected("300 Cash in total.", /Cash total/);
});

test("a 'the first four game passes' history row stays accepted", () =>
  assert.deepEqual(failures("The first four game passes arrived with the launch."), []));
