import type { LobbyGameSettingsPreviewProps } from "./lobbyGameSettingsPreview.types";

function timerLabel(seconds: number | null): string {
  return seconds == null ? "No limit" : `${seconds} seconds`;
}

export function LobbyGameSettingsPreview({
  startCount,
  victoryPointsToWin,
  beginnerMap,
  roomPublic,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  roomDiscardPhaseSecondsPerTurn,
  gameMode,
}: LobbyGameSettingsPreviewProps) {
  return (
    <section className="lobby-settings-preview" aria-label="Game settings">
      <p className="lobby-settings-preview-title engraved-ink">Match Rules</p>
      <div className="lobby-settings-preview-grid">
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Mode</span>
          <span className="lobby-settings-preview-value">
            {gameMode === "2v2" ? "Teams (2v2)" : "Free-for-all"}
          </span>
        </div>
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">Players</span>
          <span className="lobby-settings-preview-value">{startCount}</span>
        </div>
        <div className="lobby-settings-preview-row">
          <span className="lobby-settings-preview-label">
            {gameMode === "2v2" ? "Team VP to win" : "Victory points"}
          </span>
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
          <span className="lobby-settings-preview-label">Visibility</span>
          <span className="lobby-settings-preview-value">{roomPublic ? "Public" : "Private"}</span>
        </div>
      </div>
    </section>
  );
}
