export const BUILDING_PIECE_LIMITS = {
  road: 15,
  settlement: 5,
  city: 4,
} as const;

export function roadPiecesRemaining(placed: number): number {
  return Math.max(0, BUILDING_PIECE_LIMITS.road - placed);
}

export function settlementPiecesRemaining(placed: number): number {
  return Math.max(0, BUILDING_PIECE_LIMITS.settlement - placed);
}

export function cityPiecesRemaining(placed: number): number {
  return Math.max(0, BUILDING_PIECE_LIMITS.city - placed);
}
