import type { BoardGraph, HarborKind } from "@catan/engine";
import { edgeMidpoint, hexCenterPixel, vertexPixel } from "@catan/engine";
import type { BoardLayout, CoastalDock } from "./types";
import { HEX_SIZE } from "./types";

function makeHexPath(cx: number, cy: number, radius: number, originX: number, originY: number): Path2D {
  const p = new Path2D();
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 3) * i - Math.PI / 6;
    const x = cx - originX + radius * Math.cos(ang);
    const y = cy - originY + radius * Math.sin(ang);
    if (i === 0) p.moveTo(x, y);
    else p.lineTo(x, y);
  }
  p.closePath();
  return p;
}

function collectCoastalDocks(graph: BoardGraph, size: number, centers: { x: number; y: number }[]): CoastalDock[] {
  let islandCx = 0;
  let islandCy = 0;
  for (const c of centers) {
    islandCx += c.x;
    islandCy += c.y;
  }
  islandCx /= Math.max(1, centers.length);
  islandCy /= Math.max(1, centers.length);

  const badgeOffset = size * 1.4;
  const out: CoastalDock[] = [];

  for (let eid = 0; eid < graph.edgeCount; eid++) {
    const harbor = graph.edgeHarbor[eid] as HarborKind | null;
    if (!harbor) continue;
    const [ha, hb] = graph.edgeHexes[eid]!;
    if (ha < 0 && hb < 0) continue;
    const m = edgeMidpoint(graph, eid, size);
    const [v0, v1] = graph.edgeVertices[eid]!;
    const p0 = vertexPixel(graph, v0, size);
    const p1 = vertexPixel(graph, v1, size);
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const L = Math.hypot(dx, dy) || 1;
    const tx = dx / L;
    const ty = dy / L;
    let ox = -ty;
    let oy = tx;
    const rdx = m.x - islandCx;
    const rdy = m.y - islandCy;
    if (ox * rdx + oy * rdy < 0) {
      ox = ty;
      oy = -tx;
    }
    out.push({
      eid,
      mx: m.x,
      my: m.y,
      bx: m.x + ox * badgeOffset,
      by: m.y + oy * badgeOffset,
      v0x: p0.x,
      v0y: p0.y,
      v1x: p1.x,
      v1y: p1.y,
      harbor,
    });
  }
  return out;
}

export function buildBoardLayout(graph: BoardGraph): BoardLayout {
  const centers = Array.from({ length: graph.hexCount }, (_, h) => hexCenterPixel(graph, h, HEX_SIZE));
  const tradeDocks = collectCoastalDocks(graph, HEX_SIZE, centers);

  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
  for (const c of centers) {
    mnx = Math.min(mnx, c.x - HEX_SIZE);
    mxx = Math.max(mxx, c.x + HEX_SIZE);
    mny = Math.min(mny, c.y - HEX_SIZE);
    mxy = Math.max(mxy, c.y + HEX_SIZE);
  }
  const pad = Math.round(HEX_SIZE * 1.6);
  const dockMargin = Math.round(HEX_SIZE * 1.35);
  let vx0 = mnx - pad;
  let vy0 = mny - pad;
  let vx1 = mxx + pad;
  let vy1 = mxy + pad;
  for (const d of tradeDocks) {
    vx0 = Math.min(vx0, d.bx - dockMargin, d.v0x, d.v1x);
    vx1 = Math.max(vx1, d.bx + dockMargin, d.v0x, d.v1x);
    vy0 = Math.min(vy0, d.by - dockMargin, d.v0y, d.v1y);
    vy1 = Math.max(vy1, d.by + dockMargin, d.v0y, d.v1y);
  }

  const hexPaths: Path2D[] = [];
  const hexSkinPaths: Path2D[] = [];
  const hexBeachOuter: Path2D[] = [];
  const hexBeachMid: Path2D[] = [];
  const hexBeachInner: Path2D[] = [];
  const hexFlash: Path2D[] = [];
  for (let h = 0; h < centers.length; h++) {
    const c = centers[h]!;
    hexPaths.push(makeHexPath(c.x, c.y, HEX_SIZE, vx0, vy0));
    hexSkinPaths.push(makeHexPath(c.x, c.y, HEX_SIZE - 4, vx0, vy0));
    hexBeachOuter.push(makeHexPath(c.x, c.y, HEX_SIZE + 44, vx0, vy0));
    hexBeachMid.push(makeHexPath(c.x, c.y, HEX_SIZE + 28, vx0, vy0));
    hexBeachInner.push(makeHexPath(c.x, c.y, HEX_SIZE + 4, vx0, vy0));
    hexFlash.push(makeHexPath(c.x, c.y, HEX_SIZE + 1, vx0, vy0));
  }

  return {
    graph,
    centers,
    hexPaths,
    hexSkinPaths,
    hexBeachOuter,
    hexBeachMid,
    hexBeachInner,
    hexFlash,
    tradeDocks,
    vx0,
    vy0,
    vx1,
    vy1,
    cssWidth: vx1 - vx0,
    cssHeight: vy1 - vy0,
    scale: 1,
  };
}
