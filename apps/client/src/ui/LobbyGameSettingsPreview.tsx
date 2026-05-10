import { isBalancedTwoVTwoFour, type TeamLabel } from "@catan/shared";
import type { LobbyGameSettingsPreviewProps } from "./lobbyGameSettingsPreview.types";

function timerLabel(seconds: number | null): string {
  return seconds == null ? "No limit" : `${seconds} seconds`;
}

function teamSummary(names: string[], layout: TeamLabel[]): string {
  const a = names
    .map((n, i) => ({ n: n.trim(), t: layout[i] }))
    .filter((x) => x.n && x.t === "A")
    .map((x) => x.n);
  const b = names
    .map((n, i) => ({ n: n.trim(), t: layout[i] }))
    .filter((x) => x.n && x.t === "B")
    .map((x) => x.n);
  return `A: ${a.join(", ")} · B: ${b.join(", ")}`;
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
  lobbyPlayerNames,
  teamLayout,
}: LobbyGameSettingsPreviewProps) {
  const showTeams =
    gameMode === "2v2" &&
    lobbyPlayerNames &&
    teamLayout &&
    lobbyPlayerNames.length >= 4 &&
    teamLayout.length >= 4 &&
    isBalancedTwoVTwoFour(teamLayout);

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
        {showTeams && lobbyPlayerNames && teamLayout ? (
          <div className="lobby-settings-preview-row lobby-settings-preview-row--wide">
            <span className="lobby-settings-preview-label">Teams</span>
            <span className="lobby-settings-preview-value lobby-settings-preview-value--teams">
              {teamSummary(lobbyPlayerNames, teamLayout)}
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
