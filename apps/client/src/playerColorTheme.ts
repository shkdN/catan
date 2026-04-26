import { PLAYER_COLOR_SLOT_COUNT, type PlayerColorIndex } from "@catan/shared";

export const PLAYER_COLOR_LABELS: readonly string[] = [
  "Red",
  "Blue",
  "Yellow",
  "Green",
  "Black",
  "Purple",
  "Pink",
  "Orange",
];

export const PLAYER_ACCENT: readonly string[] = [
  "#e53935",
  "#4fc3f7",
  "#f9a825",
  "#2e7d32",
  "#424242",
  "#4527a0",
  "#ff5c9e",
  "#ef6c00",
];
export const PLAYER_FILL: readonly string[] = [
  "#f44336",
  "#81d4fa",
  "#ffeb3b",
  "#4caf50",
  "#616161",
  "#5e35b1",
  "#ffa3c9",
  "#ff9800",
];
export const PLAYER_STROKE: readonly string[] = [
  "#b71c1c",
  "#0277bd",
  "#f57f17",
  "#1b5e20",
  "#212121",
  "#1a237e",
  "#ad1457",
  "#e65100",
];
export const PLAYER_ROOF: readonly string[] = [
  "#ef9a9a",
  "#e1f5fe",
  "#fff59d",
  "#a5d6a7",
  "#bdbdbd",
  "#ede7f6",
  "#fce4ec",
  "#ffcc80",
];

const VALID_SLOT = new Set<number>([0, 1, 2, 3, 4, 5, 6, 7]);

export function colorSlotForPlayer(
  playerIndex: number,
  playerColorIndices: readonly (PlayerColorIndex | undefined)[] | null | undefined,
): PlayerColorIndex {
  const s = playerColorIndices?.[playerIndex];
  if (s !== undefined && VALID_SLOT.has(s)) return s as PlayerColorIndex;
  return (playerIndex % PLAYER_COLOR_SLOT_COUNT) as PlayerColorIndex;
}
