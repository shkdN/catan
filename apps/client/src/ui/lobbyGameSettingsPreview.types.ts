import type { FogCoverage, FogVisibility, GameMode, MapVariant, TerrainMode } from "@catan/shared";

export type LobbyGameSettingsPreviewProps = {
  startCount: 2 | 3 | 4;
  victoryPointsToWin: number;
  beginnerMap: boolean;
  gameMode: GameMode;
  fogCoverage: FogCoverage;
  fogVisibility: FogVisibility;
  mapVariant: MapVariant;
  terrainMode: TerrainMode;
  roomPublic: boolean;
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
};
