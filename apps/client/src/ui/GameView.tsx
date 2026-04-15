import type { ReactNode } from 'react'

type Props = {
  phaseBanner: ReactNode
  board: ReactNode
  sidebar: ReactNode
  bottomBar: ReactNode
}

export function GameView({ phaseBanner, board, sidebar, bottomBar }: Props) {
  return (
    <div className="game-shell game-shell--colonist">
      {phaseBanner}
      <div className="game-main-split">
        <div className="board-column">
          {board}
          <footer className="game-bottom">{bottomBar}</footer>
        </div>
        <aside className="game-sidebar" aria-label="Game panels">
          {sidebar}
        </aside>
      </div>
    </div>
  )
}
