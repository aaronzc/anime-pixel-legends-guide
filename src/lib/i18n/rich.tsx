import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink } from "@/components/ExternalLink";
import type { Locale } from "@/lib/i18n/config";
import { fillVars } from "@/lib/i18n/messages";
import { localePath } from "@/lib/i18n/paths";

/**
 * Minimal inline markup for dictionary copy:
 *   **bold**            → emphasised fact / entity name
 *   __bold__            → quieter emphasis (`text-ink`, a quoted status string)
 *   *italic*            → spoken line quoted inside a sentence
 *   [label](href)       → internal link (locale-prefixed) or external new-tab link
 *   `code`              → literal code / attribute fragment
 *
 * Keeping the dictionary as plain strings means a translator edits sentences,
 * not JSX. The parser is deliberately tiny: no nesting, no HTML.
 */
const TOKEN =
  /\[((?:[^\[\]]|\[[^\[\]]*\])*)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|__([^_]+)__|\*([^*\s][^*]*)\*/g;

function isExternal(href: string) {
  return /^https?:\/\//i.test(href);
}

export function Rich({
  text,
  locale,
  vars,
}: {
  text: string;
  locale: Locale;
  vars?: Record<string, string | number>;
}): ReactNode {
  const filled = fillVars(text, vars ?? {});
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  TOKEN.lastIndex = 0;
  while ((match = TOKEN.exec(filled)) !== null) {
    if (match.index > last) {
      nodes.push(filled.slice(last, match.index));
    }
    if (match[1] !== undefined) {
      const label = match[1];
      const href = match[2];
      nodes.push(
        isExternal(href) ? (
          <ExternalLink key={`r-${match.index}`} href={href} className="inline-link">
            {label}
          </ExternalLink>
        ) : (
          <Link
            key={`r-${match.index}`}
            href={localePath(locale, href)}
            className={href.startsWith("/") ? "inline-link" : undefined}
          >
            {label}
          </Link>
        ),
      );
    } else if (match[3] !== undefined) {
      nodes.push(
        <strong key={`r-${match.index}`} className="text-foam">
          {match[3]}
        </strong>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(<code key={`r-${match.index}`}>{match[4]}</code>);
    } else if (match[5] !== undefined) {
      nodes.push(
        <strong key={`r-${match.index}`} className="text-ink">
          {match[5]}
        </strong>,
      );
    } else {
      nodes.push(<em key={`r-${match.index}`}>{match[6]}</em>);
    }
    last = match.index + match[0].length;
  }
  if (last < filled.length) nodes.push(filled.slice(last));
  return <>{nodes}</>;
}
