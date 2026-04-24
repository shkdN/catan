import {
  canMaritime,
  canPay,
  COST_CITY,
  COST_DEV,
  COST_ROAD,
  COST_SETTLEMENT,
  legalRoadEdges,
  legalSettlementVertices,
  pickAutoRobberHex,
  pickAutoStealVictim,
} from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { GameCommand } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import { resourceValues } from "./bot-resource-value.js";
import { scoreRoadTowardExpansion, scoreSettlementVertex } from "./bot-scoring.js";
import {
  chooseBotMainPhaseDev,
  chooseBotPreRollDev,
} from "./bot-dev.js";
import {
  chooseBotTradeOffer,
  chooseBotTradeResponse,
  resolveOwnTrade,
} from "./bot-trade.js";

export { chooseBotTradeResponse, needsTradeResponse } from "./bot-trade.js";

function pickBestSettlementVertex(
  game: GameState,
  playerIndex: number,
  legal: number[],
): number | null {
  if (legal.length === 0) return null;
  const values = resourceValues(game, playerIndex);
  let best = legal[0]!;
  let bestScore = -Infinity;
  for (const v of legal) {
    const s = scoreSettlementVertex(game, v, playerIndex, values);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return best;
}

function pickBestRoadEdge(
  game: GameState,
  playerIndex: number,
  legal: number[],
): number | null {
  if (legal.length === 0) return null;
  const values = resourceValues(game, playerIndex);
  let best = legal[0]!;
  let bestScore = -Infinity;
  for (const e of legal) {
    const s = scoreRoadTowardExpansion(game, e, playerIndex, values);
    if (s > bestScore) {
      bestScore = s;
      best = e;
    }
  }
  return best;
}

function firstMaritime(
  game: GameState,
  playerIndex: number,
): GameCommand | null {
  const { graph, resources, bank, settlements, cities } = game;
  const pr = resources[playerIndex]!;
  const values = resourceValues(game, playerIndex);
  let best: {
    cmd: Extract<GameCommand, { type: "MARITIME_TRADE" }>;
    score: number;
  } | null = null;
  for (const give of RESOURCES) {
    if (values[give] > 0.6) continue;
    for (const take of RESOURCES) {
      if (give === take) continue;
      if (values[take] <= values[give]) continue;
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
            playerIndex,
          )
        ) {
          const score = values[take] * takeAmount - values[give] * giveAmount;
          if (!best || score > best.score) {
            best = {
              cmd: { type: "MARITIME_TRADE", give, giveAmount, take, takeAmount },
              score,
            };
          }
          break;
        }
      }
    }
  }
  return best && best.score > 0 ? best.cmd : null;
}

function pickOwnedCityVertex(
  game: GameState,
  playerIndex: number,
): number | null {
  const values = resourceValues(game, playerIndex);
  let best: number | null = null;
  let bestScore = -Infinity;
  for (const [vid, pid] of game.settlements) {
    if (pid !== playerIndex) continue;
    const s = scoreSettlementVertex(game, vid, playerIndex, values);
    if (s > bestScore) {
      bestScore = s;
      best = vid;
    }
  }
  return best;
}

type BotDrainContext = {
  playerCount: number;
  isBot: readonly boolean[];
  forceResolveOwnTrade: boolean;
  alreadyOfferedThisTurn: boolean;
};

export function chooseBotCommand(
  game: GameState,
  playerIndex: number,
  ctx?: BotDrainContext,
): GameCommand | null {
  const phase = game.phase;

  if (phase === "SETUP_R1_SETTLEMENT" || phase === "SETUP_R2_SETTLEMENT") {
    const legal = legalSettlementVertices(
      game.graph,
      game.settlements,
      game.cities,
      game.roads,
      playerIndex,
      false,
    );
    const best = pickBestSettlementVertex(game, playerIndex, legal);
    if (best == null) return null;
    return { type: "PLACE_SETUP_SETTLEMENT", vertexId: best };
  }

  if (phase === "SETUP_R1_ROAD" || phase === "SETUP_R2_ROAD") {
    const v = game.lastSettlementVertex;
    if (v == null) return null;
    const legal = legalRoadEdges(
      game.graph,
      playerIndex,
      game.roads,
      game.settlements,
      game.cities,
      v,
    );
    const best = pickBestRoadEdge(game, playerIndex, legal);
    if (best == null) return null;
    return { type: "PLACE_SETUP_ROAD", edgeId: best };
  }

  if (phase === "PRE_ROLL") {
    const pre = chooseBotPreRollDev(game, playerIndex);
    if (pre) return pre;
    return { type: "ROLL_DICE" };
  }

  if (phase === "ROBBER_MOVE") {
    const hex = pickAutoRobberHex(game, playerIndex);
    if (hex == null) return null;
    return { type: "MOVE_ROBBER", hexId: hex };
  }

  if (phase === "ROBBER_STEAL") {
    const victim = pickAutoStealVictim(game, playerIndex);
    if (victim == null) return null;
    return { type: "CHOOSE_STEAL_TARGET", victimPlayerIndex: victim };
  }

  if (phase === "ROAD_BUILDING") {
    const legal = legalRoadEdges(
      game.graph,
      playerIndex,
      game.roads,
      game.settlements,
      game.cities,
      null,
    );
    const best = pickBestRoadEdge(game, playerIndex, legal);
    if (best == null) return null;
    return { type: "BUILD_ROAD", edgeId: best };
  }

  if (phase === "MAIN") {
    const o = game.tradeOffer;
    if (o) {
      if (o.from === playerIndex) {
        const playerCount = ctx?.playerCount ?? game.playerCount;
        const isBot = ctx?.isBot ?? new Array(playerCount).fill(false);
        const force = ctx?.forceResolveOwnTrade ?? false;
        return resolveOwnTrade(game, playerIndex, playerCount, isBot, force);
      }
      const resp = chooseBotTradeResponse(game, playerIndex);
      if (resp) return resp;
    }

    const dev = chooseBotMainPhaseDev(game, playerIndex);
    if (dev) return dev;

    const res = game.resources[playerIndex]!;
    const legalSettle = legalSettlementVertices(
      game.graph,
      game.settlements,
      game.cities,
      game.roads,
      playerIndex,
      true,
    );
    if (canPay(res, COST_SETTLEMENT) && legalSettle.length > 0) {
      const best = pickBestSettlementVertex(game, playerIndex, legalSettle);
      if (best != null) return { type: "BUILD_SETTLEMENT", vertexId: best };
    }

    if (canPay(res, COST_CITY)) {
      const cityVertex = pickOwnedCityVertex(game, playerIndex);
      if (cityVertex != null) return { type: "BUILD_CITY", vertexId: cityVertex };
    }

    const legalRoad = legalRoadEdges(
      game.graph,
      playerIndex,
      game.roads,
      game.settlements,
      game.cities,
      null,
    );
    if (canPay(res, COST_ROAD) && legalRoad.length > 0) {
      const best = pickBestRoadEdge(game, playerIndex, legalRoad);
      if (best != null) return { type: "BUILD_ROAD", edgeId: best };
    }

    if (canPay(res, COST_DEV) && game.devDeck.length > 0) {
      return { type: "BUY_DEV_CARD" };
    }

    const m = firstMaritime(game, playerIndex);
    if (m) return m;

    if (!ctx?.alreadyOfferedThisTurn) {
      const offer = chooseBotTradeOffer(game, playerIndex);
      if (offer) return offer;
    }

    return { type: "END_TURN" };
  }

  return null;
}
