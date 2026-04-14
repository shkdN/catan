import { createGameState, applyCommand, gameStateToJson } from "@catan/engine";
import type { GameCommand, PublicRoomSummary, WireClientMessage, WireServerMessage } from "@catan/shared";
import cors from "cors";
import express from "express";
import { createServer } from "http";
import { randomBytes } from "crypto";
import { Server } from "socket.io";

const PORT = Number(process.env.PORT) || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";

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
};

const rooms = new Map<string, Room>();
const socketPlayer = new Map<
  string,
  { roomCode: string; secret: string }
>();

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
  };
  for (const p of room.players) {
    for (const sid of p.socketIds) io.to(sid).emit("msg", msg);
  }
}

function findPlayerIndex(room: Room, secret: string): number {
  return room.players.findIndex((p) => p.secret === secret);
}

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: CLIENT_ORIGIN, methods: ["GET", "POST"] },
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

    if (raw.type === "JOIN_ROOM") {
      const room = rooms.get(raw.roomCode.toUpperCase());
      if (!room || room.game) {
        socket.emit("msg", { type: "ERROR", code: "ROOM_NOT_FOUND", message: "Room" } satisfies WireServerMessage);
        return;
      }
      if (room.players.length >= 4) {
        socket.emit("msg", { type: "ERROR", code: "ROOM_NOT_FOUND", message: "Full" } satisfies WireServerMessage);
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
        socket.emit("msg", { type: "ERROR", code: "ROOM_NOT_FOUND", message: "Room" } satisfies WireServerMessage);
        return;
      }
      const idx = findPlayerIndex(room, raw.playerSecret);
      if (idx < 0) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Bad secret" } satisfies WireServerMessage);
        return;
      }
      room.players[idx]!.socketIds.add(socket.id);
      socketPlayer.set(socket.id, { roomCode: room.code, secret: raw.playerSecret });
      socket.join(room.code);
      socket.emit("msg", {
        type: "JOINED",
        roomCode: room.code,
        playerSecret: raw.playerSecret,
        playerIndex: idx,
      } satisfies import("@catan/shared").WireServerMessage);
      broadcastRoom(room, io);
      return;
    }

    if (raw.type === "LIST_PUBLIC_ROOMS") {
      const roomsList: PublicRoomSummary[] = [];
      for (const r of rooms.values()) {
        if (!r.isPublic || r.game || r.players.length >= 4) continue;
        roomsList.push({
          code: r.code,
          players: r.players.length,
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
        socket.emit("msg", { type: "ERROR", code: "ROOM_NOT_FOUND", message: "Room" } satisfies WireServerMessage);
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

    if (raw.type === "COMMAND") {
      const sp = socketPlayer.get(socket.id);
      if (!sp) {
        socket.emit("msg", { type: "ERROR", code: "NOT_IN_ROOM", message: "Join first" } satisfies WireServerMessage);
        return;
      }
      const room = rooms.get(sp.roomCode);
      if (!room) {
        socket.emit("msg", { type: "ERROR", code: "ROOM_NOT_FOUND", message: "Room" } satisfies WireServerMessage);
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
        if (room.players.length !== c.playerCount) {
          socket.emit("msg", {
            type: "ERROR",
            code: "INVALID_COMMAND",
            message: `Need exactly ${c.playerCount} players`,
          } satisfies WireServerMessage);
          return;
        }
        room.game = createGameState(
          c.playerCount,
          c.boardSeed ?? Date.now() % 1_000_000_000,
          c.beginnerMap ?? false,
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
      if (idx >= 0) room.players[idx]!.socketIds.delete(socket.id);
    }
    socketPlayer.delete(socket.id);
  });
});

app.get("/health", (_req, res) => res.json({ ok: true }));

httpServer.listen(PORT, () => {
  console.log(`Catan server http://localhost:${PORT}`);
});
