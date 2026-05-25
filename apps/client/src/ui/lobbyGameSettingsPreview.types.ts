import type {
  FogCoverage,
  FogVisibility,
  GameMode,
  MapVariant,
  PlayerCount,
  TerrainMode,
} from "@catan/shared";

export type LobbyGameSettingsPreviewProps = {
  startCount: PlayerCount;
  victoryPointsToWin: number;
  beginnerMap: boolean;
  gameMode: GameMode;
  fogCoverage: FogCoverage;
  fogVisibility: FogVisibility;
  mapVariant: MapVariant;
  terrainMode: TerrainMode;
  crazyNumbers: boolean;
  crazyNumbersEvery: number;
  roomPublic: boolean;
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
};
