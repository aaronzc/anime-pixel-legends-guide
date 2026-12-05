import type { NextConfig } from "next";
import { SITE_FALLBACK_ORIGIN } from "./src/lib/site";

/** Canonical origin for sitemap/robots/metadata — never localhost. */
const FALLBACK = SITE_FALLBACK_ORIGIN;
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") || FALLBACK;

const nextConfig: NextConfig = {
  output: "export",
  // Two root layouts (one per locale group) mean the shared 404 needs its own
  // full document, otherwise the export ships a 404 with no icons or head.
  experimental: { globalNotFound: true },
  images: {
    unoptimized: true,
  },
  trailingSlash: false,
  env: {
    NEXT_PUBLIC_SITE_URL: /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:|\/|$)/i.test(
      siteUrl,
    )
      ? FALLBACK
      : /\.local(\/|$|:)/i.test(siteUrl)
        ? FALLBACK
        : siteUrl,
  },
};

export default nextConfig;
