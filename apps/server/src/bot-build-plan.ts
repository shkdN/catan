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

function pickBestSettlement(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
): { vertexId: number; score: number } | null {
  const legal = legalSettlementVertices(
    game.graph,
    game.settlements,
    game.cities,
    game.roads,
    selfIndex,
    true,
  );
  if (legal.length === 0) return null;
  const vals = resourceValues(game, selfIndex, ctx);
  let best = legal[0]!;
  let bestScore = -Infinity;
  for (const v of legal) {
    const s = scoreSettlementVertex(game, v, selfIndex, vals, ctx);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return { vertexId: best, score: bestScore };
}

function pickBestCity(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
): { vertexId: number; score: number } | null {
  const vals = resourceValues(game, selfIndex, ctx);
  let best: number | null = null;
  let bestScore = -Infinity;
  for (const [vid, pid] of game.settlements) {
    if (pid !== selfIndex) continue;
    /** A city is worth roughly 2x the production of the settlement (production doubles). */
    const s = scoreSettlementVertex(game, vid, selfIndex, vals, ctx) * 1.6;
    if (s > bestScore) {
      bestScore = s;
      best = vid;
    }
  }
  if (best == null) return null;
  return { vertexId: best, score: bestScore };
}

function pickBestRoad(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
): { edgeId: number; score: number } | null {
  const legal = legalRoadEdges(
    game.graph,
    selfIndex,
    game.roads,
    game.settlements,
    game.cities,
    null,
  );
  if (legal.length === 0) return null;
  const vals = resourceValues(game, selfIndex, ctx);
  let best = legal[0]!;
  let bestScore = -Infinity;
  for (const e of legal) {
    const s = scoreRoadTowardExpansion(game, e, selfIndex, vals, ctx);
    if (s > bestScore) {
      bestScore = s;
      best = e;
    }
  }
  return { edgeId: best, score: bestScore };
}

/**
 * Generate all immediately-affordable build options from current hand
 * and rank them by VP gain plus long-term value.
 */
export function generateBuildOptions(
  game: GameState,
  selfIndex: number,
  hand: Hand,
  ctx: BotContext,
): BuildOption[] {
  const out: BuildOption[] = [];

  /** CITY — strongest VP option when affordable; doubles production immediately. */
  if (
    game.citiesBuilt[selfIndex]! < 4 &&
    canPay(hand, COST_CITY as Hand)
  ) {
    const c = pickBestCity(game, selfIndex, ctx);
    if (c) {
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
    const s = pickBestSettlement(game, selfIndex, ctx);
    if (s) {
      out.push({
        cmd: { type: "BUILD_SETTLEMENT", vertexId: s.vertexId },
        vp: 1,
        longTerm: s.score * 0.6,
        score: 1 * 4 + s.score * 0.6,
        remaining: pay(hand, COST_SETTLEMENT as Hand),
      });
    }
  }

  /** ROAD — only worth scoring if it heads somewhere useful. */
  if (
    game.roadsBuilt[selfIndex]! < 15 &&
    canPay(hand, COST_ROAD as Hand)
  ) {
    const r = pickBestRoad(game, selfIndex, ctx);
    if (r) {
      const myRoads = game.roadsBuilt[selfIndex] ?? 0;
      const lr = game.longestRoadPlayer;
      let lrBonus = 0;
      if (lr !== selfIndex && myRoads >= 4) lrBonus = 0.6;
      if (lr === selfIndex) lrBonus = 0.2;
      out.push({
        cmd: { type: "BUILD_ROAD", edgeId: r.edgeId },
        vp: lr !== selfIndex && myRoads + 1 >= 5 ? 1.5 : 0,
        longTerm: r.score * 0.5 + lrBonus,
        score: r.score * 0.5 + lrBonus,
        remaining: pay(hand, COST_ROAD as Hand),
      });
    }
  }

  /** DEV CARD — VP cards (1/5 chance), knights for army race, utility cards. */
  if (game.devDeck.length > 0 && canPay(hand, COST_DEV as Hand)) {
    const knightChase =
      ctx.config.chaseLargestArmy &&
      game.largestArmyPlayer !== selfIndex &&
      (game.playedKnights[selfIndex] ?? 0) >= 1
        ? 0.5
        : 0;
    /** Estimated VP = 1/5 chance * 1 + small expected longestVP from longest army. */
    const expectedVp = 0.2 + knightChase * 0.3;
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
    const combined = first.score + followScore * 0.5;
    if (!best || combined > best.combined) {
      best = { opt: first, combined };
    }
  }
  return best?.opt ?? opts[0]!;
}
