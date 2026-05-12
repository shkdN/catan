import { memo } from "react";
import { motion } from "framer-motion";
import { centerTransform } from "./CardFlight";

type Point = { x: number; y: number };

type Props = {
  center: Point;
  accentRgb: string;
  onDone: () => void;
};

const DURATION_S = 0.85;
const RISE_PX = 54;

function PlusOneFloaterInner({ center, accentRgb, onDone }: Props) {
  return (
    <motion.span
      className="card-fly-plus-one"
      style={
        {
          left: center.x,
          top: center.y,
          "--floatColor": `rgba(${accentRgb}, 0.95)`,
        } as React.CSSProperties
      }
      initial={{ x: 0, y: 0, scale: 0.6, opacity: 0 }}
      animate={{
        y: [0, -RISE_PX * 0.55, -RISE_PX],
        scale: [0.6, 1.20, 1.0, 0.95],
        opacity: [0, 1, 0.95, 0],
      }}
      transformTemplate={centerTransform}
      transition={{
        duration: DURATION_S,
        ease: [0.18, 0.7, 0.3, 1],
        times: [0, 0.4, 1],
        scale: { times: [0, 0.18, 0.55, 1] },
        opacity: { times: [0, 0.18, 0.55, 1] },
      }}
      onAnimationComplete={onDone}
    >
      +1
    </motion.span>
  );
}

export const PlusOneFloater = memo(PlusOneFloaterInner, (prev, next) => {
  return (
    prev.center.x === next.center.x &&
    prev.center.y === next.center.y &&
    prev.accentRgb === next.accentRgb
  );
});
