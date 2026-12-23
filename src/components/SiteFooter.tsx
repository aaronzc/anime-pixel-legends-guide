import Link from "next/link";
import { ExternalLink } from "./ExternalLink";
import { SiteMark } from "./SiteMark";
import { PRIMARY_GAME } from "@/lib/site";
import type { Dictionary } from "@/lib/i18n/messages/types";
import { FOOTER_ORDER, PRIMARY_ORDER, type Locale } from "@/lib/i18n/config";
import { fillVars } from "@/lib/i18n/messages";
import { localePath } from "@/lib/i18n/paths";

/** Every primary task except Home, in nav order. */
const GUIDES = PRIMARY_ORDER.filter((path) => path !== "/");

const OFFICIAL = [
  { href: PRIMARY_GAME.officialPlayUrl, key: "official:play" },
  { href: PRIMARY_GAME.officialGroupUrl, key: "official:group" },
] as const;

function FooterLocalLink({
  locale,
  basePath,
  label,
  currentPath,
}: {
  locale: Locale;
  basePath: string;
  label: string;
  currentPath: string;
}) {
  const active = currentPath === basePath;
  return (
    <Link
      href={localePath(locale, basePath)}
      className={
        "site-footer__link" + (active ? " site-footer__link--current" : "")
      }
      aria-current={active ? "page" : undefined}
    >
      {label}
    </Link>
  );
}

export function SiteFooter({
  locale,
  dict,
  currentPath = "",
}: {
  locale: Locale;
  dict: Dictionary;
  /** Base path of the current page. */
  currentPath?: string;
}) {
  const year = new Date().getFullYear();
  const footer = dict.common.footer;
  const copyright = fillVars(dict.common.footerCopyright, {
    year,
    siteName: dict.common.siteName,
  });
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__identity">
          <div className="site-footer__brand">
            <SiteMark className="h-8 w-8" />
            <span className="site-footer__name">{dict.common.siteName}</span>
          </div>
          <p className="site-footer__tagline">{dict.common.footerBlurb}</p>
        </div>

        <div className="site-footer__groups">
          <nav aria-label={footer.guidesAria} className="site-footer__group">
            <h2 className="site-footer__heading">{footer.guidesHeading}</h2>
            <ul className="site-footer__list site-footer__list--guides">
              {GUIDES.map((path) => (
                <li key={path}>
                  <FooterLocalLink
                    locale={locale}
                    basePath={path}
                    label={footer.labels[path] ?? path}
                    currentPath={currentPath}
                  />
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label={footer.officialAria} className="site-footer__group">
            <h2 className="site-footer__heading">{footer.officialHeading}</h2>
            <ul className="site-footer__list">
              {OFFICIAL.map((item) => (
                <li key={item.href}>
                  <ExternalLink href={item.href} className="site-footer__link">
                    {footer.labels[item.key] ?? item.key}
                  </ExternalLink>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label={footer.siteAria} className="site-footer__group">
            <h2 className="site-footer__heading">{footer.siteHeading}</h2>
            <ul className="site-footer__list">
              {FOOTER_ORDER.map((path) => (
                <li key={path}>
                  <FooterLocalLink
                    locale={locale}
                    basePath={path}
                    label={footer.labels[path] ?? path}
                    currentPath={currentPath}
                  />
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="site-footer__meta">
          <p className="site-footer__sources">{dict.common.footerSources}</p>
          <p className="site-footer__copy">{copyright}</p>
        </div>
      </div>
    </footer>
  );
}
