import { AnimatePresence, motion } from "framer-motion";
import { usePrefersReducedMotion, motionDurations } from "../hooks/usePrefersReducedMotion";

export type MapToast = { id: string; text: string; tone: "steal" | "error" | "info" };

type Props = {
  toasts: MapToast[];
};

export function MapGameToast({ toasts }: Props) {
  const dur = motionDurations(usePrefersReducedMotion());
  if (!toasts || toasts.length === 0) return null;
  const anyError = toasts.some((t) => t.tone === "error");
  const role = anyError ? "alert" : "status";
  return (
    <div className="map-game-toast-wrap" role={role}>
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            className={`map-game-toast map-game-toast--${t.tone}`}
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: dur.fast, ease: [0.2, 0, 0.2, 1] }}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
