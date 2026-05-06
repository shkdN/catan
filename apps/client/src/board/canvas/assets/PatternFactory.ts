import type { ThemePalette } from "../theme/palette";

export type WavePattern = CanvasPattern;
export type BrickPattern = CanvasPattern;

function offscreen(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext("2d", { alpha: true })!;
  return { canvas, ctx };
}

/** Drifting water-wave pattern matching the SVG <pattern id="waterWaves"> at 140x70. */
export function createWavePattern(target: CanvasRenderingContext2D, palette: ThemePalette): WavePattern | null {
  const W = 140;
  const H = 70;
  const { canvas, ctx } = offscreen(W, H);
  const stroke = palette.waveStroke;
  const drawWave = (yMid: number, opacity: number, width: number) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = opacity;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    // M 0 yMid Q 35 (yMid-10) 70 yMid T 140 yMid
    ctx.moveTo(0, yMid);
    ctx.quadraticCurveTo(35, yMid - 10, 70, yMid);
    // T 140 yMid: reflected control point of (35, yMid-10) about (70, yMid) is (105, yMid+10)
    ctx.quadraticCurveTo(105, yMid + 10, 140, yMid);
    ctx.stroke();
    ctx.restore();
  };
  drawWave(18, 0.28, 1.8);
  drawWave(38, 0.18, 1.4);
  drawWave(56, 0.22, 1.5);
  return target.createPattern(canvas, "repeat");
}

/** Brick deck pattern: 26x10 tile matching <pattern id="roadBrickBond">. */
export function createBrickPattern(target: CanvasRenderingContext2D, palette: ThemePalette): BrickPattern | null {
  const W = 26;
  const H = 10;
  const { canvas, ctx } = offscreen(W, H);
  // base
  ctx.save();
  ctx.fillStyle = palette.brickPatternBase;
  ctx.globalAlpha = palette.brickBaseOpacity;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  const drawBrick = (x: number, y: number, w: number, h: number, fill: string, r = 0.65) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
  };
  drawBrick(1, 1, 11, 3.5, palette.brickPatternRows[0]);
  drawBrick(13, 1, 11, 3.5, palette.brickPatternRows[1]);
  drawBrick(7, 5.1, 11, 3.5, palette.brickPatternRows[2]);
  drawBrick(19, 5.1, 11, 3.5, palette.brickPatternRows[3]);

  ctx.strokeStyle = palette.brickPatternMortar;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(0, 4.65);
  ctx.lineTo(W, 4.65);
  ctx.stroke();
  ctx.globalAlpha = 1;

  return target.createPattern(canvas, "repeat");
}

/** Repeating paper-tile texture rasterized from /textures/paper-tile.svg. */
export function createPaperPattern(
  target: CanvasRenderingContext2D,
  paperImg: HTMLImageElement,
  size = 96,
  alpha = 0.18,
): CanvasPattern | null {
  const { canvas, ctx } = offscreen(size, size);
  ctx.globalAlpha = alpha;
  ctx.drawImage(paperImg, 0, 0, size, size);
  ctx.globalAlpha = 1;
  return target.createPattern(canvas, "repeat");
}

export function roundRect(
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
