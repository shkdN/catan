import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { usePrefersReducedMotion, motionDurations } from "../hooks/usePrefersReducedMotion";
import type { MapTheme } from "./mapThemeToggle.types";

type Props = {
  mapTheme: MapTheme;
  phaseBanner: ReactNode;
  board: ReactNode;
  sidebar: ReactNode;
  bottomBar: ReactNode;
};

export function GameView({ mapTheme, phaseBanner, board, sidebar, bottomBar }: Props) {
  const reduced = usePrefersReducedMotion();
  const dur = motionDurations(reduced);
  return (
    <motion.div
      className={`game-shell game-shell--colonist map-theme-${mapTheme}`}
      initial={reduced ? { opacity: 0.98 } : { opacity: 0, y: 6 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0.1 } : { duration: dur.slow, ease: [0.2, 0, 0.2, 1] }}
    >
      {phaseBanner}
      <div className="game-main-split">
        <div className="board-column">
          {board}
          <footer className="game-bottom">{bottomBar}</footer>
        </div>
        <aside className="game-sidebar" aria-label="Game panels">
          {sidebar}
        </aside>
      </div>
    </motion.div>
  );
}
