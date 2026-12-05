import type { MetadataRoute } from "next";
import { NON_DEFAULT_LOCALES, type Locale } from "@/lib/i18n/config";
import {
  absoluteLocaleUrl,
  hreflangLanguages,
  normalizePath,
} from "@/lib/i18n/paths";
import { ROUTES } from "@/lib/routes";
import { absoluteUrl, getSiteUrl, SITEMAP_LAST_MODIFIED } from "@/lib/site";
import sitemapLastmod from "@/generated/sitemap-lastmod.json";
import { serializeSitemapDates } from "@/lib/sitemap-dates.mjs";

export const dynamic = "force-static";

function todayStamp(): string {
  // CST calendar: the Pages builder runs in UTC and 00:00-08:00 CST edits
  // must not be classified as future-dated.
  return process.env.SITEMAP_TODAY || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/**
 * Complete URL → YYYY-MM-DD | null map the public sitemap emits.
 * Shared with offline lastmod regressions — not a stand-in serializer.
 */
export function buildSitemapDateMap(
  today = todayStamp(),
): Record<string, string | null> {
  const manifest = (sitemapLastmod.routes || {}) as Record<string, string>;
  return serializeSitemapDates({
    routes: ROUTES,
    manifestRoutes: manifest,
    declaredByPath: SITEMAP_LAST_MODIFIED,
    origin: getSiteUrl(),
    today,
  }) as Record<string, string | null>;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const dates = buildSitemapDateMap();
  const origin = getSiteUrl();
  const entries: MetadataRoute.Sitemap = [];
  const multilingual = NON_DEFAULT_LOCALES.length > 0;

  for (const route of ROUTES) {
    const base = normalizePath(route.path);
    const url = absoluteUrl(base);
    const value = dates[url];
    const english: (typeof entries)[number] = {
      url,
      ...(value ? { lastModified: new Date(`${value}T00:00:00.000Z`) } : {}),
      changeFrequency: "weekly" as const,
      priority: route.priority,
    };
    if (multilingual) {
      english.alternates = { languages: hreflangLanguages(origin, base) };
    }
    entries.push(english);

    for (const locale of NON_DEFAULT_LOCALES) {
      entries.push({
        url: absoluteLocaleUrl(origin, locale as Locale, base),
        alternates: { languages: hreflangLanguages(origin, base) },
        lastModified: new Date(`${SITEMAP_LAST_MODIFIED[base] ?? todayStamp()}T00:00:00.000Z`),
        changeFrequency: "weekly" as const,
        priority: route.priority,
      });
    }
  }

  return entries;
}
