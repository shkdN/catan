type DrawSettlementOpts = {
  stroke: string;
  roof: string;
  /** 0..1 spawn animation progress (1 = settled). */
  spawnProgress?: number;
};

export function drawSettlement(
  ctx: CanvasRenderingContext2D,
  opts: DrawSettlementOpts,
) {
  const { stroke, roof, spawnProgress } = opts;
  ctx.save();
  if (spawnProgress != null && spawnProgress < 1) {
    // Drop-down: start ~16px above with scale 0.5 → settle.
    const t = Math.max(0, spawnProgress);
    const offY = -16 * (1 - t);
    const scale = 0.5 + 0.5 * t;
    ctx.translate(0, offY);
    ctx.scale(scale, scale);
  }

  // Shadow ellipse.
  fill(ctx, "#1a120e", 0.2);
  ctx.beginPath();
  ctx.ellipse(0, 11.5, 10.5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Base plinth.
  rect(ctx, -9, 8.5, 18, 3.5, 1.2, "#2d1f1a", stroke, 1, 0.95);
  // Front facade.
  rect(ctx, -8, 0.5, 16, 8, 1.1, "#5d4037", stroke, 1.25);
  // Side shade panels.
  fill(ctx, "#4a3428", 0.38);
  ctx.fillRect(-8, 0.5, 4, 8);
  ctx.fillRect(4, 0.5, 4, 8);
  // Top trim line.
  line(ctx, -8, 0.5, 8, 0.5, "#3e2723", 1.15, 0.55);

  // Chimney.
  rect(ctx, -7.5, -10, 3.4, 10.5, 0.35, "#4e342e", stroke, 0.85);
  rect(ctx, -8, -11.2, 4.2, 2.1, 0.45, "#3e2723", stroke, 0.7);

  // Roof triangle.
  ctx.save();
  ctx.fillStyle = roof;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.15;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-10, 0.5);
  ctx.lineTo(0, -9.5);
  ctx.lineTo(10, 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Roof shadow line.
  line(ctx, -3.5, -7.8, 3.5, -7.8, "#2d1f1a", 0.85, 0.32);

  // Window panes.
  rect(ctx, -5.5, 2.6, 3, 3.3, 0.35, "#3e2723", null, 0, 0.62);
  line(ctx, -4, 2.6, -4, 5.9, "#1a120e", 0.5, 0.5);
  line(ctx, -5.5, 4.25, -2.5, 4.25, "#1a120e", 0.5, 0.5);
  rect(ctx, 3, 3.2, 2.4, 2.4, 0.28, "#3e2723", null, 0, 0.55);
  line(ctx, 4.2, 3.2, 4.2, 5.6, "#1a120e", 0.45, 0.48);
  line(ctx, 3, 4.4, 5.4, 4.4, "#1a120e", 0.45, 0.48);

  // Doorway (rounded top).
  ctx.save();
  ctx.fillStyle = "#2d1f1a";
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 0.75;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(-2.8, 8.5);
  ctx.quadraticCurveTo(0, 5.6, 2.8, 8.5);
  ctx.lineTo(2.8, 8.5);
  ctx.lineTo(-2.8, 8.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  line(ctx, 0, 6.4, 0, 8.5, "#1a120e", 0.55, 0.42);

  ctx.restore();
}

function fill(ctx: CanvasRenderingContext2D, fillStyle: string, alpha: number) {
  ctx.fillStyle = fillStyle;
  ctx.globalAlpha = alpha;
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fillStyle: string,
  strokeStyle: string | null,
  strokeW: number,
  alpha = 1,
) {
  ctx.save();
  ctx.fillStyle = fillStyle;
  ctx.globalAlpha = alpha;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fill();
  if (strokeStyle != null && strokeW > 0) {
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = strokeStyle;
    ctx.stroke();
  }
  ctx.restore();
}

function line(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  stroke: string,
  width: number,
  alpha: number,
) {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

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
