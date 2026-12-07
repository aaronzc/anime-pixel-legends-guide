/**
 * Offline cases for the Anime Pixel Legends code publication audit.
 */
import { readFileSync, writeFileSync, existsSync, cpSync, rmSync, mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { parse, serialize } from "parse5";
import { auditBuiltCodesPage, loadCodes } from "./code-publication-audit.mjs";

const ROOT = process.cwd();
const attr = (n, name) =>
  (n.attrs || []).find((a) => !a.prefix && !a.namespace && a.name === name)?.value;
const text = (n) =>
  n.nodeName === "#text"
    ? n.value
    : ["script", "style", "template"].includes(n.nodeName)
      ? ""
      : (n.childNodes || []).map(text).join("");
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
function nodes(n, fn) {
  return [...(fn(n) ? [n] : []), ...(n.childNodes || []).flatMap((c) => nodes(c, fn))];
}

function routeFile(root) {
  const file = [join(root, "out/codes.html"), join(root, "out/codes/index.html")].find(
    existsSync,
  );
  assert.ok(file, "fresh /codes export required");
  return file;
}

function setStatusCell(dir, code, status) {
  const file = routeFile(dir);
  const doc = parse(readFileSync(file, "utf8"));
  const tr = nodes(doc, (n) => n.nodeName === "tr").find((n) => {
    const c = nodes(n, (x) => x.nodeName === "code" && /\bcode-cell\b/.test(attr(x, "class") || ""))[0];
    return c && norm(text(c)) === code;
  });
  assert.ok(tr, `${code} row required`);
  const doc2 = parse(readFileSync(file, "utf8"));
  const table = nodes(doc2, (n) => n.nodeName === "table")[0];
  const headerRow = nodes(table, (n) => n.nodeName === "tr" && n.parentNode?.nodeName === "thead")[0];
  const headers = (headerRow.childNodes || [])
    .filter((n) => ["td", "th"].includes(n.nodeName))
    .map((c) => norm(text(c)).toLowerCase());
  const statusIdx = headers.findIndex((h) => /status/.test(h));
  assert.ok(statusIdx >= 0, "status column required");
  const target = nodes(doc2, (n) => n.nodeName === "tr" && !n.parentNode?.nodeName.match?.(/thead/)).find((n) => {
    const c = nodes(n, (x) => x.nodeName === "code" && /\bcode-cell\b/.test(attr(x, "class") || ""))[0];
    return c && norm(text(c)) === code;
  });
  assert.ok(target, `${code} body row required`);
  const cells = (target.childNodes || []).filter((n) => ["td", "th"].includes(n.nodeName));
  cells[statusIdx].childNodes = [{ nodeName: "#text", value: status, parentNode: cells[statusIdx] }];
  writeFileSync(file, serialize(doc2));
}

const cases = [
  {
    id: "official-provenance-injected",
    mutate: (dir) => {
      const file = routeFile(dir);
      const html = readFileSync(file, "utf8");
      writeFileSync(file, html.replace("</main>", "<p>These codes are officially published by Roblox.</p></main>"));
    },
    pattern: /official provenance/i,
  },
  {
    id: "active-row-demoted-to-reported",
    mutate: (dir) => setStatusCell(dir, "20KCCU", "Reported"),
    pattern: /code 20KCCU: status "Reported" must read Active/,
  },
  {
    id: "reward-edited",
    mutate: (dir) => {
      const file = routeFile(dir);
      const html = readFileSync(file, "utf8");
      const before = html;
      const after = html.replace("<td class=\"num\">100,000</td>", "<td class=\"num\">999,999</td>");
      assert.notEqual(after, before, "reward text not found in the codes table");
      writeFileSync(file, after);
    },
    pattern: /reward ".*999,999.*" != payload gems/i,
  },
  {
    id: "row-removed",
    mutate: (dir) => {
      const file = routeFile(dir);
      const html = readFileSync(file, "utf8");
      const after = html.replace(/<tr>(?:(?!<\/tr>)[\s\S])*?UPDATE3!<\/code>[\s\S]*?<\/tr>/, "");
      assert.notEqual(after, html, "row not found");
      writeFileSync(file, after);
    },
    pattern: /codes table has 1 rows|code-cell missing from page/,
  },
  {
    id: "reported-row-without-verify-line",
    mutate: (dir) => {
      const payloadFile = join(dir, "src/data/codes.json");
      const payload = JSON.parse(readFileSync(payloadFile, "utf8"));
      // make a confirmed active row into single_report-but-still-marked-active to force inconsistency
      const row = payload.codes.find((r) => r.string === "20KCCU");
      row.independent_confirmations = 1;
      row.publication_verdict = "single_report";
      // keep status active so display becomes 'reported' but summary counts now wrong
      writeFileSync(payloadFile, JSON.stringify(payload, null, 2));
    },
    pattern: /summary|must read Reported|reported display/i,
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
}

let failed = 0;
const temp = mkdtempSync(join(tmpdir(), "wua-codes-neg-"));
for (const c of cases) {
  const root = join(temp, c.id);
  copy(root);
  try {
    c.mutate(root);
    const html = readFileSync(routeFile(root), "utf8");
    const { errors } = auditBuiltCodesPage(html, loadCodes(root));
    if (!errors.some((e) => c.pattern.test(e))) {
      console.error(`FAIL ${c.id}: expected ${c.pattern}; got ${JSON.stringify(errors.slice(0, 4))}`);
      failed += 1;
    } else {
      console.log(`ok   ${c.id}`);
    }
  } catch (e) {
    console.error(`FAIL ${c.id}: ${e.message}`);
    failed += 1;
  }
}
rmSync(temp, { recursive: true, force: true });
if (failed) process.exit(1);
console.log("code publication negative tests passed");