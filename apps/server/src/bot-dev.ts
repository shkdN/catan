import { pickAutoRobberHex } from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { DevCardKind, GameCommand, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import { resourceValues, valueOfBundle } from "./bot-resource-value.js";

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
): GameCommand | null {
  if (game.phase !== "PRE_ROLL") return null;
  if (game.devPlayedThisTurn) return null;
  if (!robberOnOwnHex(game, pi)) return null;
  const idx = findPlayableDevCard(game, pi, "knight");
  if (idx == null) return null;
  return { type: "PLAY_DEV_BEFORE_ROLL", handIndex: idx };
}

function bestMonopolyResource(game: GameState, pi: number): Resource | null {
  let best: Resource | null = null;
  let bestGain = 0;
  for (const r of RESOURCES) {
    let gain = 0;
    for (let p = 0; p < game.playerCount; p++) {
      if (p === pi) continue;
      gain += game.resources[p]?.[r] ?? 0;
    }
    if (gain > bestGain) {
      bestGain = gain;
      best = r;
    }
  }
  if (bestGain < 4) return null;
  return best;
}

function bestYopPicks(
  game: GameState,
  pi: number,
): [Resource, Resource] | null {
  const have = { ...game.resources[pi]! };
  const bank = game.bank;
  const values = resourceValues(game, pi);
  const picks: Resource[] = [];
  for (let step = 0; step < 2; step++) {
    let best: Resource | null = null;
    let bestV = -1;
    for (const r of RESOURCES) {
      if ((bank[r] ?? 0) - picks.filter((p) => p === r).length <= 0) continue;
      if (values[r] > bestV) {
        bestV = values[r];
        best = r;
      }
    }
    if (!best) return null;
    picks.push(best);
    have[best] = (have[best] ?? 0) + 1;
  }
  const [a, b] = picks;
  if (!a || !b) return null;
  return [a, b];
}

function hasUsefulRoadOptions(game: GameState, pi: number): boolean {
  return game.roadsBuilt[pi]! < 14;
}

export function chooseBotMainPhaseDev(
  game: GameState,
  pi: number,
): GameCommand | null {
  if (game.phase !== "MAIN") return null;
  if (game.devPlayedThisTurn) return null;

  const monoIdx = findPlayableDevCard(game, pi, "monopoly");
  if (monoIdx != null) {
    const r = bestMonopolyResource(game, pi);
    if (r) return { type: "PLAY_MONOPOLY", handIndex: monoIdx, resource: r };
  }

  const yopIdx = findPlayableDevCard(game, pi, "year_of_plenty");
  if (yopIdx != null) {
    const values = resourceValues(game, pi);
    const picks = bestYopPicks(game, pi);
    if (picks) {
      const bundle: Partial<Record<Resource, number>> = {};
      for (const p of picks) bundle[p] = (bundle[p] ?? 0) + 1;
      if (valueOfBundle(bundle, values) >= 2.4) {
        return { type: "PLAY_YEAR_OF_PLENTY", handIndex: yopIdx, picks };
      }
    }
  }

  const rbIdx = findPlayableDevCard(game, pi, "road_building");
  if (rbIdx != null && hasUsefulRoadOptions(game, pi)) {
    return { type: "PLAY_ROAD_BUILDING", handIndex: rbIdx };
  }

  const knightIdx = findPlayableDevCard(game, pi, "knight");
  if (knightIdx != null) {
    const knights = game.playedKnights[pi] ?? 0;
    const armyHolder = game.largestArmyPlayer;
    const armyLeaderCount =
      armyHolder != null ? game.playedKnights[armyHolder] ?? 0 : 2;
    const chasingArmy = armyHolder !== pi && knights + 1 >= armyLeaderCount + 1;
    const shouldPlay = robberOnOwnHex(game, pi) || chasingArmy;
    if (shouldPlay && pickAutoRobberHex(game, pi) != null) {
      return { type: "PLAY_KNIGHT", handIndex: knightIdx };
    }
  }

  return null;
}
