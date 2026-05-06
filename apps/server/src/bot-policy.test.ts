import { describe, expect, it } from "vitest";
import { applyCommand, createGameState } from "@catan/engine";
import { chooseBotCommand } from "./bot-policy.js";

describe("chooseBotCommand", () => {
  it("returns ROLL_DICE in PRE_ROLL", () => {
    const g = createGameState(2, 99, true, 10);
    const s = { ...g, phase: "PRE_ROLL" as const, activePlayer: 0, dice: null };
    const cmd = chooseBotCommand(s, 0);
    expect(cmd).toEqual({ type: "ROLL_DICE" });
  });

  it("skips offering a new trade when already offered this turn", () => {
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
    g.resources[0] = { wood: 3, brick: 0, sheep: 0, wheat: 0, ore: 0 };

    const free = chooseBotCommand(g, 0, {
      playerCount: 2,
      isBot: [true, false],
      forceResolveOwnTrade: false,
      alreadyOfferedThisTurn: false,
      suppressRollouts: true,
    });
    expect(free?.type).toBe("OFFER_BROADCAST_TRADE");

    const locked = chooseBotCommand(g, 0, {
      playerCount: 2,
      isBot: [true, false],
      forceResolveOwnTrade: false,
      alreadyOfferedThisTurn: true,
      suppressRollouts: true,
    });
    expect(locked?.type).toBe("END_TURN");
  });

  it("setup settlement then road applies", () => {
    let g = createGameState(2, 7, false, 10);
    const ap = g.activePlayer;
    const ctx = {
      playerCount: 2,
      isBot: [true, true] as readonly boolean[],
      forceResolveOwnTrade: false,
      alreadyOfferedThisTurn: false,
      suppressRollouts: true,
    };
    const c1 = chooseBotCommand(g, ap, ctx);
    expect(c1?.type).toBe("PLACE_SETUP_SETTLEMENT");
    const r1 = applyCommand(g, ap, c1!);
    expect(r1.ok).toBe(true);
    g = r1.value.state;
    expect(g.phase).toMatch(/^SETUP_.*_ROAD$/);
    const c2 = chooseBotCommand(g, ap, ctx);
    expect(c2?.type).toBe("PLACE_SETUP_ROAD");
    const r2 = applyCommand(g, ap, c2!);
    expect(r2.ok).toBe(true);
  });

  it("does not build a road when we have only road resources and no LR potential", () => {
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
    /** Just one wood+brick — not enough to also pay for a settlement, no LR tempo. */
    g.resources[0] = { wood: 1, brick: 1, sheep: 0, wheat: 0, ore: 0 };
    const cmd = chooseBotCommand(g, 0, {
      playerCount: 2,
      isBot: [true, false],
      forceResolveOwnTrade: false,
      alreadyOfferedThisTurn: true,
      suppressRollouts: true,
    });
    expect(cmd?.type).not.toBe("BUILD_ROAD");
  });
});
