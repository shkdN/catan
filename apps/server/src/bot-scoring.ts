import {
  adjacentVertices,
  edgeBetween,
  type GameState,
} from "@catan/engine";
import type { BoardGraph } from "@catan/engine";
import type { Resource, Terrain } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { BotConfig } from "./bot-config.js";
import type { BotContext } from "./bot-context.js";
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

/** Pip total per resource at this vertex (sum of pip weights). */
function vertexPipsByResource(
  game: GameState,
  vertexId: number,
): { byRes: Record<Resource, number>; on68: number; nonDesertHexes: number } {
  const byRes: Record<Resource, number> = {
    wood: 0,
    brick: 0,
    sheep: 0,
    wheat: 0,
    ore: 0,
  };
  let on68 = 0;
  let nonDesertHexes = 0;
  for (const h of game.graph.vertexHexes[vertexId] ?? []) {
    const r = terrainResource(game.terrain[h]!);
    const num = game.number[h];
    if (r) {
      nonDesertHexes++;
      const pw = pipWeight(num);
      byRes[r] += pw;
      if (num === 6 || num === 8) on68++;
    }
  }
  return { byRes, on68, nonDesertHexes };
}

/** Look up a port (harbor) at a vertex without requiring ownership. */
export function portAtVertex(
  graph: BoardGraph,
  vertexId: number,
):
  | { kind: "generic" }
  | { kind: "specific"; resource: Resource }
  | null {
  const seen = new Set<number>();
  for (const h of graph.vertexHexes[vertexId] ?? []) {
    for (let c = 0; c < 6; c++) {
      const eid = graph.hexEdges[h][c];
      if (seen.has(eid)) continue;
      const [v0, v1] = graph.edgeVertices[eid];
      if (v0 !== vertexId && v1 !== vertexId) continue;
      seen.add(eid);
      const hk = graph.edgeHarbor[eid];
      if (!hk) continue;
      if (hk.type === "generic") return { kind: "generic" };
      return { kind: "specific", resource: hk.resource };
    }
  }
  return null;
}

function adjacentOpponents(
  game: GameState,
  v: number,
  selfIndex: number,
): number {
  let n = 0;
  for (const w of adjacentVertices(game.graph, v)) {
    const o = game.cities.get(w) ?? game.settlements.get(w);
    if (o !== undefined && o !== selfIndex) n += 1;
  }
  return n;
}

function expansionLanes(game: GameState, v: number): number {
  /** A neighbor of `v` is settle-able later when we run a road to it. */
  let lanes = 0;
  for (const u of adjacentVertices(game.graph, v)) {
    if (game.settlements.has(u) || game.cities.has(u)) continue;
    /** Skip if any neighbor of u (other than v) holds an opponent (would block). */
    let blocked = false;
    for (const w of adjacentVertices(game.graph, u)) {
      if (w === v) continue;
      if (game.settlements.has(w) || game.cities.has(w)) {
        blocked = true;
        break;
      }
    }
    if (!blocked) lanes += 1;
  }
  return Math.min(lanes, 3);
}

/** Comprehensive vertex score for setup placement and main-phase settlement spots. */
export function scoreSettlementVertex(
  game: GameState,
  vertexId: number,
  selfIndex: number,
  values?: ResourceValues,
  ctx?: BotContext,
): number {
  const vals = values ?? resourceValues(game, selfIndex, ctx);
  const cfg = ctx?.config;

  const { byRes, on68, nonDesertHexes } = vertexPipsByResource(game, vertexId);
  const totalPips = RESOURCES.reduce((acc, r) => acc + byRes[r], 0);

  const distinct: Resource[] = RESOURCES.filter((r) => byRes[r] > 0);
  const diversity = distinct.length;

  let score = 0;

  /** Production: weighted by per-resource value. */
  for (const r of RESOURCES) {
    score += byRes[r] * (1 + vals[r] * 0.6) * (cfg?.pipWeight ?? 1);
  }

  /** Diversity multiplier — strong incentive to touch 3 different resources. */
  if (cfg) {
    if (diversity === 3) score += cfg.diversityWeight * 1.4;
    else if (diversity === 2) score += cfg.diversityWeight * 0.5;
    else if (diversity === 1) score -= cfg.diversityWeight * 0.4;
  } else {
    score += diversity * 1.2;
  }

  /** Composition kits for hard bots (city anchor, road anchor). */
  if (cfg) {
    const oreWheatPips = byRes.ore + byRes.wheat;
    if (oreWheatPips >= 4) score += cfg.cityKitWeight;
    else if (oreWheatPips >= 2) score += cfg.cityKitWeight * 0.45;
    const woodBrickPips = byRes.wood + byRes.brick;
    if (woodBrickPips >= 4) score += cfg.roadKitWeight;
    else if (woodBrickPips >= 2) score += cfg.roadKitWeight * 0.4;
    score += on68 * cfg.redNumberBonus;
  }

  /** Ports: 2:1 ports on resources we already produce are great; generic decent. */
  const port = portAtVertex(game.graph, vertexId);
  if (port && cfg) {
    if (port.kind === "generic") {
      score += cfg.portWeight * 0.4;
    } else {
      const linkedPips = byRes[port.resource];
      const ownIncome = ctx?.income[selfIndex]?.[port.resource] ?? 0;
      const utility = linkedPips > 0 ? 1.2 : ownIncome > 0.2 ? 0.8 : 0.25;
      score += cfg.portWeight * utility;
    }
  } else if (port) {
    score += 0.4;
  }

  /** Expansion lanes (room to grow). */
  const lanes = expansionLanes(game, vertexId);
  score += lanes * (cfg?.expansionWeight ?? 0.4);

  /** Coast penalty: <3 hexes touching = much weaker spot. */
  if (nonDesertHexes < 3 && cfg) {
    score -= (3 - nonDesertHexes) * cfg.coastPenalty;
  }

  /** Adjacent opponent pressure (they'll settle next to us → block expansion). */
  const opp = adjacentOpponents(game, vertexId, selfIndex);
  score -= opp * (cfg?.threatWeight ?? 0.6);

  /** Bank-scarcity nudge: avoid stacking on resources whose bank is dry. */
  if (cfg) {
    for (const r of distinct) {
      if ((game.bank[r] ?? 0) <= 4) score -= 0.3;
    }
  }

  /** R2 awareness: if we already produce a resource, extra of it matters less. */
  if (ctx) {
    const ourIncome = ctx.income[selfIndex]!;
    for (const r of distinct) {
      const fillFactor = 1 / (1 + ourIncome[r] * 6);
      score += byRes[r] * 0.06 * (fillFactor - 1);
    }
  }

  /** Tiny noise to break ties slightly differently each game (prevents robotic mirrors). */
  if (cfg && cfg.tieBreakerNoise > 0) {
    score += (Math.random() - 0.5) * cfg.tieBreakerNoise;
  }

  return score;
}

function playerRoadsTouchingVertex(
  graph: GameState["graph"],
  roads: GameState["roads"],
  selfIndex: number,
  v: number,
): number {
  let n = 0;
  for (const u of adjacentVertices(graph, v)) {
    const e = edgeBetween(graph, v, u);
    if (e != null && roads.get(e) === selfIndex) n++;
  }
  return n;
}

function emptyAdjacentSlots(game: GameState, v: number): number {
  let n = 0;
  for (const w of adjacentVertices(game.graph, v)) {
    if (!game.settlements.has(w) && !game.cities.has(w)) n += 1;
  }
  return n;
}

/** Score a road for how much it helps us claim future settlement vertices. */
export function scoreRoadTowardExpansion(
  game: GameState,
  edgeId: number,
  selfIndex: number,
  values?: ResourceValues,
  ctx?: BotContext,
): number {
  const edge = game.graph.edgeVertices[edgeId];
  if (!edge) return 0;
  const [a, b] = edge;
  const vals = values ?? resourceValues(game, selfIndex, ctx);
  const { graph, roads, settlements, cities } = game;

  function scoreOpenVertex(v: number): number | null {
    if (settlements.get(v) !== undefined || cities.get(v) !== undefined) {
      return null;
    }
    let s = scoreSettlementVertex(game, v, selfIndex, vals, ctx);
    const rt = playerRoadsTouchingVertex(graph, roads, selfIndex, v);
    /** A vertex one road away from us is pre-claimed; reaching it is great. */
    if (rt === 1) s += 0.7;
    if (rt >= 2) s += 1.6;
    /** Empty neighbors give us fresh options. */
    s += emptyAdjacentSlots(game, v) * 0.18;
    return s;
  }

  const sa = scoreOpenVertex(a);
  const sb = scoreOpenVertex(b);
  let best = 0;
  if (sa != null && sb != null) best = Math.max(sa, sb) + 0.4 * Math.min(sa, sb);
  else best = sa ?? sb ?? 0;

  /** Longest-road grab bonus when we are near or hold the lead. */
  if (ctx) {
    const myRoads = game.roadsBuilt[selfIndex] ?? 0;
    const lr = game.longestRoadPlayer;
    if (lr === selfIndex) best += 0.3;
    else if (myRoads >= 3) best += Math.min(0.6, myRoads * 0.05);
  }

  if (ctx?.config && ctx.config.tieBreakerNoise > 0) {
    best += (Math.random() - 0.5) * ctx.config.tieBreakerNoise;
  }
  return best;
}
