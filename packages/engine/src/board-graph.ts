import type { BoardMap, Resource } from '@catan/shared'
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
 * Israel-shaped board geometry (26 hexes). A tall, narrow silhouette: a 2-wide
 * top (Galilee panhandle), a 3-wide body (Galilee → coastal plain → Jerusalem
 * latitude), narrowing through the Negev and tapering to a single hex (Eilat).
 * Row-major; every row shares a full edge with the next, so the board is one
 * connected, simply connected region with a single-cycle coastline.
 */
export const ISRAEL_HEX_AXIAL: readonly Axial[] = [
  { q: 0, r: 0 },
  { q: 1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
  { q: 1, r: 1 },
  { q: -1, r: 2 },
  { q: 0, r: 2 },
  { q: 1, r: 2 },
  { q: -2, r: 3 },
  { q: -1, r: 3 },
  { q: 0, r: 3 },
  { q: -2, r: 4 },
  { q: -1, r: 4 },
  { q: 0, r: 4 },
  { q: -3, r: 5 },
  { q: -2, r: 5 },
  { q: -1, r: 5 },
  { q: -3, r: 6 },
  { q: -2, r: 6 },
  { q: -4, r: 7 },
  { q: -3, r: 7 },
  { q: -4, r: 8 },
  { q: -3, r: 8 },
  { q: -5, r: 9 },
  { q: -5, r: 10 },
  { q: -6, r: 11 },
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

export type BoardGraph = {
  hexCount: number
  /** hexId -> axial */
  hexAxial: readonly Axial[]
  /** axial string -> hexId or -1 */
  axialToHexId: ReadonlyMap<string, number>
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

export type BuildBoardGraphOptions = {
  /**
   * Shuffles which slots are 3:1 vs 2:1, and which resource each 2:1 shows.
   * Omitted → `createRng(0)` (deterministic for tests).
   */
  harborResourceRng?: () => number
}

/** A fully built board graph minus its harbors. */
type BoardGraphCore = Omit<BoardGraph, 'edgeHarbor'>

/**
 * Build the geometry — vertices, edges, hex/edge/vertex adjacency — for any hex
 * layout. Harbor placement is layered on separately by `buildBoardGraph`.
 */
function buildBoardGraphCore(hexAxial: readonly Axial[]): BoardGraphCore {
  const axialToHexId = new Map<string, number>()
  hexAxial.forEach((a, id) => axialToHexId.set(axialKey(a), id))

  const size = 1
  const cornerToVertex = new Map<string, number>()
  const hexCorners: number[][] = hexAxial.map(() => [])

  for (let h = 0; h < hexAxial.length; h++) {
    const center = axialToPixel(hexAxial[h], size)
    for (let c = 0; c < 6; c++) {
      const p = hexCorner(center, c, size)
      const k = cornerKey(p)
      let vid = cornerToVertex.get(k)
      if (vid === undefined) {
        vid = cornerToVertex.size
        cornerToVertex.set(k, vid)
      }
      hexCorners[h].push(vid)
    }
  }

  const vertexCount = cornerToVertex.size
  const vertexHexes: number[][] = Array.from({ length: vertexCount }, () => [])

  for (let h = 0; h < hexAxial.length; h++) {
    for (let c = 0; c < 6; c++) {
      const v = hexCorners[h][c]
      vertexHexes[v].push(h)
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
      const cur = edgeHexes[eid]
      if (hexB >= 0 && cur[1] < 0) edgeHexes[eid] = [cur[0], hexB]
      else if (hexA >= 0 && cur[0] < 0) edgeHexes[eid] = [hexA, cur[1]]
    }
    return eid
  }

  for (let h = 0; h < hexAxial.length; h++) {
    for (let c = 0; c < 6; c++) {
      const v0 = hexCorners[h][c]
      const v1 = hexCorners[h][(c + 1) % 6]
      // Side `c` runs between corner c and corner c+1; geometrically it faces
      // axial direction (6 - c) % 6 — NOT AXIAL_DIRS[c]. Using AXIAL_DIRS[c]
      // here paired each edge with the wrong neighbouring hex in `edgeHexes`.
      const dir = AXIAL_DIRS[(6 - c) % 6]
      const na = axialAdd(hexAxial[h], dir)
      const nh = axialToHexId.get(axialKey(na)) ?? -1
      const eid = addEdge(v0, v1, h, nh)
      hexEdges[h][c] = eid
    }
  }

  const neighbors: number[][] = hexAxial.map(() => [])
  for (let h = 0; h < hexAxial.length; h++) {
    for (const dir of AXIAL_DIRS) {
      const na = axialAdd(hexAxial[h], dir)
      const nh = axialToHexId.get(axialKey(na))
      if (nh !== undefined) neighbors[h].push(nh)
    }
  }

  return {
    hexCount: hexAxial.length,
    hexAxial,
    axialToHexId,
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
    neighbors: neighbors.map((n) =>
      Object.freeze([...n]),
    ) as readonly (readonly number[])[],
  }
}

/**
 * Build the board graph for a given map. Geometry comes from the map's hex
 * layout; harbors are placed afterwards — a fixed Colonist-style ring for the
 * standard board, or an evenly-spaced perimeter walk for other maps.
 */
export function buildBoardGraph(
  boardMap: BoardMap,
  options?: BuildBoardGraphOptions,
): BoardGraph {
  const hexAxial = boardMap === 'israel' ? ISRAEL_HEX_AXIAL : STANDARD_HEX_AXIAL
  const core = buildBoardGraphCore(hexAxial)
  const hrng = options?.harborResourceRng ?? createRng(0)
  const edgeHarbor =
    boardMap === 'israel'
      ? placePerimeterHarbors(core, hrng)
      : placeStandardHarbors(core, hrng)
  return { ...core, edgeHarbor }
}

/** Standard 19-hex board graph. Thin wrapper kept for existing call sites. */
export function buildStandardBoardGraph(
  options?: BuildBoardGraphOptions,
): BoardGraph {
  return buildBoardGraph('standard', options)
}

/**
 * Fixed Colonist-style harbor ring for the standard 19-hex board: nine harbors
 * on the hard-coded perimeter edges — four 3:1 generic and five 2:1 specific
 * (one per resource), with the split and resources shuffled.
 */
function placeStandardHarbors(
  core: BoardGraphCore,
  hrng: () => number,
): (HarborKind | null)[] {
  const harborOnEdge: (HarborKind | null)[] = core.edgeVertices.map(() => null)
  const deck = [...RESOURCES] as Resource[]
  shuffleInPlace(deck, hrng)
  const slotOrder = [0, 1, 2, 3, 4, 5, 6, 7, 8]
  shuffleInPlace(slotOrder, hrng)
  const genericAtSlot = new Set(slotOrder.slice(0, 4))
  let ri = 0
  for (let s = 0; s < COLONIST_HARBOR_EDGES_CLOCKWISE.length; s++) {
    const eid = COLONIST_HARBOR_EDGES_CLOCKWISE[s]!
    harborOnEdge[eid] = genericAtSlot.has(s)
      ? { type: 'generic' }
      : { type: 'specific', resource: deck[ri++]! }
  }
  return harborOnEdge
}

/** Coastal edges — exactly one of the two bordering hexes is off-island. */
function coastalEdgeIds(core: BoardGraphCore): number[] {
  const out: number[] = []
  for (let e = 0; e < core.edgeCount; e++) {
    const [ha, hb] = core.edgeHexes[e]
    if ((ha >= 0 ? 1 : 0) + (hb >= 0 ? 1 : 0) === 1) out.push(e)
  }
  return out
}

/**
 * Order the coastal edges into the perimeter cycle by walking from each edge to
 * the next coastal edge sharing its forward vertex. On a simply connected board
 * every coastal vertex meets exactly two coastal edges, so this yields a single
 * closed loop; a pinch vertex (>2) is resolved deterministically by edge id.
 */
function perimeterCycle(core: BoardGraphCore, coastal: readonly number[]): number[] {
  const vToCoastal = new Map<number, number[]>()
  for (const e of coastal) {
    for (const v of core.edgeVertices[e]) {
      const arr = vToCoastal.get(v)
      if (arr) arr.push(e)
      else vToCoastal.set(v, [e])
    }
  }
  const start = coastal[0]!
  const order: number[] = [start]
  const used = new Set<number>([start])
  let current = start
  let prevVertex = core.edgeVertices[start][0]
  while (order.length < coastal.length) {
    const [a, b] = core.edgeVertices[current]
    const nextVertex = a === prevVertex ? b : a
    const candidates = (vToCoastal.get(nextVertex) ?? [])
      .filter((e) => e !== current && !used.has(e))
      .sort((x, y) => x - y)
    const next = candidates[0]
    if (next === undefined) break
    order.push(next)
    used.add(next)
    prevVertex = nextVertex
    current = next
  }
  return order
}

/**
 * Place nine harbors evenly around a map's coastline. Walking the perimeter
 * cycle and picking every `floor(len / 9)`-th edge (a step of ≥2) guarantees no
 * two harbors share a vertex. Generic/specific split matches the standard
 * board: four 3:1 generic, five 2:1 specific (one per resource).
 */
function placePerimeterHarbors(
  core: BoardGraphCore,
  rng: () => number,
): (HarborKind | null)[] {
  const harborOnEdge: (HarborKind | null)[] = core.edgeVertices.map(() => null)
  const HARBOR_COUNT = 9
  const cycle = perimeterCycle(core, coastalEdgeIds(core))
  if (cycle.length < HARBOR_COUNT * 2) return harborOnEdge
  const step = Math.floor(cycle.length / HARBOR_COUNT)
  const slots: number[] = []
  for (let i = 0; i < HARBOR_COUNT; i++) slots.push(cycle[i * step]!)

  const deck = [...RESOURCES] as Resource[]
  shuffleInPlace(deck, rng)
  const slotOrder = Array.from({ length: HARBOR_COUNT }, (_, i) => i)
  shuffleInPlace(slotOrder, rng)
  const genericAtSlot = new Set(slotOrder.slice(0, HARBOR_COUNT - RESOURCES.length))
  let ri = 0
  for (let s = 0; s < slots.length; s++) {
    harborOnEdge[slots[s]!] = genericAtSlot.has(s)
      ? { type: 'generic' }
      : { type: 'specific', resource: deck[ri++]! }
  }
  return harborOnEdge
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
  return graph.neighbors[a].includes(b)
}
