#!/usr/bin/env node
/**
 * Per-URL significant-modification dates from REVIEWED records only.
 *
 * Declared SITEMAP_LAST_MODIFIED / routes.lastmod are the significant-change
 * source. Prior trustworthy manifest dates are preserved. Own-repo Git supplies
 * _headDate provenance only — never route-file edit dates, never parent HEAD,
 * never source checked_at. Unrecorded / future / invalid dates are omitted.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  cstToday,
  resolveLastmod,
  trustworthyDate,
} from "../src/lib/sitemap-dates.mjs";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "src", "generated", "sitemap-lastmod.json");
const ALTERNATE_MAP_FILES = [
  process.argv[2],
  "src/lib/site-config.ts",
  "src/lib/site.ts",
].filter(Boolean);

function git(args) {
  try {
    return execFileSync("git", args, {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 8 * 1024 * 1024,
    }).trim();
  } catch {
    return "";
  }
}

function ownGitAvailable() {
  const top = git(["rev-parse", "--show-toplevel"]);
  if (!top) return false;
  try {
    return path.resolve(top) === path.resolve(ROOT);
  } catch {
    return false;
  }
}

function readDeclaredMap() {
  const out = {};
  for (const rel of ALTERNATE_MAP_FILES) {
    const f = path.join(ROOT, rel);
    if (!fs.existsSync(f)) continue;
    const src = fs.readFileSync(f, "utf8");
    const m = src.match(/SITEMAP_LAST_MODIFIED[^=]*=\s*\{([\s\S]*?)\n\};/);
    if (!m) continue;
    const consts = Object.fromEntries(
      [...src.matchAll(/export const (\w+)\s*=\s*"(\d{4}-\d{2}-\d{2})"/g)].map((x) => [
        x[1],
        x[2],
      ]),
    );
    for (const [, route, expr] of m[1].matchAll(/"(\/[^"]*)":\s*([^,\n]+),/g)) {
      const v = expr.trim().replace(/,$/, "");
      const lit = v.match(/"(\d{4}-\d{2}-\d{2})"/);
      if (lit) out[route] = lit[1];
      else if (consts[v]) out[route] = consts[v];
    }
    if (Object.keys(out).length) break;
  }
  return out;
}

function listRoutes() {
  const appDir = path.join(ROOT, "src", "app");
  const routes = [];
  const walk = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const isGroup = /^\(.*\)$/.test(entry.name);
        walk(full, isGroup ? prefix : `${prefix}/${entry.name}`);
      } else if (entry.name === "page.tsx" || entry.name === "route.tsx") {
        routes.push(prefix === "" ? "/" : prefix);
      }
    }
  };
  walk(appDir, "");
  return [...new Set(routes)].sort();
}

function writeManifest({ routes, headDate, shallow = false, note }) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(
    OUT,
    JSON.stringify(
      {
        _comment:
          "Generated from reviewed significant-change records. Do not edit by hand. " +
          "Source: scripts/gen-sitemap-lastmod.mjs",
        _headDate: headDate,
        ...(shallow ? { _shallowClone: true } : {}),
        routes,
      },
      null,
      2,
    ) + "\n",
  );
  if (note) console.log(note);
}

function main() {
  const declared = readDeclaredMap();
  const routes = listRoutes();
  // CST calendar day: the Pages builder runs in UTC, so a same-morning CST
  // edit (00:00-08:00) must not be classified as future-dated.
  const today = process.env.SITEMAP_TODAY || cstToday();
  const ownGit = ownGitAvailable();
  const headDate = ownGit ? git(["log", "-1", "--format=%as"]) || null : null;
  const previous = fs.existsSync(OUT)
    ? JSON.parse(fs.readFileSync(OUT, "utf8"))
    : { routes: {} };
  const prevRoutes = previous.routes || {};

  const merged = {};
  let futureDropped = 0;
  for (const route of routes) {
    const rawDec = declared[route] ?? null;
    const rawPrev = prevRoutes[route] ?? null;
    if (rawDec && !trustworthyDate(rawDec, today)) futureDropped++;
    if (rawPrev && !trustworthyDate(rawPrev, today)) futureDropped++;
    const value = resolveLastmod(rawDec, rawPrev, today);
    if (value) merged[route] = value;
  }

  const shallow = !ownGit;
  writeManifest({
    routes: merged,
    headDate,
    shallow,
    note:
      `sitemap lastmod manifest: ${Object.keys(merged).length}/${routes.length} routes` +
      (futureDropped ? ` (dropped ${futureDropped} future/invalid)` : "") +
      (shallow ? " (no own git / provenance-only)" : "") +
      ` -> ${path.relative(ROOT, OUT)}`,
  });
}

main();
