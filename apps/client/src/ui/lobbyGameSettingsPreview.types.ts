import type { GameMode, TeamLabel } from "@catan/shared";

export type LobbyGameSettingsPreviewProps = {
  startCount: 2 | 3 | 4;
  victoryPointsToWin: number;
  beginnerMap: boolean;
  roomPublic: boolean;
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
  gameMode?: GameMode;
  lobbyPlayerNames?: string[];
  teamLayout?: TeamLabel[];
};
