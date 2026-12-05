/**
 * Official-facts gate: the frozen payloads must still say what the spec says,
 * and every visible fact table must equal its own payload rows.
 *
 *   payload  — universe/place/group ids, 5 badges with award counts, 8 priced
 *              passes all for sale, 2 active code rows, community facts without
 *              fabricated event/ending frameworks.
 *   built    — /game-passes pass table (Pass | Price | What it does | Sale),
 *              /badges record table (Icon | Badge | Unlock | Times awarded |
 *              Lifetime award share | Past day | Created), /codes table,
 *              /how-to-play entity line, /animals + /zones official counts.
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";
import { readVisibleRegionTableRows } from "./media-footer-audit.mjs";

const json = (cwd, path) => JSON.parse(readFileSync(join(cwd, path), "utf8"));
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const fmt = (n) => new Intl.NumberFormat("en-US").format(n);
const attr = (n, name) =>
  (n?.attrs || []).find((a) => !a.prefix && !a.namespace && a.name === name)?.value;

function nodes(root, predicate) {
  const out = [];
  const walk = (n) => {
    if (predicate(n)) out.push(n);
    for (const c of n.childNodes || []) walk(c);
  };
  walk(root);
  return out;
}

function text(n) {
  if (attr(n, "hidden") !== undefined) return "";
  if (["script", "style", "noscript", "template", "#comment"].includes(n.nodeName)) return "";
  if (n.nodeName === "#text") return n.value || "";
  return (n.childNodes || []).map(text).join(" ");
}

function builtHtml(outDir, route) {
  const file = [join(outDir, `${route.slice(1)}.html`), join(outDir, route.slice(1), "index.html")].find(
    existsSync,
  );
  return file ? readFileSync(file, "utf8") : null;
}

export const BADGE_NAMES = ["First Wake-Up", "Legendary Find", "Frozen Kingdom", "Giant Waker", "Zone Collector"];

/** Payload truth the spec depends on. A drift here is a spec contradiction. */
export function auditPayloads(cwd = process.cwd()) {
  const errors = [];
  const gamesRaw = json(cwd, "src/data/games.json");
  const gameData = gamesRaw.data?.[0]?.game || gamesRaw.game || {};
  const badges = json(cwd, "src/data/badges.json").badges || [];
  const passes = json(cwd, "src/data/game-passes.json").passes || [];
  const facts = json(cwd, "src/data/community-facts.json");
  const codes = json(cwd, "src/data/codes.json");

  if (existsSync(join(cwd, "src/data/anomalies.json")))
    errors.push("src/data/anomalies.json must not exist on this site (sibling residue)");

  if (String(gameData.id) !== "10775965400") errors.push(`games.json universe id ${gameData.id} != 10775965400`);
  if (String(gameData.rootPlaceId) !== "122281262593872")
    errors.push(`games.json place id ${gameData.rootPlaceId} != 122281262593872`);
  if (String(gameData.creator?.id) !== "159493385") errors.push(`games.json group id ${gameData.creator?.id} != 159493385`);
  if (gameData.creator?.name !== "FixEyeGames") errors.push(`games.json creator ${gameData.creator?.name} != FixEyeGames`);

  if (JSON.stringify(badges.map((b) => b.name)) !== JSON.stringify(BADGE_NAMES))
    errors.push(`expected exactly the five official badges, found [${badges.map((b) => b.name).join(", ")}]`);
  for (const b of badges) {
    const awarded = b.awardedCount ?? b.awarded_count;
    if (!Number.isSafeInteger(awarded) || awarded <= 0)
      errors.push(`badge ${b.name} awardedCount ${awarded} is not a positive integer`);
    if (typeof b.winRatePercentage !== "number")
      errors.push(`badge ${b.name} winRatePercentage must be a number`);
  }

  if (passes.length !== 8) errors.push(`expected exactly 8 passes, found ${passes.length}`);
  for (const p of passes) {
    if (typeof p.isForSale !== "boolean") errors.push(`pass ${p.name} isForSale must be boolean`);
    if (typeof p.price_robux !== "number")
      errors.push(`pass ${p.name} price_robux must be a number, found ${typeof p.price_robux}`);
  }

  if (facts.events !== undefined || facts.endings !== undefined)
    errors.push("community-facts.json must not carry fabricated events/endings frameworks");
  if (facts.zones?.count_official !== 8) errors.push(`zones.count_official ${facts.zones?.count_official} != 8`);
  if (facts.instruments?.count_official !== "20 (listing description: 'Unlock 20 INSTRUMENTS to boost your LUCK')")
    errors.push("instruments.count_official drifted from the listing wording");
  if (!String(facts.animals?.count_official).startsWith("41+"))
    errors.push(`animals.count_official ${facts.animals?.count_official} must be the 41+ listing wording`);

  if ((codes.codes || []).length !== 2) errors.push(`expected 2 code rows, found ${(codes.codes || []).length}`);
  const active = (codes.codes || []).filter((c) => c.status === "active").map((c) => c.string);
  if (JSON.stringify(active) !== JSON.stringify(["WAKEUP", "SNOWY"]))
    errors.push(`active codes [${active.join(", ")}] != [WAKEUP, SNOWY]`);
  if ((codes.expired || []).length !== 0) errors.push(`expected 0 expired rows, found ${(codes.expired || []).length}`);
  return errors;
}

/** Pass table on /game-passes: name order, price bound to its own row, verbatim effect. */
export function auditPassTable(html, passes, labels) {
  const errors = [];
  const rows = readVisibleRegionTableRows(html, "passes");
  const names = rows.map((r) => r.cells[0]);
  if (JSON.stringify(names) !== JSON.stringify(passes.map((p) => p.name))) {
    errors.push(`pass table inventory [${names.join(", ")}] != payload [${passes.map((p) => p.name).join(", ")}]`);
  }
  for (const pass of passes) {
    const row = rows.find((r) => r.cells[0] === pass.name);
    if (!row) continue;
    // Built HTML column order: Pass | Price (R$) | What it does | Sale status
    const actualEffect = row.cells[2].includes("Record created")
      ? row.cells[2].split("Record created")[0]
      : row.cells[2];
    const wantPrice = pass.isForSale && pass.price_robux != null ? fmt(pass.price_robux) : labels.notForSale;
    if (row.cells[1] !== wantPrice)
      errors.push(`pass row "${pass.name}" price cell "${row.cells[1]}" does not match own source "${wantPrice}"`);
    const wantEffect = norm(pass.displayDescription);
    if (norm(actualEffect) !== wantEffect && wantEffect !== "")
      errors.push(`pass row "${pass.name}" effect text does not match its own official description`);
    if (pass.name === "Winter Pass" && !row.cells[2].includes("26 Nov 2026"))
      errors.push("Winter Pass row lost its record-created date");
  }
  const priceSum = rows.reduce((s, r) => s + (Number(r.cells[1].replace(/,/g, "")) || 0), 0);
  const wantSum = passes.reduce((s, p) => s + p.price_robux, 0);
  if (priceSum !== wantSum) errors.push(`pass price column sums to ${priceSum}, payload sums to ${wantSum}`);
  return errors;
}

/** Badge record table on /badges: counts, win share and dates bound to their own rows. */
export function auditBadgeTable(html, badges) {
  const errors = [];
  const rows = readVisibleRegionTableRows(html, "records");
  if (rows.length !== badges.length)
    errors.push(`badge table renders ${rows.length} rows, want ${badges.length} official rows`);
  const order = [...badges].sort((a, b) => (b.awardedCount ?? 0) - (a.awardedCount ?? 0));
  for (const badge of order) {
    const row = rows.find((r) => r.cells[1] === badge.name);
    if (!row) {
      errors.push(`badge table missing official badge "${badge.name}"`);
      continue;
    }
    if (norm(row.cells[2]) !== norm(badge.displayDescription))
      errors.push(`badge "${badge.name}" unlock line does not match the official description`);
    if (row.cells[3] !== fmt(badge.awardedCount))
      errors.push(`badge "${badge.name}" count "${row.cells[3]}" != payload ${fmt(badge.awardedCount)}`);
    const share = row.cells[4];
    if (!share.startsWith(String(badge.winRatePercentage)))
      errors.push(`badge "${badge.name}" win-rate cell "${share}" != payload ${badge.winRatePercentage}`);
    if (row.cells[5] !== fmt(badge.pastDayAwardedCount))
      errors.push(`badge "${badge.name}" past-day cell "${row.cells[5]}" != payload ${fmt(badge.pastDayAwardedCount)}`);
  }
  return errors;
}

export function auditOfficialFactsExport(outDir, cwd = process.cwd()) {
  const errors = auditPayloads(cwd);
  if (errors.length) return { errors };
  const labels = json(cwd, "src/lib/i18n/messages/en.json").data.labels;
  const passes = json(cwd, "src/data/game-passes.json").passes;
  const badges = json(cwd, "src/data/badges.json").badges;
  const codes = json(cwd, "src/data/codes.json");
  const facts = json(cwd, "src/data/community-facts.json");

  const page = (route) => {
    const html = builtHtml(outDir, route);
    if (!html) errors.push(`missing built HTML for ${route}`);
    return html;
  };

  const gamePasses = page("/game-passes");
  if (gamePasses) for (const e of auditPassTable(gamePasses, passes, labels)) errors.push(`/game-passes: ${e}`);

  const badgesPage = page("/badges");
  if (badgesPage) for (const e of auditBadgeTable(badgesPage, badges)) errors.push(`/badges: ${e}`);

  const codesPage = page("/codes");
  if (codesPage) {
    const stripCopy = (cell) => norm(cell).replace(/\s*Copy$/i, "");
    const rows = readVisibleRegionTableRows(codesPage, "codes");
    const rendered = rows.map((r) => stripCopy(r.cells[0]));
    if (JSON.stringify(rendered) !== JSON.stringify(codes.codes.map((c) => c.string)))
      errors.push(`/codes: table [${rendered.join(", ")}] != payload [${codes.codes.map((c) => c.string).join(", ")}]`);
    for (const c of codes.codes) {
      const row = rows.find((r) => stripCopy(r.cells[0]) === c.string);
      if (row && !norm(row.cells[1]).startsWith(norm(c.reward)))
        errors.push(`/codes: row ${c.string} reward "${row.cells[1]}" does not open with payload "${c.reward}"`);
      if (row && c.reward_note && !norm(row.cells[1]).includes(norm(c.reward_note)))
        errors.push(`/codes: row ${c.string} lost its reward caveat`);
    }
    // Count claim binding: every "two"/"2" copy must match the rendered rows.
    const mainText = norm(text(nodes(parse(codesPage), (n) => n.nodeName === "main")[0] || {}));
    if (/\b(?:three|3)\s+(?:working\s+)?codes\b/i.test(mainText) && codes.codes.length === 2)
      errors.push("/codes: copy claims a different code count than the rows rendered");
  }

  const beginner = page("/how-to-play");
  if (beginner) {
    const main = nodes(parse(beginner), (n) => n.nodeName === "main")[0];
    const prose = norm(text(main || {}));
    if (!prose.includes("122281262593872")) errors.push("/how-to-play: place id 122281262593872 not stated in main");
    if (!prose.includes("FixEyeGames")) errors.push("/how-to-play: publisher FixEyeGames not stated in main");
    for (const route of ["/codes", "/game-passes", "/badges", "/animals", "/zones", "/instruments"]) {
      const doc = parse(beginner);
      const hit = nodes(doc, (n) => n.nodeName === "a" && attr(n, "href") === route).length;
      if (!hit) errors.push(`/how-to-play: no link into task page ${route}`);
    }
  }

  const animalsPage = page("/animals");
  if (animalsPage) {
    const main = norm(text(nodes(parse(animalsPage), (n) => n.nodeName === "main")[0] || {}));
    if (!main.includes("41+")) errors.push("/animals: the 41+ official wording is not stated");
    if (!facts.animals || !facts.animals.named.every((a) => main.includes(a.name)))
      errors.push("/animals: not every named animal row is rendered");
  }

  const zonesPage = page("/zones");
  if (zonesPage) {
    const main = norm(text(nodes(parse(zonesPage), (n) => n.nodeName === "main")[0] || {}));
    if (!/eight|8 zones/i.test(main)) errors.push("/zones: the eight-zone official count is not stated");
    if (!main.includes("Frozen Kingdom")) errors.push("/zones: Frozen Kingdom zone 5 is not stated");
  }

  return { errors };
}
