import { autoDiscardSelection } from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { BotConfig } from "./bot-config.js";
import { buildBotContext } from "./bot-context.js";
import { resourceValues } from "./bot-resource-value.js";

/**
 * Pick `need` cards to discard. Smart bots minimize the value lost; easy bots
 * use the engine's largest-stack-first auto-discard.
 */
export function chooseBotDiscard(
  game: GameState,
  pi: number,
  need: number,
  config: BotConfig,
): Record<Resource, number> {
  if (!config.useSmartDiscard) {
    return autoDiscardSelection(game, pi, need);
  }

  const have = { ...game.resources[pi]! } as Record<Resource, number>;
  const ctx = buildBotContext(game, pi, config);
  const values = resourceValues(game, pi, ctx);

  /**
   * Marginal cost of discarding one of resource r:
   *   value(r) — but lower for resources we have many of (true surplus).
   * We discard cards in ascending marginal cost.
   */
  const out = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 } as Record<
    Resource,
    number
  >;
  let left = need;
  while (left > 0) {
    let chosen: Resource | null = null;
    let cheapest = Infinity;
    for (const r of RESOURCES) {
      const remaining = (have[r] ?? 0) - (out[r] ?? 0);
      if (remaining <= 0) continue;
      /** Effective marginal: value scaled down by surplus depth. */
      const surplus = remaining;
      const marginal = values[r] / Math.sqrt(surplus + 0.5);
      if (marginal < cheapest) {
        cheapest = marginal;
        chosen = r;
      }
    }
    if (!chosen) break;
    out[chosen]++;
    left--;
  }
  /** Safety fallback if something went wrong. */
  if (left > 0) return autoDiscardSelection(game, pi, need);
  return out;
}
