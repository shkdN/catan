import type { Resource, TeamLabel } from "@catan/shared";
import type { BoardGraph } from "./board-graph.js";
import type { GameState } from "./game-types.js";

export const COST_ROAD: Record<Resource, number> = {
  wood: 1,
  brick: 1,
  sheep: 0,
  wheat: 0,
  ore: 0,
};
export const COST_SETTLEMENT: Record<Resource, number> = {
  wood: 1,
  brick: 1,
  sheep: 1,
  wheat: 1,
  ore: 0,
};
export const COST_CITY: Record<Resource, number> = {
  wood: 0,
  brick: 0,
  sheep: 0,
  wheat: 2,
  ore: 3,
};
export const COST_DEV: Record<Resource, number> = {
  wood: 0,
  brick: 0,
  sheep: 1,
  wheat: 1,
  ore: 1,
};

export function canPay(res: Record<Resource, number>, cost: Record<Resource, number>): boolean {
  for (const r of Object.keys(cost) as Resource[]) {
    if ((res[r] ?? 0) < (cost[r] ?? 0)) return false;
  }
  return true;
}

export function pay(res: Record<Resource, number>, cost: Record<Resource, number>): void {
  for (const r of Object.keys(cost) as Resource[]) {
    res[r] = (res[r] ?? 0) - (cost[r] ?? 0);
  }
}

export function addRes(res: Record<Resource, number>, add: Partial<Record<Resource, number>>): void {
  for (const r of Object.keys(add) as Resource[]) {
    const v = add[r];
    if (v) res[r] = (res[r] ?? 0) + v;
  }
}

export function totalCards(res: Record<Resource, number>): number {
  let s = 0;
  for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[]) s += res[r] ?? 0;
  return s;
}

export function adjacentVertices(graph: BoardGraph, v: number): number[] {
  const out = new Set<number>();
  for (const h of graph.vertexHexes[v] ?? []) {
    const corners = graph.hexVertices[h];
    const idx = corners.indexOf(v);
    if (idx < 0) continue;
    const prev = corners[(idx + 5) % 6]!;
    const next = corners[(idx + 1) % 6]!;
      out.add(prev);
      out.add(next);
  }
  return [...out];
}

export function hasAdjacentSettlement(
  graph: BoardGraph,
  v: number,
  settlements: Map<number, number>,
  cities: Map<number, number>,
  ignorePlayer?: number,
): boolean {
  for (const u of adjacentVertices(graph, v)) {
    if (settlements.has(u) || cities.has(u)) {
      if (ignorePlayer !== undefined && settlements.get(u) === ignorePlayer) continue;
      if (ignorePlayer !== undefined && cities.get(u) === ignorePlayer) continue;
      return true;
    }
  }
  return false;
}

export function settlementTouchesHex(graph: BoardGraph, vertex: number, hex: number): boolean {
  return (graph.vertexHexes[vertex] ?? []).includes(hex);
}

export function playersAdjacentToHex(
  graph: BoardGraph,
  hex: number,
  settlements: Map<number, number>,
  cities: Map<number, number>,
  excludePlayer: number,
): number[] {
  const ps = new Set<number>();
  for (let v = 0; v < graph.vertexCount; v++) {
    if (!settlementTouchesHex(graph, v, hex)) continue;
    const p = settlements.get(v) ?? cities.get(v);
    if (p === undefined || p === excludePlayer) continue;
    ps.add(p);
  }
  return [...ps];
}

export function edgeBetween(graph: BoardGraph, a: number, b: number): number | null {
  for (let e = 0; e < graph.edgeCount; e++) {
    const [x, y] = graph.edgeVertices[e];
    if ((x === a && y === b) || (x === b && y === a)) return e;
  }
  return null;
}

function connectsMyRoadNetwork(
  graph: BoardGraph,
  v: number,
  player: number,
  roads: Map<number, number>,
  settlements: Map<number, number>,
  cities: Map<number, number>,
): boolean {
  const sp = settlements.get(v);
  if (sp !== undefined && sp !== player) return false;
  const cp = cities.get(v);
  if (cp !== undefined && cp !== player) return false;
  if (sp === player || cp === player) return true;
  for (const [e2, p] of roads) {
    if (p !== player) continue;
    const [a, b] = graph.edgeVertices[e2];
    if (a === v || b === v) return true;
  }
  return false;
}

export function legalRoadEdges(
  graph: BoardGraph,
  player: number,
  roads: Map<number, number>,
  settlements: Map<number, number>,
  cities: Map<number, number>,
  setupSettlementVertex: number | null,
): number[] {
  const out: number[] = [];
  const inNetwork = (v: number) =>
    connectsMyRoadNetwork(graph, v, player, roads, settlements, cities);

  for (let e = 0; e < graph.edgeCount; e++) {
    if (roads.has(e)) continue;
    const [v0, v1] = graph.edgeVertices[e];
    if (setupSettlementVertex !== null) {
      if (v0 === setupSettlementVertex || v1 === setupSettlementVertex) out.push(e);
      continue;
    }
    if (inNetwork(v0) || inNetwork(v1)) out.push(e);
  }
  return out;
}

export function legalSettlementVertices(
  graph: BoardGraph,
  settlements: Map<number, number>,
  cities: Map<number, number>,
  roads: Map<number, number>,
  player: number,
  mainGame: boolean,
): number[] {
  const out: number[] = [];
  for (let v = 0; v < graph.vertexCount; v++) {
    if (settlements.has(v) || cities.has(v)) continue;
    if (hasAdjacentSettlement(graph, v, settlements, cities)) continue;
    if (mainGame) {
      let hasMyRoad = false;
      for (const u of adjacentVertices(graph, v)) {
        const e = edgeBetween(graph, v, u);
        if (e !== null && roads.get(e) === player) hasMyRoad = true;
      }
      if (!hasMyRoad) continue;
    }
    out.push(v);
  }
  return out;
}

export function visibleVp(s: GameState, p: number): number {
  let vp = 0;
  s.settlements.forEach((pl) => {
    if (pl === p) vp += 1;
  });
  s.cities.forEach((pl) => {
    if (pl === p) vp += 2;
  });
  if (s.longestRoadPlayer === p) vp += 2;
  if (s.largestArmyPlayer === p) vp += 2;
  return vp;
}

export function totalVp(s: GameState, p: number): number {
  let h = 0;
  for (const c of s.devHands[p] ?? []) if (c.kind === "vp") h++;
  return visibleVp(s, p) + h;
}

export function teamOf(s: GameState, p: number): TeamLabel | null {
  if (s.gameMode !== "2v2" || !s.teamLayout) return null;
  return s.teamLayout[p] ?? null;
}

export function teammateOf(s: GameState, p: number): number | null {
  const t = teamOf(s, p);
  if (!t || !s.teamLayout) return null;
  for (let i = 0; i < s.teamLayout.length; i++) {
    if (i !== p && s.teamLayout[i] === t) return i;
  }
  return null;
}

export function teamMembers(s: GameState, t: TeamLabel): number[] {
  if (s.gameMode !== "2v2" || !s.teamLayout) return [];
  const out: number[] = [];
  for (let i = 0; i < s.teamLayout.length; i++) {
    if (s.teamLayout[i] === t) out.push(i);
  }
  return out;
}

export function teamTotalVp(s: GameState, t: TeamLabel): number {
  let total = 0;
  for (const p of teamMembers(s, t)) total += totalVp(s, p);
  return total;
}
