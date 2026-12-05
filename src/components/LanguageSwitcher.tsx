"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { LOCALE_CONFIG, LOCALES, type Locale } from "@/lib/i18n/config";
import { localePath } from "@/lib/i18n/paths";

function GlobeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18" />
      <path d="M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}

/**
 * The header's single language control: an icon-only button with a localized
 * accessible name that opens a menu of locale equivalents of the current page.
 * Closed by default; the menu is `hidden` (and therefore unfocusable) until it
 * opens, and Escape or a click outside closes it.
 *
 * Renders nothing while only the default locale is served: a menu with one
 * entry is a control that goes nowhere.
 */
export function LanguageSwitcher(props: {
  locale: Locale;
  basePath: string;
  label: string;
}) {
  return LOCALES.length > 1 ? <LanguageMenu {...props} /> : null;
}

function LanguageMenu({
  locale,
  basePath,
  label,
}: {
  locale: Locale;
  basePath: string;
  label: string;
}) {
  const reactId = useId();
  const menuId = `language-menu-${reactId.replace(/:/g, "")}`;
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      queueMicrotask(() => triggerRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root || !(event.target instanceof Node)) return;
      if (!root.contains(event.target)) close(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    const selected =
      menuRef.current?.querySelector<HTMLElement>(`[data-locale="${locale}"]`) ||
      menuRef.current?.querySelector<HTMLElement>("a[data-locale]");
    queueMicrotask(() => selected?.focus());

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close, locale]);

  return (
    <div ref={rootRef} data-language-switcher className="lang-switch">
      <button
        ref={triggerRef}
        type="button"
        data-language-trigger
        aria-label={label}
        aria-expanded={open ? "true" : "false"}
        aria-controls={menuId}
        aria-haspopup="menu"
        className="lang-switch__trigger"
        onClick={() => (open ? close(false) : setOpen(true))}
      >
        <GlobeIcon />
      </button>
      <div
        ref={menuRef}
        id={menuId}
        data-language-menu
        role="menu"
        hidden={!open}
        aria-hidden={open ? undefined : true}
        className="lang-switch__menu"
      >
        {LOCALES.map((code) => {
          const active = code === locale;
          const cfg = LOCALE_CONFIG[code];
          return (
            <Link
              key={code}
              href={localePath(code, basePath)}
              hrefLang={cfg.hreflang}
              lang={cfg.htmlLang}
              data-locale={code}
              role="menuitem"
              tabIndex={open ? 0 : -1}
              className={"lang-switch__item" + (active ? " is-active" : "")}
              aria-current={active ? "page" : undefined}
              onClick={() => close(false)}
            >
              <span>{cfg.languageName}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
