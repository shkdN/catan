import { memo, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import type { Easing } from "framer-motion";
import type { Resource } from "@catan/shared";
import { ResourceStack } from "./ResourceStack";
import type { Point } from "./cardFlight/resolveFlightPoints";

type Props = {
  fromPoint: Point;
  toPoint: Point;
  resource: Resource;
  delayMs: number;
  reduceMotion: boolean;
  onTakeoff: () => void;
  onDone: (impact: { center: Point; resource: Resource } | null) => void;
};

const FLIGHT_DURATION_S = 1.55;
const FLIGHT_EASE: [number, number, number, number] = [0.32, 0.0, 0.22, 1.0];
const EXIT_TRANSITION = { duration: 0.18 };

export const ACCENT_RGB: Record<Resource, string> = {
  wood: "120, 168, 78",
  brick: "208, 100, 56",
  sheep: "210, 224, 142",
  wheat: "248, 200, 90",
  ore: "150, 158, 170",
};

export const centerTransform = (_: unknown, generated: string) =>
  `translate(-50%, -50%) ${generated}`.trim();

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function CardFlightInner({
  fromPoint,
  toPoint,
  resource,
  delayMs,
  reduceMotion,
  onTakeoff,
  onDone,
}: Props) {
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onTakeoffRef = useRef(onTakeoff);
  onTakeoffRef.current = onTakeoff;

  useEffect(() => {
    if (!reduceMotion) return;
    onTakeoffRef.current();
    const t = window.setTimeout(
      () => onDoneRef.current({ center: toPoint, resource }),
      0,
    );
    return () => window.clearTimeout(t);
  }, [reduceMotion, toPoint, resource]);

  useEffect(() => {
    if (reduceMotion) return;
    if (delayMs <= 0) {
      onTakeoffRef.current();
      return;
    }
    const t = window.setTimeout(() => onTakeoffRef.current(), delayMs);
    return () => window.clearTimeout(t);
  }, [reduceMotion, delayMs]);

  if (reduceMotion) return null;

  const dx = toPoint.x - fromPoint.x;
  const dy = toPoint.y - fromPoint.y;
  const distance = Math.hypot(dx, dy);
  const lift = clamp(140 + distance * 0.22, 140, 320);
  const midX = dx * 0.5;
  const midY = dy * 0.5 - lift;

  const rgb = ACCENT_RGB[resource];
  const delaySec = delayMs / 1000;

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

  const shineDuration = 0.55;
  const shineDelay = delaySec + FLIGHT_DURATION_S * 0.5 - shineDuration * 0.5;

  return (
    <>
      <motion.div
        className="card-fly-card"
        style={{ left: fromPoint.x, top: fromPoint.y }}
        initial={{
          x: 0,
          y: 0,
          filter: `drop-shadow(0 6px 8px rgba(0,0,0,0.30)) drop-shadow(0 0 0px rgba(${rgb},0))`,
        }}
        animate={arcAnimate}
        exit={{ opacity: 0, transition: EXIT_TRANSITION }}
        transformTemplate={centerTransform}
        transition={arcTransition}
        onAnimationComplete={() => onDoneRef.current({ center: toPoint, resource })}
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
  return (
    prev.fromPoint.x === next.fromPoint.x &&
    prev.fromPoint.y === next.fromPoint.y &&
    prev.toPoint.x === next.toPoint.x &&
    prev.toPoint.y === next.toPoint.y &&
    prev.resource === next.resource &&
    prev.delayMs === next.delayMs &&
    prev.reduceMotion === next.reduceMotion
  );
});
