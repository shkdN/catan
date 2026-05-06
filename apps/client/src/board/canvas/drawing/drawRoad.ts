import { roundRect } from "../assets/PatternFactory";
import type { ThemePalette } from "../theme/palette";

type DrawRoadOpts = {
  length: number;
  accent: string;
  accentStroke: string;
  brickPattern: CanvasPattern | null;
  palette: ThemePalette;
  /** If set (0..1), clip the road to a left-anchored sweep (for spawn animation). */
  sweepProgress?: number;
};

export function drawRoad(
  ctx: CanvasRenderingContext2D,
  opts: DrawRoadOpts,
) {
  const { length, accent, accentStroke, brickPattern, palette } = opts;
  const sweepProgress = opts.sweepProgress;
  const hx = length / 2;
  const deckHalf = 3.35;
  const wallHalfOuter = 5.5;
  const wallHalfInner = deckHalf;
  const wallMidTop = -(wallHalfOuter + wallHalfInner) / 2;
  const wallMidBottom = (wallHalfOuter + wallHalfInner) / 2;
  const pillarW = 2.2;
  const pillarH = 3.75;
  const capH = 0.95;
  const leftCx = -hx + 1.75;
  const rightCx = hx - 1.75;
  const isDark =
    palette.brickPatternBase === "#353028"; // sentinel: NIGHT_PALETTE.brickPatternBase
  const accentDeckOpacity = isDark ? 0.5 : 0.58;
  const railOpacity = isDark ? 0.66 : 0.62;
  const centerOpacity = isDark ? 0.78 : 0.76;
  const centerW = 0.96;
  const deckShadeLayerOpacity = isDark ? 0.44 : 0.58;
  const wallStrokeOpacity = isDark ? 0.58 : 0.36;
  const railStrokeW = isDark ? 0.88 : 0.92;

  // Optional sweep clip (for road spawn animation).
  const needClip = sweepProgress != null && sweepProgress < 1;
  if (needClip) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-hx, -wallHalfOuter - 1, length * Math.max(0, sweepProgress), wallHalfOuter * 2 + 2);
    ctx.clip();
  }

  // Drop-shadow ellipse under the road.
  ctx.save();
  ctx.fillStyle = "#0a1628";
  ctx.globalAlpha = 0.16;
  ctx.shadowColor = "rgba(0,0,0,0.2)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.ellipse(0, 1, hx + 3, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Base outer rect (subtle parchment-warm body).
  ctx.save();
  ctx.fillStyle = "#1a1510";
  ctx.globalAlpha = 0.08;
  roundRect(ctx, -hx - 0.55, -wallHalfOuter - 0.28, length + 1.1, (wallHalfOuter + 0.28) * 2, 1.65);
  ctx.fill();
  ctx.restore();

  // Brick deck.
  if (brickPattern) {
    ctx.save();
    ctx.fillStyle = brickPattern;
    ctx.fillRect(-hx, -deckHalf, length, deckHalf * 2);
    ctx.restore();
  }

  // Deck shade gradient.
  const shadeGrad = ctx.createLinearGradient(hx, -deckHalf, -hx, deckHalf);
  for (const stop of palette.deckShadeStops) shadeGrad.addColorStop(stop.offset, stop.color);
  ctx.save();
  ctx.fillStyle = shadeGrad;
  ctx.globalAlpha = deckShadeLayerOpacity;
  ctx.fillRect(-hx, -deckHalf, length, deckHalf * 2);
  ctx.restore();

  // Accent (player color) overlay on the deck.
  ctx.save();
  ctx.fillStyle = accent;
  ctx.globalAlpha = accentDeckOpacity;
  ctx.fillRect(-hx, -deckHalf, length, deckHalf * 2);
  ctx.restore();

  // Walls (top + bottom strips with stone gradient + thin colored stroke).
  const wallGrad = ctx.createLinearGradient(0, -wallHalfOuter, 0, wallHalfOuter);
  wallGrad.addColorStop(0, palette.wallStopTop);
  wallGrad.addColorStop(1, palette.wallStopBottom);
  ctx.save();
  ctx.fillStyle = wallGrad;
  ctx.fillRect(-hx, -wallHalfOuter, length, wallHalfOuter - wallHalfInner);
  ctx.fillRect(-hx, wallHalfInner, length, wallHalfOuter - wallHalfInner);
  ctx.lineWidth = 0.42;
  ctx.strokeStyle = accentStroke;
  ctx.globalAlpha = wallStrokeOpacity;
  ctx.strokeRect(-hx, -wallHalfOuter, length, wallHalfOuter - wallHalfInner);
  ctx.strokeRect(-hx, wallHalfInner, length, wallHalfOuter - wallHalfInner);
  ctx.restore();

  // Top + bottom dim guide lines.
  ctx.save();
  ctx.strokeStyle = "#7a6e62";
  ctx.lineWidth = 0.38;
  ctx.globalAlpha = 0.32;
  drawLine(ctx, -hx, -deckHalf, hx, -deckHalf);
  drawLine(ctx, -hx, deckHalf, hx, deckHalf);
  ctx.restore();

  // Top + bottom accent rails.
  ctx.save();
  ctx.strokeStyle = accentStroke;
  ctx.lineWidth = railStrokeW;
  ctx.globalAlpha = railOpacity;
  drawLine(ctx, -hx, -deckHalf + 0.28, hx, -deckHalf + 0.28);
  drawLine(ctx, -hx, deckHalf - 0.28, hx, deckHalf - 0.28);
  ctx.restore();

  // Center accent line.
  ctx.save();
  ctx.strokeStyle = accentStroke;
  ctx.lineWidth = centerW;
  ctx.globalAlpha = centerOpacity;
  drawLine(ctx, -hx, 0, hx, 0);
  ctx.restore();

  // Four pillars (left+right × top+bottom wall) with caps. Inner-shadow approx
  // via a subtle dark shadow on the body.
  const drawPillar = (cx: number, midY: number) => {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.18)";
    ctx.shadowBlur = 0.8;
    ctx.shadowOffsetX = -0.35;
    ctx.shadowOffsetY = 0.65;
    ctx.fillStyle = palette.pillarBody;
    ctx.globalAlpha = 0.88;
    roundRect(ctx, cx - pillarW / 2, midY - pillarH / 2, pillarW, pillarH, 0.4);
    ctx.fill();
    ctx.lineWidth = 0.32;
    ctx.strokeStyle = "#6a5048";
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = palette.pillarCap;
    ctx.globalAlpha = 0.92;
    roundRect(
      ctx,
      cx - pillarW / 2 - 0.12,
      midY - pillarH / 2 - capH + 0.12,
      pillarW + 0.24,
      capH,
      0.32,
    );
    ctx.fill();
    ctx.lineWidth = 0.28;
    ctx.strokeStyle = "#6e665e";
    ctx.stroke();
    ctx.restore();
  };
  drawPillar(leftCx, wallMidTop);
  drawPillar(rightCx, wallMidTop);
  drawPillar(leftCx, wallMidBottom);
  drawPillar(rightCx, wallMidBottom);

  if (needClip) ctx.restore();
}

function drawLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
