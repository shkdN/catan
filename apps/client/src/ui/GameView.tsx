import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useLandscapePhone } from "../hooks/useLandscapePhone";
import { useMobileView } from "../hooks/useMobileView";
import type { GameViewProps } from "./gameView.types";

export function GameView({
  mapTheme,
  phaseBanner,
  board,
  sidebar,
  bottomBar,
  playersRail,
}: GameViewProps) {
  const mobile = useMobileView();
  const landscapePhone = useLandscapePhone();
  const [panelsOpen, setPanelsOpen] = useState(false);
  const showPlayersRail = Boolean(landscapePhone && playersRail);

  useEffect(() => {
    if (!mobile) setPanelsOpen(false);
  }, [mobile]);

  useEffect(() => {
    if (!panelsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanelsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelsOpen]);

  const panelsToggle = (
    <button
      type="button"
      className={`game-panels-toggle${showPlayersRail ? " game-panels-toggle--rail" : ""}`}
      aria-expanded={panelsOpen}
      onClick={() => setPanelsOpen((v) => !v)}
    >
      {showPlayersRail ? "Panel" : "Panels"}
    </button>
  );

  const sidebarEl = (
    <aside
      className={`game-sidebar${panelsOpen ? " game-sidebar--sheet-open" : ""}`}
      aria-label="Game panels"
      aria-hidden={mobile && !panelsOpen ? true : undefined}
    >
      {mobile ? (
        <div className="game-panels-sheet-bar">
          <span className="game-panels-sheet-title">
            {landscapePhone ? "Panel" : "Panels"}
          </span>
          <button
            type="button"
            className="btn-ghost btn-compact game-panels-sheet-close"
            onClick={() => setPanelsOpen(false)}
          >
            Close
          </button>
        </div>
      ) : null}
      {sidebar}
    </aside>
  );

  const shellClass = [
    "game-shell",
    "game-shell--colonist",
    `map-theme-${mapTheme}`,
    mobile ? "game-shell--mobile" : "",
    landscapePhone ? "game-shell--landscape" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <motion.div
      className={shellClass}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.2, 0, 0.2, 1] }}
    >
      {phaseBanner}
      <div className="game-main-split">
        <div className="board-column">
          {board}
          {mobile && !showPlayersRail ? panelsToggle : null}
          <footer className="game-bottom">{bottomBar}</footer>
        </div>
        {showPlayersRail ? (
          <aside className="game-players-rail" aria-label="Players">
            {panelsToggle}
            {playersRail}
          </aside>
        ) : null}
        {mobile ? null : sidebarEl}
      </div>
      {mobile ? sidebarEl : null}
      {mobile && panelsOpen && !landscapePhone ? (
        <button
          type="button"
          className="game-panels-backdrop"
          aria-label="Close panels"
          onClick={() => setPanelsOpen(false)}
        />
      ) : null}
    </motion.div>
  );
}
