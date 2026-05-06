import type { GameState } from "@catan/engine";
import { edgeMidpoint, vertexPixel } from "@catan/engine";
import type { PlayerColorIndex } from "@catan/shared";
import type { GameVisualDeltas } from "../../../hooks/gameVisualDeltas/types";
import { colorSlotForPlayer, PLAYER_FILL, PLAYER_ROOF, PLAYER_STROKE } from "../../../playerColorTheme";
import { layoutBoardRoads } from "../../roadLayout";
import type { BoardRoadLayoutItem } from "../../types";
import { createBrickPattern, createWavePattern } from "../assets/PatternFactory";
import { drawCity } from "../drawing/drawCity";
import {
  drawEdgeHighlight,
  drawHexHighlight,
  drawProductionFlash,
  drawVertexHighlight,
} from "../drawing/drawHighlights";
import { drawOceanFull } from "../drawing/drawOcean";
import { drawRoad } from "../drawing/drawRoad";
import { drawRobber } from "../drawing/drawRobber";
import { drawSettlement } from "../drawing/drawSettlement";
import type { ThemePalette } from "../theme/palette";
import type { BoardLayout } from "../types";
import { HEX_SIZE } from "../types";
import type { BuildingSpawnJob } from "../animation/BuildingSpawnJob";
import type { RoadSpawnJob } from "../animation/RoadSpawnJob";
import type { RobberSlideJob } from "../animation/RobberSlideJob";

export type DynamicLayerInputs = {
  layout: BoardLayout;
  palette: ThemePalette;
  state: GameState;
  visualDeltas: GameVisualDeltas;
  highlightVertices: Set<number>;
  highlightEdges: Set<number>;
  highlightHexes: Set<number>;
  playerColorIndices?: readonly (PlayerColorIndex | undefined)[];
  pulseAlpha: number;
  robberPeek: boolean;
  staticCanvas: HTMLCanvasElement | null;
  roadSpawnJobs: ReadonlyMap<number, RoadSpawnJob>;
  robberSlide: RobberSlideJob | null;
  buildingJobs: ReadonlyMap<string, BuildingSpawnJob>;
  /** The user-visible area inside the wrap (board panel), CSS pixels. */
  visibleW: number;
  visibleH: number;
};

export type FitTransform = {
  scale: number;
  offsetX: number;
  offsetY: number;
  drawW: number;
  drawH: number;
};

export class DynamicLayer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: true })!;
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    // Intentionally do NOT touch canvas.style.width/height — sizing is handled
    // by the React shell which sizes the canvas to fill its container.
  }

  /**
   * Aspect-fit the logical board (logicalW × logicalH) inside the **visible**
   * area (visibleW × visibleH), then center the result on the **canvas** so
   * the canvas can extend past the visible area for an "infinite ocean" feel
   * when the user pans.
   */
  computeFit(
    logicalW: number,
    logicalH: number,
    visibleW: number,
    visibleH: number,
  ): FitTransform {
    const visibleAspect = Math.max(1, visibleW) / Math.max(1, visibleH);
    const a = logicalW / Math.max(1, logicalH);
    let drawW: number;
    let drawH: number;
    if (visibleAspect > a) {
      drawH = visibleH;
      drawW = drawH * a;
    } else {
      drawW = visibleW;
      drawH = drawW / a;
    }
    return {
      scale: drawW / Math.max(1, logicalW),
      offsetX: (this.cssW - drawW) / 2,
      offsetY: (this.cssH - drawH) / 2,
      drawW,
      drawH,
    };
  }

  render(inputs: DynamicLayerInputs) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    const { layout, palette, state, visualDeltas, playerColorIndices, staticCanvas } = inputs;
    const fit = this.computeFit(
      layout.cssWidth,
      layout.cssHeight,
      inputs.visibleW,
      inputs.visibleH,
    );

    // Ocean fills the entire canvas; pan/zoom limits in BoardCanvas keep the
    // user from scrolling past the island content.
    const islandCx = fit.offsetX + fit.drawW / 2;
    const islandCy = fit.offsetY + fit.drawH / 2;
    const islandSpan = Math.max(fit.drawW, fit.drawH);
    const wavePattern = createWavePattern(ctx, palette);
    drawOceanFull(ctx, this.cssW, this.cssH, islandCx, islandCy, islandSpan, palette, wavePattern);

    if (staticCanvas) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(staticCanvas, fit.offsetX, fit.offsetY, fit.drawW, fit.drawH);
    }
    // Apply aspect-fit transform on top of the dpr-scale so logical coords land
    // in the same area the static blit covers.
    ctx.setTransform(
      fit.scale * this.dpr,
      0,
      0,
      fit.scale * this.dpr,
      fit.offsetX * this.dpr,
      fit.offsetY * this.dpr,
    );

    // Per-render brick pattern (cheap; cached pattern factory builds 26x10 offscreen).
    const brickPattern = createBrickPattern(ctx, palette);

    // Production flashes on hexes.
    for (const h of visualDeltas.productionHexes) {
      drawProductionFlash(ctx, layout, h);
    }

    // Hex highlights (yellow ring).
    for (const h of inputs.highlightHexes) {
      drawHexHighlight(ctx, layout, h, inputs.pulseAlpha);
    }

    // Roads.
    if (state.roads.size > 0) {
      const items = layoutBoardRoads(state.graph, state.roads, HEX_SIZE, visualDeltas, playerColorIndices);
      for (const it of items) {
        this.renderRoad(it, palette, brickPattern, inputs);
      }
    }

    // Settlements (vertices that are not cities).
    for (const [vid, pl] of state.settlements) {
      if (state.cities.has(vid)) continue;
      const slot = colorSlotForPlayer(pl, playerColorIndices);
      const pPx = vertexPixel(state.graph, vid, HEX_SIZE);
      const x = pPx.x - layout.vx0;
      const y = pPx.y - layout.vy0;
      const job = inputs.buildingJobs.get(`settlement-spawn:${vid}`);
      ctx.save();
      ctx.translate(x, y);
      drawSettlement(ctx, {
        stroke: PLAYER_STROKE[slot]!,
        roof: PLAYER_ROOF[slot]!,
        spawnProgress: job ? job.progress : undefined,
      });
      ctx.restore();
    }

    // Cities.
    for (const [vid, pl] of state.cities) {
      const slot = colorSlotForPlayer(pl, playerColorIndices);
      const pPx = vertexPixel(state.graph, vid, HEX_SIZE);
      const x = pPx.x - layout.vx0;
      const y = pPx.y - layout.vy0;
      const job = inputs.buildingJobs.get(`city-spawn:${vid}`);
      ctx.save();
      ctx.translate(x, y);
      drawCity(ctx, {
        stroke: PLAYER_STROKE[slot]!,
        roof: PLAYER_ROOF[slot]!,
        spawnProgress: job ? job.progress : undefined,
      });
      ctx.restore();
    }

    // Robber.
    {
      const c = layout.centers[state.robberHex];
      if (c) {
        const slide = inputs.robberSlide;
        const x = c.x - layout.vx0 + (slide ? slide.offsetX : 0);
        const y = c.y - layout.vy0 - 8 + (slide ? slide.offsetY : 0);
        ctx.save();
        ctx.translate(x, y);
        drawRobber(ctx, { peek: inputs.robberPeek });
        ctx.restore();
      }
    }

    // Edge highlights.
    for (const e of inputs.highlightEdges) {
      const m = edgeMidpoint(state.graph, e, HEX_SIZE);
      drawEdgeHighlight(ctx, m.x - layout.vx0, m.y - layout.vy0, 0, inputs.pulseAlpha);
    }

    // Vertex highlights.
    for (const v of inputs.highlightVertices) {
      const p = vertexPixel(state.graph, v, HEX_SIZE);
      drawVertexHighlight(ctx, p.x - layout.vx0, p.y - layout.vy0, inputs.pulseAlpha);
    }

    // Discard pattern (avoid keeping a long-lived reference past the frame).
    void brickPattern;
  }

  private renderRoad(
    item: BoardRoadLayoutItem,
    palette: ThemePalette,
    brickPattern: CanvasPattern | null,
    inputs: DynamicLayerInputs,
  ) {
    const ctx = this.ctx;
    const job = inputs.roadSpawnJobs.get(item.eid);
    const sweep = item.spawnR ? job?.progress ?? 0 : undefined;

    ctx.save();
    ctx.translate(item.mx - inputs.layout.vx0, item.my - inputs.layout.vy0);
    ctx.rotate((item.ang * Math.PI) / 180);
    drawRoad(ctx, {
      length: item.renderLength,
      accent: item.fill,
      accentStroke: item.stroke,
      brickPattern,
      palette,
      sweepProgress: sweep,
    });
    ctx.restore();

    // Player FILL/STROKE/ROOF references kept reachable so dead-code elim stays accurate.
    void PLAYER_FILL;
  }
}
