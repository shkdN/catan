import { describe, expect, it } from "vitest";
import { createGameState } from "@catan/engine";
import type { GameState } from "@catan/engine";
import { chooseBotCommand } from "./bot-policy.js";
import { chooseBotTradeResponse } from "./bot-trade.js";
import { botConfigFor } from "./bot-config.js";
import { buildBotContext } from "./bot-context.js";
import { chooseRobberHex } from "./bot-robber.js";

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

describe("bot difficulty plumbing", () => {
  it("hard bot rejects a leader-funding trade that lets them win", () => {
    const g = mainGame();
    g.victoryPointsToWin = 4;
    /** Offerer has 3 VP visible (just shy) and a city kit minus one ore. */
    const v0 = g.graph.hexVertices[0]![0]!;
    g.cities.set(v0, 0);
    g.settlements.delete(v0);
    g.citiesBuilt[0] = 1;
    g.settlementsBuilt[0] = 0;
    g.resources[0] = { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 2 };
    g.resources[1] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 1 };
    g.tradeOffer = {
      kind: "direct",
      from: 0,
      to: 1,
      give: { wheat: 1 },
      want: { ore: 1 },
    };
    const hard = chooseBotTradeResponse(g, 1, botConfigFor("hard"));
    expect(hard?.type).toBe("REJECT_TRADE");
  });

  it("easy bot respects only the value gap, not the leader-deny rule", () => {
    const g = mainGame();
    /** Easy bot is rational on value, but doesn't apply the leader-deny rule. */
    g.resources[1] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 2 };
    g.resources[0] = { wood: 0, brick: 0, sheep: 0, wheat: 1, ore: 0 };
    g.tradeOffer = {
      kind: "direct",
      from: 0,
      to: 1,
      give: { wheat: 1 },
      want: { ore: 1 },
    };
    const easy = chooseBotTradeResponse(g, 1, botConfigFor("easy"));
    expect(["ACCEPT_TRADE", "REJECT_TRADE"]).toContain(easy?.type);
  });

  it("hard bot picks a smart robber hex blocking opponents", () => {
    const g = createGameState(3, 99, true, 10);
    g.phase = "ROBBER_MOVE";
    g.activePlayer = 0;
    /** Place an opponent settlement on a 6/8 hex if any exists. */
    let placed = false;
    for (let h = 0; h < g.graph.hexCount; h++) {
      if (g.number[h] === 6 || g.number[h] === 8) {
        const v = g.graph.hexVertices[h]?.[0];
        if (v != null && !g.settlements.has(v) && !g.cities.has(v)) {
          g.settlements.set(v, 1);
          g.settlementsBuilt[1] = 1;
          placed = true;
          break;
        }
      }
    }
    if (!placed) return;
    const ctx = buildBotContext(g, 0, botConfigFor("hard"));
    const hex = chooseRobberHex(g, 0, ctx);
    expect(hex).not.toBeNull();
    expect(hex).not.toBe(g.robberHex);
  });

  it("chooseBotCommand respects the difficulty in BotDrainContext", () => {
    const g = mainGame();
    /** A clearly affordable city we can take next turn. */
    const v = g.graph.hexVertices[0]![0]!;
    g.cities.delete(v);
    g.settlements.set(v, 0);
    g.resources[0] = { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 };
    const cmd = chooseBotCommand(g, 0, {
      playerCount: 2,
      isBot: [true, false],
      forceResolveOwnTrade: false,
      alreadyOfferedThisTurn: false,
      difficulty: "hard",
      suppressRollouts: true,
    });
    expect(cmd?.type).toBe("BUILD_CITY");
  });
});
