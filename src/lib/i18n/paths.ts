import {
  BASE_PATHS,
  DEFAULT_LOCALE,
  LOCALE_CONFIG,
  type Locale,
  isLocale,
  isNonDefaultLocale,
} from "@/lib/i18n/config";

/**
 * Normalize for comparisons. This site publishes paths WITHOUT a trailing
 * slash (`trailingSlash: false`; `/codes/` answers 308 → `/codes`), so the
 * public shape is `/codes`. One normalizer for sitemap, canonical and
 * hreflang keeps them from disagreeing about `/codes` vs `/codes/`.
 */
export function normalizePath(path: string): string {
  if (!path || path === "/") return "/";
  const withLeading = path.startsWith("/") ? path : `/${path}`;
  return withLeading.replace(/\/+$/, "") || "/";
}

/** Locale-aware href for a base task. English has no prefix. */
export function localePath(locale: Locale, basePath: string): string {
  const base = normalizePath(basePath === "" ? "/" : basePath);
  if (locale === DEFAULT_LOCALE) return base;
  if (base === "/") return `/${locale}`;
  return `/${locale}${base}`;
}

export function absoluteLocaleUrl(
  origin: string,
  locale: Locale,
  basePath: string,
): string {
  const path = localePath(locale, basePath);
  const root = origin.replace(/\/$/, "");
  return path === "/" ? `${root}/` : `${root}${path}`;
}

/** hreflang cluster for one task: every served locale plus x-default → English. */
export function hreflangLanguages(
  origin: string,
  basePath: string,
): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const code of Object.keys(LOCALE_CONFIG) as Locale[]) {
    const cfg = LOCALE_CONFIG[code];
    languages[cfg.hreflang] = absoluteLocaleUrl(origin, code, basePath);
  }
  languages["x-default"] = absoluteLocaleUrl(origin, DEFAULT_LOCALE, basePath);
  return languages;
}

export function basePathToSlug(basePath: string): string[] {
  const bare = normalizePath(basePath);
  if (bare === "/") return [];
  return bare.replace(/^\//, "").split("/");
}

export function slugToBasePath(slug: string[] | undefined): string | null {
  if (!slug || slug.length === 0) return "/";
  const candidate = normalizePath(`/${slug.join("/")}`);
  const match = BASE_PATHS.find((base) => normalizePath(base) === candidate);
  return match ?? null;
}

export type ParsedLocalePath = { locale: Locale; basePath: string };

/** Parse a public pathname into locale + base task. */
export function parseLocalePath(pathname: string): ParsedLocalePath | null {
  const bare = normalizePath(pathname);
  if (bare === "/") return { locale: DEFAULT_LOCALE, basePath: "/" };
  const segments = bare.split("/").filter(Boolean);
  if (segments.length === 0) return { locale: DEFAULT_LOCALE, basePath: "/" };

  if (isNonDefaultLocale(segments[0])) {
    const locale = segments[0];
    const rest = segments.slice(1);
    const key = rest.length === 0 ? "/" : normalizePath(`/${rest.join("/")}`);
    const match = BASE_PATHS.find((base) => normalizePath(base) === key);
    return match ? { locale, basePath: match } : null;
  }

  if (isLocale(segments[0])) return null;
  const match = BASE_PATHS.find((base) => normalizePath(base) === bare);
  return match ? { locale: DEFAULT_LOCALE, basePath: match } : null;
}
