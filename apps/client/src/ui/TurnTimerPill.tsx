type Props = {
  seconds: number;
  warnSeconds?: number;
};

function formatTurnClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function TurnTimerPill({ seconds, warnSeconds = 20 }: Props) {
  const urgent = seconds <= warnSeconds && seconds > 0;
  const empty = seconds <= 0;
  return (
    <span
      className={`bottom-bar-turn-timer${urgent ? " bottom-bar-turn-timer--urgent" : ""}${empty ? " bottom-bar-turn-timer--empty" : ""}`}
      aria-live="polite"
    >
      {formatTurnClock(seconds)}
    </span>
  );
}
