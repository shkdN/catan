import type { DiceHistogramEntry, DiceRollBarPoint } from "./types";

const LIGHT = {
  bar: "#2d6fd4",
  peak: "#1a4a9a",
  seven: "#d05034",
  sevenPeak: "#9a2818",
} as const;

const DARK = {
  bar: "#4a9eff",
  peak: "#7ab8ff",
  seven: "#ff8a5a",
  sevenPeak: "#ffb27a",
} as const;

type BarPalette = { bar: string; peak: string; seven: string; sevenPeak: string };

function fillFor(
  sum: number,
  count: number,
  peak: number,
  c: BarPalette,
): string {
  const isPeak = peak > 0 && count === peak;
  if (sum === 7) return isPeak ? c.sevenPeak : c.seven;
  return isPeak ? c.peak : c.bar;
}

export function buildDiceRollBarData(
  histogram: DiceHistogramEntry[],
  theme: "light" | "dark",
): DiceRollBarPoint[] {
  const c = theme === "dark" ? DARK : LIGHT;
  const peak = Math.max(0, ...histogram.map((h) => h.count));
  return histogram.map((e) => ({
    name: String(e.sum),
    count: e.count,
    fill: fillFor(e.sum, e.count, peak, c),
  }));
}
