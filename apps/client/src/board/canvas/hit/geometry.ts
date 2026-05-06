export function pointInCircle(x: number, y: number, cx: number, cy: number, r: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

/**
 * Tests whether (x,y) is inside a rect of width w, height h, centered at (cx,cy)
 * and rotated by `angleDeg` around its center.
 */
export function pointInRotatedRect(
  x: number,
  y: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angleDeg: number,
): boolean {
  const a = (-angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dx = x - cx;
  const dy = y - cy;
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  return Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2;
}

/**
 * Tests whether (x,y) is inside a regular pointy-top hex centered at (cx,cy)
 * with circumradius r.
 */
export function pointInHex(x: number, y: number, cx: number, cy: number, r: number): boolean {
  const dx = Math.abs(x - cx);
  const dy = Math.abs(y - cy);
  const sqrt3_2 = Math.sqrt(3) / 2;
  const apothem = r * sqrt3_2;
  if (dx > apothem) return false;
  if (dy > r) return false;
  // Diagonal corner cut: above the line from (apothem, r/2) -> (0, r).
  return r * apothem - r * dx * 0.5 - apothem * dy >= 0;
}
