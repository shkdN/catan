import { AnimatePresence, motion } from "framer-motion";

type Props = {
  /** Non-null on the first render of a non-null game state for this session. */
  trigger: number | null;
  onDone: () => void;
};

/**
 * Match-start opener — a brief "Match begins" banner pops on top of the
 * board while the rest of the UI settles in. Fires once per session entry
 * to a game.
 */
export function MatchStartOverlay({ trigger, onDone }: Props) {
  return (
    <AnimatePresence>
      {trigger != null ? (
        <motion.div
          key={trigger}
          className="match-start-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.4, times: [0, 0.15, 0.75, 1], ease: "easeOut" }}
          onAnimationComplete={() => onDone()}
          aria-hidden
        >
          <motion.div
            className="match-start-overlay-banner"
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: [0.7, 1.06, 1, 1.02], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.4, times: [0, 0.2, 0.65, 1], ease: "easeOut" }}
          >
            <span className="match-start-overlay-eyebrow">The settlers gather</span>
            <span className="match-start-overlay-title">Match begins</span>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
