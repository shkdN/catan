import { RESOURCES } from "@catan/shared";
import type { ActionHint, Resource } from "@catan/shared";
import type { BoardGraph } from "@catan/engine";
import type { GameState } from "@catan/engine";
import { COST_DEV } from "@catan/engine";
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

function collectFogReveals(prev: GameState, next: GameState, out: Set<number>): void {
  const prevFog = prev.fogHexes;
  if (!prevFog || prevFog.length === 0) return;
  const nextFog = new Set(next.fogHexes ?? []);
  for (const h of prevFog) {
    if (!nextFog.has(h)) out.add(h);
  }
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
          revealed: true,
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
          revealed: true,
        });
        globalIdx++;
        withinHex++;
        out.push({
          id: `v${next.version}:prod:h${h}:p${cityOwner}:${resource}:${withinHex}`,
          resource,
          from: { kind: "hex", hexId: h },
          to: { kind: "player", player: cityOwner },
          delayMs: flyDelay(globalIdx, withinHex),
          revealed: true,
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
      revealed: true,
    });
    globalIdx++;
  }
}

type Bundle = Partial<Record<Resource, number>>;

function pushBundleFlights(
  out: CardFlyEvent[],
  bundle: Bundle,
  from: CardFlyEvent["from"],
  to: CardFlyEvent["to"],
  idPrefix: string,
  startIdx: number,
  revealed: boolean = true,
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
        revealed,
      });
      idx++;
    }
  }
  return idx;
}

function collectTradeFromHint(
  next: GameState,
  hint: Extract<ActionHint, { kind: "trade" }>,
  out: CardFlyEvent[],
): void {
  const idBase = `v${next.version}:trade:p${hint.from}-p${hint.partner}`;
  let idx = 0;
  idx = pushBundleFlights(
    out,
    hint.give,
    { kind: "player", player: hint.from },
    { kind: "player", player: hint.partner },
    `${idBase}:give`,
    idx,
  );
  pushBundleFlights(
    out,
    hint.want,
    { kind: "player", player: hint.partner },
    { kind: "player", player: hint.from },
    `${idBase}:want`,
    idx,
  );
}

function collectMaritimeFromHint(
  next: GameState,
  hint: Extract<ActionHint, { kind: "maritime" }>,
  out: CardFlyEvent[],
): void {
  const idBase = `v${next.version}:maritime:p${hint.player}`;
  let idx = 0;
  idx = pushBundleFlights(
    out,
    hint.give,
    { kind: "player", player: hint.player },
    { kind: "bank" },
    `${idBase}:give`,
    idx,
  );
  pushBundleFlights(
    out,
    hint.take,
    { kind: "bank" },
    { kind: "player", player: hint.player },
    `${idBase}:take`,
    idx,
  );
}

function collectStealFromHint(
  next: GameState,
  hint: Extract<ActionHint, { kind: "steal" }>,
  out: CardFlyEvent[],
): void {
  const revealed = hint.resource !== null;
  // Placeholder resource for layout when the hint is redacted; never rendered
  // because `revealed=false` triggers a card-back in CardFlight.
  const resource: Resource = hint.resource ?? "wood";
  const id = revealed
    ? `v${next.version}:steal:p${hint.victim}-p${hint.thief}:${resource}`
    : `v${next.version}:steal:p${hint.victim}-p${hint.thief}`;
  out.push({
    id,
    resource,
    from: { kind: "player", player: hint.victim },
    to: { kind: "player", player: hint.thief },
    delayMs: 0,
    revealed,
  });
}

function collectYopFromHint(
  next: GameState,
  hint: Extract<ActionHint, { kind: "yop" }>,
  out: CardFlyEvent[],
): void {
  const idBase = `v${next.version}:yop:p${hint.player}`;
  hint.resources.forEach((r, k) => {
    out.push({
      id: `${idBase}:${r}:${k}`,
      resource: r,
      from: { kind: "bank" },
      to: { kind: "player", player: hint.player },
      delayMs: flyDelay(k, 0),
      revealed: true,
    });
  });
}

function collectMonopolyFromHint(
  next: GameState,
  hint: Extract<ActionHint, { kind: "monopoly" }>,
  out: CardFlyEvent[],
): void {
  const idBase = `v${next.version}:mono:p${hint.player}:${hint.resource}`;
  let idx = 0;
  let totalEmitted = 0;
  for (let p = 0; p < hint.perPlayerLost.length; p++) {
    if (p === hint.player) continue;
    const lost = hint.perPlayerLost[p] ?? 0;
    for (let k = 0; k < lost; k++) {
      if (totalEmitted >= MONOPOLY_FLIGHT_CAP) return;
      out.push({
        id: `${idBase}:p${p}:${k}`,
        resource: hint.resource,
        from: { kind: "player", player: p },
        to: { kind: "player", player: hint.player },
        delayMs: flyDelay(idx, 0),
        revealed: true,
      });
      idx++;
      totalEmitted++;
    }
  }
}

function collectDiscardFromHint(
  next: GameState,
  hint: Extract<ActionHint, { kind: "discard" }>,
  out: CardFlyEvent[],
): void {
  if (hint.bundle !== null) {
    pushBundleFlights(
      out,
      hint.bundle,
      { kind: "player", player: hint.player },
      { kind: "bank" },
      `v${next.version}:discard:p${hint.player}`,
      0,
      true,
    );
    return;
  }
  // Redacted: emit N face-down flights with a sentinel resource for layout.
  const sentinel: Resource = "wood";
  for (let k = 0; k < hint.count; k++) {
    out.push({
      id: `v${next.version}:discard:p${hint.player}:${k}`,
      resource: sentinel,
      from: { kind: "player", player: hint.player },
      to: { kind: "bank" },
      delayMs: flyDelay(k, 0),
      revealed: false,
    });
  }
}

function collectBuildCostFromHint(
  next: GameState,
  hint: Extract<ActionHint, { kind: "buildCost" }>,
  out: CardFlyEvent[],
): void {
  pushBundleFlights(
    out,
    hint.cost,
    { kind: "player", player: hint.player },
    { kind: "bank" },
    `v${next.version}:build:p${hint.player}`,
    0,
  );
}

function collectDevBuyFromHint(
  next: GameState,
  hint: Extract<ActionHint, { kind: "devBuy" }>,
  out: CardFlyEvent[],
): void {
  const cost: Bundle = {};
  for (const r of RESOURCES) cost[r] = COST_DEV[r] ?? 0;
  pushBundleFlights(
    out,
    cost,
    { kind: "player", player: hint.player },
    { kind: "bank" },
    `v${next.version}:dev:p${hint.player}`,
    0,
  );
  // The dev card itself flies from the deck to the buyer. Face-down for every
  // viewer — CardFlight already renders `SPRITES.developmentCard` (the dev-card
  // back) for `revealed: false`. The actual kind shows up in the buyer's
  // dev-hand UI when the flight lands.
  out.push({
    id: `v${next.version}:devcard:p${hint.player}`,
    resource: "wheat", // placeholder; not displayed because revealed=false
    from: { kind: "devDeck" },
    to: { kind: "player", player: hint.player },
    delayMs: 160,
    revealed: false,
  });
}

function collectDiscoveryFromHint(
  next: GameState,
  hint: Extract<ActionHint, { kind: "discovery" }>,
  out: CardFlyEvent[],
): void {
  // Fog-of-war pioneer bonus: each newly uncovered producing hex hands the
  // builder one card of its resource. Fly that card from the hex to the
  // player (deserts carry a null resource and award nothing).
  let idx = 0;
  for (const { hexId, resource } of hint.hexes) {
    if (resource === null) continue;
    out.push({
      id: `v${next.version}:discovery:h${hexId}:p${hint.player}:${resource}:${idx}`,
      resource,
      from: { kind: "hex", hexId },
      to: { kind: "player", player: hint.player },
      delayMs: flyDelay(idx, 0),
      revealed: true,
    });
    idx++;
  }
}

export function computeGameVisualDeltas(
  prev: GameState,
  next: GameState,
  viewerIndex: number,
  lastAction: ActionHint | null,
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

  // Production hexes are still derived from public state (dice + terrain + settlements).
  // collectProductionFlyEvents continues to drive the per-payout flights.
  if (prev.dice === null && next.dice !== null) {
    const sum = next.dice[0]! + next.dice[1]!;
    if (sum !== 7) {
      for (const h of productionHexesForRoll(next, sum)) o.productionHexes.add(h);
      collectProductionFlyEvents(next, o.productionHexes, o.cardFlyEvents);
    }
  }

  // Setup R2 production reads only public state (terrain, vertex hexes).
  collectSetupR2FlyEvents(prev, next, o.cardFlyEvents);
  collectFogReveals(prev, next, o.revealingFogHexes);

  // Action-hint–driven collectors. Each fires at most once per state version.
  if (lastAction) {
    switch (lastAction.kind) {
      case "steal":
        collectStealFromHint(next, lastAction, o.cardFlyEvents);
        break;
      case "discard":
        collectDiscardFromHint(next, lastAction, o.cardFlyEvents);
        break;
      case "monopoly":
        collectMonopolyFromHint(next, lastAction, o.cardFlyEvents);
        break;
      case "yop":
        collectYopFromHint(next, lastAction, o.cardFlyEvents);
        break;
      case "trade":
        collectTradeFromHint(next, lastAction, o.cardFlyEvents);
        break;
      case "maritime":
        collectMaritimeFromHint(next, lastAction, o.cardFlyEvents);
        break;
      case "buildCost":
        collectBuildCostFromHint(next, lastAction, o.cardFlyEvents);
        break;
      case "devBuy":
        collectDevBuyFromHint(next, lastAction, o.cardFlyEvents);
        break;
      case "production":
        // Production visuals already handled by the diff above. Hint exists
        // for symmetry / logs; no additional visual emission here.
        break;
      case "discovery":
        collectDiscoveryFromHint(next, lastAction, o.cardFlyEvents);
        break;
    }
  }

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
