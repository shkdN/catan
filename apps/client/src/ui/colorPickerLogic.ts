import type { PlayerColorIndex } from "@catan/shared";

export function slotsTakenByOtherPlayers(
  lobbyPlayerColorIndices: readonly PlayerColorIndex[],
  myIndex: number,
): Set<PlayerColorIndex> {
  const s = new Set<PlayerColorIndex>();
  lobbyPlayerColorIndices.forEach((c, j) => {
    if (j !== myIndex) s.add(c);
  });
  return s;
}

export function isColorSlotDisabled(
  slot: PlayerColorIndex,
  current: PlayerColorIndex,
  takenByOthers: ReadonlySet<PlayerColorIndex>,
): boolean {
  if (slot === current) return false;
  return takenByOthers.has(slot);
}
