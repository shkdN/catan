import type { Resource } from "@catan/shared";

/** Axial (q, r) for pointy-top hex layout */
export type Axial = { q: number; r: number };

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
] as const;

const AXIAL_DIRS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

function axialAdd(a: Axial, b: Axial): Axial {
  return { q: a.q + b.q, r: a.r + b.r };
}

function axialToPixel(a: Axial, size: number): { x: number; y: number } {
  const x = size * Math.sqrt(3) * (a.q + a.r / 2);
  const y = size * (3 / 2) * a.r;
  return { x, y };
}

/** Corner i in [0,6): pointy-top, corner 0 at top */
function hexCorner(center: { x: number; y: number }, i: number, size: number): { x: number; y: number } {
  const angle = (Math.PI / 3) * i - Math.PI / 6;
  return {
    x: center.x + size * Math.cos(angle),
    y: center.y + size * Math.sin(angle),
  };
}

function cornerKey(p: { x: number; y: number }): string {
  return `${Math.round(p.x * 1e6)},${Math.round(p.y * 1e6)}`;
}

export type HarborKind =
  | { type: "generic" }
  | { type: "specific"; resource: Resource };

export type BoardGraph = {
  hexCount: number;
  /** hexId -> axial */
  hexAxial: readonly Axial[];
  /** axial string -> hexId or -1 */
  axialToHexId: ReadonlyMap<string, number>;
  vertexCount: number;
  edgeCount: number;
  /** vertex endpoints for each edge */
  edgeVertices: ReadonlyArray<readonly [number, number]>;
  /** hexes incident to vertex (1–3) */
  vertexHexes: ReadonlyArray<readonly number[]>;
  /** vertices of hex corner order 0..5 starting top */
  hexVertices: ReadonlyArray<readonly number[]>;
  /** edges around hex: edgeId for side between corner i and i+1 */
  hexEdges: ReadonlyArray<readonly number[]>;
  /** two hex ids for edge interior (-1 for coast half) */
  edgeHexes: ReadonlyArray<readonly [number, number]>;
  /** harbor on edge or null */
  edgeHarbor: ReadonlyArray<HarborKind | null>;
  /** sorted unique axial keys of hex positions for adjacency */
  neighbors: ReadonlyArray<readonly number[]>;
};

function axialKey(a: Axial): string {
  return `${a.q},${a.r}`;
}

export function buildStandardBoardGraph(): BoardGraph {
  const hexAxial = STANDARD_HEX_AXIAL as unknown as Axial[];
  const axialToHexId = new Map<string, number>();
  hexAxial.forEach((a, id) => axialToHexId.set(axialKey(a), id));

  const size = 1;
  const cornerToVertex = new Map<string, number>();
  const hexCorners: number[][] = hexAxial.map(() => []);

  for (let h = 0; h < hexAxial.length; h++) {
    const center = axialToPixel(hexAxial[h], size);
    for (let c = 0; c < 6; c++) {
      const p = hexCorner(center, c, size);
      const k = cornerKey(p);
      let vid = cornerToVertex.get(k);
      if (vid === undefined) {
        vid = cornerToVertex.size;
        cornerToVertex.set(k, vid);
      }
      hexCorners[h].push(vid);
    }
  }

  const vertexCount = cornerToVertex.size;
  const vertexHexes: number[][] = Array.from({ length: vertexCount }, () => []);

  for (let h = 0; h < hexAxial.length; h++) {
    for (let c = 0; c < 6; c++) {
      const v = hexCorners[h][c];
      vertexHexes[v].push(h);
    }
  }
  for (const arr of vertexHexes) arr.sort((a, b) => a - b);

  const edgeKey = (v0: number, v1: number) => (v0 < v1 ? `${v0}-${v1}` : `${v1}-${v0}`);
  const edgeMap = new Map<string, number>();
  const edgeVertices: [number, number][] = [];
  const edgeHexes: [number, number][] = [];
  const hexEdges: number[][] = hexAxial.map(() => [-1, -1, -1, -1, -1, -1]);

  function addEdge(v0: number, v1: number, hexA: number, hexB: number): number {
    const k = edgeKey(v0, v1);
    let eid = edgeMap.get(k);
    if (eid === undefined) {
      eid = edgeVertices.length;
      edgeMap.set(k, eid);
      edgeVertices.push([v0, v1]);
      edgeHexes.push([hexA, hexB]);
    } else {
      const cur = edgeHexes[eid];
      if (hexB >= 0 && cur[1] < 0) edgeHexes[eid] = [cur[0], hexB];
      else if (hexA >= 0 && cur[0] < 0) edgeHexes[eid] = [hexA, cur[1]];
    }
    return eid;
  }

  for (let h = 0; h < hexAxial.length; h++) {
    for (let c = 0; c < 6; c++) {
      const v0 = hexCorners[h][c];
      const v1 = hexCorners[h][(c + 1) % 6];
      const dir = AXIAL_DIRS[c];
      const na = axialAdd(hexAxial[h], dir);
      const nh = axialToHexId.get(axialKey(na)) ?? -1;
      const eid = addEdge(v0, v1, h, nh);
      hexEdges[h][c] = eid;
    }
  }

  const neighbors: number[][] = hexAxial.map(() => []);
  for (let h = 0; h < hexAxial.length; h++) {
    for (const dir of AXIAL_DIRS) {
      const na = axialAdd(hexAxial[h], dir);
      const nh = axialToHexId.get(axialKey(na));
      if (nh !== undefined) neighbors[h].push(nh);
    }
  }

  const harborOnEdge: (HarborKind | null)[] = edgeVertices.map(() => null);
  const coastalEdges: number[] = [];
  for (let e = 0; e < edgeVertices.length; e++) {
    const [ha, hb] = edgeHexes[e];
    if (ha < 0 || hb < 0) {
      const realHex = ha >= 0 ? ha : hb;
      if (realHex >= 0) coastalEdges.push(e);
    }
  }

  const cx = hexAxial.reduce((s, a) => s + axialToPixel(a, size).x, 0) / hexAxial.length;
  const cy = hexAxial.reduce((s, a) => s + axialToPixel(a, size).y, 0) / hexAxial.length;
  coastalEdges.sort((e1, e2) => {
    const [u1, v1] = edgeVertices[e1];
    const p1 = {
      x: (vertexHexes[u1].reduce((s, h) => s + axialToPixel(hexAxial[h], size).x, 0) / vertexHexes[u1].length +
        vertexHexes[v1].reduce((s, h) => s + axialToPixel(hexAxial[h], size).x, 0) / vertexHexes[v1].length) /
        2,
      y: (vertexHexes[u1].reduce((s, h) => s + axialToPixel(hexAxial[h], size).y, 0) / vertexHexes[u1].length +
        vertexHexes[v1].reduce((s, h) => s + axialToPixel(hexAxial[h], size).y, 0) / vertexHexes[v1].length) /
        2,
    };
    const [u2, v2] = edgeVertices[e2];
    const p2 = {
      x: (vertexHexes[u2].reduce((s, h) => s + axialToPixel(hexAxial[h], size).x, 0) / vertexHexes[u2].length +
        vertexHexes[v2].reduce((s, h) => s + axialToPixel(hexAxial[h], size).x, 0) / vertexHexes[v2].length) /
        2,
      y: (vertexHexes[u2].reduce((s, h) => s + axialToPixel(hexAxial[h], size).y, 0) / vertexHexes[u2].length +
        vertexHexes[v2].reduce((s, h) => s + axialToPixel(hexAxial[h], size).y, 0) / vertexHexes[v2].length) /
        2,
    };
    const a1 = Math.atan2(p1.y - cy, p1.x - cx);
    const a2 = Math.atan2(p2.y - cy, p2.x - cx);
    return a1 - a2;
  });

  const harborSequence: HarborKind[] = [
    { type: "specific", resource: "wood" },
    { type: "generic" },
    { type: "specific", resource: "brick" },
    { type: "generic" },
    { type: "specific", resource: "sheep" },
    { type: "generic" },
    { type: "specific", resource: "wheat" },
    { type: "specific", resource: "ore" },
    { type: "generic" },
  ];
  const nCoast = coastalEdges.length;
  const usedIdx = new Set<number>();
  for (let i = 0; i < harborSequence.length && nCoast > 0; i++) {
    let idx = nCoast === 1 ? 0 : Math.round((i * (nCoast - 1)) / 8);
    let guard = 0;
    while (usedIdx.has(idx) && guard++ < nCoast) idx = (idx + 1) % nCoast;
    usedIdx.add(idx);
    const eid = coastalEdges[idx];
    if (eid !== undefined) harborOnEdge[eid] = harborSequence[i];
  }

  return {
    hexCount: hexAxial.length,
    hexAxial,
    axialToHexId,
    vertexCount,
    edgeCount: edgeVertices.length,
    edgeVertices,
    vertexHexes,
    hexVertices: hexCorners.map((row) => Object.freeze([...row])) as readonly (readonly number[])[],
    hexEdges: hexEdges.map((row) => Object.freeze([...row])) as readonly (readonly number[])[],
    edgeHexes: edgeHexes.map((row) => Object.freeze([...row])) as readonly (readonly [number, number])[],
    edgeHarbor: harborOnEdge,
    neighbors: neighbors.map((n) => Object.freeze([...n])) as readonly (readonly number[])[],
  };
}

export function hexesAdjacent(graph: BoardGraph, a: number, b: number): boolean {
  return graph.neighbors[a].includes(b);
}
