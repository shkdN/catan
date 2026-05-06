import { easeOutBack, type AnimationJob } from "./AnimationController";

const DURATION_MS = 380;

export type BuildingKind = "settlement" | "city";

export class BuildingSpawnJob implements AnimationJob {
  readonly key: string;
  private start: number | null = null;
  private done = false;
  progress = 0;

  constructor(kind: BuildingKind, public readonly vertexId: number) {
    this.key = `${kind}-spawn:${vertexId}`;
  }

  tick(now: number): boolean {
    if (this.start === null) this.start = now;
    const u = Math.min(1, (now - this.start) / DURATION_MS);
    this.progress = Math.max(0, Math.min(1, easeOutBack(u)));
    if (u >= 1) this.done = true;
    return !this.done;
  }
}
