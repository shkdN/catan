import type { GameState } from "@catan/engine";
import type { Resource } from "@catan/shared";
import { emptyGameVisualDeltas, type GameVisualDeltas } from "../../hooks/gameVisualDeltas/types";
import { AnimationController } from "./animation/AnimationController";
import { BuildingSpawnJob } from "./animation/BuildingSpawnJob";
import { HighlightPulseJob } from "./animation/HighlightPulseJob";
import { RoadSpawnJob } from "./animation/RoadSpawnJob";
import { RobberSlideJob } from "./animation/RobberSlideJob";
import { DynamicLayer } from "./layers/DynamicLayer";
import { StaticLayer } from "./layers/StaticLayer";
import { ENABLE_HIGHLIGHT_PULSE, paletteFor, type ThemePalette } from "./theme/palette";
import type { BoardLayout, RendererInputs } from "./types";
import type { MapTheme } from "../../ui/mapThemeToggle.types";

export type BoardRendererOpts = {
  dynamicCanvas: HTMLCanvasElement;
  layout: BoardLayout;
  tileImages: Record<string, HTMLImageElement>;
  paperImg: HTMLImageElement | null;
  glyphImages: Partial<Record<Resource, HTMLImageElement>>;
};

export class BoardRenderer {
  private staticLayer = new StaticLayer();
  private dynamicLayer: DynamicLayer;
  private anim = new AnimationController();
  private layout: BoardLayout;
  private theme: MapTheme = "day";
  private palette: ThemePalette;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  /** The user-visible area within the canvas (smaller than canvas when expanded for ocean). */
  private visibleW = 0;
  private visibleH = 0;
  private staticDirty = true;
  private dynamicDirty = true;
  private rafQueued = false;

  private tileImages: Record<string, HTMLImageElement>;
  private paperImg: HTMLImageElement | null;
  private glyphImages: Partial<Record<Resource, HTMLImageElement>>;

  private state: GameState | null = null;
  private visualDeltas: GameVisualDeltas = emptyGameVisualDeltas();
  /** Snapshot of the static-layer inputs to detect content (not reference) changes. */
  private staticTerrainSnap: string[] | null = null;
  private staticPipSnap: (number | null)[] | null = null;
  private highlightVertices: Set<number> = new Set();
  private highlightEdges: Set<number> = new Set();
  private highlightHexes: Set<number> = new Set();
  private playerColorIndices: readonly (import("@catan/shared").PlayerColorIndex | undefined)[] | undefined;

  private roadJobs = new Map<number, RoadSpawnJob>();
  private buildingJobs = new Map<string, BuildingSpawnJob>();
  private robberSlide: RobberSlideJob | null = null;
  private pulseJob: HighlightPulseJob | null = null;
  private prevRobberHex: number | null = null;

  private robberPeek = false;

  constructor(opts: BoardRendererOpts) {
    this.layout = opts.layout;
    this.tileImages = opts.tileImages;
    this.paperImg = opts.paperImg;
    this.glyphImages = opts.glyphImages;
    this.dynamicLayer = new DynamicLayer(opts.dynamicCanvas);
    this.palette = paletteFor(this.theme);
    // Size the static (offscreen) canvas to logical board dims at native dpr.
    this.staticLayer.resize(this.layout.cssWidth, this.layout.cssHeight, this.dpr);
    this.anim.setOnFrame(() => {
      this.dynamicDirty = true;
      this.flush();
    });
  }

  setLayout(layout: BoardLayout) {
    this.layout = layout;
    this.staticLayer.resize(layout.cssWidth, layout.cssHeight, this.dpr);
    this.staticDirty = true;
    this.dynamicDirty = true;
    this.queue();
  }

  /**
   * Sets the canvas backing-store size and the visible (board panel) sub-area.
   * The canvas may be larger than the visible area so panning reveals more
   * ocean. The board itself is aspect-fit within `visibleW × visibleH`.
   */
  setSize(canvasW: number, canvasH: number, visibleW: number, visibleH: number) {
    const sameCanvas = canvasW === this.cssW && canvasH === this.cssH;
    const sameVisible = visibleW === this.visibleW && visibleH === this.visibleH;
    if (sameCanvas && sameVisible) return;
    this.cssW = canvasW;
    this.cssH = canvasH;
    this.visibleW = visibleW;
    this.visibleH = visibleH;
    if (!sameCanvas) {
      this.dynamicLayer.resize(canvasW, canvasH, this.dpr);
    }
    this.dynamicDirty = true;
    this.queue();
  }

  setPixelRatio(dpr: number) {
    if (Math.abs(dpr - this.dpr) < 0.01) return;
    this.dpr = dpr;
    this.staticLayer.resize(this.layout.cssWidth, this.layout.cssHeight, dpr);
    this.dynamicLayer.resize(this.cssW, this.cssH, dpr);
    this.staticDirty = true;
    this.dynamicDirty = true;
    this.queue();
  }

  /** Returns the current aspect-fit transform for the board within the canvas. */
  getFit() {
    return this.dynamicLayer.computeFit(
      this.layout.cssWidth,
      this.layout.cssHeight,
      this.visibleW,
      this.visibleH,
    );
  }

  setRobberPeek(peek: boolean) {
    if (this.robberPeek === peek) return;
    this.robberPeek = peek;
    this.dynamicDirty = true;
    this.queue();
  }

  /** Force a re-render of the static layer (e.g. after a webfont becomes available). */
  invalidateStatic() {
    this.staticDirty = true;
    this.dynamicDirty = true;
    this.queue();
  }

  setInputs(next: RendererInputs) {
    const prevState = this.state;
    const prevTheme = this.theme;

    this.state = next.state;
    this.visualDeltas = next.visualDeltas;
    this.highlightVertices = next.highlightVertices;
    this.highlightEdges = next.highlightEdges;
    this.highlightHexes = next.highlightHexes;
    this.playerColorIndices = next.playerColorIndices;

    if (next.theme !== prevTheme) {
      this.theme = next.theme;
      this.palette = paletteFor(next.theme);
      this.staticDirty = true;
    }
    if (this.didStaticContentChange(next.state.terrain, next.state.number)) {
      this.staticDirty = true;
    }

    // Spawn animation jobs from visualDeltas (only when transitioning to a new state).
    if (prevState !== next.state) {
      for (const eid of next.visualDeltas.spawningRoadEdgeIds) {
        if (!this.roadJobs.has(eid)) {
          const job = new RoadSpawnJob(eid);
          this.roadJobs.set(eid, job);
          this.anim.add(job);
        }
      }
      for (const vid of next.visualDeltas.spawningSettlementVertices) {
        const key = `settlement-spawn:${vid}`;
        if (!this.buildingJobs.has(key)) {
          const job = new BuildingSpawnJob("settlement", vid);
          this.buildingJobs.set(key, job);
          this.anim.add(job);
        }
      }
      for (const vid of next.visualDeltas.newCityAtVertices) {
        const key = `city-spawn:${vid}`;
        if (!this.buildingJobs.has(key)) {
          const job = new BuildingSpawnJob("city", vid);
          this.buildingJobs.set(key, job);
          this.anim.add(job);
        }
      }
      const upVid = next.visualDeltas.cityUpgradedAtVertex;
      if (upVid != null) {
        const key = `city-spawn:${upVid}`;
        if (!this.buildingJobs.has(key)) {
          const job = new BuildingSpawnJob("city", upVid);
          this.buildingJobs.set(key, job);
          this.anim.add(job);
        }
      }
    }

    // Robber slide: detect hex change between consecutive renders.
    if (this.prevRobberHex !== null && this.prevRobberHex !== next.state.robberHex) {
      const g = next.state.graph;
      const fromH = this.prevRobberHex;
      if (
        fromH >= 0 &&
        fromH < g.hexCount &&
        next.state.robberHex >= 0 &&
        next.state.robberHex < g.hexCount
      ) {
        const fromC = this.layout.centers[fromH];
        const toC = this.layout.centers[next.state.robberHex];
        if (fromC && toC) {
          this.robberSlide?.tick(performance.now()); // mark prior slide done
          if (this.robberSlide) this.anim.remove(this.robberSlide.key);
          const slide = new RobberSlideJob(fromC.x - toC.x, fromC.y - toC.y);
          this.robberSlide = slide;
          this.anim.add(slide);
        }
      }
    }
    this.prevRobberHex = next.state.robberHex;

    // Maintain pulse job lifecycle.
    const anyHighlights =
      next.highlightVertices.size > 0 ||
      next.highlightEdges.size > 0 ||
      next.highlightHexes.size > 0;
    if (ENABLE_HIGHLIGHT_PULSE && anyHighlights) {
      if (!this.pulseJob) {
        this.pulseJob = new HighlightPulseJob();
        this.anim.add(this.pulseJob);
      }
    } else if (this.pulseJob) {
      this.anim.remove(this.pulseJob.key);
      this.pulseJob = null;
    }

    // Drop completed road jobs whose progress reached 1 (anim controller already removed; clear our map).
    for (const [eid, job] of this.roadJobs) {
      if (!this.anim.has(job.key)) this.roadJobs.delete(eid);
    }
    for (const [k, job] of this.buildingJobs) {
      if (!this.anim.has(job.key)) this.buildingJobs.delete(k);
    }
    if (this.robberSlide && !this.anim.has(this.robberSlide.key)) {
      this.robberSlide = null;
    }

    void prevState;
    this.dynamicDirty = true;
    this.queue();
  }

  destroy() {
    this.anim.destroy();
    if (this.rafQueued) cancelAnimationFrame(this.pendingFrame);
    this.rafQueued = false;
  }

  private pendingFrame = 0;

  /** Returns true and snapshots the inputs when terrain or pip *contents* differ. */
  private didStaticContentChange(
    terrain: readonly string[],
    pip: ReadonlyArray<number | null>,
  ): boolean {
    let dirty = false;
    if (this.staticTerrainSnap === null || this.staticTerrainSnap.length !== terrain.length) {
      dirty = true;
    } else {
      for (let i = 0; i < terrain.length; i++) {
        if (this.staticTerrainSnap[i] !== terrain[i]) {
          dirty = true;
          break;
        }
      }
    }
    if (!dirty) {
      if (this.staticPipSnap === null || this.staticPipSnap.length !== pip.length) {
        dirty = true;
      } else {
        for (let i = 0; i < pip.length; i++) {
          if (this.staticPipSnap[i] !== pip[i]) {
            dirty = true;
            break;
          }
        }
      }
    }
    if (dirty) {
      this.staticTerrainSnap = [...terrain];
      this.staticPipSnap = [...pip];
    }
    return dirty;
  }

  private queue() {
    if (this.rafQueued) return;
    this.rafQueued = true;
    this.pendingFrame = requestAnimationFrame(() => {
      this.rafQueued = false;
      this.flush();
    });
  }

  private flush() {
    if (this.cssW <= 0 || this.cssH <= 0) return;
    if (!this.state) return;
    if (this.staticDirty) {
      try {
        this.staticLayer.render({
          layout: this.layout,
          palette: this.palette,
          terrain: this.state.terrain,
          pip: this.state.number,
          tileImages: this.tileImages,
          paperImg: this.paperImg,
          glyphImages: this.glyphImages,
        });
      } catch (err) {
        console.error("BoardRenderer: static layer render failed", err);
      }
      this.staticDirty = false;
      this.dynamicDirty = true;
    }
    if (this.dynamicDirty) {
      try {
        this.dynamicLayer.render({
          layout: this.layout,
          palette: this.palette,
          state: this.state,
          visualDeltas: this.visualDeltas,
          highlightVertices: this.highlightVertices,
          highlightEdges: this.highlightEdges,
          highlightHexes: this.highlightHexes,
          playerColorIndices: this.playerColorIndices,
          pulseAlpha: this.pulseJob?.alpha ?? 1,
          robberPeek: this.robberPeek,
          staticCanvas: this.staticLayer.canvas,
          roadSpawnJobs: this.roadJobs,
          robberSlide: this.robberSlide,
          buildingJobs: this.buildingJobs,
          visibleW: this.visibleW,
          visibleH: this.visibleH,
        });
      } catch (err) {
        console.error("BoardRenderer: dynamic layer render failed", err);
      }
      this.dynamicDirty = false;
    }
  }
}
