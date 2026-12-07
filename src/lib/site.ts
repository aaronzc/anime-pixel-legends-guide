/** Site-wide constants. Source: docs/site-build-spec.md */

export const SITE_NAME = "Anime Pixel Legends Guide";
/** Mark-derived cache version (sha256[:8] of public/mark.png). Bump only with the mark. */
export const ICON_VERSION = "v-bca760eb";
/** Pages origin until a purchased domain is attached. */
export const SITE_FALLBACK_ORIGIN = "https://anime-pixel-legends-guide-8du.pages.dev";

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
  name: "Anime Pixel Legends",
  placeId: "127888232241302",
  universeId: "10774764208",
  groupId: "52278791",
  creator: "FairsGames",
  created: "2026-11-05",
  officialPlayUrl:
    "https://www.roblox.com/games/127888232241302/Anime-Pixel-Legends",
  officialGroupUrl: "https://www.roblox.com/groups/52278791",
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
  "/": "2026-12-07",
  "/codes": "2026-12-07",
  "/wiki": "2026-12-07",
  "/game-passes": "2026-12-07",
  "/heroes": "2026-12-07",
  "/modes": "2026-12-07",
  "/pets": "2026-12-07",
  "/guilds": "2026-12-07",
  "/about": "2026-12-07",
  "/privacy": "2026-12-07",
  "/contact": "2026-12-07",
};
