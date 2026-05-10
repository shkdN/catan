import { Fragment, useCallback, useState } from "react";
import type { RefObject } from "react";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import type { Resource } from "@catan/shared";
import type { BoardGraph } from "@catan/engine";
import type { CardFlyEvent } from "../hooks/gameVisualDeltas/types";
import { ACCENT_RGB, CardFlight } from "./CardFlight";
import { ImpactSparkles } from "./ImpactSparkles";
import { PlusOneFloater } from "./PlusOneFloater";

type Props = {
  events: CardFlyEvent[];
  graph: BoardGraph;
  svgRef: RefObject<SVGSVGElement>;
  viewerIndex: number;
  flownEventIds: Set<string>;
  onCardTakeoff: (eventId: string) => void;
  onCardLanded: (eventId: string) => void;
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
  events,
  graph,
  svgRef,
  viewerIndex,
  flownEventIds,
  onCardTakeoff,
  onCardLanded,
}: Props) {
  const reduceMotion = useReducedMotion() ?? false;
  const [bursts, setBursts] = useState<Burst[]>([]);

  const handleDone = useCallback(
    (event: CardFlyEvent, impact: { center: Point; resource: Resource } | null) => {
      onCardLanded(event.id);
      if (event.to.kind === "player") {
        pulsePlayerDestination(event.to.player, event.resource, viewerIndex);
      }
      if (impact && !reduceMotion) {
        setBursts((prev) => [
          ...prev,
          {
            id: event.id,
            center: impact.center,
            resource: impact.resource,
            showPlusOne: event.to.kind === "player",
          },
        ]);
      }
    },
    [viewerIndex, reduceMotion, onCardLanded],
  );

  const removeBurst = useCallback((id: string) => {
    setBursts((prev) => prev.filter((b) => b.id !== id));
  }, []);

  if (events.length === 0 && bursts.length === 0) return null;

  return (
    <div className="card-fly-overlay" aria-hidden>
      <AnimatePresence>
        {events
          .filter((e) => !flownEventIds.has(e.id))
          .map((event) => (
            <CardFlight
              key={event.id}
              from={event.from}
              to={event.to}
              resource={event.resource}
              delayMs={event.delayMs}
              graph={graph}
              svgRef={svgRef}
              viewerIndex={viewerIndex}
              reduceMotion={reduceMotion}
              onTakeoff={() => onCardTakeoff(event.id)}
              onDone={(impact) => handleDone(event, impact)}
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
