/**
 * Shared lastmod calendar helpers for generator + sitemap serializer.
 * Significant dates come from reviewed records — never checked_at, never parent HEAD.
 */

/** Valid past calendar YYYY-MM-DD; future/invalid → null. Never clamp. */
// lastmod dates are CST calendar dates; the Pages builder runs in UTC, so
// a UTC "today" between 00:00 and 08:00 CST treats the day's edits as future
// and drops them. Shift before slicing.
export function cstToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

export function trustworthyDate(stamp, today = cstToday()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(stamp || ""))) return null;
  const [y, m, d] = String(stamp).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  if (stamp > today) return null;
  return stamp;
}

/**
 * Merge a declared significant-change record with a preserved prior record.
 * Either may be omitted; never invent a date.
 */
export function resolveLastmod(declared, preserved, today = cstToday()) {
  const dec = trustworthyDate(declared, today);
  const prev = trustworthyDate(preserved, today);
  if (dec && prev) return dec > prev ? dec : prev;
  return dec || prev || null;
}

/**
 * Build the public URL→date map the sitemap emits (null = omit lastModified).
 * @returns {Record<string, string | null>}
 */
export function serializeSitemapDates({
  routes,
  manifestRoutes = {},
  declaredByPath = {},
  origin,
  today = cstToday(),
}) {
  /** @type {Record<string, string | null>} */
  const out = {};
  for (const route of routes) {
    const path = typeof route === "string" ? route : route.path;
    const declared = declaredByPath[path] ?? route.lastmod ?? null;
    const fromManifest = manifestRoutes[path] ?? null;
    const value = resolveLastmod(declared, fromManifest, today);
    const url = path === "/" ? `${origin}/` : `${origin}${path}`;
    out[url] = value;
  }
  return out;
}
