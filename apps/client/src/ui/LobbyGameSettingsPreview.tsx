import {
  FOG_COVERAGE_LABELS,
  FOG_VISIBILITY_LABELS,
  GAME_MODE_LABELS,
  isFogMode,
} from "@catan/shared";
import type { LobbyGameSettingsPreviewProps } from "./lobbyGameSettingsPreview.types";

function timerLabel(seconds: number | null): string {
  return seconds == null ? "No limit" : `${seconds} seconds`;
}

export function LobbyGameSettingsPreview({
  startCount,
  victoryPointsToWin,
  beginnerMap,
  gameMode,
  fogCoverage,
  fogVisibility,
  roomPublic,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  roomDiscardPhaseSecondsPerTurn,
}: LobbyGameSettingsPreviewProps) {
  return (
    <section className="lobby-settings-preview" aria-label="Game settings">
      <p className="lobby-settings-preview-title engraved-ink">Match Rules</p>
      <div className="lobby-settings-preview-grid">
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Players</span>
          <span className="lobby-settings-preview-value">{startCount}</span>
        </div>
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Victory points</span>
          <span className="lobby-settings-preview-value">{victoryPointsToWin}</span>
        </div>
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Roll timer</span>
          <span className="lobby-settings-preview-value">
            {timerLabel(roomRollPhaseSecondsPerTurn)}
          </span>
        </div>
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Main turn timer</span>
          <span className="lobby-settings-preview-value">
            {timerLabel(roomMainPhaseSecondsPerTurn)}
          </span>
        </div>
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Discard timer</span>
          <span className="lobby-settings-preview-value">
            {timerLabel(roomDiscardPhaseSecondsPerTurn)}
          </span>
        </div>
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Map</span>
          <span className="lobby-settings-preview-value">
            {beginnerMap ? "Beginner" : "Standard"}
          </span>
        </div>
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Game mode</span>
          <span className="lobby-settings-preview-value">{GAME_MODE_LABELS[gameMode]}</span>
        </div>
        {isFogMode(gameMode) ? (
          <>
            <div className="lobby-settings-preview-row">
              <span className="lobby-settings-preview-label">Fog coverage</span>
              <span className="lobby-settings-preview-value">
                {FOG_COVERAGE_LABELS[fogCoverage]}
              </span>
            </div>
            <div className="lobby-settings-preview-row">
              <span className="lobby-settings-preview-label">Fog reveal</span>
              <span className="lobby-settings-preview-value">
                {FOG_VISIBILITY_LABELS[fogVisibility]}
              </span>
            </div>
          </>
        ) : null}
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Visibility</span>
          <span className="lobby-settings-preview-value">{roomPublic ? "Public" : "Private"}</span>
        </div>
      </div>
    </section>
  );
}
