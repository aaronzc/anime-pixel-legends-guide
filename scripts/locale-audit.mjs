#!/usr/bin/env node
/**
 * Localized-export audit for Anime Pixel Legends Guide.
 *
 * Asserts, for every base path × non-English locale in the static export:
 *   - the page exists and `<html lang>` is that locale;
 *   - exactly one <h1>, equal to the dictionary heading (translated);
 *   - exactly one self-referencing canonical, at the locale URL;
 *   - the hreflang cluster is complete, reciprocal and same-task;
 *   - the primary nav uses locale-prefixed hrefs in contract order, carries the
 *     localized labels, and marks exactly the current page;
 *   - the language control is present, closed by default, its menu hidden and
 *     its alternatives unfocusable, with aria-current on the current locale;
 *   - rendered main text clears 0.85× the measured English words for that task.
 *
 * Plus, once per run: the served dictionaries are structural copies of English
 * (same key paths, same types, same array lengths) and no localized prose unit
 * is a verbatim copy of an English sentence.
 *
 * The audit is a pure function of the export and the dictionaries so the
 * negative suite can mutate one page in memory and require a specific
 * diagnosis — no file copies, no throwing locators.
 *
 * Usage: node scripts/locale-audit.mjs [--out dir] [--json file]
 */
import { readFileSync, existsSync, writeFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "parse5";
import { siteOrigin } from "./site-origin.mjs";

const ROOT = process.cwd();
const SKIP_TAGS = new Set(["script", "style", "template", "noscript"]);
const BLOCK_TAGS = new Set([
  "address", "article", "aside", "blockquote", "caption", "dd", "div", "dl",
  "dt", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "header",
  "li", "main", "nav", "ol", "p", "section", "table", "tbody", "td", "th",
  "thead", "tr", "ul",
]);

function attrsOf(el) {
  const out = {};
  for (const a of el.attrs || []) {
    if (a.prefix || a.namespace) continue;
    if (!(a.name in out)) out[a.name] = a.value;
  }
  return out;
}

function styleHides(style) {
  if (!style) return false;
  return String(style)
    .split(";")
    .map((d) => d.trim())
    .some((decl) => {
      const [prop, ...rest] = decl.split(":");
      const value = rest.join(":").replace(/!important/i, "").trim().toLowerCase();
      const p = String(prop).trim().toLowerCase();
      return (p === "display" && value === "none") || (p === "visibility" && value === "hidden");
    });
}

function isHidden(el) {
  const a = attrsOf(el);
  if (a.hidden !== undefined && String(a.hidden).toLowerCase() !== "false") return true;
  if (a["aria-hidden"] === "true") return true;
  return styleHides(a.style);
}

export function collect(node, pred, out = []) {
  if (!node) return out;
  if (node.nodeName && !node.nodeName.startsWith("#") && pred(node, attrsOf(node))) {
    out.push(node);
  }
  for (const child of node.childNodes || []) collect(child, pred, out);
  return out;
}

/** Visible text of an element; block boundaries separate words. */
export function textOf(el) {
  let out = "";
  const walk = (node) => {
    if (!node) return;
    if (node.nodeName === "#text") {
      out += node.value || "";
      return;
    }
    if (node.nodeName === "#comment" || SKIP_TAGS.has(node.nodeName)) return;
    if (node.nodeName !== "#document" && isHidden(node)) return;
    const block = BLOCK_TAGS.has(node.nodeName);
    if (block) out += " ";
    for (const child of node.childNodes || []) walk(child);
    if (block) out += " ";
  };
  walk(el);
  return out.replace(/\s+/g, " ").trim();
}

function expectedPath(locale, base) {
  if (locale === "en") return base === "/" ? "/" : base;
  return base === "/" ? `/${locale}` : `/${locale}${base}`;
}

function origin() {
  // One definition: src/lib/site.ts via scripts/site-origin.mjs.
  return siteOrigin();
}

function abs(path) {
  const o = origin();
  return path === "/" ? `${o}/` : `${o}${path}`;
}

function norm(u) {
  return String(u || "").replace(/\/$/, "") || "/";
}

/**
 * Structural parity: same key paths, same types, same array cardinality.
 * A dropped bullet or a shortened list changes an array length and fails here
 * even when key parity at the object level still holds.
 */
export function dictionaryShapeErrors(en, local, locale, path = "dict") {
  const errors = [];
  if (Array.isArray(en)) {
    if (!Array.isArray(local)) {
      errors.push(`${locale} ${path}: expected an array`);
      return errors;
    }
    if (en.length !== local.length) {
      errors.push(`${locale} ${path}: array length ${local.length} != ${en.length}`);
    }
    en.forEach((item, index) => {
      errors.push(...dictionaryShapeErrors(item, local[index], locale, `${path}[${index}]`));
    });
    return errors;
  }
  if (en && typeof en === "object") {
    if (!local || typeof local !== "object" || Array.isArray(local)) {
      errors.push(`${locale} ${path}: expected an object`);
      return errors;
    }
    for (const key of Object.keys(en)) {
      if (!(key in local)) {
        errors.push(`${locale} ${path}.${key}: missing`);
        continue;
      }
      errors.push(...dictionaryShapeErrors(en[key], local[key], locale, `${path}.${key}`));
    }
    for (const key of Object.keys(local)) {
      if (!(key in en)) errors.push(`${locale} ${path}.${key}: not in English`);
    }
    return errors;
  }
  if (typeof en !== typeof local) {
    errors.push(`${locale} ${path}: type ${typeof local} != ${typeof en}`);
  }
  return errors;
}

/** Dictionary fields that are identifiers or markup, never prose. */
const RUNTIME_KEYS = new Set(["t", "kind", "id", "media", "href", "spacing", "_status"]);

/** Dictionary prose that is still the English source string. */
export function englishEchoErrors(en, local, locale, path = "dict") {
  const errors = [];
  const ECHO_MIN = 40;
  if (typeof en === "string" && typeof local === "string") {
    if (en.length >= ECHO_MIN && local === en && !/^\{.*\}$/.test(en)) {
      errors.push(`${locale} ${path}: still the English sentence "${en.slice(0, 60)}…"`);
    }
    return errors;
  }
  if (Array.isArray(en) && Array.isArray(local)) {
    en.forEach((item, index) => {
      errors.push(...englishEchoErrors(item, local[index], locale, `${path}[${index}]`));
    });
    return errors;
  }
  if (en && typeof en === "object" && local && typeof local === "object") {
    for (const key of Object.keys(en)) {
      if (!(key in local)) continue;
      // A runtime key is a leaf identifier (`href`, a block's `media` id); the
      // same name can be a container of prose (`data.media.<key>.alt`), which
      // must still be walked.
      if (RUNTIME_KEYS.has(key) && typeof en[key] === "string") continue;
      errors.push(...englishEchoErrors(en[key], local[key], locale, `${path}.${key}`));
    }
  }
  return errors;
}

/**
 * Scripts that do not separate words with spaces. A whitespace count reports a
 * fraction of what a Thai page really says, so those locales are counted with
 * ICU dictionary segmentation — the same rule the shared page-depth verifier
 * (`site-build-spec/scripts/verify_page_substance.py`) applies. English and
 * spaced languages keep the whitespace count so the stored English baseline
 * stays measured by exactly the reader that recorded it.
 */
const WORDLESS_SCRIPTS = new Set(["th", "ja", "zh", "km", "lo"]);

export function countWords(text, locale) {
  if (WORDLESS_SCRIPTS.has(String(locale).split("-")[0])) {
    const segmenter = new Intl.Segmenter(locale, { granularity: "word" });
    let count = 0;
    for (const part of segmenter.segment(text)) if (part.isWordLike) count += 1;
    return count;
  }
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * The English word floor for one base path, measured from the SAME export with
 * the SAME reader as the localized page it judges.
 *
 * `docs/2026-11-26-english-baseline.json` captured whole-page text — its
 * per-route sample starts with the document title and the nav labels, which are
 * not inside `<main>` — so comparing a localized `<main>` count against it
 * added roughly 65-75 words of chrome to every floor. On /contact that made the
 * floor 327 against an English main text of 320, which no faithful translation
 * can reach. Like must be compared with like: 0.85x the English main text of
 * this build.
 */
export function wordFloorFor(outDir, base) {
  const file = pageFile(outDir, "en", base);
  if (!existsSync(file)) return 0;
  const main = collect(parse(readFileSync(file, "utf8")), (el) => el.nodeName === "main")[0];
  if (!main) return 0;
  return Math.round(0.85 * countWords(textOf(main), "en"));
}

/** One localized page against the dictionary and the URL contract. */
export function auditPage(html, { locale, base, dict, locales, originUrl, wordFloor }) {
  const errors = [];
  const doc = parse(html);
  const htmlEl = collect(doc, (el) => el.nodeName === "html")[0];
  if (!htmlEl) {
    return [`${locale} ${base}: no <html> element`];
  }
  const lang = attrsOf(htmlEl).lang;
  if (lang !== locale) errors.push(`${locale} ${base}: html lang is "${lang}", want "${locale}"`);

  const page = dict.pages[base];
  if (!page) return [`${locale} ${base}: dictionary has no page copy`];

  const h1s = collect(doc, (el) => el.nodeName === "h1");
  if (h1s.length !== 1) {
    errors.push(`${locale} ${base}: ${h1s.length} <h1> elements, want exactly 1`);
  } else {
    const text = textOf(h1s[0]);
    if (text !== page.meta.h1) {
      errors.push(`${locale} ${base}: h1 "${text}" != dictionary "${page.meta.h1}"`);
    }
  }

  const canonicals = collect(doc, (el) => {
    const a = attrsOf(el);
    return el.nodeName === "link" && String(a.rel || "").toLowerCase() === "canonical";
  });
  const wantCanonical = norm(abs(expectedPath(locale, base)));
  if (canonicals.length !== 1) {
    errors.push(`${locale} ${base}: ${canonicals.length} canonical links, want exactly 1`);
  } else {
    const href = norm(attrsOf(canonicals[0]).href);
    if (href !== wantCanonical) {
      errors.push(`${locale} ${base}: canonical ${href} != ${wantCanonical}`);
    }
  }

  const alternates = collect(doc, (el) => {
    const a = attrsOf(el);
    return (
      el.nodeName === "link" &&
      String(a.rel || "").toLowerCase() === "alternate" &&
      Boolean(a.hreflang)
    );
  });
  if (locales.length === 1) {
    if (alternates.length > 0) {
      errors.push(
        `${locale} ${base}: ${alternates.length} hreflang alternates, want zero while only English ships`,
      );
    }
  } else {
    const wantLangs = [...locales, "x-default"].sort();
    const gotLangs = alternates.map((el) => attrsOf(el).hreflang).sort();
    if (gotLangs.join(",") !== wantLangs.join(",")) {
      errors.push(`${locale} ${base}: hreflang set [${gotLangs.join(",")}] != [${wantLangs.join(",")}]`);
    }
    for (const el of alternates) {
      const a = attrsOf(el);
      const code = a.hreflang === "x-default" ? "en" : a.hreflang;
      if (!locales.includes(code)) continue;
      const want = norm(abs(expectedPath(code, base)));
      if (norm(a.href) !== want) {
        errors.push(`${locale} ${base}: hreflang ${a.hreflang} -> ${a.href}, want ${want}`);
      }
    }
  }

  // ---- primary nav ----
  const navs = collect(doc, (el) => {
    const a = attrsOf(el);
    return el.nodeName === "nav" && a["aria-label"] === dict.common.primaryNavLabel;
  });
  if (navs.length !== 1) {
    errors.push(`${locale} ${base}: ${navs.length} primary nav regions, want exactly 1`);
  } else {
    const nav = navs[0];
    const links = collect(nav, (el) => el.nodeName === "a" && Boolean(attrsOf(el).href));
    const hrefs = links.map((el) => attrsOf(el).href);
    const want = (dict.contract.primary_order || []).map((path) =>
      expectedPath(locale, path),
    );
    if (hrefs.join(",") !== want.join(",")) {
      errors.push(
        `${locale} ${base}: primary href order [${hrefs.join(",")}] != [${want.join(",")}]`,
      );
    }
    const labels = links.map((el) => textOf(el));
    labels.forEach((label, i) => {
      const path = dict.contract.primary_order[i];
      if (path && label !== dict.nav[path]) {
        errors.push(`${locale} ${base}: nav label "${label}" != dictionary "${dict.nav[path]}"`);
      }
    });
    const current = collect(nav, (el) => attrsOf(el)["aria-current"] === "page");
    const inPrimary = (dict.contract.primary_order || []).includes(base);
    if (inPrimary && current.length !== 1) {
      errors.push(`${locale} ${base}: ${current.length} aria-current=page entries in primary nav, want 1`);
    } else if (!inPrimary && current.length !== 0) {
      errors.push(
        `${locale} ${base}: footer-only page must not mark a primary nav entry as current`,
      );
    } else if (inPrimary && attrsOf(current[0]).href !== expectedPath(locale, base)) {
      errors.push(
        `${locale} ${base}: aria-current entry ${attrsOf(current[0]).href} is not the current page`,
      );
    }
  }

  // ---- language control (only when multiple locales ship) ----
  const triggers = collect(doc, (el) => attrsOf(el)["data-language-trigger"] !== undefined);
  const menus = collect(doc, (el) => attrsOf(el)["data-language-menu"] !== undefined);
  if (locales.length === 1) {
    if (triggers.length > 0) {
      errors.push(`${locale} ${base}: language switcher must not render with a single locale`);
    }
    if (menus.length > 0) {
      errors.push(`${locale} ${base}: language menu must not render with a single locale`);
    }
  } else {
    if (triggers.length !== 1) {
      errors.push(`${locale} ${base}: ${triggers.length} language triggers, want exactly 1`);
    } else {
      const a = attrsOf(triggers[0]);
      if (a["aria-expanded"] !== "false") {
        errors.push(`${locale} ${base}: language menu must be closed by default (aria-expanded=${a["aria-expanded"]})`);
      }
      if (!a["aria-label"] || a["aria-label"] !== dict.common.languageSwitcherAria) {
        errors.push(
          `${locale} ${base}: language trigger label "${a["aria-label"]}" != "${dict.common.languageSwitcherAria}"`,
        );
      }
    }
    if (menus.length !== 1) {
      errors.push(`${locale} ${base}: ${menus.length} language menus, want exactly 1`);
    } else {
      const menu = menus[0];
      if (attrsOf(menu).hidden === undefined) {
        errors.push(`${locale} ${base}: language menu ships without the hidden attribute`);
      }
      if (!isHidden(menu)) {
        errors.push(`${locale} ${base}: language menu must be hidden until opened`);
      }
      const items = collect(menu, (el) => Boolean(attrsOf(el)["data-locale"]));
      const got = items.map((el) => attrsOf(el)["data-locale"]).sort();
      const want = [...locales].sort();
      if (got.join(",") !== want.join(",")) {
        errors.push(`${locale} ${base}: language menu [${got.join(",")}] != [${want.join(",")}]`);
      }
      for (const item of items) {
        const ia = attrsOf(item);
        if (ia.tabindex !== "-1") {
          errors.push(`${locale} ${base}: closed menu item ${ia["data-locale"]} is focusable (tabindex=${ia.tabindex})`);
        }
        const wantHref = expectedPath(ia["data-locale"], base);
        if (norm(ia.href) !== norm(wantHref)) {
          errors.push(`${locale} ${base}: menu ${ia["data-locale"]} -> ${ia.href}, want ${wantHref}`);
        }
      }
      const active = items.filter((item) => attrsOf(item)["aria-current"] === "page");
      if (active.length !== 1 || attrsOf(active[0])["data-locale"] !== locale) {
        errors.push(`${locale} ${base}: language menu must mark exactly the current locale`);
      }
    }
  }

  if (wordFloor) {
    const main = collect(doc, (el) => el.nodeName === "main")[0];
    const words = main ? countWords(textOf(main), locale) : 0;
    if (words < wordFloor) {
      errors.push(
        `${locale} ${base}: ${words} main-text words, below 0.85x the English measure (${wordFloor})`,
      );
    }
  }
  if (originUrl && !html.includes(originUrl)) {
    errors.push(`${locale} ${base}: canonical/hreflang origin ${originUrl} absent from the page`);
  }
  return errors;
}

function pageFile(outDir, locale, base) {
  const path = expectedPath(locale, base);
  if (path === "/") return join(outDir, "index.html");
  return join(outDir, `${path.slice(1)}.html`);
}

export function auditExport({ outDir, messagesDir, contractPath }) {
  const contract = JSON.parse(readFileSync(contractPath, "utf8"));
  const en = JSON.parse(readFileSync(join(messagesDir, "en.json"), "utf8"));
  const locales = contract.locales;
  const localised = locales.filter((code) => code !== "en");
  const errors = [];
  const stats = { locales: localised, pages: 0, words: {} };

  for (const locale of localised) {
    const dictPath = join(messagesDir, `${locale}.json`);
    if (!existsSync(dictPath)) {
      errors.push(`${locale}: dictionary missing`);
      continue;
    }
    const local = JSON.parse(readFileSync(dictPath, "utf8"));
    if (local._status !== "translated") {
      errors.push(`${locale}: dictionary _status is "${local._status}", a served locale must be "translated"`);
    }
    errors.push(...dictionaryShapeErrors(en, local, locale));
    errors.push(...englishEchoErrors(en, local, locale));
    const dict = { ...local, contract };

    for (const base of contract.base_paths) {
      const file = pageFile(outDir, locale, base);
      if (!existsSync(file)) {
        errors.push(`${locale} ${base}: exported page missing (${file})`);
        continue;
      }
      stats.pages += 1;
      const html = readFileSync(file, "utf8");
      // Like-for-like: the floor comes from this build's English main text,
      // measured by the same reader as the localized page below.
      const floor = wordFloorFor(outDir, base);
      errors.push(
        ...auditPage(html, {
          locale,
          base,
          dict,
          locales,
          originUrl: origin(),
          wordFloor: floor,
        }),
      );
      const main = collect(parse(html), (el) => el.nodeName === "main")[0];
      stats.words[`${locale}${base}`] = main
        ? countWords(textOf(main), locale)
        : 0;
    }
    const live = readFileSync(join(ROOT, "docs/locales.contract.json"), "utf8");
    if (!live.includes(`"${locale}"`)) {
      errors.push(`${locale}: dictionary exists but the contract does not serve it`);
    }
  }
  return { errors, stats };
}

function cli() {
  const argv = process.argv.slice(2);
  let outDir = join(ROOT, "out");
  let jsonOut = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--out") outDir = argv[(i += 1)];
    else if (argv[i] === "--json") jsonOut = argv[(i += 1)];
  }
  const result = auditExport({
    outDir,
    messagesDir: join(ROOT, "src/lib/i18n/messages"),
    contractPath: join(ROOT, "docs/locales.contract.json"),
  });
  if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(result, null, 2)}\n`);
  if (result.errors.length) {
    for (const err of result.errors) console.error(`FAIL ${err}`);
    console.error(`\nlocale audit FAILED: ${result.errors.length} problems`);
    process.exit(1);
  }
  const pages = result.stats.pages;
  console.log(
    `locale audit passed: ${result.stats.locales.join(", ")} · ${pages} localized pages · shape + prose + nav + hreflang + depth`,
  );
}

// Run the CLI only when this file is the entry point. A guarded entry that
// compares raw strings silently does nothing (or runs on import) when the
// launcher path differs through a symlink, so resolve both sides.
function invokedDirectly() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (invokedDirectly()) {
  try {
    cli();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
