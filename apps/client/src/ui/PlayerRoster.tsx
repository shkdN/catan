import type { GameState } from "@catan/engine";
import { totalCards, totalVp, visibleVp } from "@catan/engine";
import { Hand, Trophy } from "lucide-react";

const PLAYER_ACCENT = ["#e53935", "#1e88e5", "#fdd835", "#43a047"];

type Props = {
  game: GameState;
  viewerIndex: number;
  playerNames: string[];
  /** Hide your own card (e.g. right sidebar opponents only). */
  excludeSelf?: boolean;
  orientation?: "row" | "column";
};

export function PlayerRoster({ game, viewerIndex, playerNames, excludeSelf, orientation = "row" }: Props) {
  const players = Array.from({ length: game.playerCount }, (_, p) => p).filter((p) => !(excludeSelf && p === viewerIndex));

  return (
    <div className={`player-roster${orientation === "column" ? " player-roster--column" : ""}`}>
      {players.map((p) => {
        const name = playerNames[p] ?? `Player ${p}`;
        const isSelf = p === viewerIndex;
        const isTurn = game.activePlayer === p;
        const hand = totalCards(game.resources[p]);
        const vpShown = isSelf ? totalVp(game, p) : visibleVp(game, p);
        const accent = PLAYER_ACCENT[p % PLAYER_ACCENT.length]!;
        return (
          <div
            key={p}
            className={`player-roster-card${isTurn ? " is-turn" : ""}${isSelf ? " is-self" : ""}`}
            style={{ borderLeftColor: accent }}
          >
            <div className="player-roster-top">
              <span className="player-roster-name">{name}</span>
              {isSelf && <span className="player-roster-you">You</span>}
            </div>
            <div className="player-roster-stats">
              <span
                className="player-roster-stat"
                title={
                  isSelf
                    ? "Victory points (includes hidden VP dev cards)"
                    : "Public VP (buildings, longest road, largest army)"
                }
              >
                <Trophy size={14} aria-hidden />
                {vpShown}
              </span>
              <span className="player-roster-stat" title="Resource cards held">
                <Hand size={14} aria-hidden />
                {hand}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
