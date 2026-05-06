import {
  adjacentVertices,
  edgeBetween,
  type GameState,
} from "@catan/engine";
import type { BoardGraph } from "@catan/engine";
import type { Resource, Terrain } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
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

  /** 18-pip aspiration: total pip-weight matters non-linearly. */
  if (totalPips >= 12) score += 1.6;
  else if (totalPips >= 9) score += 0.9;
  else if (totalPips >= 6) score += 0.35;
  else if (totalPips < 4) score -= 1.0;

  /** Diversity multiplier — strong incentive to touch 3 different resources. */
  if (cfg) {
    if (diversity === 3) score += cfg.diversityWeight * 1.4;
    else if (diversity === 2) score += cfg.diversityWeight * 0.5;
    else if (diversity === 1) score -= cfg.diversityWeight * 0.6;
  } else {
    score += diversity * 1.2;
  }

  /** 6/8 (red) hex bonus. */
  if (cfg) score += on68 * cfg.redNumberBonus;

  /** Composition kits — graduated payoff for ore+wheat (city) and wood+brick (road). */
  if (cfg) {
    const oreWheatPips = byRes.ore + byRes.wheat;
    if (oreWheatPips >= 5) score += cfg.cityKitWeight * 1.25;
    else if (oreWheatPips >= 3) score += cfg.cityKitWeight * 0.7;
    else if (oreWheatPips >= 1) score += cfg.cityKitWeight * 0.25;
    const woodBrickPips = byRes.wood + byRes.brick;
    if (woodBrickPips >= 5) score += cfg.roadKitWeight * 1.05;
    else if (woodBrickPips >= 3) score += cfg.roadKitWeight * 0.55;
    else if (woodBrickPips >= 1) score += cfg.roadKitWeight * 0.2;
  }

  /** Ports — specific 2:1 utility scales with combined pip share at vertex + at our other settlements. */
  const port = portAtVertex(game.graph, vertexId);
  if (port && cfg) {
    if (port.kind === "generic") {
      /** Generic 3:1 — useful when we'll have surplus; modest baseline. */
      score += cfg.portWeight * 0.5;
    } else {
      const hereP = byRes[port.resource];
      const elsewhereP = ctx?.pips[selfIndex]?.[port.resource] ?? 0;
      const combined = hereP + elsewhereP;
      const utility = Math.min(2.1, combined * 0.32);
      score += cfg.portWeight * utility;
    }
  } else if (port) {
    score += 0.4;
  }

  /** Expansion lanes (room to grow). */
  const lanes = expansionLanes(game, vertexId);
  score += lanes * (cfg?.expansionWeight ?? 0.4);

  /** Coast penalty: <3 hexes touching = much weaker spot, brutal without port. */
  if (nonDesertHexes < 3 && cfg) {
    const base = (3 - nonDesertHexes) * cfg.coastPenalty;
    score -= port ? base * 0.5 : base;
  }

  /** Adjacent opponent pressure (they'll settle next to us → block expansion). */
  const opp = adjacentOpponents(game, vertexId, selfIndex);
  score -= opp * (cfg?.threatWeight ?? 0.6);

  /** Longest-road break bonus: settling on the LR holder's chain interrupts it. */
  if (ctx) {
    const lr = game.longestRoadPlayer;
    if (lr !== null && lr !== selfIndex) {
      let touchesLrRoad = false;
      let touchesLrRoadCount = 0;
      for (const u of adjacentVertices(game.graph, vertexId)) {
        const e = edgeBetween(game.graph, vertexId, u);
        if (e == null) continue;
        if (game.roads.get(e) === lr) {
          touchesLrRoad = true;
          touchesLrRoadCount++;
        }
      }
      /** If we'd actually split the chain (2 adjacent LR roads), big swing. */
      if (touchesLrRoadCount >= 2) score += 1.6;
      else if (touchesLrRoad) score += 0.6;
    }
  }

  /** Bank-scarcity nudge: avoid stacking on resources whose bank is dry. */
  if (cfg) {
    for (const r of distinct) {
      if ((game.bank[r] ?? 0) <= 4) score -= 0.3;
    }
  }

  /**
   * Complementarity: penalize duplicating resources we already produce heavily,
   * reward filling gaps. Drives R2 placement and main-phase settlement choice.
   */
  if (ctx) {
    const ourP = ctx.pips[selfIndex]!;
    let totalOurP = 0;
    for (const r of RESOURCES) totalOurP += ourP[r];
    if (totalOurP > 0.5) {
      for (const r of distinct) {
        const cur = ourP[r];
        if (cur < 1.0) score += byRes[r] * 0.45;
        else if (cur >= 5.0) score -= byRes[r] * 0.45;
        else if (cur >= 3.0) score -= byRes[r] * 0.2;
      }

      /** Kit completion (esp. R2 / mid-game): explicit bonus when missing key resources. */
      if (ctx.inSetupR2 || ctx.archetype !== "unknown") {
        if (ourP.ore < 1.0 && byRes.ore > 0) score += byRes.ore * 0.45;
        if (ourP.wheat < 1.0 && byRes.wheat > 0) score += byRes.wheat * 0.4;
        if (ourP.wood < 1.0 && byRes.wood > 0) score += byRes.wood * 0.32;
        if (ourP.brick < 1.0 && byRes.brick > 0) score += byRes.brick * 0.32;
        if (ourP.sheep < 0.5 && byRes.sheep > 0) score += byRes.sheep * 0.22;
      }

      /** Archetype amplification: lean into the strategy our R1 implies. */
      if (ctx.archetype === "city") {
        score += byRes.ore * 0.16 + byRes.wheat * 0.13;
        score += (byRes.wood + byRes.brick) * 0.06;
      } else if (ctx.archetype === "road") {
        score += byRes.wood * 0.13 + byRes.brick * 0.13;
        score += (byRes.ore + byRes.wheat) * 0.09;
      }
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
    /** Blocked if any adjacent vertex already has a settlement (distance rule). */
    let blocked = false;
    for (const w of adjacentVertices(graph, v)) {
      if (settlements.has(w) || cities.has(w)) {
        blocked = true;
        break;
      }
    }
    let s = scoreSettlementVertex(game, v, selfIndex, vals, ctx);
    if (blocked) s *= 0.4;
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

/**
 * True when the road at `edgeId` is "useful enough" to spend wood+brick on.
 * Catches the common bot mistake of building random roads that go nowhere
 * just because the build planner had spare resources.
 */
export function roadIsWorthBuilding(
  game: GameState,
  edgeId: number,
  selfIndex: number,
  ctx: BotContext,
): boolean {
  const myRoads = game.roadsBuilt[selfIndex] ?? 0;
  const lr = game.longestRoadPlayer;

  /** 1. Longest road grab/extension. */
  if (lr !== selfIndex && myRoads + 1 >= 5 && myRoads + 1 >= longestRivalRoadsBuilt(game, selfIndex)) {
    return true;
  }
  /** 1b. We hold longest road and an opponent is breathing down our neck. */
  if (lr === selfIndex) {
    const rivalMax = longestRivalRoadsBuilt(game, selfIndex);
    if (rivalMax + 1 >= myRoads) return true;
  }

  /** 2. The road must actually open a meaningful settlement vertex. */
  const edge = game.graph.edgeVertices[edgeId];
  if (!edge) return false;
  const [a, b] = edge;
  const vals = resourceValues(game, selfIndex, ctx);
  const sA = openVertexScore(game, a, selfIndex, vals, ctx);
  const sB = openVertexScore(game, b, selfIndex, vals, ctx);
  const bestVtxScore = Math.max(sA ?? 0, sB ?? 0);
  if (bestVtxScore < 5.5) return false;

  /** 3. We must be able to settle it relatively soon — close to settlement materials. */
  const have = game.resources[selfIndex]!;
  const matsHave = (have.wood >= 1 ? 1 : 0)
    + (have.brick >= 1 ? 1 : 0)
    + (have.sheep >= 1 ? 1 : 0)
    + (have.wheat >= 1 ? 1 : 0);
  if (matsHave >= 3) return true;
  /** Or we have strong income for the missing materials. */
  const inc = ctx.income[selfIndex]!;
  const incomeOf4 = inc.wood + inc.brick + inc.sheep + inc.wheat;
  if (incomeOf4 >= 0.55 && bestVtxScore >= 7) return true;
  return false;
}

function longestRivalRoadsBuilt(game: GameState, selfIndex: number): number {
  let max = 0;
  for (let p = 0; p < game.playerCount; p++) {
    if (p === selfIndex) continue;
    const r = game.roadsBuilt[p] ?? 0;
    if (r > max) max = r;
  }
  return max;
}

function openVertexScore(
  game: GameState,
  v: number,
  selfIndex: number,
  vals: ResourceValues,
  ctx: BotContext,
): number | null {
  if (game.settlements.has(v) || game.cities.has(v)) return null;
  let blocked = false;
  for (const w of adjacentVertices(game.graph, v)) {
    if (game.settlements.has(w) || game.cities.has(w)) {
      blocked = true;
      break;
    }
  }
  let s = scoreSettlementVertex(game, v, selfIndex, vals, ctx);
  if (blocked) s *= 0.35;
  return s;
}
