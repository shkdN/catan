import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { totalVp, type GameState } from "@catan/engine";
import { ConfirmDialog } from "./ConfirmDialog";
import { MapThemeToggle } from "./MapThemeToggle";
import { MatchTimerBadge } from "./matchTimer/MatchTimerBadge";
import type { MapTheme } from "./mapThemeToggle.types";

type Props = {
  game: GameState;
  roomCode: string;
  matchDurationLabel: string;
  playerNames: string[];
  viewerIndex: number;
  viewerIsActive: boolean;
  mapTheme: MapTheme;
  onMapThemeChange: (nextTheme: MapTheme) => void;
  onLeave?: () => void;
  /** When true, render the spectator badge and use a less-alarming leave dialog. */
  isSpectator?: boolean;
  /** Number of read-only viewers currently in the room. Shown when > 0. */
  spectatorCount?: number;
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
  matchDurationLabel,
  playerNames,
  viewerIndex,
  viewerIsActive,
  mapTheme,
  onMapThemeChange,
  onLeave,
  isSpectator,
  spectatorCount,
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
    if (youAreActive) return "Now playing: You";
    return `Now playing: ${activeName}`;
  })();
  const discardMid = (() => {
    if (game.phase !== "DISCARD") return null;
    const need = game.discardRequired.get(viewerIndex);
    if (need != null) {
      return `Discard ${need} card${need === 1 ? "" : "s"} (half your hand, rounded down).`;
    }
    return "Waiting for players to finish discarding.";
  })();
  const phaseKeyMid = game.phase === "DISCARD" && discardMid ? discardMid : midText;

  return (
    <>
      <div className="phase-banner phase-banner--play phase-banner--slim phase-banner--clean">
        <div className="phase-banner-left">
          <div className="phase-banner-room">
            <span className="phase-room-label">Room</span>
            <code className="phase-room-code">{roomCode}</code>
          </div>
          <MatchTimerBadge label={matchDurationLabel} />
          {isSpectator ? (
            <span className="phase-spectator-chip" title="Read-only spectator view">
              Spectating
            </span>
          ) : null}
          {spectatorCount && spectatorCount > 0 ? (
            <span
              className="phase-spectator-count"
              title={`${spectatorCount} ${spectatorCount === 1 ? "person is" : "people are"} watching`}
            >
              {spectatorCount} watching
            </span>
          ) : null}
        </div>

        <div className="phase-banner-mid">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${game.phase}-${game.activePlayer}-${phaseKeyMid}`}
              className="phase-clean-mid"
              initial={{ opacity: 0, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -2 }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0.2, 1] }}
            >
              <span className="phase-chip">{phaseLabel}</span>
              <span className="phase-clean-text">
                {game.phase === "DISCARD" && discardMid ? discardMid : midText}
              </span>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="phase-banner-right">
          <MapThemeToggle theme={mapTheme} onThemeChange={onMapThemeChange} />
          {onLeave ? (
            <button
              type="button"
              className="btn-ghost btn-compact phase-leave-btn"
              onClick={() => setConfirmOpen(true)}
            >
              Leave
            </button>
          ) : null}
        </div>
      </div>
      {onLeave ? (
        <ConfirmDialog
          open={confirmOpen}
          title={isSpectator ? "Stop watching?" : "Leave match?"}
          description={
            isSpectator
              ? "You can come back to this room any time while the match is still running."
              : "The match has already started. If you leave, you will not be able to rejoin with this room code."
          }
          confirmText={isSpectator ? "Stop watching" : "Leave"}
          cancelText="Stay"
          tone={isSpectator ? "default" : "danger"}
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
