import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { PRIMARY_GAME } from "./site";

/**
 * Readers for the frozen payloads in src/data/*.json.
 *
 * The JSON is captured from official Roblox endpoints (and dated public player
 * reports for the community rows) and must not drift: the build gate runs
 * `git diff --quiet -- src/data`. Every page reads its facts from here.
 */

export type GameSnapshot = {
  id: number;
  rootPlaceId: number;
  name: string;
  canonicalUrl: string;
  creator: {
    id: number;
    name: string;
    type: string;
    hasVerifiedBadge: boolean;
  };
  description: string;
  playing: number;
  visits: number;
  favoritedCount: number;
  maxPlayers: number;
  created: string;
  updated: string;
  genre: string;
  genre_l1: string;
  genre_l2: string;
  universeAvatarType: string;
};

export type GamesPayload = {
  checked_at: string;
  checked_tz: string;
  source: string;
  game: GameSnapshot;
};

export type GamePass = {
  id: number;
  productId: number;
  name: string;
  displayDescription: string;
  price_robux: number;
  isForSale: boolean;
  created: string;
  updated: string;
};

export type Badge = {
  id: number;
  name: string;
  displayDescription: string;
  created: string;
  awardedCount: number;
  pastDayAwardedCount: number;
  winRatePercentage: number;
  iconFile: string;
};

export type GroupSnapshot = {
  id: number;
  name: string;
  memberCount: number;
  url: string;
  note: string;
};

export type CodeRow = {
  string: string;
  reward: string;
  status: "active" | "reported" | string;
  publication_verdict: string;
  first_reported: string;
  checked_at: string;
  independent_confirmations: number;
  expired: boolean;
  reward_note: string | null;
};

export type CodesPayload = {
  checked_at: string;
  checked_tz: string;
  publication_rule: string;
  publishable_new_codes: string[];
  expired: unknown[];
  failure_cases: string[];
  redemption: {
    tier: string;
    independent_confirmations: number;
    checked_at: string;
    steps: string[];
  };
  codes: CodeRow[];
};

export type NamedAnimal = {
  name: string;
  zone: string | null;
  rarity?: string;
  status: string;
  income_report?: string | null;
  added_report?: string;
};

export type NamedZone = {
  name: string;
  number: number | null;
  status: string;
  evidence: string;
};

export type CommunityFacts = {
  checked_at: string;
  basis: string;
  zones: {
    count_official: number;
    layout_official: string;
    named: NamedZone[];
    gaps: string;
  };
  animals: {
    count_official: string;
    named: NamedAnimal[];
    gaps: string;
  };
  rarity_families_official: { name: string; evidence: string }[];
  instruments: {
    count_official: string;
    named: unknown[];
    gaps: string;
    effects_split_community: string;
  };
  mechanics: { fact: string; status: string }[];
  update_reports: { report: string; status: string; note: string }[];
};

export type MediaAsset = {
  file: string;
  type: string;
  width: number;
  height: number;
  sha256_12: string;
};

export type BadgeMediaAsset = {
  badge_id: number;
  file: string;
  width: number;
  height: number;
  sha256_12: string;
  basis: string;
};

export type MediaManifest = {
  checked_at: string;
  media: {
    gameIcon: MediaAsset;
    listingHero: MediaAsset;
    badgeIcons: BadgeMediaAsset[];
  };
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

export function getGame(): GameSnapshot {
  const game = getGamesPayload().game;
  if (String(game.rootPlaceId) !== PRIMARY_GAME.placeId) {
    throw new Error(`[data] missing place ${PRIMARY_GAME.placeId}`);
  }
  return game;
}

export function getGroupPayload() {
  return readJson<{ checked_at: string; group: GroupSnapshot }>("group.json");
}

export function getGroup(): GroupSnapshot {
  return getGroupPayload().group;
}

export function getPassesPayload() {
  return readJson<{
    checked_at: string;
    checked_tz: string;
    source: string;
    n_passes: number;
    passes: GamePass[];
  }>("game-passes.json");
}

export function getPasses(): GamePass[] {
  return getPassesPayload().passes;
}

export function getBadgesPayload() {
  return readJson<{
    checked_at: string;
    checked_tz: string;
    source: string;
    n_badges: number;
    winRate_note: string;
    badges: Badge[];
  }>("badges.json");
}

export function getBadges(): Badge[] {
  return getBadgesPayload().badges;
}

export function getCodesPayload(): CodesPayload {
  return readJson<CodesPayload>("codes.json");
}

export function getCodes(): CodeRow[] {
  return getCodesPayload().codes;
}

/** Two or more independent dated confirmations ⇒ active; anything less stays reported. */
export function codeDisplayStatus(row: CodeRow): "active" | "reported" {
  return row.status === "active" && row.independent_confirmations >= 2
    ? "active"
    : "reported";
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

/** Calendar date in UTC, e.g. "5 December 2026". */
export function formatLongDate(iso: string): string {
  const d = safeDate(iso);
  if (!d) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** Calendar date in the payload's own check calendar (CST), e.g. "4 December 2026". */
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

/** Exact record stamp in UTC, e.g. "26 Nov 2026, 08:54 UTC". */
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

/** Short UTC calendar day for a date-only stamp, e.g. "26 Nov 2026". */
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
