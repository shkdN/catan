import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  subtitle?: string;
  /** Fills the viewport: board + dock fit one screen without page scroll. */
  playMode?: boolean;
};

export function AppShell({ children, subtitle, playMode }: Props) {
  return (
    <div className={`app-root${playMode ? " app-root--play" : ""}`}>
      <header className={`app-header${playMode ? " app-header--compact" : ""}`}>
        <span className="app-brand">Island Match</span>
        {subtitle ? <span className="app-header-meta">{subtitle}</span> : <span className="app-header-meta" />}
      </header>
      <main className={`app-main${playMode ? " app-main--play" : ""}`}>{children}</main>
    </div>
  );
}
