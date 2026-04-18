import { AnimatePresence, motion } from "framer-motion";
import { usePrefersReducedMotion, motionDurations } from "../hooks/usePrefersReducedMotion";

type Toast = { text: string; tone: "error" | "steal" | "info" };

type Props = {
  toast: Toast | null;
};

export function AppToast({ toast }: Props) {
  const reduced = usePrefersReducedMotion();
  const dur = motionDurations(reduced);
  return (
    <div className="app-toast-wrap" aria-live="polite">
      <AnimatePresence>
        {toast ? (
          <motion.div
            key="app-toast"
            role={toast.tone === "error" ? "alert" : "status"}
            className={`map-game-toast map-game-toast--${toast.tone}`}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.99 }}
            transition={{ duration: dur.fast, ease: [0.2, 0, 0.2, 1] }}
          >
            {toast.text}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
