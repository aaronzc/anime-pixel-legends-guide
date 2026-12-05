#!/usr/bin/env node
/**
 * Negative suite for scripts/locale-audit.mjs (English-only launch).
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { auditPage } from "./locale-audit.mjs";

const ROOT = process.cwd();
const OUT = join(ROOT, "out");
const LOCALE = "en";
const BASE = "/codes";
const PAGE = join(OUT, "codes.html");
const CONTRACT = join(ROOT, "docs/locales.contract.json");
const MESSAGES = join(ROOT, "src/lib/i18n/messages");

if (!existsSync(PAGE)) {
  console.error(`FAIL ${PAGE} missing — build first`);
  process.exit(2);
}

const contract = JSON.parse(readFileSync(CONTRACT, "utf8"));
const en = JSON.parse(readFileSync(join(MESSAGES, "en.json"), "utf8"));
const dict = { ...en, contract };
const pristine = readFileSync(PAGE, "utf8");

const opts = {
  locale: LOCALE,
  base: BASE,
  dict,
  locales: contract.locales,
  originUrl: contract.origin,
  wordFloor: 0,
};

function replaceOnce(html, needle, replacement) {
  const at = html.indexOf(needle);
  if (at < 0) throw new Error(`case target not found: ${needle.slice(0, 60)}`);
  const next = html.slice(0, at) + replacement + html.slice(at + needle.length);
  if (next === html) throw new Error("case made no change");
  return next;
}

const cases = [
  {
    id: "hreflang-injected",
    why: "single-locale launch ships zero hreflang alternates",
    mutate: (html) =>
      html.replace(
        "</head>",
        '<link rel="alternate" hreflang="en" href="https://example.com/codes" /></head>',
      ),
    expect: /hreflang alternates, want zero/,
  },
  {
    id: "language-switcher-injected",
    why: "switcher must not render before a second locale ships",
    mutate: (html) =>
      html.replace("</header>", '<button data-language-trigger aria-expanded="false">Lang</button></header>'),
    expect: /language switcher must not render/,
  },
  {
    id: "canonical-other-task",
    why: "canonical must be this task, not a sibling",
    mutate: (html) => {
      const m = html.match(/<link[^>]+rel="canonical"[^>]*href="([^"]+)"/i);
      if (!m) throw new Error("no canonical");
      const next = m[1].replace("/codes", "/game-passes");
      return replaceOnce(html, m[1], next);
    },
    expect: /canonical .*game-passes/,
  },
  {
    id: "html-lang-wrong",
    why: "html lang must match the served locale",
    mutate: (html) => replaceOnce(html, 'lang="en"', 'lang="tl"'),
    expect: /html lang is "tl", want "en"/,
  },
];

let failed = 0;
const baseline = auditPage(pristine, opts);
if (baseline.length) {
  failed += 1;
  console.error(`FAIL pristine page does not audit clean: ${baseline[0]}`);
} else {
  console.log(`ok   baseline: exported ${BASE} audits clean (en-only)`);
}

for (const testCase of cases) {
  try {
    const mutated = testCase.mutate(pristine);
    const errors = auditPage(mutated, opts);
    if (!errors.length) {
      failed += 1;
      console.error(`FAIL ${testCase.id}: case produced no failure (${testCase.why})`);
      continue;
    }
    const hit = errors.find((err) => testCase.expect.test(err));
    if (!hit) {
      failed += 1;
      console.error(`FAIL ${testCase.id}: rejected for the wrong reason (${testCase.why})`);
      console.error(`     got: ${errors[0]}`);
      continue;
    }
    console.log(`ok   ${testCase.id}: ${hit}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${testCase.id}: case could not be applied — ${err.message}`);
  }
}

if (failed) {
  console.error(`\nlocale audit negative suite FAILED: ${failed} unresolved case(s)`);
  process.exit(1);
}
console.log(`\nlocale audit negative suite passed: ${cases.length}/${cases.length} mutants rejected`);