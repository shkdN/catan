import { easeOutCubic, type AnimationJob } from "./AnimationController";

const DURATION_MS = 450;

export class RoadSpawnJob implements AnimationJob {
  readonly key: string;
  private start: number | null = null;
  private done = false;
  /** Latest sweep progress in [0,1]. */
  progress = 0;

  constructor(public readonly eid: number) {
    this.key = `road-spawn:${eid}`;
  }

  tick(now: number): boolean {
    if (this.start === null) this.start = now;
    const u = Math.min(1, (now - this.start) / DURATION_MS);
    this.progress = easeOutCubic(u);
    if (u >= 1) this.done = true;
    return !this.done;
  }
}
