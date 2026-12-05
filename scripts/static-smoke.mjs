// Static build audit for Wake Up An Animal Guide.
// Run after `npm run build`:  npm run smoke
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { auditNavigation } from "./nav-audit.mjs";
import {
  auditMediaFooterExport,
  defaultContractPath,
} from "./media-footer-audit.mjs";
import {
  BAN_FAMILIES,
  buildPayloadTruth,
  copyTruthFailures,
  domText,
  metadataStrings,
} from "./copy-truth.mjs";
import { auditSiteIdentityExport } from "./site-identity-audit.mjs";
import { auditOfficialFactsExport } from "./official-facts-audit.mjs";
import {
  listExportedRoutes,
  loadLocaleContext,
  routeFor,
  routeHtmlFile,
} from "./locale-routes.mjs";
import { siteOrigin } from "./site-origin.mjs";

const out = join(process.cwd(), "out");

// One origin definition: src/lib/site.ts, read through scripts/site-origin.mjs.
const ORIGIN = siteOrigin();

const EXPECTED_PRIMARY_HREFS = [
  "/",
  "/codes",
  "/game-passes",
  "/badges",
  "/how-to-play",
  "/animals",
  "/zones",
  "/instruments",
];
const EXPECTED_WEDGE_HREFS = ["/codes", "/game-passes", "/badges"];
const EXPECTED_MORE_HREFS = [];
const TASK_LINKS_FROM_OVERVIEW = ["/codes", "/game-passes", "/badges", "/animals", "/zones", "/instruments"];

// The expected inventory is docs/locales.contract.json (base_paths x locales).
// ROUTES keeps its old meaning — the English routes, which carry every English
// fixture below; ALL_ROUTES adds each served locale's translation of every task.
const localeCtx = loadLocaleContext();
if (localeCtx.errors.length) {
  for (const err of localeCtx.errors) console.error(`FAIL ${err}`);
  console.error("\nsmoke FAILED");
  process.exit(1);
}
const INVENTORY = localeCtx.inventory;
const ROUTES = INVENTORY.filter((i) => i.locale === localeCtx.defaultLocale).map((i) => i.route);
const ALL_ROUTES = INVENTORY.map((i) => i.route);
const pageOf = (route) => INVENTORY.find((i) => i.route === route);

// Shared page-depth contract: task/home 450, purchase 650, support 350, policy 300 (`<main>` visible words).
const WORD_FLOORS = {
  "/": 450,
  "/codes": 450,
  "/game-passes": 650,
  "/badges": 450,
  "/how-to-play": 350,
  "/animals": 450,
  "/zones": 350,
  "/instruments": 350,
  "/about": 300,
  "/privacy": 300,
  "/contact": 300,
};

// Titles/H1s are the spec §2 strings, pinned exactly.

const TITLE_H1 = {
  "/": {
    title: "Wake Up An Animal on Roblox — Codes, Passes, Badges & Animals",
    h1: "Wake Up An Animal Guide",
  },
  "/codes": {
    title: "Wake Up An Animal Codes (December 2026)",
    h1: "Wake Up An Animal Codes",
  },
  "/game-passes": {
    title: "Wake Up An Animal Game Passes: Prices and What to Buy First",
    h1: "Wake Up An Animal Game Passes",
  },
  "/badges": {
    title: "Wake Up An Animal Badges: Award Counts and Win Rates",
    h1: "Wake Up An Animal Badges",
  },
  "/how-to-play": {
    title: "How to Play Wake Up An Animal: Loop, Controls and Systems",
    h1: "How to Play Wake Up An Animal",
  },
  "/animals": {
    title: "Wake Up An Animal Animals: Rarities and the Collection",
    h1: "Wake Up An Animal Animals",
  },
  "/zones": {
    title: "Wake Up An Animal Zones: All Eight in Order",
    h1: "Wake Up An Animal Zones",
  },
  "/instruments": {
    title: "Wake Up An Animal Instruments: Luck and the Music Shop",
    h1: "Wake Up An Animal Instruments",
  },
  "/about": { title: "About This Guide — Wake Up An Animal", h1: "About This Guide" },
  "/privacy": { title: "Privacy Policy — Wake Up An Animal Guide", h1: "Privacy Policy" },
  "/contact": { title: "Contact and In-Game Help — Wake Up An Animal Guide", h1: "Contact and In-Game Help" },
};

const passesPayload = JSON.parse(
  readFileSync(join(process.cwd(), "src/data/game-passes.json"), "utf8"),
);
const PASS_NAMES = passesPayload.passes.map((p) => p.name);
// Spec §7 banned words in visible copy, metadata and JSON-LD.
const BANNED = [
  "TBD",
  "主公确认",
  "competitor",
  "competing",
  "freshness gap",
  "fan wiki",
  "other sites",
  "no one else",
  "sourced",
  "guide grouping only",
  "our sources",
  "we cannot confirm",
  "← Home",
  "wedge",
  "unowned route",
  "progameguides",
  "sportskeeda",
  "bloxodes",
  "fandom",
  "Last updated:",
  "APK",
  "none is invented",
  "invented here",
  "Wedge",
  "The wedge",
  "verified here",
  "Unknown boundary",
  "out of scope",
  "how we decide",
  "Unknowns:",
  "Officially named:",
  "Source-backed",
  "Live checks:",
  "Listing checked:",
  "Checked at:",
  "we will not invent",
  "we do not publish numbers",
  "instead of guessing",
  "not affiliated with",
  "Full version",
  "Find The Anomaly",
  "find-the-anomaly",
  "anomaly",
  "Rick X Coda",
];

const ENTITY_LEAKS = ["&apos;", "&quot;", "&lt;", "&gt;", "&#39;", "&#x27;"];

const PAYLOAD_TRUTH = buildPayloadTruth(
  JSON.parse(readFileSync(join(process.cwd(), "src/data/codes.json"), "utf8")),
  passesPayload,
);

const RSC_MARKER = "$Sreact.fragment";

let failed = false;
const fail = (msg) => {
  console.error(`FAIL ${msg}`);
  failed = true;
};
const ok = (msg) => console.log(`ok   ${msg}`);

/**
 * A Latin-script ban is anchored on its LEFT letter boundary.
 *
 * The list guards against English process words ("APK", "TBD", "out of scope").
 * A plain substring test also fires inside ordinary words of other languages —
 * Indonesian "diucapkan" contains "apk", and it did: a correct /id page failed
 * the smoke. Anchoring the left boundary keeps every real occurrence ("APK",
 * "game.apk", "APKs", "Download the APK") while a foreign word that merely ends
 * in those letters no longer matches. Non-Latin bans keep substring semantics.
 */
function bansCopy(copy, ban) {
  if (!/^[\x20-\x7e]+$/.test(ban)) return copy.toLowerCase().includes(ban.toLowerCase());
  const escaped = ban.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}`, "i").test(copy);
}

function routeHtmlPath(route) {
  return routeHtmlFile(out, route);
}

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&apos;/g, "'");
}

function visibleText(html) {
  return domText(html);
}

function wordCount(html) {
  const main = html.match(/<main[\s\S]*?<\/main>/i);
  const body = main ? main[0] : html;
  return visibleText(body)
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

function extractMetaDescription(html) {
  const m =
    html.match(
      /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i,
    ) ||
    html.match(
      /<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i,
    );
  return m ? decodeEntities(m[1]) : null;
}

function extractCanonical(html) {
  const m =
    html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i) ||
    html.match(/<link[^>]+href=["'][^"']+["'][^>]*rel=["']canonical["'][^>]*>/i);
  if (!m) return null;
  const href = m[0].match(/href=["']([^"']+)["']/i);
  return href ? href[1] : null;
}

function extractTitle(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeEntities(m[1].replace(/\s+/g, " ").trim()) : null;
}

function extractH1s(html) {
  return [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
    decodeEntities(m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()),
  );
}

const normalizeUrl = (u) => u.replace(/\/$/, "");

if (!existsSync(out)) {
  fail("out/ missing — run build first");
  process.exit(1);
}

for (const route of ALL_ROUTES) {
  const p = routeHtmlPath(route);
  if (!existsSync(p)) fail(`missing route HTML: ${route} (${p})`);
  else ok(`route ${route}`);
}

{
  const exported = listExportedRoutes(out);
  const declared = [...ALL_ROUTES].sort();
  const extra = exported.filter((r) => !declared.includes(r));
  const missing = declared.filter((r) => !exported.includes(r));
  if (extra.length) fail(`exported routes not in the contract: ${extra.join(", ")}`);
  if (missing.length) fail(`declared routes missing from the export: ${missing.join(", ")}`);
  if (!extra.length && !missing.length) {
    ok(`export inventory matches the ${declared.length} declared routes`);
  }
}

const descriptions = new Map();
for (const { route, locale, base } of INVENTORY) {
  const path = routeHtmlPath(route);
  if (!existsSync(path)) continue;
  const html = readFileSync(path, "utf8");
  // English: the frozen fixtures. Localized: the locale's own dictionary.
  const meta = locale === localeCtx.defaultLocale ? null : localeCtx.dicts[locale].pages[base].meta;
  const expected = meta ? { title: meta.title, h1: meta.h1 } : TITLE_H1[route];
  if (!expected) {
    fail(`no TITLE_H1 fixture for ${route}`);
    continue;
  }
  const title = extractTitle(html);
  const h1s = extractH1s(html);
  if (title !== expected.title) {
    fail(`title ${route}: got "${title}" want "${expected.title}"`);
  } else ok(`title ${route}`);
  if (h1s.length !== 1) fail(`h1 ${route}: ${h1s.length} h1 elements, want exactly 1`);
  else if (h1s[0] !== expected.h1) fail(`h1 ${route}: got "${h1s[0]}" want "${expected.h1}"`);
  else ok(`h1 ${route}`);

  const description = extractMetaDescription(html);
  if (!description) fail(`description missing on ${route}`);
  else if (descriptions.has(description)) {
    fail(`description on ${route} duplicates ${descriptions.get(description)}`);
  } else {
    descriptions.set(description, route);
    ok(`description ${route}`);
  }

  const canonical = extractCanonical(html);
  if (!canonical) {
    fail(`canonical missing on ${route}`);
  } else {
    const want = normalizeUrl(`${ORIGIN}${route === "/" ? "/" : route}`);
    if (normalizeUrl(canonical) !== want) {
      fail(`canonical ${route}: got "${canonical}" want "${want}"`);
    } else ok(`canonical ${route}`);
  }
  if (meta) {
    // Dictionary copy carries build variables ({adminPrice}); each matches any text.
    const wantRe = new RegExp(
      `^${meta.description
        .split(/(\{\w+\})/)
        .map((part) => (/^\{\w+\}$/.test(part) ? ".+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
        .join("")}$`,
    );
    if (!wantRe.test(description || "")) {
      fail(`description ${route}: got "${description}" want the ${locale} dictionary "${meta.description}"`);
    }
  }

  if (!new RegExp(`<html[^>]+lang=["']${locale}["']`, "i").test(html)) {
    fail(`lang=${locale} missing on ${route}`);
  }
  const hreflangs = [...html.matchAll(/<link[^>]+hreflang=["'][^"']+["']/gi)];
  if (localeCtx.locales.length === 1 && hreflangs.length > 0) {
    fail(`hreflang alternate present on ${route} while only English is served`);
  }
  if (!/<meta[^>]+name=["']robots["'][^>]*content=["'][^"']*index/i.test(html)) {
    fail(`robots index directive missing on ${route}`);
  }

  const text = visibleText(html);
  const publicCopy = `${text}\n${metadataStrings(html)}`;
  for (const ban of BANNED) {
    if (bansCopy(publicCopy, ban)) {
      fail(`banned string "${ban}" on ${route}`);
    }
  }
  for (const problem of copyTruthFailures(html, PAYLOAD_TRUTH, route)) {
    fail(problem);
  }
  for (const ent of ENTITY_LEAKS) {
    if (publicCopy.includes(ent)) fail(`entity leak ${ent} on ${route}`);
  }
  // Cadence stamps only — official timeline events may say "listing last updated".
  if (/\bLast updated:\b/i.test(text) || /\bwe update (daily|weekly|often)\b/i.test(text)) {
    fail(`cadence stamp on ${route}`);
  }
}

for (const [route, floor] of Object.entries(WORD_FLOORS)) {
  const path = routeHtmlPath(route);
  if (!existsSync(path)) continue;
  const words = wordCount(readFileSync(path, "utf8"));
  if (words < floor) {
    fail(`${route}: ${words} rendered words, below the ${floor} word floor`);
  } else {
    ok(`${route}: ${words} rendered words`);
  }
}

{
  const badgeRows =
    JSON.parse(readFileSync(join(process.cwd(), "src/data/badges.json"), "utf8")).badges ?? [];
  const html = readFileSync(routeHtmlPath("/badges"), "utf8");
  const table = html.match(/<section[^>]*id="records"[\s\S]*?<\/section>/)?.[0] ?? "";
  const rows = [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].filter((m) => !/<th scope="col"/.test(m[0]));
  if (badgeRows.length !== 5) fail(`badges.json must carry the five official badges, found ${badgeRows.length}`);
  else if (rows.length !== badgeRows.length) fail(`/badges record table renders ${rows.length} rows, want ${badgeRows.length}`);
  else ok(`/badges record table renders ${rows.length} official badge rows`);
  for (const route of ROUTES.filter((r) => r !== "/badges")) {
    if (/\bid=["']badge-funnel["']/.test(readFileSync(routeHtmlPath(route), "utf8"))) {
      fail(`${route} renders a stray badge funnel`);
    }
  }
}

{
  const html = readFileSync(routeHtmlPath("/how-to-play"), "utf8");
  for (const href of TASK_LINKS_FROM_OVERVIEW) {
    if (!html.includes(`href="${href}"`) && !html.includes(`href='${href}'`)) {
      fail(`/how-to-play must link ${href}`);
    }
  }
  ok("/how-to-play links every task page");
}

{
  const html = readFileSync(routeHtmlPath("/game-passes"), "utf8");
  const text = visibleText(html);
  for (const name of PASS_NAMES) {
    if (!text.includes(name)) fail(`/game-passes missing pass record "${name}"`);
  }
  if (passesPayload.passes.length !== 8 || passesPayload.passes.some((p) => typeof p.price_robux !== "number")) {
    fail("the pass payload is not the eight priced rows the spec pins — stop and report");
  }
  const robuxShown = [...text.matchAll(/(\d[\d,]*)\s*(?:R\$|Robux\b)/gi)].map((m) => Number(m[1].replace(/,/g, "")));
  for (const p of passesPayload.passes) {
    if (!robuxShown.includes(p.price_robux) && !text.includes(String(p.price_robux))) {
      fail(`/game-passes does not show the price ${p.price_robux} for ${p.name}`);
    }
  }
  ok(`/game-passes names all ${PASS_NAMES.length} priced pass records`);
}

{
  // External hosts are roblox.com and youtube.com only (spec §7).
  const allowed = /^(?:[a-z0-9-]+\.)*(?:roblox\.com|youtube\.com|pagead2\.googlesyndication\.com|www\.w3\.org)$/i;
  for (const route of ALL_ROUTES) {
    const html = readFileSync(routeHtmlPath(route), "utf8");
    const main = html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? "";
    const footer = html.match(/<footer[\s\S]*?<\/footer>/i)?.[0] ?? "";
    for (const m of `${main}${footer}`.matchAll(/href=["'](https?:\/\/[^"']+)/g)) {
      if (!allowed.test(new URL(m[1]).hostname)) fail(`${route}: external host ${new URL(m[1]).hostname} is not roblox.com/youtube.com`);
    }
  }
  ok("external link hosts are roblox.com / youtube.com only");
}

const sitemapPath = join(out, "sitemap.xml");
if (!existsSync(sitemapPath)) {
  fail("sitemap.xml missing");
} else {
  const sm = readFileSync(sitemapPath, "utf8");
  if (sm.includes(RSC_MARKER)) fail("sitemap.xml looks like RSC payload");
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
    normalizeUrl(m[1]),
  );
  const wantUrls = ROUTES.length * localeCtx.locales.length;
  if (locs.length !== wantUrls) {
    fail(`sitemap has ${locs.length} URLs, want ${wantUrls} (routes x served locales)`);
  } else ok(`sitemap has ${wantUrls} URLs`);
  const lastmods = [...sm.matchAll(/<lastmod>/g)];
  if (lastmods.length !== wantUrls) {
    fail(`sitemap has ${lastmods.length} lastmod entries, want ${wantUrls}`);
  } else ok(`sitemap has ${wantUrls} lastmod entries`);
  for (const route of ROUTES) {
    const want = normalizeUrl(`${ORIGIN}${route === "/" ? "/" : route}`);
    if (!locs.includes(want)) fail(`sitemap missing ${route}`);
  }
  if (localeCtx.contract.expected_public_urls !== ALL_ROUTES.length) {
    fail(
      `contract expected_public_urls ${localeCtx.contract.expected_public_urls} != ${ALL_ROUTES.length} derived routes`,
    );
  }
  if (locs.length !== new Set(locs).size) fail("sitemap has duplicate URLs");
}

const robotsPath = join(out, "robots.txt");
if (!existsSync(robotsPath)) {
  fail("robots.txt missing");
} else {
  const robots = readFileSync(robotsPath, "utf8");
  if (robots.includes(RSC_MARKER)) fail("robots.txt is RSC payload");
  if (!/Allow:\s*\//i.test(robots)) fail("robots.txt does not Allow: /");
  else ok("robots.txt Allow: /");
  if (!robots.includes(`${ORIGIN}/sitemap.xml`)) fail("robots.txt sitemap origin mismatch");
  else ok("robots.txt sitemap origin");
}

{
  const p = join(out, "llms.txt");
  if (!existsSync(p)) {
    fail("llms.txt missing");
  } else {
    const body = readFileSync(p, "utf8");
    if (body.includes(RSC_MARKER)) fail("llms.txt is RSC payload");
    for (const route of ROUTES) {
      const want = `${ORIGIN}${route === "/" ? "/" : route}`;
      if (!body.includes(want)) fail(`llms.txt missing ${route}`);
    }
    for (const ban of BANNED) {
      if (body.toLowerCase().includes(ban.toLowerCase())) {
        fail(`llms.txt contains banned string "${ban}"`);
      }
    }
    for (const family of BAN_FAMILIES) {
      if (family.re.test(body)) {
        fail(`llms.txt contains ${family.name}`);
      }
    }
    for (const problem of copyTruthFailures(body, PAYLOAD_TRUTH, "/llms.txt", {
      raw: true,
    })) {
      fail(`llms.txt ${problem}`);
    }
    if (!/## Official sources/i.test(body)) {
      fail("llms.txt is missing its Official sources section");
    }
    ok(`llms.txt lists all ${ROUTES.length} routes`);
  }
}

const adsLine = "google.com, pub-1751212163990879, DIRECT, f08c47fec0942fa0";
for (const [label, p] of [
  ["public/ads.txt", join(process.cwd(), "public", "ads.txt")],
  ["out/ads.txt", join(out, "ads.txt")],
]) {
  if (!existsSync(p)) fail(`${label} missing`);
  else {
    const body = readFileSync(p, "utf8").trim();
    if (body !== adsLine) fail(`${label} line mismatch: "${body}"`);
    else ok(`${label} publisher line`);
  }
}

const homeHtml = readFileSync(routeHtmlPath("/"), "utf8");
{
  const head = homeHtml.slice(0, homeHtml.indexOf("</head>"));
  const hasMeta =
    /google-adsense-account["'\s]+content=["']ca-pub-1751212163990879["']/i.test(head) ||
    /name=["']google-adsense-account["'][^>]*content=["']ca-pub-1751212163990879["']/i.test(head);
  if (!hasMeta) fail("google-adsense-account meta missing from <head>");
  else ok("google-adsense-account meta in head");
  if (
    !head.includes(
      "pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1751212163990879",
    )
  ) {
    fail("adsbygoogle.js loader missing from <head>");
  } else ok("adsbygoogle.js loader in head");
  for (const route of ALL_ROUTES) {
    const file = routeHtmlPath(route);
    if (!existsSync(file)) continue;
    const html = readFileSync(file, "utf8");
    if (/data-ad-client|data-ad-slot|adsbygoogle\.push/i.test(html)) {
      fail(`an ad unit or auto-ads push call is present on ${route}`);
    }
  }
  if (!failed) ok("no ad unit / auto-ads call on any exported page");
}

{
  const privacyHtml = readFileSync(routeHtmlPath("/privacy"), "utf8");
  const prose = visibleText(privacyHtml);
  const description = extractMetaDescription(privacyHtml) || "";
  const publicCopy = `${prose} ${description}`;
  if (!/adsense/i.test(prose)) fail("/privacy does not mention AdSense while the loader is served");
  else ok("/privacy mentions AdSense");
  if (
    /no advertising (script|cookies)|does not run (an )?advertis|(runs|shows|serves|displays|has) no ads\b|no ads at all/i.test(
      publicCopy,
    )
  ) {
    fail("/privacy denies advertising while the AdSense loader is served");
  } else ok("/privacy makes no false no-ads claim");
  if (!/no ad unit/i.test(prose) || !/auto ads/i.test(prose)) {
    fail("/privacy does not describe the loader's real state (no ad unit, Auto ads off)");
  } else ok("/privacy describes the loader's real state");
  if (
    !/If advertising is enabled, Google and its partners may use cookies to deliver and measure ads/i.test(
      prose,
    )
  ) {
    fail("/privacy missing cookie disclosure for possible advertising");
  }
  if (!/Cloudflare Pages/.test(prose)) fail("/privacy does not name the actual host");
  else ok("/privacy names the host");
  const beacon = /static\.cloudflareinsights\.com|data-cf-beacon/i;
  const beaconPages = ALL_ROUTES.filter((r) => beacon.test(readFileSync(routeHtmlPath(r), "utf8")));
  if (beaconPages.length && !/Web Analytics/i.test(publicCopy)) {
    fail(`/privacy must disclose the Cloudflare beacon served on ${beaconPages.join(", ")}`);
  } else if (!beaconPages.length && !/no analytics/i.test(publicCopy)) {
    fail("/privacy must state that the build runs no analytics");
  } else ok("/privacy matches the analytics state of the built HTML");
  if (!/effective date/i.test(prose)) fail("/privacy missing effective date");
}

{
  if (EXPECTED_MORE_HREFS.length > 0) {
    if (!/nav-more__trigger|>More</.test(homeHtml)) fail("More nav trigger missing on home");
    else ok("More nav trigger present");
  } else if (/nav-more__trigger/.test(homeHtml)) {
    fail("More nav trigger rendered although every task page fits the primary row");
  } else ok("no More menu — every task page is on the primary row");
  const homeAudit = auditNavigation(homeHtml, {
    expectedPrimaryHrefs: EXPECTED_PRIMARY_HREFS,
    expectedMoreHrefs: EXPECTED_MORE_HREFS,
    wedgeHrefs: EXPECTED_WEDGE_HREFS,
  });
  if (homeAudit.moreInsidePrimary) fail("More menu is inside <nav> — the scroller will clip it");
  else ok("More menu is a sibling of <nav>");

  const cssDir = join(out, "_next", "static", "css");
  if (!existsSync(cssDir)) {
    fail("no built css directory");
  } else {
    const css = readdirSync(cssDir)
      .filter((f) => f.endsWith(".css"))
      .map((f) => readFileSync(join(cssDir, f), "utf8"))
      .join("\n");
    const headerZ = css.match(/\.site-header\s*\{[^}]*?z-index:\s*(\d+)/)?.[1];
    if (!headerZ) fail("no .site-header z-index found in the built css");
    else if (Number(headerZ) <= 1) {
      fail(`.site-header z-index is ${headerZ}; it must sit above the page`);
    } else ok(`.site-header z-index ${headerZ}`);
    if (!/justify-end-safe/.test(css)) {
      fail("primary nav lacks safe end-alignment");
    } else ok("primary nav uses justify-end-safe");
  }
}

{
  let checked = 0;
  for (const { route, locale, base } of INVENTORY) {
    const path = routeHtmlPath(route);
    if (!existsSync(path)) {
      fail(`missing route HTML: ${route} (${path})`);
      continue;
    }
    // Same task, same language: hrefs are the locale's own, labels its dictionary's.
    const dict = localeCtx.dicts[locale];
    const to = (b) => routeFor(locale, b, localeCtx.defaultLocale);
    const primary = localeCtx.primary;
    const result = auditNavigation(readFileSync(path, "utf8"), {
      expectedPrimaryHrefs: locale === localeCtx.defaultLocale ? EXPECTED_PRIMARY_HREFS : primary.map(to),
      expectedMoreHrefs: EXPECTED_MORE_HREFS,
      wedgeHrefs: EXPECTED_WEDGE_HREFS.map(to),
      primaryLabel: dict.common.primaryNavLabel,
      homeLabel: dict.nav["/"],
      homeHref: to("/"),
      expectedLabels: primary.map((b) => dict.nav[b]),
    });
    checked += 1;
    for (const err of result.errors) fail(`${route}: ${err}`);
    if (result.errors.length === 0) {
      ok(
        `nav ${route}: primary [${result.primaryLinks
          .map((l) => l.href)
          .join(", ")}]`,
      );
    }
  }
  ok(`nav audit checked ${checked}/${ALL_ROUTES.length} public routes`);
}

{
  const seen = new Set(["/"]);
  const hrefs = (html) =>
    [...html.matchAll(/href=["'](\/[^"'#?]*)/g)].map((m) =>
      m[1] === "/" ? "/" : m[1].replace(/\/$/, ""),
    );
  const queue = ["/"];
  while (queue.length) {
    const route = queue.shift();
    const p = routeHtmlPath(route);
    if (!existsSync(p)) continue;
    for (const href of hrefs(readFileSync(p, "utf8"))) {
      if (ALL_ROUTES.includes(href) && !seen.has(href)) {
        seen.add(href);
        queue.push(href);
      }
    }
  }
  const unreachable = ALL_ROUTES.filter((r) => !seen.has(r));
  if (unreachable.length) fail(`routes not reachable from home: ${unreachable.join(", ")}`);
  else ok(`all ${ALL_ROUTES.length} routes reachable from home`);
}

{
  const missing = [];
  for (const { route, base } of INVENTORY) {
    const path = routeHtmlPath(route);
    if (!existsSync(path)) continue;
    const html = readFileSync(path, "utf8");
    const nodes = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => {
        try {
          return JSON.parse(m[1]);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    const webPage = nodes.find((n) => n["@type"] === "WebPage");
    const webSite = nodes.find((n) => n["@type"] === "WebSite");
    const needsBodyImage = ["/"].includes(base);
    if (!webPage || !webSite) missing.push(route);
    else if (needsBodyImage && !webPage.primaryImageOfPage?.url) missing.push(route);
    else if (!needsBodyImage && webPage.primaryImageOfPage) {
      fail(`${route}: primaryImageOfPage must be omitted when there is no body image`);
    }
  }
  if (missing.length) fail(`missing WebPage/WebSite schema on: ${missing.join(", ")}`);
  else ok(`all ${ALL_ROUTES.length} routes carry WebPage + WebSite schema`);

  if (!existsSync(join(out, "media", "og-card.png"))) fail("media/og-card.png missing from the build");
  else ok("media/og-card.png present (social fallback)");
  if (!/listing-hero\.png/.test(homeHtml)) {
    fail("home does not reference listing-hero.png");
  } else ok("home references listing-hero.png");
  if (!/<main[\s\S]*listing-hero\.png/i.test(homeHtml)) {
    fail("listing-hero must be visible inside <main> on /");
  } else ok("listing-hero visible inside main on /");
}

{
  const contract = JSON.parse(readFileSync(defaultContractPath(), "utf8"));
  const { errors } = auditMediaFooterExport(out, contract);
  for (const err of errors) fail(err);
  if (errors.length === 0) {
    ok(
      `media-footer audit: ${contract.routes.length} routes, ${contract.assets.length} assets`,
    );
  }
}

for (const route of ALL_ROUTES) {
  const p = route === "/" ? join(out, "index.txt") : join(out, `${route.slice(1)}.txt`);
  if (!existsSync(p)) {
    fail(`router payload missing for ${route}`);
  } else if (!readFileSync(p, "utf8").includes(RSC_MARKER)) {
    fail(`router payload clobbered for ${route}`);
  }
}
ok("router payloads intact for every route");

{
  const { errors } = auditOfficialFactsExport(out);
  for (const err of errors) fail(`official-facts: ${err}`);
  if (!errors.length) ok("official-facts: payload truth + visible table bindings");
}

const identityAudit = auditSiteIdentityExport(out, join(process.cwd(), "public"));
for (const problem of identityAudit.errors) fail(problem);
if (!identityAudit.errors.length)
  ok(`site identity: ${identityAudit.htmlFilesChecked} HTML files, ${identityAudit.iconVersion}`);
if (identityAudit.iconVersion === "v-pending") {
  fail("ICON_VERSION is still v-pending — generate mark assets and update src/lib/site.ts");
}
{
  const icoPath = join(out, "favicon.ico");
  if (!existsSync(icoPath)) {
    fail("favicon.ico missing from the build");
  } else {
    const ico = readFileSync(icoPath);
    const count = ico.readUInt16LE(4);
    const frames = [];
    for (let i = 0; i < count; i++) {
      const w = ico[6 + 16 * i];
      frames.push(w === 0 ? 256 : w);
    }
    if (![16, 32, 48].every((s) => frames.includes(s))) {
      fail(`favicon.ico frames [${frames.join(", ")}] — needs 16, 32 and 48`);
    } else ok(`favicon.ico multi-frame [${frames.join(", ")}]`);
  }
  const iconLinks = [
    ...homeHtml.matchAll(/<link[^>]*rel=["'][^"']*icon[^"']*["'][^>]*href=["']([^"']+)["']/g),
  ].map((m) => m[1]);
  if (iconLinks.length < 2) {
    fail(`home declares only ${iconLinks.length} icon link(s)`);
  } else if (!iconLinks.every((h) => h.includes("?v="))) {
    fail(
      `icon URLs without a ?v= cache-buster: ${iconLinks
        .filter((h) => !h.includes("?v="))
        .join(", ")}`,
    );
  } else ok(`all ${iconLinks.length} icon URLs carry ?v=`);
}

if (failed) {
  console.error("\nsmoke FAILED");
  process.exit(1);
}
console.log("\nsmoke passed");
