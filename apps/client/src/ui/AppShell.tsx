import type { ReactNode } from 'react'

type Props = {
  children: ReactNode
  /** Fills the viewport: board + dock fit one screen without page scroll. */
  playMode?: boolean
}

export function AppShell({
  children,
  playMode,
}: Props) {
  return (
    <div className={`app-root${playMode ? ' app-root--play' : ''}`}>
      <main className={`app-main${playMode ? ' app-main--play' : ''}`}>
        {children}
      </main>
    </div>
  )
}
