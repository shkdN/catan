import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { GameState } from "@catan/engine";

function formatMatchDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function useMatchDuration(game: GameState | null): string {
  const [matchStartedAtMs, setMatchStartedAtMs] = useState<number | null>(null);
  const [frozenElapsedMs, setFrozenElapsedMs] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  useLayoutEffect(() => {
    if (!game) {
      setMatchStartedAtMs(null);
      setFrozenElapsedMs(null);
      return;
    }
    setMatchStartedAtMs((prev) => prev ?? Date.now());
  }, [game]);

  useLayoutEffect(() => {
    if (!game || game.phase !== "ENDED" || matchStartedAtMs === null) return;
    setFrozenElapsedMs((prev) => prev ?? Date.now() - matchStartedAtMs);
  }, [game, game?.phase, matchStartedAtMs]);

  useEffect(() => {
    if (!game || game.phase === "ENDED") return;
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [game, game?.phase]);

  return useMemo(() => {
    if (!game || matchStartedAtMs === null) return "0:00";
    const ms =
      game.phase === "ENDED" && frozenElapsedMs !== null
        ? frozenElapsedMs
        : Date.now() - matchStartedAtMs;
    return formatMatchDuration(Math.max(0, ms));
  }, [game, matchStartedAtMs, frozenElapsedMs, tick]);
}
