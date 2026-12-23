import contract from "../../../../docs/locales.contract.json";
import type { Locale } from "@/lib/i18n/config";

/** A labelled destination. `href` is a base path (locale-prefixed at render). */
export type Ref = { label: string; href: string };

/**
 * Static media keys. Pixel paths and intrinsic dimensions come from
 * src/data/media-manifest.json; only alt text is translated here.
 */
export type MediaKey =
  | "homeHero"
  | "gameIcon"
  | "listingHero"
  | "promoAwaken"
  | "promoSecrets"
  | "promoGuild"
  | "pass-2100116130"
  | "pass-2094393419"
  | "pass-2074504677"
  | "pass-2075542770"
  | "pass-2075980738"
  | "pass-2075380687"
  | "pass-2075926651"
  | "pass-2079236311";

/**
 * Data-backed parts. `kind` selects which payload rows are read from src/data/*.json.
 */
export type DataKind =
  | "codes"
  | "activeCodes"
  | "disputedCodes"
  | "redemptionSteps"
  | "failureCases"
  | "passes"
  | "heroDistribution"
  | "heroRoster"
  | "modes"
  | "petGaps"
  | "guildFacts"
  | "codeChecklist";

export type Spacing = "mt-2" | "mt-3" | "mt-4";

export type Part =
  | { t: "p"; text: string; spacing?: Spacing; muted?: boolean }
  | { t: "features"; items: string[]; spacing?: Spacing }
  | { t: "steps"; items: string[]; spacing?: Spacing }
  | {
      t: "links";
      items: { label: string; href: string; body: string }[];
      spacing?: Spacing;
    }
  | { t: "stats"; items: { label: string; value: string }[]; spacing?: Spacing }
  | {
      t: "data";
      kind: DataKind;
      caption?: string;
      headers?: string[];
      /** Restrict a table to payload rows whose name is listed here. */
      include?: string[];
      spacing?: Spacing;
    }
  | Checked
  | { t: "chip"; media: MediaKey; caption: string }
  | { t: "figure"; media: MediaKey; caption: string }
  | {
      t: "table";
      caption?: string;
      headers: string[];
      rows: string[][];
      spacing?: Spacing;
    }
  | {
      t: "cards";
      items: { kicker: string; title: string; body: string; href: string }[];
    };

/** A dated check line: text plus optional links. */
export type Checked = { t: "checked"; text: string; links?: Ref[] };

export type Block =
  | {
      t: "hero";
      kicker?: string;
      lead: string;
      actions?: { label: string; href: string }[];
      media: MediaKey;
      caption: string;
    }
  | { t: "title"; kicker?: string; lead: string }
  | { t: "figure"; media: MediaKey; caption: string }
  | { t: "section"; id?: string; title: string; parts: Part[]; bare?: boolean }
  | { t: "stamp"; text: string }
  | { t: "faq"; items: { question: string; answer: string }[] }
  | { t: "after"; links: Ref[] };

export type PageCopy = {
  meta: { title: string; description: string; h1: string };
  blocks: Block[];
};

const LABEL_KEYS = [
  "copy",
  "copied",
  "active",
  "reported",
  "disputed",
  "forSale",
  "notForSale",
  "recordCreated",
  "recordUpdated",
  "noValue",
  "notPublished",
  "noteLabel",
  "mediaCredit",
  "codeChecklistLegend",
  "codeChecklistSummary",
  "codeChecklistRemaining",
  "codeChecklistReset",
  "codeChecklistSaved",
  "codeChecklistRedeemed",
  "codeChecklistGems",
  "codeChecklistOre",
  "codeChecklistCrestRolls",
] as const;

export type Dictionary = {
  _status?: "source" | "untranslated" | "translated";
  common: {
    siteName: string;
    siteShort: string;
    defaultTitle: string;
    defaultDescription: string;
    primaryNavLabel: string;
    languageSwitcherAria: string;
    afterThis: string;
    faqHeading: string;
    footerBlurb: string;
    footerCopyright: string;
    footerSources: string;
    footer: {
      guidesAria: string;
      guidesHeading: string;
      officialAria: string;
      officialHeading: string;
      siteAria: string;
      siteHeading: string;
      labels: Record<string, string>;
    };
    notFound: { title: string; h1: string; body: string; home: string };
  };
  nav: Record<string, string>;
  data: {
    media: Record<MediaKey, { alt: string }>;
    labels: Record<(typeof LABEL_KEYS)[number], string> & {
      status: Record<string, string>;
    };
  };
  pages: Record<string, PageCopy>;
};

export type { Locale };

function requireString(value: unknown, path: string, locale: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Dictionary ${locale} missing string ${path}`);
  }
  return value;
}

function requireArray(value: unknown, path: string, locale: string): unknown[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`Dictionary ${locale} missing array ${path}`);
  }
  return value;
}

function requireObject(value: unknown, path: string, locale: string) {
  if (!value || typeof value !== "object") {
    throw new Error(`Dictionary ${locale} missing object ${path}`);
  }
  return value as Record<string, unknown>;
}

const BASE_PATHS = contract.base_paths as readonly string[];
const FOOTER_ORDER = contract.footer_order as readonly string[];
const PRIMARY_ORDER = contract.primary_order as readonly string[];
const EVIDENCE_STATUSES = [
  "official",
  "community",
  "single-report",
  "community-single",
  "community-two",
] as const;

/**
 * Shape completeness: every contract base path has metadata, blocks and a nav
 * label. A missing entry throws during the build.
 */
export function assertDictionary(dict: Dictionary, locale: string): Dictionary {
  if (!dict?.common || !dict.nav || !dict.pages || !dict.data) {
    throw new Error(`Dictionary incomplete for locale ${locale}`);
  }

  for (const key of [
    "siteName",
    "siteShort",
    "defaultTitle",
    "defaultDescription",
    "primaryNavLabel",
    "languageSwitcherAria",
    "afterThis",
    "faqHeading",
    "footerBlurb",
    "footerCopyright",
    "footerSources",
  ] as const) {
    requireString(dict.common[key], `common.${key}`, locale);
  }
  const notFound = requireObject(dict.common.notFound, "common.notFound", locale);
  for (const key of ["title", "h1", "body", "home"]) {
    requireString(notFound[key], `common.notFound.${key}`, locale);
  }
  const footer = requireObject(dict.common.footer, "common.footer", locale);
  for (const key of [
    "guidesAria",
    "guidesHeading",
    "officialAria",
    "officialHeading",
    "siteAria",
    "siteHeading",
  ] as const) {
    requireString(footer[key], `common.footer.${key}`, locale);
  }
  const footerLabels = requireObject(
    footer.labels,
    "common.footer.labels",
    locale,
  );
  for (const key of [
    ...FOOTER_ORDER,
    ...PRIMARY_ORDER.filter((p) => p !== "/"),
    "official:play",
    "official:group",
  ]) {
    requireString(footerLabels[key], `common.footer.labels.${key}`, locale);
  }

  for (const basePath of BASE_PATHS) {
    requireString(dict.nav[basePath], `nav.${basePath}`, locale);
    const page = dict.pages[basePath];
    if (!page?.meta) {
      throw new Error(`Dictionary ${locale} missing page ${basePath}`);
    }
    requireString(page.meta.title, `pages.${basePath}.meta.title`, locale);
    requireString(
      page.meta.description,
      `pages.${basePath}.meta.description`,
      locale,
    );
    requireString(page.meta.h1, `pages.${basePath}.meta.h1`, locale);
    requireArray(page.blocks, `pages.${basePath}.blocks`, locale);
    const blocks = page.blocks as unknown as Array<Record<string, unknown>>;
    if (!blocks.some((block) => block.t === "hero" || block.t === "title")) {
      throw new Error(
        `Dictionary ${locale} page ${basePath} needs a hero or title block for its H1`,
      );
    }
  }

  for (const key of ["homeHero", "gameIcon"] as const) {
    requireString(dict.data.media?.[key]?.alt, `data.media.${key}.alt`, locale);
  }
  for (const key of LABEL_KEYS) {
    requireString(dict.data.labels?.[key], `data.labels.${key}`, locale);
  }
  for (const key of EVIDENCE_STATUSES) {
    requireString(dict.data.labels?.status?.[key], `data.labels.status.${key}`, locale);
  }

  return dict;
}
