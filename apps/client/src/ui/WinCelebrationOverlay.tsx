import { AnimatePresence, motion } from "framer-motion";

type Props = {
  /** Set when a winner exists and the modal hasn't taken over yet. */
  trigger: { winnerName: string; version: number; youWon: boolean } | null;
};

/**
 * Full-screen victory fanfare that fires before the `WinCelebrationModal`
 * mounts. Stays on screen for ~3s so players read who won; the modal then
 * takes over with stats. Persistent (no `onDone`) — the parent unmounts it
 * by clearing the trigger when the modal is ready.
 */
export function WinCelebrationOverlay({ trigger }: Props) {
  return (
    <AnimatePresence>
      {trigger ? (
        <motion.div
          key={trigger.version}
          className="win-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35 } }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          aria-hidden
        >
          <div className="win-overlay-vignette" />
          <motion.div
            className="win-overlay-banner"
            initial={{ scale: 0.7, opacity: 0, y: 18 }}
            animate={{ scale: [0.7, 1.08, 1, 1.02], opacity: [0, 1, 1, 1], y: [18, 0, 0, 0] }}
            transition={{ duration: 1.4, times: [0, 0.25, 0.7, 1], ease: "easeOut" }}
          >
            <span className="win-overlay-eyebrow">Victory</span>
            <span className="win-overlay-title">
              {trigger.youWon ? "You win!" : `${trigger.winnerName} wins!`}
            </span>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
