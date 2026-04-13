import type { BoardGraph } from "./board-graph.js";

export function axialToPixel(q: number, r: number, size: number): { x: number; y: number } {
  const x = size * Math.sqrt(3) * (q + r / 2);
  const y = size * (3 / 2) * r;
  return { x, y };
}

function hexCorner(center: { x: number; y: number }, i: number, size: number): { x: number; y: number } {
  const angle = (Math.PI / 3) * i - Math.PI / 6;
  return {
    x: center.x + size * Math.cos(angle),
    y: center.y + size * Math.sin(angle),
  };
}

export function vertexPixel(graph: BoardGraph, vertexId: number, size: number): { x: number; y: number } {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (const h of graph.vertexHexes[vertexId] ?? []) {
    const a = graph.hexAxial[h]!;
    const c = axialToPixel(a.q, a.r, size);
    const corners = graph.hexVertices[h];
    const idx = corners.indexOf(vertexId);
    if (idx < 0) continue;
    const p = hexCorner(c, idx, size);
    sx += p.x;
    sy += p.y;
    n++;
  }
  return n > 0 ? { x: sx / n, y: sy / n } : { x: 0, y: 0 };
}

export function edgeMidpoint(graph: BoardGraph, edgeId: number, size: number): { x: number; y: number } {
  const [v0, v1] = graph.edgeVertices[edgeId];
  const p0 = vertexPixel(graph, v0, size);
  const p1 = vertexPixel(graph, v1, size);
  return { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
}

export function hexCenterPixel(graph: BoardGraph, hexId: number, size: number): { x: number; y: number } {
  const a = graph.hexAxial[hexId]!;
  return axialToPixel(a.q, a.r, size);
}
