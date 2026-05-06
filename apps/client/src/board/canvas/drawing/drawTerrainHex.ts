import type { ThemePalette } from "../theme/palette";
import type { BoardLayout } from "../types";
import { HEX_SIZE } from "../types";

const SKIN_R = HEX_SIZE - 4;
const TILE_W = SKIN_R * Math.sqrt(3);
const TILE_H = 2 * SKIN_R;

export function drawTerrainHex(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  hexIndex: number,
  tileImage: HTMLImageElement,
  paperPattern: CanvasPattern | null,
  palette: ThemePalette,
) {
  const c = layout.centers[hexIndex]!;
  const skinPath = layout.hexSkinPaths[hexIndex]!;
  const x = c.x - layout.vx0 - TILE_W / 2;
  const y = c.y - layout.vy0 - TILE_H / 2;

  ctx.save();
  ctx.clip(skinPath);

  // Tile image drawn with a CSS filter approximating the styles.css adjustments.
  ctx.filter = palette.hexSkinFilter;
  ctx.drawImage(tileImage, x, y, TILE_W, TILE_H);
  ctx.filter = "none";

  // Paper-tile overlay (parchment grain) — drawn at lower opacity.
  if (paperPattern) {
    ctx.save();
    ctx.globalAlpha = palette.paperOverlayOpacity;
    ctx.fillStyle = paperPattern;
    ctx.fill(skinPath);
    ctx.restore();
  }

  // Soft dirt-colored fringe stamped along the inner perimeter (matches the
  // SVG `feGaussianBlur stdDeviation=3.5` filter).
  ctx.save();
  ctx.filter = "blur(3.5px)";
  ctx.strokeStyle = palette.fringeStroke;
  ctx.globalAlpha = palette.fringeOpacity;
  ctx.lineWidth = 7;
  ctx.lineJoin = "round";
  ctx.stroke(skinPath);
  ctx.restore();

  ctx.restore();
}
