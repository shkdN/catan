import type { MapVariant, Resource } from '@catan/shared'
import { RESOURCES } from '@catan/shared'
import { createRng, shuffleInPlace } from './rng.js'

/** Axial (q, r) for pointy-top hex layout */
export type Axial = { q: number; r: number }

/** Standard 4-player island geometry (19 hexes) */
export const STANDARD_HEX_AXIAL: readonly Axial[] = [
  { q: 0, r: -2 },
  { q: 1, r: -2 },
  { q: 2, r: -2 },
  { q: -1, r: -1 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
  { q: 2, r: -1 },
  { q: -2, r: 0 },
  { q: -1, r: 0 },
  { q: 0, r: 0 },
  { q: 1, r: 0 },
  { q: 2, r: 0 },
  { q: -2, r: 1 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
  { q: 1, r: 1 },
  { q: -2, r: 2 },
  { q: -1, r: 2 },
  { q: 0, r: 2 },
] as const

/**
 * "Big" standard geometry (30 hexes, 7 rows: 3,4,5,6,5,4,3) — the classic
 * 5-6 player Catan extension shape. A symmetric-ish hexagonal island, the
 * widest row holds 6 hexes (one more than the 19-hex standard's 5). hexId
 * is row-major top-to-bottom.
 */
export const BIG_STANDARD_HEX_AXIAL: readonly Axial[] = [
  // r=-3 (3 hexes)
  { q: 0, r: -3 }, { q: 1, r: -3 }, { q: 2, r: -3 },
  // r=-2 (4)
  { q: -1, r: -2 }, { q: 0, r: -2 }, { q: 1, r: -2 }, { q: 2, r: -2 },
  // r=-1 (5)
  { q: -2, r: -1 }, { q: -1, r: -1 }, { q: 0, r: -1 }, { q: 1, r: -1 }, { q: 2, r: -1 },
  // r=0 (6 — widest)
  { q: -3, r: 0 }, { q: -2, r: 0 }, { q: -1, r: 0 }, { q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 },
  // r=1 (5)
  { q: -3, r: 1 }, { q: -2, r: 1 }, { q: -1, r: 1 }, { q: 0, r: 1 }, { q: 1, r: 1 },
  // r=2 (4)
  { q: -3, r: 2 }, { q: -2, r: 2 }, { q: -1, r: 2 }, { q: 0, r: 2 },
  // r=3 (3)
  { q: -3, r: 3 }, { q: -2, r: 3 }, { q: -1, r: 3 },
] as const

/**
 * 37-hex pure hexagon (7 rows: 4,5,6,7,6,5,4). Each side of the hexagonal
 * island holds 4 hexes — totally symmetric. Larger than bigStandard but with
 * a single geometric centre at (0,0), which makes rim-fog and the beginner-
 * style BFS layouts behave nicely. hexId is row-major top-to-bottom.
 */
export const HEXAGON_HEX_AXIAL: readonly Axial[] = [
  // r=-3 (4)
  { q: 0, r: -3 }, { q: 1, r: -3 }, { q: 2, r: -3 }, { q: 3, r: -3 },
  // r=-2 (5)
  { q: -1, r: -2 }, { q: 0, r: -2 }, { q: 1, r: -2 }, { q: 2, r: -2 }, { q: 3, r: -2 },
  // r=-1 (6)
  { q: -2, r: -1 }, { q: -1, r: -1 }, { q: 0, r: -1 }, { q: 1, r: -1 }, { q: 2, r: -1 }, { q: 3, r: -1 },
  // r=0 (7 — widest, centred on (0,0))
  { q: -3, r: 0 }, { q: -2, r: 0 }, { q: -1, r: 0 }, { q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 }, { q: 3, r: 0 },
  // r=1 (6)
  { q: -3, r: 1 }, { q: -2, r: 1 }, { q: -1, r: 1 }, { q: 0, r: 1 }, { q: 1, r: 1 }, { q: 2, r: 1 },
  // r=2 (5)
  { q: -3, r: 2 }, { q: -2, r: 2 }, { q: -1, r: 2 }, { q: 0, r: 2 }, { q: 1, r: 2 },
  // r=3 (4)
  { q: -3, r: 3 }, { q: -2, r: 3 }, { q: -1, r: 3 }, { q: 0, r: 3 },
] as const

/**
 * Israel map geometry (40 hexes, 16 rows) — a stylised silhouette of the
 * country, laid out north (r = 0, the Galilee panhandle tip) to south
 * (r = 15, the single-hex Eilat point). hexId is row-major. A single
 * connected landmass: a panhandle finger, the Galilee, a 2-hex waist at
 * r = 6-7, the central / Negev bulge, then a triangle tapering to Eilat.
 */
export const ISRAEL_HEX_AXIAL: readonly Axial[] = [
  { q: 0, r: 0 }, //                                                      0     panhandle tip (Metula)
  { q: -1, r: 1 }, //                                                     1     panhandle
  { q: -2, r: 2 }, { q: -1, r: 2 }, //                                    2,3   upper Galilee
  { q: -3, r: 3 }, { q: -2, r: 3 }, { q: -1, r: 3 }, //                   4-6   Galilee
  { q: -4, r: 4 }, { q: -3, r: 4 }, { q: -2, r: 4 }, { q: -1, r: 4 }, //  7-10  Galilee (widest north)
  { q: -5, r: 5 }, { q: -4, r: 5 }, { q: -3, r: 5 }, //                   11-13 Lower Galilee / Jezreel
  { q: -5, r: 6 }, { q: -4, r: 6 }, //                                    14,15 Sharon (narrowing)
  { q: -6, r: 7 }, { q: -5, r: 7 }, //                                    16,17 the waist
  { q: -7, r: 8 }, { q: -6, r: 8 }, { q: -5, r: 8 }, //                   18-20 Gush Dan / Tel Aviv
  { q: -8, r: 9 }, { q: -7, r: 9 }, { q: -6, r: 9 }, { q: -5, r: 9 }, //  21-24 central / Jerusalem
  { q: -9, r: 10 }, { q: -8, r: 10 }, { q: -7, r: 10 }, { q: -6, r: 10 }, // 25-28 northern Negev
  { q: -10, r: 11 }, { q: -9, r: 11 }, { q: -8, r: 11 }, { q: -7, r: 11 }, // 29-32 Negev
  { q: -10, r: 12 }, { q: -9, r: 12 }, { q: -8, r: 12 }, //               33-35 Negev triangle
  { q: -10, r: 13 }, { q: -9, r: 13 }, //                                 36,37 Negev / Arava
  { q: -10, r: 14 }, //                                                   38    Arava
  { q: -10, r: 15 }, //                                                   39    Eilat (the point)
] as const

const AXIAL_DIRS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
]

function axialAdd(a: Axial, b: Axial): Axial {
  return { q: a.q + b.q, r: a.r + b.r }
}

function axialToPixel(a: Axial, size: number): { x: number; y: number } {
  const x = size * Math.sqrt(3) * (a.q + a.r / 2)
  const y = size * (3 / 2) * a.r
  return { x, y }
}

/** Corner i in [0,6): pointy-top, corner 0 at top */
function hexCorner(
  center: { x: number; y: number },
  i: number,
  size: number,
): { x: number; y: number } {
  const angle = (Math.PI / 3) * i - Math.PI / 6
  return {
    x: center.x + size * Math.cos(angle),
    y: center.y + size * Math.sin(angle),
  }
}

function cornerKey(p: { x: number; y: number }): string {
  return `${Math.round(p.x * 1e6)},${Math.round(p.y * 1e6)}`
}

export type HarborKind =
  | { type: 'generic' }
  | { type: 'specific'; resource: Resource }

/**
 * A harbor placement expressed map-relative: a coastal hex plus the axial
 * direction that faces open sea. `buildBoardGraph` resolves each spec to the
 * edge id of that hex side. Used by maps whose harbor positions are designed
 * geometrically rather than pinned to fixed edge ids.
 */
export type HarborSpec = {
  q: number
  r: number
  seaDir: 'E' | 'NE' | 'NW' | 'W' | 'SW' | 'SE'
}

export type BoardGraph = {
  hexCount: number
  /** hexId -> axial */
  hexAxial: readonly Axial[]
  /** axial string -> hexId or -1 */
  axialToHexId: ReadonlyMap<string, number>
  /** Geographic centre hex — fog "rim" reveal origin and beginner-layout BFS root. */
  centerHex: number
  vertexCount: number
  edgeCount: number
  /** vertex endpoints for each edge */
  edgeVertices: ReadonlyArray<readonly [number, number]>
  /** hexes incident to vertex (1–3) */
  vertexHexes: ReadonlyArray<readonly number[]>
  /** vertices of hex corner order 0..5 starting top */
  hexVertices: ReadonlyArray<readonly number[]>
  /** edges around hex: edgeId for side between corner i and i+1 */
  hexEdges: ReadonlyArray<readonly number[]>
  /** two hex ids for edge interior (-1 for coast half) */
  edgeHexes: ReadonlyArray<readonly [number, number]>
  /** harbor on edge or null */
  edgeHarbor: ReadonlyArray<HarborKind | null>
  /** sorted unique axial keys of hex positions for adjacency */
  neighbors: ReadonlyArray<readonly number[]>
}

function axialKey(a: Axial): string {
  return `${a.q},${a.r}`
}

/**
 * Nine harbor edges matching **Colonist.io** placement — harbors sit on
 * **diagonal** perimeter faces so the badge + pier lines fan outward from the
 * hex face they front.  Order is **clockwise** from the top-left.
 *
 * Coastline ring (30 edges CW):  positions 1,4,8,11,14,17,21,24,27
 *   1  → eid 4   h0  NW     8  → eid 30  h6  NE    17 → eid 71  h18 SW
 *   4  → eid 10  h1  NE    11  → eid 45  h11 E     21 → eid 64  h16 SW
 *   8  → eid 30  h6  NE    14  → eid 60  h15 SE    24 → eid 52  h12 W
 *                                                    27 → eid 35  h7  NW
 */
export const COLONIST_HARBOR_EDGES_CLOCKWISE: readonly number[] = [
  4, 10, 30, 45, 60, 71, 63, 52, 35,
] as const

/** Which side each fixed harbor edge lies on (for tests / client badge offset). */
export const COLONIST_HARBOR_SIDE: Readonly<Record<number, 'top' | 'bottom' | 'left' | 'right'>> = {
  4: 'top',
  10: 'top',
  30: 'right',
  45: 'right',
  60: 'right',
  71: 'bottom',
  63: 'bottom',
  52: 'left',
  35: 'left',
} as const

/**
 * Big-standard 30-hex map: 9 harbours fanned around the coast (one per
 * "side" of the elongated hex, alternating generic and resource-specific is
 * handled by `buildBoardGraph`). Hand-spaced so no two share a settlement
 * vertex — `validateHarbors` enforces that at graph build time.
 */
export const BIG_STANDARD_HARBOR_SPECS: readonly HarborSpec[] = [
  { q: 0, r: -3, seaDir: 'NW' },  // top-left N coast
  { q: 2, r: -3, seaDir: 'NE' },  // top-right corner
  { q: 2, r: -2, seaDir: 'E' },   // upper-east coast
  { q: 2, r: 0, seaDir: 'SE' },   // east corner
  { q: 0, r: 2, seaDir: 'SE' },   // lower-east coast
  { q: -1, r: 3, seaDir: 'SE' },  // bottom-right corner
  { q: -3, r: 3, seaDir: 'SW' },  // bottom-left corner
  { q: -3, r: 1, seaDir: 'W' },   // lower-west coast
  { q: -2, r: -1, seaDir: 'NW' }, // upper-west coast
]

/**
 * 37-hex hexagon map: 9 harbours, one near each corner of the hexagonal
 * coastline and a few mid-edge ones. Symmetric layout: every "side" gets at
 * least one harbour so no resource-locked region is far from open trade.
 */
export const HEXAGON_HARBOR_SPECS: readonly HarborSpec[] = [
  { q: 0, r: -3, seaDir: 'NW' },  // top-left corner
  { q: 2, r: -3, seaDir: 'NW' },  // top edge
  { q: 3, r: -2, seaDir: 'E' },   // upper-east edge
  { q: 3, r: 0, seaDir: 'E' },    // right corner
  { q: 1, r: 2, seaDir: 'SE' },   // lower-east edge
  { q: -1, r: 3, seaDir: 'SE' },  // bottom-right corner
  { q: -3, r: 3, seaDir: 'SW' },  // bottom-left corner
  { q: -3, r: 1, seaDir: 'W' },   // lower-west edge
  { q: -2, r: -1, seaDir: 'NW' }, // upper-west edge
]

/**
 * Israel harbor placements — the Mediterranean (west) coast plus a single
 * harbor at Eilat on the Red Sea. The eastern side (the Jordan Rift) has no
 * ports. Resolved to edge ids by `buildBoardGraph`; verified that no two land
 * on edges sharing a settlement vertex.
 */
export const ISRAEL_HARBOR_SPECS: readonly HarborSpec[] = [
  { q: 0, r: 0, seaDir: 'NW' }, //    hex 0  panhandle tip
  { q: -2, r: 2, seaDir: 'W' }, //    hex 2  Galilee coast
  { q: -4, r: 4, seaDir: 'W' }, //    hex 7  Haifa bay
  { q: -5, r: 6, seaDir: 'W' }, //    hex 14 Carmel / Netanya
  { q: -7, r: 8, seaDir: 'W' }, //    hex 18 Tel Aviv / Jaffa
  { q: -9, r: 10, seaDir: 'W' }, //   hex 25 Ashkelon coast
  { q: -10, r: 15, seaDir: 'SW' }, // hex 39 Eilat (Red Sea)
]

/** How a map places its harbors. */
export type MapHarborConfig =
  | { mode: 'fixedEdges'; edges: readonly number[] }
  | { mode: 'specs'; specs: readonly HarborSpec[] }

/**
 * A board map: the hex geometry, the geographic centre hex, and harbor
 * placement. Terrain and number-token generation for each map lives in
 * `board-gen.ts` (keyed by `id`) — a `MapDefinition` is geometry only.
 */
export type MapDefinition = {
  id: MapVariant
  hexAxial: readonly Axial[]
  centerAxial: Axial
  harbor: MapHarborConfig
}

export const STANDARD_MAP_DEFINITION: MapDefinition = {
  id: 'standard',
  hexAxial: STANDARD_HEX_AXIAL,
  centerAxial: { q: 0, r: 0 },
  harbor: { mode: 'fixedEdges', edges: COLONIST_HARBOR_EDGES_CLOCKWISE },
}

export const BIG_STANDARD_MAP_DEFINITION: MapDefinition = {
  id: 'bigStandard',
  hexAxial: BIG_STANDARD_HEX_AXIAL,
  // r=0 row has 6 hexes (q in -3..2). Centroid sits halfway between q=-1 and
  // q=0; pick the (-1, 0) hex so the centre is in the wide row, giving rim-
  // fog a 7-hex starting reveal.
  centerAxial: { q: -1, r: 0 },
  harbor: { mode: 'specs', specs: BIG_STANDARD_HARBOR_SPECS },
}

export const HEXAGON_MAP_DEFINITION: MapDefinition = {
  id: 'hexagon',
  hexAxial: HEXAGON_HEX_AXIAL,
  // True geometric centre of a 37-hex hexagon.
  centerAxial: { q: 0, r: 0 },
  harbor: { mode: 'specs', specs: HEXAGON_HARBOR_SPECS },
}

export const ISRAEL_MAP_DEFINITION: MapDefinition = {
  id: 'israel',
  hexAxial: ISRAEL_HEX_AXIAL,
  // Hex 19, the Gush Dan latitude — the board's centre of mass.
  centerAxial: { q: -6, r: 8 },
  harbor: { mode: 'specs', specs: ISRAEL_HARBOR_SPECS },
}

export const MAP_DEFINITIONS: Record<MapVariant, MapDefinition> = {
  standard: STANDARD_MAP_DEFINITION,
  bigStandard: BIG_STANDARD_MAP_DEFINITION,
  hexagon: HEXAGON_MAP_DEFINITION,
  israel: ISRAEL_MAP_DEFINITION,
}

/** seaDir name -> index into AXIAL_DIRS. */
const SEA_DIR_INDEX: Record<HarborSpec['seaDir'], number> = {
  E: 0,
  NE: 1,
  NW: 2,
  W: 3,
  SW: 4,
  SE: 5,
}

export type BuildBoardGraphOptions = {
  /**
   * Shuffles which clockwise slots are 3:1 vs 2:1, and which resource each 2:1 shows.
   * Omitted → `createRng(0)` (deterministic for tests).
   */
  harborResourceRng?: () => number
}

/**
 * Validate a map's resolved harbor edges. Two Catan invariants, both
 * programming errors if violated — throw loudly so tests catch a bad map at
 * build time rather than producing an unfair or nonsensical board:
 *  1. every harbor sits on a coastal edge (open sea on one side);
 *  2. no two harbors share a settlement vertex.
 */
function validateHarbors(
  edgeIds: readonly number[],
  edgeVertices: ReadonlyArray<readonly [number, number]>,
  edgeHexes: ReadonlyArray<readonly [number, number]>,
  mapId: string,
): void {
  for (const eid of edgeIds) {
    const hexes = edgeHexes[eid]
    if (!edgeVertices[eid] || !hexes) {
      throw new Error(`[${mapId}] harbor edge id ${eid} out of range`)
    }
    if (hexes[0] >= 0 && hexes[1] >= 0) {
      throw new Error(`[${mapId}] harbor on edge ${eid} is not a coastal edge`)
    }
  }
  for (let i = 0; i < edgeIds.length; i++) {
    for (let j = i + 1; j < edgeIds.length; j++) {
      const a = edgeVertices[edgeIds[i]!]!
      const b = edgeVertices[edgeIds[j]!]!
      if (a[0] === b[0] || a[0] === b[1] || a[1] === b[0] || a[1] === b[1]) {
        throw new Error(
          `[${mapId}] harbors on edges ${edgeIds[i]} and ${edgeIds[j]} share a vertex`,
        )
      }
    }
  }
}

/**
 * Build the full board graph (vertices, edges, neighbours, harbors) for a map.
 * Vertices and edges are derived geometrically from the hex axial layout, so
 * any connected hex shape works — only the harbor placement is map-specific.
 */
export function buildBoardGraph(
  mapDef: MapDefinition,
  options?: BuildBoardGraphOptions,
): BoardGraph {
  const hexAxial = mapDef.hexAxial
  const axialToHexId = new Map<string, number>()
  hexAxial.forEach((a, id) => axialToHexId.set(axialKey(a), id))

  const size = 1
  const cornerToVertex = new Map<string, number>()
  const hexCorners: number[][] = hexAxial.map(() => [])

  for (let h = 0; h < hexAxial.length; h++) {
    const center = axialToPixel(hexAxial[h]!, size)
    for (let c = 0; c < 6; c++) {
      const p = hexCorner(center, c, size)
      const k = cornerKey(p)
      let vid = cornerToVertex.get(k)
      if (vid === undefined) {
        vid = cornerToVertex.size
        cornerToVertex.set(k, vid)
      }
      hexCorners[h]!.push(vid)
    }
  }

  const vertexCount = cornerToVertex.size
  const vertexHexes: number[][] = Array.from({ length: vertexCount }, () => [])

  for (let h = 0; h < hexAxial.length; h++) {
    for (let c = 0; c < 6; c++) {
      const v = hexCorners[h]![c]!
      vertexHexes[v]!.push(h)
    }
  }
  for (const arr of vertexHexes) arr.sort((a, b) => a - b)

  const edgeKey = (v0: number, v1: number) =>
    v0 < v1 ? `${v0}-${v1}` : `${v1}-${v0}`
  const edgeMap = new Map<string, number>()
  const edgeVertices: [number, number][] = []
  const edgeHexes: [number, number][] = []
  const hexEdges: number[][] = hexAxial.map(() => [-1, -1, -1, -1, -1, -1])

  function addEdge(v0: number, v1: number, hexA: number, hexB: number): number {
    const k = edgeKey(v0, v1)
    let eid = edgeMap.get(k)
    if (eid === undefined) {
      eid = edgeVertices.length
      edgeMap.set(k, eid)
      edgeVertices.push([v0, v1])
      edgeHexes.push([hexA, hexB])
    } else {
      const cur = edgeHexes[eid]!
      if (hexB >= 0 && cur[1] < 0) edgeHexes[eid] = [cur[0], hexB]
      else if (hexA >= 0 && cur[0] < 0) edgeHexes[eid] = [hexA, cur[1]]
    }
    return eid
  }

  for (let h = 0; h < hexAxial.length; h++) {
    for (let c = 0; c < 6; c++) {
      const v0 = hexCorners[h]![c]!
      const v1 = hexCorners[h]![(c + 1) % 6]!
      // Side `c` runs between corner c and corner c+1; geometrically it faces
      // axial direction (6 - c) % 6 — NOT AXIAL_DIRS[c]. Using AXIAL_DIRS[c]
      // here paired each edge with the wrong neighbouring hex in `edgeHexes`.
      const dir = AXIAL_DIRS[(6 - c) % 6]!
      const na = axialAdd(hexAxial[h]!, dir)
      const nh = axialToHexId.get(axialKey(na)) ?? -1
      const eid = addEdge(v0, v1, h, nh)
      hexEdges[h]![c] = eid
    }
  }

  const neighbors: number[][] = hexAxial.map(() => [])
  for (let h = 0; h < hexAxial.length; h++) {
    for (const dir of AXIAL_DIRS) {
      const na = axialAdd(hexAxial[h]!, dir)
      const nh = axialToHexId.get(axialKey(na))
      if (nh !== undefined) neighbors[h]!.push(nh)
    }
  }

  const centerHex = axialToHexId.get(axialKey(mapDef.centerAxial))
  if (centerHex === undefined) {
    throw new Error(
      `[${mapDef.id}] centerAxial ${axialKey(mapDef.centerAxial)} is not a hex on this map`,
    )
  }

  // Resolve the map's harbor edge ids — fixed for the standard board, derived
  // from {hex, seaDir} specs for designed maps like Israel.
  let harborEdges: number[]
  if (mapDef.harbor.mode === 'fixedEdges') {
    harborEdges = [...mapDef.harbor.edges]
  } else {
    harborEdges = mapDef.harbor.specs.map((spec) => {
      const hid = axialToHexId.get(axialKey({ q: spec.q, r: spec.r }))
      if (hid === undefined) {
        throw new Error(
          `[${mapDef.id}] harbor spec hex ${spec.q},${spec.r} is not on this map`,
        )
      }
      const side = (6 - SEA_DIR_INDEX[spec.seaDir]) % 6
      return hexEdges[hid]![side]!
    })
  }
  validateHarbors(harborEdges, edgeVertices, edgeHexes, mapDef.id)

  // Assign harbor kinds: up to one 2:1 per resource, the rest 3:1 generic;
  // which slot is which is randomised. (Standard: 5 specific + 4 generic.)
  const harborOnEdge: (HarborKind | null)[] = edgeVertices.map(() => null)
  const hrng = options?.harborResourceRng ?? createRng(0)
  const deck = [...RESOURCES] as Resource[]
  shuffleInPlace(deck, hrng)
  const slotOrder = harborEdges.map((_, i) => i)
  shuffleInPlace(slotOrder, hrng)
  const specificCount = Math.min(RESOURCES.length, harborEdges.length)
  const genericCount = harborEdges.length - specificCount
  const genericAtSlot = new Set(slotOrder.slice(0, genericCount))
  let ri = 0
  for (let s = 0; s < harborEdges.length; s++) {
    const eid = harborEdges[s]!
    harborOnEdge[eid] = genericAtSlot.has(s)
      ? { type: 'generic' }
      : { type: 'specific', resource: deck[ri++]! }
  }

  return {
    hexCount: hexAxial.length,
    hexAxial,
    axialToHexId,
    centerHex,
    vertexCount,
    edgeCount: edgeVertices.length,
    edgeVertices,
    vertexHexes,
    hexVertices: hexCorners.map((row) =>
      Object.freeze([...row]),
    ) as readonly (readonly number[])[],
    hexEdges: hexEdges.map((row) =>
      Object.freeze([...row]),
    ) as readonly (readonly number[])[],
    edgeHexes: edgeHexes.map((row) =>
      Object.freeze([...row]),
    ) as readonly (readonly [number, number])[],
    edgeHarbor: harborOnEdge,
    neighbors: neighbors.map((n) =>
      Object.freeze([...n]),
    ) as readonly (readonly number[])[],
  }
}

/** Build the standard 19-hex Catan island. Thin wrapper over `buildBoardGraph`. */
export function buildStandardBoardGraph(
  options?: BuildBoardGraphOptions,
): BoardGraph {
  return buildBoardGraph(STANDARD_MAP_DEFINITION, options)
}

/**
 * Maximum number of harbors that can sit on the given coastal edge ids with no two on edges that share a vertex.
 * Used to cap the standard harbor list on small island perimeters (brute force, m ≤ 22).
 */
export function maxHarborsWithoutSharedVertex(
  coastalEdgeIds: readonly number[],
  edgeVertices: ReadonlyArray<readonly [number, number]>,
): number {
  const m = coastalEdgeIds.length
  if (m === 0) return 0
  if (m > 22) return Math.floor(m / 2)
  const share = (e1: number, e2: number) => {
    const [a0, a1] = edgeVertices[e1]!
    const [b0, b1] = edgeVertices[e2]!
    return a0 === b0 || a0 === b1 || a1 === b0 || a1 === b1
  }
  let best = 0
  for (let mask = 0; mask < 1 << m; mask++) {
    const pick: number[] = []
    for (let i = 0; i < m; i++) {
      if (mask & (1 << i)) pick.push(coastalEdgeIds[i]!)
    }
    let ok = true
    for (let a = 0; a < pick.length && ok; a++) {
      for (let b = a + 1; b < pick.length; b++) {
        if (share(pick[a]!, pick[b]!)) {
          ok = false
          break
        }
      }
    }
    if (ok && pick.length > best) best = pick.length
  }
  return best
}

export function hexesAdjacent(
  graph: BoardGraph,
  a: number,
  b: number,
): boolean {
  return graph.neighbors[a]!.includes(b)
}
