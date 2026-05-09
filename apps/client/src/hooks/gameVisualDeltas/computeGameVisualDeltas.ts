import { RESOURCES } from "@catan/shared";
import type { Resource } from "@catan/shared";
import type { BoardGraph } from "@catan/engine";
import type { GameState } from "@catan/engine";
import { emptyGameVisualDeltas, type CardFlyEvent, type GameVisualDeltas } from "./types";

const STAGGER_BASE = 80;
const STAGGER_CAP = 540;
const FAN_OFFSET = 24;
const FAN_CAP = 120;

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

function flyDelay(globalIdx: number, withinHexIdx: number): number {
  return (
    Math.min(globalIdx * STAGGER_BASE, STAGGER_CAP) +
    Math.min(withinHexIdx * FAN_OFFSET, FAN_CAP)
  );
}

function collectProductionFlyEvents(
  next: GameState,
  hexes: Set<number>,
  out: CardFlyEvent[],
): void {
  let globalIdx = 0;
  for (const h of hexes) {
    const t = next.terrain[h];
    if (t === "desert") continue;
    const resource = t as Resource;
    let withinHex = 0;
    for (const v of next.graph.hexVertices[h] ?? []) {
      const settler = next.settlements.get(v);
      const cityOwner = next.cities.get(v);
      if (settler !== undefined) {
        out.push({
          id: `v${next.version}:h${h}:p${settler}:${resource}:${withinHex}`,
          hexId: h,
          player: settler,
          resource,
          delayMs: flyDelay(globalIdx, withinHex),
        });
        globalIdx++;
        withinHex++;
      } else if (cityOwner !== undefined) {
        out.push({
          id: `v${next.version}:h${h}:p${cityOwner}:${resource}:${withinHex}`,
          hexId: h,
          player: cityOwner,
          resource,
          delayMs: flyDelay(globalIdx, withinHex),
        });
        globalIdx++;
        withinHex++;
        out.push({
          id: `v${next.version}:h${h}:p${cityOwner}:${resource}:${withinHex}`,
          hexId: h,
          player: cityOwner,
          resource,
          delayMs: flyDelay(globalIdx, withinHex),
        });
        globalIdx++;
        withinHex++;
      }
    }
  }
}

function collectSetupR2FlyEvents(
  prev: GameState,
  next: GameState,
  out: CardFlyEvent[],
): void {
  if (prev.phase !== "SETUP_R2_SETTLEMENT" || next.phase !== "SETUP_R2_ROAD") return;
  const v = next.lastSettlementVertex;
  if (v === null) return;
  const player = next.settlements.get(v);
  if (player === undefined) return;
  let globalIdx = 0;
  for (const h of next.graph.vertexHexes[v] ?? []) {
    const t = next.terrain[h];
    if (t === "desert") continue;
    const resource = t as Resource;
    out.push({
      id: `v${next.version}:setup:h${h}:p${player}:${resource}`,
      hexId: h,
      player,
      resource,
      delayMs: flyDelay(globalIdx, 0),
    });
    globalIdx++;
  }
}

export function computeGameVisualDeltas(
  prev: GameState,
  next: GameState,
  viewerIndex: number,
): GameVisualDeltas {
  const o = emptyGameVisualDeltas();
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
      collectProductionFlyEvents(next, o.productionHexes, o.cardFlyEvents);
    }
  }

  collectSetupR2FlyEvents(prev, next, o.cardFlyEvents);

  for (const r of RESOURCES) {
    const d = (next.bank[r] ?? 0) - (prev.bank[r] ?? 0);
    if (d !== 0) o.bankDelta[r] = d;
  }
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
    o.bankDelta = {};
  }

  return o;
}
