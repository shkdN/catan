import type { GameCommand } from "@catan/shared";
import type { GameState } from "@catan/engine";
import { User } from "lucide-react";

const PLAYER_ACCENT = ["#e53935", "#1e88e5", "#fdd835", "#43a047"];

type Props = {
  game: GameState;
  active: boolean;
  stealTargets: number[];
  playerNames: string[];
  send: (c: GameCommand) => void;
};

export function MapStealChoiceOverlay({ game, active, stealTargets, playerNames, send }: Props) {
  if (game.phase !== "ROBBER_STEAL" || !active || stealTargets.length === 0) return null;

  return (
    <div className="map-steal-overlay" role="group" aria-labelledby="map-steal-title">
      <div
        className="map-steal-card"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <h2 id="map-steal-title" className="map-steal-title">
          Steal from
        </h2>
        <div className="map-steal-actions">
          {stealTargets.map((t) => {
            const nm = playerNames[t] ?? `Player ${t}`;
            const color = PLAYER_ACCENT[t % PLAYER_ACCENT.length]!;
            return (
              <button
                key={t}
                type="button"
                className="map-steal-choice"
                style={{ borderColor: color }}
                onClick={() => send({ type: "CHOOSE_STEAL_TARGET", victimPlayerIndex: t })}
              >
                <span className="map-steal-choice-avatar" style={{ backgroundColor: `${color}22`, color }} aria-hidden>
                  <User size={15} strokeWidth={2.1} />
                </span>
                <span className="map-steal-choice-name">{nm}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
