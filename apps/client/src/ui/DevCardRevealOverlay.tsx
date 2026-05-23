import { AnimatePresence, motion } from "framer-motion";
import type { DevCardKind } from "@catan/shared";

type Props = {
  /** Set when a `devBuy` hint arrives with `devKind` (i.e. the viewer is the buyer). */
  trigger: { devKind: DevCardKind; version: number } | null;
  onDone: () => void;
};

const DEV_LABEL: Record<DevCardKind, string> = {
  knight: "Knight",
  vp: "Victory Point",
  monopoly: "Monopoly",
  year_of_plenty: "Year of Plenty",
  road_building: "Road Building",
};

/**
 * After the buyer's dev-card flight lands, briefly flip a face-up card showing
 * the actual kind. Rendered in the viewport centre so the buyer sees it as a
 * focal reveal, independent of where their hand bar happens to sit.
 */
export function DevCardRevealOverlay({ trigger, onDone }: Props) {
  if (!trigger) return null;

  return (
    <div className="dev-card-reveal-wrap" aria-hidden>
      <AnimatePresence>
        <motion.div
          key={trigger.version}
          className="dev-card-reveal"
          initial={{ opacity: 0, rotateY: 180, scale: 0.7 }}
          animate={{ opacity: [0, 1, 1, 0], rotateY: [180, 0, 0, 0], scale: [0.7, 1.08, 1, 0.96] }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          transition={{ duration: 1.05, times: [0, 0.32, 0.78, 1], ease: "easeOut" }}
          onAnimationComplete={() => onDone()}
        >
          <span className="dev-card-reveal-eyebrow">You drew</span>
          <span className="dev-card-reveal-title">{DEV_LABEL[trigger.devKind]}</span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
