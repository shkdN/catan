import type { ReactNode } from "react";
import { GAME_MODE_LABELS, isFogMode, MAP_VARIANT_LABELS, TERRAIN_MODE_LABELS } from "@catan/shared";
import { InfoTooltip } from "./InfoTooltip";
import {
  CRAZY_NUMBERS_HELP,
  FOG_COVERAGE_HELP,
  FOG_MODE_HELP,
  FOG_VISIBILITY_HELP,
  MAP_VARIANT_HELP,
  TERRAIN_MODE_HELP,
} from "./gameModeHelp";
import type { LobbyGameSettingsPreviewProps } from "./lobbyGameSettingsPreview.types";

function timerLabel(seconds: number | null): string {
  if (seconds == null) return "No limit";
  if (seconds >= 60 && seconds % 60 === 0) {
    const m = seconds / 60;
    return `${m} min`;
  }
  return `${seconds} seconds`;
}

function PreviewRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="lobby-settings-preview-row">
      <span className="lobby-settings-preview-label">{label}</span>
      <span className="lobby-settings-preview-value">{children}</span>
    </div>
  );
}

function PreviewSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="lobby-settings-preview-section">
      <p className="lobby-settings-preview-section-title">{title}</p>
      <div className="lobby-settings-preview-grid">{children}</div>
    </div>
  );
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
  crazyNumbers,
  crazyNumbersEvery,
  roomPublic,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  roomDiscardPhaseSecondsPerTurn,
}: LobbyGameSettingsPreviewProps) {
  return (
    <section className="lobby-settings-preview" aria-label="Game settings">
      <p className="lobby-settings-preview-title engraved-ink">Match Rules</p>

      <PreviewSection title="Board">
        <PreviewRow label="Map">
          {MAP_VARIANT_LABELS[mapVariant]}
          {mapVariant === "israel" ? <InfoTooltip lines={MAP_VARIANT_HELP} /> : null}
        </PreviewRow>
        {mapVariant === "israel" ? (
          <PreviewRow label="Terrain">
            {TERRAIN_MODE_LABELS[terrainMode]}
            <InfoTooltip lines={TERRAIN_MODE_HELP} />
          </PreviewRow>
        ) : null}
        {mapVariant === "standard" && beginnerMap ? (
          <PreviewRow label="Beginner board">On</PreviewRow>
        ) : null}
      </PreviewSection>

      <PreviewSection title="Rules">
        <PreviewRow label="Players">{startCount}</PreviewRow>
        <PreviewRow label="Victory points">{victoryPointsToWin}</PreviewRow>
        <PreviewRow label="Game mode">
          {GAME_MODE_LABELS[gameMode]}
          {isFogMode(gameMode) ? <InfoTooltip lines={FOG_MODE_HELP} /> : null}
        </PreviewRow>
        {isFogMode(gameMode) ? (
          <>
            <PreviewRow label="Full-map fog">
              {fogCoverage === "full" ? "On" : "Off"}
              <InfoTooltip lines={FOG_COVERAGE_HELP} />
            </PreviewRow>
            <PreviewRow label="Personal fog">
              {fogVisibility === "personal" ? "On" : "Off"}
              <InfoTooltip lines={FOG_VISIBILITY_HELP} />
            </PreviewRow>
          </>
        ) : null}
        <PreviewRow label="Crazy numbers">
          {crazyNumbers
            ? `Every ${crazyNumbersEvery} ${crazyNumbersEvery === 1 ? "turn" : "turns"}`
            : "Off"}
          <InfoTooltip lines={CRAZY_NUMBERS_HELP} />
        </PreviewRow>
      </PreviewSection>

      <PreviewSection title="Timers">
        <PreviewRow label="Roll">{timerLabel(roomRollPhaseSecondsPerTurn)}</PreviewRow>
        <PreviewRow label="Main turn">{timerLabel(roomMainPhaseSecondsPerTurn)}</PreviewRow>
        <PreviewRow label="Discard">{timerLabel(roomDiscardPhaseSecondsPerTurn)}</PreviewRow>
      </PreviewSection>

      <PreviewSection title="Lobby">
        <PreviewRow label="Visibility">{roomPublic ? "Public" : "Private"}</PreviewRow>
      </PreviewSection>
    </section>
  );
}
