import type { ReactNode } from "react";

type Props = {
  phaseBanner: ReactNode;
  playerRoster: ReactNode;
  board: ReactNode;
  dock: ReactNode;
};

export function GameView({ phaseBanner, playerRoster, board, dock }: Props) {
  return (
    <div className="game-shell">
      {phaseBanner}
      <div className="player-roster-scroll">{playerRoster}</div>
      <div className="game-layout">
        <div className="board-wrap">
          <div className="board-frame">
            <div className="board-svg-host">{board}</div>
          </div>
        </div>
        <aside className="dock">{dock}</aside>
      </div>
    </div>
  );
}
