import type { BoardLayout } from "../types";
import { HEX_SIZE } from "../types";

const CHIT_R = Math.round(HEX_SIZE * 0.36);

let cachedWoodGradient: CanvasGradient | null = null;
let cachedCtxKey: CanvasRenderingContext2D | null = null;

function woodGradient(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): CanvasGradient {
  if (cachedWoodGradient && cachedCtxKey === ctx) {
    // gradients are positioned, so recreate per draw at the right coords.
  }
  // 35% / 30% offset center matches the SVG <radialGradient cx="35%" cy="30%" r="75%">
  const cx = x - r + r * 0.35 * 2;
  const cy = y - r + r * 0.30 * 2;
  const radius = r * 1.5;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, "#fff6dc");
  g.addColorStop(0.45, "#f3e4c4");
  g.addColorStop(0.85, "#d9c49a");
  g.addColorStop(1, "#b5a07a");
  cachedWoodGradient = g;
  cachedCtxKey = ctx;
  return g;
}

export function drawChit(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  hexIndex: number,
  pip: number,
) {
  const c = layout.centers[hexIndex]!;
  const x = c.x - layout.vx0;
  const y = c.y - layout.vy0;
  const r = CHIT_R;
  const isHot = pip === 6 || pip === 8;

  // Shadow ellipse (replaces feDropShadow filter).
  ctx.save();
  ctx.fillStyle = "#3b2416";
  ctx.globalAlpha = 0.32;
  ctx.beginPath();
  ctx.ellipse(x, y + 2.2, r + 0.6, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Wooden disc with radial gradient.
  ctx.save();
  ctx.fillStyle = woodGradient(ctx, x, y, r);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, HEX_SIZE * 0.032);
  ctx.strokeStyle = "#3b2416";
  ctx.stroke();
  ctx.restore();

  // Inner gold ring.
  ctx.save();
  ctx.strokeStyle = "rgba(181,140,63,0.7)";
  ctx.lineWidth = Math.max(1, HEX_SIZE * 0.018);
  ctx.beginPath();
  ctx.arc(x, y, r - Math.round(HEX_SIZE * 0.045), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Innermost dim ring.
  ctx.save();
  ctx.strokeStyle = "rgba(91,58,34,0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r - Math.round(HEX_SIZE * 0.075), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Pip number (Cinzel) with stroke-then-fill (paintOrder: stroke fill).
  const fontSize = isHot ? Math.round(HEX_SIZE * 0.36) : Math.round(HEX_SIZE * 0.31);
  ctx.save();
  ctx.font = `700 ${fontSize}px Cinzel, "DM Sans", system-ui, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  // y offset: SVG used y + HEX_SIZE * 0.115 with default alphabetic baseline,
  // which approximates a vertical center for the digit. Mirror that.
  const ty = y + HEX_SIZE * 0.115;
  ctx.lineWidth = Math.max(3, HEX_SIZE * 0.055);
  ctx.strokeStyle = "rgba(255,246,220,0.88)";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.strokeText(String(pip), x, ty);
  ctx.fillStyle = isHot ? "#a01818" : "#1a1208";
  ctx.fillText(String(pip), x, ty);
  ctx.restore();
}
