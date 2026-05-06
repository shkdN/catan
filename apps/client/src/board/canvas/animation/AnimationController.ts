export interface AnimationJob {
  /** Unique tag, used to dedupe jobs of the same kind. */
  readonly key: string;
  /** Returns true while the job is still active. */
  tick(now: number): boolean;
}

export class AnimationController {
  private jobs = new Map<string, AnimationJob>();
  private raf = 0;
  private onFrame: (() => void) | null = null;

  setOnFrame(cb: () => void) {
    this.onFrame = cb;
  }

  add(job: AnimationJob) {
    this.jobs.set(job.key, job);
    this.start();
  }

  has(key: string): boolean {
    return this.jobs.has(key);
  }

  get(key: string): AnimationJob | undefined {
    return this.jobs.get(key);
  }

  remove(key: string) {
    this.jobs.delete(key);
  }

  get isActive(): boolean {
    return this.jobs.size > 0;
  }

  start() {
    if (this.raf !== 0 || this.jobs.size === 0) return;
    const loop = (now: number) => {
      this.raf = 0;
      const dead: string[] = [];
      for (const [key, job] of this.jobs) {
        if (!job.tick(now)) dead.push(key);
      }
      for (const k of dead) this.jobs.delete(k);
      this.onFrame?.();
      if (this.jobs.size > 0) {
        this.raf = requestAnimationFrame(loop);
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    if (this.raf !== 0) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.jobs.clear();
    this.onFrame = null;
  }
}

export function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
