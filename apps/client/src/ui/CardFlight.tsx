import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { motion } from "framer-motion";
import type { Easing } from "framer-motion";
import type { Resource } from "@catan/shared";
import type { BoardGraph } from "@catan/engine";
import { hexCenterPixel } from "@catan/engine";
import { ResourceStack } from "./ResourceStack";
import type { FlyEndpoint } from "../hooks/gameVisualDeltas/types";

type Point = { x: number; y: number };

type Props = {
  from: FlyEndpoint;
  to: FlyEndpoint;
  resource: Resource;
  delayMs: number;
  graph: BoardGraph;
  svgRef: RefObject<SVGSVGElement>;
  viewerIndex: number;
  reduceMotion: boolean;
  onTakeoff: () => void;
  onDone: (impact: { center: Point; resource: Resource } | null) => void;
};

const FLIGHT_DURATION_S = 1.55;
const FLIGHT_EASE: [number, number, number, number] = [0.32, 0.0, 0.22, 1.0];
const TRAIL_LAG_S = 0.13;
const HEX_SIZE = 72;

export const ACCENT_RGB: Record<Resource, string> = {
  wood: "120, 168, 78",
  brick: "208, 100, 56",
  sheep: "210, 224, 142",
  wheat: "248, 200, 90",
  ore: "150, 158, 170",
};

export const centerTransform = (_: unknown, generated: string) =>
  `translate(-50%, -50%) ${generated}`.trim();

function svgPointToViewport(svg: SVGSVGElement, x: number, y: number): Point | null {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const p = svg.createSVGPoint();
  p.x = x;
  p.y = y;
  const t = p.matrixTransform(ctm);
  return { x: t.x, y: t.y };
}

function elementCenter(el: Element | null): Point | null {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function resolvePlayerPoint(player: number, resource: Resource, viewerIndex: number): Point | null {
  if (player === viewerIndex) {
    const stack = document.querySelector(
      `.resource-strip--bar .resource-stack--${resource}`,
    );
    return (
      elementCenter(stack) ?? elementCenter(document.querySelector(".resource-strip-bar-wrap"))
    );
  }
  const card = document.querySelector(`.player-roster-card[data-player-index="${player}"]`);
  if (!card) return null;
  return elementCenter(card.querySelector(".player-roster-stat")) ?? elementCenter(card);
}

function resolveBankPoint(resource: Resource): Point | null {
  const stack = document.querySelector(`.bank-strip .resource-stack--${resource}`);
  return elementCenter(stack) ?? elementCenter(document.querySelector(".bank-strip"));
}

function resolveHexPoint(graph: BoardGraph, svg: SVGSVGElement, hexId: number): Point | null {
  const center = hexCenterPixel(graph, hexId, HEX_SIZE);
  return svgPointToViewport(svg, center.x, center.y);
}

function resolveEndpoint(
  endpoint: FlyEndpoint,
  resource: Resource,
  viewerIndex: number,
  svg: SVGSVGElement,
  graph: BoardGraph,
): Point | null {
  switch (endpoint.kind) {
    case "hex":
      return resolveHexPoint(graph, svg, endpoint.hexId);
    case "player":
      return resolvePlayerPoint(endpoint.player, resource, viewerIndex);
    case "bank":
      return resolveBankPoint(resource);
  }
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function CardFlightInner({
  from,
  to,
  resource,
  delayMs,
  graph,
  svgRef,
  viewerIndex,
  reduceMotion,
  onTakeoff,
  onDone,
}: Props) {
  const [coords, setCoords] = useState<{ from: Point; to: Point } | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onTakeoffRef = useRef(onTakeoff);
  onTakeoffRef.current = onTakeoff;

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) {
      onTakeoffRef.current();
      onDoneRef.current(null);
      return;
    }
    const fromPt = resolveEndpoint(from, resource, viewerIndex, svg, graph);
    const toPt = resolveEndpoint(to, resource, viewerIndex, svg, graph);
    if (!fromPt || !toPt) {
      onTakeoffRef.current();
      onDoneRef.current(toPt ? { center: toPt, resource } : null);
      return;
    }
    setCoords((prev) => {
      if (
        prev &&
        prev.from.x === fromPt.x &&
        prev.from.y === fromPt.y &&
        prev.to.x === toPt.x &&
        prev.to.y === toPt.y
      ) {
        return prev;
      }
      return { from: fromPt, to: toPt };
    });
  }, [graph, from, to, resource, viewerIndex, svgRef]);

  useEffect(() => {
    const onResize = () => {
      onTakeoffRef.current();
      onDoneRef.current(null);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!reduceMotion) return;
    if (!coords) return;
    onTakeoffRef.current();
    const t = window.setTimeout(() => onDoneRef.current({ center: coords.to, resource }), 0);
    return () => window.clearTimeout(t);
  }, [reduceMotion, coords, resource]);

  // Mark takeoff exactly when the card visually lifts (after the staggered delay).
  useEffect(() => {
    if (reduceMotion) return;
    if (!coords) return;
    if (delayMs <= 0) {
      onTakeoffRef.current();
      return;
    }
    const t = window.setTimeout(() => onTakeoffRef.current(), delayMs);
    return () => window.clearTimeout(t);
  }, [reduceMotion, coords, delayMs]);

  if (!coords || reduceMotion) return null;

  const dx = coords.to.x - coords.from.x;
  const dy = coords.to.y - coords.from.y;
  const distance = Math.hypot(dx, dy);
  const lift = clamp(140 + distance * 0.22, 140, 320);
  const midX = dx * 0.5;
  const midY = dy * 0.5 - lift;

  const rgb = ACCENT_RGB[resource];
  const delaySec = delayMs / 1000;
  const trailDelaySec = delaySec + TRAIL_LAG_S;

  const arcTimes = [0, 0.07, 0.18, 0.50, 0.86, 1];

  const arcAnimate = {
    x: [0, dx * -0.02, dx * 0.12, midX, dx * 0.88, dx],
    y: [0, 14, -lift * 0.45, midY, dy - lift * 0.10, dy],
    filter: [
      `drop-shadow(0 6px 8px rgba(0,0,0,0.30)) drop-shadow(0 0 0px rgba(${rgb},0))`,
      `drop-shadow(0 4px 5px rgba(0,0,0,0.40)) drop-shadow(0 0 6px rgba(${rgb},0.25))`,
      `drop-shadow(0 18px 22px rgba(0,0,0,0.45)) drop-shadow(0 0 18px rgba(${rgb},0.50))`,
      `drop-shadow(0 36px 42px rgba(0,0,0,0.55)) drop-shadow(0 0 32px rgba(${rgb},0.70))`,
      `drop-shadow(0 18px 22px rgba(0,0,0,0.50)) drop-shadow(0 0 16px rgba(${rgb},0.40))`,
      `drop-shadow(0 6px 8px rgba(0,0,0,0.45)) drop-shadow(0 0 0px rgba(${rgb},0))`,
    ],
  };

  const arcTransition = {
    duration: FLIGHT_DURATION_S,
    ease: FLIGHT_EASE,
    delay: delaySec,
    times: arcTimes,
  };

  const poseEase: Easing[] = ["easeOut", "easeOut", "easeInOut", "easeIn", "easeIn"];

  const poseAnimate = {
    scale: [0.30, 0.55, 1.15, 1.32, 1.18, 1.05],
    rotate: [-12, 6, -3, 4, 2, 0],
    rotateY: [0, -10, -18, -10, -4, 0],
    opacity: [0, 0.7, 1, 1, 1, 0],
  };

  const poseTransition = {
    duration: FLIGHT_DURATION_S,
    delay: delaySec,
    times: arcTimes,
    ease: poseEase,
  };

  const trailPoseAnimate = {
    scale: [0.30, 0.50, 1.05, 1.22, 1.10, 0.55],
    rotate: [-10, 4, -2, 3, 1, 0],
    rotateY: [0, -8, -14, -7, -3, 0],
    opacity: [0, 0.40, 0.58, 0.62, 0.42, 0],
  };

  const shineDuration = 0.55;
  const shineDelay = delaySec + FLIGHT_DURATION_S * 0.5 - shineDuration * 0.5;

  return (
    <>
      <motion.div
        className="card-fly-trail"
        style={{ left: coords.from.x, top: coords.from.y }}
        initial={{ x: 0, y: 0 }}
        animate={{
          x: [0, dx * -0.02, dx * 0.12, midX, dx * 0.88, dx],
          y: [0, 14, -lift * 0.45, midY, dy - lift * 0.10, dy],
        }}
        transformTemplate={centerTransform}
        transition={{
          duration: FLIGHT_DURATION_S,
          ease: FLIGHT_EASE,
          delay: trailDelaySec,
          times: arcTimes,
        }}
      >
        <motion.div
          className="card-fly-trail-pose"
          style={{ "--trailGlow": rgb } as React.CSSProperties}
          initial={{ scale: 0.30, opacity: 0, rotate: -10, rotateY: 0 }}
          animate={trailPoseAnimate}
          transition={{
            duration: FLIGHT_DURATION_S,
            delay: trailDelaySec,
            times: arcTimes,
            ease: "linear",
          }}
        >
          <ResourceStack resource={resource} count={1} size="sm" showBadge={false} />
        </motion.div>
      </motion.div>

      <motion.div
        className="card-fly-card"
        style={{ left: coords.from.x, top: coords.from.y }}
        initial={{
          x: 0,
          y: 0,
          filter: `drop-shadow(0 6px 8px rgba(0,0,0,0.30)) drop-shadow(0 0 0px rgba(${rgb},0))`,
        }}
        animate={arcAnimate}
        transformTemplate={centerTransform}
        transition={arcTransition}
        onAnimationComplete={() => onDoneRef.current({ center: coords.to, resource })}
      >
        <motion.div
          className="card-fly-pose"
          initial={{ scale: 0.30, opacity: 0, rotate: -12, rotateY: 0 }}
          animate={poseAnimate}
          transition={poseTransition}
        >
          <ResourceStack resource={resource} count={1} size="sm" showBadge={false} />
          <motion.span
            className="card-fly-shine"
            initial={{ x: "-110%" }}
            animate={{ x: ["-110%", "130%"] }}
            transition={{
              duration: shineDuration,
              delay: shineDelay,
              ease: "linear",
            }}
          />
        </motion.div>
      </motion.div>
    </>
  );
}

export const CardFlight = memo(CardFlightInner, (prev, next) => {
  // Callbacks (onDone/onTakeoff) are intentionally excluded — they're consumed via refs.
  return (
    prev.from === next.from &&
    prev.to === next.to &&
    prev.resource === next.resource &&
    prev.delayMs === next.delayMs &&
    prev.graph === next.graph &&
    prev.svgRef === next.svgRef &&
    prev.viewerIndex === next.viewerIndex &&
    prev.reduceMotion === next.reduceMotion
  );
});
