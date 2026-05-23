import { describe, expect, it } from "vitest";
import { RESOURCES } from "@catan/shared";
import {
  applyCommand,
  buildStandardBoardGraph,
  canMaritime,
  COLONIST_HARBOR_EDGES_CLOCKWISE,
  COLONIST_HARBOR_SIDE,
  createGameState,
  createRng,
  generateBoard,
} from "./index.js";
import { legalRoadEdges, legalSettlementVertices, totalVp } from "./rules-helpers.js";

describe("createGameState", () => {
  it("begins setup R1 with robber on desert", () => {
    const s = createGameState(4, 1, true);
    expect(s.phase).toBe("SETUP_R1_SETTLEMENT");
    expect(s.terrain[s.robberHex]).toBe("desert");
  });

  it("supports two players", () => {
    const s = createGameState(2, 99, true);
    expect(s.playerCount).toBe(2);
    expect(s.resources.length).toBe(2);
    expect(s.phase).toBe("SETUP_R1_SETTLEMENT");
  });
});

describe("setup settlement", () => {
  it("advances to road phase", () => {
    const s0 = createGameState(3, 42, true);
    const ap = s0.activePlayer;
    const v0 = legalSettlementVertices(s0.graph, s0.settlements, s0.cities, s0.roads, ap, false)[0]!;
    const r = applyCommand(s0, ap, { type: "PLACE_SETUP_SETTLEMENT", vertexId: v0 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.state.phase).toBe("SETUP_R1_ROAD");
  });
});

describe("board generation", () => {
  it("random boards avoid adjacent 6 and 8", () => {
    const g = buildStandardBoardGraph();
    for (let seed = 0; seed < 30; seed++) {
      const b = generateBoard(g, seed, { mapVariant: "standard" });
      const nums = b.number;
      for (let a = 0; a < g.hexCount; a++) {
        const na = nums[a];
        if (na !== 6 && na !== 8) continue;
        for (const nb of g.neighbors[a]) {
          const n2 = nums[nb];
          if (n2 === 6 || n2 === 8) {
            expect(na === 6 && n2 === 8).toBe(false);
            expect(na === 8 && n2 === 6).toBe(false);
          }
        }
      }
    }
  });
});

describe("standard board graph", () => {
  it("places 9 harbors with no two on edges that share a vertex", () => {
    const g = buildStandardBoardGraph();
    const harborEdges: number[] = [];
    for (let e = 0; e < g.edgeCount; e++) {
      if (g.edgeHarbor[e]) harborEdges.push(e);
    }
    expect(harborEdges.length).toBe(9);
    function shareVertex(e1: number, e2: number): boolean {
      const [a0, a1] = g.edgeVertices[e1]!;
      const [b0, b1] = g.edgeVertices[e2]!;
      return a0 === b0 || a0 === b1 || a1 === b0 || a1 === b1;
    }
    for (let i = 0; i < harborEdges.length; i++) {
      for (let j = i + 1; j < harborEdges.length; j++) {
        expect(shareVertex(harborEdges[i]!, harborEdges[j]!)).toBe(false);
      }
    }
    expect([...harborEdges].sort((a, b) => a - b)).toEqual(
      [...COLONIST_HARBOR_EDGES_CLOCKWISE].sort((a, b) => a - b),
    );
    const specifics = RESOURCES.map((r) =>
      harborEdges.filter((e) => g.edgeHarbor[e]?.type === "specific" && g.edgeHarbor[e]?.resource === r).length,
    );
    expect(specifics.every((c) => c === 1)).toBe(true);
    expect(harborEdges.filter((e) => g.edgeHarbor[e]?.type === "generic").length).toBe(4);
    for (const e of COLONIST_HARBOR_EDGES_CLOCKWISE) {
      expect(g.edgeHarbor[e]).toBeTruthy();
    }
    const sides = { top: 0, bottom: 0, left: 0, right: 0 };
    for (const e of harborEdges) {
      sides[COLONIST_HARBOR_SIDE[e]!]++;
    }
    expect(sides).toEqual({ top: 2, bottom: 2, left: 2, right: 3 });
  });

  it("randomizes generic vs 2:1 slots when harbor RNG differs", () => {
    const a = buildStandardBoardGraph({ harborResourceRng: createRng(0x111) });
    const b = buildStandardBoardGraph({ harborResourceRng: createRng(0x999) });
    const ga = COLONIST_HARBOR_EDGES_CLOCKWISE.map((e) => a.edgeHarbor[e]?.type === "generic").join("");
    const gb = COLONIST_HARBOR_EDGES_CLOCKWISE.map((e) => b.edgeHarbor[e]?.type === "generic").join("");
    expect(ga).not.toBe(gb);
  });

  it("edgeHexes pairs every edge with the hexes that truly border it", () => {
    const g = buildStandardBoardGraph();
    for (let e = 0; e < g.edgeCount; e++) {
      const [v0, v1] = g.edgeVertices[e]!;
      for (const h of g.edgeHexes[e]!) {
        if (h < 0) continue;
        // A hex paired with an edge must list that edge among its sides and
        // own both of the edge's endpoint vertices.
        expect(g.hexEdges[h]).toContain(e);
        expect(g.hexVertices[h]).toContain(v0);
        expect(g.hexVertices[h]).toContain(v1);
      }
      // Every edge borders at least one hex (interior: 2, coastal: 1).
      expect(g.edgeHexes[e]!.filter((h) => h >= 0).length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("maritime", () => {
  it("allows 4:1 with four matching cards", () => {
    const graph = buildStandardBoardGraph();
    const res = { wood: 4, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const bank = { wood: 10, brick: 10, sheep: 10, wheat: 10, ore: 10 };
    expect(canMaritime(graph, res, bank, "wood", 4, "brick", 1, new Map(), new Map(), 0)).toBe(true);
  });

  it("allows repeating the same 4:1 rate in one command", () => {
    const graph = buildStandardBoardGraph();
    const res = { wood: 8, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const bank = { wood: 10, brick: 8, sheep: 10, wheat: 10, ore: 10 };
    expect(canMaritime(graph, res, bank, "wood", 8, "brick", 2, new Map(), new Map(), 0)).toBe(true);
  });

  it("rejects non-integer per-take ratio", () => {
    const graph = buildStandardBoardGraph();
    const res = { wood: 7, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const bank = { wood: 10, brick: 10, sheep: 10, wheat: 10, ore: 10 };
    expect(canMaritime(graph, res, bank, "wood", 7, "brick", 2, new Map(), new Map(), 0)).toBe(false);
  });
});

describe("discard on 7", () => {
  it("requires half rounded down for 8 cards", () => {
    let s = createGameState(3, 7, true);
    while (s.phase !== "PRE_ROLL") {
      const ap = s.activePlayer;
      if (s.phase.includes("SETTLEMENT")) {
        const v = legalSettlementVertices(s.graph, s.settlements, s.cities, s.roads, ap, false)[0];
        if (v === undefined) break;
        const r = applyCommand(s, ap, { type: "PLACE_SETUP_SETTLEMENT", vertexId: v });
        if (!r.ok) break;
        s = r.value.state;
      } else if (s.phase.includes("ROAD")) {
        const lv = s.lastSettlementVertex;
        if (lv === null) break;
        const e = legalRoadEdges(s.graph, ap, s.roads, s.settlements, s.cities, lv)[0];
        if (e === undefined) break;
        const r = applyCommand(s, ap, { type: "PLACE_SETUP_ROAD", edgeId: e });
        if (!r.ok) break;
        s = r.value.state;
      } else break;
    }
    if (s.phase !== "PRE_ROLL") return;
    const roller = s.activePlayer;
    s.resources[roller].wood = 8;
    let rolled = 0;
    while (rolled++ < 50) {
      const r = applyCommand(s, roller, { type: "ROLL_DICE" });
      if (!r.ok) break;
      s = r.value.state;
      if (s.dice && s.dice[0] + s.dice[1] === 7) break;
    }
    if (s.phase !== "DISCARD") return;
    expect(s.discardRequired.get(roller)).toBe(4);
  });
});

describe("win after largest army", () => {
  function advanceSetupToPreRoll(seed: number) {
    let s = createGameState(2, seed, true);
    while (s.phase !== "PRE_ROLL") {
      const ap = s.activePlayer;
      if (s.phase.includes("SETTLEMENT")) {
        const v = legalSettlementVertices(s.graph, s.settlements, s.cities, s.roads, ap, false)[0];
        if (v === undefined) return null;
        const r = applyCommand(s, ap, { type: "PLACE_SETUP_SETTLEMENT", vertexId: v });
        if (!r.ok) return null;
        s = r.value.state;
      } else if (s.phase.includes("ROAD")) {
        const lv = s.lastSettlementVertex;
        if (lv === null) return null;
        const e = legalRoadEdges(s.graph, ap, s.roads, s.settlements, s.cities, lv)[0];
        if (e === undefined) return null;
        const r = applyCommand(s, ap, { type: "PLACE_SETUP_ROAD", edgeId: e });
        if (!r.ok) return null;
        s = r.value.state;
      } else return null;
    }
    return s;
  }

  it("ends when PLAY_KNIGHT awards largest army and total reaches goal", () => {
    const base = advanceSetupToPreRoll(12);
    if (base === null) throw new Error("setup");
    let s = base;
    s.activePlayer = 0;
    s.phase = "MAIN";
    s.turnNumber = 20;
    s.dice = [3, 4];
    s.playedKnights = [2, 0];
    s.settlements = new Map([
      [10, 0],
      [11, 0],
      [12, 0],
    ]);
    s.cities = new Map([
      [20, 0],
      [21, 0],
    ]);
    s.devHands[0] = [
      { id: "k1", kind: "knight", boughtOnTurn: 1 },
      { id: "vp1", kind: "vp", boughtOnTurn: 1 },
    ];
    s.devPlayedThisTurn = false;
    expect(totalVp(s, 0)).toBe(8);
    const r = applyCommand(s, 0, { type: "PLAY_KNIGHT", handIndex: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.state.phase).toBe("ENDED");
    expect(r.value.state.winner).toBe(0);
    expect(totalVp(r.value.state, 0)).toBeGreaterThanOrEqual(10);
  });

  it("ends when knight before roll awards largest army and total reaches goal", () => {
    const base = advanceSetupToPreRoll(12);
    if (base === null) throw new Error("setup");
    let s = base;
    s.activePlayer = 0;
    s.phase = "PRE_ROLL";
    s.turnNumber = 20;
    s.dice = null;
    s.playedKnights = [2, 0];
    s.settlements = new Map([
      [10, 0],
      [11, 0],
      [12, 0],
    ]);
    s.cities = new Map([
      [20, 0],
      [21, 0],
    ]);
    s.devHands[0] = [
      { id: "k1", kind: "knight", boughtOnTurn: 1 },
      { id: "vp1", kind: "vp", boughtOnTurn: 1 },
    ];
    s.devPlayedThisTurn = false;
    expect(totalVp(s, 0)).toBe(8);
    const r = applyCommand(s, 0, { type: "PLAY_DEV_BEFORE_ROLL", handIndex: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.state.phase).toBe("ENDED");
    expect(r.value.state.winner).toBe(0);
  });
});

describe("crazy numbers", () => {
  const sortedTokens = (ns: (number | null)[]) =>
    ns.filter((n): n is number => n !== null).sort((a, b) => a - b);

  it("re-shuffles the number tokens every N player turns, preserving the multiset", () => {
    // crazyNumbersEvery = 2 → reshuffle on every 2nd END_TURN.
    let s = createGameState(4, 123, false, 10, "base", "shared", "rim", "standard", "random", 2);
    const original = sortedTokens(s.number);

    // First END_TURN: counter → 1, not divisible by 2, no reshuffle.
    s.phase = "MAIN";
    let r = applyCommand(s, s.activePlayer, { type: "END_TURN" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.lastAction).toBeUndefined();
    expect(r.value.state.number).toEqual(s.number);
    s = r.value.state;

    // Second END_TURN: counter → 2, divisible by 2 → reshuffle.
    const before = [...s.number];
    s.phase = "MAIN";
    r = applyCommand(s, s.activePlayer, { type: "END_TURN" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    s = r.value.state;
    expect(r.value.lastAction).toEqual({ kind: "numbersShuffled" });
    expect(sortedTokens(s.number)).toEqual(original); // same multiset of tokens
    expect(s.number.some((n, h) => n !== before[h])).toBe(true); // layout changed
    // Desert hexes still carry no number.
    s.terrain.forEach((t, h) => {
      if (t === "desert") expect(s.number[h]).toBeNull();
    });
    // The reshuffle still honours the no-adjacent-6/8 rule.
    for (let a = 0; a < s.graph.hexCount; a++) {
      const na = s.number[a];
      if (na !== 6 && na !== 8) continue;
      for (const b of s.graph.neighbors[a]!) {
        const nb = s.number[b];
        if (na === 6) expect(nb).not.toBe(8);
        if (na === 8) expect(nb).not.toBe(6);
      }
    }
  });

  it("never re-shuffles when crazyNumbersEvery is 0", () => {
    let s = createGameState(4, 456, false, 10, "base", "shared", "rim", "standard", "random", 0);
    const before = [...s.number];
    for (let i = 0; i < 8; i++) {
      s.phase = "MAIN";
      const r = applyCommand(s, s.activePlayer, { type: "END_TURN" });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.value.lastAction).toBeUndefined();
      s = r.value.state;
    }
    expect(s.number).toEqual(before);
  });
});
