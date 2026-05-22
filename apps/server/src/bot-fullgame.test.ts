import { describe, expect, it } from "vitest";
import { applyCommand, applyFogMask, createGameState } from "@catan/engine";
import type { GameCommand, GameState } from "@catan/engine";
import { botConfigFor } from "./bot-config.js";
import { chooseBotCommand, chooseBotDiscard } from "./bot-policy.js";

/**
 * Drive a full bot-vs-bot game to completion using the pure heuristic
 * (no MCTS — `suppressRollouts: true`). This stays a fast regression
 * canary for the heuristic path; MCTS-vs-MCTS games are exercised in
 * `bot-mcts.test.ts` with smaller per-decision budgets.
 */
function pickCommand(
  game: GameState,
  pi: number,
  alreadyOffered: boolean,
): GameCommand | null {
  if (game.phase === "DISCARD") {
    const need = game.discardRequired.get(pi);
    if (need == null) return null;
    const cards = chooseBotDiscard(game, pi, need, botConfigFor("hard"));
    return { type: "DISCARD", cards };
  }
  return chooseBotCommand(game, pi, {
    playerCount: game.playerCount,
    isBot: new Array(game.playerCount).fill(true),
    forceResolveOwnTrade: true,
    alreadyOfferedThisTurn: alreadyOffered,
    difficulty: "hard",
    suppressRollouts: true,
    suppressTradeOffers: false,
  });
}

function nextActor(game: GameState): number | null {
  if (game.phase === "DISCARD") {
    const it = game.discardRequired.keys().next();
    if (it.done) return null;
    return it.value;
  }
  if (game.phase === "ENDED") return null;
  return game.activePlayer;
}

/** Drive a bot-vs-bot game to its end (or a stall) and return the final state. */
function runBotGame(initial: GameState, maxSteps: number, fog: boolean): GameState {
  let g = initial;
  let lastTurnKey = "";
  let alreadyOffered = false;
  let stallStreak = 0;
  for (let step = 0; step < maxSteps; step++) {
    if (g.phase === "ENDED") break;
    const actor = nextActor(g);
    if (actor == null) break;
    const turnKey = `${g.turnNumber}:${g.activePlayer}`;
    if (turnKey !== lastTurnKey) {
      lastTurnKey = turnKey;
      alreadyOffered = false;
    }
    const cmd = pickCommand(fog ? applyFogMask(g, actor) : g, actor, alreadyOffered);
    if (!cmd) {
      stallStreak++;
      if (stallStreak > 4) break;
      continue;
    }
    if (cmd.type === "OFFER_TRADE" || cmd.type === "OFFER_BROADCAST_TRADE") {
      alreadyOffered = true;
    }
    const r = applyCommand(g, actor, cmd);
    if (!r.ok) {
      throw new Error(
        `Bot returned illegal command at step ${step}: ${r.error} (cmd=${JSON.stringify(cmd)}, phase=${g.phase})`,
      );
    }
    g = r.value.state;
    stallStreak = 0;
  }
  return g;
}

describe("bot full-game simulation", () => {
  it.each([1, 2, 3, 7, 11, 19, 42])(
    "completes a 2-bot game with a winner (seed=%d)",
    (seed) => {
      let g = createGameState(2, seed, true, 10);
      const maxSteps = 6000;
      let lastTurnKey = "";
      let alreadyOffered = false;
      let stallStreak = 0;
      let turnNumber = 0;

      for (let step = 0; step < maxSteps; step++) {
        if (g.phase === "ENDED") break;
        const actor = nextActor(g);
        if (actor == null) break;
        const turnKey = `${g.turnNumber}:${g.activePlayer}`;
        if (turnKey !== lastTurnKey) {
          lastTurnKey = turnKey;
          alreadyOffered = false;
          turnNumber = g.turnNumber;
        }
        const cmd = pickCommand(g, actor, alreadyOffered);
        if (!cmd) {
          stallStreak++;
          if (stallStreak > 4) break;
          continue;
        }
        if (
          cmd.type === "OFFER_TRADE" ||
          cmd.type === "OFFER_BROADCAST_TRADE"
        ) {
          alreadyOffered = true;
        }
        const r = applyCommand(g, actor, cmd);
        if (!r.ok) {
          throw new Error(
            `Bot returned illegal command at step ${step}: ${r.error} (cmd=${JSON.stringify(cmd)}, phase=${g.phase})`,
          );
        }
        g = r.value.state;
        stallStreak = 0;
        if (turnNumber > 400) break;
      }

      expect(g.phase).toBe("ENDED");
      expect(g.winner).not.toBeNull();
    },
    /** Each game runs ~hundreds of moves; allow plenty of time. */
    30_000,
  );

  it("4-bot game progresses past the setup phase and produces a winner", () => {
    let g = createGameState(4, 31, true, 10);
    const maxSteps = 12000;
    let lastTurnKey = "";
    let alreadyOffered = false;
    let stallStreak = 0;

    for (let step = 0; step < maxSteps; step++) {
      if (g.phase === "ENDED") break;
      const actor = nextActor(g);
      if (actor == null) break;
      const turnKey = `${g.turnNumber}:${g.activePlayer}`;
      if (turnKey !== lastTurnKey) {
        lastTurnKey = turnKey;
        alreadyOffered = false;
      }
      const cmd = pickCommand(g, actor, alreadyOffered);
      if (!cmd) {
        stallStreak++;
        if (stallStreak > 4) break;
        continue;
      }
      if (
        cmd.type === "OFFER_TRADE" ||
        cmd.type === "OFFER_BROADCAST_TRADE"
      ) {
        alreadyOffered = true;
      }
      const r = applyCommand(g, actor, cmd);
      if (!r.ok) {
        throw new Error(
          `Bot returned illegal command at step ${step}: ${r.error} (cmd=${JSON.stringify(cmd)}, phase=${g.phase})`,
        );
      }
      g = r.value.state;
      stallStreak = 0;
    }

    expect(g.phase).toBe("ENDED");
    expect(g.winner).not.toBeNull();
  }, 60_000);

  it("bots expand and uncover the board in a Fog of War game", () => {
    let g = createGameState(4, 5, false, 10, "fog-of-war");
    const startRevealed = g.revealedHexes.length;
    const maxSteps = 16000;
    let lastTurnKey = "";
    let alreadyOffered = false;
    let stallStreak = 0;

    for (let step = 0; step < maxSteps; step++) {
      if (g.phase === "ENDED") break;
      const actor = nextActor(g);
      if (actor == null) break;
      const turnKey = `${g.turnNumber}:${g.activePlayer}`;
      if (turnKey !== lastTurnKey) {
        lastTurnKey = turnKey;
        alreadyOffered = false;
      }
      /** Bots decide from the fog-masked board, exactly as the server does. */
      const cmd = pickCommand(applyFogMask(g, actor), actor, alreadyOffered);
      if (!cmd) {
        stallStreak++;
        if (stallStreak > 4) break;
        continue;
      }
      if (cmd.type === "OFFER_TRADE" || cmd.type === "OFFER_BROADCAST_TRADE") {
        alreadyOffered = true;
      }
      const r = applyCommand(g, actor, cmd);
      if (!r.ok) {
        throw new Error(
          `Bot returned illegal command at step ${step}: ${r.error} (cmd=${JSON.stringify(cmd)}, phase=${g.phase})`,
        );
      }
      g = r.value.state;
      stallStreak = 0;
    }

    /** The game must finish — fog-blind bots stall out in the centre instead. */
    expect(g.phase).toBe("ENDED");
    expect(g.winner).not.toBeNull();
    /** And the bots must have pushed into the fog, not huddled where they started. */
    expect(g.revealedHexes.length).toBeGreaterThan(startRevealed + 5);
  }, 90_000);

  it.each(["random", "themed", "fixed"] as const)(
    "completes a 4-bot game on the Israel map (terrain=%s)",
    (mode) => {
      const g0 = createGameState(4, 17, false, 10, "base", "shared", "rim", "israel", mode);
      expect(g0.graph.hexCount).toBe(40);
      const g = runBotGame(g0, 20000, false);
      expect(g.phase).toBe("ENDED");
      expect(g.winner).not.toBeNull();
    },
    120_000,
  );

  it("completes a Fog of War game on the Israel map and uncovers the board", () => {
    const g0 = createGameState(4, 8, false, 10, "fog-of-war", "shared", "rim", "israel", "themed");
    const startRevealed = g0.revealedHexes.length;
    const g = runBotGame(g0, 22000, true);
    expect(g.phase).toBe("ENDED");
    expect(g.winner).not.toBeNull();
    expect(g.revealedHexes.length).toBeGreaterThan(startRevealed + 5);
  }, 150_000);

  it("completes a 6-bot game on the Israel map", () => {
    const g0 = createGameState(6, 23, false, 10, "base", "shared", "rim", "israel", "themed");
    expect(g0.playerCount).toBe(6);
    expect(g0.resources.length).toBe(6);
    const g = runBotGame(g0, 40000, false);
    expect(g.phase).toBe("ENDED");
    expect(g.winner).not.toBeNull();
  }, 180_000);
});
