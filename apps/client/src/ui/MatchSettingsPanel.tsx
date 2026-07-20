import { useState } from "react";
import { ConfirmDialog } from "./ConfirmDialog";
import { MapThemeToggle } from "./MapThemeToggle";
import type { MatchSettingsPanelProps } from "./matchSettingsPanel.types";
import { phaseChipLabel, phaseStatusText } from "./phaseBannerStatus";

export function MatchSettingsPanel({
  game,
  roomCode,
  playerNames,
  viewerIndex,
  viewerIsActive,
  mapTheme,
  onMapThemeChange,
  onLeave,
  isSpectator,
  spectatorCount,
}: MatchSettingsPanelProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const phaseLabel = phaseChipLabel({ game, viewerIndex });
  const statusText = phaseStatusText({
    game,
    playerNames,
    viewerIndex,
    viewerIsActive,
  });

  return (
    <section className="match-settings-in-panels" aria-label="Match settings">
      <h3 className="sidebar-section-title">Match</h3>
      <div className="phase-settings-body">
        <div className="phase-banner-room">
          <span className="phase-room-label">Room</span>
          <code className="phase-room-code">{roomCode}</code>
        </div>
        <div className="phase-settings-status">
          <span className="phase-chip">{phaseLabel}</span>
          <span className="phase-clean-text">{statusText}</span>
        </div>
        {isSpectator ? (
          <span className="phase-spectator-chip" title="Read-only spectator view">
            Spectating
          </span>
        ) : null}
        {spectatorCount && spectatorCount > 0 ? (
          <span className="phase-spectator-count">{spectatorCount} watching</span>
        ) : null}
        <div className="phase-settings-theme">
          <span className="phase-settings-label">Map theme</span>
          <MapThemeToggle theme={mapTheme} onThemeChange={onMapThemeChange} />
        </div>
        {onLeave ? (
          <button
            type="button"
            className="btn-ghost phase-settings-leave"
            onClick={() => setConfirmOpen(true)}
          >
            {isSpectator ? "Stop watching" : "Leave match"}
          </button>
        ) : null}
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
    </section>
  );
}
