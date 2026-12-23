import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { AfterNext } from "@/components/AfterNext";
import { CodeChecklist } from "@/components/CodeChecklist";
import { CopyButton } from "@/components/CopyButton";
import { ExternalLink } from "@/components/ExternalLink";
import { FaqBlock } from "@/components/FaqBlock";
import { GuideFigure } from "@/components/GuideFigure";
import { JsonLd } from "@/components/JsonLd";
import { PageShell } from "@/components/PageShell";
import { Section } from "@/components/Section";
import { TableFilter } from "@/components/TableFilter";
import { TitleBand } from "@/components/TitleBand";
import {
  formatCount,
  formatCstDate,
  formatDayShort,
  formatStamp,
  getBadgesPayload,
  getCommunityFacts,
  getCodes,
  getCodesPayload,
  getGamesPayload,
  getPasses,
  getPassesPayload,
  type CodeRow,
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

const VIDEO_GAME_PAGES = new Set(["/", "/wiki"]);

const MEDIA_SRC: Record<MediaKey, { path: string; width: number; height: number }> = {
  homeHero: VISIBLE_PAGE_MEDIA["/"]!,
  gameIcon: GAME_ICON_MEDIA,
  listingHero: { path: "/media/listing-hero.png", width: 767, height: 432 },
  promoAwaken: { path: "/media/promo-awaken.png", width: 767, height: 432 },
  promoSecrets: { path: "/media/promo-secrets.png", width: 767, height: 432 },
  promoGuild: { path: "/media/promo-guild.png", width: 767, height: 432 },
  "pass-2100116130": { path: "/media/pass-2100116130.png", width: 150, height: 150 },
  "pass-2094393419": { path: "/media/pass-2094393419.png", width: 150, height: 150 },
  "pass-2074504677": { path: "/media/pass-2074504677.png", width: 150, height: 150 },
  "pass-2075542770": { path: "/media/pass-2075542770.png", width: 150, height: 150 },
  "pass-2075980738": { path: "/media/pass-2075980738.png", width: 150, height: 150 },
  "pass-2075380687": { path: "/media/pass-2075380687.png", width: 150, height: 150 },
  "pass-2075926651": { path: "/media/pass-2075926651.png", width: 150, height: 150 },
  "pass-2079236311": { path: "/media/pass-2079236311.png", width: 150, height: 150 },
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

function formatFirstReported(v: string | number, note: string): string {
  const s = typeof v === "string" ? v : "";
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return formatDayShort(s);
  // some rows store a count in first_reported and the date in note
  if (/^\d{4}-\d{2}-\d{2}/.test(note)) return formatDayShort(note);
  return "—";
}

function rewardCells(row: CodeRow) {
  const r = row.reward;
  const gems = r.gems ? formatCount(r.gems) : "—";
  const ore = r.ore ? formatCount(r.ore) : "—";
  const crest = r.crest_rolls ? formatCount(r.crest_rolls) : "—";
  const other = r.other ? formatCount(r.other) : null;
  return { gems, ore, crest, other };
}

function codeStatusLabel(row: CodeRow, ctx: Ctx): { tone: "active" | "reported"; label: string } {
  if (row.status === "disputed") return { tone: "reported", label: ctx.dict.data.labels.disputed };
  if (row.publication_verdict === "confirmed") return { tone: "active", label: ctx.dict.data.labels.active };
  return { tone: "reported", label: ctx.dict.data.labels.reported };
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
    case "activeCodes": {
      const rows = getCodes().filter((r) => r.status === "active");
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {rows.map((row) => {
            const c = rewardCells(row);
            const st = codeStatusLabel(row, ctx);
            return (
              <tr key={row.string}>
                <th scope="row">
                  <code className="code-cell">{row.string}</code>{" "}
                  <CopyButton value={row.string} label={labels.copy} copiedLabel={labels.copied} />
                </th>
                <td className="num">{c.gems}</td>
                <td className="num">{c.ore}</td>
                <td className="num">{c.crest}</td>
                <td>
                  <Pill tone={st.tone} label={st.label} />
                </td>
                <td>{formatFirstReported(row.first_reported, row.note)}</td>
              </tr>
            );
          })}
        </Table>
      );
    }

    case "disputedCodes": {
      const rows = getCodes().filter((r) => r.status === "disputed");
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {rows.map((row) => {
            const c = rewardCells(row);
            return (
              <tr key={row.string}>
                <th scope="row">
                  <code className="code-cell">{row.string}</code>{" "}
                  <CopyButton value={row.string} label={labels.copy} copiedLabel={labels.copied} />
                </th>
                <td className="num">{c.gems}</td>
                <td className="num">{c.ore}</td>
                <td className="num">{c.crest}{c.other ? <span className="text-ink-muted"> (+{c.other})</span> : null}</td>
                <td>
                  <Pill tone="reported" label={labels.disputed} />
                </td>
                <td>{formatFirstReported(row.first_reported, row.note)}</td>
              </tr>
            );
          })}
        </Table>
      );
    }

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
          {getCodesPayload().failure_cases.map((row) => (
            <li key={row.case}>
              <span className="font-semibold text-foam">{row.case}.</span> {row.why}{" "}
              <span className="text-ink-muted">{row.action}</span>
            </li>
          ))}
        </ul>
      );

    case "passes": {
      const rows = getPasses();
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {rows.map((pass) => (
            <tr key={pass.pass_id}>
              <th scope="row">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/${pass.icon_file}`}
                    alt={ctx.dict.data.media[`pass-${pass.pass_id}` as MediaKey].alt}
                    width={150}
                    height={150}
                    loading="lazy"
                    decoding="async"
                    style={{ width: 48, height: 48 }}
                    className="rounded-md border border-line/60"
                  />
                  <span>{pass.name}</span>
                </div>
              </th>
              <td className="num">{pass.is_for_sale ? `R$${formatCount(pass.price_robux ?? 0)}` : labels.notForSale}</td>
              <td>
                {pass.dev_description}
                <p className="mt-1 text-sm text-ink-muted">
                  {labels.recordCreated}{" "}
                  <time dateTime={pass.created}>{formatStamp(pass.created)}</time>
                  {" · "}
                  {labels.recordUpdated}{" "}
                  <time dateTime={pass.updated}>{formatStamp(pass.updated)}</time>
                </p>
              </td>
              <td>{pass.is_for_sale ? labels.forSale : labels.notForSale}</td>
            </tr>
          ))}
        </Table>
      );
    }

    case "heroDistribution": {
      const facts = getCommunityFacts();
      const d = facts.distributions;
      const row = (name: string, obj: Record<string, number>) => (
        <tr key={name}>
          <th scope="row">{name}</th>
          <td>{Object.entries(obj).map(([k, v]) => `${k} ${v}`).join(" · ")}</td>
          <td className="num">{Object.values(obj).reduce((a, b) => a + b, 0)}</td>
        </tr>
      );
      return (
        <Table caption={caption} headers={["Group", "Counts", "Total"]} spacing={spacing}>
          {row("Rarity", d.rarity)}
          {row("Tier", d.tier)}
          {row("Role", d.role)}
          {row("Element", d.element)}
        </Table>
      );
    }

    case "heroRoster": {
      const facts = getCommunityFacts();
      const rows = facts.heroes;
      const tableId = "hero-roster";
      const tierOptions = ["S", "A", "B", "C"];
      return (
        <div className={spacing}>
          <TableFilter
            tableId={tableId}
            textLabel="Filter heroes"
            selectLabel="Tier"
            allLabel="All tiers"
            emptyLabel="No heroes match this filter."
            options={tierOptions}
          />
          <Table caption={caption} headers={headers} spacing="mt-3" id={tableId}>
            {rows.map((hero) => (
              <tr key={hero.name} data-filter={hero.tier}>
                <th scope="row">{hero.name}</th>
                <td>{hero.tier}</td>
                <td>{hero.rarity}</td>
                <td>{hero.role}</td>
                <td>{hero.element}</td>
                <td>{hero.skill && hero.skill !== "—" ? hero.skill : labels.noValue}</td>
                <td><Pill tone="reported" label={labels.status["single-report"] ?? labels.reported} /></td>
              </tr>
            ))}
          </Table>
        </div>
      );
    }

    case "modes": {
      const rows = [
        { mode: "Story battles", says: "Fight through the story with auto or manual battles and fire your ultimates yourself.", unknown: "Stage count, chapter rewards and exact energy costs are not published in the store records used here.", status: "official" },
        { mode: "Raids", says: "Team up for raid bosses, up to ABYSS difficulty. Raids keep their own speed even when 2x SPEED is active.", unknown: "Boss rotation, drop tables and awakening-material mapping are not published in official store text.", status: "official" },
        { mode: "World Boss", says: "A global World Boss that every server fights together.", unknown: "Spawn schedule, HP, reward brackets and entry limits are not published.", status: "official" },
        { mode: "Boss Rush", says: "Named by the listing as a boss mode.", unknown: "Run format, wave count and rewards are not published.", status: "official" },
        { mode: "Elemental Rush", says: "Named by the listing as a boss mode.", unknown: "Element rules, modifiers and rewards are not published.", status: "official" },
        { mode: "Secret Boss", says: "A secret boss named by the listing; the 2x DROPS pass text also names it as an equipment-drop source.", unknown: "Location, unlock condition and full drop table are not published.", status: "official" },
        { mode: "Infinite Mode", says: "Named by the listing as an endless mode.", unknown: "Wave rewards, scaling and reset rules are not published.", status: "official" },
        { mode: "Live duels", says: "Challenge other players to live duels.", unknown: "Matchmaking, ranking, seasons and rewards are not published.", status: "official" },
        { mode: "Guild boss", says: "Guild members take a guild boss together (guild feature named by the listing).", unknown: "Boss name, HP, mechanics, rewards and reset cadence are not published. See the Guilds page.", status: "official" },
      ];
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {rows.map((row) => (
            <tr key={row.mode}>
              <th scope="row">{row.mode}</th>
              <td>{row.says}</td>
              <td>{row.unknown}</td>
              <td><Pill tone="active" label={labels.status.official} /></td>
            </tr>
          ))}
        </Table>
      );
    }

    case "petGaps": {
      const rows = [
        { q: "Egg types and where each egg comes from", status: "not published", action: "Check the in-game hatch menu." },
        { q: "Hatch timers and hatch costs", status: "not published", action: "Verify in game before planning a grind." },
        { q: "Shiny rate or shiny method", status: "not published", action: "The listing confirms shinies exist; the rate does not have a dated public source." },
        { q: "Pet bag base cap / upgraded cap", status: "documented", action: "100 base, 200 with MORE PET STORAGE (store record)." },
        { q: "HATCH ALL availability", status: "documented", action: "Listed in the store record but not for sale as of the passes check date." },
      ];
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {rows.map((row) => (
            <tr key={row.q}>
              <th scope="row">{row.q}</th>
              <td>{row.status === "documented" ? <Pill tone="active" label={labels.status.official} /> : labels.notPublished}</td>
              <td>{row.action}</td>
            </tr>
          ))}
        </Table>
      );
    }

    case "guildFacts": {
      const rows = [
        { feature: "Guild boss", confirms: "Guild members take a guild boss together.", unknown: "Boss name, health, mechanics, reward table and reset cadence.", status: "official" },
        { feature: "Weekly quests", confirms: "Guilds have weekly quests.", unknown: "Quest list, completion targets, reset day/time and rewards.", status: "official" },
        { feature: "Guild shop", confirms: "Guilds have a guild shop.", unknown: "Currency name, stock, prices and refresh rules.", status: "official" },
        { feature: "Guild size / creation", confirms: "None published in the listing or store records used here.", unknown: "Member cap, creation cost, ranks and permissions.", status: "official" },
      ];
      return (
        <Table caption={caption} headers={headers} spacing={spacing}>
          {rows.map((row) => (
            <tr key={row.feature}>
              <th scope="row">{row.feature}</th>
              <td>{row.confirms}</td>
              <td>{row.unknown}</td>
              <td><Pill tone="active" label={labels.status.official} /></td>
            </tr>
          ))}
        </Table>
      );
    }

    case "codeChecklist": {
      const rows = getCodes()
        .filter((row) => row.status === "active")
        .map((row) => ({
          code: row.string,
          gems: row.reward.gems,
          ore: row.reward.ore,
          crestRolls: row.reward.crest_rolls,
        }));
      return (
        <CodeChecklist
          rows={rows}
          labels={{
            legend: labels.codeChecklistLegend,
            summary: labels.codeChecklistSummary,
            remaining: labels.codeChecklistRemaining,
            reset: labels.codeChecklistReset,
            saved: labels.codeChecklistSaved,
            redeemed: labels.codeChecklistRedeemed,
            gems: labels.codeChecklistGems,
            ore: labels.codeChecklistOre,
            crestRolls: labels.codeChecklistCrestRolls,
          }}
        />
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

    case "table":
      return (
        <Table
          caption={part.caption ? fillVars(part.caption, ctx.vars) : undefined}
          headers={part.headers.map((header) => fillVars(header, ctx.vars))}
          spacing={part.spacing ?? "mt-4"}
        >
          {part.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row">{fillVars(cell, ctx.vars)}</th>
                ) : (
                  <td key={j}>{fillVars(cell, ctx.vars)}</td>
                ),
              )}
            </tr>
          ))}
        </Table>
      );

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
          priority={true}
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

    case "figure":
      return (
        <div className="section-pad fade-up">
          <MediaFigure
            media={block.media}
            caption={block.caption}
            ctx={ctx}
            className="mt-0"
            sizes="(max-width: 768px) 100vw, 768px"
          />
        </div>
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
