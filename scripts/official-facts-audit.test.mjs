/**
 * Unit proof for official-facts-audit: payload truth + visible row binding.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import {
  auditBadgeTable,
  auditOfficialFactsExport,
  auditPassTable,
  auditPayloads,
} from "./official-facts-audit.mjs";

const cwd = process.cwd();
const json = (p) => JSON.parse(readFileSync(join(cwd, p), "utf8"));
const passes = json("src/data/game-passes.json").passes;
const badges = json("src/data/badges.json").badges;
const labels = json("src/lib/i18n/messages/en.json").data.labels;
const fmt = (n) => new Intl.NumberFormat("en-US").format(n);
let failed = 0;

function check(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`not ok - ${name}`);
    console.error(err && err.stack ? err.stack : err);
  }
}

const section = (id, head, rows) =>
  `<!doctype html><html><body><main><section id="${id}"><table><thead><tr>${head
    .map((h) => `<th>${h}</th>`)
    .join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join("")}</tr>`)
    .join("")}</tbody></table></section></main></body></html>`;

const passRows = (priceOf = (p) => fmt(p.price_robux)) =>
  passes.map((p) => [
    p.name,
    priceOf(p),
    p.displayDescription + (p.name === "Winter Pass" ? "Record created 26 Nov 2026, 08:54 UTC" : ""),
    "For sale",
  ]);

check("payloads carry the spec's official facts", () => {
  assert.deepEqual(auditPayloads(cwd), []);
});

check("pass table bound to own rows passes", () => {
  const html = section("passes", ["Pass", "Price (R$)", "What it does", "Sale status"], passRows());
  assert.deepEqual(auditPassTable(html, passes, labels), []);
});

check("an invented Robux price on a pass row fails", () => {
  const html = section(
    "passes",
    ["Pass", "Price (R$)", "What it does", "Sale status"],
    passRows((p) => (p.name === "VIP" ? "999" : fmt(p.price_robux))),
  );
  assert.match(auditPassTable(html, passes, labels).join(";"), /price cell "999"/);
});

check("a foreign effect text on a pass row fails", () => {
  const rows = passRows();
  rows[0][2] = "Bundle of perks";
  const html = section("passes", ["Pass", "Price (R$)", "What it does", "Sale status"], rows);
  assert.match(auditPassTable(html, passes, labels).join(";"), /effect text/);
});

check("Winter Pass row keeps its record-created date", () => {
  const rows = passRows();
  rows[0][2] = passes[0].displayDescription;
  const html = section("passes", ["Pass", "Price (R$)", "What it does", "Sale status"], rows);
  assert.match(auditPassTable(html, passes, labels).join(";"), /record-created date/);
});

const badgeRow = (b) => ["", b.name, b.displayDescription, fmt(b.awardedCount), String(b.winRatePercentage), fmt(b.pastDayAwardedCount), "13 Nov 2026, 15:40 UTC"];

check("badge table binds each row to its own counts", () => {
  const order = [...badges].sort((a, b) => b.awardedCount - a.awardedCount);
  const good = section("records", ["Icon", "Badge", "Unlock", "Times awarded", "Share", "Past day", "Created"], order.map(badgeRow));
  assert.deepEqual(auditBadgeTable(good, badges), []);
  const rows = order.map(badgeRow);
  rows[0][4] = "99.9";
  assert.match(
    auditBadgeTable(section("records", ["Icon", "Badge", "Unlock", "Times awarded", "Share", "Past day", "Created"], rows), badges).join(";"),
    /win-rate cell/,
  );
  assert.match(
    auditBadgeTable(section("records", ["Icon", "Badge"], rows.slice(0, 4)), badges).join(";"),
    /4 rows, want 5/,
  );
});

check("a badge count moved to the wrong row fails", () => {
  const order = [...badges].sort((a, b) => b.awardedCount - a.awardedCount);
  const rows = order.map(badgeRow);
  rows[0][3] = fmt(order[1].awardedCount);
  assert.match(
    auditBadgeTable(section("records", ["Icon", "Badge", "Unlock", "Times awarded", "Share", "Past day", "Created"], rows), badges).join(";"),
    /count/,
  );
});

check("export auditor passes the built site when out/ exists", () => {
  const out = join(cwd, "out");
  if (!existsSync(out)) {
    console.log("ok - export auditor skipped (no out/ yet)");
    return;
  }
  const { errors } = auditOfficialFactsExport(out, cwd);
  assert.deepEqual(errors, [], errors.join("\n"));
});

if (failed) {
  console.error(`\n${failed} official-facts unit check(s) failed`);
  process.exit(1);
}
console.log("\nofficial-facts unit checks passed");
