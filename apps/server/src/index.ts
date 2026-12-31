import "./load-env.js";
import {
  autoDiscardSelection,
  createGameState,
  applyCommand,
  applyFogMask,
  computePlayerDevCounts,
  computePlayerHandSizes,
  gameStateToJson,
  maskGameStateForViewer,
  pickAutoRobberHex,
  pickAutoStealVictim,
} from "@catan/engine";
import type { ApplyResult, GameState } from "@catan/engine";
import { aiBotConfigured } from "./bot-ai.js";
import { clearBotDrainSchedule, drainBotTurns } from "./bot-drain.js";
import { createPersistence, type PersistedRoom } from "./persistence.js";
import { generateRandomName } from "./random-name.js";
import {
  BOT_DIFFICULTIES,
  FOG_COVERAGES,
  FOG_VISIBILITIES,
  GAME_MODES,
  isFogMode,
  MAP_MAX_PLAYERS,
  MAP_VARIANTS,
  PLAYER_COLOR_SLOTS,
  RESOURCES,
  resolveFogMode,
  TERRAIN_MODES,
  type ActionHint,
  type BotDifficulty,
  type DevCardKind,
  type FogCoverage,
  type FogVisibility,
  type GameCommand,
  type GameMode,
  type MapVariant,
  type PlayerColorIndex,
  type PlayerCount,
  type PublicRoomSummary,
  type TerrainMode,
  type WireClientMessage,
  type WireServerMessage,
} from "@catan/shared";
import cors from "cors";
import express from "express";
import { createServer } from "http";
import { randomBytes } from "crypto";
import path from "path";
import { Server } from "socket.io";

const PORT = Number(process.env.PORT) || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const staticRootEnv = process.env.STATIC_ROOT?.trim();
/** When serving the built SPA, reflect the browser Origin so any host/port mapping works. */
const corsOrigin: string | boolean = staticRootEnv ? true : CLIENT_ORIGIN;
/** Dev cheats work only when running from source (`pnpm dev`), never from a build. */
const DEV_MODE = import.meta.url.endsWith(".ts") && process.env.NODE_ENV !== "production";

type Player = {
  secret: string;
  name: string;
  socketIds: Set<string>;
  colorIndex: PlayerColorIndex;
  isBot: boolean;
  /** Bot difficulty when isBot=true; undefined for humans. */
  botDifficulty?: BotDifficulty;
};

function isValidBotDifficulty(value: unknown): value is BotDifficulty {
  return typeof value === "string" && (BOT_DIFFICULTIES as string[]).includes(value);
}

type Room = {
  code: string;
  hostSecret: string;
  players: Player[];
  game: GameState | null;
  version: number;
  isPublic: boolean;
  /** Host lobby setting; caps joins and must match START_GAME playerCount. */
  expectedPlayerCount: PlayerCount;
  /** Host lobby setting; must match START_GAME victoryPointsToWin (sanitized). */
  victoryPointsToWin: number;
  /** Host lobby setting; must match START_GAME gameMode. */
  gameMode: GameMode;
  /** Host lobby setting; must match START_GAME mapVariant. */
  mapVariant: MapVariant;
  /** Host lobby setting; must match START_GAME terrainMode (Israel map only). */
  terrainMode: TerrainMode;
  /** Host lobby setting; must match START_GAME fogCoverage. */
  fogCoverage: FogCoverage;
  /** Host lobby setting; must match START_GAME fogVisibility. */
  fogVisibility: FogVisibility;
  /** Host lobby toggle for "Crazy numbers" (board reshuffles every N turns). */
  crazyNumbers: boolean;
  /** Turns between Crazy-numbers reshuffles. 0 means "off" (used when crazyNumbers is false). */
  crazyNumbersEvery: number;
  rollPhaseSecondsPerTurn: number | null;
  mainPhaseSecondsPerTurn: number | null;
  rollTimerDeadlineMs: number | null;
  rollTimerPausedLeftMs: number | null;
  rollTimerAnchorKey: string | null;
  rollTimerHandle: ReturnType<typeof setTimeout> | null;
  mainTimerDeadlineMs: number | null;
  mainTimerPausedLeftMs: number | null;
  mainTimerAnchorKey: string | null;
  mainTimerHandle: ReturnType<typeof setTimeout> | null;
  discardPhaseSecondsPerTurn: number | null;
  discardTimerDeadlineMs: number | null;
  discardTimerPausedLeftMs: number | null;
  discardTimerAnchorKey: string | null;
  discardTimerHandle: ReturnType<typeof setTimeout> | null;
  botDrainTimer: ReturnType<typeof setTimeout> | null;
  botTradeDeadlineMs: number | null;
  botLastOfferTurnKey: string | null;
  /** Wall-clock ms the current game was created. Survives client refresh; reset when a new game is started. */
  matchStartedAtMs: number | null;
  /** Wall-clock ms captured the first time we observed the game entering ENDED. Frozen after that. */
  matchEndedAtMs: number | null;
  /** Recent chat (capped). In-memory only; reset on server restart. Surfaced to AI bots so they can address banter. */
  chatLog: { playerIndex: number; playerName: string; text: string; at: number }[];
  /**
   * Privacy-aware hint describing the most recent command's outcome. Sticky
   * until the next command produces a new hint, so reconnecting clients still
   * see the right animation/log. Transient — never persisted.
   */
  lastAction: ActionHint | null;
  /**
   * Socket IDs of connected spectators (read-only viewers). Transient — never
   * persisted; rebuilt as sockets join via SPECTATE_ROOM. Each spectator
   * receives the unmasked game state and unredacted lastAction.
   */
  spectators: Set<string>;
};

/**
 * Apply an engine result to the room: advance game/version and capture the
 * lastAction hint. Returns the engine state for convenience.
 */
function applyEngineResult(room: Room, result: ApplyResult): GameState {
  room.game = result.state;
  room.version = result.state.version;
  room.lastAction = result.lastAction ?? null;
  return result.state;
}

function nextAvailableColor(room: Room): PlayerColorIndex {
  const used = new Set(room.players.map((p) => p.colorIndex));
  for (const c of PLAYER_COLOR_SLOTS) {
    if (!used.has(c)) return c;
  }
  return 0;
}

const rooms = new Map<string, Room>();
const socketPlayer = new Map<
  string,
  { roomCode: string; secret: string }
>();
/** Inverse of `Room.spectators`: socket → the single roomCode it's spectating. */
const socketSpectator = new Map<string, string>();
/** Hard cap per room to bound work in emitRoomState. */
const SPECTATOR_CAP = 50;

const persistence = createPersistence();

function snapshotRoomForPersistence(room: Room): Parameters<typeof persistence.saveRoom>[0] {
  return {
    code: room.code,
    hostSecret: room.hostSecret,
    players: room.players.map((p) => ({
      secret: p.secret,
      name: p.name,
      colorIndex: p.colorIndex,
      isBot: p.isBot,
      botDifficulty: p.botDifficulty,
    })),
    game: room.game,
    version: room.version,
    isPublic: room.isPublic,
    expectedPlayerCount: room.expectedPlayerCount,
    victoryPointsToWin: room.victoryPointsToWin,
    gameMode: room.gameMode,
    mapVariant: room.mapVariant,
    terrainMode: room.terrainMode,
    fogCoverage: room.fogCoverage,
    fogVisibility: room.fogVisibility,
    crazyNumbers: room.crazyNumbers,
    crazyNumbersEvery: room.crazyNumbersEvery,
    rollPhaseSecondsPerTurn: room.rollPhaseSecondsPerTurn,
    mainPhaseSecondsPerTurn: room.mainPhaseSecondsPerTurn,
    discardPhaseSecondsPerTurn: room.discardPhaseSecondsPerTurn,
    rollTimerDeadlineMs: room.rollTimerDeadlineMs,
    rollTimerPausedLeftMs: room.rollTimerPausedLeftMs,
    rollTimerAnchorKey: room.rollTimerAnchorKey,
    mainTimerDeadlineMs: room.mainTimerDeadlineMs,
    mainTimerPausedLeftMs: room.mainTimerPausedLeftMs,
    mainTimerAnchorKey: room.mainTimerAnchorKey,
    discardTimerDeadlineMs: room.discardTimerDeadlineMs,
    discardTimerPausedLeftMs: room.discardTimerPausedLeftMs,
    discardTimerAnchorKey: room.discardTimerAnchorKey,
    botTradeDeadlineMs: room.botTradeDeadlineMs,
    botLastOfferTurnKey: room.botLastOfferTurnKey,
    matchStartedAtMs: room.matchStartedAtMs,
    matchEndedAtMs: room.matchEndedAtMs,
  };
}

/** Rebuild a Room from a persisted snapshot. Sockets/timer handles are reset; deadlines are
 * cleared so reconnecting players get a fresh phase window after a restart instead of an
 * immediately-expired timer. */
function restoreRoomFromPersistence(p: PersistedRoom): Room {
  const fog = resolveFogMode(p.gameMode, p.fogCoverage);
  return {
    code: p.code,
    hostSecret: p.hostSecret,
    players: p.players.map((pp) => ({
      secret: pp.secret,
      name: pp.name,
      socketIds: new Set<string>(),
      colorIndex: pp.colorIndex,
      isBot: pp.isBot,
      botDifficulty: pp.botDifficulty,
    })),
    game: p.game ? persistence.hydrateGame(p.game) : null,
    version: p.version,
    isPublic: p.isPublic,
    expectedPlayerCount: p.expectedPlayerCount,
    victoryPointsToWin: p.victoryPointsToWin,
    gameMode: fog.gameMode,
    mapVariant: p.mapVariant ?? "standard",
    terrainMode: p.terrainMode ?? "random",
    fogCoverage: fog.fogCoverage,
    fogVisibility: p.fogVisibility ?? "shared",
    crazyNumbers: p.crazyNumbers ?? false,
    crazyNumbersEvery: p.crazyNumbersEvery ?? 3,
    rollPhaseSecondsPerTurn: p.rollPhaseSecondsPerTurn,
    mainPhaseSecondsPerTurn: p.mainPhaseSecondsPerTurn,
    discardPhaseSecondsPerTurn: p.discardPhaseSecondsPerTurn,
    rollTimerDeadlineMs: null,
    rollTimerPausedLeftMs: null,
    rollTimerAnchorKey: p.rollTimerAnchorKey,
    rollTimerHandle: null,
    mainTimerDeadlineMs: null,
    mainTimerPausedLeftMs: null,
    mainTimerAnchorKey: p.mainTimerAnchorKey,
    mainTimerHandle: null,
    discardTimerDeadlineMs: null,
    discardTimerPausedLeftMs: null,
    discardTimerAnchorKey: p.discardTimerAnchorKey,
    discardTimerHandle: null,
    botDrainTimer: null,
    botTradeDeadlineMs: null,
    botLastOfferTurnKey: p.botLastOfferTurnKey,
    matchStartedAtMs: p.matchStartedAtMs,
    matchEndedAtMs: p.matchEndedAtMs,
    chatLog: [],
    lastAction: null,
    spectators: new Set<string>(),
  };
}

/** Pre-game: defer removing a player so RECONNECT can win (React StrictMode / quick refresh). */
const LOBBY_EVICT_DELAY_MS = 2800;
const lobbyEvictTimers = new Map<string, ReturnType<typeof setTimeout>>();

function cancelLobbyEvict(secret: string): void {
  const t = lobbyEvictTimers.get(secret);
  if (t) {
    clearTimeout(t);
    lobbyEvictTimers.delete(secret);
  }
}

function performLobbyEviction(roomCode: string, secret: string, io: Server): void {
  const room = rooms.get(roomCode);
  if (!room || room.game) return;
  const idx = findPlayerIndex(room, secret);
  if (idx < 0) return;
  if (room.players[idx]!.socketIds.size > 0) return;
  const wasHost = secret === room.hostSecret;
  const leftName = room.players[idx]!.name;
  room.players.splice(idx, 1);
  if (room.players.length === 0 && room.spectators.size === 0) {
    rooms.delete(roomCode);
    persistence.deleteRoom(roomCode);
  } else if (room.players.length === 0) {
    // Spectators still watching an empty lobby — keep alive.
    broadcastRoom(room, io);
  } else {
    if (wasHost) room.hostSecret = room.players[0]!.secret;
    emitPlayerPresence(io, roomCode, {
      type: "PLAYER_PRESENCE",
      event: "left",
      playerIndex: idx,
      playerName: leftName,
      reason: "lobby_timeout",
    });
    broadcastRoom(room, io);
  }
}

function scheduleLobbyEvict(room: Room, secret: string, io: Server): void {
  cancelLobbyEvict(secret);
  const t = setTimeout(() => {
    lobbyEvictTimers.delete(secret);
    performLobbyEviction(room.code, secret, io);
  }, LOBBY_EVICT_DELAY_MS);
  lobbyEvictTimers.set(secret, t);
}

/**
 * Once a game has started, a disconnect deliberately leaves the seat in place
 * so the player can RECONNECT. But a game everyone has walked away from would
 * otherwise linger in memory, in persistence, and in the public room list until
 * the 30-day stale sweep — appearing as a live "in_progress" match that nobody
 * is actually in. So when the last human leaves a started game (and no spectator
 * is watching), we start a long grace timer; if nobody is back when it fires,
 * the room is dropped. Keyed by room code (room-level), unlike the per-player
 * lobby evict above.
 */
const ABANDONED_GAME_EVICT_DELAY_MS = 60 * 60 * 1000; // 1 hour
const abandonedGameEvictTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** True while at least one human (non-bot) seat has a live socket. */
function hasConnectedHuman(room: Room): boolean {
  return room.players.some((p) => !p.isBot && p.socketIds.size > 0);
}

/** Nobody is playing or watching: no connected human seat and no spectators. */
function isRoomUnattended(room: Room): boolean {
  return !hasConnectedHuman(room) && room.spectators.size === 0;
}

function cancelAbandonedGameEvict(code: string): void {
  const t = abandonedGameEvictTimers.get(code);
  if (t) {
    clearTimeout(t);
    abandonedGameEvictTimers.delete(code);
  }
}

function evictAbandonedGame(code: string): void {
  const room = rooms.get(code);
  if (!room) return;
  // Pre-game lobbies are reaped by the per-player lobby-evict path instead.
  if (!room.game) return;
  // Someone reconnected or started spectating in the meantime — leave it running.
  if (!isRoomUnattended(room)) return;
  clearBotDrainSchedule(room);
  clearPhaseTimersState(room);
  rooms.delete(code);
  persistence.deleteRoom(code);
  console.log(
    `[persistence] evicted abandoned game ${code} (no humans for ${ABANDONED_GAME_EVICT_DELAY_MS / 60000}m).`,
  );
}

function scheduleAbandonedGameEvict(room: Room): void {
  cancelAbandonedGameEvict(room.code);
  const code = room.code;
  const t = setTimeout(() => {
    abandonedGameEvictTimers.delete(code);
    evictAbandonedGame(code);
  }, ABANDONED_GAME_EVICT_DELAY_MS);
  // Don't hold the process open just to reap an empty game.
  t.unref();
  abandonedGameEvictTimers.set(code, t);
}

function randomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)]!;
  return s;
}

function randomSecret(): string {
  return randomBytes(16).toString("hex");
}

/**
 * Strip per-viewer-private fields from `lastAction`. The full hint is stored
 * server-side; this returns a copy safe to send to `viewerSeat`.
 */
function redactActionHintForViewer(
  hint: ActionHint,
  viewerSeat: number,
  game: GameState | null,
): ActionHint {
  switch (hint.kind) {
    case "steal":
      if (viewerSeat === hint.thief || viewerSeat === hint.victim) return hint;
      return { ...hint, resource: null };
    case "discard":
      if (viewerSeat === hint.player) return hint;
      return { ...hint, bundle: null };
    case "devBuy":
      if (viewerSeat === hint.player) return hint;
      return { ...hint, devKind: null };
    case "discovery":
      // Personal fog: only the builder learns which hexes were uncovered.
      // Others get an empty hex list, so their client logs nothing.
      if (
        game &&
        isFogMode(game.gameMode) &&
        game.fogVisibility === "personal" &&
        viewerSeat !== hint.player
      ) {
        return { ...hint, hexes: [] };
      }
      return hint;
    default:
      return hint;
  }
}

function emitRoomState(room: Room, io: Server): void {
  syncRollTimer(room, io);
  syncMainTimer(room, io);
  syncDiscardTimer(room, io);
  if (room.game && room.game.phase === "ENDED" && room.matchEndedAtMs === null) {
    room.matchEndedAtMs = Date.now();
  }
  const playerNames = room.players.map((p) => p.name);
  const playerColorIndices = room.players.map((p) => p.colorIndex);
  const playerIsBot = room.players.map((p) => p.isBot);
  const playerBotDifficulty = room.players.map((p) =>
    p.isBot ? (p.botDifficulty ?? "hard") : null,
  );
  const rollOn = room.rollPhaseSecondsPerTurn != null && room.rollPhaseSecondsPerTurn > 0;
  const mainOn = room.mainPhaseSecondsPerTurn != null && room.mainPhaseSecondsPerTurn > 0;
  const discardOn = room.discardPhaseSecondsPerTurn != null && room.discardPhaseSecondsPerTurn > 0;
  // Compute totals once from the unmasked state — they're public information
  // that opponent rosters need after `state.resources[p]` is masked to zeros.
  const playerHandSizes = room.game ? computePlayerHandSizes(room.game) : undefined;
  const playerDevCounts = room.game ? computePlayerDevCounts(room.game) : undefined;
  // Cache one masked serialization per seat — multiple sockets per seat then
  // share. For ENDED games maskGameStateForViewer returns identity, so all
  // seats produce equivalent JSON; but we still build per-seat to keep code paths uniform.
  const maskedBySeat = new Map<number, ReturnType<typeof gameStateToJson>>();
  const baseMsg = {
    type: "STATE" as const,
    version: room.version,
    playerNames,
    playerColorIndices,
    playerIsBot,
    playerBotDifficulty,
    roomPublic: room.isPublic,
    roomExpectedPlayers: room.game ? undefined : room.expectedPlayerCount,
    roomVictoryPointsToWin: room.game ? undefined : room.victoryPointsToWin,
    roomGameMode: room.game ? undefined : room.gameMode,
    roomMapVariant: room.game ? undefined : room.mapVariant,
    roomTerrainMode: room.game ? undefined : room.terrainMode,
    roomFogCoverage: room.game ? undefined : room.fogCoverage,
    roomFogVisibility: room.game ? undefined : room.fogVisibility,
    roomCrazyNumbers: room.game ? undefined : room.crazyNumbers,
    roomCrazyNumbersEvery: room.game ? undefined : room.crazyNumbersEvery,
    roomRollPhaseSecondsPerTurn: room.rollPhaseSecondsPerTurn,
    roomMainPhaseSecondsPerTurn: room.mainPhaseSecondsPerTurn,
    roomDiscardPhaseSecondsPerTurn: room.discardPhaseSecondsPerTurn,
    rollTimerDeadlineMs: room.game && rollOn ? room.rollTimerDeadlineMs : undefined,
    rollTimerPausedLeftMs: room.game && rollOn ? room.rollTimerPausedLeftMs : undefined,
    mainTimerDeadlineMs: room.game && mainOn ? room.mainTimerDeadlineMs : undefined,
    mainTimerPausedLeftMs: room.game && mainOn ? room.mainTimerPausedLeftMs : undefined,
    discardTimerDeadlineMs: room.game && discardOn ? room.discardTimerDeadlineMs : undefined,
    discardTimerPausedLeftMs: room.game && discardOn ? room.discardTimerPausedLeftMs : undefined,
    matchStartedAtMs: room.game ? room.matchStartedAtMs : null,
    matchEndedAtMs: room.game ? room.matchEndedAtMs : null,
    aiBotAvailable: aiBotConfigured(),
    playerHandSizes,
    playerDevCounts,
    spectatorCount: room.spectators.size,
  };
  for (let seat = 0; seat < room.players.length; seat++) {
    const player = room.players[seat]!;
    if (player.socketIds.size === 0) continue;
    let raw: ReturnType<typeof gameStateToJson> | null = null;
    if (room.game) {
      const cached = maskedBySeat.get(seat);
      if (cached) raw = cached;
      else {
        raw = gameStateToJson(maskGameStateForViewer(room.game, seat));
        maskedBySeat.set(seat, raw);
      }
    }
    const lastAction = room.lastAction
      ? redactActionHintForViewer(room.lastAction, seat, room.game)
      : null;
    const msg: WireServerMessage = {
      ...baseMsg,
      state: raw,
      lastAction,
    };
    for (const sid of player.socketIds) io.to(sid).emit("msg", msg);
  }
  if (room.spectators.size > 0) {
    // Spectators see unmasked resources/dev hands and unredacted lastAction —
    // replay-style visibility chosen at design time — but still see the
    // fog-of-war board mask (a no-op outside fog games) so they cannot relay
    // hidden terrain to a player. Computed once and shared across sockets.
    const spectatorRaw = room.game ? gameStateToJson(applyFogMask(room.game)) : null;
    const spectatorMsg: WireServerMessage = {
      ...baseMsg,
      state: spectatorRaw,
      lastAction: room.lastAction ?? null,
      isSpectatorView: true,
    };
    for (const sid of room.spectators) io.to(sid).emit("msg", spectatorMsg);
  }
  persistence.saveRoom(snapshotRoomForPersistence(room));
}

/**
 * Recent chat is exposed to AI bots so they can address banter when they
 * play. Bounded to keep prompts small; oldest messages drop off first.
 */
const CHAT_LOG_CAPACITY = 15;

function recordChat(
  room: Room,
  entry: { playerIndex: number; playerName: string; text: string; at: number },
): void {
  room.chatLog.push(entry);
  if (room.chatLog.length > CHAT_LOG_CAPACITY) {
    room.chatLog.splice(0, room.chatLog.length - CHAT_LOG_CAPACITY);
  }
}

function emitBotChat(room: Room, io: Server, playerIndex: number, text: string): void {
  if (playerIndex < 0 || playerIndex >= room.players.length) return;
  const cleaned = text.replace(/\r\n/g, "\n").trim().slice(0, 500);
  if (!cleaned) return;
  const playerName = room.players[playerIndex]!.name.trim() || `Player ${playerIndex}`;
  const at = Date.now();
  recordChat(room, { playerIndex, playerName, text: cleaned, at });
  io.to(room.code).emit("msg", {
    type: "CHAT_MESSAGE",
    playerIndex,
    playerName,
    text: cleaned,
    at,
  } satisfies WireServerMessage);
}

function botDrainOpts(room: Room, io: Server) {
  return {
    playerNames: room.players.map((p) => p.name),
    emitChat: (playerIndex: number, text: string) =>
      emitBotChat(room, io, playerIndex, text),
    recentChat: () => room.chatLog.slice(),
  };
}

function broadcastRoom(room: Room, io: Server): void {
  emitRoomState(room, io);
  drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
}

function emitPlayerPresence(io: Server, roomCode: string, msg: Extract<WireServerMessage, { type: "PLAYER_PRESENCE" }>): void {
  io.to(roomCode).emit("msg", msg);
}

function findPlayerIndex(room: Room, secret: string): number {
  return room.players.findIndex((p) => p.secret === secret);
}

function gameTurnAnchor(game: GameState): string | null {
  if (game.phase === "ENDED") return null;
  if (game.phase.startsWith("SETUP")) return null;
  return `${game.activePlayer}:${game.turnNumber}`;
}

function clearRollTimerSchedule(room: Room): void {
  if (room.rollTimerHandle != null) {
    clearTimeout(room.rollTimerHandle);
    room.rollTimerHandle = null;
  }
}

function clearMainTimerSchedule(room: Room): void {
  if (room.mainTimerHandle != null) {
    clearTimeout(room.mainTimerHandle);
    room.mainTimerHandle = null;
  }
}

function clearRollTimerState(room: Room): void {
  clearRollTimerSchedule(room);
  room.rollTimerDeadlineMs = null;
  room.rollTimerPausedLeftMs = null;
  room.rollTimerAnchorKey = null;
}

function clearMainTimerState(room: Room): void {
  clearMainTimerSchedule(room);
  room.mainTimerDeadlineMs = null;
  room.mainTimerPausedLeftMs = null;
  room.mainTimerAnchorKey = null;
}

function clearDiscardTimerSchedule(room: Room): void {
  if (room.discardTimerHandle != null) {
    clearTimeout(room.discardTimerHandle);
    room.discardTimerHandle = null;
  }
}

function clearDiscardTimerState(room: Room): void {
  clearDiscardTimerSchedule(room);
  room.discardTimerDeadlineMs = null;
  room.discardTimerPausedLeftMs = null;
  room.discardTimerAnchorKey = null;
}

function clearPhaseTimersState(room: Room): void {
  clearRollTimerState(room);
  clearMainTimerState(room);
  clearDiscardTimerState(room);
}

function discardTimerAnchor(game: GameState): string | null {
  if (game.phase !== "DISCARD") return null;
  return `${game.activePlayer}:${game.turnNumber}:discard`;
}

function scheduleDiscardTimerFire(room: Room, io: Server): void {
  clearDiscardTimerSchedule(room);
  const d = room.discardTimerDeadlineMs;
  if (d == null || room.discardPhaseSecondsPerTurn == null) return;
  const ms = Math.min(Math.max(0, d - Date.now()), 2_147_483_647);
  room.discardTimerHandle = setTimeout(() => {
    room.discardTimerHandle = null;
    onDiscardTimerFire(room, io);
  }, ms);
}

function onDiscardTimerFire(room: Room, io: Server): void {
  if (!room.game || room.discardPhaseSecondsPerTurn == null) return;
  let g = room.game;
  if (g.phase !== "DISCARD") return;
  let guard = 0;
  while (g.phase === "DISCARD" && g.discardRequired.size > 0 && guard < 16) {
    guard++;
    const p = Math.min(...g.discardRequired.keys());
    const need = g.discardRequired.get(p);
    if (need === undefined) break;
    const cards = autoDiscardSelection(g, p, need);
    const r = applyCommand(g, p, { type: "DISCARD", cards });
    if (!r.ok) break;
    g = applyEngineResult(room, r.value);
  }
  emitRoomState(room, io);
  drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
}

function syncDiscardTimer(room: Room, io: Server): void {
  clearDiscardTimerSchedule(room);
  const sec = room.discardPhaseSecondsPerTurn;
  if (!room.game || sec == null || sec <= 0) {
    clearDiscardTimerState(room);
    return;
  }
  const g = room.game;
  const anchor = discardTimerAnchor(g);
  if (anchor == null) {
    clearDiscardTimerState(room);
    return;
  }
  if (room.discardTimerAnchorKey !== anchor) {
    room.discardTimerAnchorKey = anchor;
    room.discardTimerPausedLeftMs = null;
    room.discardTimerDeadlineMs = Date.now() + sec * 1000;
  } else if (room.discardTimerDeadlineMs == null) {
    const resumeMs = room.discardTimerPausedLeftMs ?? sec * 1000;
    room.discardTimerPausedLeftMs = null;
    room.discardTimerDeadlineMs = Date.now() + resumeMs;
  } else if (room.discardTimerDeadlineMs <= Date.now()) {
    onDiscardTimerFire(room, io);
    return;
  }
  scheduleDiscardTimerFire(room, io);
}

function scheduleRollTimerFire(room: Room, io: Server): void {
  clearRollTimerSchedule(room);
  const d = room.rollTimerDeadlineMs;
  if (d == null || room.rollPhaseSecondsPerTurn == null) return;
  const ms = Math.min(Math.max(0, d - Date.now()), 2_147_483_647);
  room.rollTimerHandle = setTimeout(() => {
    room.rollTimerHandle = null;
    onRollTimerFire(room, io);
  }, ms);
}

function scheduleMainTimerFire(room: Room, io: Server): void {
  clearMainTimerSchedule(room);
  const d = room.mainTimerDeadlineMs;
  if (d == null || room.mainPhaseSecondsPerTurn == null) return;
  const ms = Math.min(Math.max(0, d - Date.now()), 2_147_483_647);
  room.mainTimerHandle = setTimeout(() => {
    room.mainTimerHandle = null;
    onMainTimerFire(room, io);
  }, ms);
}

function onRollTimerFire(room: Room, io: Server): void {
  if (!room.game || room.rollPhaseSecondsPerTurn == null) return;
  const g = room.game;
  if (g.phase !== "PRE_ROLL") return;
  const ap = g.activePlayer;
  const r = applyCommand(g, ap, { type: "ROLL_DICE" });
  if (!r.ok) {
    clearRollTimerSchedule(room);
    room.rollTimerDeadlineMs = null;
    room.rollTimerPausedLeftMs = room.rollPhaseSecondsPerTurn * 1000;
    emitRoomState(room, io);
    drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
    return;
  }
  applyEngineResult(room, r.value);
  emitRoomState(room, io);
  drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
}

function onMainTimerFire(room: Room, io: Server): void {
  if (!room.game || room.mainPhaseSecondsPerTurn == null) return;
  let g = room.game;
  const ap = g.activePlayer;
  let guard = 0;
  while (guard++ < 8) {
    if (g.phase === "MAIN") {
      const r = applyCommand(g, ap, { type: "END_TURN" });
      if (!r.ok) {
        clearMainTimerSchedule(room);
        room.mainTimerDeadlineMs = null;
        room.mainTimerPausedLeftMs = room.mainPhaseSecondsPerTurn * 1000;
        emitRoomState(room, io);
        drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
        return;
      }
      applyEngineResult(room, r.value);
      emitRoomState(room, io);
      drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
      return;
    }
    if (g.phase === "ROBBER_MOVE") {
      const hex = pickAutoRobberHex(g, ap);
      if (hex == null) {
        clearMainTimerSchedule(room);
        room.mainTimerDeadlineMs = null;
        room.mainTimerPausedLeftMs = room.mainPhaseSecondsPerTurn * 1000;
        emitRoomState(room, io);
        drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
        return;
      }
      const r = applyCommand(g, ap, { type: "MOVE_ROBBER", hexId: hex });
      if (!r.ok) {
        clearMainTimerSchedule(room);
        room.mainTimerDeadlineMs = null;
        room.mainTimerPausedLeftMs = room.mainPhaseSecondsPerTurn * 1000;
        emitRoomState(room, io);
        drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
        return;
      }
      g = applyEngineResult(room, r.value);
      if (g.phase !== "ROBBER_STEAL") {
        emitRoomState(room, io);
        drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
        return;
      }
      continue;
    }
    if (g.phase === "ROBBER_STEAL") {
      const victim = pickAutoStealVictim(g, ap);
      if (victim == null) {
        clearMainTimerSchedule(room);
        room.mainTimerDeadlineMs = null;
        room.mainTimerPausedLeftMs = room.mainPhaseSecondsPerTurn * 1000;
        emitRoomState(room, io);
        drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
        return;
      }
      const r = applyCommand(g, ap, { type: "CHOOSE_STEAL_TARGET", victimPlayerIndex: victim });
      if (!r.ok) {
        clearMainTimerSchedule(room);
        room.mainTimerDeadlineMs = null;
        room.mainTimerPausedLeftMs = room.mainPhaseSecondsPerTurn * 1000;
        emitRoomState(room, io);
        drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
        return;
      }
      g = applyEngineResult(room, r.value);
      emitRoomState(room, io);
      drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
      return;
    }
    return;
  }
}

function syncRollTimer(room: Room, io: Server): void {
  clearRollTimerSchedule(room);
  const sec = room.rollPhaseSecondsPerTurn;
  if (!room.game || sec == null || sec <= 0) {
    clearRollTimerState(room);
    return;
  }
  const g = room.game;
  const anchor = gameTurnAnchor(g);
  if (anchor == null) {
    clearRollTimerState(room);
    return;
  }
  if (g.phase !== "PRE_ROLL") {
    const mightResume =
      g.dice === null && (g.phase === "ROBBER_MOVE" || g.phase === "ROBBER_STEAL");
    if (!mightResume) {
      clearRollTimerState(room);
      return;
    }
    if (room.rollTimerDeadlineMs != null) {
      room.rollTimerPausedLeftMs = Math.max(0, room.rollTimerDeadlineMs - Date.now());
      room.rollTimerDeadlineMs = null;
    }
    return;
  }
  if (room.rollTimerAnchorKey !== anchor) {
    room.rollTimerAnchorKey = anchor;
    room.rollTimerPausedLeftMs = null;
    room.rollTimerDeadlineMs = Date.now() + sec * 1000;
  } else if (room.rollTimerDeadlineMs == null) {
    const resumeMs = room.rollTimerPausedLeftMs ?? sec * 1000;
    room.rollTimerPausedLeftMs = null;
    room.rollTimerDeadlineMs = Date.now() + resumeMs;
  } else if (room.rollTimerDeadlineMs <= Date.now()) {
    onRollTimerFire(room, io);
    return;
  }
  scheduleRollTimerFire(room, io);
}

function syncMainTimer(room: Room, io: Server): void {
  clearMainTimerSchedule(room);
  const sec = room.mainPhaseSecondsPerTurn;
  if (!room.game || sec == null || sec <= 0) {
    clearMainTimerState(room);
    return;
  }
  const g = room.game;
  const anchor = gameTurnAnchor(g);
  if (anchor == null) {
    clearMainTimerState(room);
    return;
  }
  if (g.phase === "PRE_ROLL") {
    clearMainTimerState(room);
    return;
  }
  const mainTimerPhases =
    g.phase === "MAIN" || g.phase === "ROBBER_MOVE" || g.phase === "ROBBER_STEAL";
  if (!mainTimerPhases) {
    const pauseMain = g.phase === "DISCARD" || g.phase === "ROAD_BUILDING";
    if (!pauseMain) {
      clearMainTimerState(room);
      return;
    }
    if (room.mainTimerDeadlineMs != null) {
      room.mainTimerPausedLeftMs = Math.max(0, room.mainTimerDeadlineMs - Date.now());
      room.mainTimerDeadlineMs = null;
    }
    return;
  }
  if (room.mainTimerAnchorKey !== anchor) {
    room.mainTimerAnchorKey = anchor;
    room.mainTimerPausedLeftMs = null;
    room.mainTimerDeadlineMs = Date.now() + sec * 1000;
  } else if (room.mainTimerDeadlineMs == null) {
    const resumeMs = room.mainTimerPausedLeftMs ?? sec * 1000;
    room.mainTimerPausedLeftMs = null;
    room.mainTimerDeadlineMs = Date.now() + resumeMs;
  } else if (room.mainTimerDeadlineMs <= Date.now()) {
    onMainTimerFire(room, io);
    return;
  }
  scheduleMainTimerFire(room, io);
}

const app = express();
app.use(cors({ origin: corsOrigin }));
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

if (staticRootEnv) {
  const resolved = path.resolve(staticRootEnv);
  app.use(express.static(resolved));
  app.get("/{*path}", (_req, res) => {
    res.sendFile(path.join(resolved, "index.html"));
  });
}

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: corsOrigin, methods: ["GET", "POST"] },
});

io.on("connection", (socket) => {
  socket.on("msg", (raw: WireClientMessage) => {
    if (!raw || typeof raw !== "object") return;

    // Spectators are read-only. They can switch rooms (SPECTATE_ROOM),
    // leave (LEAVE_SPECTATE), browse listings, and check rooms — nothing else.
    if (socketSpectator.has(socket.id)) {
      const allowedForSpectator: ReadonlySet<WireClientMessage["type"]> = new Set([
        "SPECTATE_ROOM",
        "LEAVE_SPECTATE",
        "LIST_PUBLIC_ROOMS",
        "CHECK_ROOM",
      ]);
      if (!allowedForSpectator.has(raw.type)) {
        socket.emit("msg", {
          type: "ERROR",
          code: "INVALID_COMMAND",
          message: "Spectators cannot perform this action.",
        } satisfies WireServerMessage);
        return;
      }
    }

    if (raw.type === "CREATE_ROOM") {
      let code = randomCode();
      while (rooms.has(code)) code = randomCode();
      const hostSecret = randomSecret();
      const room: Room = {
        code,
        hostSecret,
        players: [
          {
            secret: hostSecret,
            name: raw.playerName,
            socketIds: new Set([socket.id]),
            colorIndex: 0,
            isBot: false,
          },
        ],
        game: null,
        version: 0,
        isPublic: Boolean(raw.isPublic),
        expectedPlayerCount: 4,
        victoryPointsToWin: 10,
        gameMode: "base",
        mapVariant: "standard",
        terrainMode: "random",
        fogCoverage: "rim",
        fogVisibility: "shared",
        crazyNumbers: false,
        crazyNumbersEvery: 3,
        rollPhaseSecondsPerTurn: null,
        mainPhaseSecondsPerTurn: null,
        rollTimerDeadlineMs: null,
        rollTimerPausedLeftMs: null,
        rollTimerAnchorKey: null,
        rollTimerHandle: null,
        mainTimerDeadlineMs: null,
        mainTimerPausedLeftMs: null,
        mainTimerAnchorKey: null,
        mainTimerHandle: null,
        discardPhaseSecondsPerTurn: null,
        discardTimerDeadlineMs: null,
        discardTimerPausedLeftMs: null,
        discardTimerAnchorKey: null,
        discardTimerHandle: null,
        botDrainTimer: null,
        botTradeDeadlineMs: null,
        botLastOfferTurnKey: null,
        matchStartedAtMs: null,
        matchEndedAtMs: null,
        chatLog: [],
        lastAction: null,
        spectators: new Set<string>(),
      };
      rooms.set(code, room);
      socketPlayer.set(socket.id, { roomCode: code, secret: hostSecret });
      socket.join(code);
      socket.emit("msg", {
        type: "JOINED",
        roomCode: code,
        playerSecret: hostSecret,
        playerIndex: 0,
      } satisfies import("@catan/shared").WireServerMessage);
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "CHECK_ROOM") {
      const code = raw.roomCode.toUpperCase().trim();
      if (!code) return;
      const room = rooms.get(code);
      if (!room) {
        socket.emit("msg", { type: "ROOM_STATUS", roomCode: code, status: "not_found" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ROOM_STATUS", roomCode: code, status: "started" } satisfies WireServerMessage);
        return;
      }
      if (room.players.length >= room.expectedPlayerCount) {
        socket.emit("msg", { type: "ROOM_STATUS", roomCode: code, status: "full" } satisfies WireServerMessage);
        return;
      }
      socket.emit("msg", { type: "ROOM_STATUS", roomCode: code, status: "open" } satisfies WireServerMessage);
      return;
    }

    if (raw.type === "JOIN_ROOM") {
      const room = rooms.get(raw.roomCode.toUpperCase());
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "No room exists with that code.",
        } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", {
          type: "ERROR",
          code: "MATCH_IN_PROGRESS",
          message: "That match has already started.",
        } satisfies WireServerMessage);
        return;
      }
      if (room.players.length >= room.expectedPlayerCount) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "This lobby is already full.",
        } satisfies WireServerMessage);
        return;
      }
      const secret = randomSecret();
      room.players.push({
        secret,
        name: raw.playerName,
        socketIds: new Set([socket.id]),
        colorIndex: nextAvailableColor(room),
        isBot: false,
      });
      const playerIndex = room.players.length - 1;
      socketPlayer.set(socket.id, { roomCode: room.code, secret });
      socket.join(room.code);
      socket.emit("msg", {
        type: "JOINED",
        roomCode: room.code,
        playerSecret: secret,
        playerIndex,
      } satisfies import("@catan/shared").WireServerMessage);
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SPECTATE_ROOM") {
      const code = String(raw.roomCode || "").toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "No room exists with that code.",
        } satisfies WireServerMessage);
        return;
      }
      const sp = socketPlayer.get(socket.id);
      if (sp && sp.roomCode === room.code) {
        const idx = findPlayerIndex(room, sp.secret);
        if (idx >= 0) {
          socket.emit("msg", {
            type: "JOINED",
            roomCode: room.code,
            playerSecret: sp.secret,
            playerIndex: idx,
          } satisfies import("@catan/shared").WireServerMessage);
          broadcastRoom(room, io);
          return;
        }
        socket.emit("msg", {
          type: "ERROR",
          code: "ALREADY_PLAYER",
          message: "You are already a player in this room.",
        } satisfies WireServerMessage);
        return;
      }
      if (room.spectators.size >= SPECTATOR_CAP && !room.spectators.has(socket.id)) {
        socket.emit("msg", {
          type: "ERROR",
          code: "SPECTATE_FULL",
          message: "Spectator capacity reached for this room.",
        } satisfies WireServerMessage);
        return;
      }
      // If this socket was already spectating a different room, leave it first.
      const prev = socketSpectator.get(socket.id);
      if (prev && prev !== room.code) {
        const prevRoom = rooms.get(prev);
        if (prevRoom) {
          prevRoom.spectators.delete(socket.id);
          socket.leave(prev);
          broadcastRoom(prevRoom, io);
        }
      }
      room.spectators.add(socket.id);
      socketSpectator.set(socket.id, room.code);
      // A watcher arriving keeps an otherwise-abandoned game alive.
      cancelAbandonedGameEvict(room.code);
      socket.join(room.code);
      socket.emit("msg", {
        type: "SPECTATING",
        roomCode: room.code,
        spectatorCount: room.spectators.size,
      } satisfies WireServerMessage);
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "LEAVE_SPECTATE") {
      const code = socketSpectator.get(socket.id);
      if (!code) return;
      const room = rooms.get(code);
      socketSpectator.delete(socket.id);
      if (room) {
        room.spectators.delete(socket.id);
        socket.leave(room.code);
        socket.emit("msg", {
          type: "SPECTATE_LEFT",
          roomCode: room.code,
        } satisfies WireServerMessage);
        broadcastRoom(room, io);
        if (room.game && isRoomUnattended(room)) {
          scheduleAbandonedGameEvict(room);
        }
      }
      return;
    }

    if (raw.type === "RECONNECT") {
      const room = rooms.get(raw.roomCode.toUpperCase());
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists (it may have been closed).",
        } satisfies WireServerMessage);
        return;
      }
      const idx = findPlayerIndex(room, raw.playerSecret);
      if (idx < 0) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Bad secret" } satisfies WireServerMessage);
        return;
      }
      cancelLobbyEvict(raw.playerSecret);
      cancelAbandonedGameEvict(room.code);
      const p = room.players[idx]!;
      const wasAbsent = p.socketIds.size === 0;
      p.socketIds.add(socket.id);
      socketPlayer.set(socket.id, { roomCode: room.code, secret: raw.playerSecret });
      socket.join(room.code);
      socket.emit("msg", {
        type: "JOINED",
        roomCode: room.code,
        playerSecret: raw.playerSecret,
        playerIndex: idx,
      } satisfies import("@catan/shared").WireServerMessage);
      broadcastRoom(room, io);
      if (wasAbsent) {
        emitPlayerPresence(io, room.code, {
          type: "PLAYER_PRESENCE",
          event: "reconnected",
          playerIndex: idx,
          playerName: p.name,
        });
      }
      return;
    }

    if (raw.type === "LIST_PUBLIC_ROOMS") {
      const roomsList: PublicRoomSummary[] = [];
      const totalPlayers = io.of("/").sockets.size;
      for (const r of rooms.values()) {
        if (!r.isPublic) continue;
        if (r.game?.phase === "ENDED") continue;
        const inProgress = r.game != null;
        if (!inProgress && r.players.length >= r.expectedPlayerCount) continue;
        roomsList.push({
          code: r.code,
          players: r.players.length,
          maxPlayers: r.expectedPlayerCount,
          hostName: r.players[0]?.name || "Host",
          status: inProgress ? "in_progress" : "joinable",
          matchStartedAtMs: inProgress ? r.matchStartedAtMs : null,
          spectatorCount: r.spectators.size,
        });
      }
      roomsList.sort((a, b) => a.code.localeCompare(b.code));
      socket.emit("msg", {
        type: "PUBLIC_ROOMS",
        rooms: roomsList,
        totalPlayers,
      } satisfies WireServerMessage);
      return;
    }

    if (raw.type === "SET_ROOM_PUBLIC") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      room.isPublic = raw.isPublic;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_ROOM_EXPECTED_PLAYERS") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      const n = raw.expectedPlayerCount;
      if (!Number.isInteger(n) || n < 2 || n > MAP_MAX_PLAYERS[room.mapVariant]) return;
      if (n < room.players.length) {
        socket.emit("msg", {
          type: "ERROR",
          code: "INVALID_COMMAND",
          message: `Need at least ${room.players.length} players (already in room)`,
        } satisfies WireServerMessage);
        return;
      }
      room.expectedPlayerCount = n;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_ROOM_VICTORY_POINTS_TO_WIN") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      const n = raw.victoryPointsToWin;
      if (typeof n !== "number" || !Number.isFinite(n)) return;
      const nn = Math.max(3, Math.min(50, Math.round(n)));
      room.victoryPointsToWin = nn;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_ROOM_GAME_MODE") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      if (!GAME_MODES.includes(raw.gameMode)) return;
      room.gameMode = raw.gameMode;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_ROOM_FOG_COVERAGE") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      if (!FOG_COVERAGES.includes(raw.fogCoverage)) return;
      room.fogCoverage = raw.fogCoverage;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_ROOM_FOG_VISIBILITY") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      if (!FOG_VISIBILITIES.includes(raw.fogVisibility)) return;
      room.fogVisibility = raw.fogVisibility;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_ROOM_MAP_VARIANT") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      if (!MAP_VARIANTS.includes(raw.mapVariant)) return;
      const maxForMap = MAP_MAX_PLAYERS[raw.mapVariant];
      if (room.players.length > maxForMap) {
        socket.emit("msg", {
          type: "ERROR",
          code: "INVALID_COMMAND",
          message: `That map seats at most ${maxForMap} players — remove some first.`,
        } satisfies WireServerMessage);
        return;
      }
      room.mapVariant = raw.mapVariant;
      // A smaller map may not seat the currently-selected player count.
      if (room.expectedPlayerCount > maxForMap) room.expectedPlayerCount = maxForMap;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_ROOM_TERRAIN_MODE") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      if (!TERRAIN_MODES.includes(raw.terrainMode)) return;
      room.terrainMode = raw.terrainMode;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_ROOM_CRAZY_NUMBERS") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      const every = Number.isFinite(raw.crazyNumbersEvery)
        ? Math.max(1, Math.min(20, Math.round(raw.crazyNumbersEvery)))
        : room.crazyNumbersEvery;
      room.crazyNumbers = Boolean(raw.crazyNumbers);
      room.crazyNumbersEvery = every;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_ROOM_PHASE_TIMERS") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      const clampPhase = (v: number) => Math.max(10, Math.min(3600, Math.round(v)));
      const r = raw.rollPhaseSecondsPerTurn;
      const m = raw.mainPhaseSecondsPerTurn;
      const d = raw.discardPhaseSecondsPerTurn;
      if (r !== null) {
        if (typeof r !== "number" || !Number.isFinite(r)) return;
        room.rollPhaseSecondsPerTurn = clampPhase(r);
      } else {
        room.rollPhaseSecondsPerTurn = null;
      }
      if (m !== null) {
        if (typeof m !== "number" || !Number.isFinite(m)) return;
        room.mainPhaseSecondsPerTurn = clampPhase(m);
      } else {
        room.mainPhaseSecondsPerTurn = null;
      }
      if (d !== null) {
        if (typeof d !== "number" || !Number.isFinite(d)) return;
        room.discardPhaseSecondsPerTurn = clampPhase(d);
      } else {
        room.discardPhaseSecondsPerTurn = null;
      }
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_PLAYER_COLOR") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      const me = findPlayerIndex(room, sp.secret);
      if (me < 0) return;
      const c = raw.colorIndex;
      if (typeof c !== "number" || c !== Math.floor(c) || !PLAYER_COLOR_SLOTS.includes(c as PlayerColorIndex)) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ILLEGAL_MOVE",
          message: "Invalid color.",
        } satisfies WireServerMessage);
        return;
      }
      const taken = room.players.some((p, i) => i !== me && p.colorIndex === c);
      if (taken) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ILLEGAL_MOVE",
          message: "That color is taken.",
        } satisfies WireServerMessage);
        return;
      }
      room.players[me]!.colorIndex = c as PlayerColorIndex;
      room.version += 1;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "SET_BOT_LOBBY") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      const idx = raw.botPlayerIndex;
      if (typeof idx !== "number" || idx !== Math.floor(idx) || idx < 0 || idx >= room.players.length) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ILLEGAL_MOVE",
          message: "Invalid player.",
        } satisfies WireServerMessage);
        return;
      }
      const target = room.players[idx]!;
      if (!target.isBot) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ILLEGAL_MOVE",
          message: "That seat is not a bot.",
        } satisfies WireServerMessage);
        return;
      }
      const trimmedName = typeof raw.name === "string" ? raw.name.trim().slice(0, 48) : "";
      if (!trimmedName) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ILLEGAL_MOVE",
          message: "Name cannot be empty.",
        } satisfies WireServerMessage);
        return;
      }
      const c = raw.colorIndex;
      if (typeof c !== "number" || c !== Math.floor(c) || !PLAYER_COLOR_SLOTS.includes(c as PlayerColorIndex)) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ILLEGAL_MOVE",
          message: "Invalid color.",
        } satisfies WireServerMessage);
        return;
      }
      const taken = room.players.some((p, i) => i !== idx && p.colorIndex === c);
      if (taken) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ILLEGAL_MOVE",
          message: "That color is taken.",
        } satisfies WireServerMessage);
        return;
      }
      target.name = trimmedName;
      target.colorIndex = c as PlayerColorIndex;
      if (raw.difficulty !== undefined) {
        if (!isValidBotDifficulty(raw.difficulty)) {
          socket.emit("msg", {
            type: "ERROR",
            code: "ILLEGAL_MOVE",
            message: "Invalid bot difficulty.",
          } satisfies WireServerMessage);
          return;
        }
        target.botDifficulty = raw.difficulty;
      }
      room.version += 1;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "ADD_BOT") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      if (room.players.length >= room.expectedPlayerCount) {
        socket.emit("msg", {
          type: "ERROR",
          code: "INVALID_COMMAND",
          message: "Room is full.",
        } satisfies WireServerMessage);
        return;
      }
      const requestedDifficulty = raw.difficulty;
      const botDifficulty: BotDifficulty = isValidBotDifficulty(requestedDifficulty)
        ? requestedDifficulty
        : "hard";
      room.players.push({
        secret: randomSecret(),
        name: generateRandomName(),
        socketIds: new Set(),
        colorIndex: nextAvailableColor(room),
        isBot: true,
        botDifficulty,
      });
      room.version += 1;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "RETURN_TO_LOBBY") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (!room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "No game in progress" } satisfies WireServerMessage);
        return;
      }
      if (room.game.phase !== "ENDED") {
        socket.emit("msg", {
          type: "ERROR",
          code: "INVALID_COMMAND",
          message: "Return to lobby is only available after the game has ended.",
        } satisfies WireServerMessage);
        return;
      }
      clearBotDrainSchedule(room);
      clearPhaseTimersState(room);
      room.game = null;
      room.botTradeDeadlineMs = null;
      room.botLastOfferTurnKey = null;
      room.matchStartedAtMs = null;
      room.matchEndedAtMs = null;
      room.version += 1;
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "LEAVE_ROOM") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) return;
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socketPlayer.delete(socket.id);
        return;
      }
      const idx = findPlayerIndex(room, sp.secret);
      if (idx < 0) {
        socketPlayer.delete(socket.id);
        return;
      }
      const leaver = room.players[idx]!;
      const leaverName = leaver.name;
      const wasHost = leaver.secret === room.hostSecret;
      cancelLobbyEvict(leaver.secret);

      // Detach every socket bound to this player so they can't keep acting in the room.
      for (const sid of leaver.socketIds) {
        socketPlayer.delete(sid);
        io.sockets.sockets.get(sid)?.leave(room.code);
      }
      leaver.socketIds.clear();

      if (!room.game) {
        // Lobby: remove the seat outright so the host can still start the match.
        room.players.splice(idx, 1);
        if (room.players.length === 0 && room.spectators.size === 0) {
          clearBotDrainSchedule(room);
          clearPhaseTimersState(room);
          rooms.delete(room.code);
          persistence.deleteRoom(room.code);
          return;
        }
        if (room.players.length === 0) {
          // Spectators still watching an empty lobby — keep the room alive so
          // the broadcast below can deliver an "all players gone" view. No host.
          broadcastRoom(room, io);
          return;
        }
        if (wasHost) room.hostSecret = room.players[0]!.secret;
        room.version += 1;
        emitPlayerPresence(io, room.code, {
          type: "PLAYER_PRESENCE",
          event: "left",
          playerIndex: idx,
          playerName: leaverName,
          reason: "leave",
        });
        broadcastRoom(room, io);
        return;
      }

      // Mid-game: convert the seat to a bot so the engine state stays valid and play can continue.
      // Invalidate the secret so the leaver cannot reconnect into the now-bot seat.
      leaver.isBot = true;
      leaver.botDifficulty = leaver.botDifficulty ?? "hard";
      leaver.secret = randomSecret();
      if (wasHost) {
        const nextHuman = room.players.find((p) => !p.isBot);
        if (nextHuman) room.hostSecret = nextHuman.secret;
        else room.hostSecret = leaver.secret;
      }
      room.version += 1;

      const everyoneIsBot = room.players.every((p) => p.isBot);
      if (everyoneIsBot && room.spectators.size === 0) {
        // No humans and no spectators left — tear it down rather than letting bots play forever.
        clearBotDrainSchedule(room);
        clearPhaseTimersState(room);
        rooms.delete(room.code);
        persistence.deleteRoom(room.code);
        return;
      }

      emitPlayerPresence(io, room.code, {
        type: "PLAYER_PRESENCE",
        event: "left",
        playerIndex: idx,
        playerName: leaverName,
        reason: "leave",
      });
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "KICK_PLAYER") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      if (sp.secret !== room.hostSecret) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
        return;
      }
      if (room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Lobby only" } satisfies WireServerMessage);
        return;
      }
      const idx = raw.playerIndex;
      if (typeof idx !== "number" || !Number.isInteger(idx)) return;
      if (idx <= 0 || idx >= room.players.length) return; // can't kick host / out of range

      const kicked = room.players[idx]!;
      const kickedName = kicked.name;
      cancelLobbyEvict(kicked.secret);

      // Notify + detach all sockets for kicked player
      for (const sid of kicked.socketIds) {
        io.to(sid).emit("msg", { type: "KICKED", message: "You were removed from the room by the host." } satisfies WireServerMessage);
        socketPlayer.delete(sid);
        io.sockets.sockets.get(sid)?.leave(room.code);
      }

      room.players.splice(idx, 1);
      broadcastRoom(room, io);
      emitPlayerPresence(io, room.code, {
        type: "PLAYER_PRESENCE",
        event: "left",
        playerIndex: idx,
        playerName: kickedName,
        reason: "kick",
      });
      return;
    }

    if (raw.type === "CHAT") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      const playerIndex = findPlayerIndex(room, sp.secret);
      if (playerIndex < 0) return;
      const textRaw = typeof raw.text === "string" ? raw.text : "";
      const text = textRaw.replace(/\r\n/g, "\n").trim().slice(0, 500);
      if (!text) return;
      const playerName = room.players[playerIndex]!.name.trim() || `Player ${playerIndex}`;
      const at = Date.now();
      recordChat(room, { playerIndex, playerName, text, at });
      io.to(room.code).emit("msg", {
        type: "CHAT_MESSAGE",
        playerIndex,
        playerName,
        text,
        at,
      } satisfies WireServerMessage);
      return;
    }

    if (raw.type === "COMMAND") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ROOM_NOT_FOUND",
          message: "That room no longer exists.",
        } satisfies WireServerMessage);
        return;
      }
      const playerIndex = findPlayerIndex(room, sp.secret);
      if (playerIndex < 0) return;
      clearBotDrainSchedule(room);

      if (raw.command.type === "START_GAME") {
        if (sp.secret !== room.hostSecret) {
          socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "Host only" } satisfies WireServerMessage);
          return;
        }
        const c = raw.command as Extract<GameCommand, { type: "START_GAME" }>;
        if (c.playerCount !== room.expectedPlayerCount) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: `Host has set this match to ${room.expectedPlayerCount} players`,
          } satisfies WireServerMessage);
          return;
        }
        if (room.players.length !== c.playerCount) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: `Need exactly ${c.playerCount} players`,
          } satisfies WireServerMessage);
          return;
        }
        const requestedVp =
          typeof c.victoryPointsToWin === "number" && Number.isFinite(c.victoryPointsToWin)
            ? Math.max(3, Math.min(50, Math.round(c.victoryPointsToWin)))
            : room.victoryPointsToWin;
        if (requestedVp !== room.victoryPointsToWin) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: `Host has set this match to ${room.victoryPointsToWin} victory points`,
          } satisfies WireServerMessage);
          return;
        }
        const reqRoll =
          c.rollPhaseSecondsPerTurn === undefined
            ? room.rollPhaseSecondsPerTurn
            : c.rollPhaseSecondsPerTurn === null
              ? null
              : typeof c.rollPhaseSecondsPerTurn === "number" && Number.isFinite(c.rollPhaseSecondsPerTurn)
                ? Math.round(c.rollPhaseSecondsPerTurn)
                : room.rollPhaseSecondsPerTurn;
        const reqMain =
          c.mainPhaseSecondsPerTurn === undefined
            ? room.mainPhaseSecondsPerTurn
            : c.mainPhaseSecondsPerTurn === null
              ? null
              : typeof c.mainPhaseSecondsPerTurn === "number" && Number.isFinite(c.mainPhaseSecondsPerTurn)
                ? Math.round(c.mainPhaseSecondsPerTurn)
                : room.mainPhaseSecondsPerTurn;
        const reqDiscard =
          c.discardPhaseSecondsPerTurn === undefined
            ? room.discardPhaseSecondsPerTurn
            : c.discardPhaseSecondsPerTurn === null
              ? null
              : typeof c.discardPhaseSecondsPerTurn === "number" && Number.isFinite(c.discardPhaseSecondsPerTurn)
                ? Math.round(c.discardPhaseSecondsPerTurn)
                : room.discardPhaseSecondsPerTurn;
        if (
          reqRoll !== room.rollPhaseSecondsPerTurn ||
          reqMain !== room.mainPhaseSecondsPerTurn ||
          reqDiscard !== room.discardPhaseSecondsPerTurn
        ) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Timer settings do not match the host lobby (refresh or rejoin).",
          } satisfies WireServerMessage);
          return;
        }
        if (reqRoll != null && (reqRoll < 10 || reqRoll > 3600)) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Roll timer must be between 10 and 3600 seconds, or off.",
          } satisfies WireServerMessage);
          return;
        }
        if (reqMain != null && (reqMain < 10 || reqMain > 3600)) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Main-phase timer must be between 10 and 3600 seconds, or off.",
          } satisfies WireServerMessage);
          return;
        }
        if (reqDiscard != null && (reqDiscard < 10 || reqDiscard > 3600)) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Discard timer must be between 10 and 3600 seconds, or off.",
          } satisfies WireServerMessage);
          return;
        }
        const reqMode = c.gameMode ?? room.gameMode;
        if (reqMode !== room.gameMode) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Game mode does not match the host lobby (refresh or rejoin).",
          } satisfies WireServerMessage);
          return;
        }
        const reqFog = c.fogVisibility ?? room.fogVisibility;
        if (reqFog !== room.fogVisibility) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Fog setting does not match the host lobby (refresh or rejoin).",
          } satisfies WireServerMessage);
          return;
        }
        const reqCoverage = c.fogCoverage ?? room.fogCoverage;
        if (reqCoverage !== room.fogCoverage) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Fog coverage does not match the host lobby (refresh or rejoin).",
          } satisfies WireServerMessage);
          return;
        }
        const reqMap = c.mapVariant ?? room.mapVariant;
        if (reqMap !== room.mapVariant) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Map does not match the host lobby (refresh or rejoin).",
          } satisfies WireServerMessage);
          return;
        }
        const reqTerrain = c.terrainMode ?? room.terrainMode;
        if (reqTerrain !== room.terrainMode) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: "Terrain layout does not match the host lobby (refresh or rejoin).",
          } satisfies WireServerMessage);
          return;
        }
        clearPhaseTimersState(room);
        room.botTradeDeadlineMs = null;
        room.botLastOfferTurnKey = null;
        // "Crazy numbers" is host-local (like beginnerMap): taken straight from
        // the START_GAME command, not cross-checked against a room setting.
        const reqCrazyNumbersEvery =
          typeof c.crazyNumbersEvery === "number" && Number.isFinite(c.crazyNumbersEvery)
            ? Math.max(0, Math.min(20, Math.round(c.crazyNumbersEvery)))
            : 0;
        room.game = createGameState(
          c.playerCount,
          c.boardSeed ?? Date.now() % 1_000_000_000,
          c.beginnerMap ?? false,
          room.victoryPointsToWin,
          room.gameMode,
          room.fogVisibility,
          room.fogCoverage,
          room.mapVariant,
          room.terrainMode,
          reqCrazyNumbersEvery,
        );
        room.version = 1;
        room.lastAction = null;
        room.matchStartedAtMs = Date.now();
        room.matchEndedAtMs = null;
        broadcastRoom(room, io);
        return;
      }

      if (!room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "No game" } satisfies WireServerMessage);
        return;
      }

      const result = applyCommand(room.game, playerIndex, raw.command);
      if (!result.ok) {
        const cmd = raw.command;
        const staleTradeResponse =
          result.error === "No trade" &&
          (cmd.type === "ACCEPT_TRADE" || cmd.type === "REJECT_TRADE");
        if (!staleTradeResponse) {
          socket.emit("msg", {
            type: "ERROR",
            code: "ILLEGAL_MOVE",
            message: result.error,
          } satisfies WireServerMessage);
        }
        drainBotTurns(room, io, emitRoomState, botDrainOpts(room, io));
        return;
      }
      applyEngineResult(room, result.value);
      broadcastRoom(room, io);
    }

    if (raw.type === "DEV_GIVE_RESOURCES" || raw.type === "DEV_GIVE_DEV_CARD") {
      if (!DEV_MODE) {
        socket.emit("msg", {
          type: "ERROR",
          code: "INVALID_COMMAND",
          message: "Dev cheats disabled in production",
        } satisfies WireServerMessage);
        return;
      }
      const sp = socketPlayer.get(socket.id);
      if (!sp) return;
      const room = rooms.get(sp.roomCode);
      if (!room || !room.game) return;
      const playerIndex = findPlayerIndex(room, sp.secret);
      if (playerIndex < 0) return;

      if (raw.type === "DEV_GIVE_RESOURCES") {
        for (const r of RESOURCES) {
          const requested = Math.floor(raw.resources[r] ?? 0);
          if (!Number.isFinite(requested) || requested === 0) continue;
          const available = room.game.bank[r] ?? 0;
          const delta = Math.max(-room.game.resources[playerIndex]![r]!, Math.min(available, requested));
          if (delta === 0) continue;
          room.game.resources[playerIndex]![r] = (room.game.resources[playerIndex]![r] ?? 0) + delta;
          room.game.bank[r] = (room.game.bank[r] ?? 0) - delta;
        }
      } else {
        const validKinds: DevCardKind[] = ["knight", "vp", "monopoly", "year_of_plenty", "road_building"];
        if (!validKinds.includes(raw.kind)) return;
        const idx = room.game.devHands[playerIndex]!.length;
        room.game.devHands[playerIndex]!.push({
          id: `dev-cheat-${room.game.turnNumber}-${playerIndex}-${idx}-${Date.now()}`,
          kind: raw.kind,
          boughtOnTurn: -1,
        });
      }
      room.game.version += 1;
      room.version = room.game.version;
      broadcastRoom(room, io);
      return;
    }
  });

  socket.on("disconnect", () => {
    const sp = socketPlayer.get(socket.id);
    if (sp) {
      const room = rooms.get(sp.roomCode);
      if (room) {
        const idx = findPlayerIndex(room, sp.secret);
        if (idx >= 0) {
          room.players[idx]!.socketIds.delete(socket.id);
          const stillConnected = room.players[idx]!.socketIds.size > 0;
          if (!stillConnected) {
            emitPlayerPresence(io, room.code, {
              type: "PLAYER_PRESENCE",
              event: "disconnected",
              playerIndex: idx,
              playerName: room.players[idx]!.name,
            });
          }
          if (!stillConnected && !room.game) {
            scheduleLobbyEvict(room, sp.secret, io);
          } else if (!stillConnected && room.game && isRoomUnattended(room)) {
            // Last human left a started game — reap it if nobody returns.
            scheduleAbandonedGameEvict(room);
          }
        }
      }
      socketPlayer.delete(socket.id);
    }
    const spectateCode = socketSpectator.get(socket.id);
    if (spectateCode) {
      socketSpectator.delete(socket.id);
      const room = rooms.get(spectateCode);
      if (room && room.spectators.delete(socket.id)) {
        broadcastRoom(room, io);
        if (room.game && isRoomUnattended(room)) {
          // Last spectator left a player-empty game — reap it if nobody returns.
          scheduleAbandonedGameEvict(room);
        }
      }
    }
  });
});

/** Drop persisted rooms (and any matching in-memory state) untouched for longer than 30 days. */
const STALE_ROOM_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const STALE_SWEEP_INTERVAL_MS = 60 * 60 * 1000;

function sweepStaleRooms(): void {
  const dropped = persistence.pruneOlderThan(Date.now() - STALE_ROOM_TTL_MS);
  if (dropped.length === 0) return;
  for (const code of dropped) {
    const room = rooms.get(code);
    if (!room) continue;
    clearBotDrainSchedule(room);
    clearPhaseTimersState(room);
    rooms.delete(code);
  }
  console.log(`[persistence] swept ${dropped.length} stale room(s) (>30d).`);
}

function restorePersistedRooms(): void {
  const saved = persistence.loadAllRooms();
  if (saved.length === 0) return;
  for (const p of saved) {
    try {
      const room = restoreRoomFromPersistence(p);
      rooms.set(room.code, room);
      broadcastRoom(room, io);
      // Post-restart nobody is connected yet; arm the grace timer so games no
      // one returns to are reaped rather than surviving until the 30-day sweep.
      // RECONNECT / SPECTATE_ROOM cancel it for players who do come back.
      if (room.game) scheduleAbandonedGameEvict(room);
    } catch (err) {
      console.warn(`[persistence] failed to restore room ${p.code}:`, err);
      persistence.deleteRoom(p.code);
    }
  }
  console.log(`Restored ${rooms.size} room(s) from disk.`);
}

sweepStaleRooms();
restorePersistedRooms();
setInterval(sweepStaleRooms, STALE_SWEEP_INTERVAL_MS).unref();

const HOST = process.env.HOST?.trim() || undefined;
httpServer.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST ?? "localhost"}:${PORT}`);
});
