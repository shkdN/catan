import { totalCards, visibleVp } from "@catan/engine";
import type { GameState } from "@catan/engine";
import { RESOURCES } from "@catan/shared";
import { botConfigFor } from "./bot-config.js";
import { buildBotContext } from "./bot-context.js";
import { resourceValues, valueOfBundle } from "./bot-resource-value.js";

/** Terminal scores dominate any leaf evaluation. */
const TERMINAL_WIN = 1000;
const TERMINAL_LOSS = -1000;

/**
 * Score a state from `selfIndex`'s POV. Higher is better for self.
 *
 * The evaluator is the leaf value function for depth-limited rollouts in
 * `bot-mcts.ts`. It blends visible-VP differential (the dominant signal) with
 * income, hand value, and longest-road residuals so two states tied on VP can
 * still be ranked by their long-term position.
 */
export function evaluateState(state: GameState, selfIndex: number): number {
  if (state.phase === "ENDED") {
    return state.winner === selfIndex ? TERMINAL_WIN : TERMINAL_LOSS;
  }

  const myVp = visibleVp(state, selfIndex);
  let maxOppVp = 0;
  for (let p = 0; p < state.playerCount; p++) {
    if (p === selfIndex) continue;
    const v = visibleVp(state, p);
    if (v > maxOppVp) maxOppVp = v;
  }
  const vpDelta = myVp - maxOppVp;

  /** Build a quick context for residuals — buildBotContext is cheap (~1ms). */
  const config = botConfigFor("hard");
  const ctx = buildBotContext(state, selfIndex, config);
  const values = resourceValues(state, selfIndex, ctx);

  /** Income residual: pip-weighted production scaled by per-resource value. */
  let incomeResidual = 0;
  for (const r of RESOURCES) {
    incomeResidual += (ctx.income[selfIndex]?.[r] ?? 0) * values[r];
  }

  /** Hand residual: capped to discourage stockpile bias (engine penalizes 7+ via robber). */
  const hand = state.resources[selfIndex] ?? { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  const rawHandValue = valueOfBundle(hand, values);
  const totalCardCount = totalCards(hand);
  const handResidual = totalCardCount > 7
    ? Math.min(rawHandValue, 4)
    : Math.min(rawHandValue, 6);

  /** Road network residual: small reward for road count + LR holder bonus. */
  const myRoads = state.roadsBuilt[selfIndex] ?? 0;
  let roadResidual = myRoads * 0.05;
  if (state.longestRoadPlayer === selfIndex) roadResidual += 1.5;

  return vpDelta * 4 + incomeResidual * 0.6 + handResidual * 0.4 + roadResidual * 0.2;
}
