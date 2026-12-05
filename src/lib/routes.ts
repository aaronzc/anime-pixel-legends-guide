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
 * (/codes, /game-passes, /badges), then ordinary tasks
 * (/how-to-play, /animals, /zones, /instruments). docs/site-build-spec.md §4.
 */
export const ROUTES: readonly SiteRoute[] = [
  { path: "/", label: "Home", nav: "primary", priority: 1.0, lastmod: "2026-12-05" },
  { path: "/codes", label: "Codes", nav: "primary", priority: 0.98, lastmod: "2026-12-05" },
  { path: "/game-passes", label: "Game Passes", nav: "primary", priority: 0.96, lastmod: "2026-12-05" },
  { path: "/badges", label: "Badges", nav: "primary", priority: 0.94, lastmod: "2026-12-05" },
  { path: "/how-to-play", label: "How to Play", nav: "primary", priority: 0.92, lastmod: "2026-12-05" },
  { path: "/animals", label: "Animals", nav: "primary", priority: 0.9, lastmod: "2026-12-05" },
  { path: "/zones", label: "Zones", nav: "primary", priority: 0.88, lastmod: "2026-12-05" },
  { path: "/instruments", label: "Instruments", nav: "primary", priority: 0.86, lastmod: "2026-12-05" },
  { path: "/about", label: "About", nav: "footer", priority: 0.3, lastmod: "2026-12-05" },
  { path: "/privacy", label: "Privacy", nav: "footer", priority: 0.3, lastmod: "2026-12-05" },
  { path: "/contact", label: "Contact", nav: "footer", priority: 0.3, lastmod: "2026-12-05" },
] as const;

/** Declared wedges after Home — continuous primary prefix. */
export const WEDGE_HREFS = ["/codes", "/game-passes", "/badges"] as const;

/** Primary nav order matches the ROUTES declaration among nav:"primary". */
export const PRIMARY_NAV = ROUTES.filter((r) => r.nav === "primary");

/** Overflow topics — empty on this site; the More menu must not render. */
export const MORE_NAV = ROUTES.filter((r) => r.nav === "more");

/** More links in the footer — About, Privacy and Contact. */
export const FOOTER_NAV = ROUTES.filter((r) => r.nav === "footer");

/** Overview page route — must link every other task page (game-site-ia §0a). */
export const OVERVIEW_PATH = "/how-to-play";

/** Task pages the overview links into. */
export const TASK_PATHS = [
  "/codes",
  "/game-passes",
  "/badges",
  "/animals",
  "/zones",
  "/instruments",
] as const;

export const SITEMAP_PATHS = ROUTES.map((r) => r.path);
