import type { AnimationJob } from "./AnimationController";

const PERIOD_MS = 1250;

/**
 * Continuous job that drives the highlight pulse alpha on each frame.
 * The owning renderer removes it whenever no highlights are present.
 */
export class HighlightPulseJob implements AnimationJob {
  readonly key = "highlight-pulse";
  alpha = 1;
  private start = -1;

  tick(now: number): boolean {
    if (this.start < 0) this.start = now;
    const u = ((now - this.start) % PERIOD_MS) / PERIOD_MS;
    // Sin wave between 0.55 and 1.0 to mimic the CSS pulse shape.
    this.alpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(u * Math.PI * 2));
    return true;
  }
}
