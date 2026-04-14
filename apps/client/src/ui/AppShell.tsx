import type { ReactNode } from 'react'

type Props = {
  children: ReactNode
  subtitle?: string
  /** Fills the viewport: board + dock fit one screen without page scroll. */
  playMode?: boolean
  headerActions?: ReactNode
  /** When false, the top bar (brand / subtitle / actions) is omitted. */
  showHeader?: boolean
}

export function AppShell({
  children,
  subtitle,
  playMode,
  headerActions,
  showHeader = true,
}: Props) {
  return (
    <div className={`app-root${playMode ? ' app-root--play' : ''}`}>
      {showHeader ? (
        <header className={`app-header${playMode ? ' app-header--compact' : ''}`}>
          <span className="app-brand">Island Match</span>
          <div className="app-header-right">
            {subtitle ? (
              <span className="app-header-meta">{subtitle}</span>
            ) : null}
            {headerActions}
          </div>
        </header>
      ) : null}
      <main className={`app-main${playMode ? ' app-main--play' : ''}`}>
        {children}
      </main>
    </div>
  )
}
