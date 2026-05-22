import { describe, expect, it } from "vitest";
import type { TerrainMode } from "@catan/shared";
import type { BoardGraph } from "./board-graph.js";
import {
  buildBoardGraph,
  buildStandardBoardGraph,
  ISRAEL_HEX_AXIAL,
  ISRAEL_MAP_DEFINITION,
} from "./board-graph.js";
import { israelNumberMultiset } from "./board-gen.js";
import { createGameState } from "./create-game.js";
import type { GameState } from "./game-types.js";
import { gameStateFromJson, gameStateToJson } from "./serialize.js";

/** BFS from the centre hex; returns how many hexes are reachable. */
function reachableHexCount(graph: BoardGraph): number {
  const seen = new Set<number>([graph.centerHex]);
  const queue: number[] = [graph.centerHex];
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

function harborEdgeIds(graph: BoardGraph): number[] {
  const out: number[] = [];
  for (let e = 0; e < graph.edgeCount; e++) {
    if (graph.edgeHarbor[e]) out.push(e);
  }
  return out;
}

/** An Israel-map game with the given terrain mode (and optional fog coverage). */
function israelGame(
  seed: number,
  terrainMode: TerrainMode,
  fogCoverage?: "rim" | "full",
): GameState {
  return createGameState(
    4,
    seed,
    false,
    10,
    fogCoverage ? "fog-of-war" : "base",
    "shared",
    fogCoverage ?? "rim",
    "israel",
    terrainMode,
  );
}

const TERRAIN_MODES: TerrainMode[] = ["random", "themed", "fixed"];

/** Total hexes / producing hexes on the Israel board. */
const ISRAEL_HEXES = 40;
const ISRAEL_DESERTS = 4;

describe("Israel board geometry", () => {
  it("builds a 40-hex board reachable as a single landmass", () => {
    const g = buildBoardGraph(ISRAEL_MAP_DEFINITION);
    expect(g.hexCount).toBe(ISRAEL_HEXES);
    expect(ISRAEL_HEX_AXIAL.length).toBe(ISRAEL_HEXES);
    expect(reachableHexCount(g)).toBe(ISRAEL_HEXES);
  });

  it("centres on the Gush Dan hex (#19)", () => {
    const g = buildBoardGraph(ISRAEL_MAP_DEFINITION);
    expect(g.centerHex).toBe(19);
    expect(ISRAEL_HEX_AXIAL[19]).toEqual({ q: -6, r: 8 });
  });

  it("every hex has 1–6 neighbours; degree-1 only at the panhandle tip and Eilat", () => {
    const g = buildBoardGraph(ISRAEL_MAP_DEFINITION);
    const degreeOne: number[] = [];
    for (let h = 0; h < g.hexCount; h++) {
      const d = g.neighbors[h]!.length;
      expect(d).toBeGreaterThanOrEqual(1);
      expect(d).toBeLessThanOrEqual(6);
      if (d === 1) degreeOne.push(h);
    }
    expect(degreeOne).toEqual([0, 39]);
  });

  it("places 7 harbors, all coastal, none sharing a vertex", () => {
    const g = buildBoardGraph(ISRAEL_MAP_DEFINITION);
    const harbors = harborEdgeIds(g);
    expect(harbors.length).toBe(7);
    for (const e of harbors) {
      const [a, b] = g.edgeHexes[e]!;
      expect(a < 0 || b < 0).toBe(true);
    }
    for (let i = 0; i < harbors.length; i++) {
      for (let j = i + 1; j < harbors.length; j++) {
        const [a0, a1] = g.edgeVertices[harbors[i]!]!;
        const [b0, b1] = g.edgeVertices[harbors[j]!]!;
        expect(a0 === b0 || a0 === b1 || a1 === b0 || a1 === b1).toBe(false);
      }
    }
  });

  it("renders a recognisable Israel silhouette", () => {
    const byRow = new Map<number, number[]>();
    ISRAEL_HEX_AXIAL.forEach((a) => {
      const row = byRow.get(a.r) ?? [];
      row.push(a.q);
      byRow.set(a.r, row);
    });
    let picture = "\n";
    for (const r of [...byRow.keys()].sort((a, b) => a - b)) {
      let line = "";
      for (const q of byRow.get(r)!.sort((a, b) => a - b)) {
        const col = Math.round((q + r / 2 + 4.5) * 3);
        while (line.length < col) line += " ";
        line += "<>";
      }
      picture += line + "\n";
    }
    // eslint-disable-next-line no-console
    console.log(picture);
    expect(byRow.size).toBe(16);
  });
});

describe("Israel terrain generation", () => {
  const RESOURCE_TOTALS = { wood: 7, sheep: 7, wheat: 8, brick: 7, ore: 7, desert: 4 };

  it.each(TERRAIN_MODES)("produces a valid board across many seeds (terrain=%s)", (mode) => {
    for (let seed = 0; seed < 60; seed++) {
      const s = israelGame(seed, mode);
      expect(s.terrain.length).toBe(ISRAEL_HEXES);
      expect(s.number.length).toBe(ISRAEL_HEXES);
      expect(s.terrain.filter((t) => t === "desert").length).toBe(ISRAEL_DESERTS);
      expect(s.terrain[s.robberHex]).toBe("desert");
      for (let h = 0; h < ISRAEL_HEXES; h++) {
        if (s.terrain[h] === "desert") expect(s.number[h]).toBeNull();
        else expect(typeof s.number[h]).toBe("number");
      }
      // No 6 may sit adjacent to an 8.
      for (let a = 0; a < ISRAEL_HEXES; a++) {
        const na = s.number[a];
        if (na !== 6 && na !== 8) continue;
        for (const b of s.graph.neighbors[a]!) {
          const nb = s.number[b];
          expect((na === 6 && nb === 8) || (na === 8 && nb === 6)).toBe(false);
        }
      }
      // Exactly the Israel number multiset is placed on the producing hexes.
      const placed = s.number.filter((n): n is number => n != null).sort((x, y) => x - y);
      expect(placed).toEqual([...israelNumberMultiset()].sort((x, y) => x - y));
    }
  });

  it.each(TERRAIN_MODES)("has the designed whole-board resource totals (terrain=%s)", (mode) => {
    const s = israelGame(7, mode);
    const tally: Record<string, number> = {};
    for (const t of s.terrain) tally[t] = (tally[t] ?? 0) + 1;
    expect(tally).toEqual(RESOURCE_TOTALS);
  });

  it("fixed mode is deterministic — identical board every game", () => {
    const a = israelGame(1, "fixed");
    const b = israelGame(98765, "fixed");
    expect(a.terrain).toEqual(b.terrain);
    expect(a.number).toEqual(b.number);
  });

  it("themed mode keeps every desert in the Negev (southern hexes)", () => {
    for (let seed = 0; seed < 40; seed++) {
      const s = israelGame(seed, "themed");
      for (let h = 0; h < ISRAEL_HEXES; h++) {
        if (s.terrain[h] === "desert") expect(h).toBeGreaterThanOrEqual(29);
      }
    }
  });

  it("random mode shuffles the board between seeds", () => {
    const a = israelGame(1, "random");
    const b = israelGame(2, "random");
    expect(a.terrain).not.toEqual(b.terrain);
  });
});

describe("Israel map with fog of war", () => {
  it("rim coverage reveals the centre cluster and the deserts", () => {
    const s = israelGame(3, "themed", "rim");
    const revealed = new Set(s.revealedHexes);
    expect(revealed.has(s.graph.centerHex)).toBe(true);
    for (const n of s.graph.neighbors[s.graph.centerHex]!) {
      expect(revealed.has(n)).toBe(true);
    }
    s.terrain.forEach((t, h) => {
      if (t === "desert") expect(revealed.has(h)).toBe(true);
    });
  });

  it("full coverage reveals only the deserts", () => {
    const s = israelGame(5, "themed", "full");
    const revealed = new Set(s.revealedHexes);
    s.terrain.forEach((t, h) => {
      expect(revealed.has(h)).toBe(t === "desert");
    });
  });
});

describe("Israel game state serialization", () => {
  it("round-trips the Israel board through JSON", () => {
    const s = israelGame(11, "fixed");
    const round = gameStateFromJson(JSON.parse(JSON.stringify(gameStateToJson(s))));
    expect(round.mapVariant).toBe("israel");
    expect(round.graph.hexCount).toBe(ISRAEL_HEXES);
    expect(round.graph.centerHex).toBe(19);
    expect(round.terrain).toEqual(s.terrain);
    expect(round.number).toEqual(s.number);
  });

  it("defaults mapVariant to standard for pre-maps saves", () => {
    const s = createGameState(4, 1, true);
    const raw = JSON.parse(JSON.stringify(gameStateToJson(s)));
    delete raw.mapVariant;
    const round = gameStateFromJson(raw);
    expect(round.mapVariant).toBe("standard");
  });
});

describe("standard board is unchanged by the map refactor", () => {
  it("still builds 19 hexes, 9 harbors, centre hex #9", () => {
    const g = buildStandardBoardGraph();
    expect(g.hexCount).toBe(19);
    expect(g.centerHex).toBe(9);
    expect(harborEdgeIds(g).length).toBe(9);
  });
});
