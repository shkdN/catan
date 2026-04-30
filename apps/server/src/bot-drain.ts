import { applyCommand } from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { BotDifficulty, GameCommand } from "@catan/shared";
import type { Server } from "socket.io";
import { botConfigFor } from "./bot-config.js";
import { chooseBotCommand, chooseBotDiscard } from "./bot-policy.js";
import { chooseBotTradeResponse, needsTradeResponse } from "./bot-trade.js";

export const BOT_INITIAL_DELAY_MS = 1550;
export const BOT_STEP_DELAY_MS = 1200;
export const BOT_TRADE_WAIT_MS = 6500;

export function botPostCommandDelayMs(cmd: GameCommand): number {
  switch (cmd.type) {
    case "ROLL_DICE":
      return 2900;
    case "BUILD_SETTLEMENT":
    case "BUILD_CITY":
    case "BUILD_ROAD":
    case "PLACE_SETUP_SETTLEMENT":
    case "PLACE_SETUP_ROAD":
      return 1750;
    case "BUY_DEV_CARD":
      return 1450;
    case "MOVE_ROBBER":
    case "CHOOSE_STEAL_TARGET":
      return 1450;
    case "PLAY_KNIGHT":
    case "PLAY_DEV_BEFORE_ROLL":
    case "PLAY_MONOPOLY":
    case "PLAY_YEAR_OF_PLENTY":
    case "PLAY_ROAD_BUILDING":
      return 1850;
    case "MARITIME_TRADE":
      return 1200;
    case "OFFER_TRADE":
    case "OFFER_BROADCAST_TRADE":
      return 950;
    case "ACCEPT_TRADE":
    case "REJECT_TRADE":
      return 700;
    case "COMPLETE_TRADE_WITH":
      return 1600;
    case "CANCEL_TRADE":
      return 700;
    case "END_TURN":
      return 1350;
    case "DISCARD":
      return 1200;
    default:
      return BOT_STEP_DELAY_MS;
  }
}

export type RoomDrainPlayer = {
  isBot: boolean;
  /** Difficulty when isBot=true; ignored otherwise. Defaults to "hard". */
  botDifficulty?: BotDifficulty;
};

export type RoomDrainSlice = {
  version: number;
  game: GameState | null;
  players: RoomDrainPlayer[];
  botDrainTimer?: ReturnType<typeof setTimeout> | null;
  botTradeDeadlineMs?: number | null;
  botLastOfferTurnKey?: string | null;
};

function turnKey(g: GameState): string {
  return `${g.turnNumber}:${g.activePlayer}`;
}

export function clearBotDrainSchedule(room: RoomDrainSlice): void {
  if (room.botDrainTimer != null) {
    clearTimeout(room.botDrainTimer);
    room.botDrainTimer = null;
  }
}

function isBotArray(room: RoomDrainSlice): boolean[] {
  return room.players.map((p) => p.isBot);
}

function botDifficultyFor(
  room: RoomDrainSlice,
  playerIndex: number,
): BotDifficulty | undefined {
  return room.players[playerIndex]?.botDifficulty;
}

function pickBotResponder(room: RoomDrainSlice): number | null {
  const g = room.game;
  if (!g) return null;
  const o = g.tradeOffer;
  if (!o) return null;
  if (o.kind === "direct") {
    if (o.to === undefined) return null;
    if (o.to === o.from) return null;
    if (!room.players[o.to]?.isBot) return null;
    return o.to;
  }
  for (let p = 0; p < g.playerCount; p++) {
    if (p === o.from) continue;
    if (!room.players[p]?.isBot) continue;
    if (needsTradeResponse(g, p)) return p;
  }
  return null;
}

function maintainTradeDeadline(room: RoomDrainSlice): void {
  const g = room.game;
  if (!g || !g.tradeOffer) {
    room.botTradeDeadlineMs = null;
    return;
  }
  const o = g.tradeOffer;
  if (!room.players[o.from]?.isBot) {
    room.botTradeDeadlineMs = null;
    return;
  }
  if (room.botTradeDeadlineMs == null) {
    room.botTradeDeadlineMs = Date.now() + BOT_TRADE_WAIT_MS;
  }
}

type StepResult =
  | { applied: true; command: GameCommand }
  | { applied: false; waitUntilMs?: number };

function takeOneBotStep(room: RoomDrainSlice): StepResult {
  if (!room.game || room.game.phase === "ENDED") return { applied: false };
  const g = room.game;

  if (g.phase === "DISCARD") {
    const botIdxs = [...g.discardRequired.keys()]
      .filter((i) => room.players[i]?.isBot)
      .sort((a, b) => a - b);
    if (botIdxs.length === 0) return { applied: false };
    const p = botIdxs[0]!;
    const need = g.discardRequired.get(p);
    if (need === undefined) return { applied: false };
    const config = botConfigFor(botDifficultyFor(room, p));
    const cards = chooseBotDiscard(g, p, need, config);
    const cmd: GameCommand = { type: "DISCARD", cards };
    const r = applyCommand(g, p, cmd);
    if (!r.ok) return { applied: false };
    room.game = r.value.state;
    room.version = room.game.version;
    return { applied: true, command: cmd };
  }

  if (g.phase === "MAIN") {
    const responderPi = pickBotResponder(room);
    if (responderPi != null) {
      const config = botConfigFor(botDifficultyFor(room, responderPi));
      const resp = chooseBotTradeResponse(g, responderPi, config);
      if (resp) {
        const r = applyCommand(g, responderPi, resp);
        if (r.ok) {
          room.game = r.value.state;
          room.version = room.game.version;
          return { applied: true, command: resp };
        }
      }
    }
  }

  const ap = g.activePlayer;
  if (ap < 0 || ap >= room.players.length || !room.players[ap]!.isBot) {
    return { applied: false };
  }

  maintainTradeDeadline(room);
  const deadline = room.botTradeDeadlineMs;
  const forceResolveOwnTrade = deadline != null && Date.now() >= deadline;

  const alreadyOfferedThisTurn = room.botLastOfferTurnKey === turnKey(g);

  const cmd = chooseBotCommand(g, ap, {
    playerCount: g.playerCount,
    isBot: isBotArray(room),
    forceResolveOwnTrade,
    alreadyOfferedThisTurn,
    difficulty: botDifficultyFor(room, ap),
  });

  if (!cmd) {
    if (deadline != null && !forceResolveOwnTrade) {
      return { applied: false, waitUntilMs: deadline };
    }
    return { applied: false };
  }

  const r = applyCommand(g, ap, cmd);
  if (!r.ok) return { applied: false };
  const turnKeyBefore = turnKey(g);
  room.game = r.value.state;
  room.version = room.game.version;
  if (!room.game.tradeOffer) room.botTradeDeadlineMs = null;
  if (cmd.type === "OFFER_TRADE" || cmd.type === "OFFER_BROADCAST_TRADE") {
    room.botLastOfferTurnKey = turnKeyBefore;
  } else if (cmd.type === "END_TURN") {
    room.botLastOfferTurnKey = null;
  }
  return { applied: true, command: cmd };
}

function hasPendingBotWork(room: RoomDrainSlice): boolean {
  if (!room.game || room.game.phase === "ENDED") return false;
  const g = room.game;
  if (g.phase === "DISCARD") {
    return [...g.discardRequired.keys()].some((i) => room.players[i]?.isBot);
  }
  if (pickBotResponder(room) != null) return true;
  const ap = g.activePlayer;
  return ap >= 0 && ap < room.players.length && Boolean(room.players[ap]?.isBot);
}

function scheduleStep<R extends RoomDrainSlice>(
  room: R,
  io: Server,
  emitRoomState: (room: R, io: Server) => void,
  delayMs: number,
): void {
  if (!hasPendingBotWork(room)) return;
  const clamped = Math.max(0, delayMs);
  room.botDrainTimer = setTimeout(() => {
    room.botDrainTimer = null;
    const res = takeOneBotStep(room);
    if (res.applied) {
      room.version = room.game!.version;
      emitRoomState(room, io);
      scheduleStep(room, io, emitRoomState, botPostCommandDelayMs(res.command));
      return;
    }
    if (res.waitUntilMs != null) {
      const wait = Math.max(BOT_STEP_DELAY_MS, res.waitUntilMs - Date.now());
      scheduleStep(room, io, emitRoomState, wait);
    }
  }, clamped);
}

export function drainBotTurns<R extends RoomDrainSlice>(
  room: R,
  io: Server,
  emitRoomState: (room: R, io: Server) => void,
): void {
  clearBotDrainSchedule(room);
  if (!room.game || room.game.phase === "ENDED") return;
  scheduleStep(room, io, emitRoomState, BOT_INITIAL_DELAY_MS);
}
