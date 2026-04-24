import { adjacentVertices, edgeBetween, type GameState } from "@catan/engine";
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

function playerRoadsTouchingVertex(
  graph: GameState["graph"],
  roads: GameState["roads"],
  playerIndex: number,
  v: number,
): number {
  let n = 0;
  for (const u of adjacentVertices(graph, v)) {
    const e = edgeBetween(graph, v, u);
    if (e != null && roads.get(e) === playerIndex) n++;
  }
  return n;
}

function opponentAdjacentPressure(
  game: GameState,
  v: number,
  playerIndex: number,
): number {
  let p = 0;
  for (const w of adjacentVertices(game.graph, v)) {
    const o = game.cities.get(w) ?? game.settlements.get(w);
    if (o !== undefined && o !== playerIndex) p += 1.12;
  }
  return p;
}

function emptyNeighborSpread(game: GameState, v: number): number {
  let n = 0;
  for (const w of adjacentVertices(game.graph, v)) {
    if (game.settlements.has(w) || game.cities.has(w)) continue;
    n += 0.36;
  }
  return Math.min(n, 2.1);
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
  const vals = values ?? resourceValues(game, playerIndex);
  const { graph, roads, settlements, cities } = game;

  function scoreOpenVertex(v: number): number | null {
    if (settlements.get(v) !== undefined || cities.get(v) !== undefined) {
      return null;
    }
    let s = scoreSettlementVertex(game, v, playerIndex, vals);
    const rt = playerRoadsTouchingVertex(graph, roads, playerIndex, v);
    if (rt === 1) s -= 0.58;
    if (rt >= 2) s += 0.62;
    s += opponentAdjacentPressure(game, v, playerIndex);
    s += emptyNeighborSpread(game, v);
    return s;
  }

  const sa = scoreOpenVertex(a);
  const sb = scoreOpenVertex(b);
  if (sa == null && sb == null) return 0;
  if (sa == null) return sb!;
  if (sb == null) return sa!;
  return Math.max(sa, sb) + 0.5 * Math.min(sa, sb);
}
