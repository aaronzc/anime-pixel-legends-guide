import en from "./i18n/messages/en.json";
import { absoluteUrl, getSiteUrl, PRIMARY_GAME, SITE_NAME } from "./site";

type MediaRef = { path: string; width: number; height: number; alt: string };

/** Social-card fallback from own mark (1200×630 PNG). */
export const OG_IMAGE_PATH = "/media/og-card.png";
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

const OG_FALLBACK: MediaRef = {
  path: OG_IMAGE_PATH,
  width: OG_IMAGE_WIDTH,
  height: OG_IMAGE_HEIGHT,
  alt: SITE_NAME,
};

/** Visible main media for WebPage.primaryImageOfPage. */
export const VISIBLE_PAGE_MEDIA: Record<string, MediaRef | null> = {
  "/": {
    path: "/media/listing-hero.png",
    width: 767,
    height: 432,
    alt: en.data.media.homeHero.alt,
  },
  "/wiki": {
    path: "/media/listing-hero.png",
    width: 767,
    height: 432,
    alt: en.data.media.listingHero.alt,
  },
  "/heroes": {
    path: "/media/promo-awaken.png",
    width: 767,
    height: 432,
    alt: en.data.media.promoAwaken.alt,
  },
  "/modes": {
    path: "/media/promo-secrets.png",
    width: 767,
    height: 432,
    alt: en.data.media.promoSecrets.alt,
  },
  "/guilds": {
    path: "/media/promo-guild.png",
    width: 767,
    height: 432,
    alt: en.data.media.promoGuild.alt,
  },
};

/** Home game icon — visible media, never primaryImageOfPage. */
export const GAME_ICON_MEDIA: MediaRef = {
  path: "/media/game-icon.png",
  width: 512,
  height: 512,
  alt: en.data.media.gameIcon.alt,
};

/** Social OG/Twitter: wide listing hero on home; otherwise og-card. */
export const SOCIAL_PAGE_MEDIA: Record<string, MediaRef> = {
  "/": VISIBLE_PAGE_MEDIA["/"]!,
};

function toAbsolute(media: MediaRef) {
  return {
    url: absoluteUrl(media.path),
    width: media.width,
    height: media.height,
    alt: media.alt,
  };
}

/** Social-card image for a task, as an absolute URL with its own dimensions. */
export function socialImageFor(path: string) {
  return toAbsolute(SOCIAL_PAGE_MEDIA[path] ?? OG_FALLBACK);
}

export function webPageJsonLd({
  title,
  description,
  basePath,
  url,
  locale,
}: {
  title: string;
  description: string;
  basePath: string;
  url: string;
  locale: string;
}) {
  const visible = VISIBLE_PAGE_MEDIA[basePath];

  const node: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: title,
    description,
    inLanguage: locale,
    isPartOf: {
      "@type": "WebSite",
      "@id": `${getSiteUrl()}/#website`,
      url: getSiteUrl(),
      name: SITE_NAME,
      inLanguage: locale,
    },
    about: {
      "@type": "VideoGame",
      name: PRIMARY_GAME.name,
      applicationCategory: "Game",
      gamePlatform: "Roblox",
    },
  };

  if (visible) {
    const image = toAbsolute(visible);
    node.primaryImageOfPage = {
      "@type": "ImageObject",
      "@id": `${url}#primaryimage`,
      url: image.url,
      contentUrl: image.url,
      width: image.width,
      height: image.height,
      caption: image.alt,
    };
    node.thumbnailUrl = image.url;
  }

  return node;
}

export function videoGameJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: PRIMARY_GAME.name,
    applicationCategory: "Game",
    gamePlatform: "Roblox",
    author: {
      "@type": "Organization",
      name: PRIMARY_GAME.creator,
      url: PRIMARY_GAME.officialGroupUrl,
    },
    url: PRIMARY_GAME.officialPlayUrl,
  };
}

export function faqPageJsonLd(
  items: readonly { question: string; answer: string }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function itemListJsonLd(
  name: string,
  items: readonly { name: string; url?: string; position: number }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    itemListElement: items.map((item) => ({
      "@type": "ListItem",
      position: item.position,
      name: item.name,
      ...(item.url ? { url: item.url } : {}),
    })),
  };
}
