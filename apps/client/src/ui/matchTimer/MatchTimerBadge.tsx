import type { MatchTimerBadgeProps } from "./types";

export function MatchTimerBadge({ label, compact = false }: MatchTimerBadgeProps) {
  if (compact) {
    return (
      <span className="phase-match-time phase-match-time--compact" aria-live="polite" title="Match timer">
        {label}
      </span>
    );
  }
  return (
    <div className="phase-banner-match">
      <span className="phase-match-label">Match timer</span>
      <span className="phase-match-time" aria-live="polite">
        {label}
      </span>
    </div>
  );
}
