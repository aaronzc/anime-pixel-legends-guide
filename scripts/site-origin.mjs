/**
 * One origin, one definition.
 *
 * The production origin lives in `SITE_FALLBACK_ORIGIN` in src/lib/site.ts.
 * Every build script that needs an absolute URL imports this helper instead of
 * restating a literal, so robots.txt, llms.txt and the locale/smoke audits can
 * never drift from the origin Next bakes into canonicals.
 *
 * NEXT_PUBLIC_SITE_URL is honoured exactly the way src/lib/site.ts honours it:
 * a deployment input that overrides the literal, never a second definition.
 * Localhost / .local values fall back to the literal.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function siteTsOrigin(cwd = process.cwd()) {
  const file = join(cwd, "src/lib/site.ts");
  const src = readFileSync(file, "utf8");
  const match = src.match(/SITE_FALLBACK_ORIGIN\s*=\s*"([^"]+)"/);
  if (!match) {
    throw new Error(
      `${file}: SITE_FALLBACK_ORIGIN literal not found — it is the single origin definition`,
    );
  }
  return match[1].replace(/\/$/, "");
}

export function siteOrigin(cwd = process.cwd()) {
  const fallback = siteTsOrigin(cwd);
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/$/, "");
  if (!raw) return fallback;
  if (/^(https?:\/\/)?(localhost|127\.0\.0\.1)(:|\/|$)/i.test(raw)) return fallback;
  if (/\.local(:|\/|$)/i.test(raw)) return fallback;
  return raw;
}