import type { BoardLayout } from "../types";
import { HEX_SIZE } from "../types";

const EDGE_HIT = Math.round(HEX_SIZE * 0.22);

export function drawHexHighlight(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  hexIndex: number,
  pulseAlpha: number,
) {
  const path = layout.hexPaths[hexIndex];
  if (!path) return;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = `rgba(255,235,59,${pulseAlpha})`;
  ctx.stroke(path);
  ctx.restore();
}

export function drawProductionFlash(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  hexIndex: number,
) {
  const path = layout.hexFlash[hexIndex];
  if (!path) return;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineWidth = 3.0;
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.stroke(path);
  ctx.restore();
}

export function drawVertexHighlight(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pulseAlpha: number,
) {
  ctx.save();
  ctx.fillStyle = `rgba(255,230,140,${pulseAlpha})`;
  ctx.strokeStyle = "#b87300";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawEdgeHighlight(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  edgeAngleDeg: number,
  pulseAlpha: number,
) {
  ctx.save();
  ctx.translate(mx, my);
  // Match the SVG transform `rotate(30 mx my)` then 14×14 rect from -7,-7.
  // The 30deg rotation is independent of edge orientation in the source — it's
  // a consistent rhombus look on top of all edges. We reproduce that here.
  ctx.rotate((30 * Math.PI) / 180);
  ctx.fillStyle = `rgba(255,214,120,${pulseAlpha})`;
  ctx.strokeStyle = "#a06010";
  ctx.lineWidth = 2;
  roundRectPath(ctx, -7, -7, 14, 14, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // edgeAngleDeg is currently unused — kept so DynamicLayer can supply it without
  // changing the call signature once we want to align hit hints to edge orientation.
  void edgeAngleDeg;
}

export const EDGE_HIT_RADIUS = EDGE_HIT;

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}
