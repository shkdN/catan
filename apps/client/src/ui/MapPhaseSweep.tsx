import { AnimatePresence, motion } from "framer-motion";

type Props = {
  /** Set when phase changed and we want the sweep; cleared by parent on done. */
  sweep: { label: string; trigger: number } | null;
  onDone: () => void;
};

/**
 * Phase-transition sweep — a thin coloured bar swept horizontally across the
 * board, carrying the phase name. Fires when the engine moves to a notable
 * phase (DISCARD, ROBBER_MOVE, ROAD_BUILDING, ENDED, …).
 */
export function MapPhaseSweep({ sweep, onDone }: Props) {
  return (
    <AnimatePresence>
      {sweep != null ? (
        <motion.div
          key={sweep.trigger}
          className="map-phase-sweep"
          initial={{ x: "-110%" }}
          animate={{ x: ["-110%", "0%", "110%"] }}
          exit={{ opacity: 0, transition: { duration: 0.18 } }}
          transition={{ duration: 0.85, ease: [0.4, 0, 0.2, 1], times: [0, 0.45, 1] }}
          onAnimationComplete={() => onDone()}
          aria-hidden
        >
          <span className="map-phase-sweep-label">{sweep.label}</span>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
