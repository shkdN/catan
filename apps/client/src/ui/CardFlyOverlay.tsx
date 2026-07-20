import { Fragment, useCallback, useState } from "react";
import { AnimatePresence } from "framer-motion";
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
  onCardPosition: (id: string, point: Point) => void;
};

type Point = { x: number; y: number };

type Burst = {
  id: string;
  center: Point;
  resource: Resource;
  revealed: boolean;
  showPlusOne: boolean;
};

const ACCENT: Record<Resource, string> = {
  wood: "#3d6028",
  brick: "#9a4520",
  sheep: "#a8c87a",
  wheat: "#c98e3a",
  ore: "#5e6670",
};

const NEUTRAL_ACCENT = "#8a7c66";
const NEUTRAL_ACCENT_RGB = "180, 168, 150";

const RECEIVE_DURATION_MS = 720;

const pulseTimers = new WeakMap<HTMLElement, number>();

function firstPulseTarget(selector: string): HTMLElement | null {
  for (const el of document.querySelectorAll(selector)) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.classList.contains("resource-stack--fly-anchor")) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    return el;
  }
  return null;
}

function pulsePlayerDestination(
  player: number,
  resource: Resource,
  viewerIndex: number,
  revealed: boolean,
): void {
  const target =
    revealed && player === viewerIndex
      ? firstPulseTarget(`.resource-strip--bar .resource-stack--${resource}`) ??
        firstPulseTarget(".resource-strip-bar-wrap")
      : firstPulseTarget(`.player-roster-card[data-player-index="${player}"]`);
  if (!(target instanceof HTMLElement)) return;
  const existing = pulseTimers.get(target);
  if (existing != null) window.clearTimeout(existing);
  target.classList.remove("is-receiving");
  target.style.setProperty(
    "--receive-rgb",
    revealed ? ACCENT_RGB[resource] : NEUTRAL_ACCENT_RGB,
  );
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
  onCardPosition,
}: Props) {
  const [bursts, setBursts] = useState<Burst[]>([]);

  const handleDone = useCallback(
    (flight: ManagedFlight, impact: { center: Point; resource: Resource } | null) => {
      onCardLanded(flight.id);
      if (flight.to.kind === "player") {
        pulsePlayerDestination(
          flight.to.player,
          flight.resource,
          viewerIndex,
          flight.revealed,
        );
      }
      if (impact) {
        setBursts((prev) => {
          // `handleDone` can fire more than once per flight id (StrictMode
          // re-mounts, rapid state churn). Bursts must stay unique by id —
          // React would otherwise warn about duplicate keys in the JSX map.
          const filtered = prev.filter((b) => b.id !== flight.id);
          return [
            ...filtered,
            {
              id: flight.id,
              center: impact.center,
              resource: impact.resource,
              revealed: flight.revealed,
              // Hidden flights skip the +1 floater so opponents don't get a count cue.
              showPlusOne: flight.revealed && flight.to.kind === "player",
            },
          ];
        });
      }
    },
    [viewerIndex, onCardLanded],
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
            revealed={flight.revealed}
            delayMs={flight.delayMs}
            noIntro={flight.noIntro}
            onTakeoff={() => onCardTakeoff(flight.id)}
            onDone={(impact) => handleDone(flight, impact)}
            onPositionSample={(p) => onCardPosition(flight.id, p)}
          />
        ))}
      </AnimatePresence>
      {bursts.map((b) => (
        <Fragment key={`burst-${b.id}`}>
          <ImpactSparkles
            center={b.center}
            accentColor={b.revealed ? ACCENT[b.resource] : NEUTRAL_ACCENT}
            accentRgb={b.revealed ? ACCENT_RGB[b.resource] : NEUTRAL_ACCENT_RGB}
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
