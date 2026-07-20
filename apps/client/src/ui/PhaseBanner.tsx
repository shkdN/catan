import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLandscapePhone } from "../hooks/useLandscapePhone";
import { useMobileView } from "../hooks/useMobileView";
import { ConfirmDialog } from "./ConfirmDialog";
import { MapThemeToggle } from "./MapThemeToggle";
import { MatchTimerBadge } from "./matchTimer/MatchTimerBadge";
import { PlayerRoster } from "./PlayerRoster";
import type { PhaseBannerProps } from "./phaseBanner.types";
import { phaseChipLabel, phaseStatusText } from "./phaseBannerStatus";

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
  playerColorIndices,
  playerHandSizes,
  playerDevCounts,
  playerIsBot,
  playerBotDifficulty,
}: PhaseBannerProps) {
  const mobile = useMobileView();
  const landscapePhone = useLandscapePhone();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const phaseLabel = phaseChipLabel({ game, viewerIndex });
  const statusText = phaseStatusText({
    game,
    playerNames,
    viewerIndex,
    viewerIsActive,
  });
  const phaseKeyMid = statusText;

  const leaveDialog = onLeave ? (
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
  ) : null;

  if (mobile && landscapePhone) {
    return null;
  }

  if (mobile) {
    return (
      <div className="phase-banner phase-banner--play phase-banner--mobile">
        <div className="phase-banner-mobile-players player-roster-scroll" aria-label="Players">
          <PlayerRoster
            game={game}
            viewerIndex={viewerIndex}
            playerNames={playerNames}
            playerColorIndices={playerColorIndices}
            playerHandSizes={playerHandSizes}
            playerDevCounts={playerDevCounts}
            playerIsBot={playerIsBot}
            playerBotDifficulty={playerBotDifficulty}
            orientation="row"
          />
        </div>
      </div>
    );
  }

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
              <span className="phase-clean-text">{statusText}</span>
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
      {leaveDialog}
    </>
  );
}
