import { edgeMidpoint, vertexPixel } from "@catan/engine";
import type { BoardLayout, HitResult } from "../types";
import { HEX_SIZE } from "../types";
import { pointInCircle, pointInHex, pointInRotatedRect } from "./geometry";

const VERTEX_HIT_R = Math.round(HEX_SIZE * 0.22);
const EDGE_HIT_SIZE = Math.round(HEX_SIZE * 0.22) * 2;

export type HitInputs = {
  layout: BoardLayout;
  highlightVertices: Set<number>;
  highlightEdges: Set<number>;
  highlightHexes: Set<number>;
};

/** Returns a hit ID for the topmost highlighted entity at the local canvas point, or null. */
export function hitTest(
  inputs: HitInputs,
  localX: number,
  localY: number,
): HitResult | null {
  const { layout, highlightVertices, highlightEdges, highlightHexes } = inputs;
  const graph = layout.graph;
  // Convert from canvas-local to board-logical coords (canvas origin = layout vx0,vy0).
  const x = localX + layout.vx0;
  const y = localY + layout.vy0;

  // Vertices first (smallest, drawn on top).
  for (const v of highlightVertices) {
    const p = vertexPixel(graph, v, HEX_SIZE);
    if (pointInCircle(x, y, p.x, p.y, VERTEX_HIT_R)) {
      return { kind: "vertex", id: v };
    }
  }
  // Edges next.
  for (const e of highlightEdges) {
    const m = edgeMidpoint(graph, e, HEX_SIZE);
    // The SVG used a fixed 30deg rotation independent of edge angle.
    if (pointInRotatedRect(x, y, m.x, m.y, EDGE_HIT_SIZE, EDGE_HIT_SIZE, 30)) {
      return { kind: "edge", id: e };
    }
  }
  // Hexes last.
  for (const h of highlightHexes) {
    const c = layout.centers[h];
    if (!c) continue;
    if (pointInHex(x, y, c.x, c.y, HEX_SIZE)) {
      return { kind: "hex", id: h };
    }
  }
  return null;
}
