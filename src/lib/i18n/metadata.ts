import type { Metadata } from "next";
import { LOCALE_CONFIG, LOCALES, type Locale } from "@/lib/i18n/config";
import { buildVars } from "@/lib/i18n/content";
import { fillVars, getMessages } from "@/lib/i18n/messages";
import { absoluteLocaleUrl, hreflangLanguages } from "@/lib/i18n/paths";
import { getSiteUrl, SITE_NAME } from "@/lib/site";
import { socialImageFor } from "@/lib/seo";

/** Page metadata from the locale dictionary + reciprocal hreflang cluster. */
export function localePageMetadata(locale: Locale, basePath: string): Metadata {
  const dict = getMessages(locale);
  const page = dict.pages[basePath];
  if (!page) throw new Error(`Missing page copy for ${locale} ${basePath}`);
  const vars = buildVars(dict);
  const title = fillVars(page.meta.title, vars);
  const description = fillVars(page.meta.description, vars);
  const origin = getSiteUrl();
  const canonical = absoluteLocaleUrl(origin, locale, basePath);
  const cfg = LOCALE_CONFIG[locale];
  const ogImage = socialImageFor(basePath);

  return {
    title: { absolute: title },
    description,
    // A one-locale site has no cluster: hreflang starts with the second locale.
    alternates:
      LOCALES.length > 1
        ? { canonical, languages: hreflangLanguages(origin, basePath) }
        : { canonical },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: SITE_NAME,
      type: "website",
      locale: cfg.ogLocale,
      ...(LOCALES.length > 1
        ? {
            alternateLocale: LOCALES.filter((code): boolean => code !== locale).map(
              (code) => LOCALE_CONFIG[code].ogLocale,
            ),
          }
        : {}),
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage.url],
    },
  };
}
