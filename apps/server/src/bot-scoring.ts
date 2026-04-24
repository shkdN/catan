import type { GameState } from "@catan/engine";
import type { Resource, Terrain } from "@catan/shared";
import { resourceValues, type ResourceValues } from "./bot-resource-value.js";

export function pipWeight(n: number | null | undefined): number {
  if (n == null) return 0;
  if (n === 6 || n === 8) return 5;
  if (n === 5 || n === 9) return 4;
  if (n === 4 || n === 10) return 3;
  if (n === 3 || n === 11) return 2;
  if (n === 2 || n === 12) return 1;
  return 0;
}

function terrainResource(t: Terrain): Resource | null {
  return t === "desert" ? null : (t as Resource);
}

export function scoreSettlementVertex(
  game: GameState,
  vertexId: number,
  playerIndex: number,
  values?: ResourceValues,
): number {
  const vals = values ?? resourceValues(game, playerIndex);
  const hexes = game.graph.vertexHexes[vertexId] ?? [];
  let score = 0;
  const produced = new Set<Resource>();
  for (const h of hexes) {
    const r = terrainResource(game.terrain[h]!);
    const pip = pipWeight(game.number[h]);
    if (r) {
      produced.add(r);
      score += pip * (1 + vals[r]);
    } else {
      score -= 0.5;
    }
  }
  score += produced.size * 1.2;
  for (const r of produced) {
    if ((game.bank[r] ?? 0) <= 2) score -= 0.5;
  }
  return score;
}

export function scoreRoadTowardExpansion(
  game: GameState,
  edgeId: number,
  playerIndex: number,
  values?: ResourceValues,
): number {
  const edge = game.graph.edgeVertices[edgeId];
  if (!edge) return 0;
  const [a, b] = edge;
  let best = 0;
  for (const v of [a, b]) {
    if (
      game.settlements.get(v) !== undefined ||
      game.cities.get(v) !== undefined
    ) {
      continue;
    }
    const s = scoreSettlementVertex(game, v, playerIndex, values);
    if (s > best) best = s;
  }
  return best;
}
