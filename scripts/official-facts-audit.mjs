/**
 * Official-facts gate for Anime Pixel Legends Guide.
 *
 * Payload truth (frozen src/data) and built-export checks must agree.
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";
import { readVisibleRegionTableRows } from "./media-footer-audit.mjs";

const json = (cwd, path) => JSON.parse(readFileSync(join(cwd, path), "utf8"));
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const fmt = (n) => new Intl.NumberFormat("en-US").format(n);
const attr = (n, name) => (n?.attrs || []).find((a) => !a.prefix && !a.namespace && a.name === name)?.value;

function nodes(root, predicate) {
  const out = [];
  const walk = (n) => { if (predicate(n)) out.push(n); for (const c of n.childNodes || []) walk(c); };
  walk(root);
  return out;
}
function text(n) {
  if (!n) return "";
  if (attr(n, "hidden") !== undefined) return "";
  if (["script", "style", "noscript", "template", "#comment"].includes(n.nodeName)) return "";
  if (n.nodeName === "#text") return n.value || "";
  return (n.childNodes || []).map(text).join(" ");
}
function builtHtml(outDir, route) {
  const file = [join(outDir, `${route.slice(1)}.html`), join(outDir, route.slice(1), "index.html")].find(existsSync);
  if (!file && route === "/") {
    const root = join(outDir, "index.html");
    if (existsSync(root)) return readFileSync(root, "utf8");
  }
  return file ? readFileSync(file, "utf8") : null;
}
function mainText(html) {
  const doc = parse(html);
  const main = nodes(doc, (n) => n.nodeName === "main")[0];
  return norm(text(main || doc));
}

export function auditPayloads(cwd = process.cwd()) {
  const errors = [];
  const gamesRaw = json(cwd, "src/data/games.json");
  const game = gamesRaw.game || {};
  const badges = json(cwd, "src/data/badges.json").badges || [];
  const passes = json(cwd, "src/data/game-passes.json").passes || [];
  const facts = json(cwd, "src/data/community-facts.json");
  const codes = json(cwd, "src/data/codes.json");

  if (String(game.place_id) !== "127888232241302") errors.push(`games.json place_id ${game.place_id} != 127888232241302`);
  if (String(game.universe_id) !== "10774764208") errors.push(`games.json universe_id ${game.universe_id} != 10774764208`);
  if (String(game.creator?.id) !== "52278791") errors.push(`games.json creator id ${game.creator?.id} != 52278791`);
  if (game.creator?.name !== "FairsGames") errors.push(`games.json creator ${game.creator?.name} != FairsGames`);

  if (badges.length !== 0) errors.push(`expected 0 badges, found ${badges.length}`);

  if (passes.length !== 8) errors.push(`expected exactly 8 passes, found ${passes.length}`);
  const forSale = passes.filter((p) => p.is_for_sale);
  const notForSale = passes.filter((p) => !p.is_for_sale);
  if (forSale.length !== 7) errors.push(`expected 7 for-sale passes, found ${forSale.length}`);
  if (notForSale.length !== 1) errors.push(`expected 1 not-for-sale pass, found ${notForSale.length}`);
  const prices = forSale.map((p) => p.price_robux).sort((a, b) => a - b);
  if (JSON.stringify(prices) !== JSON.stringify([99, 99, 149, 149, 149, 199, 399])) {
    errors.push(`for-sale pass prices ${JSON.stringify(prices)} != [99,99,149,149,149,199,399]`);
  }
  for (const p of passes) {
    if (typeof p.is_for_sale !== "boolean") errors.push(`pass ${p.name} is_for_sale must be boolean`);
    if (p.is_for_sale && typeof p.price_robux !== "number") errors.push(`for-sale pass ${p.name} price_robux must be number`);
    if (!p.is_for_sale && p.price_robux !== null) errors.push(`not-for-sale pass ${p.name} price_robux must be null`);
  }

  const rows = codes.codes || [];
  if (rows.length !== 16) errors.push(`expected 16 code rows, found ${rows.length}`);
  const active = rows.filter((r) => r.status === "active");
  const disputed = rows.filter((r) => r.status === "disputed");
  const confirmed = rows.filter((r) => r.publication_verdict === "confirmed");
  const single = rows.filter((r) => r.publication_verdict === "single_report");
  if (active.length !== 7) errors.push(`expected 7 active rows, found ${active.length}`);
  if (disputed.length !== 9) errors.push(`expected 9 disputed rows, found ${disputed.length}`);
  if (confirmed.length !== 4) errors.push(`expected 4 confirmed rows, found ${confirmed.length}`);
  if (single.length !== 3) errors.push(`expected 3 single_report rows, found ${single.length}`);
  if (!Array.isArray(codes.publishable_new_codes) || codes.publishable_new_codes.length !== 0) {
    errors.push("publishable_new_codes must be empty");
  }

  const heroes = facts.heroes || [];
  if (heroes.length !== 90) errors.push(`expected 90 hero rows, found ${heroes.length}`);
  return errors;
}

export function auditPassTable(html, passes, labels) {
  const errors = [];
  const rows = readVisibleRegionTableRows(html, "pass-table");
  const names = rows.map((r) => r.cells[0]);
  const expected = passes.map((p) => p.name);
  if (JSON.stringify(names) !== JSON.stringify(expected)) {
    errors.push(`pass table inventory [${names.join(", ")}] != payload [${expected.join(", ")}]`);
  }
  for (const pass of passes) {
    const row = rows.find((r) => r.cells[0] === pass.name);
    if (!row) continue;
    const wantPrice = pass.is_for_sale && pass.price_robux != null ? `R$${fmt(pass.price_robux)}` : (labels.notForSale || "Not for sale");
    if (row.cells[1] !== wantPrice) errors.push(`pass row "${pass.name}" price cell "${row.cells[1]}" does not match own source "${wantPrice}"`);
    const wantEffect = norm(pass.dev_description);
    if (wantEffect && !norm(row.cells[2]).includes(wantEffect.slice(0, 30))) {
      errors.push(`pass row "${pass.name}" effect text does not match its own official description`);
    }
  }
  return errors;
}

export function auditOfficialFactsExport(outDir, cwd = process.cwd()) {
  const errors = auditPayloads(cwd);
  if (errors.length) return { errors };
  const labels = json(cwd, "src/lib/i18n/messages/en.json").data?.labels || { notForSale: "Not for sale" };
  const passes = json(cwd, "src/data/game-passes.json").passes;
  const codes = json(cwd, "src/data/codes.json");
  const facts = json(cwd, "src/data/community-facts.json");
  const games = json(cwd, "src/data/games.json");

  const page = (route) => {
    const html = builtHtml(outDir, route);
    if (!html) errors.push(`missing built HTML for ${route}`);
    return html;
  };

  const gamePasses = page("/game-passes");
  if (gamePasses) for (const e of auditPassTable(gamePasses, passes, labels)) errors.push(`/game-passes: ${e}`);

  const codesPage = page("/codes");
  if (codesPage) {
    const mt = mainText(codesPage);
    for (const c of codes.codes) {
      if (!mt.includes(c.string)) errors.push(`/codes: missing code string ${c.string}`);
    }
    if (!mt.includes("800,000") || !mt.includes("95,000") || !mt.includes("1,900")) {
      errors.push("/codes: active totals (800,000 Gems / 95,000 Ore / 1,900 Crest Rolls) not rendered");
    }
  }

  const wiki = page("/wiki");
  if (wiki) {
    const mt = mainText(wiki);
    if (!mt.includes("127888232241302")) errors.push("/wiki: place id 127888232241302 not stated");
    if (!mt.includes("FairsGames")) errors.push("/wiki: publisher FairsGames not stated");
    for (const route of ["/codes", "/game-passes", "/heroes", "/modes", "/pets", "/guilds"]) {
      const doc = parse(wiki);
      const hit = nodes(doc, (n) => n.nodeName === "a" && attr(n, "href") === route).length;
      if (!hit) errors.push(`/wiki: no link into task page ${route}`);
    }
  }

  const heroesPage = page("/heroes");
  if (heroesPage) {
    const mt = mainText(heroesPage);
    for (const h of (facts.heroes || [])) {
      if (!mt.includes(h.name)) { errors.push(`/heroes: missing hero "${h.name}"`); break; }
    }
  }

  const modesPage = page("/modes");
  if (modesPage) {
    const mt = mainText(modesPage);
    for (const name of ["World Boss", "Boss Rush", "Elemental Rush", "Secret Boss", "Infinite Mode"]) {
      if (!mt.toLowerCase().includes(name.toLowerCase())) errors.push(`/modes: missing mode "${name}"`);
    }
  }

  return { errors };
}
