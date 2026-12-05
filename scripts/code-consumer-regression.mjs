/**
 * Consumer regression: /codes HTML + codes.json read hooks for publication rules.
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { auditBuiltCodesPage, loadCodes } from "./code-publication-audit.mjs";

const ROOT = process.cwd();
const codesHtml = [join(ROOT, "out/codes.html"), join(ROOT, "out/codes/index.html")].find(existsSync);
if (!codesHtml) {
  console.error("FAIL out/codes.html missing — build first");
  process.exit(2);
}

const html = readFileSync(codesHtml, "utf8");
const payload = loadCodes(ROOT);
const { errors } = auditBuiltCodesPage(html, payload);
if (errors.length) {
  for (const e of errors) console.error(`FAIL ${e}`);
  process.exit(1);
}
console.log("code consumer regression passed: payload and /codes export agree");