"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { PRIMARY_NAV } from "@/lib/site";
import type { Locale } from "@/lib/i18n/config";
import { localePath } from "@/lib/i18n/paths";
import { SiteMark } from "./SiteMark";

/** Header with the primary nav only — this site has no overflow menu. */
export function SiteHeader({
  locale,
  labels,
  navLabel,
  languageLabel,
  currentPath,
  shortName,
}: {
  locale: Locale;
  labels: Record<string, string>;
  navLabel: string;
  languageLabel: string;
  currentPath: string;
  shortName: string;
}) {
  const navRef = useRef<HTMLElement>(null);

  /** Keep the current page's nav link visible inside the phone scroller. */
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
    if (!active) return;
    const pad = 8;
    const navRect = nav.getBoundingClientRect();
    const aRect = active.getBoundingClientRect();
    if (aRect.left < navRect.left + pad) {
      nav.scrollLeft += aRect.left - navRect.left - pad;
    } else if (aRect.right > navRect.right - pad) {
      nav.scrollLeft += aRect.right - navRect.right + pad;
    }
  }, [currentPath]);

  return (
    <header className="site-header border-b border-line/70 bg-base/92 backdrop-blur-md max-sm:relative sm:sticky sm:top-0">
      <div className="mx-auto grid max-w-6xl grid-cols-1 px-4 md:px-6 sm:flex sm:items-center sm:gap-3 sm:py-2">
        <div className="flex items-center justify-between gap-3 sm:contents">
          <Link
            href={localePath(locale, "/")}
            className="flex min-h-11 shrink-0 items-center gap-3 py-2 sm:py-0"
          >
            <SiteMark className="h-9 w-9" />
            <span className="font-display text-base font-bold uppercase tracking-wide text-foam sm:text-lg">
              {shortName}
            </span>
          </Link>
          <div className="shrink-0 sm:order-3">
            <LanguageSwitcher locale={locale} basePath={currentPath} label={languageLabel} />
          </div>
        </div>
        <nav
          ref={navRef}
          className="no-scrollbar col-span-full -mx-4 flex flex-nowrap items-center overflow-x-auto px-4 sm:mx-0 sm:flex-1 sm:justify-end-safe sm:px-0"
          aria-label={navLabel}
        >
          {PRIMARY_NAV.map((item) => {
            const active = currentPath === item.path;
            return (
              <Link
                key={item.path}
                href={localePath(locale, item.path)}
                className={`nav-link ${active ? "nav-link-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {labels[item.path] ?? item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
