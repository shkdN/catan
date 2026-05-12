import { RESOURCES } from "@catan/shared";
import type { DevCardKind, Resource } from "@catan/shared";
import type { BoardGraph } from "@catan/engine";
import type { GameState } from "@catan/engine";
import { COST_CITY, COST_DEV, COST_ROAD, COST_SETTLEMENT } from "@catan/engine";
import { emptyGameVisualDeltas, type CardFlyEvent, type GameVisualDeltas } from "./types";

const STAGGER_BASE = 80;
const STAGGER_CAP = 540;
const FAN_OFFSET = 24;
const FAN_CAP = 120;
const MONOPOLY_FLIGHT_CAP = 12;

const vertexToEdgeCache = new WeakMap<BoardGraph, number[][]>();
function buildVertexToEdgeLists(g: BoardGraph): number[][] {
  const cached = vertexToEdgeCache.get(g);
  if (cached) return cached;
  const a: number[][] = Array.from({ length: g.vertexCount }, () => []);
  for (let e = 0; e < g.edgeCount; e++) {
    const [x, y] = g.edgeVertices[e]!;
    a[x]!.push(e);
    a[y]!.push(e);
  }
  vertexToEdgeCache.set(g, a);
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
          id: `v${next.version}:prod:h${h}:p${settler}:${resource}:${withinHex}`,
          resource,
          from: { kind: "hex", hexId: h },
          to: { kind: "player", player: settler },
          delayMs: flyDelay(globalIdx, withinHex),
        });
        globalIdx++;
        withinHex++;
      } else if (cityOwner !== undefined) {
        out.push({
          id: `v${next.version}:prod:h${h}:p${cityOwner}:${resource}:${withinHex}`,
          resource,
          from: { kind: "hex", hexId: h },
          to: { kind: "player", player: cityOwner },
          delayMs: flyDelay(globalIdx, withinHex),
        });
        globalIdx++;
        withinHex++;
        out.push({
          id: `v${next.version}:prod:h${h}:p${cityOwner}:${resource}:${withinHex}`,
          resource,
          from: { kind: "hex", hexId: h },
          to: { kind: "player", player: cityOwner },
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
      resource,
      from: { kind: "hex", hexId: h },
      to: { kind: "player", player },
      delayMs: flyDelay(globalIdx, 0),
    });
    globalIdx++;
  }
}

type Bundle = Partial<Record<Resource, number>>;

function bundleSize(b: Bundle): number {
  let n = 0;
  for (const r of RESOURCES) n += b[r] ?? 0;
  return n;
}

function pushBundleFlights(
  out: CardFlyEvent[],
  bundle: Bundle,
  from: CardFlyEvent["from"],
  to: CardFlyEvent["to"],
  idPrefix: string,
  startIdx: number,
): number {
  let idx = startIdx;
  for (const r of RESOURCES) {
    const n = bundle[r] ?? 0;
    for (let k = 0; k < n; k++) {
      out.push({
        id: `${idPrefix}:${r}:${k}`,
        resource: r,
        from,
        to,
        delayMs: flyDelay(idx, k),
      });
      idx++;
    }
  }
  return idx;
}

function collectTradeFlyEvents(
  prev: GameState,
  next: GameState,
  out: CardFlyEvent[],
): void {
  const offer = prev.tradeOffer;
  if (!offer) return;
  if (next.tradeOffer !== null) return;
  // Resolution: confirm resources actually moved (filters cancel/reject).
  const fromPlayer = offer.from;
  const fromBefore = prev.resources[fromPlayer]!;
  const fromAfter = next.resources[fromPlayer]!;
  let movedAny = false;
  for (const r of RESOURCES) {
    if ((fromBefore[r] ?? 0) !== (fromAfter[r] ?? 0)) {
      movedAny = true;
      break;
    }
  }
  if (!movedAny) return;

  let partner: number;
  if (offer.kind === "direct") {
    if (offer.to === undefined) return;
    partner = offer.to;
  } else {
    // Broadcast: derive partner from diff (non-offerer whose resources changed).
    let derived = -1;
    for (let p = 0; p < next.playerCount; p++) {
      if (p === fromPlayer) continue;
      const before = prev.resources[p]!;
      const after = next.resources[p]!;
      let changed = false;
      for (const r of RESOURCES) {
        if ((before[r] ?? 0) !== (after[r] ?? 0)) {
          changed = true;
          break;
        }
      }
      if (changed) {
        derived = p;
        break;
      }
    }
    if (derived === -1) return;
    partner = derived;
  }

  const idBase = `v${next.version}:trade:p${fromPlayer}-p${partner}`;
  let idx = 0;
  idx = pushBundleFlights(
    out,
    offer.give as Bundle,
    { kind: "player", player: fromPlayer },
    { kind: "player", player: partner },
    `${idBase}:give`,
    idx,
  );
  pushBundleFlights(
    out,
    offer.want as Bundle,
    { kind: "player", player: partner },
    { kind: "player", player: fromPlayer },
    `${idBase}:want`,
    idx,
  );
}

function collectMaritimeFlyEvents(
  prev: GameState,
  next: GameState,
  out: CardFlyEvent[],
): void {
  if (prev.phase !== "MAIN" || next.phase !== "MAIN") return;
  if (prev.tradeOffer !== null || next.tradeOffer !== null) return;
  if (prev.activePlayer !== next.activePlayer) return;
  // Maritime is the only thing that swaps the active player's resources with the bank
  // without changing any pieces, dev hand, or another player's resources.
  for (let p = 0; p < next.playerCount; p++) {
    if (p === next.activePlayer) continue;
    const before = prev.resources[p]!;
    const after = next.resources[p]!;
    for (const r of RESOURCES) {
      if ((before[r] ?? 0) !== (after[r] ?? 0)) return;
    }
  }
  // Active player's dev hand unchanged (rules out dev card buy).
  if ((prev.devHands[next.activePlayer]?.length ?? 0) !== (next.devHands[next.activePlayer]?.length ?? 0)) {
    return;
  }
  // No piece spawned (rules out building costs).
  if (
    prev.roadsBuilt[next.activePlayer] !== next.roadsBuilt[next.activePlayer] ||
    prev.settlementsBuilt[next.activePlayer] !== next.settlementsBuilt[next.activePlayer] ||
    prev.citiesBuilt[next.activePlayer] !== next.citiesBuilt[next.activePlayer]
  ) {
    return;
  }
  const give: Bundle = {};
  const take: Bundle = {};
  const before = prev.resources[next.activePlayer]!;
  const after = next.resources[next.activePlayer]!;
  for (const r of RESOURCES) {
    const d = (after[r] ?? 0) - (before[r] ?? 0);
    if (d > 0) take[r] = d;
    else if (d < 0) give[r] = -d;
  }
  if (bundleSize(give) === 0 || bundleSize(take) === 0) return;
  // Bank should mirror inversely.
  for (const r of RESOURCES) {
    const bd = (next.bank[r] ?? 0) - (prev.bank[r] ?? 0);
    const expected = (give[r] ?? 0) - (take[r] ?? 0);
    if (bd !== expected) return;
  }
  const idBase = `v${next.version}:maritime:p${next.activePlayer}`;
  let idx = 0;
  idx = pushBundleFlights(
    out,
    give,
    { kind: "player", player: next.activePlayer },
    { kind: "bank" },
    `${idBase}:give`,
    idx,
  );
  pushBundleFlights(
    out,
    take,
    { kind: "bank" },
    { kind: "player", player: next.activePlayer },
    `${idBase}:take`,
    idx,
  );
}

function collectRobberStealFlyEvents(
  prev: GameState,
  next: GameState,
  out: CardFlyEvent[],
): void {
  // Steal triggers either when robberHex changes (auto-steal on move with single victim)
  // or when leaving ROBBER_STEAL phase (chosen victim).
  const robberMoved = prev.robberHex !== next.robberHex;
  const stealResolved = prev.phase === "ROBBER_STEAL" && next.phase !== "ROBBER_STEAL";
  if (!robberMoved && !stealResolved) return;

  let victim = -1;
  let thief = -1;
  let resource: Resource | null = null;
  for (let p = 0; p < next.playerCount; p++) {
    const before = prev.resources[p]!;
    const after = next.resources[p]!;
    for (const r of RESOURCES) {
      const d = (after[r] ?? 0) - (before[r] ?? 0);
      if (d === 1) {
        thief = p;
        resource = r;
      } else if (d === -1) {
        victim = p;
      } else if (d !== 0) {
        return;
      }
    }
  }
  if (victim === -1 || thief === -1 || resource === null) return;

  out.push({
    id: `v${next.version}:steal:p${victim}-p${thief}:${resource}`,
    resource,
    from: { kind: "player", player: victim },
    to: { kind: "player", player: thief },
    delayMs: 0,
  });
}

function devHandKindCount(hand: GameState["devHands"][number], kind: DevCardKind): number {
  let n = 0;
  for (const c of hand) if (c.kind === kind) n++;
  return n;
}

function collectYearOfPlentyFlyEvents(
  prev: GameState,
  next: GameState,
  out: CardFlyEvent[],
): void {
  const ap = next.activePlayer;
  const prevHand = prev.devHands[ap] ?? [];
  const nextHand = next.devHands[ap] ?? [];
  if (prevHand.length !== nextHand.length + 1) return;
  if (devHandKindCount(prevHand, "year_of_plenty") !== devHandKindCount(nextHand, "year_of_plenty") + 1) {
    return;
  }
  const before = prev.resources[ap]!;
  const after = next.resources[ap]!;
  const idBase = `v${next.version}:yop:p${ap}`;
  let idx = 0;
  for (const r of RESOURCES) {
    const d = (after[r] ?? 0) - (before[r] ?? 0);
    for (let k = 0; k < d; k++) {
      out.push({
        id: `${idBase}:${r}:${k}`,
        resource: r,
        from: { kind: "bank" },
        to: { kind: "player", player: ap },
        delayMs: flyDelay(idx, 0),
      });
      idx++;
    }
  }
}

function collectMonopolyFlyEvents(
  prev: GameState,
  next: GameState,
  out: CardFlyEvent[],
): void {
  const ap = next.activePlayer;
  const prevHand = prev.devHands[ap] ?? [];
  const nextHand = next.devHands[ap] ?? [];
  if (prevHand.length !== nextHand.length + 1) return;
  if (devHandKindCount(prevHand, "monopoly") !== devHandKindCount(nextHand, "monopoly") + 1) {
    return;
  }
  // Find the resource everyone else lost.
  let stolenResource: Resource | null = null;
  for (const r of RESOURCES) {
    let allOthersZero = true;
    for (let p = 0; p < next.playerCount; p++) {
      if (p === ap) continue;
      if ((next.resources[p]?.[r] ?? 0) !== 0) {
        allOthersZero = false;
        break;
      }
    }
    if (!allOthersZero) continue;
    let anyLoss = false;
    for (let p = 0; p < next.playerCount; p++) {
      if (p === ap) continue;
      if ((prev.resources[p]?.[r] ?? 0) > 0) {
        anyLoss = true;
        break;
      }
    }
    if (anyLoss) {
      stolenResource = r;
      break;
    }
  }
  if (stolenResource === null) return;
  const idBase = `v${next.version}:mono:p${ap}:${stolenResource}`;
  let idx = 0;
  let totalEmitted = 0;
  for (let p = 0; p < next.playerCount; p++) {
    if (p === ap) continue;
    const lost = prev.resources[p]?.[stolenResource] ?? 0;
    for (let k = 0; k < lost; k++) {
      if (totalEmitted >= MONOPOLY_FLIGHT_CAP) return;
      out.push({
        id: `${idBase}:p${p}:${k}`,
        resource: stolenResource,
        from: { kind: "player", player: p },
        to: { kind: "player", player: ap },
        delayMs: flyDelay(idx, 0),
      });
      idx++;
      totalEmitted++;
    }
  }
}

function collectDiscardFlyEvents(
  prev: GameState,
  next: GameState,
  out: CardFlyEvent[],
): void {
  for (let p = 0; p < next.playerCount; p++) {
    const wasReq = prev.discardRequired.has(p) && (prev.discardRequired.get(p) ?? 0) > 0;
    const stillReq = next.discardRequired.has(p) && (next.discardRequired.get(p) ?? 0) > 0;
    if (!wasReq || stillReq) continue;
    const before = prev.resources[p]!;
    const after = next.resources[p]!;
    const lost: Bundle = {};
    let any = false;
    for (const r of RESOURCES) {
      const d = (before[r] ?? 0) - (after[r] ?? 0);
      if (d > 0) {
        lost[r] = d;
        any = true;
      }
    }
    if (!any) continue;
    pushBundleFlights(
      out,
      lost,
      { kind: "player", player: p },
      { kind: "bank" },
      `v${next.version}:discard:p${p}`,
      0,
    );
  }
}

function collectBuildCostFlyEvents(
  prev: GameState,
  next: GameState,
  spawnedRoadCount: number,
  spawnedSettlementCount: number,
  spawnedCityCount: number,
  out: CardFlyEvent[],
): void {
  // Road building dev card pays no resources; only count costs paid in MAIN.
  const ap = next.activePlayer;
  const charged: Bundle = {};
  if (spawnedRoadCount > 0 && prev.phase === "MAIN") {
    for (const r of RESOURCES) charged[r] = (charged[r] ?? 0) + (COST_ROAD[r] ?? 0) * spawnedRoadCount;
  }
  if (spawnedSettlementCount > 0 && prev.phase === "MAIN") {
    for (const r of RESOURCES)
      charged[r] = (charged[r] ?? 0) + (COST_SETTLEMENT[r] ?? 0) * spawnedSettlementCount;
  }
  if (spawnedCityCount > 0 && prev.phase === "MAIN") {
    for (const r of RESOURCES) charged[r] = (charged[r] ?? 0) + (COST_CITY[r] ?? 0) * spawnedCityCount;
  }
  if (bundleSize(charged) === 0) return;
  pushBundleFlights(
    out,
    charged,
    { kind: "player", player: ap },
    { kind: "bank" },
    `v${next.version}:build:p${ap}`,
    0,
  );
}

function collectDevCardBuyFlyEvents(
  prev: GameState,
  next: GameState,
  out: CardFlyEvent[],
): void {
  if (next.devDeck.length >= prev.devDeck.length) return;
  const ap = next.activePlayer;
  const grew = (next.devHands[ap]?.length ?? 0) - (prev.devHands[ap]?.length ?? 0);
  if (grew !== 1) return;
  const cost: Bundle = {};
  for (const r of RESOURCES) cost[r] = COST_DEV[r] ?? 0;
  pushBundleFlights(
    out,
    cost,
    { kind: "player", player: ap },
    { kind: "bank" },
    `v${next.version}:dev:p${ap}`,
    0,
  );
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
  collectTradeFlyEvents(prev, next, o.cardFlyEvents);
  collectMaritimeFlyEvents(prev, next, o.cardFlyEvents);
  collectRobberStealFlyEvents(prev, next, o.cardFlyEvents);
  collectYearOfPlentyFlyEvents(prev, next, o.cardFlyEvents);
  collectMonopolyFlyEvents(prev, next, o.cardFlyEvents);
  collectDiscardFlyEvents(prev, next, o.cardFlyEvents);

  // Build cost flights only fire for newly spawned pieces during MAIN (not setup, not road-building card).
  collectBuildCostFlyEvents(
    prev,
    next,
    o.spawningRoadEdgeIds.size,
    // City upgrades occupy a vertex that already had a settlement; only true new settlements pay cost.
    o.spawningSettlementVertices.size,
    o.newCityAtVertices.size,
    o.cardFlyEvents,
  );
  collectDevCardBuyFlyEvents(prev, next, o.cardFlyEvents);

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
