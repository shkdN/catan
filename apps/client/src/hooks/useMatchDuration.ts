import { useEffect, useMemo, useState } from "react";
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

export function useMatchDuration(
  game: GameState | null,
  matchStartedAtMs: number | null,
  matchEndedAtMs: number | null,
): string {
  const [tick, setTick] = useState(0);

  const isEnded = game?.phase === "ENDED" && matchEndedAtMs !== null;
  const shouldTick = game !== null && matchStartedAtMs !== null && !isEnded;

  useEffect(() => {
    if (!shouldTick) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [shouldTick]);

  return useMemo(() => {
    if (!game || matchStartedAtMs === null) return "0:00";
    const endMs = isEnded ? matchEndedAtMs! : Date.now();
    return formatMatchDuration(Math.max(0, endMs - matchStartedAtMs));
  }, [game, matchStartedAtMs, matchEndedAtMs, isEnded, tick]);
}
