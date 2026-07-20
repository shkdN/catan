import type { GameState } from "@catan/engine";
import type { MapTheme } from "./mapThemeToggle.types";

export type MatchSettingsPanelProps = {
  game: GameState;
  roomCode: string;
  playerNames: string[];
  viewerIndex: number;
  viewerIsActive: boolean;
  mapTheme: MapTheme;
  onMapThemeChange: (nextTheme: MapTheme) => void;
  onLeave?: () => void;
  isSpectator?: boolean;
  spectatorCount?: number;
};
