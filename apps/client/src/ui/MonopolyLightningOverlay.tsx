import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

type Point = { x: number; y: number };

type Props = {
  /** Set on a fresh monopoly ActionHint; cleared by parent on done. */
  trigger: { player: number; lostFrom: number[]; version: number } | null;
  onDone: () => void;
};

function elementCenter(el: Element | null): Point | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function rosterCenter(player: number): Point | null {
  return elementCenter(
    document.querySelector(`.player-roster-card[data-player-index="${player}"]`),
  );
}

/**
 * Monopoly chain-lightning — when a Monopoly card is played, a thin gold line
 * is drawn from each opponent who lost cards to the player who played the
 * monopoly. Each line strokes itself in via `stroke-dashoffset`, holds, then
 * fades out.
 */
export function MonopolyLightningOverlay({ trigger, onDone }: Props) {
  const [paths, setPaths] = useState<{ from: Point; to: Point }[] | null>(null);

  useEffect(() => {
    if (!trigger) {
      setPaths(null);
      return;
    }
    const to = rosterCenter(trigger.player);
    if (!to) {
      onDone();
      return;
    }
    const lines: { from: Point; to: Point }[] = [];
    for (const opponent of trigger.lostFrom) {
      const from = rosterCenter(opponent);
      if (from) lines.push({ from, to });
    }
    if (lines.length === 0) {
      onDone();
      return;
    }
    setPaths(lines);
  }, [trigger, onDone]);

  if (!trigger || !paths) return null;

  // Each line is roughly straight but with a slight midpoint perturbation so
  // it reads as a bolt rather than a perfectly straight gold rule.
  return (
    <AnimatePresence>
      <motion.svg
        key={trigger.version}
        className="monopoly-lightning"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        exit={{ opacity: 0 }}
        transition={{ duration: 1.7, times: [0, 0.12, 0.8, 1], ease: "easeOut" }}
        onAnimationComplete={() => onDone()}
        aria-hidden
      >
        {paths.map((line, i) => {
          const dx = line.to.x - line.from.x;
          const dy = line.to.y - line.from.y;
          const dist = Math.hypot(dx, dy);
          // Per-bolt midpoint offset perpendicular to the line.
          const nx = -dy / (dist || 1);
          const ny = dx / (dist || 1);
          const jag = (i % 2 === 0 ? 1 : -1) * Math.min(60, dist * 0.18);
          const m1x = line.from.x + dx * 0.35 + nx * jag;
          const m1y = line.from.y + dy * 0.35 + ny * jag;
          const m2x = line.from.x + dx * 0.65 - nx * jag * 0.7;
          const m2y = line.from.y + dy * 0.65 - ny * jag * 0.7;
          const d = `M ${line.from.x} ${line.from.y} L ${m1x} ${m1y} L ${m2x} ${m2y} L ${line.to.x} ${line.to.y}`;
          // Two-layer bolt: thick dark halo for contrast on parchment +
          // bright core on top. Both follow the same path-length animation so
          // they stroke together; theme overrides recolour each layer.
          const transition = {
            duration: 0.85,
            ease: [0.4, 0, 0.2, 1] as const,
            delay: i * 0.08,
            times: [0, 0.55, 1],
          };
          return (
            <g key={i}>
              <motion.path
                d={d}
                fill="none"
                className="monopoly-lightning-halo"
                strokeWidth={9}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: [0, 1, 1], opacity: [0, 0.85, 0.85] }}
                transition={transition}
              />
              <motion.path
                d={d}
                fill="none"
                className="monopoly-lightning-core"
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#monopolyLightningGlow)"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: [0, 1, 1], opacity: [0, 1, 1] }}
                transition={transition}
              />
            </g>
          );
        })}
        <defs>
          <filter id="monopolyLightningGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
      </motion.svg>
    </AnimatePresence>
  );
}
