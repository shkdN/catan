import { useEffect, useState } from "react";

export function useTurnCountdown(deadlineMs: number | null, pausedLeftMs: number | null): number | null {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (deadlineMs != null && pausedLeftMs == null) {
      const id = window.setInterval(() => setTick((t) => t + 1), 250);
      return () => window.clearInterval(id);
    }
    setTick(0);
  }, [deadlineMs, pausedLeftMs]);
  if (pausedLeftMs != null) return Math.max(0, Math.ceil(pausedLeftMs / 1000));
  if (deadlineMs == null) return null;
  void tick;
  return Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
}
