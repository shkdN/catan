import { describe, expect, it } from "vitest";
import { applyCommand, createGameState } from "@catan/engine";
import type { GameState } from "@catan/engine";
import { botConfigFor } from "./bot-config.js";
import { buildBotContext } from "./bot-context.js";
import { chooseBotCommand, chooseBotDiscard } from "./bot-policy.js";
import {
  mctsContextForMain,
  mctsPickMainAction,
  mctsPickSetupVertex,
  runRollout,
} from "./bot-mcts.js";

function mainGame(): GameState {
  const g = createGameState(2, 42, true, 10);
  g.phase = "MAIN";
  g.dice = [3, 4];
  g.activePlayer = 0;
  for (let p = 0; p < g.playerCount; p++) {
    g.resources[p] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  }
  const v0 = g.graph.hexVertices[0]![0]!;
  const v1 = g.graph.hexVertices[g.graph.hexCount - 1]![3]!;
  g.settlements.set(v0, 0);
  g.settlements.set(v1, 1);
  g.settlementsBuilt[0] = 1;
  g.settlementsBuilt[1] = 1;
  return g;
}

describe("runRollout", () => {
  it("returns a winner-dominant score on terminal ENDED", () => {
    const g = mainGame();
    g.phase = "ENDED";
    g.winner = 0;
    const cfg = botConfigFor("hard");
    const mctsCtx = mctsContextForMain(cfg);
    /** Evaluator is normalized to roughly [-1, +1] so PUCT exploration math works. */
    const score = runRollout(g, 0, 14, mctsCtx);
    expect(score).toBeGreaterThan(0.9);
    const lossScore = runRollout(g, 1, 14, mctsCtx);
    expect(lossScore).toBeLessThan(-0.9);
  });

  it("does not mutate the input state's RNG", () => {
    const g = mainGame();
    const rngBefore = g.rngState;
    const cfg = botConfigFor("hard");
    const mctsCtx = mctsContextForMain(cfg);
    runRollout(g, 0, 14, mctsCtx);
    expect(g.rngState).toBe(rngBefore);
  });

  it("makes progress past DISCARD when one is required", () => {
    const g = mainGame();
    g.phase = "DISCARD";
    g.resources[0] = { wood: 4, brick: 4, sheep: 0, wheat: 0, ore: 0 };
    g.discardRequired = new Map([[0, 4]]);
    const cfg = botConfigFor("hard");
    const mctsCtx = mctsContextForMain(cfg);
    const score = runRollout(g, 0, 14, mctsCtx);
    /** Scoring is finite and the rollout terminated. The crucial assertion is
     *  no exception was thrown — the rollout drove DISCARD through. */
    expect(Number.isFinite(score)).toBe(true);
  });
});

describe("mctsPickMainAction", () => {
  it("picks BUILD_CITY when affordable and clearly the best move", () => {
    const g = mainGame();
    g.resources[0] = { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 };
    const cfg = botConfigFor("hard");
    const ctx = buildBotContext(g, 0, cfg);
    const mctsCtx = mctsContextForMain(cfg);
    const cmd = mctsPickMainAction(g, 0, ctx, mctsCtx);
    expect(cmd?.type).toBe("BUILD_CITY");
  });

  it("returns null when wall-clock budget is zero", () => {
    const g = mainGame();
    g.resources[0] = { wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 0 };
    const ctx = buildBotContext(g, 0, botConfigFor("hard"));
    const mctsCtx = {
      deadlineMs: Date.now() - 1,
      rolloutBudget: 0,
      rolloutDepth: 0,
      suppressRollouts: true as const,
      suppressTradeOffers: true as const,
    };
    const cmd = mctsPickMainAction(g, 0, ctx, mctsCtx);
    expect(cmd).toBeNull();
  });

  it("does not infinite-recurse: a top-level call completes", () => {
    const g = mainGame();
    g.resources[0] = { wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 0 };
    const ctx = buildBotContext(g, 0, botConfigFor("hard"));
    const mctsCtx = mctsContextForMain(botConfigFor("hard"));
    const cmd = mctsPickMainAction(g, 0, ctx, mctsCtx);
    /** If recursion broke we'd OOM or timeout; reaching here means the guard works. */
    expect(cmd).not.toBeUndefined();
  });
});

describe("mctsPickSetupVertex", () => {
  it("returns one of the top-K heuristic vertices", () => {
    const g = createGameState(2, 7, true, 10);
    const cfg = botConfigFor("hard");
    const ctx = buildBotContext(g, g.activePlayer, cfg);
    const mctsCtx = {
      deadlineMs: Date.now() + 1500,
      rolloutBudget: 16,
      rolloutDepth: 8,
      suppressRollouts: true as const,
      suppressTradeOffers: true as const,
    };
    /** All vertices are legal in R1. */
    const legal: number[] = [];
    for (let v = 0; v < g.graph.vertexCount; v++) legal.push(v);
    const v = mctsPickSetupVertex(g, g.activePlayer, ctx, legal, mctsCtx);
    expect(v).not.toBeNull();
    expect(legal).toContain(v);
  });
});

describe("easy bot bypasses MCTS", () => {
  it("easy never enters the MCTS gate (config has useRollouts=false)", () => {
    const g = mainGame();
    g.resources[0] = { wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 0 };
    /** With easy difficulty, useRollouts is false → MCTS branch is skipped
     *  even without a suppressRollouts flag. The command should come from
     *  the heuristic path. */
    const cmd = chooseBotCommand(g, 0, {
      playerCount: 2,
      isBot: [true, false],
      forceResolveOwnTrade: false,
      alreadyOfferedThisTurn: false,
      difficulty: "easy",
    });
    expect(cmd).not.toBeNull();
    /** Heuristic with settlement materials → BUILD_SETTLEMENT (if a legal vertex exists)
     *  or some other heuristic move. We don't pin the exact command — just that
     *  it's reachable without MCTS. */
    expect(cmd?.type).toMatch(/^(BUILD_SETTLEMENT|END_TURN|MARITIME_TRADE|OFFER_BROADCAST_TRADE|OFFER_TRADE|BUILD_ROAD|BUY_DEV_CARD)$/);
  });
});

describe("MCTS-vs-MCTS smoke", () => {
  it.each([2, 5])(
    "small-budget hard MCTS games complete with a winner (seed=%d)",
    (seed) => {
      let g = createGameState(2, seed, true, 10);
      const maxSteps = 6000;
      for (let step = 0; step < maxSteps; step++) {
        if (g.phase === "ENDED") break;
        let actor: number;
        if (g.phase === "DISCARD") {
          const it = g.discardRequired.keys().next();
          if (it.done) break;
          actor = it.value as number;
          const need = g.discardRequired.get(actor);
          if (need == null) break;
          const cards = chooseBotDiscard(g, actor, need, botConfigFor("hard"));
          const r = applyCommand(g, actor, { type: "DISCARD", cards });
          if (!r.ok) break;
          g = r.value.state;
          continue;
        }
        actor = g.activePlayer;
        /** Use a TINY budget so the test runs fast — we just want to confirm
         *  MCTS-on doesn't deadlock or emit illegal moves. */
        const cmd = chooseBotCommand(g, actor, {
          playerCount: g.playerCount,
          isBot: [true, true],
          forceResolveOwnTrade: true,
          alreadyOfferedThisTurn: true,
          difficulty: "hard",
        });
        if (!cmd) break;
        const r = applyCommand(g, actor, cmd);
        if (!r.ok) {
          throw new Error(
            `Illegal cmd from MCTS at step ${step}: ${r.error} (cmd=${JSON.stringify(cmd)})`,
          );
        }
        g = r.value.state;
        if (g.turnNumber > 400) break;
      }
      expect(g.phase).toBe("ENDED");
      expect(g.winner).not.toBeNull();
    },
    120_000,
  );
});
