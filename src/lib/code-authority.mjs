/**
 * Single code-publication authority (Node + renderer).
 * Port of site-portfolio-maintenance/scripts/code_authority.py — do not fork.
 */
export const T0 = "T0";
export const T1 = "T1";
export const T2 = "T2";
export const T3 = "T3";
export const UNKNOWN = "unknown";

const COMMON_SECOND_LEVEL = new Set([
  "co.uk",
  "org.uk",
  "com.au",
  "co.jp",
  "co.in",
  "com.br",
  "com.cn",
  "co.nz",
]);

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase().split(":")[0];
  } catch {
    return "";
  }
}

export function publisherKey(url) {
  const host = hostOf(url).replace(/^www\./, "");
  if (!host) return url;
  const parts = host.split(".");
  const suffix = parts.slice(-2).join(".");
  return COMMON_SECOND_LEVEL.has(suffix)
    ? parts.slice(-3).join(".")
    : parts.slice(-2).join(".");
}

export function validCodeIdentity(value) {
  if (typeof value !== "string") return false;
  // Inner single spaces are allowed: the reported row 'UPDATE 1' is a literal string.
  if (!/^[^\s<>\x00-\x1f](?:[^<>\x00-\x1f]{0,126}[^\s<>\x00-\x1f])?$/.test(value)) return false;
  return /[0-9A-Za-z]/.test(value);
}

function calendarValid(year, month, day) {
  if (![year, month, day].every(Number.isInteger) || year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function monthNumber(value) {
  const s = String(value).toLowerCase();
  return MONTHS.findIndex(m => m.toLowerCase() === s || m.slice(0, 3).toLowerCase() === s) + 1;
}

function checkDateParts(value) {
  if (!value || typeof value !== "string") return null;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})(.*)$/) || value.match(/^(\d{4})(\d{2})(\d{2})(.*)$/);
  if (iso) {
    const [year, month, day] = iso.slice(1, 4).map(Number);
    if (!calendarValid(year, month, day)) return null;
    const tail = iso[4];
    if (!tail) return { year, month, day, hasClock: false, timezoneKnown: false };
    const clock = tail.match(/^[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?(Z|[+-]\d{2}(?::?\d{2})?)?$/);
    if (!clock || Number(clock[1]) > 23 || Number(clock[2]) > 59 || Number(clock[3] || 0) > 59) return null;
    if (clock[5] && clock[5] !== "Z") {
      const offset = clock[5].slice(1).replace(":", "");
      if (Number(offset.slice(0, 2)) > 23 || Number(offset.slice(2) || 0) > 59) return null;
    }
    return { year, month, day, hasClock: true, timezoneKnown: Boolean(clock[5]) };
  }
  // Same US slash / English long-form formats as canonical valid_check_date.
  let match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  let year, month, day;
  if (match) {
    [month, day, year] = match.slice(1).map(Number);
  } else if ((match = value.match(/^(\d{1,2}) ([A-Za-z]+) (\d{4})$/))) {
    day = Number(match[1]); month = monthNumber(match[2]); year = Number(match[3]);
  } else if ((match = value.match(/^([A-Za-z]+) (\d{1,2}),? (\d{4})$/))) {
    month = monthNumber(match[1]); day = Number(match[2]); year = Number(match[3]);
  } else return null;
  return calendarValid(year, month, day) ? { year, month, day, hasClock: false, timezoneKnown: false } : null;
}

export function validCheckDate(value) {
  return checkDateParts(value) !== null;
}

/** One deterministic calendar/clock projection for renderer and source audit. */
export function formatScopedCheckStamp(iso, locale = "en-GB") {
  const parsed = checkDateParts(iso);
  if (!parsed) return String(iso ?? "");
  if (parsed.hasClock && !parsed.timezoneKnown) return iso;
  const d = parsed.hasClock ? new Date(iso) : new Date(0);
  if (!parsed.hasClock) d.setUTCFullYear(parsed.year, parsed.month - 1, parsed.day);
  if (Number.isNaN(d.getTime())) return iso;
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC", calendar: "gregory", numberingSystem: "latn",
    day: "numeric", month: "long", year: "numeric",
    ...(parsed.hasClock ? { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" } : {}),
  }).formatToParts(d);
  const get = t => parts.find(p => p.type === t)?.value ?? "";
  const date = `${get("day")} ${get("month")} ${get("year")}`;
  return parsed.hasClock ? `${date} ${get("hour")}:${get("minute")}:${get("second")} UTC` : `${date} UTC`;
}

export function normalizedStatus(status) {
  const value = String(status || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (
    [
      "active",
      "working",
      "valid",
      "confirmed",
      "redeemed",
      "tested working",
      "reported working",
    ].includes(value)
  ) {
    return "working";
  }
  if (
    [
      "expired",
      "inactive",
      "invalid",
      "not working",
      "doesn't work",
      "doesn’t work",
    ].includes(value)
  ) {
    return "expired";
  }
  if (
    [
      "check",
      "pending",
      "awaiting check",
      "awaiting verification",
      "unconfirmed",
      "disputed",
    ].includes(value)
  ) {
    return "check";
  }
  return "unknown";
}

/** Qualify one literal claim. Status/signals only — never prose. */
export function qualifyClaim(claim) {
  const tier = String(claim?.source_tier || UNKNOWN).toUpperCase();
  let status = "unknown";
  const signals = new Set(
    [claim?.status, claim?.row_status, ...(claim?.status_signals || [])]
      .map((s) => normalizedStatus(s))
      .filter((s) => s !== "unknown"),
  );
  // A copied alias must not override the exact source row's newer status.
  if (signals.size > 1) status = "conflict";
  else if (signals.size === 1) status = [...signals][0];

  let qualified = true;
  let reason = "explicit working status on this code row";
  if (!validCodeIdentity(claim?.code) || claim?.identity_valid === false) {
    qualified = false;
    reason = "missing or malformed literal code identity";
  } else if (claim?.is_mirror || claim?.kind === "mirror") {
    qualified = false;
    reason = "credited mirror is not independent evidence";
  } else if (![T0, T1, T2].includes(tier)) {
    qualified = false;
    reason =
      "T3/unknown publisher never counts as qualifying evidence — record as an unconfirmed lead";
  } else if (status !== "working") {
    qualified = false;
    reason = `this code's status is ${claim?.status ?? claim?.row_status ?? "unknown"} (${status}), not working`;
  } else if (tier === T1 && !validCheckDate(claim?.publisher_checked_at)) {
    qualified = false;
    reason = "T1 working row lacks a valid scoped publisher check date";
  }
  return {
    qualified,
    reason,
    source_tier: tier,
    normalized_status: status,
    publisher_checked_at: claim?.publisher_checked_at ?? null,
  };
}

function tierRule(qualifiedByPublisher) {
  const counts = {};
  const seen = new Set();
  for (const [src, tier] of Object.entries(qualifiedByPublisher)) {
    const key = publisherKey(src);
    if (seen.has(key)) continue;
    seen.add(key);
    (counts[tier] ||= []).push(src);
  }
  const t0 = counts[T0] || [];
  const t1 = counts[T1] || [];
  const t2 = counts[T2] || [];
  const t3 = counts[T3] || [];
  if (t0.length) {
    return {
      publishable: true,
      rule_id: "t0_confirmed",
      rule: "T0 official source confirms the code — it IS the source",
      strongest: T0,
      tiers: counts,
    };
  }
  if (t1.length) {
    return {
      publishable: true,
      rule_id: "t1_dated_working",
      rule: "a T1 established aggregator reports it as working with a check date",
      strongest: T1,
      tiers: counts,
    };
  }
  if (t2.length >= 2) {
    return {
      publishable: true,
      rule_id: "two_independent_t2_working",
      rule: "two independent T2 niche trackers agree",
      strongest: T2,
      tiers: counts,
    };
  }
  if (t2.length === 1 && t3.length) {
    return {
      publishable: false,
      rule_id: "t2_plus_t3_insufficient",
      rule: "one T2 tracker plus a T3 source — a T3 source can never be one of the two",
      strongest: T2,
      tiers: counts,
    };
  }
  if (t3.length && !t2.length) {
    return {
      publishable: false,
      rule_id: "t3_only",
      rule: "T3-only claim — record as an unconfirmed lead",
      strongest: T3,
      tiers: counts,
    };
  }
  if (t2.length === 1) {
    return {
      publishable: false,
      rule_id: "single_t2",
      rule: "one T2 tracker alone — a lead, not a fact; a second independent source is needed",
      strongest: T2,
      tiers: counts,
    };
  }
  return {
    publishable: false,
    rule_id: "no_qualified_claim",
    rule: "no source carries qualifying working evidence for this code",
    strongest: UNKNOWN,
    tiers: counts,
  };
}

/**
 * Per-code working verdict. `claims` must be literal row claims.
 * claim.code must equal the target code exactly (no trim/re-case).
 */
export function decidePublication({ claims = [], code = null } = {}) {
  const codes = new Set(claims.map((r) => r?.code).filter((c) => c != null));
  let target = code;
  if (target == null && codes.size === 1) target = [...codes][0];
  const rows = claims.filter((r) => target != null && r?.code === target);
  const qualifications = rows.map((r) => ({
    source_url: r?.source_url,
    ...qualifyClaim(r),
  }));
  const qualified = {};
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const q = qualifications[i];
    if (q.qualified && r?.source_url) {
      qualified[r.source_url] = String(r.source_tier || UNKNOWN).toUpperCase();
    }
  }
  const relevantStates = new Set();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const q = qualifications[i];
    const tier = String(r?.source_tier || "").toUpperCase();
    if (![T0, T1, T2].includes(tier) || r?.is_mirror || r?.kind === "mirror") {
      continue;
    }
    relevantStates.add(q.normalized_status);
  }
  const conflict =
    relevantStates.has("conflict") ||
    (relevantStates.has("working") &&
      (relevantStates.has("expired") || relevantStates.has("check")));

  const verdict = tierRule(qualified);
  const allTiers = {};
  for (const r of rows) {
    const source = r?.source_url;
    const tier = String(r?.source_tier || UNKNOWN).toUpperCase();
    const group = (allTiers[tier] ||= []);
    if (source && !group.includes(source)) group.push(source);
  }
  verdict.qualified_tiers = verdict.tiers;
  verdict.tiers = allTiers;
  verdict.strongest = [T0, T1, T2, T3].find((t) => allTiers[t]?.length) || UNKNOWN;

  if (conflict) {
    verdict.publishable = false;
    verdict.rule_id = "status_conflict";
    verdict.rule =
      "conflicting working/Check/Expired statuses for this exact code; resolve before working publication";
  } else if (!Object.keys(qualified).length) {
    const reasons = [...new Set(qualifications.map((q) => q.reason))];
    verdict.publishable = false;
    verdict.rule_id = "no_qualified_working_row";
    verdict.rule =
      "not publishable as working: " +
      (reasons.join("; ") || "no literal row evidence for this code");
  }

  verdict.code = target;
  verdict.evidence_mode = "row_qualified";
  verdict.qualifications = qualifications;
  verdict.qualified_sources = Object.keys(qualified);
  verdict.status_conflict = conflict;
  verdict.rule_version = "row-authority-v2";
  return verdict;
}

/** First selected qualifying claim for display (T0 > T1 > T2). */
export function selectQualifyingClaim(row) {
  const code = row?.code;
  if (!validCodeIdentity(code)) return null;
  const claims = (row?.claims || []).filter((c) => c?.code === code);
  const verdict = decidePublication({ claims, code });
  if (!verdict.publishable) return null;
  const qualifiedUrls = new Set(verdict.qualified_sources);
  const order = [T0, T1, T2];
  for (const tier of order) {
    const hit = claims.find(
      (c) =>
        qualifiedUrls.has(c.source_url) &&
        String(c.source_tier).toUpperCase() === tier &&
        qualifyClaim(c).qualified,
    );
    if (hit) return hit;
  }
  return claims.find((c) => qualifiedUrls.has(c.source_url)) || null;
}

export function rowIsPublishable(row) {
  const code = row?.code;
  if (!validCodeIdentity(code)) return false;
  const claims = (row?.claims || []).filter((c) => c?.code === code);
  return decidePublication({ claims, code }).publishable === true;
}

export function workingRowsFromPayload(payload) {
  return (payload?.data || []).filter(rowIsPublishable);
}
