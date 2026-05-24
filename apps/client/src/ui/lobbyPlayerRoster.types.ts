import type { BotDifficulty, PlayerColorIndex } from "@catan/shared";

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
  /**
   * `"list"` (default) — tall cards in an auto-fill grid.
   * `"chips"` — compact horizontal chips for the new room layout.
   */
  layout?: "list" | "chips";
};
