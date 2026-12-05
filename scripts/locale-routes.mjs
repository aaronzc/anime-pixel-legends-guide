// Shared locale inventory for the export gates (static-smoke, media-footer,
// nav). One reader of docs/locales.contract.json + the served dictionaries, so
// no gate keeps its own hardcoded (English-only) route list.
//
// Fail-closed: every problem lands in `ctx.errors`; callers must report them.
// A missing dictionary, a malformed locale code, or a dictionary key missing for
// a contract base path is an error, never a skipped locale.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_LOCALE_CONTRACT = join(HERE, "..", "docs", "locales.contract.json");
export const DEFAULT_MESSAGES_DIR = join(HERE, "..", "src", "lib", "i18n", "messages");

const LOCALE_CODE = /^[a-z]{2,3}$/;
const isStr = (v) => typeof v === "string" && v.trim() !== "";

/** English is unprefixed; every other locale is `/<locale><base>` (`/tl` = home). */
export function routeFor(locale, base, defaultLocale = "en") {
  if (locale === defaultLocale) return base;
  return base === "/" ? `/${locale}` : `/${locale}${base}`;
}

/** Export file for a route: `/` → index.html, `/tl` → tl.html, `/tl/x` → tl/x.html. */
export function routeHtmlFile(outDir, route) {
  return route === "/" ? join(outDir, "index.html") : join(outDir, `${route.slice(1)}.html`);
}

/**
 * Every `.html` page in the export as a route, walking sub-directories (the
 * localized pages live under `out/<locale>/`). `_next`, `media` and `fonts`
 * hold assets, not pages. 404 / _not-found are not routes.
 */
export function listExportedRoutes(outDir) {
  const found = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (prefix === "" && ["_next", "media", "fonts"].includes(entry.name)) continue;
        walk(join(dir, entry.name), `${prefix}/${entry.name}`);
      } else if (entry.name.endsWith(".html")) {
        const stem = entry.name.slice(0, -".html".length);
        found.push(stem === "index" && prefix === "" ? "/" : `${prefix}/${stem}`);
      }
    }
  };
  if (existsSync(outDir)) walk(outDir, "");
  return found.filter((r) => r !== "/404" && r !== "/_not-found").sort();
}

function validateDictionary(dict, locale, ctx, errors) {
  const where = `locale ${locale}`;
  const common = dict?.common;
  const footer = common?.footer;
  for (const key of ["siteName", "footerBlurb", "footerCopyright", "primaryNavLabel"]) {
    if (!isStr(common?.[key])) errors.push(`${where}: dictionary common.${key} missing`);
  }
  if (isStr(common?.footerCopyright)) {
    for (const token of ["{year}", "{siteName}"]) {
      if (!common.footerCopyright.includes(token)) {
        errors.push(`${where}: dictionary common.footerCopyright lacks ${token}`);
      }
    }
  }
  for (const key of [
    "guidesAria",
    "guidesHeading",
    "officialAria",
    "officialHeading",
    "siteAria",
    "siteHeading",
  ]) {
    if (!isStr(footer?.[key])) errors.push(`${where}: dictionary common.footer.${key} missing`);
  }
  const labels = footer?.labels || {};
  for (const key of ["official:play", "official:group"]) {
    if (!isStr(labels[key])) errors.push(`${where}: dictionary common.footer.labels["${key}"] missing`);
  }
  const footerBases = new Set([...ctx.primary.filter((p) => p !== "/"), ...ctx.footerOrder]);
  for (const base of ctx.bases) {
    if (!isStr(dict?.nav?.[base])) errors.push(`${where}: dictionary nav["${base}"] missing for contract base path`);
    const meta = dict?.pages?.[base]?.meta;
    for (const key of ["title", "description", "h1"]) {
      if (!isStr(meta?.[key])) errors.push(`${where}: dictionary pages["${base}"].meta.${key} missing`);
    }
    if (footerBases.has(base) && !isStr(labels[base])) {
      errors.push(`${where}: dictionary common.footer.labels["${base}"] missing for contract base path`);
    }
  }
  const media = dict?.data?.media;
  if (!media || typeof media !== "object" || !Object.values(media).length) {
    errors.push(`${where}: dictionary data.media missing`);
  } else if (!Object.values(media).every((m) => isStr(m?.alt))) {
    errors.push(`${where}: dictionary data.media entry without alt`);
  }
}

export function loadLocaleContext({
  contractPath = DEFAULT_LOCALE_CONTRACT,
  messagesDir = DEFAULT_MESSAGES_DIR,
} = {}) {
  const errors = [];
  const ctx = {
    errors,
    defaultLocale: "en",
    locales: [],
    bases: [],
    primary: [],
    footerOrder: [],
    dicts: {},
    inventory: [], // [{ route, locale, base }]
  };
  let contract;
  try {
    contract = JSON.parse(readFileSync(contractPath, "utf8"));
  } catch (err) {
    errors.push(`locale contract unreadable (${contractPath}): ${err.message}`);
    return ctx;
  }
  ctx.contract = contract;
  ctx.defaultLocale = contract.default_locale;
  ctx.locales = Array.isArray(contract.locales) ? contract.locales : [];
  ctx.bases = Array.isArray(contract.base_paths) ? contract.base_paths : [];
  ctx.primary = Array.isArray(contract.primary_order) ? contract.primary_order : [];
  ctx.footerOrder = Array.isArray(contract.footer_order) ? contract.footer_order : [];

  if (ctx.defaultLocale !== "en") errors.push(`locale contract default_locale must be "en", got ${JSON.stringify(ctx.defaultLocale)}`);
  if (!ctx.locales.length) errors.push("locale contract locales must be a nonempty array");
  if (ctx.locales.length && ctx.locales[0] !== ctx.defaultLocale) {
    errors.push("locale contract: the default locale must be listed first");
  }
  if (new Set(ctx.locales).size !== ctx.locales.length) errors.push("locale contract: duplicate locale");
  for (const code of ctx.locales) {
    if (typeof code !== "string" || !LOCALE_CODE.test(code)) {
      errors.push(`locale contract: unknown/malformed locale code ${JSON.stringify(code)}`);
    }
  }
  if (!ctx.bases.length) errors.push("locale contract base_paths must be a nonempty array");
  if (new Set(ctx.bases).size !== ctx.bases.length) errors.push("locale contract: duplicate base path");
  for (const base of ctx.bases) {
    if (typeof base !== "string" || !base.startsWith("/") || base.includes("//") || /\s/.test(base)) {
      errors.push(`locale contract: malformed base path ${JSON.stringify(base)}`);
    }
  }
  for (const base of [...ctx.primary, ...ctx.footerOrder]) {
    if (!ctx.bases.includes(base)) errors.push(`locale contract: ${base} is ordered but not in base_paths`);
  }
  if (ctx.primary[0] !== "/") errors.push('locale contract: primary_order must start with "/"');

  if (errors.length) return ctx;

  for (const locale of ctx.locales) {
    const file = join(messagesDir, `${locale}.json`);
    if (!existsSync(file)) {
      errors.push(`locale ${locale}: dictionary missing (${file})`);
      continue;
    }
    try {
      ctx.dicts[locale] = JSON.parse(readFileSync(file, "utf8"));
    } catch (err) {
      errors.push(`locale ${locale}: dictionary unreadable: ${err.message}`);
      continue;
    }
    validateDictionary(ctx.dicts[locale], locale, ctx, errors);
  }
  for (const locale of ctx.locales) {
    for (const base of ctx.bases) {
      ctx.inventory.push({ route: routeFor(locale, base, ctx.defaultLocale), locale, base });
    }
  }
  const routes = ctx.inventory.map((i) => i.route);
  if (new Set(routes).size !== routes.length) errors.push("locale contract: two locale/base pairs map to one route");
  return ctx;
}

/** Locale an exported route belongs to: its first segment when that is a served non-default locale. */
export function localeOfRoute(ctx, route) {
  const hit = ctx.inventory.find((i) => i.route === route);
  if (hit) return hit.locale;
  const seg = route.split("/")[1];
  return ctx.locales.includes(seg) && seg !== ctx.defaultLocale ? seg : ctx.defaultLocale;
}
