/**
 * Code publication audit for Find The Anomaly Guide (tiered community codes).
 * 2+ independent dated confirmations => active; fewer => reported with a verify-in-game line.
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";
import { validCodeIdentity } from "../src/lib/code-authority.mjs";

function norm(s) {
  return String(s ?? "").replace(/\s+/g, " ").trim();
}

function attr(n, name) {
  return (n?.attrs || []).find((a) => !a.prefix && !a.namespace && a.name === name)?.value;
}

function hidden(n) {
  for (let p = n; p; p = p.parentNode) {
    if (attr(p, "hidden") !== undefined) return true;
    const style = attr(p, "style") || "";
    if (
      /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?)(?:\s*!important)?\s*(?:;|$)/i.test(
        style,
      )
    ) {
      return true;
    }
  }
  return false;
}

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
  if (
    !n ||
    hidden(n) ||
    ["script", "style", "noscript", "template", "#comment"].includes(n.nodeName)
  ) {
    return "";
  }
  if (n.nodeName === "#text") return n.value || "";
  return (n.childNodes || []).map(text).join("");
}

function cells(tr) {
  return (tr.childNodes || []).filter((n) => ["td", "th"].includes(n.nodeName) && !hidden(n));
}

export function loadCodes(cwd = process.cwd()) {
  return JSON.parse(readFileSync(join(cwd, "src/data/codes.json"), "utf8"));
}

/** Active when independent_confirmations>=2 and status field is active; else reported. */
export function codeDisplayStatus(row) {
  const reports = Number(row?.independent_confirmations ?? 0);
  const status = String(row?.status || "").toLowerCase();
  if (reports >= 2 && status === "active") return "active";
  return "reported";
}

export function workingRowsFromPayload(payload) {
  return (payload?.codes || []).filter((r) => validCodeIdentity(r?.string));
}

export function workingCodesFromPayload(payload) {
  return workingRowsFromPayload(payload);
}

export function decidePublication({ row }) {
  const status = codeDisplayStatus(row);
  return {
    publishable: validCodeIdentity(row?.string),
    displayStatus: status,
    rule_id: status === "active" ? "active_2plus_confirmations" : "reported_under_2_confirmations",
  };
}

export function evaluateCodeClaims(row) {
  const verdict = decidePublication({ row });
  return { ...verdict, errors: [], row_status: row?.status, reward: row?.reward };
}

export function auditCodesPayload(payload = loadCodes()) {
  const errors = [];
  const rows = payload?.codes;
  if (!Array.isArray(rows) || !rows.length) {
    return { errors: ["codes payload requires a nonempty codes array"], working: [] };
  }
  if (!payload.official_listing || payload.official_listing.listing_description_contains_code_strings !== false) {
    errors.push("official_listing must record that the Roblox description prints no code strings");
  }
  const seen = new Set();
  const working = [];
  for (const row of rows) {
    if (!validCodeIdentity(row?.string)) {
      errors.push(`codes row missing or malformed literal code: ${JSON.stringify(row?.string)}`);
      continue;
    }
    if (seen.has(row.string)) errors.push(`duplicate code literal ${row.string}`);
    seen.add(row.string);
    if (!row.reward) errors.push(`code ${row.string}: missing reward`);
    if (row.independent_confirmations == null) errors.push(`code ${row.string}: missing independent_confirmations`);
    const display = codeDisplayStatus(row);
    if (display === "active" && (Number(row.independent_confirmations) < 2 || row.status !== "active")) {
      errors.push(`code ${row.string}: active display requires >=2 reports and status active`);
    }
    if (display === "reported" && !norm(row.verify_in_game)) {
      errors.push(`code ${row.string}: reported row needs its verify_in_game line`);
    }
    working.push(row);
  }
  return { errors, working, count: working.length };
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
  const table = nodes(main, (n) => n.nodeName === "table" && !hidden(n))[0];
  if (!table) return { error: "missing codes table in main", rows: [] };
  const headerRow = nodes(table, (n) => n.nodeName === "tr" && n.parentNode?.nodeName === "thead")[0];
  const headers = cells(headerRow || {}).map((c) => norm(text(c)).toLowerCase());
  const idx = {
    code: headers.findIndex((h) => /^code\b/.test(h)),
    reward: headers.findIndex((h) => /reward/.test(h)),
    status: headers.findIndex((h) => /status/.test(h)),
  };
  if (idx.code < 0 || idx.reward < 0 || idx.status < 0) {
    return { error: "codes table missing Code / Reward / Status headers", rows: [] };
  }
  const rows = [];
  for (const tr of nodes(
    table,
    (n) => n.nodeName === "tr" && !hidden(n) && n.parentNode?.nodeName !== "thead",
  )) {
    const values = cells(tr).map((c) => norm(text(c)));
    const codeEl = nodes(
      tr,
      (n) => n.nodeName === "code" && /\bcode-cell\b/.test(attr(n, "class") || ""),
    )[0];
    const code = codeEl ? norm(text(codeEl)) : values[idx.code];
    rows.push({ string: code, reward: values[idx.reward], status: values[idx.status] });
  }
  return { error: null, rows };
}

const OFFICIAL_PROVENANCE_RE =
  /\b(?:official(?:ly)?\s+(?:published|confirmed|released)|publisher(?:'s)?\s+code|from\s+the\s+developer|roblox\s+posted)\b/i;

const AGGREGATOR_HOST_RE =
  /progameguides|games\.gg|sportskeeda|bloxodes|tryhardguides|9to5gaming|bloxcodes|bloxdaily|robloxden|pocket\s*tactics/i;

export function auditBuiltCodesPage(html, payload = loadCodes()) {
  const errors = [];
  const { errors: payloadErrors, working } = auditCodesPayload(payload);
  errors.push(...payloadErrors);

  const want = working.map((r) => r.string);
  const cellSet = [...new Set(extractCodeCells(html))];
  if (cellSet.length !== want.length || want.some((c) => !cellSet.includes(c))) {
    errors.push(
      `code-cell set ${JSON.stringify(cellSet)} does not match payload codes ${JSON.stringify(want)}`,
    );
  }

  const table = codesTableRows(html);
  if (table.error) errors.push(table.error);
  const rendered = table.rows || [];
  if (rendered.length !== want.length) {
    errors.push(`codes table has ${rendered.length} rows, payload has ${want.length}`);
  }

  const byCode = new Map(working.map((r) => [r.string, r]));
  for (const row of rendered) {
    const src = byCode.get(row.string);
    if (!src) {
      errors.push(`code ${row.string}: rendered but absent from payload`);
      continue;
    }
    const wantStatus = codeDisplayStatus(src);
    const got = row.status.toLowerCase();
    if (wantStatus === "active" && !/^active\b/i.test(row.status)) {
      errors.push(`code ${row.string}: status "${row.status}" must read Active`);
    }
    if (wantStatus === "reported" && !/reported/i.test(row.status)) {
      errors.push(`code ${row.string}: status "${row.status}" must read Reported`);
    }
    if (norm(row.reward) !== norm(src.reward)) {
      errors.push(`code ${row.string}: reward "${row.reward}" != payload "${src.reward}"`);
    }
    if (AGGREGATOR_HOST_RE.test(row.reward + row.status)) {
      errors.push(`code ${row.string}: body must not name an aggregator host`);
    }
  }

  const prose = norm(text(parse(html)));
  if (OFFICIAL_PROVENANCE_RE.test(prose)) {
    errors.push("codes page must never claim official provenance for community strings");
  }
  if (/listing_description_contains_code_strings:\s*true/i.test(prose)) {
    errors.push("codes page contradicts the frozen official_listing record");
  }
  for (const r of working) {
    if (codeDisplayStatus(r) === "reported" && r.verify_in_game && !prose.includes(norm(r.verify_in_game))) {
      errors.push(`code ${r.string}: reported row must show its verify-in-game line`);
    }
  }
  if (!/community|reported|cross-checked|verify in-game/i.test(prose)) {
    errors.push("codes page must state community-reported tier once");
  }

  return { errors, working, rendered, codeCells: cellSet };
}

export function auditCodesExport(outDir, cwd = process.cwd()) {
  const payload = loadCodes(cwd);
  const path = [join(outDir, "codes.html"), join(outDir, "codes", "index.html")].find(existsSync);
  if (!path) return { errors: ["missing built HTML for /codes"] };
  const html = readFileSync(path, "utf8");
  return auditBuiltCodesPage(html, payload);
}