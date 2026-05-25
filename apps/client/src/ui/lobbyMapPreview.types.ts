import type {
  FogCoverage,
  FogVisibility,
  GameMode,
  MapVariant,
  TerrainMode,
} from "@catan/shared";

export type LobbyMapPreviewProps = {
  mapVariant: MapVariant;
  terrainMode: TerrainMode;
  beginnerMap: boolean;
  gameMode: GameMode;
  fogCoverage: FogCoverage;
  fogVisibility: FogVisibility;
  crazyNumbers: boolean;
  crazyNumbersEvery: number;
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
};
