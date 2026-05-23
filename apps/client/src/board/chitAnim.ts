/**
 * "Crazy numbers" chit re-shuffle animations. Pure, React-free helpers shared
 * by App.tsx (which picks the animation) and Board.tsx (which times each chit).
 * Everything is deterministic so every client animates a reshuffle identically.
 */

export type ChitAnimKind =
  | "flip"
  | "spin"
  | "swap"
  | "pop"
  | "gather"
  | "wave"
  | "cascade"
  | "shake"
  | "dissolve"
  | "slotMachine"
  | "mirrorFlip"
  | "tornado";

const ORDER: ChitAnimKind[] = [
  "flip",
  "spin",
  "swap",
  "pop",
  "gather",
  "wave",
  "cascade",
  "shake",
  "dissolve",
  "slotMachine",
  "mirrorFlip",
  "tornado",
];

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
 * Pick one of the twelve animations for a reshuffle, deterministically from
 * the game-state version — so every player and spectator sees the same one.
 */
export function pickChitAnim(version: number): ChitAnimKind {
  return ORDER[hash(version, 0x5bd1e995) % ORDER.length]!;
}

/** Per-chit timing (and, for swap/gather/tornado, per-chit CSS custom properties). */
export type ChitAnimStyle = {
  /** CSS animation-delay, in ms. */
  delayMs: number;
  /** Optional inline CSS custom properties — gather/tornado: `--gx`/`--gy`/`--gr`; swap: `--mx`/`--my`. */
  vars?: Record<string, string>;
};

/**
 * Timing + offsets for one chit's reshuffle animation. `seq` (the game version
 * at the reshuffle) seeds per-chit randomness. `cx,cy` is this chit's centre;
 * `centerX,centerY` the board centroid; `maxDist` the largest chit-to-centroid
 * distance (used to normalise the flip ripple and other position-based
 * staggers). For `swap`, `sourceX,sourceY` is the pixel centre of the hex
 * this chit's number came from (or this hex's own centre if the number
 * didn't move).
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
  sourceX?: number,
  sourceY?: number,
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
    case "swap": {
      // Each chit slides from its number's previous hex to this hex. All chits
      // move together — no stagger — so the whole board reshuffles at once.
      return {
        delayMs: 0,
        vars: {
          "--mx": `${((sourceX ?? cx) - cx).toFixed(2)}px`,
          "--my": `${((sourceY ?? cy) - cy).toFixed(2)}px`,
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
    case "wave": {
      // Left-to-right sinusoidal sweep — delay proportional to horizontal
      // position. Each chit bobs up briefly as the wave passes over it.
      const frac = maxDist > 0 ? Math.max(0, (cx - centerX + maxDist) / (2 * maxDist)) : 0;
      return { delayMs: Math.round(frac * 400) };
    }
    case "cascade": {
      // Top-to-bottom drop-in — delay proportional to vertical position.
      const frac = maxDist > 0 ? Math.max(0, (cy - centerY + maxDist) / (2 * maxDist)) : 0;
      return { delayMs: Math.round(frac * 320) };
    }
    case "shake":
      // Board-level animation — no per-chit motion. Class still applied so
      // future per-chit polish can hook in.
      return { delayMs: 0 };
    case "dissolve":
      // Per-chit scale-and-glow with a tiny stagger so they don't all pop at once.
      return { delayMs: Math.min(hexIndex * 18, 220) };
    case "slotMachine":
      // ChitPiece cycles the rendered digit via JS for the first ~500ms before
      // settling. The CSS class is mostly a marker; no transform animation.
      return { delayMs: 0 };
    case "mirrorFlip":
      // Board-level scaleX flip — no per-chit motion.
      return { delayMs: 0 };
    case "tornado": {
      // Variant of gather with a violent spin during the convergence phase.
      const gr = (rnd01(hexIndex, seq ^ 0x6666) - 0.5) * 720;
      return {
        delayMs: Math.round(rnd01(hexIndex, seq ^ 0x7777) * 120),
        vars: {
          "--gx": `${(centerX - cx).toFixed(2)}px`,
          "--gy": `${(centerY - cy).toFixed(2)}px`,
          "--gr": `${gr.toFixed(1)}deg`,
        },
      };
    }
  }
}

/**
 * "swap" animation matching — pair each `next[h]` with some `prev[h']` carrying
 * the same value, returning `sources[h] = h'`. Prefers `h' = h` so chits whose
 * value didn't change stay put. Nulls (deserts) map to themselves. Order-stable,
 * so every client computes the same pairing.
 */
export function computeSwapSources(
  prev: readonly (number | null)[],
  next: readonly (number | null)[],
): number[] {
  const N = next.length;
  const used = new Array<boolean>(N).fill(false);
  const sources = new Array<number>(N);
  // First pass — chits that didn't move (same value at same hex) prefer their own hex.
  for (let h = 0; h < N; h++) {
    const v = next[h];
    if (v === null) {
      sources[h] = h;
      continue;
    }
    if (prev[h] === v && !used[h]) {
      sources[h] = h;
      used[h] = true;
    } else {
      sources[h] = -1;
    }
  }
  // Second pass — match remaining chits to any unused prev hex with the same value.
  for (let h = 0; h < N; h++) {
    if (sources[h] !== -1) continue;
    const v = next[h];
    for (let h2 = 0; h2 < N; h2++) {
      if (used[h2]) continue;
      if (prev[h2] === v) {
        sources[h] = h2;
        used[h2] = true;
        break;
      }
    }
    if (sources[h] === -1) sources[h] = h; // safety fallback (valid permutation never needs this)
  }
  return sources;
}
