import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { LOCALE_CONFIG, type Locale } from "@/lib/i18n/config";
import en from "@/lib/i18n/messages/en.json";
import {
  absoluteUrl,
  ADSENSE_PUBLISHER_ID,
  getSiteUrl,
  ICON_VERSION,
  SITE_NAME,
} from "@/lib/site";
import { OG_IMAGE_HEIGHT, OG_IMAGE_PATH, OG_IMAGE_WIDTH } from "@/lib/seo";

export const rootDocumentMetadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: en.common.defaultTitle,
    template: "%s",
  },
  description: en.common.defaultDescription,
  icons: {
    icon: [
      { url: `/favicon.ico?v=${ICON_VERSION}`, sizes: "16x16 32x32 48x48" },
      { url: `/favicon.svg?v=${ICON_VERSION}`, type: "image/svg+xml" },
      { url: `/icon-96.png?v=${ICON_VERSION}`, sizes: "96x96", type: "image/png" },
      { url: `/icon-192.png?v=${ICON_VERSION}`, sizes: "192x192", type: "image/png" },
    ],
    apple: [
      {
        url: `/apple-touch-icon.png?v=${ICON_VERSION}`,
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  openGraph: {
    siteName: SITE_NAME,
    images: [
      {
        url: absoluteUrl(OG_IMAGE_PATH),
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
        alt: SITE_NAME,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: [absoluteUrl(OG_IMAGE_PATH)],
  },
  other: {
    "google-adsense-account": ADSENSE_PUBLISHER_ID,
  },
};

/**
 * The document shell for a route group. `(english)` and `(localized)` are two
 * top-level groups with their own root layout, because <html lang> has to be
 * rendered per locale — a single shared root layout cannot know it.
 */
export function RootDocument({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const cfg = LOCALE_CONFIG[locale];
  return (
    <html lang={cfg.htmlLang}>
      {/* eslint-disable-next-line @next/next/no-head-element -- AdSense ownership asset requires a real <head>. */}
      <head>
        <meta name="google-adsense-account" content={ADSENSE_PUBLISHER_ID} />
        <script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_PUBLISHER_ID}`}
          crossOrigin="anonymous"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              "@id": `${getSiteUrl()}/#website`,
              url: getSiteUrl(),
              name: SITE_NAME,
              inLanguage: cfg.htmlLang,
            }),
          }}
        />
        {/*
          Cloudflare Web Analytics. Fresh zones do not receive the beacon by
          auto-inject (measured on jupiterincident2011.wiki/voxelwars.top,
          2026-11-30: auto_install true, ruleset enabled, zero tags served),
          so the JS-snippet installation mode is used. The token is per-site
          and comes from the deployment environment, never a shared template.
        */}
        {process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN ? (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={`{"token": "${process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN}"}`}
          />
        ) : null}
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
