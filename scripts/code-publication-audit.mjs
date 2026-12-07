/**
 * Code publication audit for Anime Pixel Legends Guide (tiered community codes).
 * Spec §3 / §1.4:
 *  - confirmed (2+ independent dated reports) + status active => render "Active"
 *  - single_report (1 dated report) + status active => render "Reported" (NEVER "Active")
 *  - disputed (sources disagree / reported stopped paying) => render "Disputed"
 *  - publishable_new_codes must be empty (no row may show "Active" on a single source)
 *  - no row names a source site; no cadence promise
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";
import { validCodeIdentity } from "../src/lib/code-authority.mjs";

function norm(s) { return String(s ?? "").replace(/\s+/g, " ").trim(); }
function attr(n, name) { return (n?.attrs || []).find((a) => !a.prefix && !a.namespace && a.name === name)?.value; }
function hidden(n) {
  for (let p = n; p; p = p.parentNode) {
    if (attr(p, "hidden") !== undefined) return true;
    const style = attr(p, "style") || "";
    if (/(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?)(?:\s*!important)?\s*(?:;|$)/i.test(style)) return true;
  }
  return false;
}
function nodes(root, predicate) { const out = []; const walk = (n) => { if (predicate(n)) out.push(n); for (const c of n.childNodes || []) walk(c); }; walk(root); return out; }
function text(n) {
  if (!n || hidden(n) || ["script","style","noscript","template","#comment"].includes(n.nodeName)) return "";
  if (n.nodeName === "#text") return n.value || "";
  return (n.childNodes || []).map(text).join("");
}
function cells(tr) { return (tr.childNodes || []).filter((n) => ["td","th"].includes(n.nodeName) && !hidden(n)); }

export function loadCodes(cwd = process.cwd()) {
  return JSON.parse(readFileSync(join(cwd, "src/data/codes.json"), "utf8"));
}

export function codeDisplayStatus(row) {
  const verdict = String(row?.publication_verdict || "").toLowerCase();
  const status = String(row?.status || "").toLowerCase();
  if (status === "disputed" || verdict === "disputed") return "disputed";
  if (verdict === "confirmed" && status === "active") return "active";
  if (verdict === "single_report" && status === "active") return "reported";
  // fail closed: anything else that isn't explicitly confirmed active is reported/disputed
  if (status === "active") return "reported";
  return "disputed";
}

export function workingRowsFromPayload(payload) {
  return (payload?.codes || []).filter((r) => validCodeIdentity(r?.string));
}

export function workingCodesFromPayload(payload) { return workingRowsFromPayload(payload); }

export function decidePublication({ row }) {
  const status = codeDisplayStatus(row);
  return {
    publishable: validCodeIdentity(row?.string),
    displayStatus: status,
    rule_id: status === "active" ? "active_confirmed_2plus" : status === "reported" ? "reported_single_source" : "disputed_conflict",
  };
}

export function evaluateCodeClaims(row) {
  const verdict = decidePublication({ row });
  return { ...verdict, errors: [], row_status: row?.status, reward: row?.reward };
}

export function auditCodesPayload(payload = loadCodes()) {
  const errors = [];
  const rows = payload?.codes;
  if (!Array.isArray(rows) || !rows.length) return { errors: ["codes payload requires a nonempty codes array"], working: [] };
  if (!payload.official_listing || payload.official_listing.listing_description_contains_code_strings !== false) {
    errors.push("official_listing must record that the Roblox description prints no code strings");
  }
  if (!Array.isArray(payload.publishable_new_codes) || payload.publishable_new_codes.length !== 0) {
    errors.push("publishable_new_codes must be an empty array (no single-source row may be promoted to Active)");
  }
  const summary = payload.summary || {};
  const seen = new Set();
  const working = [];
  let active = 0, disputed = 0, confirmed = 0, singleReport = 0;
  for (const row of rows) {
    if (!validCodeIdentity(row?.string)) { errors.push(`codes row missing or malformed literal code: ${JSON.stringify(row?.string)}`); continue; }
    if (seen.has(row.string)) errors.push(`duplicate code literal ${row.string}`);
    seen.add(row.string);
    if (!row.reward) errors.push(`code ${row.string}: missing reward`);
    const display = codeDisplayStatus(row);
    if (display === "active") { active++; confirmed++; }
    else if (display === "reported") { active++; singleReport++; }
    else if (display === "disputed") { disputed++; }
    if (display === "active" && (Number(row.independent_confirmations) < 2 || row.publication_verdict !== "confirmed" || row.status !== "active")) {
      errors.push(`code ${row.string}: active display requires >=2 reports, verdict confirmed, status active`);
    }
    if (display === "reported" && row.publication_verdict !== "single_report") {
      errors.push(`code ${row.string}: reported display requires publication_verdict single_report`);
    }
    if (display === "disputed" && row.status !== "disputed") {
      errors.push(`code ${row.string}: disputed display requires status disputed`);
    }
    if (row.independent_confirmations === 0 || row.independent_confirmations === 1) {
      // single-report rows must not be publishable as active
      if (display === "active") errors.push(`code ${row.string}: single-source row must not render Active`);
    }
    working.push(row);
  }
  if (summary.n_rows !== rows.length) errors.push(`summary.n_rows ${summary.n_rows} != ${rows.length}`);
  if (summary.n_active !== active) errors.push(`summary.n_active ${summary.n_active} != counted ${active}`);
  if (summary.n_disputed !== disputed) errors.push(`summary.n_disputed ${summary.n_disputed} != counted ${disputed}`);
  if (summary.n_confirmed !== confirmed) errors.push(`summary.n_confirmed ${summary.n_confirmed} != counted ${confirmed}`);
  if (summary.n_single_report !== singleReport) errors.push(`summary.n_single_report ${summary.n_single_report} != counted ${singleReport}`);
  const totals = { gems: 0, ore: 0, crest_rolls: 0 };
  for (const row of rows) {
    if (codeDisplayStatus(row) === "disputed") continue;
    totals.gems += Number(row.reward?.gems || 0);
    totals.ore += Number(row.reward?.ore || 0);
    totals.crest_rolls += Number(row.reward?.crest_rolls || 0);
  }
  const st = summary.active_totals || {};
  if (st.gems !== totals.gems || st.ore !== totals.ore || st.crest_rolls !== totals.crest_rolls) {
    errors.push(`summary.active_totals ${JSON.stringify(st)} != computed ${JSON.stringify(totals)}`);
  }
  return { errors, working, count: working.length, active, disputed, confirmed, singleReport };
}

export function extractCodeCells(html) {
  const doc = parse(html);
  const codes = [];
  for (const el of nodes(doc, (n) => n.nodeName === "code" && !hidden(n))) {
    const cls = attr(el, "class") || "";
    if (!/\bcode-cell\b/.test(cls)) continue;
    const value = norm(text(el));
    if (value) codes.push(value);
  }
  return codes;
}

function codesTableRows(html) {
  const doc = parse(html);
  const main = nodes(doc, (n) => n.nodeName === "main" && !hidden(n))[0];
  if (!main) return { error: "missing visible main", rows: [] };
  const tables = nodes(main, (n) => n.nodeName === "table" && !hidden(n));
  if (!tables.length) return { error: "missing codes table in main", rows: [] };
  const rows = [];
  for (const table of tables) {
    // Bind the Status cell by its own header position, not by column count.
    const headerRow = nodes(table, (n) => n.nodeName === "tr").find((tr) =>
      nodes(tr, (n) => n.nodeName === "th").length > 1,
    );
    let statusIdx = -1;
    let rewardIdx = -1;
    if (headerRow) {
      const heads = cells(headerRow).map((c) => norm(text(c)).toLowerCase());
      statusIdx = heads.findIndex((h) => h === "status");
      rewardIdx = heads.findIndex((h) => h.includes("gem"));
    }
    for (const tr of nodes(table, (n) => n.nodeName === "tr" && !hidden(n) && n !== headerRow && n.parentNode?.nodeName !== "thead")) {
      const values = cells(tr).map((c) => norm(text(c)));
      const codeEl = nodes(tr, (n) => n.nodeName === "code" && /\bcode-cell\b/.test(attr(n, "class") || ""))[0];
      const code = codeEl ? norm(text(codeEl)) : values[0];
      const status = statusIdx >= 0 ? values[statusIdx] || "" : values[values.length - 1] || values[1] || "";
      rows.push({ string: code, status, reward: rewardIdx >= 0 ? values[rewardIdx] : values[1], cells: values });
    }
  }
  return { error: null, rows };
}

const OFFICIAL_PROVENANCE_RE = /\b(?:official(?:ly)?\s+(?:published|confirmed|released)|publisher(?:'s)?\s+code|from\s+the\s+developer|roblox\s+posted)\b/i;
const AGGREGATOR_HOST_RE = /progameguides|games\.gg|sportskeeda|bloxodes|tryhardguides|9to5gaming|bloxcodes|bloxdaily|robloxden|pocket\s*tactics|beebom|destructoid|droid\s*gamers|escapist|gamerant|ginx|ign|pcgamer|pocketgamer|rock\s*paper\s*shotgun|vg247/i;

export function auditBuiltCodesPage(html, payload = loadCodes()) {
  const errors = [];
  const { errors: payloadErrors, working } = auditCodesPayload(payload);
  errors.push(...payloadErrors);

  const want = working.map((r) => r.string);
  const cellSet = [...new Set(extractCodeCells(html))];
  for (const c of want) if (!cellSet.includes(c)) errors.push(`code-cell missing from page: ${c}`);

  const table = codesTableRows(html);
  if (table.error) errors.push(table.error);
  const rendered = table.rows || [];
  const byCode = new Map(working.map((r) => [r.string, r]));
  for (const row of rendered) {
    const src = byCode.get(row.string);
    if (!src) continue; // not a code row
    const wantStatus = codeDisplayStatus(src);
    if (wantStatus === "active" && !/^active\b/i.test(row.status)) errors.push(`code ${row.string}: status "${row.status}" must read Active`);
    if (wantStatus === "reported" && !/reported/i.test(row.status)) errors.push(`code ${row.string}: status "${row.status}" must read Reported`);
    if (wantStatus === "disputed" && !/disputed/i.test(row.status)) errors.push(`code ${row.string}: status "${row.status}" must read Disputed`);
    // Bind the rendered Gems cell to the payload row's own gems figure.
    const wantGems = Number(src.reward?.gems || 0);
    if (wantGems > 0) {
      const gotGems = Number(String(row.reward || "").replace(/[,\s]/g, "").match(/^\d+/)?.[0] || "0");
      if (gotGems !== wantGems) errors.push(`code ${row.string}: reward "${row.reward}" != payload gems ${wantGems.toLocaleString("en-US")}`);
    }
    if (AGGREGATOR_HOST_RE.test(row.cells.join(" "))) errors.push(`code ${row.string}: body must not name an aggregator host`);
  }

  const prose = norm(text(parse(html)));
  if (OFFICIAL_PROVENANCE_RE.test(prose)) errors.push("codes page must never claim official provenance for community strings");
  if (/listing_description_contains_code_strings:\s*true/i.test(prose)) errors.push("codes page contradicts the frozen official_listing record");
  if (/daily|re-checked every|every hour|we check/i.test(prose)) errors.push("codes page must not promise a cadence");
  if (AGGREGATOR_HOST_RE.test(prose)) errors.push("codes page must not name an aggregator host");

  return { errors, working, rendered, codeCells: cellSet };
}

export function auditCodesExport(outDir, cwd = process.cwd()) {
  const payload = loadCodes(cwd);
  const path = [join(outDir, "codes.html"), join(outDir, "codes", "index.html")].find(existsSync);
  if (!path) return { errors: ["missing built HTML for /codes"] };
  const html = readFileSync(path, "utf8");
  return auditBuiltCodesPage(html, payload);
}
