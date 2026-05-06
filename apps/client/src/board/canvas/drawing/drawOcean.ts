import type { ThemePalette } from "../theme/palette";

/**
 * Fills the entire (wrapW × wrapH) area with ocean depth gradient, god rays, and waves.
 * The gradient radiates from `(islandCx, islandCy)` so the brightest spot stays
 * centered on the island regardless of letterboxing.
 */
export function drawOceanFull(
  ctx: CanvasRenderingContext2D,
  wrapW: number,
  wrapH: number,
  islandCx: number,
  islandCy: number,
  islandSpan: number,
  palette: ThemePalette,
  wavePattern: CanvasPattern | null,
) {
  const r = Math.max(wrapW, wrapH, islandSpan) * 0.85;

  const ocean = ctx.createRadialGradient(islandCx, islandCy, 0, islandCx, islandCy, r);
  for (const stop of palette.oceanStops) ocean.addColorStop(stop.offset, stop.color);
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, wrapW, wrapH);

  // God rays — soft glow falling from above the island.
  const rayCy = islandCy - islandSpan * 0.6;
  const rays = ctx.createRadialGradient(islandCx, rayCy, 0, islandCx, rayCy, r * 1.1);
  for (const stop of palette.godRayStops) rays.addColorStop(stop.offset, stop.color);
  ctx.fillStyle = rays;
  ctx.fillRect(0, 0, wrapW, wrapH);

  if (wavePattern) {
    ctx.save();
    ctx.globalAlpha = palette.waveOpacity;
    ctx.fillStyle = wavePattern;
    ctx.fillRect(0, 0, wrapW, wrapH);
    ctx.restore();
  }
}
