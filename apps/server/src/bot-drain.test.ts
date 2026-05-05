import { describe, expect, it, vi } from "vitest";
import { applyCommand, createGameState } from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { Server } from "socket.io";
import {
  BOT_INITIAL_DELAY_MS,
  BOT_TRADE_WAIT_MS,
  clearBotDrainSchedule,
  drainBotTurns,
} from "./bot-drain.js";

describe("drainBotTurns", () => {
  it("schedules the first bot step after an initial delay, then advances", async () => {
    vi.useFakeTimers();
    const game = createGameState(2, 11, true, 10);
    const ap = game.activePlayer;
    const players = [{ isBot: ap === 0 }, { isBot: ap === 1 }];
    const room = {
      game,
      players,
      version: game.version,
      botDrainTimer: null as ReturnType<typeof setTimeout> | null,
    };
    let emits = 0;
    const io = {} as Server;
    drainBotTurns(room, io, () => {
      emits++;
    });
    expect(emits).toBe(0);
    await vi.advanceTimersByTimeAsync(BOT_INITIAL_DELAY_MS);
    expect(emits).toBeGreaterThanOrEqual(1);
    expect(room.game?.settlements.size ?? 0).toBeGreaterThanOrEqual(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(emits).toBeGreaterThanOrEqual(2);
    expect((room.game?.roads.size ?? 0) >= 1).toBe(true);
    expect(room.game?.activePlayer).not.toBe(ap);
    clearBotDrainSchedule(room);
    vi.useRealTimers();
  });

  it("makes a non-active bot respond to a direct trade offer", async () => {
    vi.useFakeTimers();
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
    g.resources[0] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 2 };
    g.resources[1] = { wood: 0, brick: 0, sheep: 3, wheat: 0, ore: 0 };
    g.tradeOffer = {
      kind: "direct",
      from: 0,
      to: 1,
      give: { ore: 1 },
      want: { sheep: 1 },
    };

    const room = {
      game: g,
      version: g.version,
      players: [{ isBot: false }, { isBot: true }],
      botDrainTimer: null as ReturnType<typeof setTimeout> | null,
      botTradeDeadlineMs: null as number | null,
    };
    let lastGame: GameState | null = null;
    const io = {} as Server;
    drainBotTurns(room, io, (r) => {
      lastGame = r.game;
    });
    await vi.advanceTimersByTimeAsync(BOT_INITIAL_DELAY_MS + 1);
    expect(lastGame).not.toBeNull();
    expect(lastGame!.tradeOffer).toBeNull();
    expect(lastGame!.resources[1]!.ore).toBe(1);
    expect(lastGame!.resources[1]!.sheep).toBe(2);
    clearBotDrainSchedule(room);
    vi.useRealTimers();
  });

  it("cancels its own broadcast trade when humans never respond", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(0));
    const g = createGameState(2, 42, true, 10);
    g.phase = "MAIN";
    g.dice = [3, 4];
    g.activePlayer = 0;
    for (let p = 0; p < g.playerCount; p++) {
      g.resources[p] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    }
    const v0 = g.graph.hexVertices[0]![0]!;
    g.settlements.set(v0, 0);
    g.settlementsBuilt[0] = 1;
    g.resources[0] = { wood: 5, brick: 0, sheep: 0, wheat: 0, ore: 2 };
    g.tradeOffer = {
      kind: "broadcast",
      from: 0,
      give: { wood: 1 },
      want: { brick: 1 },
      accepted: [],
      rejected: [],
    };

    const room = {
      game: g,
      version: g.version,
      players: [{ isBot: true }, { isBot: false }],
      botDrainTimer: null as ReturnType<typeof setTimeout> | null,
      botTradeDeadlineMs: null as number | null,
    };
    let lastGame: GameState | null = null;
    const io = {} as Server;
    drainBotTurns(room, io, (r) => {
      lastGame = r.game;
    });
    await vi.advanceTimersByTimeAsync(BOT_INITIAL_DELAY_MS + BOT_TRADE_WAIT_MS + 500);
    expect(lastGame).not.toBeNull();
    expect(lastGame!.tradeOffer).toBeNull();
    clearBotDrainSchedule(room);
    vi.useRealTimers();
  });

it("responds appropriately to a broadcast offer and lets active human keep control", async () => {
    vi.useFakeTimers();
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
    g.resources[0] = { wood: 5, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    g.resources[1] = { wood: 0, brick: 3, sheep: 0, wheat: 0, ore: 0 };
    g.tradeOffer = {
      kind: "broadcast",
      from: 0,
      give: { wood: 1 },
      want: { brick: 1 },
      accepted: [],
      rejected: [],
    };

    const room = {
      game: g,
      version: g.version,
      players: [{ isBot: false }, { isBot: true }],
      botDrainTimer: null as ReturnType<typeof setTimeout> | null,
      botTradeDeadlineMs: null as number | null,
    };
    let lastGame: GameState | null = null;
    const io = {} as Server;
    drainBotTurns(room, io, (r) => {
      lastGame = r.game;
    });
    await vi.advanceTimersByTimeAsync(BOT_INITIAL_DELAY_MS + 1);
    expect(lastGame).not.toBeNull();
    const o = lastGame!.tradeOffer!;
    expect(o.from).toBe(0);
    expect([...(o.accepted ?? []), ...(o.rejected ?? [])]).toContain(1);
    expect(lastGame!.activePlayer).toBe(0);
    void applyCommand;
    clearBotDrainSchedule(room);
    vi.useRealTimers();
  });
});
