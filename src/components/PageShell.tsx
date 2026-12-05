import type { ReactNode } from "react";
import { webPageJsonLd } from "@/lib/seo";
import { JsonLd } from "./JsonLd";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { getMessages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/config";
import { absoluteLocaleUrl } from "@/lib/i18n/paths";
import { getSiteUrl } from "@/lib/site";

/**
 * Page chrome + the page's own structured data.
 *
 * `basePath` is the task; the rendered URL is its locale-prefixed form, and it
 * drives the WebPage entity that carries `primaryImageOfPage` - the image
 * Google needs before it can place a thumbnail beside a search result.
 */
export function PageShell({
  locale,
  basePath,
  title,
  description,
  children,
}: {
  locale: Locale;
  basePath: string;
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  const dict = getMessages(locale);
  return (
    <>
      {title && description ? (
        <JsonLd
          data={webPageJsonLd({
            title,
            description,
            basePath,
            url: absoluteLocaleUrl(getSiteUrl(), locale, basePath),
            locale,
          })}
        />
      ) : null}
      <SiteHeader
        locale={locale}
        labels={dict.nav}
        navLabel={dict.common.primaryNavLabel}
        languageLabel={dict.common.languageSwitcherAria}
        currentPath={basePath}
        shortName={dict.common.siteShort}
      />
      <main className="mx-auto min-h-[70vh] max-w-6xl px-4 md:px-6">
        {children}
      </main>
      <SiteFooter locale={locale} dict={dict} currentPath={basePath} />
    </>
  );
}
