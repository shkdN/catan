import { memo, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { centerTransform } from "./CardFlight";

type Point = { x: number; y: number };

type Props = {
  center: Point;
  accentColor: string;
  accentRgb: string;
  onDone?: () => void;
};

const SPARK_COUNT = 11;
const SPARK_DURATION_S = 0.62;
const FLASH_DURATION_S = 0.22;
const RING_DURATION_S = 0.55;

const SPARK_TIMES = [0, 0.30, 1];
const SPARK_EASE: [number, number, number, number] = [0.18, 0.68, 0.28, 1];

function ImpactSparklesInner({ center, accentColor, accentRgb, onDone }: Props) {
  const [seed] = useState(() => Math.floor(Math.random() * 0xffffffff));

  const sparks = useMemo(() => {
    const rng = mulberry32(seed);
    return Array.from({ length: SPARK_COUNT }, (_, i) => {
      const angle = ((Math.PI * 2) / SPARK_COUNT) * i + (rng() - 0.5) * 0.7;
      const distance = 40 + rng() * 46;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance;
      // Peak-distance keyframe at t=0.30 (matches scale/opacity peak).
      // Spark is ~55% of the way out at peak brightness, then drifts to full.
      return {
        i,
        midX: dx * 0.55,
        midY: dy * 0.55,
        dx,
        dy,
      };
    });
  }, [seed]);

  return (
    <>
      <motion.span
        className="card-fly-burst-flash"
        style={
          {
            left: center.x,
            top: center.y,
            "--flashColor": `rgba(${accentRgb}, 0.85)`,
          } as React.CSSProperties
        }
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: [0.2, 1.4, 1.7], opacity: [0, 1, 0] }}
        transformTemplate={centerTransform}
        transition={{
          duration: FLASH_DURATION_S,
          ease: [0.2, 0.7, 0.3, 1],
          times: [0, 0.32, 1],
        }}
      />
      <motion.span
        className="card-fly-burst-ring"
        style={
          {
            left: center.x,
            top: center.y,
            "--ringColor": `rgba(${accentRgb}, 0.85)`,
          } as React.CSSProperties
        }
        initial={{ scale: 0.15, opacity: 0 }}
        animate={{ scale: [0.15, 1.0, 2.4], opacity: [0, 0.85, 0] }}
        transformTemplate={centerTransform}
        transition={{
          duration: RING_DURATION_S,
          ease: [0.2, 0.6, 0.2, 1],
          times: [0, 0.25, 1],
        }}
      />
      {sparks.map((s, idx) => (
        <motion.span
          key={s.i}
          className="card-fly-spark"
          style={
            {
              left: center.x,
              top: center.y,
              "--sparkColor": accentColor,
            } as React.CSSProperties
          }
          initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
          animate={{
            x: [0, s.midX, s.dx],
            y: [0, s.midY, s.dy],
            scale: [0.4, 1.15, 0.3],
            opacity: [0, 1, 0],
          }}
          transformTemplate={centerTransform}
          transition={{
            duration: SPARK_DURATION_S,
            ease: SPARK_EASE,
            times: SPARK_TIMES,
          }}
          onAnimationComplete={idx === sparks.length - 1 ? onDone : undefined}
        />
      ))}
    </>
  );
}

export const ImpactSparkles = memo(ImpactSparklesInner, (prev, next) => {
  return (
    prev.center.x === next.center.x &&
    prev.center.y === next.center.y &&
    prev.accentColor === next.accentColor &&
    prev.accentRgb === next.accentRgb
  );
});

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return function () {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
