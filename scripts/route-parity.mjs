#!/usr/bin/env node
/**
 * Route parity: the rendered English text must not move when the pages stop
 * being hand-written JSX and start being dictionary blocks.
 *
 * The baseline is `docs/2026-11-28-english-baseline.json`, extracted from the
 * English static export (10 routes for Find The Anomaly Guide). Each entry
 * holds the page's visible text: every text node inside <body> except
 * script/style/template/noscript, with inline nodes joined and block
 * boundaries separated by one space, then whitespace-collapsed.
 *
 * The reader is deliberately visibility-aware for one case only: an element
 * carrying `hidden`, `aria-hidden="true"` or inline `display:none` /
 * `visibility:hidden` contributes no text. That is what keeps the closed
 * language menu (server-rendered, unfocusable) out of the comparison while the
 * pre-migration pages, which had no language control, stay comparable.
 *
 * Usage:
 *   node scripts/route-parity.mjs                 # compare out/ to the baseline
 *   node scripts/route-parity.mjs --write         # re-freeze (explicit only)
 *   node scripts/route-parity.mjs --baseline <f>  # named baseline file
 */
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";

const ROOT = process.cwd();
const OUT = join(ROOT, "out");
const DEFAULT_BASELINE = "docs/2026-11-28-english-baseline.json";

const SKIP_TAGS = new Set(["script", "style", "template", "noscript"]);
const BLOCK_TAGS = new Set([
  // Links are discrete items in nav, footer, cards and prose; treating them as
  // boundaries keeps "HomeCodesZones" from fusing into one token.
  "a",
  "address", "article", "aside", "blockquote", "br", "caption", "dd", "details",
  "div", "dl", "dt", "fieldset", "figcaption", "figure", "footer", "form",
  "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "nav",
  "ol", "p", "pre", "section", "summary", "table", "tbody", "td", "tfoot",
  "th", "thead", "tr", "ul",
]);

function args() {
  const out = { write: false, baseline: DEFAULT_BASELINE };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--write") out.write = true;
    else if (argv[i] === "--baseline") out.baseline = argv[(i += 1)];
  }
  return out;
}

function attr(el, name) {
  for (const a of el.attrs || []) {
    if (a.name === name) return a.value;
  }
  return undefined;
}

function styleHides(style) {
  if (!style) return false;
  const decls = String(style)
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean);
  for (const decl of decls) {
    const [rawProp, ...rest] = decl.split(":");
    const prop = String(rawProp).trim().toLowerCase();
    const value = rest.join(":").replace(/!important/i, "").trim().toLowerCase();
    if (prop === "display" && value === "none") return true;
    if (prop === "visibility" && value === "hidden") return true;
  }
  return false;
}

function isHidden(el) {
  if (!el.attrs) return false;
  const hidden = attr(el, "hidden");
  if (hidden !== undefined && String(hidden).toLowerCase() !== "false") return true;
  if (attr(el, "aria-hidden") === "true") return true;
  return styleHides(attr(el, "style"));
}

/**
 * Visible text of <body>. Inline fragments join; block boundaries separate.
 * `block` output keeps paragraph boundaries so a fused/duplicated block shows
 * up as a difference instead of hiding inside one long token stream.
 */
export function visibleBlocks(html) {
  const doc = parse(html);
  const blocks = [];
  let current = "";

  const flush = () => {
    const text = current.replace(/\s+/g, " ").trim();
    if (text) blocks.push(text);
    current = "";
  };

  const walk = (node) => {
    if (!node) return;
    if (node.nodeName === "#text") {
      current += node.value || "";
      return;
    }
    if (node.nodeName === "#comment") return;
    if (SKIP_TAGS.has(node.nodeName)) return;
    if (isHidden(node)) return;
    const block = BLOCK_TAGS.has(node.nodeName);
    if (block) flush();
    for (const child of node.childNodes || []) walk(child);
    if (block) flush();
  };

  walk(doc);
  flush();
  return blocks;
}

function htmlPath(dir, route) {
  return route === "/" ? join(dir, "index.html") : join(dir, `${route.slice(1)}.html`);
}

function main() {
  const opts = args();
  const contract = JSON.parse(
    readFileSync(join(ROOT, "docs/locales.contract.json"), "utf8"),
  );
  const routes = contract.base_paths;

  if (!existsSync(OUT)) {
    console.error("FAIL out/ missing — run the build first");
    process.exit(2);
  }

  if (opts.write) {
    const baseline = {};
    for (const route of routes) {
      const file = htmlPath(OUT, route);
      if (!existsSync(file)) {
        console.error(`FAIL cannot freeze ${route}: ${file} missing`);
        process.exit(2);
      }
      baseline[route] = visibleBlocks(readFileSync(file, "utf8"));
    }
    const target = join(ROOT, opts.baseline);
    writeFileSync(
      target,
      `${JSON.stringify(
        {
          _comment:
            "Frozen rendered-English baseline for the locale migration. Generated by scripts/route-parity.mjs --write from the pre-migration export at the commit named in _source_commit. Do not regenerate to make a copy change pass: a wording change is a separate reviewed delta.",
          _source_commit: "18dd3c9",
          _frozen_at: new Date().toISOString().slice(0, 10),
          routes: baseline,
        },
        null,
        2,
      )}\n`,
    );
    console.log(`froze ${routes.length} routes -> ${opts.baseline}`);
    return;
  }

  const baselinePath = join(ROOT, opts.baseline);
  if (!existsSync(baselinePath)) {
    console.error(`FAIL baseline missing: ${opts.baseline}`);
    process.exit(2);
  }
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8")).routes;
  let failed = 0;

  for (const route of routes) {
    const file = htmlPath(OUT, route);
    if (!existsSync(file)) {
      console.error(`FAIL ${route}: exported page missing`);
      failed += 1;
      continue;
    }
    const want = baseline[route];
    if (!want) {
      console.error(`FAIL ${route}: baseline has no entry`);
      failed += 1;
      continue;
    }
    const got = visibleBlocks(readFileSync(file, "utf8"));
    if (JSON.stringify(got) === JSON.stringify(want)) {
      console.log(`ok   ${route}: ${want.length} text blocks identical`);
      continue;
    }
    failed += 1;
    const max = Math.max(want.length, got.length);
    console.error(`FAIL ${route}: visible text differs (${want.length} vs ${got.length} blocks)`);
    for (let i = 0; i < max; i += 1) {
      const a = want[i] ?? "<missing>";
      const b = got[i] ?? "<missing>";
      if (a !== b) {
        console.error(`  block ${i}`);
        console.error(`    want: ${a}`);
        console.error(`    got : ${b}`);
        break;
      }
    }
    const aJoined = want.join(" ");
    const bJoined = got.join(" ");
    if (aJoined === bJoined) continue;
    let i = 0;
    while (i < aJoined.length && aJoined[i] === bJoined[i]) i += 1;
    console.error(`  first divergence at char ${i}`);
    console.error(`    want: …${aJoined.slice(Math.max(0, i - 60), i + 90)}…`);
    console.error(`    got : …${bJoined.slice(Math.max(0, i - 60), i + 90)}…`);
  }

  if (failed) {
    console.error(`\nroute parity FAILED on ${failed}/${routes.length} routes`);
    process.exit(1);
  }
  console.log(`\nroute parity passed: ${routes.length}/${routes.length} routes byte-equal`);
}

main();
