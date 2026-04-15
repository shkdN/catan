import { createGameState, applyCommand, gameStateToJson } from "@catan/engine";
import type { GameCommand, PublicRoomSummary, WireClientMessage, WireServerMessage } from "@catan/shared";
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

type Player = {
  secret: string;
  name: string;
  socketIds: Set<string>;
};

type Room = {
  code: string;
  hostSecret: string;
  players: Player[];
  game: import("@catan/engine").GameState | null;
  version: number;
  isPublic: boolean;
  /** Host lobby setting; caps joins and must match START_GAME playerCount. */
  expectedPlayerCount: 2 | 3 | 4;
  /** Host lobby setting; must match START_GAME victoryPointsToWin (sanitized). */
  victoryPointsToWin: number;
};

const rooms = new Map<string, Room>();
const socketPlayer = new Map<
  string,
  { roomCode: string; secret: string }
>();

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
  if (room.players.length === 0) {
    rooms.delete(roomCode);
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

function randomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)]!;
  return s;
}

function randomSecret(): string {
  return randomBytes(16).toString("hex");
}

function broadcastRoom(room: Room, io: Server): void {
  const raw = room.game ? gameStateToJson(room.game) : null;
  const playerNames = room.players.map((p) => p.name);
  const msg: WireServerMessage = {
    type: "STATE",
    state: raw,
    version: room.version,
    playerNames,
    roomPublic: room.isPublic,
    roomExpectedPlayers: room.game ? undefined : room.expectedPlayerCount,
    roomVictoryPointsToWin: room.game ? undefined : room.victoryPointsToWin,
  };
  for (const p of room.players) {
    for (const sid of p.socketIds) io.to(sid).emit("msg", msg);
  }
}

function emitPlayerPresence(io: Server, roomCode: string, msg: Extract<WireServerMessage, { type: "PLAYER_PRESENCE" }>): void {
  io.to(roomCode).emit("msg", msg);
}

function findPlayerIndex(room: Room, secret: string): number {
  return room.players.findIndex((p) => p.secret === secret);
}

const app = express();
app.use(cors({ origin: corsOrigin }));
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

if (staticRootEnv) {
  const resolved = path.resolve(staticRootEnv);
  app.use(express.static(resolved));
  app.get("*", (_req, res) => {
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

    if (raw.type === "CREATE_ROOM") {
      let code = randomCode();
      while (rooms.has(code)) code = randomCode();
      const hostSecret = randomSecret();
      const room: Room = {
        code,
        hostSecret,
        players: [{ secret: hostSecret, name: raw.playerName, socketIds: new Set([socket.id]) }],
        game: null,
        version: 0,
        isPublic: Boolean(raw.isPublic),
        expectedPlayerCount: 4,
        victoryPointsToWin: 10,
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
          code: "ROOM_NOT_FOUND",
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
      room.players.push({ secret, name: raw.playerName, socketIds: new Set([socket.id]) });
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
      for (const r of rooms.values()) {
        if (!r.isPublic || r.game || r.players.length >= r.expectedPlayerCount) continue;
        roomsList.push({
          code: r.code,
          players: r.players.length,
          maxPlayers: r.expectedPlayerCount,
          hostName: r.players[0]?.name || "Host",
        });
      }
      roomsList.sort((a, b) => a.code.localeCompare(b.code));
      socket.emit("msg", { type: "PUBLIC_ROOMS", rooms: roomsList } satisfies WireServerMessage);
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
      if (n !== 2 && n !== 3 && n !== 4) return;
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
      room.game = null;
      room.version += 1;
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
        room.game = createGameState(
          c.playerCount,
          c.boardSeed ?? Date.now() % 1_000_000_000,
          c.beginnerMap ?? false,
          room.victoryPointsToWin,
        );
        room.version = 1;
        broadcastRoom(room, io);
        return;
      }

      if (!room.game) {
        socket.emit("msg", { type: "ERROR", code: "INVALID_COMMAND", message: "No game" } satisfies WireServerMessage);
        return;
      }

      const result = applyCommand(room.game, playerIndex, raw.command);
      if (!result.ok) {
        socket.emit("msg", {
          type: "ERROR",
          code: "ILLEGAL_MOVE",
          message: result.error,
        } satisfies WireServerMessage);
        return;
      }
      room.game = result.value.state;
      room.version = room.game.version;
      broadcastRoom(room, io);
    }
  });

  socket.on("disconnect", () => {
    const sp = socketPlayer.get(socket.id);
    if (!sp) return;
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
        }
      }
    }
    socketPlayer.delete(socket.id);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Catan server http://localhost:${PORT}`);
});
