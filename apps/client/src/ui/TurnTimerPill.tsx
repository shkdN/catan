type Props = {
  seconds: number;
  warnSeconds?: number;
  disabled?: boolean;
};

function formatTurnClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function TurnTimerPill({ seconds, warnSeconds = 20, disabled = false }: Props) {
  const urgent = !disabled && seconds <= warnSeconds && seconds > 0;
  const empty = !disabled && seconds <= 0;
  return (
    <span
      className={`bottom-bar-turn-timer${disabled ? " bottom-bar-turn-timer--observer" : ""}${urgent ? " bottom-bar-turn-timer--urgent" : ""}${empty ? " bottom-bar-turn-timer--empty" : ""}`}
      aria-live="polite"
      aria-disabled={disabled ? true : undefined}
    >
      {formatTurnClock(seconds)}
    </span>
  );
}
