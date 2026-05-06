import {
  canPay,
  COST_CITY,
  COST_DEV,
  COST_ROAD,
  COST_SETTLEMENT,
  legalRoadEdges,
  legalSettlementVertices,
} from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { GameCommand, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { BotContext } from "./bot-context.js";
import { resourceValues } from "./bot-resource-value.js";
import {
  roadIsWorthBuilding,
  scoreRoadTowardExpansion,
  scoreSettlementVertex,
} from "./bot-scoring.js";

type Hand = Record<Resource, number>;

function copyHand(h: Hand): Hand {
  return { ...h };
}

function pay(h: Hand, cost: Hand): Hand {
  const r = copyHand(h);
  for (const k of RESOURCES) r[k] = (r[k] ?? 0) - (cost[k] ?? 0);
  return r;
}

export type BuildOption = {
  cmd: GameCommand;
  /** Estimated VP gained immediately (settle/city +1, dev +0.4 for VP-card chance + army). */
  vp: number;
  /** Long-term value (income, board lock-in, longest road). */
  longTerm: number;
  /** Total score = vp * 4 + longTerm. */
  score: number;
  /** Resources after applying this build. */
  remaining: Hand;
};

function pickTopSettlements(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
  topK: number,
): Array<{ vertexId: number; score: number }> {
  const legal = legalSettlementVertices(
    game.graph,
    game.settlements,
    game.cities,
    game.roads,
    selfIndex,
    true,
  );
  if (legal.length === 0) return [];
  const vals = resourceValues(game, selfIndex, ctx);
  const scored = legal.map((v) => ({
    vertexId: v,
    score: scoreSettlementVertex(game, v, selfIndex, vals, ctx),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(1, topK));
}

function pickTopCities(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
  topK: number,
): Array<{ vertexId: number; score: number }> {
  const vals = resourceValues(game, selfIndex, ctx);
  const scored: Array<{ vertexId: number; score: number }> = [];
  for (const [vid, pid] of game.settlements) {
    if (pid !== selfIndex) continue;
    /** A city doubles production at this vertex; weight pip-value heavily. */
    scored.push({
      vertexId: vid,
      score: scoreSettlementVertex(game, vid, selfIndex, vals, ctx) * 1.65,
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(1, topK));
}

/** Pick the top-K roads that are actually worth building (gated by roadIsWorthBuilding). */
function pickTopRoads(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
  topK: number,
): Array<{ edgeId: number; score: number }> {
  const legal = legalRoadEdges(
    game.graph,
    selfIndex,
    game.roads,
    game.settlements,
    game.cities,
    null,
  );
  if (legal.length === 0) return [];
  const vals = resourceValues(game, selfIndex, ctx);
  const scored: Array<{ edgeId: number; score: number }> = [];
  for (const e of legal) {
    if (!roadIsWorthBuilding(game, e, selfIndex, ctx)) continue;
    scored.push({
      edgeId: e,
      score: scoreRoadTowardExpansion(game, e, selfIndex, vals, ctx),
    });
  }
  if (scored.length === 0) return [];
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(1, topK));
}

/**
 * Estimate the VP-card share of the dev deck (based on what's been seen
 * and the standard deck composition: 14 knights, 5 VP, 2 each of mono/yop/rb).
 * The bank only tells us deck size, not composition, so we approximate.
 */
function estimatedVpCardChance(game: GameState): number {
  const remaining = game.devDeck.length;
  if (remaining <= 0) return 0;
  /** Standard deck = 25 cards; 5 VP. As cards are drawn we don't know which kinds left. */
  const baseRate = 5 / 25;
  /** Slight adjustment: late game (small deck) may skew either way; use baseline. */
  return baseRate;
}

/**
 * Generate all immediately-affordable build options from current hand
 * and rank them by VP gain plus long-term value.
 *
 * `topK` controls how many alternative settlements/cities/roads to include
 * per kind. The default `topK = 1` matches the original heuristic behavior.
 * MCTS calls this with `topK = 2` to widen the candidate set.
 */
export function generateBuildOptions(
  game: GameState,
  selfIndex: number,
  hand: Hand,
  ctx: BotContext,
  topK = 1,
): BuildOption[] {
  const out: BuildOption[] = [];

  /** CITY — strongest VP option when affordable; doubles production immediately. */
  if (
    game.citiesBuilt[selfIndex]! < 4 &&
    canPay(hand, COST_CITY as Hand)
  ) {
    for (const c of pickTopCities(game, selfIndex, ctx, topK)) {
      out.push({
        cmd: { type: "BUILD_CITY", vertexId: c.vertexId },
        vp: 1,
        longTerm: c.score * 0.6,
        score: 1 * 4 + c.score * 0.6,
        remaining: pay(hand, COST_CITY as Hand),
      });
    }
  }

  /** SETTLEMENT — +1 VP and a fresh income source. */
  if (
    game.settlementsBuilt[selfIndex]! < 5 &&
    canPay(hand, COST_SETTLEMENT as Hand)
  ) {
    for (const s of pickTopSettlements(game, selfIndex, ctx, topK)) {
      out.push({
        cmd: { type: "BUILD_SETTLEMENT", vertexId: s.vertexId },
        vp: 1,
        longTerm: s.score * 0.6,
        score: 1 * 4 + s.score * 0.6,
        remaining: pay(hand, COST_SETTLEMENT as Hand),
      });
    }
  }

  /** ROAD — only if it grabs longest road or unlocks a settlement we'll take. */
  if (
    game.roadsBuilt[selfIndex]! < 15 &&
    canPay(hand, COST_ROAD as Hand)
  ) {
    const myRoads = game.roadsBuilt[selfIndex] ?? 0;
    const lr = game.longestRoadPlayer;
    let lrBonus = 0;
    if (lr !== selfIndex && myRoads >= 4) lrBonus = 0.6;
    if (lr === selfIndex) lrBonus = 0.2;
    const lrVp = lr !== selfIndex && myRoads + 1 >= 5 ? 1.5 : 0;
    for (const r of pickTopRoads(game, selfIndex, ctx, topK)) {
      out.push({
        cmd: { type: "BUILD_ROAD", edgeId: r.edgeId },
        vp: lrVp,
        longTerm: r.score * 0.5 + lrBonus,
        score: lrVp * 4 + r.score * 0.5 + lrBonus,
        remaining: pay(hand, COST_ROAD as Hand),
      });
    }
  }

  /** DEV CARD — VP cards (estimated chance), knights for army race, utility cards. */
  if (game.devDeck.length > 0 && canPay(hand, COST_DEV as Hand)) {
    const knightChase =
      ctx.config.chaseLargestArmy &&
      game.largestArmyPlayer !== selfIndex &&
      (game.playedKnights[selfIndex] ?? 0) >= 1
        ? 0.5
        : 0;
    const vpChance = estimatedVpCardChance(game);
    /** Endgame: a hidden VP card may close the game; weigh higher. */
    const endgameBoost = ctx.endGame ? 0.2 : 0;
    const expectedVp = vpChance + endgameBoost + knightChase * 0.2;
    out.push({
      cmd: { type: "BUY_DEV_CARD" },
      vp: expectedVp,
      longTerm: 0.6 + knightChase,
      score: expectedVp * 4 + 0.6 + knightChase,
      remaining: pay(hand, COST_DEV as Hand),
    });
  }

  out.sort((a, b) => b.score - a.score);
  return out;
}

/**
 * Look one step ahead: what's the best single buy I can make right now,
 * possibly chained with a follow-up buy after the first?
 */
export function chooseBestBuild(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
): BuildOption | null {
  const hand = copyHand(game.resources[selfIndex]!);
  const opts = generateBuildOptions(game, selfIndex, hand, ctx);
  if (opts.length === 0) return null;
  if (!ctx.config.useBuildLookahead) return opts[0]!;

  /** Try chaining a second buy after each first option. */
  let best: { opt: BuildOption; combined: number } | null = null;
  for (const first of opts) {
    const followUps = generateBuildOptions(
      game,
      selfIndex,
      first.remaining,
      ctx,
    );
    const followScore = followUps[0]?.score ?? 0;
    const combined = first.score + followScore * 0.55;
    if (!best || combined > best.combined) {
      best = { opt: first, combined };
    }
  }
  return best?.opt ?? opts[0]!;
}
