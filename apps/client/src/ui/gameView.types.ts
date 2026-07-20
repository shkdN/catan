import type { ReactNode } from "react";
import type { MapTheme } from "./mapThemeToggle.types";

export type GameViewProps = {
  mapTheme: MapTheme;
  phaseBanner: ReactNode;
  board: ReactNode;
  sidebar: ReactNode;
  bottomBar: ReactNode;
  playersRail?: ReactNode;
};
