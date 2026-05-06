import type { ThemePalette } from "../theme/palette";
import type { BoardLayout } from "../types";

/** Combine paths into a single Path2D so they composite as one shape before blur. */
function compositePath(paths: Path2D[]): Path2D {
  const out = new Path2D();
  for (const p of paths) out.addPath(p);
  return out;
}

function fillRing(
  ctx: CanvasRenderingContext2D,
  composite: Path2D,
  fill: string,
  alpha: number,
  blurPx: number,
) {
  ctx.save();
  ctx.filter = `blur(${blurPx}px)`;
  ctx.fillStyle = fill;
  ctx.globalAlpha = alpha;
  ctx.fill(composite);
  ctx.restore();
}

export function drawBeachHalo(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  palette: ThemePalette,
) {
  fillRing(ctx, compositePath(layout.hexBeachOuter), palette.beachOuter, palette.beachOuterOpacity, 10);
  fillRing(ctx, compositePath(layout.hexBeachMid), palette.beachMid, palette.beachMidOpacity, 5);
  fillRing(ctx, compositePath(layout.hexBeachInner), palette.beachInner, 1, 4);
  ctx.filter = "none";
}
