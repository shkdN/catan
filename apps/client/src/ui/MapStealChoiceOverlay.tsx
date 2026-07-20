import { motion } from "framer-motion";
import type { GameCommand, PlayerColorIndex } from "@catan/shared";
import type { GameState } from "@catan/engine";
import { User } from "lucide-react";
import { colorSlotForPlayer, PLAYER_ACCENT } from "../playerColorTheme";

type Props = {
  game: GameState;
  active: boolean;
  stealTargets: number[];
  playerNames: string[];
  playerColorIndices?: PlayerColorIndex[];
  playerHandSizes: number[];
  send: (c: GameCommand) => void;
};

export function MapStealChoiceOverlay({
  game,
  active,
  stealTargets,
  playerNames,
  playerColorIndices,
  playerHandSizes,
  send,
}: Props) {
  if (game.phase !== "ROBBER_STEAL" || !active || stealTargets.length === 0) return null;

  return (
    <motion.div
      className="map-steal-overlay map-steal-overlay--docked"
      role="group"
      aria-labelledby="map-steal-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.32, ease: [0.2, 0, 0, 1] }}
    >
      <motion.div
        className="map-steal-card"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        initial={{ scale: 0.94, y: 6, opacity: 0.75 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, y: 4, opacity: 0 }}
        transition={{ duration: 0.5, ease: [0.2, 0, 0.2, 1] }}
      >
        <h2 id="map-steal-title" className="map-steal-title">
          Steal from
        </h2>
        <div className="map-steal-actions">
          {stealTargets.map((t) => {
            const nm = playerNames[t] ?? `Player ${t}`;
            const color = PLAYER_ACCENT[colorSlotForPlayer(t, playerColorIndices)]!;
            const hasCards = (playerHandSizes[t] ?? 0) > 0;
            return (
              <motion.button
                key={t}
                type="button"
                className="map-steal-choice"
                style={{ borderColor: hasCards ? color : undefined, opacity: hasCards ? 1 : 0.4 }}
                disabled={!hasCards}
                onClick={() => send({ type: "CHOOSE_STEAL_TARGET", victimPlayerIndex: t })}
                whileTap={hasCards ? { scale: 0.97 } : undefined}
                whileHover={hasCards ? { scale: 1.01 } : undefined}
                transition={{ duration: 0.2 }}
                title={hasCards ? undefined : "No cards to steal"}
              >
                <span className="map-steal-choice-avatar" style={{ backgroundColor: `${color}22`, color }} aria-hidden>
                  <User size={15} strokeWidth={2.1} />
                </span>
                <span className="map-steal-choice-name">{nm}</span>
              </motion.button>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}
