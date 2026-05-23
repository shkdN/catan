import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { BoardGraph } from "@catan/engine";
import { hexCenterPixel } from "@catan/engine";

type Point = { x: number; y: number };

type Props = {
  knightFlight: { player: number; targetHex: number; version: number } | null;
  graph: BoardGraph | null;
  boardSvg: SVGSVGElement | null;
  viewerIndex: number;
  onDone: () => void;
};

const HEX_SIZE = 72;

function resolveHexPoint(
  graph: BoardGraph,
  svg: SVGSVGElement,
  hexId: number,
): Point | null {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const c = hexCenterPixel(graph, hexId, HEX_SIZE);
  const p = svg.createSVGPoint();
  p.x = c.x;
  p.y = c.y;
  const t = p.matrixTransform(ctm);
  return { x: t.x, y: t.y };
}

function elementCenter(el: Element | null): Point | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function resolvePlayerPoint(player: number, viewerIndex: number): Point | null {
  if (player === viewerIndex) {
    return (
      elementCenter(document.querySelector(".resource-strip--bar")) ??
      elementCenter(document.querySelector(".resource-strip-bar-wrap"))
    );
  }
  return elementCenter(
    document.querySelector(`.player-roster-card[data-player-index="${player}"]`),
  );
}

const centerTransform = (_: unknown, generated: string) =>
  `translate(-50%, -50%) ${generated}`.trim();

export function KnightFlightOverlay({
  knightFlight,
  graph,
  boardSvg,
  viewerIndex,
  onDone,
}: Props) {
  const [endpoints, setEndpoints] = useState<{
    from: Point;
    to: Point;
    version: number;
  } | null>(null);
  const onDoneRef = useRef(onDone);
  const activeVersionRef = useRef<number | null>(null);

  onDoneRef.current = onDone;

  useEffect(() => {
    if (!knightFlight) {
      activeVersionRef.current = null;
      setEndpoints(null);
      return;
    }
    if (!graph || !boardSvg) return;
    if (activeVersionRef.current === knightFlight.version) return;

    const from = resolvePlayerPoint(knightFlight.player, viewerIndex);
    const to = resolveHexPoint(graph, boardSvg, knightFlight.targetHex);
    if (!from || !to) {
      onDoneRef.current();
      return;
    }

    activeVersionRef.current = knightFlight.version;
    setEndpoints({ from, to, version: knightFlight.version });
  }, [knightFlight, graph, boardSvg, viewerIndex]);

  if (!endpoints) return null;
  const { from, to } = endpoints;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const liftY = -Math.max(110, Math.hypot(dx, dy) * 0.18);

  return (
    <AnimatePresence>
      <motion.div
        key={endpoints.version}
        className="knight-flight"
        style={{ left: from.x, top: from.y }}
        initial={{ x: 0, y: 0, scale: 0.5, opacity: 0, rotate: -22 }}
        animate={{
          x: [0, dx * 0.5, dx],
          y: [0, dy * 0.5 + liftY, dy],
          scale: [0.5, 1.28, 1],
          opacity: [0, 1, 1],
          rotate: [-22, 22, 0],
        }}
        exit={{ opacity: 0, transition: { duration: 0.15 } }}
        transition={{
          duration: 0.9,
          ease: [0.32, 0, 0.22, 1],
          times: [0, 0.55, 1],
        }}
        transformTemplate={centerTransform}
        onAnimationComplete={() => onDoneRef.current()}
        aria-hidden
      >
        <span className="knight-flight-icon">♞</span>
      </motion.div>
    </AnimatePresence>
  );
}
