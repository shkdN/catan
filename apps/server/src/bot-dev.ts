import {
  COST_CITY,
  COST_SETTLEMENT,
  legalRoadEdges,
  legalSettlementVertices,
  totalCards,
} from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { DevCardKind, GameCommand, Resource, Terrain } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import { botConfigFor } from "./bot-config.js";
import { buildBotContext, type BotContext } from "./bot-context.js";
import { resourceValues, valueOfBundle } from "./bot-resource-value.js";
import { chooseRobberHex } from "./bot-robber.js";
import { pipWeight } from "./bot-scoring.js";

function findPlayableDevCard(
  game: GameState,
  pi: number,
  kind: DevCardKind,
): number | null {
  const hand = game.devHands[pi] ?? [];
  for (let i = 0; i < hand.length; i++) {
    const c = hand[i]!;
    if (c.kind !== kind) continue;
    if (c.boughtOnTurn === game.turnNumber) continue;
    return i;
  }
  return null;
}

function robberOnOwnHex(game: GameState, pi: number): boolean {
  const verts = game.graph.hexVertices[game.robberHex] ?? [];
  for (const v of verts) {
    if (game.settlements.get(v) === pi || game.cities.get(v) === pi) return true;
  }
  return false;
}

export function chooseBotPreRollDev(
  game: GameState,
  pi: number,
  ctxOrUndefined?: BotContext,
): GameCommand | null {
  if (game.phase !== "PRE_ROLL") return null;
  if (game.devPlayedThisTurn) return null;
  const idx = findPlayableDevCard(game, pi, "knight");
  if (idx == null) return null;

  /** Defensive: robber sits on us — clear it before rolling. */
  if (robberOnOwnHex(game, pi)) {
    return { type: "PLAY_DEV_BEFORE_ROLL", handIndex: idx };
  }
  /** Aggressive: there's a juicy steal target we can move robber to. */
  if (ctxOrUndefined && hasJuicyKnightTarget(game, pi, ctxOrUndefined)) {
    return { type: "PLAY_DEV_BEFORE_ROLL", handIndex: idx };
  }
  return null;
}

function hasJuicyKnightTarget(
  game: GameState,
  pi: number,
  ctx: BotContext,
): boolean {
  /** A "juicy" target = a hex with an opponent on it whose hand is rich AND
   *  the hex is high-pip. Specifically: opponent ≥ 4 cards on a 6/8 or red number,
   *  or the hex touches the leader on any productive number.
   */
  for (let h = 0; h < game.graph.hexCount; h++) {
    if (h === game.robberHex) continue;
    const t = game.terrain[h] as Terrain | undefined;
    if (!t || t === "desert") continue;
    const num = game.number[h] ?? null;
    const pw = pipWeight(num);
    if (pw < 3) continue;
    let touchesSelf = false;
    for (const v of game.graph.hexVertices[h] ?? []) {
      if (game.settlements.get(v) === pi || game.cities.get(v) === pi) {
        touchesSelf = true;
        break;
      }
    }
    if (touchesSelf) continue;
    for (const v of game.graph.hexVertices[h] ?? []) {
      const owner = game.settlements.get(v) ?? game.cities.get(v);
      if (owner === undefined || owner === pi) continue;
      const cards = totalCards(game.resources[owner]!);
      const isLeader = ctx.leader === owner;
      if (isLeader && cards >= 1 && pw >= 3) return true;
      if (cards >= 4 && pw >= 4) return true;
      if (cards >= 6) return true;
    }
  }
  return false;
}

function bestMonopolyResource(
  game: GameState,
  pi: number,
  ctx: BotContext,
): { r: Resource; gain: number } | null {
  const myValues = resourceValues(game, pi, ctx);
  let best: { r: Resource; gain: number; weighted: number } | null = null;
  for (const r of RESOURCES) {
    let gain = 0;
    for (let p = 0; p < game.playerCount; p++) {
      if (p === pi) continue;
      gain += game.resources[p]?.[r] ?? 0;
    }
    if (gain === 0) continue;
    const weighted = gain * (1 + myValues[r] * 0.6);
    if (!best || weighted > best.weighted) best = { r, gain, weighted };
  }
  if (!best) return null;
  if (best.gain < ctx.config.monopolyMinGain) return null;
  return { r: best.r, gain: best.gain };
}

/** Pick two YOP cards that immediately complete a high-value buy. */
function bestYopPicks(
  game: GameState,
  pi: number,
  ctx: BotContext,
): { picks: [Resource, Resource]; immediateBuy: boolean } | null {
  const have = { ...game.resources[pi]! };
  const bank = game.bank;
  const values = resourceValues(game, pi, ctx);

  const targets: Record<Resource, number>[] = [];
  /** Try to enable a city or a settlement first — these are pure VP. */
  if ((game.citiesBuilt[pi] ?? 0) < 4) {
    /** Has at least one settlement to upgrade. */
    let ownsSettle = false;
    for (const [, p] of game.settlements) {
      if (p === pi) {
        ownsSettle = true;
        break;
      }
    }
    if (ownsSettle) targets.push(COST_CITY as Record<Resource, number>);
  }
  if ((game.settlementsBuilt[pi] ?? 0) < 5) {
    const legal = legalSettlementVertices(
      game.graph,
      game.settlements,
      game.cities,
      game.roads,
      pi,
      true,
    );
    if (legal.length > 0) targets.push(COST_SETTLEMENT as Record<Resource, number>);
  }

  for (const t of targets) {
    const need: Resource[] = [];
    for (const r of RESOURCES) {
      const gap = (t[r] ?? 0) - (have[r] ?? 0);
      for (let k = 0; k < gap; k++) need.push(r);
    }
    if (need.length === 0) continue;
    if (need.length > 2) continue;
    const a = need[0]!;
    const b = need[1] ?? a;
    if (a === b) {
      if ((bank[a] ?? 0) < 2) continue;
    } else {
      if ((bank[a] ?? 0) < 1 || (bank[b] ?? 0) < 1) continue;
    }
    return { picks: [a, b], immediateBuy: true };
  }

  /** Fallback: pick two highest-value resources we can take from the bank. */
  const order = [...RESOURCES].sort((x, y) => values[y] - values[x]);
  const picks: Resource[] = [];
  const taken = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 } as Record<
    Resource,
    number
  >;
  for (const r of order) {
    while (
      picks.length < 2 &&
      (bank[r] ?? 0) - taken[r] > 0 &&
      values[r] >= 0.55
    ) {
      picks.push(r);
      taken[r]++;
    }
    if (picks.length >= 2) break;
  }
  if (picks.length < 2) return null;
  return { picks: [picks[0]!, picks[1]!], immediateBuy: false };
}

function hasUsefulRoadOptions(game: GameState, pi: number): boolean {
  if ((game.roadsBuilt[pi] ?? 0) >= 14) return false;
  const legal = legalRoadEdges(
    game.graph,
    pi,
    game.roads,
    game.settlements,
    game.cities,
    null,
  );
  return legal.length > 0;
}

function shouldPlayRoadBuilding(
  game: GameState,
  pi: number,
  ctx: BotContext,
): boolean {
  if (!hasUsefulRoadOptions(game, pi)) return false;
  if (!ctx.config.smartRoadBuilding) return true;

  /** Trigger 1: longest road grab. */
  const myRoads = game.roadsBuilt[pi] ?? 0;
  if (game.longestRoadPlayer !== pi && myRoads + 2 >= 5) return true;
  /** Trigger 2: opens a top-tier settlement spot we can't otherwise reach this turn. */
  /** Approximate: if any legal settlement vertex exists we wouldn't reach without 2 roads, prefer to play. */
  const couldBuildSettleNow =
    legalSettlementVertices(
      game.graph,
      game.settlements,
      game.cities,
      game.roads,
      pi,
      true,
    ).length > 0;
  if (!couldBuildSettleNow && myRoads <= 12) return true;
  return false;
}

function shouldPlayKnight(
  game: GameState,
  pi: number,
  ctx: BotContext,
): boolean {
  /** Defensive: clear robber sitting on our hex. */
  if (robberOnOwnHex(game, pi)) return true;
  /** Offensive: there's a high-value steal target on the board. */
  if (hasJuicyKnightTarget(game, pi, ctx)) return true;
  if (!ctx.config.chaseLargestArmy) return false;
  /** Army chase: play if doing so puts us at or above the leader. */
  const knights = game.playedKnights[pi] ?? 0;
  const armyHolder = game.largestArmyPlayer;
  if (armyHolder === pi) return false;
  const armyLeaderCount =
    armyHolder != null ? game.playedKnights[armyHolder] ?? 0 : 2;
  /** Need to exceed the holder; tying isn't enough. */
  if (knights + 1 > armyLeaderCount) return true;
  /** Aggressive build-up before we're 1 below the leader (so we can pounce next turn). */
  if (ctx.endGame && knights + 2 >= armyLeaderCount + 1) return true;
  return false;
}

export function chooseBotMainPhaseDev(
  game: GameState,
  pi: number,
  ctxOrUndefined?: BotContext,
): GameCommand | null {
  if (game.phase !== "MAIN") return null;
  if (game.devPlayedThisTurn) return null;
  const ctx = ctxOrUndefined ?? buildBotContext(game, pi, botConfigFor("hard"));

  /** MONOPOLY first: high impact when triggered. */
  const monoIdx = findPlayableDevCard(game, pi, "monopoly");
  if (monoIdx != null) {
    const r = bestMonopolyResource(game, pi, ctx);
    if (r) return { type: "PLAY_MONOPOLY", handIndex: monoIdx, resource: r.r };
  }

  /** YEAR OF PLENTY: prefer immediate buy; otherwise play if picks are high-value. */
  const yopIdx = findPlayableDevCard(game, pi, "year_of_plenty");
  if (yopIdx != null) {
    const picks = bestYopPicks(game, pi, ctx);
    if (picks) {
      const bundle: Partial<Record<Resource, number>> = {};
      for (const p of picks.picks) bundle[p] = (bundle[p] ?? 0) + 1;
      const values = resourceValues(game, pi, ctx);
      const value = valueOfBundle(bundle, values);
      /** Hard bots still play when picks are very high value even without an immediate buy. */
      const valueOk = picks.immediateBuy || value >= 1.9;
      if (valueOk) {
        return {
          type: "PLAY_YEAR_OF_PLENTY",
          handIndex: yopIdx,
          picks: picks.picks,
        };
      }
    }
  }

  /** ROAD BUILDING: only when it actually advances us. */
  const rbIdx = findPlayableDevCard(game, pi, "road_building");
  if (rbIdx != null && shouldPlayRoadBuilding(game, pi, ctx)) {
    return { type: "PLAY_ROAD_BUILDING", handIndex: rbIdx };
  }

  /** KNIGHT: defensive (off our hex), aggressive (rich victim), or army chase. */
  const knightIdx = findPlayableDevCard(game, pi, "knight");
  if (knightIdx != null && shouldPlayKnight(game, pi, ctx)) {
    if (chooseRobberHex(game, pi, ctx) != null) {
      return { type: "PLAY_KNIGHT", handIndex: knightIdx };
    }
  }

  return null;
}
