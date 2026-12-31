import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from "node:fs";
import path from "node:path";
import { gameStateFromJson, gameStateToJson } from "@catan/engine";
import type { GameState, SerializedGameState } from "@catan/engine";
import type {
  BotDifficulty,
  FogCoverage,
  FogVisibility,
  GameMode,
  MapVariant,
  PlayerColorIndex,
  PlayerCount,
  TerrainMode,
} from "@catan/shared";

export type PersistedPlayer = {
  secret: string;
  name: string;
  colorIndex: PlayerColorIndex;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
};

export type PersistedRoom = {
  code: string;
  hostSecret: string;
  players: PersistedPlayer[];
  game: SerializedGameState | null;
  version: number;
  isPublic: boolean;
  expectedPlayerCount: PlayerCount;
  victoryPointsToWin: number;
  /** Optional for back-compat with snapshots written before fog-of-war. */
  gameMode?: GameMode;
  /** Optional for back-compat with snapshots written before the fog-coverage split. */
  fogCoverage?: FogCoverage;
  /** Optional for back-compat with snapshots written before personal fog. */
  fogVisibility?: FogVisibility;
  /** Optional for back-compat with snapshots written before selectable maps. */
  mapVariant?: MapVariant;
  /** Optional for back-compat with snapshots written before selectable maps. */
  terrainMode?: TerrainMode;
  /** Optional for back-compat with snapshots written before Crazy-numbers was room-shared. */
  crazyNumbers?: boolean;
  /** Optional for back-compat with snapshots written before Crazy-numbers was room-shared. */
  crazyNumbersEvery?: number;
  rollPhaseSecondsPerTurn: number | null;
  mainPhaseSecondsPerTurn: number | null;
  discardPhaseSecondsPerTurn: number | null;
  rollTimerDeadlineMs: number | null;
  rollTimerPausedLeftMs: number | null;
  rollTimerAnchorKey: string | null;
  mainTimerDeadlineMs: number | null;
  mainTimerPausedLeftMs: number | null;
  mainTimerAnchorKey: string | null;
  discardTimerDeadlineMs: number | null;
  discardTimerPausedLeftMs: number | null;
  discardTimerAnchorKey: string | null;
  botTradeDeadlineMs: number | null;
  botLastOfferTurnKey: string | null;
  matchStartedAtMs: number | null;
  matchEndedAtMs: number | null;
};

type RoomSnapshotInput = Omit<PersistedRoom, "game"> & { game: GameState | null };

export type Persistence = {
  saveRoom: (room: RoomSnapshotInput) => void;
  deleteRoom: (code: string) => void;
  loadAllRooms: () => PersistedRoom[];
  /** Delete rooms whose updated_at is older than `cutoffMs`. Returns the codes that were dropped. */
  pruneOlderThan: (cutoffMs: number) => string[];
  hydrateGame: (raw: SerializedGameState) => GameState;
  close: () => void;
};

/**
 * On-disk file format. We keep `updatedAt` per row so `pruneOlderThan` works
 * the same as the SQLite schema this module replaced. Rooms are stored as a
 * map keyed by code so saves are O(1).
 */
type FileShape = {
  rooms: Record<string, { updatedAt: number; data: PersistedRoom }>;
};

function emptyFile(): FileShape {
  return { rooms: {} };
}

function parseFile(raw: string): FileShape | null {
  try {
    const obj = JSON.parse(raw) as unknown;
    if (!obj || typeof obj !== "object") return null;
    const rooms = (obj as { rooms?: unknown }).rooms;
    if (!rooms || typeof rooms !== "object") return null;
    /** Light validation; deeper validation is on a per-room basis at load. */
    return { rooms: rooms as FileShape["rooms"] };
  } catch {
    return null;
  }
}

/**
 * Atomic write: write to `<path>.tmp`, fsync, rename to `<path>`. The rename
 * is atomic on every modern filesystem we'd plausibly hit, so a crash
 * mid-write leaves either the old or the new file intact — never a partial.
 */
function atomicWrite(filePath: string, contents: string): void {
  const dir = path.dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  const fd = openSync(tmpPath, "w");
  try {
    writeSync(fd, contents);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(tmpPath, filePath);
}

function loadFile(filePath: string): FileShape {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8");
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return emptyFile();
    console.warn(`[persistence] failed to read ${filePath}:`, err);
    return emptyFile();
  }
  const parsed = parseFile(raw);
  if (!parsed) {
    /**
     * Most likely scenario: the file was a SQLite database (binary) before
     * we switched away from better-sqlite3. Log once and start clean — any
     * active games at the time of upgrade are lost, but the file itself is
     * just a cache of resumable rooms.
     */
    console.warn(
      `[persistence] ${filePath} is not parseable JSON — starting with an empty room cache.`,
    );
    return emptyFile();
  }
  return parsed;
}

/**
 * Disk-backed persistence so an in-progress match survives a server restart.
 * Set CATAN_NO_PERSIST=1 to skip disk I/O entirely.
 *
 * Storage backend: a single JSON file at CATAN_DB_PATH (default
 * ./catan.db). One file rather than per-room files keeps the read path
 * trivial; the working set (a handful of rooms, ~1 KB each) is tiny enough
 * that whole-file rewrites are cheap on every save.
 */
export function createPersistence(): Persistence {
  if (process.env.CATAN_NO_PERSIST === "1") {
    return {
      saveRoom: () => {},
      deleteRoom: () => {},
      loadAllRooms: () => [],
      pruneOlderThan: () => [],
      hydrateGame: gameStateFromJson,
      close: () => {},
    };
  }

  const filePath =
    process.env.CATAN_DB_PATH?.trim() ||
    path.resolve(process.cwd(), "catan.db");

  /** In-memory cache; the JSON file mirrors it on every mutation. */
  const state: FileShape = loadFile(filePath);

  function flush(): void {
    try {
      atomicWrite(filePath, JSON.stringify(state));
    } catch (err) {
      console.warn(`[persistence] flush failed for ${filePath}:`, err);
    }
  }

  return {
    saveRoom(room) {
      try {
        const persisted: PersistedRoom = {
          ...room,
          game: room.game ? gameStateToJson(room.game) : null,
        };
        state.rooms[room.code] = { updatedAt: Date.now(), data: persisted };
        flush();
      } catch (err) {
        console.warn(`[persistence] saveRoom failed for ${room.code}:`, err);
      }
    },
    deleteRoom(code) {
      try {
        if (!(code in state.rooms)) return;
        delete state.rooms[code];
        flush();
      } catch (err) {
        console.warn(`[persistence] deleteRoom failed for ${code}:`, err);
      }
    },
    loadAllRooms() {
      const out: PersistedRoom[] = [];
      const entries = Object.values(state.rooms);
      entries.sort((a, b) => a.updatedAt - b.updatedAt);
      for (const row of entries) {
        try {
          out.push(row.data);
        } catch (err) {
          console.warn(`[persistence] skipping unloadable row:`, err);
        }
      }
      return out;
    },
    pruneOlderThan(cutoffMs) {
      const dropped: string[] = [];
      for (const [code, row] of Object.entries(state.rooms)) {
        if (row.updatedAt < cutoffMs) {
          dropped.push(code);
          delete state.rooms[code];
        }
      }
      if (dropped.length > 0) flush();
      return dropped;
    },
    hydrateGame: gameStateFromJson,
    close() {
      /** No persistent file handle to release with this backend. */
    },
  };
}
