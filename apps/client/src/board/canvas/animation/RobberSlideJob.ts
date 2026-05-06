import { easeInOutCubic, type AnimationJob } from "./AnimationController";

const DURATION_MS = 800;

export class RobberSlideJob implements AnimationJob {
  readonly key = "robber-slide";
  private start: number | null = null;
  private done = false;
  /** Live offset (added to current robber hex center to get rendered position). */
  offsetX = 0;
  offsetY = 0;
  fromX: number;
  fromY: number;

  constructor(fromX: number, fromY: number) {
    this.fromX = fromX;
    this.fromY = fromY;
    this.offsetX = fromX;
    this.offsetY = fromY;
  }

  tick(now: number): boolean {
    if (this.start === null) this.start = now;
    const u = Math.min(1, (now - this.start) / DURATION_MS);
    const t = 1 - easeInOutCubic(u);
    this.offsetX = this.fromX * t;
    this.offsetY = this.fromY * t;
    if (u >= 1) {
      this.done = true;
      this.offsetX = 0;
      this.offsetY = 0;
    }
    return !this.done;
  }
}
