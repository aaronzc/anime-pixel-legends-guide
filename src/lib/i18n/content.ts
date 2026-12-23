import {
  formatCount,
  formatCstDate,
  formatMonthYear,
  getCodesPayload,
  getCommunityFacts,
  getGame,
  getGamesPayload,
  getGroup,
  getPasses,
  getPassesPayload,
} from "@/lib/data";
import type { Dictionary } from "@/lib/i18n/messages/types";
import { PRIMARY_GAME } from "@/lib/site";

type GamePayload = {
  checked_at: string;
  game: {
    name: string;
    place_id: number;
    universe_id: number;
    creator: { id: number; name: string; type: string };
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
  };
  votes: { upVotes: number; downVotes: number };
};

type PassPayload = {
  name: string;
  price_robux: number | null;
  is_for_sale: boolean;
  dev_description?: string;
};

type CodesShape = {
  checked_at: string;
  summary: {
    n_rows: number;
    n_active: number;
    n_disputed: number;
    n_confirmed: number;
    n_single_report: number;
    active_totals: { gems: number; ore: number; crest_rolls: number };
  };
  codes: { string: string; status: string; publication_verdict: string }[];
};

type FactsShape = {
  checked_at: string;
  heroes: unknown[];
};

/**
 * Facts live once in src/data/*.json. Dictionary copy fills {tokens} at render.
 * Every count below is derived from payload arrays, never typed by hand.
 */
export function buildVars(dict: Dictionary): Record<string, string | number> {
  const gamePayload = getGamesPayload() as unknown as GamePayload;
  const game = getGame() as unknown as GamePayload["game"];
  const group = getGroup();
  const facts = getCommunityFacts() as unknown as FactsShape;
  const codesPayload = getCodesPayload() as unknown as CodesShape;
  const codes = codesPayload.codes;
  const passes = getPasses() as unknown as PassPayload[];

  const active = codes.filter((c) => c.status === "active");
  const confirmed = codes.filter((c) => c.publication_verdict === "confirmed");
  const singleReport = codes.filter((c) => c.publication_verdict === "single_report");
  const disputed = codes.filter((c) => c.status === "disputed");
  const expired = codes.filter((c) => c.status === "expired");

  const totals = codesPayload.summary.active_totals;

  const forSale = passes
    .filter((p) => p.is_for_sale)
    .slice()
    .sort((a, b) => (a.price_robux ?? 0) - (b.price_robux ?? 0));
  const priceOf = (name: string) =>
    passes.find((p) => p.name === name)?.price_robux ?? 0;

  const notForSale = passes.find((p) => !p.is_for_sale);

  const votesUp = gamePayload.votes.upVotes;
  const votesDown = gamePayload.votes.downVotes;
  const totalVotes = votesUp + votesDown;
  const checkedMs = new Date(gamePayload.checked_at).getTime();
  const createdMs = new Date(game.created).getTime();
  const daysLive =
    Number.isFinite(checkedMs) && Number.isFinite(createdMs)
      ? Math.max(1, Math.round((checkedMs - createdMs) / 86_400_000))
      : 0;

  const petPass = passes.find((p) => p.name === "MORE PET STORAGE");
  const gearPass = passes.find((p) => p.name === "BIGGER BAG");
  const petMatch = petPass?.dev_description?.match(
    /hold up to (\d+) pets instead of (\d+)/i,
  );
  const gearMatch = gearPass?.dev_description?.match(
    /\+(\d+) gear bag slots \((\d+) in all\)/i,
  );
  const petBagUpgraded = petMatch ? Number(petMatch[1]) : 0;
  const petBagBase = petMatch ? Number(petMatch[2]) : 0;
  const petBagAdded = petBagUpgraded - petBagBase;
  const gearBagUpgraded = gearMatch ? Number(gearMatch[2]) : 0;
  const gearBagAdded = gearMatch ? Number(gearMatch[1]) : 0;
  const gearBagBase = gearBagUpgraded - gearBagAdded;
  const bagSlotRatio =
    petBagAdded > 0 ? (gearBagAdded / petBagAdded).toFixed(1) : "—";

  return {
    siteName: dict.common.siteName,
    gameName: PRIMARY_GAME.name,
    creator: PRIMARY_GAME.creator,
    placeId: PRIMARY_GAME.placeId,
    universeId: PRIMARY_GAME.universeId,
    groupId: PRIMARY_GAME.groupId,
    playUrl: PRIMARY_GAME.officialPlayUrl,
    groupUrl: PRIMARY_GAME.officialGroupUrl,
    groupName: group.name,
    genreSlash: `${game.genre_l1} / ${game.genre_l2}`,
    maxPlayers: game.max_players,
    avatar: game.avatar,
    playing: formatCount(game.playing),
    visits: formatCount(game.visits),
    favourites: formatCount(game.favorited_count),
    votesUp: formatCount(gamePayload.votes.upVotes),
    votesDown: formatCount(gamePayload.votes.downVotes),
    gameCreated: formatCstDate(game.created),
    gameUpdated: formatCstDate(game.updated),
    checkedDate: formatCstDate(gamePayload.checked_at),
    checkedMonth: formatMonthYear(gamePayload.checked_at),
    codesDate: formatCstDate(codesPayload.checked_at),
    codesMonth: formatMonthYear(codesPayload.checked_at),
    passesDate: formatCstDate(
      (getPassesPayload() as unknown as { checked_at: string }).checked_at,
    ),
    factsDate: formatCstDate(facts.checked_at),
    codeCount: codes.length,
    activeCodeCount: active.length,
    confirmedCodeCount: confirmed.length,
    singleReportCodeCount: singleReport.length,
    disputedCodeCount: disputed.length,
    expiredCodeCount: expired.length,
    activeGems: formatCount(totals.gems),
    activeOre: formatCount(totals.ore),
    activeCrestRolls: formatCount(totals.crest_rolls),
    passCount: passes.length,
    passForSaleCount: forSale.length,
    passNotForSaleCount: passes.length - forSale.length,
    cheapestPass: forSale[0]?.name ?? "",
    cheapestPassPrice: forSale[0]?.price_robux ?? 0,
    secondCheapestPass: forSale[1]?.name ?? "",
    secondCheapestPassPrice: forSale[1]?.price_robux ?? 0,
    cheapestFirstPairPrice:
      (forSale[0]?.price_robux ?? 0) + (forSale[1]?.price_robux ?? 0),
    allForSaleTotal: formatCount(forSale.reduce((sum, p) => sum + (p.price_robux ?? 0), 0)),
    vipPrice: priceOf("VIP"),
    crestRollPrice: priceOf("INSTANT CREST ROLL"),
    skipSummonPrice: priceOf("SKIP SUMMON ANIMATION"),
    speedPrice: priceOf("2x SPEED"),
    biggerBagPrice: priceOf("BIGGER BAG"),
    petStoragePrice: priceOf("MORE PET STORAGE"),
    dropsPrice: priceOf("2x DROPS"),
    notForSalePass: notForSale?.name ?? "",
    heroCount: (facts.heroes as unknown[]).length,
    visitsPerPlayer:
      game.playing > 0 ? (game.visits / game.playing).toFixed(1) : "—",
    favouritesPer1k:
      game.visits > 0
        ? ((game.favorited_count / game.visits) * 1000).toFixed(2)
        : "—",
    approvalShare:
      totalVotes > 0 ? `${((votesUp / totalVotes) * 100).toFixed(1)}%` : "—",
    daysLive,
    petBagBase: formatCount(petBagBase),
    petBagUpgraded: formatCount(petBagUpgraded),
    petBagAdded: formatCount(petBagAdded),
    gearBagBase: formatCount(gearBagBase),
    gearBagUpgraded: formatCount(gearBagUpgraded),
    gearBagAdded: formatCount(gearBagAdded),
    bagSlotRatio,
  };
}
