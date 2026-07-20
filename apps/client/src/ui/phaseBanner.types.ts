import type { GameState } from "@catan/engine";
import type { BotDifficulty, PlayerColorIndex } from "@catan/shared";
import type { MapTheme } from "./mapThemeToggle.types";

export type PhaseBannerProps = {
  game: GameState;
  roomCode: string;
  matchDurationLabel: string;
  playerNames: string[];
  viewerIndex: number;
  viewerIsActive: boolean;
  mapTheme: MapTheme;
  onMapThemeChange: (nextTheme: MapTheme) => void;
  onLeave?: () => void;
  isSpectator?: boolean;
  spectatorCount?: number;
  playerColorIndices?: PlayerColorIndex[];
  playerHandSizes?: number[];
  playerDevCounts?: number[];
  playerIsBot?: boolean[];
  playerBotDifficulty?: (BotDifficulty | null)[];
};
