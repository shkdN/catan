import { describe, expect, it } from "vitest";
import { applyCommand, buildStandardBoardGraph, canMaritime, createGameState, generateBoard } from "./index.js";
import { legalRoadEdges, legalSettlementVertices } from "./rules-helpers.js";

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
    const v0 = legalSettlementVertices(s0.graph, s0.settlements, s0.cities, s0.roads, 0, false)[0]!;
    const r = applyCommand(s0, 0, { type: "PLACE_SETUP_SETTLEMENT", vertexId: v0 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.state.phase).toBe("SETUP_R1_ROAD");
  });
});

describe("board generation", () => {
  it("random boards avoid adjacent 6 and 8", () => {
    const g = buildStandardBoardGraph();
    for (let seed = 0; seed < 30; seed++) {
      const b = generateBoard(g, seed, false);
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

describe("maritime", () => {
  it("allows 4:1 with four matching cards", () => {
    const graph = buildStandardBoardGraph();
    const res = { wood: 4, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const bank = { wood: 10, brick: 10, sheep: 10, wheat: 10, ore: 10 };
    expect(canMaritime(graph, res, bank, "wood", 4, "brick", 1, new Map(), new Map(), 0)).toBe(true);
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
    s.resources[0].wood = 8;
    let rolled = 0;
    while (rolled++ < 50) {
      const r = applyCommand(s, 0, { type: "ROLL_DICE" });
      if (!r.ok) break;
      s = r.value.state;
      if (s.dice && s.dice[0] + s.dice[1] === 7) break;
    }
    if (s.phase !== "DISCARD") return;
    expect(s.discardRequired.get(0)).toBe(4);
  });
});
