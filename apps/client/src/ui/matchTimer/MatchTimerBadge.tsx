import type { MatchTimerBadgeProps } from "./types";

export function MatchTimerBadge({ label }: MatchTimerBadgeProps) {
  return (
    <div className="phase-banner-match">
      <span className="phase-match-label">Match timer</span>
      <span className="phase-match-time" aria-live="polite">
        {label}
      </span>
    </div>
  );
}
