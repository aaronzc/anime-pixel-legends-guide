import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditSvgIdentity,
  auditIconLinks,
  resolveIconVersion,
  NAME,
} from "./site-identity-audit.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const mark = join(root, "public/mark.svg");
const iconVersion = resolveIconVersion(root);

test("ICON_VERSION resolves from site.ts when mark is absent", () => {
  if (!existsSync(mark)) {
    assert.equal(iconVersion, "v-pending");
    return;
  }
  assert.notEqual(iconVersion, "");
});

test("approved SVG mark bytes and identity pass when mark exists", () => {
  if (!existsSync(mark)) {
    console.log("skip - no public/mark.svg yet");
    return;
  }
  const svg = readFileSync(mark);
  assert.deepEqual(auditSvgIdentity(svg, "mark.svg", root), []);
  assert.ok(svg.toString().includes(NAME));
});

test("stale icon token is rejected", () => {
  const paths = ["/favicon.ico", "/favicon.svg", "/icon-96.png", "/icon-192.png", "/apple-touch-icon.png"];
  const html = `<html><head>${paths
    .map((p) => `<link rel='${p.includes("apple") ? "apple-touch-icon" : "icon"}' href='${p}?v=${iconVersion}'>`)
    .join("")}</head><body></body></html>`;
  assert.deepEqual(auditIconLinks(html, "/", iconVersion), []);
  assert.ok(
    auditIconLinks(html.replaceAll(iconVersion, "v-deadbeef"), "/codes", iconVersion).some((e) =>
      /stale|missing/.test(e),
    ),
  );
});