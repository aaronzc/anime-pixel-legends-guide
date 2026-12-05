import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { AfterNext } from "@/components/AfterNext";
import { CopyButton } from "@/components/CopyButton";
import { ExternalLink } from "@/components/ExternalLink";
import { FaqBlock } from "@/components/FaqBlock";
import { GuideFigure } from "@/components/GuideFigure";
import { JsonLd } from "@/components/JsonLd";
import { PageShell } from "@/components/PageShell";
import { Section } from "@/components/Section";
import { TitleBand } from "@/components/TitleBand";
import {
  codeDisplayStatus,
  formatCount,
  formatCstDate,
  formatDayShort,
  formatStamp,
  getBadges,
  getBadgesPayload,
  getCommunityFacts,
  getCodes,
  getCodesPayload,
  getGamesPayload,
  getPasses,
  getPassesPayload,
} from "@/lib/data";
import type { Locale } from "@/lib/i18n/config";
import { buildVars } from "@/lib/i18n/content";
import { fillVars, getMessages } from "@/lib/i18n/messages";
import type {
  Block,
  Checked,
  Dictionary,
  MediaKey,
  Part,
} from "@/lib/i18n/messages/types";
import { localePath } from "@/lib/i18n/paths";
import { Rich } from "@/lib/i18n/rich";
import {
  faqPageJsonLd,
  GAME_ICON_MEDIA,
  itemListJsonLd,
  videoGameJsonLd,
  VISIBLE_PAGE_MEDIA,
} from "@/lib/seo";
import { PRIMARY_GAME } from "@/lib/site";

type Ctx = {
  locale: Locale;
  vars: Record<string, string | number>;
  times: Record<string, string>;
  dict: Dictionary;
};

const TIME_TOKEN = /\{(gamesDate|codesDate|badgesDate|passesDate|factsDate)\}/g;

const VIDEO_GAME_PAGES = new Set(["/", "/how-to-play"]);

const MEDIA_SRC: Record<MediaKey, { path: string; width: number; height: number }> = {
  homeHero: VISIBLE_PAGE_MEDIA["/"]!,
  gameIcon: GAME_ICON_MEDIA,
};

const isExternal = (href: string) => /^https?:\/\//i.test(href);

function cx(...names: Array<string | false | undefined>): string | undefined {
  return names.filter(Boolean).join(" ") || undefined;
}

function R({ text, ctx }: { text: string; ctx: Ctx }): ReactNode {
  TIME_TOKEN.lastIndex = 0;
  if (!TIME_TOKEN.test(text)) {
    return <Rich text={text} locale={ctx.locale} vars={ctx.vars} />;
  }
  TIME_TOKEN.lastIndex = 0;
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = TIME_TOKEN.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(
        <Rich
          key={`t-${match.index}`}
          text={text.slice(last, match.index)}
          locale={ctx.locale}
          vars={ctx.vars}
        />,
      );
    }
    const iso = ctx.times[match[1]];
    nodes.push(
      <time key={`time-${match.index}`} dateTime={iso}>
        {formatCstDate(iso)}
      </time>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    nodes.push(
      <Rich key="tail" text={text.slice(last)} locale={ctx.locale} vars={ctx.vars} />,
    );
  }
  return <>{nodes}</>;
}

function MediaFigure({
  media,
  caption,
  ctx,
  className,
  sizes,
  priority,
}: {
  media: MediaKey;
  caption: string;
  ctx: Ctx;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const asset = MEDIA_SRC[media];
  return (
    <GuideFigure
      className={className ?? ""}
      src={asset.path}
      alt={ctx.dict.data.media[media].alt}
      width={asset.width}
      height={asset.height}
      caption={fillVars(caption, ctx.vars)}
      officialHref={PRIMARY_GAME.officialPlayUrl}
      creditLabel={ctx.dict.data.labels.mediaCredit}
      sizes={sizes}
      priority={priority}
    />
  );
}

function CheckedLine({ part, ctx }: { part: Checked; ctx: Ctx }) {
  const links = part.links ?? [];
  return (
    <p className="scoped-check mt-3">
      <R text={part.text} ctx={ctx} />
      {links.length ? (
        <>
          {" · "}
          {links.map((link, index) => {
            const href = fillVars(link.href, ctx.vars);
            const label = fillVars(link.label, ctx.vars);
            return (
              <Fragment key={`${href}-${index}`}>
                {index > 0 ? " · " : ""}
                {isExternal(href) ? (
                  <ExternalLink
                    href={href}
                    className="underline underline-offset-2 hover:text-foam"
                  >
                    {label}
                  </ExternalLink>
                ) : (
                  <Link href={localePath(ctx.locale, href)} className="inline-link">
                    {label}
                  </Link>
                )}
              </Fragment>
            );
          })}
        </>
      ) : null}
    </p>
  );
}

function HeaderRow({ headers }: { headers: string[] }) {
  return (
    <thead>
      <tr>
        {headers.map((header, index) => (
          <th key={index} scope="col">
            {header}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Table({
  caption,
  headers,
  spacing,
  id,
  children,
}: {
  caption?: string;
  headers: string[];
  spacing: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx("table-scroll", spacing)}>
      <table className="data-table" id={id}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <HeaderRow headers={headers} />
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Pill({ tone, label }: { tone: "active" | "reported"; label: string }) {
  return <span className={`status-pill status-pill--${tone}`}>{label}</span>;
}

function EvidencePill({ status, ctx }: { status: string; ctx: Ctx }) {
  const labels = ctx.dict.data.labels;
  const label = labels.status[status] ?? labels.status.community;
  const tone = status === "official" ? "active" : "reported";
  return <Pill tone={tone} label={label} />;
}

function DataPart({
  part,
  ctx,
}: {
  part: Extract<Part, { t: "data" }>;
  ctx: Ctx;
}): ReactNode {
  const labels = ctx.dict.data.labels;
  const headers = part.headers ?? [];
  const spacing = part.spacing ?? "mt-4";
  const caption = part.caption ? fillVars(part.caption, ctx.vars) : undefined;

  switch (part.kind) {
    case "codes":
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {getCodes().map((row) => {
            const status = codeDisplayStatus(row);
            return (
              <tr key={row.string}>
                <th scope="row">
                  <code className="code-cell">{row.string}</code>{" "}
                  <CopyButton value={row.string} label={labels.copy} copiedLabel={labels.copied} />
                </th>
                <td>
                  {row.reward}
                  {row.reward_note ? (
                    <p className="mt-1 text-sm text-ink-muted">{row.reward_note}</p>
                  ) : null}
                </td>
                <td>
                  <Pill tone={status === "active" ? "active" : "reported"} label={labels[status] ?? status} />
                  {row.publication_verdict === "confirmed_string" ? (
                    <p className="mt-1 text-sm text-ink-muted">{labels.status["single-report"]}</p>
                  ) : null}
                </td>
                <td>{formatDayShort(row.first_reported)}</td>
              </tr>
            );
          })}
        </Table>
      );

    case "redemptionSteps":
      return (
        <ol className={cx("step-list", spacing)}>
          {getCodesPayload().redemption.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      );

    case "failureCases":
      return (
        <ul className={cx("feature-list", spacing)}>
          {getCodesPayload().failure_cases.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      );

    case "passes": {
      const rows = getPasses().filter(
        (pass) => !part.include || part.include.includes(pass.name),
      );
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {rows.map((pass) => (
            <tr key={pass.id}>
              <th scope="row">{pass.name}</th>
              <td className="num">
                {pass.isForSale ? formatCount(pass.price_robux) : labels.notForSale}
              </td>
              <td>
                {pass.displayDescription}
                {pass.name === "Winter Pass" ? (
                  <p className="mt-1 text-sm text-ink-muted">
                    {labels.recordCreated}{" "}
                    <time dateTime={pass.created}>{formatStamp(pass.created)}</time>
                  </p>
                ) : null}
              </td>
              <td>{pass.isForSale ? labels.forSale : labels.notForSale}</td>
            </tr>
          ))}
        </Table>
      );
    }

    case "badges": {
      const rows = [...getBadges()].sort(
        (a, b) => b.awardedCount - a.awardedCount,
      );
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {rows.map((badge) => (
            <tr key={badge.id}>
              <td>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/${badge.iconFile}`}
                  alt={badge.name}
                  width={150}
                  height={150}
                  style={{ width: 44, height: 44 }}
                  loading="lazy"
                  decoding="async"
                  className="badge-icon"
                />
              </td>
              <th scope="row">{badge.name}</th>
              <td>{badge.displayDescription}</td>
              <td className="num">{formatCount(badge.awardedCount)}</td>
              <td className="num">{badge.winRatePercentage}</td>
              <td className="num">{formatCount(badge.pastDayAwardedCount)}</td>
              <td>
                <time dateTime={badge.created}>{formatStamp(badge.created)}</time>
              </td>
            </tr>
          ))}
        </Table>
      );
    }

    case "namedAnimals": {
      const facts = getCommunityFacts();
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {facts.animals.named.map((row) => (
            <tr key={row.name}>
              <th scope="row">{row.name}</th>
              <td>{row.zone ?? labels.noValue}</td>
              <td>{row.rarity ?? labels.noValue}</td>
              <td>
                <EvidencePill status={row.status} ctx={ctx} />
              </td>
            </tr>
          ))}
        </Table>
      );
    }

    case "namedZones": {
      const facts = getCommunityFacts();
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {facts.zones.named.map((row) => {
            // One dated report in the evidence string is single-report display,
            // even where the row's broad bucket is "community".
            const status =
              row.status === "community" &&
              /(named in|one community report)/i.test(row.evidence) &&
              !/two community reports/i.test(row.evidence)
                ? "single-report"
                : row.status;
            return (
              <tr key={row.name}>
                <th scope="row">{row.name}</th>
                <td className="num">{row.number ?? labels.noValue}</td>
                <td>{labels.notPublished}</td>
                <td>
                  <EvidencePill status={status} ctx={ctx} />
                </td>
                <td>{row.evidence}</td>
              </tr>
            );
          })}
        </Table>
      );
    }

    default:
      return null;
  }
}

function renderPart(part: Part, ctx: Ctx): ReactNode {
  switch (part.t) {
    case "p":
      return (
        <p className={cx(part.spacing, part.muted && "text-ink-muted")}>
          <R text={part.text} ctx={ctx} />
        </p>
      );

    case "features":
      return (
        <ul className={cx("feature-list", part.spacing)}>
          {part.items.map((item, index) => (
            <li key={index}>
              <R text={item} ctx={ctx} />
            </li>
          ))}
        </ul>
      );

    case "steps":
      return (
        <ol className={cx("step-list", part.spacing ?? "mt-4")}>
          {part.items.map((item, index) => (
            <li key={index}>
              <R text={item} ctx={ctx} />
            </li>
          ))}
        </ol>
      );

    case "links":
      return (
        <ul className={cx(part.spacing, "grid gap-3 sm:grid-cols-2")}>
          {part.items.map((item) => (
            <li key={item.href}>
              <Link href={localePath(ctx.locale, item.href)} className="inline-link font-semibold">
                {item.label}
              </Link>
              {" — "}
              <R text={item.body} ctx={ctx} />
            </li>
          ))}
        </ul>
      );

    case "stats":
      return (
        <dl className={cx("stat-strip", part.spacing)}>
          {part.items.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>{fillVars(item.value, ctx.vars)}</dd>
            </div>
          ))}
        </dl>
      );

    case "data":
      return <DataPart part={part} ctx={ctx} />;

    case "checked":
      return <CheckedLine part={part} ctx={ctx} />;

    case "chip":
      return (
        <MediaFigure
          media={part.media}
          caption={part.caption}
          ctx={ctx}
          className="guide-figure--compact mt-4"
          sizes="96px"
        />
      );

    case "figure":
      return (
        <MediaFigure
          media={part.media}
          caption={part.caption}
          ctx={ctx}
          className="mt-4"
          sizes="(max-width: 768px) 100vw, 768px"
        />
      );

    case "cards":
      return (
        <ul className="card-grid mt-4">
          {part.items.map((item) => (
            <li key={item.href}>
              <Link href={localePath(ctx.locale, item.href)} className="card">
                <span className="card-kicker">{fillVars(item.kicker, ctx.vars)}</span>
                <span className="card-title">{fillVars(item.title, ctx.vars)}</span>
                <span className="card-body">
                  <R text={item.body} ctx={ctx} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      );

    default:
      return null;
  }
}

function renderParts(parts: Part[], ctx: Ctx): ReactNode {
  return parts.map((part, index) => <Fragment key={index}>{renderPart(part, ctx)}</Fragment>);
}

function renderBlock(block: Block, ctx: Ctx, h1: string): ReactNode {
  switch (block.t) {
    case "hero":
      return (
        <header className="home-hero section-pad fade-up">
          <div className="home-hero__copy">
            {block.kicker ? (
              <p className="title-kicker">
                <R text={block.kicker} ctx={ctx} />
              </p>
            ) : null}
            <h1 className="font-display text-4xl font-extrabold leading-none tracking-tight text-foam md:text-5xl">
              {h1}
            </h1>
            <p className="mt-4 max-w-xl text-base text-ink-muted">
              <R text={block.lead} ctx={ctx} />
            </p>
            {block.actions?.length ? (
              <div className="home-hero__actions mt-6">
                {block.actions.map((action, index) => {
                  const href = fillVars(action.href, ctx.vars);
                  const className = index === 0 ? "home-hero__primary" : "home-hero__secondary";
                  return isExternal(href) ? (
                    <ExternalLink key={href} href={href} className={className}>
                      {action.label}
                    </ExternalLink>
                  ) : (
                    <Link key={href} href={localePath(ctx.locale, href)} className={className}>
                      {action.label}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
          <MediaFigure
            media={block.media}
            caption={block.caption}
            ctx={ctx}
            className="home-hero__figure"
            sizes="(max-width: 768px) 100vw, 320px"
            priority
          />
        </header>
      );

    case "title":
      return (
        <TitleBand
          kicker={block.kicker ? fillVars(block.kicker, ctx.vars) : undefined}
          h1={h1}
          lead={fillVars(block.lead, ctx.vars)}
        />
      );

    case "section": {
      const title = fillVars(block.title, ctx.vars);
      return block.bare ? (
        <section id={block.id} className="section-pad fade-up">
          <h2 className="section-title">{title}</h2>
          {renderParts(block.parts, ctx)}
        </section>
      ) : (
        <Section id={block.id} title={title}>
          {renderParts(block.parts, ctx)}
        </Section>
      );
    }

    case "stamp":
      return (
        <p className="scoped-check fade-up">
          <R text={block.text} ctx={ctx} />
        </p>
      );

    case "faq":
      return <FaqBlock heading={ctx.dict.common.faqHeading} items={faqItems(block, ctx.vars)} />;

    case "after":
      return (
        <AfterNext
          heading={ctx.dict.common.afterThis}
          links={block.links.map((link) => ({
            href: localePath(ctx.locale, link.href),
            label: link.label,
          }))}
        />
      );

    default:
      return null;
  }
}

function faqItems(block: Extract<Block, { t: "faq" }>, vars: Record<string, string | number>) {
  return block.items.map((item) => ({
    question: fillVars(item.question, vars),
    answer: fillVars(item.answer, vars),
  }));
}

/** ItemList rows mirror the visible table rows of the one list page. */
function itemListFor(basePath: string, h1: string) {
  if (basePath !== "/codes") return null;
  return itemListJsonLd(
    h1,
    getCodes().map((row, i) => ({ name: row.string, position: i + 1 })),
  );
}

/** Renders one dictionary page for one locale. */
export function PageView({ locale, basePath }: { locale: Locale; basePath: string }) {
  const dict = getMessages(locale);
  const page = dict.pages[basePath];
  if (!page) throw new Error(`Missing page copy for ${locale} ${basePath}`);
  const vars = buildVars(dict);
  const times: Record<string, string> = {
    gamesDate: getGamesPayload().checked_at,
    codesDate: getCodesPayload().checked_at,
    badgesDate: getBadgesPayload().checked_at,
    passesDate: getPassesPayload().checked_at,
    factsDate: getCommunityFacts().checked_at,
  };

  const ctx: Ctx = { locale, vars, times, dict };
  const title = fillVars(page.meta.title, vars);
  const description = fillVars(page.meta.description, vars);
  const faq = page.blocks.find(
    (block): block is Extract<Block, { t: "faq" }> => block.t === "faq",
  );
  const list = itemListFor(basePath, page.meta.h1);

  return (
    <PageShell locale={locale} basePath={basePath} title={title} description={description}>
      {VIDEO_GAME_PAGES.has(basePath) ? <JsonLd data={videoGameJsonLd()} /> : null}
      {faq ? <JsonLd data={faqPageJsonLd(faqItems(faq, vars))} /> : null}
      {list ? <JsonLd data={list} /> : null}
      {page.blocks.map((block, index) => (
        <Fragment key={index}>{renderBlock(block, ctx, page.meta.h1)}</Fragment>
      ))}
    </PageShell>
  );
}
