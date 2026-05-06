import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { BoardGraph } from "@catan/engine";
import type { GameState } from "@catan/engine";
import { emptyGameVisualDeltas, type GameVisualDeltas } from "./types";

const EMPTY_BANK_DELTA = Object.freeze({}) as Partial<Record<Resource, number>>;

function buildVertexToEdgeLists(g: BoardGraph): number[][] {
  const a: number[][] = Array.from({ length: g.vertexCount }, () => []);
  for (let e = 0; e < g.edgeCount; e++) {
    const [x, y] = g.edgeVertices[e]!;
    a[x]!.push(e);
    a[y]!.push(e);
  }
  return a;
}

function countPlayerRoadsAtVertex(
  ve: number[][],
  prev: GameState,
  v: number,
  p: number,
): number {
  let n = 0;
  for (const e of ve[v] ?? []) {
    if (prev.roads.get(e) === p) n++;
  }
  return n;
}

function roadBuildFromVertex(
  prev: GameState,
  next: GameState,
  eid: number,
  p: number,
  ve: number[][],
): number {
  const [v0, v1] = next.graph.edgeVertices[eid]!;
  if (prev.phase === "SETUP_R1_ROAD" || prev.phase === "SETUP_R2_ROAD") {
    const ls = prev.lastSettlementVertex;
    if (ls === v0) return v0;
    if (ls === v1) return v1;
  }
  const c0 = countPlayerRoadsAtVertex(ve, prev, v0, p);
  const c1 = countPlayerRoadsAtVertex(ve, prev, v1, p);
  if (c0 < c1) return v1;
  if (c1 < c0) return v0;
  const s0 = prev.settlements.get(v0) === p || prev.cities.get(v0) === p;
  const s1 = prev.settlements.get(v1) === p || prev.cities.get(v1) === p;
  if (s0 && !s1) return v0;
  if (s1 && !s0) return v1;
  return v0;
}

function productionHexesForRoll(next: GameState, diceSum: number): Set<number> {
  const out = new Set<number>();
  for (let h = 0; h < next.graph.hexCount; h++) {
    if (h === next.robberHex) continue;
    if (next.number[h] !== diceSum) continue;
    if (next.terrain[h] === "desert") continue;
    out.add(h);
  }
  return out;
}

export function computeGameVisualDeltas(
  prev: GameState,
  next: GameState,
  viewerIndex: number,
): GameVisualDeltas {
  const o = emptyGameVisualDeltas();
  o.bankDelta = EMPTY_BANK_DELTA;
  if (next.version <= prev.version) return o;

  for (const e of next.roads.keys()) {
    if (!prev.roads.has(e)) o.spawningRoadEdgeIds.add(e);
  }
  const ve = buildVertexToEdgeLists(next.graph);
  for (const e of o.spawningRoadEdgeIds) {
    const p = next.roads.get(e);
    if (p === undefined) continue;
    o.roadBuildFromByEdge.set(e, roadBuildFromVertex(prev, next, e, p, ve));
  }

  for (const v of next.settlements.keys()) {
    if (!prev.settlements.has(v) && !next.cities.has(v)) o.spawningSettlementVertices.add(v);
  }

  for (const v of next.cities.keys()) {
    if (!prev.cities.has(v)) o.newCityAtVertices.add(v);
  }

  for (const v of next.cities.keys()) {
    if (prev.settlements.has(v) && !prev.cities.has(v)) o.cityUpgradedAtVertex = v;
  }

  if (prev.dice === null && next.dice !== null) {
    const sum = next.dice[0]! + next.dice[1]!;
    if (sum !== 7) {
      for (const h of productionHexesForRoll(next, sum)) o.productionHexes.add(h);
    }
  }

  let bankDeltaMut: Partial<Record<Resource, number>> | null = null;
  for (const r of RESOURCES) {
    const d = (next.bank[r] ?? 0) - (prev.bank[r] ?? 0);
    if (d !== 0) {
      if (bankDeltaMut === null) bankDeltaMut = {};
      bankDeltaMut[r] = d;
    }
  }
  if (bankDeltaMut !== null) o.bankDelta = bankDeltaMut;
  o.devDeckDelta = next.devDeck.length - prev.devDeck.length;
  o.activePlayerChanged = prev.activePlayer !== next.activePlayer;
  o.phaseChanged = prev.phase !== next.phase;

  const hPrev = prev.devHands[viewerIndex] ?? [];
  const hNext = next.devHands[viewerIndex] ?? [];
  o.viewerGainedDevCard = hNext.length > hPrev.length;

  if (
    o.spawningRoadEdgeIds.size > 0 ||
    o.spawningSettlementVertices.size > 0 ||
    o.newCityAtVertices.size > 0
  ) {
    o.bankDelta = EMPTY_BANK_DELTA;
  }

  return o;
}
