/** Single route table — header, footer, sitemap and llms all derive from this. */

export type NavKind = "primary" | "more" | "footer" | false;

export type SiteRoute = {
  path: string;
  label: string;
  nav: NavKind;
  priority: number;
  /** Proven URL publication/significant-modification date; never a fact-check date. */
  lastmod: string | null;
};

/**
 * Header shows every nav:"primary" entry. MORE is empty — nothing overflows
 * the nine-link budget, so the More menu must not render.
 *
 * ORDER IS AN ACCEPTANCE RULE. Home is first and unique, then the three
 * evidenced wedge URLs continuously in priority order
 * (/codes, /wiki, /game-passes), then ordinary tasks
 * (/heroes, /modes, /pets, /guilds). docs/site-build-spec.md §4.
 */
export const ROUTES: readonly SiteRoute[] = [
  { path: "/", label: "Home", nav: "primary", priority: 1.0, lastmod: "2026-12-07" },
  { path: "/codes", label: "Codes", nav: "primary", priority: 0.98, lastmod: "2026-12-07" },
  { path: "/wiki", label: "Wiki", nav: "primary", priority: 0.97, lastmod: "2026-12-07" },
  { path: "/game-passes", label: "Game Passes", nav: "primary", priority: 0.96, lastmod: "2026-12-07" },
  { path: "/heroes", label: "Heroes", nav: "primary", priority: 0.92, lastmod: "2026-12-07" },
  { path: "/modes", label: "Modes", nav: "primary", priority: 0.9, lastmod: "2026-12-07" },
  { path: "/pets", label: "Pets", nav: "primary", priority: 0.88, lastmod: "2026-12-07" },
  { path: "/guilds", label: "Guilds", nav: "primary", priority: 0.86, lastmod: "2026-12-07" },
  { path: "/about", label: "About", nav: "footer", priority: 0.3, lastmod: "2026-12-07" },
  { path: "/privacy", label: "Privacy", nav: "footer", priority: 0.3, lastmod: "2026-12-07" },
  { path: "/contact", label: "Contact", nav: "footer", priority: 0.3, lastmod: "2026-12-07" },
] as const;

/** Declared wedges after Home — continuous primary prefix. */
export const WEDGE_HREFS = ["/codes", "/wiki", "/game-passes"] as const;

/** Primary nav order matches the ROUTES declaration among nav:"primary". */
export const PRIMARY_NAV = ROUTES.filter((r) => r.nav === "primary");

/** Overflow topics — empty on this site; the More menu must not render. */
export const MORE_NAV = ROUTES.filter((r) => r.nav === "more");

/** More links in the footer — About, Privacy and Contact. */
export const FOOTER_NAV = ROUTES.filter((r) => r.nav === "footer");

/** Overview page route — must link every other task page (game-site-ia §0a). */
export const OVERVIEW_PATH = "/wiki";

/** Task pages the overview links into. */
export const TASK_PATHS = [
  "/codes",
  "/game-passes",
  "/heroes",
  "/modes",
  "/pets",
  "/guilds",
] as const;

export const SITEMAP_PATHS = ROUTES.map((r) => r.path);
