import type { BoardMap, FogCoverage, FogVisibility, GameMode } from "@catan/shared";

export type LobbyGameSettingsPreviewProps = {
  startCount: 2 | 3 | 4;
  victoryPointsToWin: number;
  beginnerMap: boolean;
  boardMap: BoardMap;
  gameMode: GameMode;
  fogCoverage: FogCoverage;
  fogVisibility: FogVisibility;
  roomPublic: boolean;
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
};
