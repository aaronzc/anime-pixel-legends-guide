#!/usr/bin/env node
/**
 * Write llms.txt (llmstxt.org v2) for a Next.js static export.
 *
 * One script, every site. The route list comes from a JSON config so the
 * llms.txt can never drift from the sitemap: the script reads the built
 * sitemap.xml and REFUSES to write when a configured route is missing from it.
 *
 * Usage:
 *   node write-llms.mjs <config.json>
 *
 * Config shape:
 * {
 *   "outDir": "out",
 *   // no "origin" key: the origin comes from src/lib/site.ts (one definition)
 *   "siteName": "Example Guide",
 *   "summary": ["One line of what this site is.", "Another line."],
 *   "entries": [
 *     { "section": "Codes", "path": "/codes", "title": "Example codes",
 *       "blurb": "One sentence on what the player gets." }
 *   ],
 *   "officialSources": [
 *     { "label": "Roblox listing", "url": "https://www.roblox.com/games/..." }
 *   ]
 * }
 *
 * The config lives in the site repo (scripts/llms.config.json) so the route
 * list is reviewable next to the code it describes.
 */
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { siteOrigin } from "./site-origin.mjs";

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

const configPath = process.argv[2];
if (!configPath) {
  console.error("usage: node write-llms.mjs <config.json>");
  process.exit(1);
}
if (!existsSync(configPath)) fail(`config not found: ${configPath}`);

let config;
try {
  config = JSON.parse(readFileSync(configPath, "utf8"));
} catch (e) {
  fail(`config is not valid JSON: ${e.message}`);
}

// The origin has one definition (src/lib/site.ts). A config-supplied origin
// would be a second definition, so reject it instead of quietly preferring it.
if ("origin" in config) {
  fail(
    "config sets its own origin — the origin has one definition (src/lib/site.ts); remove config.origin",
  );
}
const origin = siteOrigin();
if (/localhost|127\.0\.0\.1|\.local/i.test(origin)) {
  fail(`refusing local origin: ${origin}`);
}

const outDir = join(process.cwd(), config.outDir || "out");
if (!existsSync(outDir)) fail(`${outDir}/ missing — run build first`);

// --- align with the built sitemap -------------------------------------------------
const smPath = join(outDir, "sitemap.xml");
if (!existsSync(smPath)) fail("sitemap.xml missing — cannot align llms.txt with the sitemap");
const sm = readFileSync(smPath, "utf8");
const sitemapPaths = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => {
  try {
    return new URL(m[1]).pathname.replace(/\/$/, "") || "/";
  } catch {
    return m[1];
  }
});

const entries = Array.isArray(config.entries) ? config.entries : [];
if (!entries.length) fail("config.entries is empty");
for (const entry of entries) {
  if (!sitemapPaths.includes(entry.path)) {
    fail(
      `llms entry ${entry.path} is missing from sitemap.xml — the route tables drifted`,
    );
  }
}

// --- write -----------------------------------------------------------------------
const summary = (Array.isArray(config.summary) ? config.summary : [])
  .map((line) => `> ${line}`)
  .join("\n");

const sections = entries
  .map((e) => `## ${e.section}\n- [${e.title}](${origin}${e.path}): ${e.blurb}\n`)
  .join("\n");

const sources = (Array.isArray(config.officialSources) ? config.officialSources : [])
  .map((s) => `- [${s.label}](${s.url})`)
  .join("\n");

const body = `# ${config.siteName || "Site"}

${summary}

${sections}
## Official sources
${sources}
`;

writeFileSync(join(outDir, "llms.txt"), body);
console.log(`wrote ${join(outDir, "llms.txt")} -> ${origin} (${entries.length} routes)`);
