import { GAME_MODE_LABELS, isFogMode, MAP_VARIANT_LABELS, TERRAIN_MODE_LABELS } from "@catan/shared";
import { InfoTooltip } from "./InfoTooltip";
import {
  FOG_COVERAGE_HELP,
  FOG_MODE_HELP,
  FOG_VISIBILITY_HELP,
  MAP_VARIANT_HELP,
  TERRAIN_MODE_HELP,
} from "./gameModeHelp";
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
  mapVariant,
  terrainMode,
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
            {MAP_VARIANT_LABELS[mapVariant]}
            {mapVariant === "israel" ? <InfoTooltip lines={MAP_VARIANT_HELP} /> : null}
          </span>
        </div>
        {mapVariant === "israel" ? (
          <div className="lobby-settings-preview-row">
            <span className="lobby-settings-preview-label">Terrain</span>
            <span className="lobby-settings-preview-value">
              {TERRAIN_MODE_LABELS[terrainMode]}
              <InfoTooltip lines={TERRAIN_MODE_HELP} />
            </span>
          </div>
        ) : null}
        {mapVariant === "standard" && beginnerMap ? (
          <div className="lobby-settings-preview-row">
            <span className="lobby-settings-preview-label">Beginner board</span>
            <span className="lobby-settings-preview-value">On</span>
          </div>
        ) : null}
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
