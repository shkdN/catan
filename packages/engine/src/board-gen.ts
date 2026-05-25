import type { MapVariant, Resource, Terrain, TerrainMode } from "@catan/shared";
import type { BoardGraph } from "./board-graph.js";
import { createRng, shuffleInPlace } from "./rng.js";

/** 4-player base: 4 wood, 4 sheep, 4 wheat, 3 brick, 3 ore, 1 desert */
export function terrainMultiset(): Terrain[] {
  return [
    ...Array(4).fill("wood"),
    ...Array(4).fill("sheep"),
    ...Array(4).fill("wheat"),
    ...Array(3).fill("brick"),
    ...Array(3).fill("ore"),
    "desert",
  ] as Terrain[];
}

export function numberMultiset(): number[] {
  return [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
}

/**
 * Big-standard 30-hex map: scaled-up base mix.
 * 6 wood, 6 sheep, 6 wheat, 5 brick, 5 ore, 2 desert = 30.
 */
export function bigStandardTerrainMultiset(): Terrain[] {
  return [
    ...Array(6).fill("wood"),
    ...Array(6).fill("sheep"),
    ...Array(6).fill("wheat"),
    ...Array(5).fill("brick"),
    ...Array(5).fill("ore"),
    ...Array(2).fill("desert"),
  ] as Terrain[];
}

/** Big-standard map: 28 number tokens for its 28 producing hexes. */
export function bigStandardNumberMultiset(): number[] {
  return [
    2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6,
    8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12,
  ];
}

/**
 * 37-hex hexagon map: bell-shaped tile mix.
 * 7 wood, 7 sheep, 7 wheat, 6 brick, 6 ore, 4 desert = 37.
 */
export function hexagonTerrainMultiset(): Terrain[] {
  return [
    ...Array(7).fill("wood"),
    ...Array(7).fill("sheep"),
    ...Array(7).fill("wheat"),
    ...Array(6).fill("brick"),
    ...Array(6).fill("ore"),
    ...Array(4).fill("desert"),
  ] as Terrain[];
}

/** Hexagon map: 33 number tokens for its 33 producing hexes. */
export function hexagonNumberMultiset(): number[] {
  return [
    2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
    8, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 11, 11, 11, 12, 12,
  ];
}

/** Israel map: 40 tiles — 7 wood, 7 sheep, 8 wheat, 7 brick, 7 ore, 4 desert. */
export function israelTerrainMultiset(): Terrain[] {
  return [
    ...Array(7).fill("wood"),
    ...Array(7).fill("sheep"),
    ...Array(8).fill("wheat"),
    ...Array(7).fill("brick"),
    ...Array(7).fill("ore"),
    ...Array(4).fill("desert"),
  ] as Terrain[];
}

/**
 * Israel map: 36 number tokens for its 36 producing hexes. The pip curve is
 * scaled from the standard board (avg ≈ 3.2, the 6/8 "red" tokens kept rare).
 */
export function israelNumberMultiset(): number[] {
  return [
    2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
    8, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 11, 11, 11, 11, 12, 12,
  ];
}

/**
 * Israel "themed" terrain — each geographic region draws from its own weighted
 * bag, shuffled within that region's hexes. Bags sum to the region size, and
 * the whole-board totals match `israelTerrainMultiset` (so the 36-token number
 * multiset always fits). hexIds are row-major north→south.
 */
const ISRAEL_REGIONS: readonly { hexes: readonly number[]; bag: () => Terrain[] }[] = [
  {
    // North / Galilee (rows 0-5) — green, forested, pasture.
    hexes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    bag: () =>
      [
        ...Array(5).fill("wood"),
        ...Array(5).fill("sheep"),
        ...Array(2).fill("wheat"),
        ...Array(1).fill("brick"),
        ...Array(1).fill("ore"),
      ] as Terrain[],
  },
  {
    // Center / Coast (rows 6-10) — the coastal grain belt and Judean hills.
    hexes: [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28],
    bag: () =>
      [
        ...Array(5).fill("wheat"),
        ...Array(4).fill("brick"),
        ...Array(4).fill("ore"),
        ...Array(1).fill("sheep"),
        ...Array(1).fill("wood"),
      ] as Terrain[],
  },
  {
    // Negev / South (rows 11-15) — desert and ore-rich highlands.
    hexes: [29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39],
    bag: () =>
      [
        ...Array(4).fill("desert"),
        ...Array(2).fill("ore"),
        ...Array(2).fill("brick"),
        ...Array(1).fill("wheat"),
        ...Array(1).fill("wood"),
        ...Array(1).fill("sheep"),
      ] as Terrain[],
  },
];

/**
 * Israel "fixed" terrain — one hand-authored thematic layout (hexId-indexed,
 * row-major): a green Galilee, the Jezreel wheat valley, a coastal grain belt,
 * the Judean hills, and an ore-rich Negev with the deserts in the deep south.
 * Identical every game.
 */
const ISRAEL_FIXED_TERRAIN: readonly Terrain[] = [
  "wood", //                               0     panhandle tip
  "wood", //                               1     panhandle
  "sheep", "wood", //                      2-3   upper Galilee
  "sheep", "wheat", "sheep", //            4-6   Galilee + Hula valley
  "wood", "ore", "sheep", "wood", //       7-10  Galilee
  "brick", "wheat", "sheep", //            11-13 Haifa / Jezreel valley
  "wheat", "brick", //                     14-15 Sharon / Samaria
  "wheat", "brick", //                     16-17 the waist (low pips)
  "wheat", "sheep", "wood", //             18-20 Gush Dan / Tel Aviv
  "wheat", "ore", "brick", "wheat", //     21-24 central / Judean hills
  "ore", "ore", "brick", "ore", //         25-28 northern Negev
  "wheat", "ore", "ore", "brick", //       29-32 Negev
  "sheep", "desert", "brick", //           33-35 Negev triangle
  "desert", "desert", //                   36-37 Negev / Arava
  "desert", //                             38    Arava
  "wood", //                               39    Eilat
];

/**
 * Israel "fixed" number tokens (hexId-indexed; `null` on the four deserts).
 * The 6/8 "red" tokens are placed so none sit adjacent, and the waist hexes
 * 16/17 get low pips so the pinch is not also a production hotspot.
 */
const ISRAEL_FIXED_NUMBERS: readonly (number | null)[] = [
  9, //                  0     panhandle tip
  6, //                  1     panhandle
  3, 10, //              2-3   upper Galilee
  8, 4, 11, //           4-6   Galilee
  5, 10, 9, 3, //        7-10  Galilee
  11, 8, 5, //           11-13 Haifa / Jezreel
  4, 2, //               14-15 Sharon
  2, 12, //              16-17 the waist (low pips)
  10, 6, 3, //           18-20 Gush Dan
  8, 5, 11, 4, //        21-24 central
  9, 12, 6, 3, //        25-28 northern Negev
  5, 10, 9, 4, //        29-32 Negev
  8, null, 11, //        33-35 Negev triangle
  null, null, //         36-37 deserts
  null, //               38    desert
  6, //                  39    Eilat
];

/** BFS layers from center hex */
export function hexVisitOrder(graph: BoardGraph, centerHex: number): number[] {
  const visited = new Set<number>([centerHex]);
  const order: number[] = [centerHex];
  const q: number[] = [centerHex];
  while (q.length) {
    const h = q.shift()!;
    for (const n of graph.neighbors[h]) {
      if (!visited.has(n)) {
        visited.add(n);
        order.push(n);
        q.push(n);
      }
    }
  }
  return order;
}

/** Rule: 6 and 8 tokens may not be on adjacent hexes */
function hasRedAdjacency(graph: BoardGraph, hexNumbers: (number | null)[]): boolean {
  for (let a = 0; a < graph.hexCount; a++) {
    const na = hexNumbers[a];
    if (na !== 6 && na !== 8) continue;
    for (const b of graph.neighbors[a]) {
      const nb = hexNumbers[b];
      if (nb === 6 || nb === 8) {
        if ((na === 6 && nb === 8) || (na === 8 && nb === 6)) return true;
      }
    }
  }
  return false;
}

export type GeneratedBoard = {
  terrain: Terrain[];
  number: (number | null)[];
  robberHex: number;
};

const BEGINNER_RING_TERRAIN: Resource[] = [
  "ore",
  "sheep",
  "wood",
  "wheat",
  "brick",
  "sheep",
  "ore",
  "wheat",
  "wood",
  "brick",
  "sheep",
  "ore",
  "wood",
  "wheat",
  "brick",
  "sheep",
  "wood",
  "brick",
];

const BEGINNER_RING_NUMBERS: number[] = [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11];

/**
 * Assign number tokens to producing hexes, retrying shuffles until no 6 sits
 * adjacent to an 8. The token multiset length must equal the producing-hex
 * count — a mismatch is a map-definition bug, so throw rather than mis-fill.
 */
export function assignNumbers(
  graph: BoardGraph,
  rng: () => number,
  terrain: readonly Terrain[],
  numberTokens: readonly number[],
): (number | null)[] {
  const prodHexes: number[] = [];
  for (let h = 0; h < graph.hexCount; h++) {
    if (terrain[h] !== "desert") prodHexes.push(h);
  }
  if (prodHexes.length !== numberTokens.length) {
    throw new Error(
      `board has ${prodHexes.length} producing hexes but ${numberTokens.length} number tokens`,
    );
  }
  const nums = [...numberTokens];
  const number: (number | null)[] = Array(graph.hexCount).fill(null);
  let attempts = 0;
  while (attempts++ < 800) {
    shuffleInPlace(nums, rng);
    for (let i = 0; i < graph.hexCount; i++) number[i] = null;
    prodHexes.forEach((h, idx) => {
      number[h] = nums[idx]!;
    });
    if (!hasRedAdjacency(graph, number)) break;
  }
  if (hasRedAdjacency(graph, number)) {
    throw new Error("Failed to assign number tokens without adjacent 6/8");
  }
  return number;
}

/**
 * Generic random-terrain board: shuffle a terrain multiset onto the hexes,
 * then place number tokens with the no-adjacent-red-tokens rule. Used by
 * any map that doesn't have its own themed/fixed layout (so: standard,
 * bigStandard, hexagon — and Israel's "random" mode reuses the same shape
 * via `israelTerrainMultiset` + `israelNumberMultiset`).
 */
function generateRandomBoard(
  graph: BoardGraph,
  rng: () => number,
  terrainBag: readonly Terrain[],
  numberBag: readonly number[],
): GeneratedBoard {
  if (terrainBag.length !== graph.hexCount) {
    throw new Error(
      `terrain multiset has ${terrainBag.length} tiles but map has ${graph.hexCount} hexes`,
    );
  }
  const tiles = [...terrainBag];
  shuffleInPlace(tiles, rng);
  const terrain: Terrain[] = Array(graph.hexCount).fill("desert");
  for (let i = 0; i < graph.hexCount; i++) terrain[i] = tiles[i]!;
  const number = assignNumbers(graph, rng, terrain, numberBag);
  return { terrain, number, robberHex: terrain.findIndex((t) => t === "desert") };
}

/** Standard map: the fixed beginner ring layout (deterministic). */
function generateBeginnerBoard(graph: BoardGraph): GeneratedBoard {
  const terrain: Terrain[] = Array(graph.hexCount).fill("desert");
  const number: (number | null)[] = Array(graph.hexCount).fill(null);
  const visit = hexVisitOrder(graph, graph.centerHex);
  terrain[visit[0]!] = "desert";
  for (let i = 1; i < visit.length; i++) terrain[visit[i]!] = BEGINNER_RING_TERRAIN[i - 1]!;
  let ni = 0;
  for (let i = 1; i < visit.length; i++) number[visit[i]!] = BEGINNER_RING_NUMBERS[ni++]!;
  return { terrain, number, robberHex: visit[0]! };
}

/** Israel map: terrain laid out per the selected `TerrainMode`. */
function generateIsraelBoard(
  graph: BoardGraph,
  rng: () => number,
  mode: TerrainMode,
): GeneratedBoard {
  if (mode === "fixed") {
    const terrain = [...ISRAEL_FIXED_TERRAIN];
    const number = [...ISRAEL_FIXED_NUMBERS];
    if (hasRedAdjacency(graph, number)) {
      throw new Error("Israel fixed layout places a 6 adjacent to an 8");
    }
    return { terrain, number, robberHex: terrain.findIndex((t) => t === "desert") };
  }

  const terrain: Terrain[] = Array(graph.hexCount).fill("desert");
  if (mode === "themed") {
    for (const region of ISRAEL_REGIONS) {
      const bag = region.bag();
      shuffleInPlace(bag, rng);
      region.hexes.forEach((h, i) => {
        terrain[h] = bag[i]!;
      });
    }
  } else {
    const tiles = israelTerrainMultiset();
    shuffleInPlace(tiles, rng);
    for (let i = 0; i < graph.hexCount; i++) terrain[i] = tiles[i]!;
  }
  const number = assignNumbers(graph, rng, terrain, israelNumberMultiset());
  return { terrain, number, robberHex: terrain.findIndex((t) => t === "desert") };
}

export type BoardGenOptions = {
  mapVariant: MapVariant;
  /** Standard map only: use the fixed beginner layout. Ignored by other maps. */
  beginnerMap?: boolean;
  /** Israel map only: terrain layout strategy. Defaults to "random". */
  terrainMode?: TerrainMode;
};

/** Generate terrain + number tokens for a board, per the map and layout options. */
export function generateBoard(
  graph: BoardGraph,
  seed: number,
  opts: BoardGenOptions,
): GeneratedBoard {
  const rng = createRng(seed);
  if (opts.mapVariant === "israel") {
    return generateIsraelBoard(graph, rng, opts.terrainMode ?? "random");
  }
  if (opts.mapVariant === "bigStandard") {
    return generateRandomBoard(graph, rng, bigStandardTerrainMultiset(), bigStandardNumberMultiset());
  }
  if (opts.mapVariant === "hexagon") {
    return generateRandomBoard(graph, rng, hexagonTerrainMultiset(), hexagonNumberMultiset());
  }
  // Standard map: only it supports the fixed "beginner" ring layout.
  if (opts.beginnerMap) {
    return generateBeginnerBoard(graph);
  }
  return generateRandomBoard(graph, rng, terrainMultiset(), numberMultiset());
}

/** Harbor-only rates touching this vertex (settlements/cities count). */
export function harborRatesForVertex(
  graph: BoardGraph,
  vertexId: number,
  settlements: Map<number, number>,
  cities: Map<number, number>,
  playerIndex: number,
): { ratioGive: number; ratioTake: number; resource?: Resource }[] {
  const owns =
    settlements.get(vertexId) === playerIndex || cities.get(vertexId) === playerIndex;
  if (!owns) return [];
  const out: { ratioGive: number; ratioTake: number; resource?: Resource }[] = [];
  const seen = new Set<number>();
  for (const h of graph.vertexHexes[vertexId] ?? []) {
    for (let c = 0; c < 6; c++) {
      const eid = graph.hexEdges[h][c];
      if (seen.has(eid)) continue;
      const [v0, v1] = graph.edgeVertices[eid];
      if (v0 !== vertexId && v1 !== vertexId) continue;
      const hk = graph.edgeHarbor[eid];
      if (!hk) continue;
      seen.add(eid);
      if (hk.type === "generic") out.push({ ratioGive: 3, ratioTake: 1 });
      else out.push({ ratioGive: 2, ratioTake: 1, resource: hk.resource });
    }
  }
  return out;
}

export function playerHarborPrivileges(
  graph: BoardGraph,
  settlements: Map<number, number>,
  cities: Map<number, number>,
  playerIndex: number,
): { twoForOne: Set<Resource>; threeForOne: boolean } {
  const twoForOne = new Set<Resource>();
  let threeForOne = false;
  for (let v = 0; v < graph.vertexCount; v++) {
    for (const r of harborRatesForVertex(graph, v, settlements, cities, playerIndex)) {
      if (r.resource) twoForOne.add(r.resource);
      else threeForOne = true;
    }
  }
  return { twoForOne, threeForOne };
}

export function canMaritime(
  graph: BoardGraph,
  playerRes: Record<Resource, number>,
  bankRes: Record<Resource, number>,
  give: Resource,
  giveAmount: number,
  take: Resource,
  takeAmount: number,
  settlements: Map<number, number>,
  cities: Map<number, number>,
  playerIndex: number,
): boolean {
  if (give === take) return false;
  if (!Number.isInteger(giveAmount) || !Number.isInteger(takeAmount)) return false;
  if (giveAmount < 1 || takeAmount < 1) return false;
  if (playerRes[give] < giveAmount) return false;
  if ((bankRes[take] ?? 0) < takeAmount) return false;

  const givePerTake = giveAmount / takeAmount;
  if (!Number.isInteger(givePerTake)) return false;

  const { twoForOne, threeForOne } = playerHarborPrivileges(graph, settlements, cities, playerIndex);
  if (givePerTake === 2) return twoForOne.has(give);
  if (givePerTake === 3) return threeForOne && !twoForOne.has(give);
  if (givePerTake === 4) return !threeForOne && !twoForOne.has(give);
  return false;
}
