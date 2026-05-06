import {
  canMaritime,
  legalRoadEdges,
  legalSettlementVertices,
} from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { GameCommand } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { BotDifficulty } from "./bot-config.js";
import { botConfigFor } from "./bot-config.js";
import { buildBotContext, type BotContext } from "./bot-context.js";
import { chooseBestBuild } from "./bot-build-plan.js";
import { chooseRobberHex, chooseStealVictim } from "./bot-robber.js";
import {
  resourceValues,
  valueOfBundle,
} from "./bot-resource-value.js";
import {
  scoreRoadTowardExpansion,
  scoreSettlementVertex,
} from "./bot-scoring.js";
import {
  chooseBotMainPhaseDev,
  chooseBotPreRollDev,
} from "./bot-dev.js";
import {
  chooseBotTradeOffer,
  chooseBotTradeResponse,
  resolveOwnTrade,
} from "./bot-trade.js";
import {
  mctsContextForMain,
  mctsContextForSetup,
  mctsPickMainAction,
  mctsPickSetupVertex,
} from "./bot-mcts.js";

export {
  chooseBotTradeResponse,
  needsTradeResponse,
} from "./bot-trade.js";
export { chooseBotDiscard } from "./bot-discard.js";
export type { BotDifficulty } from "./bot-config.js";

function pickBestSettlementVertex(
  game: GameState,
  selfIndex: number,
  legal: number[],
  ctx: BotContext,
): number | null {
  if (legal.length === 0) return null;
  const values = resourceValues(game, selfIndex, ctx);
  let best = legal[0]!;
  let bestScore = -Infinity;
  for (const v of legal) {
    const s = scoreSettlementVertex(game, v, selfIndex, values, ctx);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return best;
}

function pickBestRoadEdge(
  game: GameState,
  selfIndex: number,
  legal: number[],
  ctx: BotContext,
): number | null {
  if (legal.length === 0) return null;
  const values = resourceValues(game, selfIndex, ctx);
  let best = legal[0]!;
  let bestScore = -Infinity;
  for (const e of legal) {
    const s = scoreRoadTowardExpansion(game, e, selfIndex, values, ctx);
    if (s > bestScore) {
      bestScore = s;
      best = e;
    }
  }
  return best;
}

/**
 * Enumerate maritime trade options ranked by score, after the same legality
 * and value checks the heuristic uses. Exposed so MCTS can take the top-K
 * as candidates; `bestMaritime` calls this with K=1 for the heuristic path.
 */
export function topMaritimeTrades(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
  K: number,
): Array<{ cmd: Extract<GameCommand, { type: "MARITIME_TRADE" }>; score: number }> {
  const { graph, resources, bank, settlements, cities } = game;
  const pr = resources[selfIndex]!;
  const values = resourceValues(game, selfIndex, ctx);

  /** When the hand is bloated (>7 cards), be more aggressive about converting surplus. */
  const handSize = ctx.hands[selfIndex] ?? 0;
  const overhanded = handSize > 7;

  const options: Array<{
    cmd: Extract<GameCommand, { type: "MARITIME_TRADE" }>;
    score: number;
  }> = [];

  for (const give of RESOURCES) {
    /** Don't trade away high-value resources unless we have a true surplus. */
    const hasSurplus = (pr[give] ?? 0) >= 4;
    if (!hasSurplus && values[give] > 0.85) continue;
    for (const take of RESOURCES) {
      if (give === take) continue;
      if (values[take] <= values[give] - 0.05) continue;
      for (const [giveAmount, takeAmount] of [
        [2, 1],
        [3, 1],
        [4, 1],
      ] as const) {
        if (
          canMaritime(
            graph,
            pr,
            bank,
            give,
            giveAmount,
            take,
            takeAmount,
            settlements,
            cities,
            selfIndex,
          )
        ) {
          let score = values[take] * takeAmount - values[give] * giveAmount;
          if (giveAmount === 2) score += 0.15;
          if (overhanded) score += 0.25;
          options.push({
            cmd: {
              type: "MARITIME_TRADE",
              give,
              giveAmount,
              take,
              takeAmount,
            },
            score,
          });
          break;
        }
      }
    }
  }

  let minScore = ctx.config.difficulty !== "easy" ? 0.3 : -0.05;
  if (overhanded) minScore = -0.1;
  options.sort((a, b) => b.score - a.score);
  return options.filter((o) => o.score > minScore).slice(0, Math.max(1, K));
}

function bestMaritime(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
): GameCommand | null {
  return topMaritimeTrades(game, selfIndex, ctx, 1)[0]?.cmd ?? null;
}

export type BotDrainContext = {
  playerCount: number;
  isBot: readonly boolean[];
  forceResolveOwnTrade: boolean;
  alreadyOfferedThisTurn: boolean;
  difficulty?: BotDifficulty;
  /** When set, skip MCTS branches in `chooseBotCommand` (recursion guard for rollouts). */
  suppressRollouts?: boolean;
  /** When set, skip player-to-player trade offers (rollout simplification). */
  suppressTradeOffers?: boolean;
  /** Optional abort signal so MCTS can cut off if a user action lands mid-decision. */
  signal?: AbortSignal;
};

export function chooseBotCommand(
  game: GameState,
  selfIndex: number,
  ctx?: BotDrainContext,
): GameCommand | null {
  const phase = game.phase;
  const config = botConfigFor(ctx?.difficulty);
  const botCtx = buildBotContext(game, selfIndex, config);

  if (phase === "SETUP_R1_SETTLEMENT" || phase === "SETUP_R2_SETTLEMENT") {
    const legal = legalSettlementVertices(
      game.graph,
      game.settlements,
      game.cities,
      game.roads,
      selfIndex,
      false,
    );
    if (config.useRollouts && !ctx?.suppressRollouts) {
      const mctsCtx = mctsContextForSetup(config, ctx?.signal);
      const v = mctsPickSetupVertex(game, selfIndex, botCtx, legal, mctsCtx);
      if (v != null) return { type: "PLACE_SETUP_SETTLEMENT", vertexId: v };
    }
    const best = pickBestSettlementVertex(game, selfIndex, legal, botCtx);
    if (best == null) return null;
    return { type: "PLACE_SETUP_SETTLEMENT", vertexId: best };
  }

  if (phase === "SETUP_R1_ROAD" || phase === "SETUP_R2_ROAD") {
    const v = game.lastSettlementVertex;
    if (v == null) return null;
    const legal = legalRoadEdges(
      game.graph,
      selfIndex,
      game.roads,
      game.settlements,
      game.cities,
      v,
    );
    const best = pickBestRoadEdge(game, selfIndex, legal, botCtx);
    if (best == null) return null;
    return { type: "PLACE_SETUP_ROAD", edgeId: best };
  }

  if (phase === "PRE_ROLL") {
    const pre = chooseBotPreRollDev(game, selfIndex, botCtx);
    if (pre) return pre;
    return { type: "ROLL_DICE" };
  }

  if (phase === "ROBBER_MOVE") {
    const hex = chooseRobberHex(game, selfIndex, botCtx);
    if (hex == null) return null;
    return { type: "MOVE_ROBBER", hexId: hex };
  }

  if (phase === "ROBBER_STEAL") {
    const victim = chooseStealVictim(game, selfIndex, botCtx);
    if (victim == null) return null;
    return { type: "CHOOSE_STEAL_TARGET", victimPlayerIndex: victim };
  }

  if (phase === "ROAD_BUILDING") {
    const legal = legalRoadEdges(
      game.graph,
      selfIndex,
      game.roads,
      game.settlements,
      game.cities,
      null,
    );
    const best = pickBestRoadEdge(game, selfIndex, legal, botCtx);
    if (best == null) return null;
    return { type: "BUILD_ROAD", edgeId: best };
  }

  if (phase === "MAIN") {
    const o = game.tradeOffer;
    if (o) {
      if (o.from === selfIndex) {
        const playerCount = ctx?.playerCount ?? game.playerCount;
        const isBot = ctx?.isBot ?? new Array(playerCount).fill(false);
        const force = ctx?.forceResolveOwnTrade ?? false;
        return resolveOwnTrade(
          game,
          selfIndex,
          playerCount,
          isBot,
          force,
          config,
        );
      }
      const resp = chooseBotTradeResponse(game, selfIndex, config);
      if (resp) return resp;
    }

    const dev = chooseBotMainPhaseDev(game, selfIndex, botCtx);
    if (dev) return dev;

    /**
     * Hard/AI bots delegate the build/maritime/end-turn decision to MCTS;
     * easy bots and any rollout-internal call (suppressRollouts) take the
     * heuristic path. If MCTS returns END_TURN, give the heuristic trade
     * offer one chance before actually ending the turn (a free move that
     * may set up a future buy).
     */
    if (config.useRollouts && !ctx?.suppressRollouts) {
      const mctsCtx = mctsContextForMain(config, ctx?.signal);
      const mctsCmd = mctsPickMainAction(game, selfIndex, botCtx, mctsCtx);
      if (mctsCmd) {
        if (mctsCmd.type === "END_TURN") {
          if (!ctx?.suppressTradeOffers && !ctx?.alreadyOfferedThisTurn) {
            const offer = chooseBotTradeOffer(game, selfIndex, config);
            if (offer) return offer;
          }
          return mctsCmd;
        }
        return mctsCmd;
      }
      /** MCTS budget exhausted with no candidate — fall through to heuristic. */
    }

    /** Heuristic fallback (also the easy-mode path). */
    const buy = chooseBestBuild(game, selfIndex, botCtx);
    if (buy) {
      if (buy.cmd.type === "BUY_DEV_CARD") {
        /** Don't burn dev when our hand is bloated — push us toward building / trading first. */
        const handSize = botCtx.hands[selfIndex] ?? 0;
        if (handSize <= 7 || botCtx.config.difficulty === "easy") {
          return buy.cmd;
        }
      } else {
        return buy.cmd;
      }
    }

    /** Maritime trade if it improves our buy progress. */
    const m = bestMaritime(game, selfIndex, botCtx);
    if (m) return m;

    /** Player-to-player offer once per turn. */
    if (!ctx?.suppressTradeOffers && !ctx?.alreadyOfferedThisTurn) {
      const offer = chooseBotTradeOffer(game, selfIndex, config);
      if (offer) return offer;
    }

    return { type: "END_TURN" };
  }

  return null;
}

/** Re-export for tests / external callers that want to estimate value. */
export { resourceValues, valueOfBundle };
