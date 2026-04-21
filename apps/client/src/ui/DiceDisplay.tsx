/** Pip positions in a 3×3 grid (0–8) for standard six-sided die layouts. */
const PIP_CELLS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 3, 6, 2, 5, 8],
};

function DieFace({ value, label }: { value: number | null; label: string }) {
  if (value == null) {
    return (
      <div className="die-face die-face--empty" role="img" aria-label={label}>
        <svg className="die-empty-rune" viewBox="0 0 24 24" aria-hidden>
          <circle cx="12" cy="12" r="6.5" fill="none" strokeWidth="1.3" />
          <circle cx="12" cy="12" r="1.8" />
        </svg>
      </div>
    );
  }
  const cells = value >= 1 && value <= 6 ? PIP_CELLS[value]! : [];
  return (
    <div className="die-face" role="img" aria-label={label}>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={`die-cell${cells.includes(i) ? " die-cell--pip" : ""}`} />
      ))}
    </div>
  );
}

type Props = {
  a: number | null;
  b: number | null;
};

export function DiceDisplay({ a, b }: Props) {
  const sum = a != null && b != null ? a + b : null;
  const labelA = a != null ? `First die: ${a}` : "First die: not rolled";
  const labelB = b != null ? `Second die: ${b}` : "Second die: not rolled";
  const sumLabel = sum != null ? `Total ${sum}` : "Dice not rolled yet";

  return (
    <div className="dice-display">
      <div className="dice-display-pair">
        <DieFace value={a} label={labelA} />
        <DieFace value={b} label={labelB} />
      </div>
      <div className="dice-display-sum-wrap">
        {sum != null ? (
          <span className="dice-display-sum" title={sumLabel}>
            {sum}
          </span>
        ) : (
          <span
            className="dice-display-sum dice-display-sum--pending"
            title={sumLabel}
            aria-label={sumLabel}
          >
            —
          </span>
        )}
      </div>
    </div>
  );
}
