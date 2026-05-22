import { BOARD_MAP_LABELS, GAME_MODE_LABELS, isFogMode } from "@catan/shared";
import { InfoTooltip } from "./InfoTooltip";
import { FOG_COVERAGE_HELP, FOG_MODE_HELP, FOG_VISIBILITY_HELP } from "./gameModeHelp";
import type { LobbyGameSettingsPreviewProps } from "./lobbyGameSettingsPreview.types";

function timerLabel(seconds: number | null): string {
  return seconds == null ? "No limit" : `${seconds} seconds`;
}

export function LobbyGameSettingsPreview({
  startCount,
  victoryPointsToWin,
  beginnerMap,
  boardMap,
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
            {BOARD_MAP_LABELS[boardMap]}
            {boardMap === "standard" && beginnerMap ? " (Beginner)" : ""}
          </span>
        </div>
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Game mode</span>
          <span className="lobby-settings-preview-value">
            {GAME_MODE_LABELS[gameMode]}
            {isFogMode(gameMode) ? <InfoTooltip lines={FOG_MODE_HELP} /> : null}
          </span>
        </div>
        {isFogMode(gameMode) ? (
          <>
            <div className="lobby-settings-preview-row">
              <span className="lobby-settings-preview-label">Full-map fog</span>
              <span className="lobby-settings-preview-value">
                {fogCoverage === "full" ? "On" : "Off"}
                <InfoTooltip lines={FOG_COVERAGE_HELP} />
              </span>
            </div>
            <div className="lobby-settings-preview-row">
              <span className="lobby-settings-preview-label">Personal fog</span>
              <span className="lobby-settings-preview-value">
                {fogVisibility === "personal" ? "On" : "Off"}
                <InfoTooltip lines={FOG_VISIBILITY_HELP} />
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
