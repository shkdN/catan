import { useEffect, useRef, useState } from "react";

/** Pip positions in a 3×3 grid (0–8) for standard six-sided die layouts. */
const PIP_CELLS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 3, 6, 2, 5, 8],
};

const TUMBLE_TICK_MS = 70;
const TUMBLE_DURATION_MS = 620;
const SETTLE_DURATION_MS = 480;

function DieFace({
  value,
  label,
  state,
  spinClass,
}: {
  value: number | null;
  label: string;
  state: "idle" | "tumbling" | "settled";
  spinClass: string;
}) {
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
  const stateClass =
    state === "tumbling"
      ? ` die-face--tumbling ${spinClass}`
      : state === "settled"
        ? " die-face--settled"
        : "";
  return (
    <div className={`die-face${stateClass}`} role="img" aria-label={label}>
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

type Phase = "idle" | "tumbling" | "settled";

function randomFace() {
  return 1 + Math.floor(Math.random() * 6);
}

function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function DiceDisplay({ a, b }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [tumbleA, setTumbleA] = useState<number | null>(null);
  const [tumbleB, setTumbleB] = useState<number | null>(null);
  /** Random rotation directions per roll so successive rolls look distinct. */
  const [spin, setSpin] = useState<{ a: string; b: string }>({
    a: "die-spin-a-cw",
    b: "die-spin-b-ccw",
  });
  const prevDiceRef = useRef<{ a: number | null; b: number | null }>({ a: null, b: null });

  useEffect(() => {
    const prev = prevDiceRef.current;
    prevDiceRef.current = { a, b };
    if (a == null || b == null) {
      setPhase("idle");
      return;
    }
    if (prev.a === a && prev.b === b) return;

    if (prefersReducedMotion()) {
      setPhase("settled");
      const t = setTimeout(() => setPhase("idle"), SETTLE_DURATION_MS);
      return () => clearTimeout(t);
    }

    setSpin({
      a: Math.random() < 0.5 ? "die-spin-a-cw" : "die-spin-a-ccw",
      b: Math.random() < 0.5 ? "die-spin-b-cw" : "die-spin-b-ccw",
    });
    setTumbleA(randomFace());
    setTumbleB(randomFace());
    setPhase("tumbling");

    const tick = setInterval(() => {
      setTumbleA(randomFace());
      setTumbleB(randomFace());
    }, TUMBLE_TICK_MS);

    const stopTumble = setTimeout(() => {
      clearInterval(tick);
      setPhase("settled");
    }, TUMBLE_DURATION_MS);

    const stopSettle = setTimeout(
      () => setPhase("idle"),
      TUMBLE_DURATION_MS + SETTLE_DURATION_MS,
    );

    return () => {
      clearInterval(tick);
      clearTimeout(stopTumble);
      clearTimeout(stopSettle);
    };
  }, [a, b]);

  const showA = phase === "tumbling" ? tumbleA : a;
  const showB = phase === "tumbling" ? tumbleB : b;
  const sum = a != null && b != null ? a + b : null;
  const labelA = a != null ? `First die: ${a}` : "First die: not rolled";
  const labelB = b != null ? `Second die: ${b}` : "Second die: not rolled";
  const sumLabel = sum != null ? `Total ${sum}` : "Dice not rolled yet";
  const sumStateClass =
    phase === "tumbling"
      ? " dice-display-sum--tumbling"
      : phase === "settled"
        ? " dice-display-sum--settled"
        : "";

  return (
    <div className={`dice-display${phase !== "idle" ? " dice-display--rolling" : ""}`}>
      <div className="dice-display-pair">
        <DieFace value={showA} label={labelA} state={phase} spinClass={spin.a} />
        <DieFace value={showB} label={labelB} state={phase} spinClass={spin.b} />
      </div>
      <div className="dice-display-sum-wrap">
        {sum != null ? (
          <span
            className={`dice-display-sum${sumStateClass}`}
            title={sumLabel}
            aria-live="polite"
          >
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
