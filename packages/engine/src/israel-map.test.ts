import { describe, expect, it } from "vitest";
import { RESOURCES } from "@catan/shared";
import { boardCenterHex, buildBoardGraph, createGameState, generateBoard } from "./index.js";
import type { BoardGraph } from "./index.js";

/** Hexes reachable from hex 0 by walking the neighbour graph. */
function reachableHexCount(graph: BoardGraph): number {
  const seen = new Set<number>([0]);
  const queue = [0];
  while (queue.length) {
    const h = queue.shift()!;
    for (const n of graph.neighbors[h]!) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen.size;
}

function shareVertex(graph: BoardGraph, e1: number, e2: number): boolean {
  const [a0, a1] = graph.edgeVertices[e1]!;
  const [b0, b1] = graph.edgeVertices[e2]!;
  return a0 === b0 || a0 === b1 || a1 === b0 || a1 === b1;
}

describe("israel board graph", () => {
  it("has 26 hexes that form one connected region", () => {
    const g = buildBoardGraph("israel");
    expect(g.hexCount).toBe(26);
    expect(reachableHexCount(g)).toBe(26);
  });

  it("pairs every edge with at least one bordering hex", () => {
    const g = buildBoardGraph("israel");
    for (let e = 0; e < g.edgeCount; e++) {
      expect(g.edgeHexes[e]!.filter((h) => h >= 0).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("places 9 harbors on coastal edges with no two sharing a vertex", () => {
    const g = buildBoardGraph("israel");
    const harborEdges: number[] = [];
    for (let e = 0; e < g.edgeCount; e++) {
      if (g.edgeHarbor[e]) harborEdges.push(e);
    }
    expect(harborEdges.length).toBe(9);
    for (const e of harborEdges) {
      // A harbor only ever sits on a coastal edge (one side is open water).
      expect(g.edgeHexes[e]!.filter((h) => h >= 0).length).toBe(1);
    }
    for (let i = 0; i < harborEdges.length; i++) {
      for (let j = i + 1; j < harborEdges.length; j++) {
        expect(shareVertex(g, harborEdges[i]!, harborEdges[j]!)).toBe(false);
      }
    }
  });

  it("offers each resource as a 2:1 harbor plus four generic ports", () => {
    const g = buildBoardGraph("israel");
    const harborEdges: number[] = [];
    for (let e = 0; e < g.edgeCount; e++) {
      if (g.edgeHarbor[e]) harborEdges.push(e);
    }
    const specifics = RESOURCES.map(
      (r) =>
        harborEdges.filter(
          (e) => g.edgeHarbor[e]?.type === "specific" && g.edgeHarbor[e]?.resource === r,
        ).length,
    );
    expect(specifics.every((c) => c === 1)).toBe(true);
    expect(harborEdges.filter((e) => g.edgeHarbor[e]?.type === "generic").length).toBe(4);
  });
});

describe("israel board generation", () => {
  it("lays out 24 producing hexes and 2 deserts with no adjacent 6 and 8", () => {
    const g = buildBoardGraph("israel");
    for (let seed = 0; seed < 30; seed++) {
      const b = generateBoard(g, seed, false, "israel");
      expect(b.terrain.length).toBe(26);
      expect(b.terrain.filter((t) => t === "desert").length).toBe(2);
      for (let h = 0; h < g.hexCount; h++) {
        // Producing hexes carry a number; deserts never do.
        if (b.terrain[h] === "desert") expect(b.number[h]).toBeNull();
        else expect(typeof b.number[h]).toBe("number");
      }
      for (let a = 0; a < g.hexCount; a++) {
        const na = b.number[a];
        if (na !== 6 && na !== 8) continue;
        for (const nb of g.neighbors[a]!) {
          const n2 = b.number[nb];
          expect(na === 6 && n2 === 8).toBe(false);
          expect(na === 8 && n2 === 6).toBe(false);
        }
      }
    }
  });

  it("ignores the beginner layout on the israel map", () => {
    const g = buildBoardGraph("israel");
    const b = generateBoard(g, 1, true, "israel");
    expect(b.terrain.length).toBe(26);
    expect(b.terrain.filter((t) => t === "desert").length).toBe(2);
  });
});

describe("createGameState on the israel map", () => {
  it("builds a 26-hex board with the robber on a desert", () => {
    const s = createGameState(4, 1, false, 10, "base", "shared", "rim", "israel");
    expect(s.graph.hexCount).toBe(26);
    expect(s.terrain[s.robberHex]).toBe("desert");
    expect(s.phase).toBe("SETUP_R1_SETTLEMENT");
  });

  it("reveals an interior centre hex for a fog-of-war rim opening", () => {
    const s = createGameState(2, 7, false, 10, "fog-of-war", "shared", "rim", "israel");
    const center = boardCenterHex(s.graph);
    // The centre is a genuine middle hex, not the top corner the old "0,0"
    // lookup would have picked.
    expect(center).not.toBe(0);
    expect(s.graph.neighbors[center]!.length).toBe(6);
    expect(s.revealedHexes).toContain(center);
    for (const n of s.graph.neighbors[center]!) {
      expect(s.revealedHexes).toContain(n);
    }
  });
});
