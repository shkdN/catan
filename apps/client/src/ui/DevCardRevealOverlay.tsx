import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { DevCardKind } from "@catan/shared";

type Point = { x: number; y: number };

type Props = {
  /** Set when a `devBuy` hint arrives with `devKind` (i.e. the viewer is the buyer). */
  trigger: { devKind: DevCardKind; version: number } | null;
  onDone: () => void;
};

function elementCenter(el: Element | null): Point | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

const DEV_LABEL: Record<DevCardKind, string> = {
  knight: "Knight",
  vp: "Victory Point",
  monopoly: "Monopoly",
  year_of_plenty: "Year of Plenty",
  road_building: "Road Building",
};

/**
 * After the buyer's dev-card flight lands, briefly flip a face-up card at
 * their dev-hand area showing the actual kind. Anchored to the local viewer's
 * `.resource-strip-bar-wrap` (the hand bar) so the reveal lands where the
 * dev count visibly ticks up.
 */
export function DevCardRevealOverlay({ trigger, onDone }: Props) {
  const [anchor, setAnchor] = useState<Point | null>(null);

  useEffect(() => {
    if (!trigger) {
      setAnchor(null);
      return;
    }
    // Small delay so the existing dev-card flight gets a moment to land first.
    const t = window.setTimeout(() => {
      const p =
        elementCenter(document.querySelector(".resource-strip-bar-wrap")) ??
        elementCenter(document.querySelector(".resource-strip--bar"));
      if (!p) {
        onDone();
        return;
      }
      setAnchor(p);
    }, 280);
    return () => window.clearTimeout(t);
  }, [trigger, onDone]);

  if (!trigger || !anchor) return null;

  return (
    <AnimatePresence>
      <motion.div
        key={trigger.version}
        className="dev-card-reveal"
        style={{ left: anchor.x, top: anchor.y - 70 }}
        initial={{ opacity: 0, rotateY: 180, scale: 0.7 }}
        animate={{ opacity: [0, 1, 1, 0], rotateY: [180, 0, 0, 0], scale: [0.7, 1.08, 1, 0.96] }}
        exit={{ opacity: 0, transition: { duration: 0.15 } }}
        transition={{ duration: 1.05, times: [0, 0.32, 0.78, 1], ease: "easeOut" }}
        onAnimationComplete={() => onDone()}
        aria-hidden
      >
        <span className="dev-card-reveal-eyebrow">You drew</span>
        <span className="dev-card-reveal-title">{DEV_LABEL[trigger.devKind]}</span>
      </motion.div>
    </AnimatePresence>
  );
}
