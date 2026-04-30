import {
  COST_CITY,
  COST_DEV,
  COST_ROAD,
  COST_SETTLEMENT,
  legalRoadEdges,
  legalSettlementVertices,
} from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { BotContext } from "./bot-context.js";

export type ResourceValues = Record<Resource, number>;

export type BuildGoal = "city" | "settlement" | "road" | "dev";

export const GOAL_COSTS: Record<BuildGoal, Record<Resource, number>> = {
  city: COST_CITY,
  settlement: COST_SETTLEMENT,
  road: COST_ROAD,
  dev: COST_DEV,
};

function ownsAnySettlement(game: GameState, pi: number): boolean {
  for (const [, p] of game.settlements) {
    if (p === pi) return true;
  }
  return false;
}

function canEverBuildSettlement(game: GameState, pi: number): boolean {
  if (game.settlementsBuilt[pi]! >= 5) return false;
  const legal = legalSettlementVertices(
    game.graph,
    game.settlements,
    game.cities,
    game.roads,
    pi,
    true,
  );
  return legal.length > 0;
}

function canEverBuildRoad(game: GameState, pi: number): boolean {
  if (game.roadsBuilt[pi]! >= 15) return false;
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

/** Ordered priority: cities first if we have settlements, then settlements, then roads, then dev. */
export function botGoals(game: GameState, pi: number): BuildGoal[] {
  const goals: BuildGoal[] = [];
  const haveSettlement = ownsAnySettlement(game, pi);
  if (haveSettlement && game.citiesBuilt[pi]! < 4) goals.push("city");
  if (canEverBuildSettlement(game, pi)) goals.push("settlement");
  else if (canEverBuildRoad(game, pi)) goals.push("road");
  if (!goals.includes("road") && canEverBuildRoad(game, pi)) goals.push("road");
  goals.push("dev");
  return goals;
}

function emptyValues(): ResourceValues {
  return { wood: 0.3, brick: 0.3, sheep: 0.3, wheat: 0.3, ore: 0.3 };
}

/**
 * How much one extra card of each resource would help right now.
 * Uses goal cost gaps weighted by goal priority + bank scarcity + income shortfall.
 */
export function resourceValues(
  game: GameState,
  pi: number,
  ctx?: BotContext,
): ResourceValues {
  const have = game.resources[pi]!;
  const v = emptyValues();
  let weight = 1.7;
  for (const goal of botGoals(game, pi)) {
    const cost = GOAL_COSTS[goal];
    for (const r of RESOURCES) {
      const gap = Math.max(0, (cost[r] ?? 0) - (have[r] ?? 0));
      if (gap > 0) {
        const candidate = weight + (gap > 1 ? 0.3 : 0);
        if (candidate > v[r]) v[r] = candidate;
      }
    }
    weight *= 0.62;
  }

  if (ctx) {
    /** Income shortfall raises value of a resource we generate slowly. */
    const income = ctx.income[pi]!;
    for (const r of RESOURCES) {
      const shortfall = Math.max(0, 0.18 - income[r]);
      v[r] += shortfall * 1.4;
      v[r] += ctx.bankScarcity[r] * 0.15;
    }
    /** Stockpile penalty: more than 3 of one resource means it's nearly worthless to us. */
    for (const r of RESOURCES) {
      const surplus = Math.max(0, (have[r] ?? 0) - 3);
      if (surplus > 0) v[r] = Math.max(0.1, v[r] - surplus * 0.18);
    }
    /** Late-game ore/wheat are gold for cities + dev cards. */
    if (ctx.vpRemaining <= 4) {
      v.ore += 0.3;
      v.wheat += 0.3;
    }
  }

  return v;
}

export function valueOfBundle(
  b: Partial<Record<Resource, number>>,
  values: ResourceValues,
): number {
  let sum = 0;
  for (const r of RESOURCES) sum += (b[r] ?? 0) * values[r];
  return sum;
}
