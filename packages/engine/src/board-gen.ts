import type { BoardMap, Resource, Terrain } from "@catan/shared";
import type { BoardGraph } from "./board-graph.js";
import { axialToPixel } from "./layout.js";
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

/** 26-hex Israel board: 24 producing tiles + 2 desert. */
export function israelTerrainMultiset(): Terrain[] {
  return [
    ...Array(5).fill("wood"),
    ...Array(5).fill("sheep"),
    ...Array(5).fill("wheat"),
    ...Array(5).fill("brick"),
    ...Array(4).fill("ore"),
    "desert",
    "desert",
  ] as Terrain[];
}

/** 24 production tokens for the Israel board's 24 producing hexes. */
export function israelNumberMultiset(): number[] {
  return [
    2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 11, 11, 12, 12,
  ];
}

/** Hex nearest the pixel centroid of all hex centres — the board's middle. */
export function boardCenterHex(graph: BoardGraph): number {
  let cx = 0;
  let cy = 0;
  for (const a of graph.hexAxial) {
    const p = axialToPixel(a.q, a.r, 1);
    cx += p.x;
    cy += p.y;
  }
  const n = Math.max(1, graph.hexCount);
  cx /= n;
  cy /= n;
  let best = 0;
  let bestDist = Infinity;
  for (let h = 0; h < graph.hexCount; h++) {
    const a = graph.hexAxial[h]!;
    const p = axialToPixel(a.q, a.r, 1);
    const d = (p.x - cx) ** 2 + (p.y - cy) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = h;
    }
  }
  return best;
}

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

export function generateBoard(
  graph: BoardGraph,
  seed: number,
  beginnerMap: boolean,
  boardMap: BoardMap = "standard",
): GeneratedBoard {
  const rng = createRng(seed);
  const terrain = Array<Terrain>(graph.hexCount).fill("desert");
  const number: (number | null)[] = Array(graph.hexCount).fill(null);

  // The fixed beginner layout is defined only for the standard 19-hex board.
  if (beginnerMap && boardMap === "standard") {
    const center = graph.hexAxial.findIndex((a) => a.q === 0 && a.r === 0);
    const visit = hexVisitOrder(graph, center >= 0 ? center : 0);
    terrain[visit[0]] = "desert";
    for (let i = 1; i < visit.length; i++) terrain[visit[i]] = BEGINNER_RING_TERRAIN[i - 1]!;
    let ni = 0;
    for (let i = 1; i < visit.length; i++) number[visit[i]] = BEGINNER_RING_NUMBERS[ni++]!;
    return { terrain, number, robberHex: visit[0] };
  }

  const tiles = boardMap === "israel" ? israelTerrainMultiset() : terrainMultiset();
  shuffleInPlace(tiles, rng);
  for (let i = 0; i < graph.hexCount; i++) terrain[i] = tiles[i]!;
  const robberHex = terrain.findIndex((t) => t === "desert");
  const prodHexes: number[] = [];
  for (let h = 0; h < graph.hexCount; h++) if (terrain[h] !== "desert") prodHexes.push(h);

  const nums = boardMap === "israel" ? israelNumberMultiset() : numberMultiset();
  let attempts = 0;
  while (attempts++ < 800) {
    shuffleInPlace(nums, rng);
    for (let i = 0; i < graph.hexCount; i++) number[i] = null;
    prodHexes.forEach((h, idx) => {
      number[h] = nums[idx]!;
    });
    if (!hasRedAdjacency(graph, number)) break;
  }
  if (hasRedAdjacency(graph, number)) throw new Error("Failed to assign number tokens without adjacent 6/8");

  return { terrain, number, robberHex };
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
  if (givePerTake === 3) return threeForOne;
  if (givePerTake === 4) return true;
  return false;
}
