import { AnimatePresence, motion } from "framer-motion";

type Props = {
  /**
   * Set when the local viewer just became the active player. Cleared by the
   * parent's onDone after the animation finishes. The numeric value changes
   * each time to force AnimatePresence to re-mount and replay.
   */
  trigger: number | null;
  onDone: () => void;
};

/**
 * Full-screen "Your turn!" flash — a brief gold vignette + banner that fires
 * once each time the local viewer becomes the active player.
 */
export function MapYourTurnFlash({ trigger, onDone }: Props) {
  return (
    <AnimatePresence>
      {trigger != null ? (
        <motion.div
          key={trigger}
          className="map-your-turn-flash"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.9, times: [0, 0.12, 0.78, 1], ease: "easeOut" }}
          onAnimationComplete={() => onDone()}
          aria-hidden
        >
          <div className="map-your-turn-flash-vignette" />
          <motion.div
            className="map-your-turn-flash-banner"
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: [0.85, 1.08, 1, 1.02], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.9, times: [0, 0.14, 0.72, 1], ease: "easeOut" }}
          >
            <span className="map-your-turn-flash-text">Your turn!</span>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
