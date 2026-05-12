import { useCallback, useEffect, useRef, useState } from "react";
import type { CardFlyEvent } from "../../hooks/gameVisualDeltas/types";
import type { ResolvedFlight } from "./resolveFlightPoints";

export type FlightStatus = "inflight" | "landed";

export type ManagedFlight = ResolvedFlight & { status: FlightStatus };

const LANDED_LINGER_MS = 850;

export type CardFlightManager = {
  flights: ManagedFlight[];
  takenOffIds: Set<string>;
  enqueue: (
    batch: CardFlyEvent[],
    resolver: (event: CardFlyEvent) => ResolvedFlight | null,
  ) => void;
  markTakeoff: (id: string) => void;
  markLanded: (id: string) => void;
};

export function useCardFlightManager(): CardFlightManager {
  const [flights, setFlights] = useState<ManagedFlight[]>([]);
  const [takenOffIds, setTakenOffIds] = useState<Set<string>>(() => new Set());
  const lingerTimersRef = useRef<Map<string, number>>(new Map());
  const flightsRef = useRef<ManagedFlight[]>(flights);
  flightsRef.current = flights;

  useEffect(
    () => () => {
      lingerTimersRef.current.forEach((t) => window.clearTimeout(t));
      lingerTimersRef.current.clear();
    },
    [],
  );

  const enqueue = useCallback<CardFlightManager["enqueue"]>((batch, resolver) => {
    if (batch.length === 0) return;
    setFlights((cur) => {
      const haveIds = new Set(cur.map((f) => f.id));
      const additions: ManagedFlight[] = [];
      for (const ev of batch) {
        if (haveIds.has(ev.id)) continue;
        const resolved = resolver(ev);
        if (!resolved) continue;
        haveIds.add(ev.id);
        additions.push({ ...resolved, status: "inflight" });
      }
      if (additions.length === 0) return cur;
      return [...cur, ...additions];
    });
  }, []);

  const markTakeoff = useCallback<CardFlightManager["markTakeoff"]>((id) => {
    setTakenOffIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const markLanded = useCallback<CardFlightManager["markLanded"]>((id) => {
    setFlights((cur) => {
      let changed = false;
      const next: ManagedFlight[] = cur.map((f) => {
        if (f.id !== id || f.status === "landed") return f;
        changed = true;
        return { ...f, status: "landed" as const };
      });
      return changed ? next : cur;
    });
    if (lingerTimersRef.current.has(id)) return;
    const t = window.setTimeout(() => {
      setFlights((cur) => cur.filter((f) => f.id !== id));
      setTakenOffIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      lingerTimersRef.current.delete(id);
    }, LANDED_LINGER_MS);
    lingerTimersRef.current.set(id, t);
  }, []);

  useEffect(() => {
    const onResize = () => {
      for (const f of flightsRef.current) {
        if (f.status === "inflight") markLanded(f.id);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [markLanded]);

  return { flights, takenOffIds, enqueue, markTakeoff, markLanded };
}
