// Executed CLI regression for footer controls outside the named nav groups.
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { parse, parseFragment, serialize } from "parse5";

const root = process.cwd();
const source = join(root, "out");
const scriptRoot = dirname(fileURLToPath(import.meta.url));
const auditCli = join(scriptRoot, "media-footer-audit.mjs");
const contract = join(scriptRoot, "media-footer.contract.json");
const snapshotFiles = ["index.html", "how-to-play.html", "game-passes.html"].concat(
  existsSync(join(source, "tl.html")) ? ["tl.html"] : [],
);
const originals = snapshotFiles.map((file) => [
  file,
  createHash("sha256").update(readFileSync(join(source, file))).digest("hex"),
]);
function find(node, tag) {
  if (node.nodeName === tag) return node;
  for (const child of node.childNodes || []) {
    const result = find(child, tag);
    if (result) return result;
  }
  return null;
}
const cases = [
  {
    id: "tl-footer-extra-destination",
    file: "tl.html",
    markup: '<a href="https://discord.gg/example" target="_blank" rel="noopener noreferrer">Community</a>',
    proof(footer) {
      return footer.childNodes.some((node) => node.nodeName === "a" && node.attrs.some((a) => a.name === "href" && a.value === "https://discord.gg/example"));
    },
    error: /\/tl: footer has unapproved destination https:\/\/discord\.gg\/example/,
  },
  {
    id: "footer-extra-destination",
    markup: '<a href="https://discord.gg/example" target="_blank" rel="noopener noreferrer">Community</a>',
    proof(footer) {
      return footer.childNodes.some((node) => node.nodeName === "a" && node.attrs.some((a) => a.name === "href" && a.value === "https://discord.gg/example"));
    },
    error: /unapproved destination/,
  },
  {
    id: "footer-opacity-zero-extra-anchor",
    markup:
      '<a style="opacity:0" href="https://example.invalid/unsupplied" target="_blank" rel="noopener noreferrer">Extra destination</a>',
    proof(footer) {
      return footer.childNodes.some(
        (node) =>
          node.nodeName === "a" &&
          node.attrs.some((a) => a.name === "href" && a.value === "https://example.invalid/unsupplied") &&
          node.attrs.some((a) => a.name === "style" && a.value === "opacity:0"),
      );
    },
    error: /unapproved destination/,
  },
  {
    id: "footer-hidden-form",
    markup: '<form hidden action="/not-implemented"><input name="message"></form>',
    proof(footer) {
      return footer.childNodes.some((node) => node.nodeName === "form" && node.attrs.some((a) => a.name === "hidden"));
    },
    error: /unsupplied contact form/,
  },
].filter((item) => !item.file || existsSync(join(source, item.file)));
for (const item of cases) assert.equal(typeof item.proof, "function", `missing case proof: ${item.id}`);
const work = mkdtempSync(join(tmpdir(), "footer-extra-negative-"));
let ran = 0;
try {
  // Pristine baseline FIRST: the real audit CLI must pass the unmutated export.
  const baseline = spawnSync(process.execPath, [auditCli, "--out-dir", source, "--contract", contract], { encoding: "utf8" });
  assert.equal(baseline.status, 0, `pristine baseline failed:\n${baseline.stdout}\n${baseline.stderr}`);
  console.log("ok baseline: pristine export passes the real audit CLI");
  for (const item of cases) {
    const out = join(work, item.id);
    cpSync(source, out, { recursive: true });
    const pagePath = join(out, item.file || "index.html");
    const before = readFileSync(pagePath, "utf8");
    const doc = parse(before);
    const footer = find(doc, "footer");
    assert.ok(footer, "real export footer missing");
    const nodes = parseFragment(item.markup).childNodes;
    for (const node of nodes) { node.parentNode = footer; footer.childNodes.push(node); }
    writeFileSync(pagePath, serialize(doc));
    const actual = parse(readFileSync(pagePath, "utf8"));
    assert.ok(item.proof(find(actual, "footer")), `case not proved: ${item.id}`);
    assert.notEqual(readFileSync(pagePath, "utf8"), before, "case was a no-op");
    const result = spawnSync(process.execPath, [auditCli, "--out-dir", out, "--contract", contract], { encoding: "utf8" });
    assert.ok(Number.isInteger(result.status) && result.status !== 0, `${item.id}: real audit CLI unexpectedly passed`);
    assert.match(`${result.stdout}\n${result.stderr}`, item.error);
    ran += 1;
    console.log(`ok ${item.id}: real CLI exit ${result.status}`);
  }
  const control = spawnSync(process.execPath, [auditCli, "--out-dir", source, "--contract", contract], { encoding: "utf8" });
  assert.equal(control.status, 0, `${control.stdout}\n${control.stderr}`);
  for (const [file, hash] of originals) assert.equal(createHash("sha256").update(readFileSync(join(source, file))).digest("hex"), hash, "original export changed");
  assert.equal(ran, cases.length);
  console.log(JSON.stringify({ declared: cases.length, ran, passed: ran, restored: true }));
} finally {
  rmSync(work, { recursive: true, force: true });
}
