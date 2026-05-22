/**
 * "Crazy numbers" chit re-shuffle animations. Pure, React-free helpers shared
 * by App.tsx (which picks the animation) and Board.tsx (which times each chit).
 * Everything is deterministic so every client animates a reshuffle identically.
 */

export type ChitAnimKind = "flip" | "spin" | "scatter" | "pop" | "gather";

const ORDER: ChitAnimKind[] = ["flip", "spin", "scatter", "pop", "gather"];

/** 32-bit integer hash — deterministic, decent spread. */
function hash(a: number, b: number): number {
  let h = (a | 0) ^ Math.imul(((b | 0) ^ 0x9e3779b9) >>> 0, 0x85ebca6b);
  h = Math.imul((h ^ (h >>> 15)) >>> 0, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Hashed value in [0, 1). */
function rnd01(a: number, b: number): number {
  return hash(a, b) / 0x100000000;
}

/**
 * Pick one of the four animations for a reshuffle, deterministically from the
 * game-state version — so every player and spectator sees the same one.
 */
export function pickChitAnim(version: number): ChitAnimKind {
  return ORDER[hash(version, 0x5bd1e995) % ORDER.length]!;
}

/** Per-chit timing (and, for scatter, per-chit offset). */
export type ChitAnimStyle = {
  /** CSS animation-delay, in ms. */
  delayMs: number;
  /** Scatter only: inline CSS custom properties `--sx` / `--sy` / `--sr`. */
  vars?: Record<string, string>;
};

/**
 * Timing + offsets for one chit's reshuffle animation. `seq` (the game version
 * at the reshuffle) seeds the scatter randomness, so the offsets are stable
 * across re-renders and identical on every client. `cx,cy` is this chit's
 * centre; `centerX,centerY` the board centroid; `maxDist` the largest
 * chit-to-centroid distance (used to normalise the flip ripple).
 */
export function chitAnimStyle(
  kind: ChitAnimKind,
  hexIndex: number,
  seq: number,
  cx: number,
  cy: number,
  centerX: number,
  centerY: number,
  maxDist: number,
): ChitAnimStyle {
  switch (kind) {
    case "flip": {
      // Ripple the flips outward from the board centre.
      const frac = maxDist > 0 ? Math.hypot(cx - centerX, cy - centerY) / maxDist : 0;
      return { delayMs: Math.round(frac * 420) };
    }
    case "spin":
      // Gentle sweep, hex by hex.
      return { delayMs: Math.min(hexIndex * 20, 380) };
    case "scatter": {
      const ang = rnd01(hexIndex, seq) * Math.PI * 2;
      const mag = 40 + rnd01(hexIndex, seq ^ 0x1111) * 55;
      const rot = (rnd01(hexIndex, seq ^ 0x2222) - 0.5) * 320;
      return {
        delayMs: Math.round(rnd01(hexIndex, seq ^ 0x3333) * 120),
        vars: {
          "--sx": `${(Math.cos(ang) * mag).toFixed(2)}px`,
          "--sy": `${(Math.sin(ang) * mag).toFixed(2)}px`,
          "--sr": `${rot.toFixed(1)}deg`,
        },
      };
    }
    case "pop":
      return { delayMs: (hexIndex % 8) * 32 };
    case "gather": {
      // Every chit converges on the board centroid, then bursts back out.
      const gr = (rnd01(hexIndex, seq ^ 0x4444) - 0.5) * 320;
      return {
        delayMs: Math.round(rnd01(hexIndex, seq ^ 0x5555) * 150),
        vars: {
          "--gx": `${(centerX - cx).toFixed(2)}px`,
          "--gy": `${(centerY - cy).toFixed(2)}px`,
          "--gr": `${gr.toFixed(1)}deg`,
        },
      };
    }
  }
}
