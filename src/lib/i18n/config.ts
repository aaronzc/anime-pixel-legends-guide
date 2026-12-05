import contract from "../../../docs/locales.contract.json";

/**
 * Served locales, in contract order. English is the default and has no URL
 * prefix. Every locale listed here is complete: its dictionary is a structural
 * copy of `en.json` and its receipt in `docs/translation-review/` binds the
 * current file. A locale is added here only after both are true — a
 * half-translated locale must never reach LOCALES.
 */
export const LOCALES = ["en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const NON_DEFAULT_LOCALES = LOCALES.filter(
  (locale): locale is Exclude<Locale, "en"> => locale !== DEFAULT_LOCALE,
);

/** Contract base paths — order is the public route order (English first). */
export const BASE_PATHS = contract.base_paths as readonly string[];
export type BasePath = string;

/** Paths that shape the primary nav, in this order (Home first, unique). */
export const PRIMARY_ORDER = contract.primary_order as readonly string[];

/** Footer-only routes (compliance and secondary pages). */
export const FOOTER_ORDER = contract.footer_order as readonly string[];

// Sanity: the contract and this module must describe the same locale set.
{
  const served = contract.locales as readonly string[];
  if (
    served.length !== LOCALES.length ||
    served.some((code, i) => code !== LOCALES[i])
  ) {
    throw new Error("locales.contract.json locales diverge from LOCALES constant");
  }
}

/**
 * Per-locale document / discovery config.
 *
 * `htmlLang` and `hreflang` are separate fields but the portfolio standard is
 * ONE code per language in both roles. Filipino/Tagalog is `tl` in both —
 * never `fil`, because hreflang requires ISO 639-1 and `fil` is ISO 639-2/3.
 */
export const LOCALE_CONFIG: Record<
  Locale,
  {
    code: Locale;
    htmlLang: string;
    hreflang: string;
    pathPrefix: string;
    languageName: string;
    ogLocale: string;
  }
> = {
  en: {
    code: "en",
    htmlLang: "en",
    hreflang: "en",
    pathPrefix: "",
    languageName: "English",
    ogLocale: "en_US",
  },
};

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

export function isNonDefaultLocale(
  value: string,
): value is Exclude<Locale, "en"> {
  return (NON_DEFAULT_LOCALES as readonly string[]).includes(value);
}
