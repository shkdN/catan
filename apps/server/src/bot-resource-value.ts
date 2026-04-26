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

export function botGoals(game: GameState, pi: number): BuildGoal[] {
  const goals: BuildGoal[] = [];
  if (ownsAnySettlement(game, pi) && game.citiesBuilt[pi]! < 4) goals.push("city");
  if (canEverBuildSettlement(game, pi)) goals.push("settlement");
  else if (canEverBuildRoad(game, pi)) goals.push("road");
  if (!goals.includes("road") && canEverBuildRoad(game, pi)) goals.push("road");
  goals.push("dev");
  return goals;
}

export function resourceValues(game: GameState, pi: number): ResourceValues {
  const have = game.resources[pi]!;
  const v: ResourceValues = {
    wood: 0.3,
    brick: 0.3,
    sheep: 0.3,
    wheat: 0.3,
    ore: 0.3,
  };
  let weight = 1.6;
  for (const goal of botGoals(game, pi)) {
    const cost = GOAL_COSTS[goal];
    for (const r of RESOURCES) {
      const gap = Math.max(0, (cost[r] ?? 0) - (have[r] ?? 0));
      if (gap > 0) {
        const candidate = weight + (gap > 1 ? 0.25 : 0);
        if (candidate > v[r]) v[r] = candidate;
      }
    }
    weight *= 0.6;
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
