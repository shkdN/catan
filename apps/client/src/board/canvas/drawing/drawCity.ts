type DrawCityOpts = {
  stroke: string;
  roof: string;
  /** 0..1 upgrade animation progress (1 = settled). */
  spawnProgress?: number;
};

export function drawCity(ctx: CanvasRenderingContext2D, opts: DrawCityOpts) {
  const { stroke, roof, spawnProgress } = opts;
  ctx.save();
  if (spawnProgress != null && spawnProgress < 1) {
    const t = Math.max(0, spawnProgress);
    const offY = -22 * (1 - t);
    const scale = 0.55 + 0.45 * t;
    ctx.translate(0, offY);
    ctx.scale(scale, scale);
  }

  // Shadow ellipse.
  ctx.save();
  ctx.fillStyle = "#1a120e";
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.ellipse(0, 15.5, 19, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Base plinth.
  rect(ctx, -17, 11, 34, 5, 1.5, "#2d1f1a", stroke, 1.1, 0.95);
  // Front facade.
  rect(ctx, -16, 2, 32, 9, 1.2, "#5d4037", stroke, 1.35);
  // Side shade panels.
  ctx.save();
  ctx.fillStyle = "#4a3428";
  ctx.globalAlpha = 0.42;
  ctx.fillRect(-16, 2, 6, 9);
  ctx.fillRect(10, 2, 6, 9);
  ctx.restore();

  // Crenellations on top.
  const merlons = [-14.5, -10.5, -6.5, -2.5, 1.5, 5.5, 9.5];
  for (const mx of merlons) {
    rect(ctx, mx, 0, 3, 2, 0.2, "#6d4c41", stroke, 0.75);
  }

  // Tower body + cap.
  rect(ctx, -13, -9, 4.5, 11, 0.4, "#4e342e", stroke, 0.9);
  rect(ctx, -13.75, -11, 6, 2.5, 0.5, "#3e2723", stroke, 0.75);

  // Two main triangular roofs.
  triangle(ctx, [-17, 2, -6, -12, 5, 2], roof, stroke, 1.25);
  triangleWithAlpha(ctx, [-4, 2, 7, -12, 18, 2], roof, stroke, 1.25, 0.97);

  // Roof shadow lines.
  line(ctx, -6, -11, 0.5, -2, "#2d1f1a", 1.2, 0.35);
  line(ctx, 7, -11, 0.5, -2, "#2d1f1a", 1.2, 0.35);

  // Central tower body + cone roof.
  rect(ctx, -2.5, -7, 5, 9, 0.5, "#5d4037", stroke, 1.1);
  triangle(ctx, [-3.5, -7, 0, -14, 3.5, -7], roof, stroke, 1.15);

  // Window panes (left).
  rect(ctx, -10.5, 5, 3.2, 3.6, 0.35, "#3e2723", null, 0, 0.65);
  line(ctx, -8.9, 5, -8.9, 8.6, "#1a120e", 0.55, 0.55);
  line(ctx, -10.5, 6.8, -7.3, 6.8, "#1a120e", 0.55, 0.55);
  // Window panes (right).
  rect(ctx, 7.3, 5, 3.2, 3.6, 0.35, "#3e2723", null, 0, 0.65);
  line(ctx, 8.9, 5, 8.9, 8.6, "#1a120e", 0.55, 0.55);
  line(ctx, 7.3, 6.8, 10.5, 6.8, "#1a120e", 0.55, 0.55);

  // Doorway.
  ctx.save();
  ctx.fillStyle = "#2d1f1a";
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 0.9;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(-3.5, 11.5);
  ctx.quadraticCurveTo(0, 8.5, 3.5, 11.5);
  ctx.lineTo(3.5, 14);
  ctx.lineTo(-3.5, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  line(ctx, 0, 9.2, 0, 14, "#1a120e", 0.65, 0.45);

  ctx.restore();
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

function triangle(
  ctx: CanvasRenderingContext2D,
  pts: number[],
  fillStyle: string,
  strokeStyle: string,
  strokeW: number,
) {
  ctx.save();
  ctx.fillStyle = fillStyle;
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = strokeW;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  ctx.lineTo(pts[2]!, pts[3]!);
  ctx.lineTo(pts[4]!, pts[5]!);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function triangleWithAlpha(
  ctx: CanvasRenderingContext2D,
  pts: number[],
  fillStyle: string,
  strokeStyle: string,
  strokeW: number,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  triangle(ctx, pts, fillStyle, strokeStyle, strokeW);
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
