import type { GameState } from "@catan/engine";
import { canMaritime } from "@catan/engine";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";

export type MaritimeOption = { give: Resource; giveAmount: 2 | 3 | 4; take: Resource };

export function listMaritimeOptions(game: GameState, playerIndex: number): MaritimeOption[] {
  const out: MaritimeOption[] = [];
  const seen = new Set<string>();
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
        const key = `${give}:${giveAmount}->${take}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ give, giveAmount, take });
      }
    }
  }
  return out;
}
