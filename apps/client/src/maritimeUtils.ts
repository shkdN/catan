import type { GameState } from "@catan/engine";
import { canMaritime } from "@catan/engine";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";

export type MaritimeOption = { give: Resource; giveAmount: 2 | 3 | 4; take: Resource };

export function listMaritimeOptions(game: GameState, playerIndex: number): MaritimeOption[] {
  const candidates: MaritimeOption[] = [];
  const pr = game.resources[playerIndex];
  for (const give of RESOURCES) {
    for (const giveAmount of [2, 3, 4] as const) {
      for (const take of RESOURCES) {
        if (give === take) continue;
        if (
          !canMaritime(
            game.graph,
            pr,
            game.bank,
            give,
            giveAmount,
            take,
            1,
            game.settlements,
            game.cities,
            playerIndex,
          )
        )
          continue;
        candidates.push({ give, giveAmount, take });
      }
    }
  }
  const bestByPair = new Map<string, MaritimeOption>();
  for (const opt of candidates) {
    const pairKey = `${opt.give}->${opt.take}`;
    const prev = bestByPair.get(pairKey);
    if (!prev || opt.giveAmount < prev.giveAmount) bestByPair.set(pairKey, opt);
  }
  return Array.from(bestByPair.values()).sort((a, b) => {
    const gi = RESOURCES.indexOf(a.give) - RESOURCES.indexOf(b.give);
    if (gi !== 0) return gi;
    const ti = RESOURCES.indexOf(a.take) - RESOURCES.indexOf(b.take);
    if (ti !== 0) return ti;
    return a.giveAmount - b.giveAmount;
  });
}
