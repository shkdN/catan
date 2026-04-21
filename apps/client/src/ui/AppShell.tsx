import type { ReactNode } from "react";
import { CinematicBackdrop } from "./CinematicBackdrop";

type Props = {
  children: ReactNode;
  /** Fills the viewport: board + dock fit one screen without page scroll. */
  playMode?: boolean;
};

export function AppShell({ children, playMode }: Props) {
  return (
    <>
      <CinematicBackdrop variant={playMode ? "game" : "menu"} />
      <div className={`app-root${playMode ? " app-root--play" : ""}`}>
        <main className={`app-main${playMode ? " app-main--play" : ""}`}>{children}</main>
      </div>
    </>
  );
}
