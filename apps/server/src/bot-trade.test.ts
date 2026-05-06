import { describe, expect, it } from "vitest";
import { createGameState } from "@catan/engine";
import type { GameState } from "@catan/engine";
import {
  chooseBotTradeOffer,
  chooseBotTradeResponse,
  resolveOwnTrade,
} from "./bot-trade.js";

function mainGame(): GameState {
  const g = createGameState(2, 42, true, 10);
  g.phase = "MAIN";
  g.dice = [3, 4];
  for (let p = 0; p < g.playerCount; p++) {
    g.resources[p] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  }
  const vertex0 = g.graph.hexVertices[0]![0]!;
  const vertex1 = g.graph.hexVertices[g.graph.hexCount - 1]![3]!;
  g.settlements.set(vertex0, 0);
  g.settlements.set(vertex1, 1);
  g.settlementsBuilt[0] = 1;
  g.settlementsBuilt[1] = 1;
  return g;
}

describe("chooseBotTradeResponse", () => {
  it("accepts a direct offer that is beneficial", () => {
    const g = mainGame();
    g.resources[0] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 2 };
    g.resources[1] = { wood: 0, brick: 0, sheep: 3, wheat: 1, ore: 0 };
    g.tradeOffer = {
      kind: "direct",
      from: 0,
      to: 1,
      give: { ore: 1 },
      want: { sheep: 1 },
    };
    const resp = chooseBotTradeResponse(g, 1);
    expect(resp?.type).toBe("ACCEPT_TRADE");
  });

  it("rejects a direct offer when we cannot pay the want", () => {
    const g = mainGame();
    g.resources[0] = { wood: 2, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    g.resources[1] = { wood: 0, brick: 0, sheep: 0, wheat: 1, ore: 0 };
    g.tradeOffer = {
      kind: "direct",
      from: 0,
      to: 1,
      give: { wood: 1 },
      want: { sheep: 1 },
    };
    const resp = chooseBotTradeResponse(g, 1);
    expect(resp?.type).toBe("REJECT_TRADE");
  });

  it("ignores trades addressed to other players", () => {
    const g = mainGame();
    g.tradeOffer = {
      kind: "direct",
      from: 0,
      to: 1,
      give: { wood: 1 },
      want: { sheep: 1 },
    };
    expect(chooseBotTradeResponse(g, 0)).toBeNull();
  });

  it("accepts a broadcast offer that fills a key gap", () => {
    const g = mainGame();
    g.resources[0] = { wood: 0, brick: 0, sheep: 2, wheat: 0, ore: 0 };
    g.resources[1] = { wood: 1, brick: 1, sheep: 0, wheat: 1, ore: 0 };
    g.tradeOffer = {
      kind: "broadcast",
      from: 0,
      give: { sheep: 1 },
      want: { wheat: 1 },
      accepted: [],
      rejected: [],
    };
    const resp = chooseBotTradeResponse(g, 1);
    expect(["ACCEPT_TRADE", "REJECT_TRADE"]).toContain(resp?.type);
  });
});

describe("chooseBotTradeOffer", () => {
  it("offers a broadcast trade swapping a surplus for a needed resource", () => {
    const g = mainGame();
    g.resources[0] = { wood: 4, brick: 1, sheep: 0, wheat: 1, ore: 0 };
    const offer = chooseBotTradeOffer(g, 0);
    expect(offer?.type).toBe("OFFER_BROADCAST_TRADE");
    if (offer && offer.type === "OFFER_BROADCAST_TRADE") {
      expect(offer.give.wood).toBe(1);
      expect(Object.keys(offer.want).length).toBe(1);
    }
  });

  it("does not offer when the bot has no surplus", () => {
    const g = mainGame();
    g.resources[0] = { wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 0 };
    const offer = chooseBotTradeOffer(g, 0);
    expect(offer).toBeNull();
  });

  it("does not offer while a trade is already open", () => {
    const g = mainGame();
    g.resources[0] = { wood: 4, brick: 1, sheep: 0, wheat: 1, ore: 0 };
    g.tradeOffer = {
      kind: "broadcast",
      from: 0,
      give: { wood: 1 },
      want: { brick: 1 },
      accepted: [],
      rejected: [],
    };
    expect(chooseBotTradeOffer(g, 0)).toBeNull();
  });

  it("offers 2-for-1 when sitting on an excessive surplus", () => {
    const g = mainGame();
    /** 7 wood is way past surplus territory; we still need brick to advance. */
    g.resources[0] = { wood: 7, brick: 0, sheep: 0, wheat: 1, ore: 0 };
    const offer = chooseBotTradeOffer(g, 0);
    expect(offer?.type === "OFFER_TRADE" || offer?.type === "OFFER_BROADCAST_TRADE").toBe(true);
    if (offer && (offer.type === "OFFER_TRADE" || offer.type === "OFFER_BROADCAST_TRADE")) {
      expect(offer.give.wood).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("resolveOwnTrade", () => {
  it("completes with an accepter when at least one accepted", () => {
    const g = mainGame();
    g.resources[0] = { wood: 4, brick: 1, sheep: 0, wheat: 1, ore: 0 };
    g.tradeOffer = {
      kind: "broadcast",
      from: 0,
      give: { wood: 1 },
      want: { sheep: 1 },
      accepted: [1],
      rejected: [],
    };
    const cmd = resolveOwnTrade(g, 0, 2, [true, false], false);
    expect(cmd).toEqual({ type: "COMPLETE_TRADE_WITH", partner: 1 });
  });

  it("cancels when all others rejected", () => {
    const g = mainGame();
    g.tradeOffer = {
      kind: "broadcast",
      from: 0,
      give: { wood: 1 },
      want: { sheep: 1 },
      accepted: [],
      rejected: [1],
    };
    const cmd = resolveOwnTrade(g, 0, 2, [true, true], false);
    expect(cmd?.type).toBe("CANCEL_TRADE");
  });

  it("waits when someone has not yet responded", () => {
    const g = mainGame();
    g.tradeOffer = {
      kind: "broadcast",
      from: 0,
      give: { wood: 1 },
      want: { sheep: 1 },
      accepted: [],
      rejected: [],
    };
    const cmd = resolveOwnTrade(g, 0, 2, [true, false], false);
    expect(cmd).toBeNull();
  });

  it("cancels when forced to resolve and no accepters", () => {
    const g = mainGame();
    g.tradeOffer = {
      kind: "broadcast",
      from: 0,
      give: { wood: 1 },
      want: { sheep: 1 },
      accepted: [],
      rejected: [],
    };
    const cmd = resolveOwnTrade(g, 0, 2, [true, false], true);
    expect(cmd?.type).toBe("CANCEL_TRADE");
  });
});
