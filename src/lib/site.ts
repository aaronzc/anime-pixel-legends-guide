/** Site-wide constants. Source: docs/site-build-spec.md */

export const SITE_NAME = "Wake Up An Animal Guide";
/** Mark-derived cache version (sha256[:8] of public/mark.png). Bump only with the mark. */
export const ICON_VERSION = "v-b3eb80f5";
/** Pages origin until a purchased domain is attached. */
export const SITE_FALLBACK_ORIGIN = "https://wake-up-an-animal-guide-161.pages.dev";

/**
 * AdSense ownership account. The ads.txt record and the ownership meta/loader
 * use the same publisher; no ad units are placed and auto ads stay off.
 */
export const ADSENSE_PUBLISHER_ID = "ca-pub-1751212163990879";

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || SITE_FALLBACK_ORIGIN;
  const cleaned = raw.replace(/\/$/, "");
  if (/^(https?:\/\/)?(localhost|127\.0\.0\.1)(:|\/|$)/i.test(cleaned)) {
    return SITE_FALLBACK_ORIGIN;
  }
  if (/\.local(\/|$|:)/i.test(cleaned)) {
    return SITE_FALLBACK_ORIGIN;
  }
  return cleaned;
}

export function absoluteUrl(path = "/"): string {
  const base = getSiteUrl();
  if (path === "/" || path === "") return `${base}/`;
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${base}${clean.replace(/\/$/, "")}`;
}

export const PRIMARY_GAME = {
  name: "Wake Up An Animal",
  placeId: "122281262593872",
  universeId: "10775965400",
  groupId: "159493385",
  creator: "FixEyeGames",
  created: "2026-11-11",
  officialPlayUrl:
    "https://www.roblox.com/games/122281262593872/Wake-Up-An-Animal",
  officialGroupUrl: "https://www.roblox.com/groups/159493385",
} as const;

export {
  ROUTES,
  PRIMARY_NAV,
  MORE_NAV,
  FOOTER_NAV,
  SITEMAP_PATHS,
  WEDGE_HREFS,
  OVERVIEW_PATH,
  TASK_PATHS,
  type SiteRoute,
  type NavKind,
} from "./routes";

/**
 * Declared fact-check dates for scripts/gen-sitemap-lastmod.mjs.
 * Keep in sync with `lastmod` on the matching rows in routes.ts.
 */
export const SITEMAP_LAST_MODIFIED: Partial<Record<string, string>> = {
  "/": "2026-12-05",
  "/codes": "2026-12-05",
  "/game-passes": "2026-12-05",
  "/badges": "2026-12-05",
  "/how-to-play": "2026-12-05",
  "/animals": "2026-12-05",
  "/zones": "2026-12-05",
  "/instruments": "2026-12-05",
  "/about": "2026-12-05",
  "/privacy": "2026-12-05",
  "/contact": "2026-12-05",
};
