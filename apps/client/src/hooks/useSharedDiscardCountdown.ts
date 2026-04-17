import type { GameState } from "@catan/engine";
import { useTurnCountdown } from "./useTurnCountdown";

export function useSharedDiscardCountdown(
  phase: GameState["phase"],
  roomDiscardPhaseSecondsPerTurn: number | null,
  discardTimerDeadlineMs: number | null,
  discardTimerPausedLeftMs: number | null,
): number | null {
  const discardOn =
    phase === "DISCARD" &&
    roomDiscardPhaseSecondsPerTurn != null &&
    roomDiscardPhaseSecondsPerTurn > 0;
  const fromClock = useTurnCountdown(
    discardOn ? discardTimerDeadlineMs : null,
    discardOn ? discardTimerPausedLeftMs : null,
  );
  if (!discardOn) return null;
  if (fromClock !== null) return fromClock;
  return roomDiscardPhaseSecondsPerTurn;
}
