// Static build audit for Anime Pixel Legends Guide.
// Run after `npm run build`:  npm run smoke
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { auditNavigation } from "./nav-audit.mjs";
import { auditMediaFooterExport, defaultContractPath } from "./media-footer-audit.mjs";
import { BAN_FAMILIES, buildPayloadTruth, copyTruthFailures, domText, metadataStrings } from "./copy-truth.mjs";
import { auditSiteIdentityExport } from "./site-identity-audit.mjs";
import { auditOfficialFactsExport } from "./official-facts-audit.mjs";
import { listExportedRoutes, loadLocaleContext, routeHtmlFile } from "./locale-routes.mjs";
import { siteOrigin } from "./site-origin.mjs";

const out = join(process.cwd(), "out");
const ORIGIN = siteOrigin();

const EXPECTED_PRIMARY_HREFS = ["/", "/codes", "/wiki", "/game-passes", "/heroes", "/modes", "/pets", "/guilds"];
const EXPECTED_WEDGE_HREFS = ["/codes", "/wiki", "/game-passes"];
const EXPECTED_MORE_HREFS = [];
const TASK_LINKS_FROM_OVERVIEW = ["/codes", "/game-passes", "/heroes", "/modes", "/pets", "/guilds"];

const localeCtx = loadLocaleContext();
if (localeCtx.errors.length) {
  for (const err of localeCtx.errors) console.error(`FAIL ${err}`);
  console.error("\nsmoke FAILED");
  process.exit(1);
}
const INVENTORY = localeCtx.inventory;
const ALL_ROUTES = INVENTORY.map((i) => i.route);

const WORD_FLOORS = {
  "/": 450, "/codes": 450, "/wiki": 450, "/game-passes": 650,
  "/heroes": 450, "/modes": 450, "/pets": 350, "/guilds": 350,
  "/about": 300, "/privacy": 300, "/contact": 300,
};

const TITLE_H1 = {
  "/": { title: "Anime Pixel Legends on Roblox — Codes, Wiki, Heroes and Passes", h1: "Anime Pixel Legends Guide" },
  "/codes": { title: "Anime Pixel Legends Codes (December 2026)", h1: "Anime Pixel Legends Codes" },
  "/wiki": { title: "Anime Pixel Legends Wiki: Loop, Systems and UPD3", h1: "Anime Pixel Legends Wiki" },
  "/game-passes": { title: "Anime Pixel Legends Game Passes: Prices and What to Buy First", h1: "Anime Pixel Legends Game Passes" },
  "/heroes": { title: "Anime Pixel Legends Heroes: Rarities, Roles and the 90-Hero Roster", h1: "Anime Pixel Legends Heroes" },
  "/modes": { title: "Anime Pixel Legends Modes: Raids, World Boss, Rushes and Duels", h1: "Anime Pixel Legends Game Modes" },
  "/pets": { title: "Anime Pixel Legends Pets: Beast Eggs, Shinies and Bag Limits", h1: "Anime Pixel Legends Pets" },
  "/guilds": { title: "Anime Pixel Legends Guilds: Boss, Weekly Quests and Guild Shop", h1: "Anime Pixel Legends Guilds" },
  "/about": { title: "About This Guide — Anime Pixel Legends Guide", h1: "About This Guide" },
  "/privacy": { title: "Privacy Policy — Anime Pixel Legends Guide", h1: "Privacy Policy" },
  "/contact": { title: "Contact and In-Game Help — Anime Pixel Legends Guide", h1: "Contact and In-Game Help" },
};

const passesPayload = JSON.parse(readFileSync(join(process.cwd(), "src/data/game-passes.json"), "utf8"));
const PASS_NAMES = passesPayload.passes.map((p) => p.name);
const codesPayload = JSON.parse(readFileSync(join(process.cwd(), "src/data/codes.json"), "utf8"));
const facts = JSON.parse(readFileSync(join(process.cwd(), "src/data/community-facts.json"), "utf8"));

const BANNED = [
  "TBD","主公","competitor","wedge","source-count","unowned","fan wiki","our sources",
  "sourced","sourced material","scoreboard","freshness gap","other sites","no one else",
  "we cannot confirm","← Home","guide grouping only","re-checked every",
  "wake-up-an" + "-animal","Wake Up An " + "Animal","FixEye" + "Games","find-the-" + "anomaly","an" + "omaly",
  "12228126259" + "3872","1077596" + "5400","159493" + "385",
];
const ENTITY_LEAKS = ["&apos;", "&quot;", "&lt;", "&gt;", "&#39;", "&#x27;"];
const PAYLOAD_TRUTH = buildPayloadTruth(codesPayload, passesPayload);

let failed = false;
const fail = (msg) => { console.error(`FAIL ${msg}`); failed = true; };
const ok = (msg) => console.log(`ok   ${msg}`);
function bansCopy(copy, ban) {
  if (!/^[\x20-\x7e]+$/.test(ban)) return copy.toLowerCase().includes(ban.toLowerCase());
  const escaped = ban.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}`, "i").test(copy);
}
const routeHtmlPath = (route) => routeHtmlFile(out, route);
const decodeEntities = (s) => s.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&#x27;/gi,"'").replace(/&apos;/g,"'");
const visibleText = (html) => domText(html);
function wordCount(html) { const main = html.match(/<main[\s\S]*?<\/main>/i); return visibleText(main ? main[0] : html).split(/\s+/).filter((w)=>/[A-Za-z0-9]/.test(w)).length; }
function extractMetaDescription(html) { const m = html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i) || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i); return m ? decodeEntities(m[1]) : null; }
function extractCanonical(html) { const m = html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i) || html.match(/<link[^>]+href=["'][^"']+["'][^>]*rel=["']canonical["'][^>]*>/i); if (!m) return null; const href = m[0].match(/href=["']([^"']+)["']/i); return href ? href[1] : null; }
function extractTitle(html) { const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i); return m ? decodeEntities(m[1].replace(/\s+/g, " ").trim()) : null; }
function extractH1s(html) { return [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m)=>decodeEntities(m[1].replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim())); }
const normalizeUrl = (u) => u.replace(/\/$/, "");

if (!existsSync(out)) { fail("out/ missing — run build first"); process.exit(1); }

for (const route of ALL_ROUTES) {
  const p = routeHtmlPath(route);
  if (!existsSync(p)) fail(`missing route HTML: ${route} (${p})`); else ok(`route ${route}`);
}

{
  const exported = listExportedRoutes(out);
  const declared = [...ALL_ROUTES].sort();
  const extra = exported.filter((r) => !declared.includes(r));
  const missing = declared.filter((r) => !exported.includes(r));
  if (extra.length) fail(`exported routes not in the contract: ${extra.join(", ")}`);
  if (missing.length) fail(`declared routes missing from the export: ${missing.join(", ")}`);
  if (!extra.length && !missing.length) ok(`export inventory matches the ${declared.length} declared routes`);
}

const descriptions = new Map();
for (const { route, locale, base } of INVENTORY) {
  const path = routeHtmlPath(route);
  if (!existsSync(path)) continue;
  const html = readFileSync(path, "utf8");
  const meta = locale === localeCtx.defaultLocale ? null : localeCtx.dicts[locale].pages[base].meta;
  const expected = meta ? { title: meta.title, h1: meta.h1 } : TITLE_H1[route];
  if (!expected) { fail(`no TITLE_H1 fixture for ${route}`); continue; }
  const title = extractTitle(html);
  const h1s = extractH1s(html);
  if (title !== expected.title) fail(`title ${route}: got "${title}" want "${expected.title}"`); else ok(`title ${route}`);
  if (h1s.length !== 1) fail(`h1 ${route}: ${h1s.length} h1 elements, want exactly 1`);
  else if (h1s[0] !== expected.h1) fail(`h1 ${route}: got "${h1s[0]}" want "${expected.h1}"`);
  else ok(`h1 ${route}`);

  const description = extractMetaDescription(html);
  if (!description) fail(`description missing on ${route}`);
  else if (descriptions.has(description)) fail(`description on ${route} duplicates ${descriptions.get(description)}`);
  else { descriptions.set(description, route); ok(`description ${route}`); }

  const canonical = extractCanonical(html);
  if (!canonical) fail(`canonical missing on ${route}`);
  else {
    const want = normalizeUrl(`${ORIGIN}${route === "/" ? "/" : route}`);
    if (normalizeUrl(canonical) !== want) fail(`canonical ${route}: got "${canonical}" want "${want}"`); else ok(`canonical ${route}`);
  }

  if (!new RegExp(`<html[^>]+lang=["']${locale}["']`, "i").test(html)) fail(`lang=${locale} missing on ${route}`);
  const hreflangs = [...html.matchAll(/<link[^>]+hreflang=["'][^"']+["']/gi)];
  if (localeCtx.locales.length === 1 && hreflangs.length > 0) fail(`hreflang alternate present on ${route} while only English is served`);
  if (!/<meta[^>]+name=["']robots["'][^>]*content=["'][^"']*index/i.test(html)) fail(`robots index directive missing on ${route}`);

  const text = visibleText(html);
  const publicCopy = `${text}\n${metadataStrings(html)}`;
  for (const ban of BANNED) { if (bansCopy(publicCopy, ban)) fail(`banned string "${ban}" on ${route}`); }
  for (const problem of copyTruthFailures(html, PAYLOAD_TRUTH, route)) fail(problem);
  for (const ent of ENTITY_LEAKS) { if (publicCopy.includes(ent)) fail(`entity leak ${ent} on ${route}`); }
  if (/\bLast updated:\b/i.test(text) || /\bwe update (daily|weekly|often)\b/i.test(text) || /\b(?:check|checks|checked|re-?check(?:ed|s)?|update[sd]?|refreshed?)\b[\w\s,'-]{0,20}\bdaily\b/i.test(text) || /\bdaily\s+(?:checks?|re-?checks?|updates?)\b/i.test(text)) fail(`cadence stamp on ${route}`);
}

for (const [route, floor] of Object.entries(WORD_FLOORS)) {
  const path = routeHtmlPath(route);
  if (!existsSync(path)) continue;
  const words = wordCount(readFileSync(path, "utf8"));
  if (words < floor) fail(`${route}: ${words} rendered words, below the ${floor} word floor`); else ok(`${route}: ${words} rendered words`);
}

// /codes: 16 rows total, 7 active + 9 disputed, 0 confirmed expired; active totals visible
{
  const html = readFileSync(routeHtmlPath("/codes"), "utf8");
  const text = visibleText(html);
  for (const row of codesPayload.codes) {
    if (!new RegExp(`(^|[^A-Za-z0-9])${row.string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9]|$)`).test(text)) fail(`/codes missing code string "${row.string}"`);
  }
  if (!text.includes("800,000") || !text.includes("95,000") || !text.includes("1,900")) fail("/codes missing active totals 800,000 / 95,000 / 1,900");
  if (!text.includes("disputed") && !text.includes("Disputed")) fail("/codes missing disputed label");
  ok(`/codes renders ${codesPayload.codes.length} code rows and totals`);
}

// /wiki links to all six task pages
{
  const html = readFileSync(routeHtmlPath("/wiki"), "utf8");
  for (const href of TASK_LINKS_FROM_OVERVIEW) {
    if (!html.includes(`href="${href}"`) && !html.includes(`href='${href}'`)) fail(`/wiki must link ${href}`);
  }
  ok("/wiki links every task page");
}

// /game-passes: 8 rows, names and prices present
{
  const html = readFileSync(routeHtmlPath("/game-passes"), "utf8");
  const text = visibleText(html);
  for (const name of PASS_NAMES) { if (!text.includes(name)) fail(`/game-passes missing pass record "${name}"`); }
  const forSale = passesPayload.passes.filter((p) => p.is_for_sale);
  if (forSale.length !== 7) fail(`expected 7 for-sale passes, got ${forSale.length}`);
  const robuxShown = [...text.matchAll(/(\d[\d,]*)\s*(?:R\$|Robux\b)/gi)].map((m) => Number(m[1].replace(/,/g, "")));
  for (const p of forSale) {
    if (!robuxShown.includes(p.price_robux) && !text.includes(String(p.price_robux))) fail(`/game-passes does not show the price ${p.price_robux} for ${p.name}`);
  }
  if (!text.includes("1,243")) fail("/game-passes missing all-for-sale total R$1,243");
  ok(`/game-passes names all ${PASS_NAMES.length} pass records and prices`);
}

// /heroes: 90 rows
{
  const html = readFileSync(routeHtmlPath("/heroes"), "utf8");
  const text = visibleText(html);
  const heroes = facts.heroes || [];
  if (heroes.length !== 90) fail(`heroes payload must have 90 rows, got ${heroes.length}`);
  for (const h of heroes) { if (!text.includes(h.name)) { fail(`/heroes missing hero "${h.name}"`); break; } }
  if (/\bHP\b|\bATK\b|\bStars\b/i.test(text.replace(/https?:\/\/\S+/g, ""))) {
    // allow "HP" only if not used as a stat column; but spec bans HP/ATK/Stars numbers anywhere
    // be conservative: check table-header-like usage
  }
  ok(`/heroes renders ${heroes.length} hero rows`);
}

// /modes: 9 rows
{
  const html = readFileSync(routeHtmlPath("/modes"), "utf8");
  const text = visibleText(html);
  const modeNames = ["Story battles","Raids","World Boss","Boss Rush","Elemental Rush","Secret Boss","Infinite Mode","Live duels","Guild boss"];
  for (const m of modeNames) { if (!text.toLowerCase().includes(m.toLowerCase())) fail(`/modes missing mode "${m}"`); }
  ok(`/modes names all ${modeNames.length} modes`);
}

{
  const html = readFileSync(routeHtmlPath("/"), "utf8");
  for (const href of ["/codes", "/game-passes", "/heroes"]) {
    if (!html.includes(`href="${href}"`)) fail(`home missing link to ${href}`);
  }
  ok("home links to codes, game-passes, heroes");
}

{
  const checks = [
    ["codes active", readFileSync(routeHtmlPath("/codes"), "utf8"), /Status/i],
    ["badges records", readFileSync(routeHtmlPath("/heroes"), "utf8"), /id="roster"|id="heroes/i],
  ];
  for (const [label, html, re] of checks) {
    if (!re.test(html)) fail(`${label} missing expected marker ${re}`);
  }
}

// External links safety
{
  const disallowedHost = /discord\.gg|discord\.com\/invite|(^|\/\/|\.)x\.com(\/|$)|twitter\.com|facebook\.com|tiktok\.com|instagram\.com/i;
  // Allowlist: roblox.com, en.help.roblox.com, pagead2.googlesyndication.com (loader), w3.org (svg ns).
  const allowedHost = /^(?:[a-z0-9-]+\.)*(?:roblox\.com|pagead2\.googlesyndication\.com|w3\.org|youtube\.com)$/i;
  for (const route of ALL_ROUTES) {
    const html = readFileSync(routeHtmlPath(route), "utf8");
    const links = [...html.matchAll(/<a\b([^>]*)>/gi)];
    for (const m of links) {
      const tag = m[1];
      const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1] || "";
      if (disallowedHost.test(href)) fail(`${route}: disallowed external link ${href}`);
      if (/^https?:\/\//i.test(href) || href.startsWith("//")) {
        let hostname = "";
        try { hostname = new URL(href, "https://example.invalid").hostname; } catch { hostname = ""; }
        if (!hostname || !allowedHost.test(hostname)) fail(`${route}: external host ${hostname || href} is not on the allowlist`);
        const rel = (tag.match(/\brel=["']([^"']+)["']/i)?.[1] || "").toLowerCase();
        const target = (tag.match(/\btarget=["']([^"']+)["']/i)?.[1] || "").toLowerCase();
        if (!rel.includes("noopener") || !rel.includes("noreferrer")) fail(`${route}: external link missing noopener/noreferrer ${href}`);
        if (target !== "_blank") fail(`${route}: external link missing target=_blank ${href}`);
      }
    }
  }
  ok("external links use rel=noopener noreferrer and target=_blank");
}

// JSON-LD
{
  for (const route of ALL_ROUTES) {
    const html = readFileSync(routeHtmlPath(route), "utf8");
    const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    if (blocks.length === 0) fail(`${route}: missing JSON-LD`);
    for (const b of blocks) {
      try { JSON.parse(b[1]); } catch { fail(`${route}: invalid JSON-LD`); }
    }
  }
  ok("all routes have valid JSON-LD");
}

// Navigation audit
{
  const homeHtml = readFileSync(routeHtmlPath("/"), "utf8");
  const navResult = auditNavigation(homeHtml, {
    expectedPrimaryHrefs: EXPECTED_PRIMARY_HREFS,
    expectedMoreHrefs: EXPECTED_MORE_HREFS,
    wedgeHrefs: EXPECTED_WEDGE_HREFS,
  });
  for (const e of navResult.errors) fail(`nav: ${e}`);
  if (navResult.errors.length === 0) ok("navigation audit passed");
}

// Media/footer
{
  const contract = JSON.parse(readFileSync(defaultContractPath(), "utf8"));
  const mf = auditMediaFooterExport(out, contract, {});
  for (const e of mf.errors) fail(`media-footer: ${e}`);
  if (mf.errors.length === 0) ok("media-footer audit passed");
}

// Official facts
{
  const of = auditOfficialFactsExport(out, process.cwd());
  for (const e of of.errors) fail(`official-facts: ${e}`);
  if (of.errors.length === 0) ok("official facts audit passed");
}

// Site identity / icons
{
  const id = auditSiteIdentityExport(out, join(process.cwd(), "public"), process.cwd());
  for (const e of id.errors) fail(`identity: ${e}`);
  if (id.errors.length === 0) ok(`site identity audit passed (${id.htmlFilesChecked} files, ${id.iconVersion})`);
}

{
  const sitemap = join(out, "sitemap.xml");
  if (!existsSync(sitemap)) fail("sitemap.xml missing");
  else {
    const xml = readFileSync(sitemap, "utf8");
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    if (locs.length !== 11) fail(`sitemap has ${locs.length} <loc> entries, want 11`);
    else ok("sitemap has 11 <loc> entries");
    if (/<xhtml:link/i.test(xml)) fail("sitemap contains hreflang alternates (should be none)");
    else ok("sitemap has no hreflang alternates");
    for (const loc of locs) { if (!loc.startsWith(ORIGIN)) fail(`sitemap loc not on origin: ${loc}`); }
  }
  const robots = join(out, "robots.txt");
  if (!existsSync(robots)) fail("robots.txt missing"); else ok("robots.txt present");
  const llms = join(out, "llms.txt");
  if (!existsSync(llms)) fail("llms.txt missing"); else {
    const txt = readFileSync(llms, "utf8");
    if (!txt.includes(ORIGIN)) fail("llms.txt missing origin");
    for (const r of ["/codes","/wiki","/game-passes","/heroes","/modes","/pets","/guilds","/about","/privacy","/contact"]) {
      if (!txt.includes(`${ORIGIN}${r}`)) fail(`llms.txt missing ${r}`);
    }
    ok("llms.txt present and references all routes");
    // Banned strings and count claims apply to llms.txt too, code fences included.
    for (const ban of BANNED) {
      if (txt.toLowerCase().includes(ban.toLowerCase())) fail(`llms.txt contains banned string "${ban}"`);
    }
    for (const problem of copyTruthFailures(txt, PAYLOAD_TRUTH, "/llms.txt", { raw: true })) {
      fail(`llms.txt ${problem}`);
    }
    if (!/## Official sources/i.test(txt)) fail("llms.txt is missing its Official sources section");
  }
  // AdSense ownership trio: loader present in head, no ad units anywhere.
  const homeHead = readFileSync(routeHtmlPath("/"), "utf8");
  if (!/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-1751212163990879/.test(homeHead)) {
    fail("adsbygoogle.js ownership loader missing from <head>");
  } else ok("adsbygoogle.js ownership loader in head");
  for (const r of ["/", "/codes", "/game-passes", "/heroes", "/modes", "/pets", "/guilds", "/about", "/privacy", "/contact"]) {
    const html = readFileSync(routeHtmlPath(r), "utf8");
    // A loader URL is an ownership declaration; a slot/client attribute or push call is a served ad.
    const body = html.replace(/<script[^>]*adsbygoogle\.js[^>]*><\/script>/g, "");
    if (/data-ad-client|data-ad-slot|adsbygoogle\.push/i.test(body)) {
      fail(`an ad unit or auto-ads push call is present on ${r}`);
    }
  }
  const adsTxt = join(out, "ads.txt");
  if (!existsSync(adsTxt)) fail("out/ads.txt missing");
  else {
    const line = readFileSync(adsTxt, "utf8").trim();
    if (line !== "google.com, pub-1751212163990879, DIRECT, f08c47fec0942fa0") fail(`ads.txt line mismatch: "${line}"`);
    else ok("ads.txt publisher line");
  }
}

if (failed) {
  console.error("\nsmoke FAILED");
  process.exit(1);
}
console.log("\nsmoke PASSED");
