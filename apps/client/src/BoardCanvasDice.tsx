import { memo } from "react";
import type { GameState } from "@catan/engine";
import { DiceDisplay } from "./ui/DiceDisplay";

type Props = {
  game: GameState;
  viewerIsActive: boolean;
  viewerIndex: number;
  onRollDice: () => void;
  onKnightBeforeRoll: () => void;
};

export const BoardCanvasDice = memo(function BoardCanvasDice({
  game,
  viewerIsActive,
  viewerIndex,
  onRollDice,
  onKnightBeforeRoll,
}: Props) {
  const diceA = game.dice?.[0] ?? null;
  const diceB = game.dice?.[1] ?? null;
  const showRoll = game.phase === "PRE_ROLL" && viewerIsActive && game.activePlayer === viewerIndex;
  const hasKnight =
    game.devHands[viewerIndex]?.some((c) => c.kind === "knight") ?? false;
  const canKnightBefore =
    showRoll && !game.devPlayedThisTurn && hasKnight;
  const yourTurn = viewerIsActive && game.activePlayer === viewerIndex && game.phase !== "ENDED";
  const rollGlow = yourTurn && game.phase === "PRE_ROLL";

  return (
    <div
      className="board-dice-fixed"
      onWheel={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="board-dice-stack">
        {canKnightBefore && (
          <button type="button" className="btn-knight-preroll board-dice-knight" onClick={() => onKnightBeforeRoll()}>
            Knight first
          </button>
        )}
        {showRoll ? (
          <button
            type="button"
            className={`board-dice-roll-hit${rollGlow ? " board-dice-roll-hit--glow" : ""}`}
            onClick={() => onRollDice()}
            title="Roll dice"
          >
            <DiceDisplay a={diceA} b={diceB} />
          </button>
        ) : (
          <div className={`board-dice-static${yourTurn ? " board-dice-static--your-turn" : ""}`}>
            <DiceDisplay a={diceA} b={diceB} />
          </div>
        )}
      </div>
    </div>
  );
});
