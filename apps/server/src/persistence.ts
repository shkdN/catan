import Database from "better-sqlite3";
import path from "path";
import { gameStateFromJson, gameStateToJson } from "@catan/engine";
import type { GameState, SerializedGameState } from "@catan/engine";
import type { BotDifficulty, PlayerColorIndex } from "@catan/shared";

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
  expectedPlayerCount: 2 | 3 | 4;
  victoryPointsToWin: number;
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
 * Disk-backed persistence so an in-progress match survives a server restart.
 * Set GLASSWICK_DB_PATH=:memory: (or GLASSWICK_NO_PERSIST=1) to skip disk I/O.
 */
export function createPersistence(): Persistence {
  if (process.env.GLASSWICK_NO_PERSIST === "1") {
    return {
      saveRoom: () => {},
      deleteRoom: () => {},
      loadAllRooms: () => [],
      pruneOlderThan: () => [],
      hydrateGame: gameStateFromJson,
      close: () => {},
    };
  }

  const dbPath =
    process.env.GLASSWICK_DB_PATH?.trim() ||
    path.resolve(process.cwd(), "glasswick.db");

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  const upsert = db.prepare(
    `INSERT INTO rooms (code, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(code) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  );
  const del = db.prepare(`DELETE FROM rooms WHERE code = ?`);
  const selectAll = db.prepare(`SELECT data FROM rooms ORDER BY updated_at ASC`);
  const selectStaleCodes = db.prepare(`SELECT code FROM rooms WHERE updated_at < ?`);
  const deleteStale = db.prepare(`DELETE FROM rooms WHERE updated_at < ?`);

  return {
    saveRoom(room) {
      try {
        const persisted: PersistedRoom = {
          ...room,
          game: room.game ? gameStateToJson(room.game) : null,
        };
        upsert.run(room.code, JSON.stringify(persisted), Date.now());
      } catch (err) {
        console.warn(`[persistence] saveRoom failed for ${room.code}:`, err);
      }
    },
    deleteRoom(code) {
      try {
        del.run(code);
      } catch (err) {
        console.warn(`[persistence] deleteRoom failed for ${code}:`, err);
      }
    },
    loadAllRooms() {
      try {
        const rows = selectAll.all() as { data: string }[];
        const out: PersistedRoom[] = [];
        for (const row of rows) {
          try {
            out.push(JSON.parse(row.data) as PersistedRoom);
          } catch (err) {
            console.warn(`[persistence] skipping unparsable row:`, err);
          }
        }
        return out;
      } catch (err) {
        console.warn(`[persistence] loadAllRooms failed:`, err);
        return [];
      }
    },
    pruneOlderThan(cutoffMs) {
      try {
        const rows = selectStaleCodes.all(cutoffMs) as { code: string }[];
        if (rows.length === 0) return [];
        deleteStale.run(cutoffMs);
        return rows.map((r) => r.code);
      } catch (err) {
        console.warn(`[persistence] pruneOlderThan failed:`, err);
        return [];
      }
    },
    hydrateGame: gameStateFromJson,
    close() {
      try {
        db.close();
      } catch {
        // best-effort
      }
    },
  };
}
