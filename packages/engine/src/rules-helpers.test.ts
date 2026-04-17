import { describe, expect, it } from "vitest";
import { buildStandardBoardGraph } from "./board-graph.js";
import { adjacentVertices, edgeBetween, legalRoadEdges } from "./rules-helpers.js";

describe("legalRoadEdges", () => {
  it("does not treat roads as connected across an opponent settlement", () => {
    const graph = buildStandardBoardGraph();
    for (let v = 0; v < graph.vertexCount; v++) {
      const n = adjacentVertices(graph, v);
      if (n.length < 2) continue;
      const u1 = n[0]!;
      const u2 = n.find((x) => x !== u1);
      if (u2 === undefined) continue;
      const e1 = edgeBetween(graph, v, u1);
      const e2 = edgeBetween(graph, v, u2);
      if (e1 === null || e2 === null) continue;
      const settlements = new Map<number, number>([[v, 1]]);
      const cities = new Map<number, number>();
      const roads = new Map<number, number>([[e1, 0]]);
      const legal = new Set(legalRoadEdges(graph, 0, roads, settlements, cities, null));
      expect(legal.has(e2)).toBe(false);
      return;
    }
    expect.fail("no suitable vertex on standard graph");
  });
});
