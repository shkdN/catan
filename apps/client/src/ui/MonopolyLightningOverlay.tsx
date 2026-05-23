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

  // Anchor for the convergence flash — every bolt lands at this point.
  const target = paths[0]!.to;

  // Each line is roughly straight but with a noticeable midpoint perturbation
  // so it reads as a bolt rather than a perfectly straight gold rule.
  return (
    <AnimatePresence>
      <motion.svg
        key={trigger.version}
        className="monopoly-lightning"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        exit={{ opacity: 0 }}
        transition={{ duration: 2.4, times: [0, 0.08, 0.82, 1], ease: "easeOut" }}
        onAnimationComplete={() => onDone()}
        aria-hidden
      >
        {/* Convergence flash — a gold radial pulse on the monopolist's card
            so the chain's destination is impossible to miss. Fires after the
            bolts have started striking, expands and fades. */}
        <motion.circle
          cx={target.x}
          cy={target.y}
          r={20}
          className="monopoly-lightning-flash"
          initial={{ opacity: 0, scale: 0.4 }}
          animate={{ opacity: [0, 0.85, 0.55, 0], scale: [0.4, 2.6, 3.4, 4.2] }}
          transition={{
            duration: 1.5,
            ease: [0.2, 0.6, 0.2, 1],
            delay: 0.35,
            times: [0, 0.25, 0.55, 1],
          }}
          style={{ transformOrigin: `${target.x}px ${target.y}px` }}
        />
        {paths.map((line, i) => {
          const dx = line.to.x - line.from.x;
          const dy = line.to.y - line.from.y;
          const dist = Math.hypot(dx, dy);
          // Per-bolt midpoint offset perpendicular to the line — wider jag so
          // the bolts arc visibly even when two roster cards sit close.
          const nx = -dy / (dist || 1);
          const ny = dx / (dist || 1);
          const jagBase = Math.max(40, Math.min(140, dist * 0.32));
          const jag = (i % 2 === 0 ? 1 : -1) * jagBase;
          const m1x = line.from.x + dx * 0.32 + nx * jag;
          const m1y = line.from.y + dy * 0.32 + ny * jag;
          const m2x = line.from.x + dx * 0.68 - nx * jag * 0.7;
          const m2y = line.from.y + dy * 0.68 - ny * jag * 0.7;
          const d = `M ${line.from.x} ${line.from.y} L ${m1x} ${m1y} L ${m2x} ${m2y} L ${line.to.x} ${line.to.y}`;
          // Two-layer bolt: thick dark halo for contrast on parchment +
          // bright core on top. Both follow the same path-length animation so
          // they stroke together; theme overrides recolour each layer.
          const transition = {
            duration: 1.05,
            ease: [0.4, 0, 0.2, 1] as const,
            delay: i * 0.1,
            times: [0, 0.55, 1],
          };
          return (
            <g key={i}>
              <motion.path
                d={d}
                fill="none"
                className="monopoly-lightning-halo"
                strokeWidth={18}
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
                strokeWidth={9}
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
          <filter id="monopolyLightningGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" result="b" />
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
