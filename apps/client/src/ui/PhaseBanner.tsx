import { useState } from "react";
import { totalVp, type GameState } from "@catan/engine";
import { ConfirmDialog } from "./ConfirmDialog";
import { ThemeToggle } from "./ThemeToggle";

type Props = {
  game: GameState;
  roomCode: string;
  playerNames: string[];
  viewerIndex: number;
  viewerIsActive: boolean;
  onLeave?: () => void;
};

function phaseShortLabel(phase: GameState["phase"]): string {
  switch (phase) {
    case "SETUP_R1_SETTLEMENT":
      return "Setup · S1";
    case "SETUP_R1_ROAD":
      return "Setup · R1";
    case "SETUP_R2_SETTLEMENT":
      return "Setup · S2";
    case "SETUP_R2_ROAD":
      return "Setup · R2";
    case "PRE_ROLL":
      return "Roll";
    case "ROLL":
      return "Rolling";
    case "MAIN":
      return "Main";
    case "ROAD_BUILDING":
      return "Roads";
    case "ROBBER_MOVE":
      return "Robber";
    case "ROBBER_STEAL":
      return "Steal";
    case "DISCARD":
      return "Discard";
    case "ENDED":
      return "Ended";
  }
}

export function PhaseBanner({
  game,
  roomCode,
  playerNames,
  viewerIndex,
  viewerIsActive,
  onLeave,
}: Props) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const activeName = playerNames[game.activePlayer] ?? `Player ${game.activePlayer}`;
  const youAreActive = viewerIndex === game.activePlayer;
  const phaseLabel =
    game.phase === "PRE_ROLL" && !youAreActive
      ? "Wait"
      : phaseShortLabel(game.phase === "PRE_ROLL" ? "PRE_ROLL" : game.phase);
  const midText = (() => {
    if (game.phase === "ENDED" && game.winner !== null) {
      const w = game.winner;
      const winnerLabel = playerNames[w] ?? `Player ${w}`;
      const vp = totalVp(game, w);
      const goal = game.victoryPointsToWin;
      if (viewerIndex === w) return `You won with ${vp} victory points (${goal} to win).`;
      return `${winnerLabel} won with ${vp} victory points (${goal} to win).`;
    }
    if (game.phase === "PRE_ROLL" && youAreActive && viewerIsActive)
      return "Your turn — roll the dice on the map.";
    if (youAreActive) return "Your turn";
    return `Turn: ${activeName}`;
  })();
  const discardMid = (() => {
    if (game.phase !== "DISCARD") return null;
    const need = game.discardRequired.get(viewerIndex);
    if (need != null) {
      return `Discard ${need} card${need === 1 ? "" : "s"} (half your hand, rounded down).`;
    }
    return "Waiting for players to finish discarding.";
  })();

  return (
    <>
      <div className="phase-banner phase-banner--play phase-banner--slim phase-banner--clean">
        <div className="phase-banner-left">
          <div className="phase-banner-room">
            <span className="phase-room-label">Room</span>
            <code className="phase-room-code">{roomCode}</code>
          </div>
        </div>

        <div className="phase-banner-mid">
          <div className="phase-clean-mid">
            <span className="phase-chip">{phaseLabel}</span>
            <span className="phase-clean-text">{game.phase === "DISCARD" && discardMid ? discardMid : midText}</span>
          </div>
        </div>

        <div className="phase-banner-right">
          {onLeave ? (
            <button
              type="button"
              className="btn-ghost btn-compact phase-leave-btn"
              onClick={() => setConfirmOpen(true)}
            >
              Leave
            </button>
          ) : null}
          <ThemeToggle variant="inline" />
        </div>
      </div>
      {onLeave ? (
        <ConfirmDialog
          open={confirmOpen}
          title="Leave match?"
          description="You can rejoin with the same room code if the match is still running."
          confirmText="Leave"
          cancelText="Stay"
          tone="danger"
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            onLeave();
          }}
        />
      ) : null}
    </>
  );
}
