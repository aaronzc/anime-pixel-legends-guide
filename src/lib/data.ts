import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { PRIMARY_GAME } from "./site";

/** Frozen payload readers. JSON is captured from official Roblox endpoints and
 *  dated public reports; the build gate asserts git diff --quiet -- src/data. */

export type GamesPayload = {
  checked_at: string;
  checked_tz: string;
  source: string;
  game: {
    name: string;
    place_id: number;
    universe_id: number;
    creator: { id: number; name: string; type: string; hasVerifiedBadge?: boolean };
    genre_l1: string;
    genre_l2: string;
    max_players: number;
    avatar: string;
    visits: number;
    playing: number;
    favorited_count: number;
    created: string;
    updated: string;
    official_url: string;
    description: string;
  };
  official_facts_used?: string[];
  votes: { upVotes: number; downVotes: number };
  votes_note?: string;
};

export type GamePass = {
  pass_id: number;
  name: string;
  price_robux: number | null;
  is_for_sale: boolean;
  dev_description: string;
  created: string;
  updated: string;
  icon_file: string;
};

export type CodesPayload = {
  checked_at: string;
  checked_tz: string;
  official_listing: { checked_at: string; source: string; listing_description_contains_code_strings: boolean; note: string };
  publication_rule: string;
  publishable_new_codes: string[];
  summary: {
    n_rows: number;
    n_active: number;
    n_disputed: number;
    n_confirmed: number;
    n_single_report: number;
    active_totals: { gems: number; ore: number; crest_rolls: number };
    totals_basis: string;
  };
  redemption: { tier: string; independent_confirmations: number; checked_at: string; steps: string[] };
  codes: CodeRow[];
  expired: unknown[];
  expired_note: string;
  failure_cases: { case: string; why: string; action: string }[];
};

export type CodeRow = {
  string: string;
  status: "active" | "disputed" | "expired" | string;
  publication_verdict: "confirmed" | "single_report" | "disputed" | string;
  reward: { gems: number; ore: number; crest_rolls: number; other: number | null };
  independent_confirmations: number | null;
  first_reported: string | number;
  checked_at: string;
  expired: boolean | string;
  note: string;
};

export type HeroRow = {
  name: string;
  tier: string;
  rarity: string;
  role: string;
  element: string;
  skill: string;
  note: string;
};

export type CommunityFacts = {
  checked_at: string;
  basis: string;
  rarity_ladder_official: string;
  hero_count_claim: string;
  roster_status_label: string;
  distributions: {
    rarity: Record<string, number>;
    tier: Record<string, number>;
    element: Record<string, number>;
    role: Record<string, number>;
  };
  heroes: HeroRow[];
  mechanics: { topic: string; official: boolean; status?: string; fact: string }[];
  update_reports: { date: string; fact: string; tier: string }[];
};

export type MediaManifest = {
  checked_at: string;
  media: Record<
    string,
    {
      file: string;
      width: number;
      height: number;
      sha256_12: string;
      source_url: string;
      basis: string;
    }
  >;
  declared_none: Record<string, string>;
};

function readJson<T>(filename: string): T {
  const path = join(process.cwd(), "src", "data", filename);
  if (!existsSync(path)) throw new Error(`[data] ${filename} missing at ${path}.`);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

export function getGamesPayload(): GamesPayload {
  return readJson<GamesPayload>("games.json");
}

export function getGame(): GamesPayload["game"] {
  const game = getGamesPayload().game;
  if (String(game.place_id) !== PRIMARY_GAME.placeId) {
    throw new Error(`[data] missing place ${PRIMARY_GAME.placeId}`);
  }
  return game;
}

export function getGroupPayload() {
  return readJson<{ checked_at: string; source: string; group: { id: number; name: string; type: string; official_url: string; member_count: number | null; member_count_note: string } }>("group.json");
}

export function getGroup() {
  return getGroupPayload().group;
}

export function getPassesPayload() {
  return readJson<{ checked_at: string; checked_tz: string; source: string; n_passes: number; passes: GamePass[] }>("game-passes.json");
}

export function getPasses(): GamePass[] {
  return getPassesPayload().passes;
}

export function getBadgesPayload() {
  return readJson<{ checked_at: string; checked_tz: string; source: string; n_badges: number; note: string; badges: unknown[] }>("badges.json");
}

export function getCodesPayload(): CodesPayload {
  return readJson<CodesPayload>("codes.json");
}

export function getCodes(): CodeRow[] {
  return getCodesPayload().codes;
}

export function getCommunityFacts(): CommunityFacts {
  return readJson<CommunityFacts>("community-facts.json");
}

export function getMediaManifest(): MediaManifest {
  return readJson<MediaManifest>("media-manifest.json");
}

export function formatCount(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

function safeDate(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Calendar date in the payload's check calendar (CST), e.g. "7 December 2026". */
export function formatCstDate(iso: string): string {
  const d = safeDate(iso);
  if (!d) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** Month and year in the payload's check calendar, e.g. "December 2026". */
export function formatMonthYear(iso: string): string {
  const d = safeDate(iso);
  if (!d) return iso.slice(0, 7);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** Exact record stamp in UTC, e.g. "9 Nov 2026, 17:45 UTC". */
export function formatStamp(iso: string): string {
  const d = safeDate(iso);
  if (!d) return iso.slice(0, 16).replace("T", " ");
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  return `${day}, ${time} UTC`;
}

/** Short UTC calendar day for a date-only stamp, e.g. "03 Dec 2026". */
export function formatDayShort(iso: string): string {
  const d = safeDate(iso);
  if (!d) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}
