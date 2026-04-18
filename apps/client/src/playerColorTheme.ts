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
  "#1e88e5",
  "#fdd835",
  "#43a047",
  "#424242",
  "#8e24aa",
  "#ec407a",
  "#fb8c00",
];
export const PLAYER_FILL: readonly string[] = [
  "#ef5350",
  "#42a5f5",
  "#ffee58",
  "#66bb6a",
  "#5c5c5c",
  "#ab47bc",
  "#f06292",
  "#ffa726",
];
export const PLAYER_STROKE: readonly string[] = [
  "#b71c1c",
  "#0d47a1",
  "#f57f17",
  "#1b5e20",
  "#212121",
  "#4a148c",
  "#880e4f",
  "#e65100",
];
export const PLAYER_ROOF: readonly string[] = [
  "#e57373",
  "#64b5f6",
  "#fff176",
  "#81c784",
  "#9e9e9e",
  "#ce93d8",
  "#f8bbd0",
  "#ffe0b2",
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
