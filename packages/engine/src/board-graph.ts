import type { Resource } from '@catan/shared'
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

export type BuildStandardBoardGraphOptions = {
  /**
   * Shuffles which clockwise slots are 3:1 vs 2:1, and which resource each 2:1 shows.
   * Omitted → `createRng(0)` (deterministic for tests).
   */
  harborResourceRng?: () => number
}

export function buildStandardBoardGraph(
  options?: BuildStandardBoardGraphOptions,
): BoardGraph {
  const hexAxial = STANDARD_HEX_AXIAL as unknown as Axial[]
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

  const harborOnEdge: (HarborKind | null)[] = edgeVertices.map(() => null)
  const hrng = options?.harborResourceRng ?? createRng(0)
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
    edgeHarbor: harborOnEdge,
    neighbors: neighbors.map((n) =>
      Object.freeze([...n]),
    ) as readonly (readonly number[])[],
  }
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
