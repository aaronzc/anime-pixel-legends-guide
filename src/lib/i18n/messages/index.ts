import type { Dictionary, PageCopy } from "@/lib/i18n/messages/types";
import { assertDictionary } from "@/lib/i18n/messages/types";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n/config";
import en from "@/lib/i18n/messages/en.json";

export type { Locale };
export { LOCALES, DEFAULT_LOCALE };

const ALL: Record<Locale, Dictionary> = {
  en: assertDictionary(en as unknown as Dictionary, "en"),
};

export function getMessages(locale: Locale = DEFAULT_LOCALE): Dictionary {
  const hit = ALL[locale];
  if (!hit) throw new Error(`Missing dictionary for ${locale}`);
  return hit;
}

export function getPage(locale: Locale, basePath: string): PageCopy {
  const page = getMessages(locale).pages[basePath];
  if (!page) throw new Error(`Missing page copy for ${locale} ${basePath}`);
  return page;
}

/** Replace `{name}` tokens; unknown tokens are left intact. */
export function fillVars(
  value: string,
  vars: Record<string, string | number> = {},
): string {
  return value.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (whole, key: string) =>
    key in vars && vars[key] != null ? String(vars[key]) : whole,
  );
}
