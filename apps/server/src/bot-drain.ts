import { applyCommand, applyFogMask } from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { ActionHint, BotDifficulty, GameCommand } from "@catan/shared";
import type { Server } from "socket.io";
import { aiBotConfigured, chooseBotCommandAi } from "./bot-ai.js";
import { botConfigFor } from "./bot-config.js";
import { chooseBotCommand, chooseBotDiscard } from "./bot-policy.js";
import { chooseBotTradeResponse, needsTradeResponse } from "./bot-trade.js";

export const BOT_INITIAL_DELAY_MS = 1550;
export const BOT_STEP_DELAY_MS = 1200;
export const BOT_TRADE_WAIT_MS = 15000;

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
  /** AbortController for any in-flight async bot step (e.g. an AI HTTP call). */
  botStepAborter?: AbortController | null;
  /** Updated when a bot command applies; mirrors `Room.lastAction`. */
  lastAction?: ActionHint | null;
};

export type ChatLogEntry = {
  playerIndex: number;
  playerName: string;
  text: string;
  at: number;
};

export type DrainOptions = {
  /** Player display names, indexed by playerIndex. Used to label AI prompts. */
  playerNames?: ReadonlyArray<string>;
  /** Called to broadcast a CHAT_MESSAGE on behalf of a bot (AI flavor chat). */
  emitChat?: (playerIndex: number, text: string) => void;
  /** Snapshot of recent chat (oldest first). Surfaced to AI bots so they can address banter. */
  recentChat?: () => ReadonlyArray<ChatLogEntry>;
};

function turnKey(g: GameState): string {
  return `${g.turnNumber}:${g.activePlayer}`;
}

export function clearBotDrainSchedule(room: RoomDrainSlice): void {
  if (room.botDrainTimer != null) {
    clearTimeout(room.botDrainTimer);
    room.botDrainTimer = null;
  }
  if (room.botStepAborter) {
    room.botStepAborter.abort();
    room.botStepAborter = null;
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

function isOwnBroadcastFullyRejected(room: RoomDrainSlice): boolean {
  const g = room.game;
  if (!g) return false;
  const o = g.tradeOffer;
  if (!o || o.kind !== "broadcast") return false;
  if (!room.players[o.from]?.isBot) return false;
  if ((o.accepted ?? []).length > 0) return false;
  return (o.rejected ?? []).length >= g.playerCount - 1;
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
  | {
      applied: true;
      command: GameCommand;
      /** Optional flavor chat the bot wants broadcast after the move applies. */
      chat?: { playerIndex: number; text: string };
    }
  | { applied: false; waitUntilMs?: number };

/**
 * Apply `cmd` for `playerIndex` against the room's current game and update
 * derived drain state (trade deadline, last offer turn-key). Returns the
 * StepResult the caller should propagate. If `room.game` has shifted since
 * the command was chosen (e.g. an awaited AI call resolved after a user
 * command was applied), the apply is skipped.
 */
function applyAndUpdate(
  room: RoomDrainSlice,
  capturedGame: GameState,
  playerIndex: number,
  cmd: GameCommand,
  chat?: string,
): StepResult {
  if (room.game !== capturedGame) return { applied: false };
  const r = applyCommand(capturedGame, playerIndex, cmd);
  if (!r.ok) return { applied: false };
  const turnKeyBefore = turnKey(capturedGame);
  room.game = r.value.state;
  room.version = room.game.version;
  room.lastAction = r.value.lastAction ?? null;
  if (!room.game.tradeOffer) room.botTradeDeadlineMs = null;
  if (cmd.type === "OFFER_TRADE" || cmd.type === "OFFER_BROADCAST_TRADE") {
    room.botLastOfferTurnKey = turnKeyBefore;
  } else if (cmd.type === "END_TURN") {
    room.botLastOfferTurnKey = null;
  }
  return {
    applied: true,
    command: cmd,
    chat: chat ? { playerIndex, text: chat } : undefined,
  };
}

/**
 * If this bot is configured for AI play and the AI endpoint is reachable,
 * try to get a move from the LLM. Returns null on any failure (no env, abort,
 * malformed response, illegal command), so the caller can fall back to the
 * heuristic bot.
 */
async function tryAiPick(
  game: GameState,
  playerIndex: number,
  difficulty: BotDifficulty | undefined,
  playerNames: ReadonlyArray<string>,
  recentChat: ReadonlyArray<ChatLogEntry>,
  signal: AbortSignal,
): Promise<{ cmd: GameCommand; chat?: string } | null> {
  if (difficulty !== "ai" && difficulty !== "conversational") return null;
  if (!aiBotConfigured()) return null;
  return chooseBotCommandAi(
    game,
    playerIndex,
    playerNames,
    recentChat,
    signal,
    difficulty === "conversational",
  );
}

async function takeOneBotStep(
  room: RoomDrainSlice,
  opts: DrainOptions,
  signal: AbortSignal,
): Promise<StepResult> {
  if (!room.game || room.game.phase === "ENDED") return { applied: false };
  const g = room.game;
  // Fog-of-war: a bot decides from the masked board a human in its seat would
  // see — for personal fog that is the seat's own private map. A no-op for
  // base-mode games. Commands still apply to the real `g`.
  const viewFor = (seat: number): GameState => applyFogMask(g, seat);
  const playerNames = opts.playerNames ?? room.players.map((_, i) => `Player ${i}`);
  const recentChat = opts.recentChat ? opts.recentChat() : [];

  // 1. DISCARD phase — any bot owing cards picks them.
  if (g.phase === "DISCARD") {
    const botIdxs = [...g.discardRequired.keys()]
      .filter((i) => room.players[i]?.isBot)
      .sort((a, b) => a - b);
    if (botIdxs.length === 0) return { applied: false };
    const p = botIdxs[0]!;
    const need = g.discardRequired.get(p);
    if (need === undefined) return { applied: false };
    const diff = botDifficultyFor(room, p);
    const view = viewFor(p);

    const ai = await tryAiPick(view, p, diff, playerNames, recentChat, signal);
    if (ai && !signal.aborted) {
      const out = applyAndUpdate(room, g, p, ai.cmd, ai.chat);
      if (out.applied) return out;
    }

    if (signal.aborted) return { applied: false };
    const config = botConfigFor(diff);
    const cards = chooseBotDiscard(view, p, need, config);
    return applyAndUpdate(room, g, p, { type: "DISCARD", cards });
  }

  // 2. MAIN-phase trade response from a non-active bot.
  if (g.phase === "MAIN") {
    const responderPi = pickBotResponder(room);
    if (responderPi != null) {
      const diff = botDifficultyFor(room, responderPi);
      const view = viewFor(responderPi);

      const ai = await tryAiPick(view, responderPi, diff, playerNames, recentChat, signal);
      if (ai && !signal.aborted) {
        const out = applyAndUpdate(room, g, responderPi, ai.cmd, ai.chat);
        if (out.applied) return out;
      }

      if (signal.aborted) return { applied: false };
      const config = botConfigFor(diff);
      const resp = chooseBotTradeResponse(view, responderPi, config);
      if (resp) {
        const out = applyAndUpdate(room, g, responderPi, resp);
        if (out.applied) return out;
      }
    }
  }

  // 3. Active player bot turn.
  const ap = g.activePlayer;
  if (ap < 0 || ap >= room.players.length || !room.players[ap]!.isBot) {
    return { applied: false };
  }

  const diff = botDifficultyFor(room, ap);
  const view = viewFor(ap);

  const ai = await tryAiPick(view, ap, diff, playerNames, recentChat, signal);
  if (ai && !signal.aborted) {
    const out = applyAndUpdate(room, g, ap, ai.cmd, ai.chat);
    if (out.applied) return out;
  }

  if (signal.aborted) return { applied: false };

  maintainTradeDeadline(room);
  const deadline = room.botTradeDeadlineMs;
  const forceResolveOwnTrade =
    (deadline != null && Date.now() >= deadline) || isOwnBroadcastFullyRejected(room);
  const alreadyOfferedThisTurn = room.botLastOfferTurnKey === turnKey(g);

  const cmd = chooseBotCommand(view, ap, {
    playerCount: g.playerCount,
    isBot: isBotArray(room),
    forceResolveOwnTrade,
    alreadyOfferedThisTurn,
    difficulty: diff,
  });

  if (!cmd) {
    if (deadline != null && !forceResolveOwnTrade) {
      return { applied: false, waitUntilMs: deadline };
    }
    return { applied: false };
  }

  return applyAndUpdate(room, g, ap, cmd);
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
  opts: DrainOptions,
): void {
  if (!hasPendingBotWork(room)) return;
  const clamped = Math.max(0, delayMs);
  room.botDrainTimer = setTimeout(() => {
    room.botDrainTimer = null;
    void runStepCycle(room, io, emitRoomState, opts);
  }, clamped);
}

async function runStepCycle<R extends RoomDrainSlice>(
  room: R,
  io: Server,
  emitRoomState: (room: R, io: Server) => void,
  opts: DrainOptions,
): Promise<void> {
  const aborter = new AbortController();
  room.botStepAborter = aborter;
  let res: StepResult;
  try {
    res = await takeOneBotStep(room, opts, aborter.signal);
  } finally {
    if (room.botStepAborter === aborter) room.botStepAborter = null;
  }

  if (aborter.signal.aborted) return;

  if (res.applied) {
    room.version = room.game!.version;
    emitRoomState(room, io);
    if (res.chat && opts.emitChat) {
      try {
        opts.emitChat(res.chat.playerIndex, res.chat.text);
      } catch (e) {
        console.warn("[bot-drain] emitChat failed:", (e as Error).message);
      }
    }
    scheduleStep(room, io, emitRoomState, botPostCommandDelayMs(res.command), opts);
    return;
  }
  if (res.waitUntilMs != null) {
    const wait = Math.max(BOT_STEP_DELAY_MS, res.waitUntilMs - Date.now());
    scheduleStep(room, io, emitRoomState, wait, opts);
  }
}

export function drainBotTurns<R extends RoomDrainSlice>(
  room: R,
  io: Server,
  emitRoomState: (room: R, io: Server) => void,
  opts?: DrainOptions,
): void {
  clearBotDrainSchedule(room);
  if (!room.game || room.game.phase === "ENDED") return;
  scheduleStep(room, io, emitRoomState, BOT_INITIAL_DELAY_MS, opts ?? {});
}
