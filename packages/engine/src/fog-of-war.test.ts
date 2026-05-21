import { describe, expect, it } from "vitest";
import type { GameMode } from "@catan/shared";
import type { GameState } from "./game-types.js";
import {
  applyCommand,
  applyFogMask,
  createGameState,
  gameStateFromJson,
  gameStateToJson,
  legalRoadEdges,
  legalSettlementVertices,
} from "./index.js";
import type { SerializedGameState } from "./index.js";

const allHexes = (s: GameState): number[] =>
  Array.from({ length: s.graph.hexCount }, (_, i) => i);

const ROAD_COST = { wood: 1, brick: 1, sheep: 0, wheat: 0, ore: 0 } as const;

/**
 * A game forced into MAIN with player 0 owning one settlement and a connecting
 * road around the centre hex, so a main-phase BUILD_ROAD is legal.
 */
function freshMain(seed: number, gameMode: GameMode): GameState {
  const s = createGameState(2, seed, false, 10, gameMode);
  const graph = s.graph;
  s.phase = "MAIN";
  s.activePlayer = 0;
  const v = graph.hexVertices[9]![0]!;
  const startEdge = graph.hexEdges[9]!.find((e) => {
    const [a, b] = graph.edgeVertices[e]!;
    return a === v || b === v;
  })!;
  s.settlements = new Map([[v, 0]]);
  s.roads = new Map([[startEdge, 0]]);
  return s;
}

/** First legal main-phase road for player 0, plus the land hexes it touches. */
function firstLegalRoad(s: GameState): { edge: number; hexes: number[] } {
  const legal = legalRoadEdges(s.graph, 0, s.roads, s.settlements, s.cities, null);
  expect(legal.length).toBeGreaterThan(0);
  const edge = legal[0]!;
  const hexes = (s.graph.edgeHexes[edge] ?? []).filter((h) => h >= 0);
  expect(hexes.length).toBeGreaterThan(0);
  return { edge, hexes };
}

describe("fog of war — initial reveal", () => {
  it("starts a fog game with the centre region and the desert revealed", () => {
    const s = createGameState(4, 1, false, 10, "fog-of-war");
    const c = s.graph.axialToHexId.get("0,0")!;
    const expected = new Set<number>([c, ...s.graph.neighbors[c]!]);
    s.terrain.forEach((t, h) => {
      if (t === "desert") expected.add(h);
    });
    expect(new Set(s.revealedHexes)).toEqual(expected);
    // The desert is a landmark — revealed from the very start.
    expect(s.revealedHexes).toContain(s.terrain.indexOf("desert"));
  });

  it("starts a full-map fog game with only the desert revealed", () => {
    const s = createGameState(4, 1, false, 10, "fog-of-war-full");
    const deserts = s.terrain
      .map((t, h) => (t === "desert" ? h : -1))
      .filter((h) => h >= 0);
    expect(new Set(s.revealedHexes)).toEqual(new Set(deserts));
    // The centre is NOT pre-revealed in full-map mode — opening play is blind.
    const c = s.graph.axialToHexId.get("0,0")!;
    if (s.terrain[c] !== "desert") expect(s.revealedHexes).not.toContain(c);
  });

  it("starts a base game with every hex revealed", () => {
    const s = createGameState(4, 1, false);
    expect(s.revealedHexes.length).toBe(s.graph.hexCount);
    expect(s.gameMode).toBe("base");
  });
});

describe("fog of war — setup placements", () => {
  it("reveal touched hexes but never grant the pioneer reward", () => {
    const s = createGameState(2, 5, false, 10, "fog-of-war");
    const ap = s.activePlayer;
    const v = legalSettlementVertices(s.graph, s.settlements, s.cities, s.roads, ap, false)[0]!;
    const touched = s.graph.vertexHexes[v]!;
    const before = { ...s.resources[ap]! };
    const r = applyCommand(s, ap, { type: "PLACE_SETUP_SETTLEMENT", vertexId: v });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const h of touched) expect(r.value.state.revealedHexes).toContain(h);
    expect(r.value.state.resources[ap]).toEqual(before);
    expect(r.value.lastAction).toBeUndefined();
  });
});

describe("fog of war — pioneer reward", () => {
  it("pays +1 of the terrain when a mid-game road first reveals a producing hex", () => {
    const s = freshMain(5, "fog-of-war");
    const { edge, hexes } = firstLegalRoad(s);
    const target = hexes[0]!;
    s.revealedHexes = allHexes(s).filter((h) => h !== target);
    s.terrain[target] = "ore";
    s.resources[0] = { ...ROAD_COST };
    const bankOre = s.bank.ore;
    const r = applyCommand(s, 0, { type: "BUILD_ROAD", edgeId: edge });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ns = r.value.state;
    expect(ns.revealedHexes).toContain(target);
    expect(ns.resources[0].ore).toBe(1);
    expect(ns.bank.ore).toBe(bankOre - 1);
    expect(r.value.lastAction).toEqual({
      kind: "discovery",
      player: 0,
      hexes: [{ hexId: target, resource: "ore" }],
    });
  });

  it("grants nothing when the road only touches already-revealed hexes", () => {
    const s = freshMain(5, "fog-of-war");
    const { edge } = firstLegalRoad(s);
    s.revealedHexes = allHexes(s);
    s.resources[0] = { ...ROAD_COST };
    const r = applyCommand(s, 0, { type: "BUILD_ROAD", edgeId: edge });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.lastAction?.kind).toBe("buildCost");
    expect(r.value.state.resources[0]).toEqual({
      wood: 0,
      brick: 0,
      sheep: 0,
      wheat: 0,
      ore: 0,
    });
  });

  it("reveals a desert without paying a reward", () => {
    const s = freshMain(5, "fog-of-war");
    const { edge, hexes } = firstLegalRoad(s);
    const target = hexes[0]!;
    s.revealedHexes = allHexes(s).filter((h) => h !== target);
    s.terrain[target] = "desert";
    s.resources[0] = { ...ROAD_COST };
    const r = applyCommand(s, 0, { type: "BUILD_ROAD", edgeId: edge });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.state.revealedHexes).toContain(target);
    expect(r.value.state.resources[0]).toEqual({
      wood: 0,
      brick: 0,
      sheep: 0,
      wheat: 0,
      ore: 0,
    });
    expect(r.value.lastAction).toEqual({
      kind: "discovery",
      player: 0,
      hexes: [{ hexId: target, resource: null }],
    });
  });

  it("reveals the hex but pays nothing when the bank is empty", () => {
    const s = freshMain(5, "fog-of-war");
    const { edge, hexes } = firstLegalRoad(s);
    const target = hexes[0]!;
    s.revealedHexes = allHexes(s).filter((h) => h !== target);
    s.terrain[target] = "ore";
    s.bank.ore = 0;
    s.resources[0] = { ...ROAD_COST };
    const r = applyCommand(s, 0, { type: "BUILD_ROAD", edgeId: edge });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.state.revealedHexes).toContain(target);
    expect(r.value.state.resources[0].ore).toBe(0);
    expect(r.value.state.bank.ore).toBe(0);
  });

  it("pays the reward for a Road Building road driven into the fog", () => {
    const s = freshMain(5, "fog-of-war");
    const { edge, hexes } = firstLegalRoad(s);
    const target = hexes[0]!;
    s.revealedHexes = allHexes(s).filter((h) => h !== target);
    s.terrain[target] = "ore";
    s.phase = "ROAD_BUILDING";
    s.roadBuildingRemaining = 2;
    const bankOre = s.bank.ore;
    const r = applyCommand(s, 0, { type: "BUILD_ROAD", edgeId: edge });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.state.resources[0].ore).toBe(1);
    expect(r.value.state.bank.ore).toBe(bankOre - 1);
    expect(r.value.lastAction?.kind).toBe("discovery");
  });

  it("never reveals or rewards in base mode", () => {
    const s = freshMain(5, "base");
    const { edge, hexes } = firstLegalRoad(s);
    s.revealedHexes = s.revealedHexes.filter((h) => h !== hexes[0]);
    s.resources[0] = { ...ROAD_COST };
    const r = applyCommand(s, 0, { type: "BUILD_ROAD", edgeId: edge });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.lastAction?.kind).toBe("buildCost");
  });
});

describe("fog of war — applyFogMask", () => {
  it("hides terrain and numbers of unrevealed, non-desert hexes for a fog game", () => {
    const s = createGameState(4, 3, false, 10, "fog-of-war");
    s.revealedHexes = [9, 4];
    const masked = applyFogMask(s);
    const visible = (h: number) => h === 9 || h === 4 || s.terrain[h] === "desert";
    expect(new Set(masked.fogHexes)).toEqual(
      new Set(allHexes(s).filter((h) => !visible(h))),
    );
    for (let h = 0; h < s.graph.hexCount; h++) {
      if (visible(h)) {
        expect(masked.terrain[h]).toBe(s.terrain[h]);
        expect(masked.number[h]).toBe(s.number[h]);
      } else {
        expect(masked.terrain[h]).toBe("desert");
        expect(masked.number[h]).toBe(null);
      }
    }
    // The authoritative state is left untouched.
    expect(s.fogHexes).toBeUndefined();
  });

  it("is a no-op for base mode and for ended games", () => {
    const base = createGameState(4, 3, false, 10, "base");
    expect(applyFogMask(base)).toBe(base);
    const ended = createGameState(4, 3, false, 10, "fog-of-war");
    ended.phase = "ENDED";
    expect(applyFogMask(ended)).toBe(ended);
  });
});

describe("fog of war — serialization", () => {
  it("round-trips gameMode and revealedHexes through JSON", () => {
    const s = createGameState(3, 7, false, 10, "fog-of-war");
    s.revealedHexes = [9, 4, 5];
    const round = gameStateFromJson(gameStateToJson(s));
    expect(round.gameMode).toBe("fog-of-war");
    expect(round.revealedHexes).toEqual([9, 4, 5]);
  });

  it("backfills gameMode and revealedHexes for pre-feature snapshots", () => {
    const s = createGameState(3, 7, false);
    const json = { ...gameStateToJson(s) } as Record<string, unknown>;
    delete json.gameMode;
    delete json.revealedHexes;
    const round = gameStateFromJson(json as unknown as SerializedGameState);
    expect(round.gameMode).toBe("base");
    expect(round.revealedHexes).toEqual(allHexes(round));
  });
});
