import type { Resource } from "@catan/shared";
import { drawBeachHalo } from "../drawing/drawBeachHalo";
import { drawChit } from "../drawing/drawChit";
import { drawHarborConnectors, drawHarborDocks } from "../drawing/drawHarbor";
import { drawTerrainHex } from "../drawing/drawTerrainHex";
import { createPaperPattern } from "../assets/PatternFactory";
import type { ThemePalette } from "../theme/palette";
import type { BoardLayout } from "../types";

export type StaticLayerInputs = {
  layout: BoardLayout;
  palette: ThemePalette;
  terrain: readonly string[];
  pip: ReadonlyArray<number | null>;
  tileImages: Record<string, HTMLImageElement>;
  paperImg: HTMLImageElement | null;
  glyphImages: Partial<Record<Resource, HTMLImageElement>>;
};

export class StaticLayer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d", { alpha: true })!;
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
  }

  render(inputs: StaticLayerInputs) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    const { layout, palette, terrain, pip, tileImages, paperImg, glyphImages } = inputs;
    const paperPattern = paperImg ? createPaperPattern(ctx, paperImg) : null;

    // Static layer holds only the ISLAND content (halo + tiles + harbors + chits).
    // The ocean is drawn by the dynamic layer so it can fill the entire viewport.
    drawBeachHalo(ctx, layout, palette);

    // Terrain hexes — each clipped to its skin path.
    const hexCount = layout.centers.length;
    for (let h = 0; h < hexCount; h++) {
      const t = terrain[h] ?? "desert";
      const img = tileImages[t] ?? tileImages.desert;
      if (!img) continue;
      drawTerrainHex(ctx, layout, h, img, paperPattern, palette);
    }

    drawHarborConnectors(ctx, layout, palette);
    drawHarborDocks(ctx, layout, palette, glyphImages);

    // Chits last (above the tiles).
    for (let h = 0; h < hexCount; h++) {
      const p = pip[h];
      if (p == null) continue;
      drawChit(ctx, layout, h, p);
    }
  }
}
