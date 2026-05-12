import { Fragment, useCallback, useState } from "react";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import type { Resource } from "@catan/shared";
import { ACCENT_RGB, CardFlight } from "./CardFlight";
import { ImpactSparkles } from "./ImpactSparkles";
import { PlusOneFloater } from "./PlusOneFloater";
import type { ManagedFlight } from "./cardFlight/useCardFlightManager";

type Props = {
  flights: ManagedFlight[];
  viewerIndex: number;
  onCardTakeoff: (id: string) => void;
  onCardLanded: (id: string) => void;
};

type Point = { x: number; y: number };

type Burst = {
  id: string;
  center: Point;
  resource: Resource;
  showPlusOne: boolean;
};

const ACCENT: Record<Resource, string> = {
  wood: "#3d6028",
  brick: "#9a4520",
  sheep: "#a8c87a",
  wheat: "#c98e3a",
  ore: "#5e6670",
};

const RECEIVE_DURATION_MS = 720;

const pulseTimers = new WeakMap<HTMLElement, number>();

function pulsePlayerDestination(
  player: number,
  resource: Resource,
  viewerIndex: number,
): void {
  const target =
    player === viewerIndex
      ? document.querySelector(`.resource-strip--bar .resource-stack--${resource}`) ??
        document.querySelector(".resource-strip-bar-wrap")
      : document.querySelector(`.player-roster-card[data-player-index="${player}"]`);
  if (!(target instanceof HTMLElement)) return;
  const existing = pulseTimers.get(target);
  if (existing != null) window.clearTimeout(existing);
  target.classList.remove("is-receiving");
  target.style.setProperty("--receive-rgb", ACCENT_RGB[resource]);
  void target.offsetWidth;
  target.classList.add("is-receiving");
  const id = window.setTimeout(() => {
    target.classList.remove("is-receiving");
    pulseTimers.delete(target);
  }, RECEIVE_DURATION_MS);
  pulseTimers.set(target, id);
}

export function CardFlyOverlay({
  flights,
  viewerIndex,
  onCardTakeoff,
  onCardLanded,
}: Props) {
  const reduceMotion = useReducedMotion() ?? false;
  const [bursts, setBursts] = useState<Burst[]>([]);

  const handleDone = useCallback(
    (flight: ManagedFlight, impact: { center: Point; resource: Resource } | null) => {
      onCardLanded(flight.id);
      if (flight.to.kind === "player") {
        pulsePlayerDestination(flight.to.player, flight.resource, viewerIndex);
      }
      if (impact && !reduceMotion) {
        setBursts((prev) => [
          ...prev,
          {
            id: flight.id,
            center: impact.center,
            resource: impact.resource,
            showPlusOne: flight.to.kind === "player",
          },
        ]);
      }
    },
    [viewerIndex, reduceMotion, onCardLanded],
  );

  const removeBurst = useCallback((id: string) => {
    setBursts((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const inflightFlights = flights.filter((f) => f.status === "inflight");

  if (inflightFlights.length === 0 && bursts.length === 0) return null;

  return (
    <div className="card-fly-overlay" aria-hidden>
      <AnimatePresence>
        {inflightFlights.map((flight) => (
          <CardFlight
            key={flight.id}
            fromPoint={flight.fromPoint}
            toPoint={flight.toPoint}
            resource={flight.resource}
            delayMs={flight.delayMs}
            reduceMotion={reduceMotion}
            onTakeoff={() => onCardTakeoff(flight.id)}
            onDone={(impact) => handleDone(flight, impact)}
          />
        ))}
      </AnimatePresence>
      {bursts.map((b) => (
        <Fragment key={`burst-${b.id}`}>
          <ImpactSparkles
            center={b.center}
            accentColor={ACCENT[b.resource]}
            accentRgb={ACCENT_RGB[b.resource]}
            onDone={b.showPlusOne ? undefined : () => removeBurst(b.id)}
          />
          {b.showPlusOne ? (
            <PlusOneFloater
              center={b.center}
              accentRgb={ACCENT_RGB[b.resource]}
              onDone={() => removeBurst(b.id)}
            />
          ) : null}
        </Fragment>
      ))}
    </div>
  );
}
