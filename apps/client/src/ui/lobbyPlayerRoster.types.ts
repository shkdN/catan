import type { BotDifficulty, GameMode, PlayerColorIndex, TeamLabel } from "@catan/shared";

export type LobbyColorPickerTarget =
  | { kind: "viewer" }
  | { kind: "bot"; playerIndex: number };

export type LobbyPlayerRosterProps = {
  roomVersion: number;
  lobbyPlayerNames: string[];
  lobbyPlayerColorIndices: PlayerColorIndex[];
  lobbyPlayerIsBot: boolean[];
  lobbyPlayerBotDifficulty: (BotDifficulty | null)[];
  viewerPlayerIndex: number | null;
  isHost?: boolean;
  hostSeatIndex: number;
  onKickPlayer?: (playerIndex: number) => void;
  onSetPlayerColor?: (colorIndex: PlayerColorIndex) => void;
  onSetBotLobby?: (
    playerIndex: number,
    name: string,
    colorIndex: PlayerColorIndex,
    difficulty: BotDifficulty,
  ) => void;
  onAddBot?: (difficulty: BotDifficulty) => void;
  aiBotAvailable?: boolean;
  expectedCount: number;
  gameMode?: GameMode;
  teamLayout?: TeamLabel[];
  onSetTeamLabel?: (seatIndex: number, label: TeamLabel) => void;
};
