import type { Resource } from "@catan/shared";
import { roundRect } from "../assets/PatternFactory";
import type { ThemePalette } from "../theme/palette";
import type { BoardLayout } from "../types";
import { HEX_SIZE } from "../types";

export function drawHarborConnectors(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  palette: ThemePalette,
) {
  ctx.save();
  ctx.strokeStyle = palette.pierStroke;
  ctx.globalAlpha = palette.pierOpacity;
  ctx.lineWidth = HEX_SIZE * 0.046;
  ctx.lineCap = "round";
  if (palette.pierShadowAlpha > 0) {
    ctx.shadowColor = `rgba(3,10,18,${palette.pierShadowAlpha})`;
    ctx.shadowBlur = 3;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;
  }
  ctx.beginPath();
  for (const d of layout.tradeDocks) {
    const bx = d.bx - layout.vx0;
    const by = d.by - layout.vy0;
    const v0x = d.v0x - layout.vx0;
    const v0y = d.v0y - layout.vy0;
    const v1x = d.v1x - layout.vx0;
    const v1y = d.v1y - layout.vy0;
    ctx.moveTo(bx, by);
    ctx.lineTo(v0x, v0y);
    ctx.moveTo(bx, by);
    ctx.lineTo(v1x, v1y);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawHarborDocks(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  palette: ThemePalette,
  glyphImages: Partial<Record<Resource, HTMLImageElement>>,
) {
  for (const d of layout.tradeDocks) {
    const harbor = d.harbor;
    if (!harbor) continue;
    const bx = d.bx - layout.vx0;
    const by = d.by - layout.vy0;
    const isGeneric = harbor.type === "generic";
    const w = isGeneric ? 52 : 64;
    const h = isGeneric ? 26 : 28;
    drawHarborChip(ctx, bx, by, w, h, palette);
    if (isGeneric) {
      drawHarborText(ctx, bx, by, "3:1", 14, palette.harborChipText);
    } else {
      const res = harbor.type === "specific" ? (harbor.resource as Resource) : null;
      if (res) {
        const img = glyphImages[res];
        if (img) {
          ctx.drawImage(img, bx - 26, by - 12, 24, 24);
        }
      }
      drawHarborText(ctx, bx + 14, by, "2:1", 12, palette.harborChipText);
    }
  }
}

function drawHarborChip(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  palette: ThemePalette,
) {
  ctx.save();
  if (palette.harborChipShadowAlpha > 0) {
    ctx.shadowColor = `rgba(6,18,28,${palette.harborChipShadowAlpha})`;
    ctx.shadowBlur = 5;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;
  }
  ctx.fillStyle = palette.harborChipFill;
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 8);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.harborChipStroke;
  ctx.stroke();
  ctx.restore();
}

function drawHarborText(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  fontSize: number,
  color: string,
) {
  ctx.save();
  ctx.font = `800 ${fontSize}px "DM Sans", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}
