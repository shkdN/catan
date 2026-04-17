import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { GameState } from "./game-types.js";

export function autoDiscardSelection(game: GameState, playerIndex: number, need: number): Record<Resource, number> {
  const hand = game.resources[playerIndex]!;
  const stacks = RESOURCES.map((r) => ({ r, n: hand[r] ?? 0 }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.r.localeCompare(b.r));
  const out = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 } as Record<Resource, number>;
  let left = need;
  for (const s of stacks) {
    if (left <= 0) break;
    const t = Math.min(s.n, left);
    out[s.r] += t;
    left -= t;
  }
  return out;
}
