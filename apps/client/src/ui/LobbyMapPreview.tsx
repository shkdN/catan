import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildBoardGraph,
  generateBoard,
  hexCenterPixel,
  MAP_DEFINITIONS,
  vertexPixel,
} from "@catan/engine";
import type { BoardGraph } from "@catan/engine";
import { isFogMode, type MapVariant } from "@catan/shared";
import { PLAYER_ROOF, PLAYER_STROKE } from "../playerColorTheme";
import { TERRAIN_TILE_SPRITES } from "../tileAssets";
import { FogHexArt } from "../board/FogHexArt";
import type { LobbyMapPreviewProps } from "./lobbyMapPreview.types";

const HEX_SIZE = 26;
const PREVIEW_SEED = 0x5e77;
const VIEWER_COLOR = 0;
const OPPONENT_COLOR = 1;

/**
 * Demo placements per map. Each player gets two settlements (hex + corner) and
 * a chain of roads (hex + side, where side `c` runs between corner c and c+1).
 * The viewer ("you") has a third road that extends one hex *past* the
 * settlement-reveal footprint — so in personal-fog mode you can see a hex that
 * is uncovered only because a road touches it, not a settlement. The viewer
 * sits in the north and the opponent in the south on both maps, so the two
 * footprints never overlap and the corner arrow labels point away from each
 * other.
 */
type Placement = {
  settlements: ReadonlyArray<{ hex: number; corner: number }>;
  roads: ReadonlyArray<{ hex: number; side: number }>;
};

const PREVIEW_PLACEMENTS: Record<MapVariant, { viewer: Placement; opponent: Placement }> = {
  standard: {
    // Hex IDs (row-major from top): 0-2 top, 3-6, 7-11 mid, 12-15, 16-18 bottom.
    // Keep both players on the outermost rows so the center+ring stays
    // shrouded under full-map fog and the rim-fog reveal is clearly different.
    viewer: {
      settlements: [
        { hex: 4, corner: 2 }, // bottom vertex of row-1 mid hex (touches hexes 4/8/9)
        { hex: 6, corner: 2 }, // bottom vertex of row-1 right hex (touches hexes 6/10/11)
      ],
      roads: [
        { hex: 4, side: 2 }, // LL edge of hex 4 — reveals hexes {4, 8} via the settlement
        { hex: 6, side: 1 }, // LR edge of hex 6 — reveals hexes {6, 11} via the settlement
        { hex: 3, side: 1 }, // LR edge of hex 3 — chains off road 1, uniquely uncovers hex 3
      ],
    },
    opponent: {
      settlements: [
        { hex: 13, corner: 2 }, // bottom of row-3 left-mid hex (touches 13/16/17)
        { hex: 15, corner: 3 }, // LL of row-3 right hex (touches 14/15/18)
      ],
      roads: [
        { hex: 13, side: 2 }, // LL edge of hex 13
        { hex: 15, side: 3 }, // LEFT edge of hex 15
      ],
    },
  },
  israel: {
    // Hex IDs run row-major north → south. Hex 19 is the centroid; the
    // Galilee sits roughly 4-10, the Negev 25-32.
    viewer: {
      settlements: [
        { hex: 5, corner: 2 }, // bottom of mid-Galilee hex (touches 5/8/9)
        { hex: 6, corner: 2 }, // bottom of east-Galilee hex (touches 6/9/10)
      ],
      roads: [
        { hex: 5, side: 2 }, // LL edge of hex 5 — reveals {5, 8}
        { hex: 6, side: 1 }, // LR edge of hex 6 — reveals {6, 10}
        { hex: 4, side: 1 }, // LR edge of hex 4 — chains off road 1, uniquely uncovers hex 4
      ],
    },
    opponent: {
      settlements: [
        { hex: 25, corner: 1 }, // northern Negev (touches 25/26/29)
        { hex: 28, corner: 3 }, // northern Negev east (touches 27/28/31)
      ],
      roads: [
        { hex: 25, side: 1 }, // LR edge of hex 25
        { hex: 28, side: 2 }, // LL edge of hex 28
      ],
    },
  },
};

function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    pts.push(`${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`);
  }
  return pts.join(" ");
}

function placementVertexIds(graph: BoardGraph, placement: Placement): number[] {
  return placement.settlements
    .map(({ hex, corner }) => graph.hexVertices[hex]?.[corner] ?? -1)
    .filter((v) => v >= 0);
}

function placementEdgeIds(graph: BoardGraph, placement: Placement): number[] {
  return placement.roads
    .map(({ hex, side }) => graph.hexEdges[hex]?.[side] ?? -1)
    .filter((e) => e >= 0);
}

function hexesTouchedByPlacement(graph: BoardGraph, placement: Placement): Set<number> {
  const touched = new Set<number>();
  for (const v of placementVertexIds(graph, placement)) {
    for (const h of graph.vertexHexes[v] ?? []) touched.add(h);
  }
  for (const e of placementEdgeIds(graph, placement)) {
    const [a, b] = graph.edgeHexes[e] ?? [-1, -1];
    if (a >= 0) touched.add(a);
    if (b >= 0) touched.add(b);
  }
  return touched;
}

function SettlementMark({ x, y, colorIndex }: { x: number; y: number; colorIndex: number }) {
  const stroke = PLAYER_STROKE[colorIndex] ?? "#333";
  const roof = PLAYER_ROOF[colorIndex] ?? "#ddd";
  return (
    <g transform={`translate(${x},${y})`} pointerEvents="none">
      <ellipse cx={0} cy={3.4} rx={4.2} ry={1} fill="#1a120e" opacity={0.32} />
      <rect x={-3.4} y={-0.6} width={6.8} height={4} rx={0.6} fill="#5d4037" stroke={stroke} strokeWidth={0.65} />
      <polygon
        points="-3.8,-0.6 0,-4.6 3.8,-0.6"
        fill={roof}
        stroke={stroke}
        strokeWidth={0.7}
        strokeLinejoin="round"
      />
    </g>
  );
}

function RoadMark({
  x1,
  y1,
  x2,
  y2,
  colorIndex,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  colorIndex: number;
}) {
  const stroke = PLAYER_STROKE[colorIndex] ?? "#333";
  const fill = PLAYER_ROOF[colorIndex] ?? "#ddd";
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={3.6} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={fill} strokeWidth={2.2} strokeLinecap="round" />
    </g>
  );
}

function formatTimerSeconds(s: number): string {
  if (s < 60) return `${s}s`;
  if (s % 60 === 0) return `${s / 60}m`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function buildTimerChip(
  roll: number | null,
  main: number | null,
  discard: number | null,
): string | null {
  const parts: string[] = [];
  if (roll != null) parts.push(`Roll ${formatTimerSeconds(roll)}`);
  if (main != null) parts.push(`Main ${formatTimerSeconds(main)}`);
  if (discard != null) parts.push(`Discard ${formatTimerSeconds(discard)}`);
  if (parts.length === 0) return null;
  return parts.join(" · ");
}

/**
 * Callout label tied to a board piece by an arrow. Used by the lobby preview
 * to mark which footprint is the viewer ("You") and which is the opponent.
 */
function ArrowLabel({
  anchor,
  label,
  pillWidth,
  pillHeight,
  text,
  colorIndex,
}: {
  anchor: { x: number; y: number };
  label: { x: number; y: number };
  pillWidth: number;
  pillHeight: number;
  text: string;
  colorIndex: number;
}) {
  const accent = PLAYER_STROKE[colorIndex] ?? "#222";
  // Unit vector from label center toward the anchor.
  const dx = anchor.x - label.x;
  const dy = anchor.y - label.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Exit point on the pill's bounding box, approximated as a rectangle.
  // Close enough for the stadium shape; any slight overrun is hidden by the
  // pill, which renders on top of the line.
  const halfW = pillWidth / 2;
  const halfH = pillHeight / 2;
  const tx = ux === 0 ? Infinity : halfW / Math.abs(ux);
  const ty = uy === 0 ? Infinity : halfH / Math.abs(uy);
  const t = Math.min(tx, ty);
  const startX = label.x + ux * t;
  const startY = label.y + uy * t;
  // Tip sits a few px before the anchor so the arrowhead doesn't bury inside
  // the settlement roof.
  const tipGap = 7;
  const tipX = anchor.x - ux * tipGap;
  const tipY = anchor.y - uy * tipGap;
  const headLen = 5;
  const headHalfW = 3.2;
  const baseX = tipX - ux * headLen;
  const baseY = tipY - uy * headLen;
  const perpX = -uy;
  const perpY = ux;
  const head = `${tipX},${tipY} ${baseX + perpX * headHalfW},${baseY + perpY * headHalfW} ${baseX - perpX * headHalfW},${baseY - perpY * headHalfW}`;
  return (
    <g pointerEvents="none">
      <line
        x1={startX}
        y1={startY}
        x2={tipX}
        y2={tipY}
        stroke={accent}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <polygon points={head} fill={accent} />
      <rect
        x={label.x - halfW}
        y={label.y - halfH}
        width={pillWidth}
        height={pillHeight}
        rx={halfH}
        fill="rgba(15, 22, 32, 0.85)"
        stroke={accent}
        strokeWidth={1}
      />
      <text
        x={label.x}
        y={label.y + 0.5}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={9}
        fontWeight={700}
        fontFamily='Cinzel, "DM Sans", system-ui, serif'
        fill="#f6e8c8"
        letterSpacing="0.1em"
      >
        {text}
      </text>
    </g>
  );
}

export function LobbyMapPreview({
  mapVariant,
  terrainMode,
  beginnerMap,
  gameMode,
  fogCoverage,
  fogVisibility,
  crazyNumbers,
  crazyNumbersEvery,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  roomDiscardPhaseSecondsPerTurn,
}: LobbyMapPreviewProps) {
  const {
    centers,
    terrain,
    numbers,
    fogged,
    viewBox,
    viewerPieces,
    opponentPieces,
  } = useMemo(() => {
    const graph = buildBoardGraph(MAP_DEFINITIONS[mapVariant]);
    const board = generateBoard(graph, PREVIEW_SEED, { mapVariant, terrainMode, beginnerMap });
    const cs = Array.from({ length: graph.hexCount }, (_, h) =>
      hexCenterPixel(graph, h, HEX_SIZE),
    );

    const placements = PREVIEW_PLACEMENTS[mapVariant];
    const viewerHexes = hexesTouchedByPlacement(graph, placements.viewer);
    const opponentHexes = hexesTouchedByPlacement(graph, placements.opponent);

    const viewerVertices = placementVertexIds(graph, placements.viewer);
    const viewerEdges = placementEdgeIds(graph, placements.viewer);
    const opponentVertices = placementVertexIds(graph, placements.opponent);
    const opponentEdges = placementEdgeIds(graph, placements.opponent);

    const foggedSet = new Set<number>();
    if (isFogMode(gameMode)) {
      const revealed = new Set<number>();
      board.terrain.forEach((t, h) => {
        if (t === "desert") revealed.add(h);
      });
      if (fogCoverage === "rim") {
        revealed.add(graph.centerHex);
        for (const n of graph.neighbors[graph.centerHex]!) revealed.add(n);
      }
      // Personal fog → only the viewer's footprint reveals hexes.
      // Shared fog → both players' footprints reveal hexes.
      for (const h of viewerHexes) revealed.add(h);
      if (fogVisibility !== "personal") {
        for (const h of opponentHexes) revealed.add(h);
      }
      for (let h = 0; h < graph.hexCount; h++) {
        if (!revealed.has(h)) foggedSet.add(h);
      }
    }

    const pad = HEX_SIZE * 1.2;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of cs) {
      if (c.x - HEX_SIZE < minX) minX = c.x - HEX_SIZE;
      if (c.y - HEX_SIZE < minY) minY = c.y - HEX_SIZE;
      if (c.x + HEX_SIZE > maxX) maxX = c.x + HEX_SIZE;
      if (c.y + HEX_SIZE > maxY) maxY = c.y + HEX_SIZE;
    }
    const vb = {
      x: minX - pad,
      y: minY - pad,
      w: maxX - minX + pad * 2,
      h: maxY - minY + pad * 2,
    };

    const toVertexPx = (v: number) => vertexPixel(graph, v, HEX_SIZE);
    const toEdgeEnds = (e: number) => {
      const [v0, v1] = graph.edgeVertices[e]!;
      const p0 = vertexPixel(graph, v0, HEX_SIZE);
      const p1 = vertexPixel(graph, v1, HEX_SIZE);
      return { x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y };
    };

    return {
      centers: cs,
      terrain: board.terrain,
      numbers: board.number,
      fogged: foggedSet,
      viewBox: vb,
      viewerPieces: {
        settlements: viewerVertices.map(toVertexPx),
        roads: viewerEdges.map(toEdgeEnds),
      },
      opponentPieces: {
        settlements: opponentVertices.map(toVertexPx),
        roads: opponentEdges.map(toEdgeEnds),
      },
    };
  }, [mapVariant, terrainMode, beginnerMap, gameMode, fogCoverage, fogVisibility]);

  const fogActive = isFogMode(gameMode);
  const personalFog = fogActive && fogVisibility === "personal";

  const renderPlayerPieces = (pieces: typeof viewerPieces, colorIndex: number) => (
    <g>
      {pieces.roads.map((r, i) => (
        <RoadMark key={`r-${colorIndex}-${i}`} {...r} colorIndex={colorIndex} />
      ))}
      {pieces.settlements.map((s, i) => (
        <SettlementMark key={`s-${colorIndex}-${i}`} x={s.x} y={s.y} colorIndex={colorIndex} />
      ))}
    </g>
  );

  // Callout positions. "You" tucks into the top-left sea, "Opponent" into the
  // bottom-right — the viewer's footprint sits north and the opponent's south
  // on both maps, so the diagonal arrows never cross. Pill widths are tuned
  // for the longest text we render ("Opponent" ≈ 56 px at the chosen font).
  const labelInset = 10;
  const pillH = 14;
  const youPillW = 32;
  const opponentPillW = 62;
  const youAnchor = viewerPieces.settlements[0];
  const opponentAnchor = opponentPieces.settlements[0];
  const youLabel = {
    x: viewBox.x + labelInset + youPillW / 2,
    y: viewBox.y + labelInset + pillH / 2,
  };
  const opponentLabel = {
    x: viewBox.x + viewBox.w - labelInset - opponentPillW / 2,
    y: viewBox.y + viewBox.h - labelInset - pillH / 2,
  };

  // ----- Zoom + pan -----
  // The "base" viewBox above always fits the whole board. When the user zooms
  // we shrink the displayed window into the base viewBox and slide it around
  // with pan. Pan is in base-viewBox units and is clamped so the window can't
  // leave the board. Reset whenever the user picks a different map.
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 4;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [mapVariant]);

  const maxPanX = (viewBox.w * (1 - 1 / zoom)) / 2;
  const maxPanY = (viewBox.h * (1 - 1 / zoom)) / 2;
  const clampedPan = {
    x: Math.max(-maxPanX, Math.min(maxPanX, pan.x)),
    y: Math.max(-maxPanY, Math.min(maxPanY, pan.y)),
  };
  const displayedVb = {
    x: viewBox.x + (viewBox.w * (1 - 1 / zoom)) / 2 + clampedPan.x,
    y: viewBox.y + (viewBox.h * (1 - 1 / zoom)) / 2 + clampedPan.y,
    w: viewBox.w / zoom,
    h: viewBox.h / zoom,
  };
  const isZoomed = zoom > 1.001;

  // Apply a new zoom level while keeping the point under (cursorScreenX, Y)
  // pinned to the same on-screen position — standard "zoom toward cursor".
  const zoomTo = (
    nextZoomRaw: number,
    cursorScreenX: number,
    cursorScreenY: number,
  ) => {
    if (!svgRef.current) return;
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
    if (Math.abs(next - zoom) < 1e-4) return;
    const rect = svgRef.current.getBoundingClientRect();
    const sx = (cursorScreenX - rect.left) / rect.width;
    const sy = (cursorScreenY - rect.top) / rect.height;
    const vx = displayedVb.x + sx * displayedVb.w;
    const vy = displayedVb.y + sy * displayedVb.h;
    const newW = viewBox.w / next;
    const newH = viewBox.h / next;
    const newVbX = vx - sx * newW;
    const newVbY = vy - sy * newH;
    const newPanX = newVbX - viewBox.x - (viewBox.w * (1 - 1 / next)) / 2;
    const newPanY = newVbY - viewBox.y - (viewBox.h * (1 - 1 / next)) / 2;
    setZoom(next);
    setPan({ x: newPanX, y: newPanY });
  };

  // React makes wheel events passive by default, so preventDefault on the
  // synthetic event is a no-op — attach the listener natively with
  // `passive: false` so the page doesn't scroll behind the preview.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      zoomTo(zoom * factor, e.clientX, e.clientY);
    };
    svg.addEventListener("wheel", handler, { passive: false });
    return () => svg.removeEventListener("wheel", handler);
    // We depend on zoom + the displayedVb inputs so the closure captures
    // current values. (React's wheel handler can't preventDefault, hence
    // the native attachment.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, clampedPan.x, clampedPan.y, viewBox.x, viewBox.y, viewBox.w, viewBox.h]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isZoomed) return;
    dragRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: clampedPan.x,
      startPanY: clampedPan.y,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dx = e.clientX - dragRef.current.startClientX;
    const dy = e.clientY - dragRef.current.startClientY;
    const dvx = (dx / rect.width) * displayedVb.w;
    const dvy = (dy / rect.height) * displayedVb.h;
    setPan({
      x: dragRef.current.startPanX - dvx,
      y: dragRef.current.startPanY - dvy,
    });
  };

  const onPointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const zoomFromCenter = (factor: number) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    zoomTo(zoom * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const svgCursor = isZoomed ? (isDragging ? "grabbing" : "grab") : "default";

  return (
    <div className="lobby-map-preview" aria-label="Board preview">
      <svg
        ref={svgRef}
        className="lobby-map-preview-svg"
        viewBox={`${displayedVb.x} ${displayedVb.y} ${displayedVb.w} ${displayedVb.h}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-hidden
        style={{ cursor: svgCursor, touchAction: isZoomed ? "none" : "auto" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <defs>
          <radialGradient id="lobbyPreviewFog" cx="0.5" cy="0.5" r="0.7">
            <stop offset="0%" stopColor="#3a4a5e" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#1a2230" stopOpacity="0.96" />
          </radialGradient>
          <linearGradient id="lobbyPreviewSea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3a6c8c" />
            <stop offset="100%" stopColor="#1f4660" />
          </linearGradient>
          <radialGradient id="lobbyPreviewChit" cx="0.5" cy="0.4" r="0.7">
            <stop offset="0%" stopColor="#fff4d6" />
            <stop offset="100%" stopColor="#d6b878" />
          </radialGradient>
        </defs>

        <rect
          x={viewBox.x}
          y={viewBox.y}
          width={viewBox.w}
          height={viewBox.h}
          fill="url(#lobbyPreviewSea)"
        />

        {centers.map((c, h) => {
          const pts = hexPoints(c.x, c.y, HEX_SIZE);
          const t = terrain[h] ?? "desert";
          const isFogged = fogged.has(h);
          const num = numbers[h];
          const isHot = num === 6 || num === 8;
          return (
            <g key={`prev-h${h}`}>
              <clipPath id={`lobbyPrevHexClip${h}`}>
                <polygon points={pts} />
              </clipPath>
              <g clipPath={`url(#lobbyPrevHexClip${h})`}>
                <image
                  href={TERRAIN_TILE_SPRITES[t] ?? TERRAIN_TILE_SPRITES.desert!}
                  x={c.x - HEX_SIZE}
                  y={c.y - HEX_SIZE}
                  width={HEX_SIZE * 2}
                  height={HEX_SIZE * 2}
                  preserveAspectRatio="xMidYMid slice"
                />
                {isFogged ? (
                  <>
                    <polygon points={pts} fill="url(#lobbyPreviewFog)" />
                    <FogHexArt cx={c.x} cy={c.y} hexSize={HEX_SIZE} />
                  </>
                ) : null}
              </g>
              <polygon
                points={pts}
                fill="none"
                stroke="rgba(60, 36, 10, 0.55)"
                strokeWidth={0.8}
                strokeLinejoin="round"
              />
              {!isFogged && num != null ? (
                <g pointerEvents="none">
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={HEX_SIZE * 0.36}
                    fill="url(#lobbyPreviewChit)"
                    stroke="#3b2416"
                    strokeWidth={0.7}
                  />
                  <text
                    x={c.x}
                    y={c.y + HEX_SIZE * 0.12}
                    textAnchor="middle"
                    fontSize={HEX_SIZE * (isHot ? 0.48 : 0.42)}
                    fontWeight={700}
                    fontFamily='Cinzel, "DM Sans", system-ui, serif'
                    fill={isHot ? "#a51c1c" : "#2b1c0a"}
                  >
                    {num}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}

        {/* Both players' pieces are always drawn over the fog so the preview
            can clearly label "you" vs. "opponent". In personal-fog mode the
            terrain under the opponent stays shrouded, but their position is
            visible — a fair preview of the rule (you'd see their pieces if
            their hex was uncovered). */}
        {renderPlayerPieces(opponentPieces, OPPONENT_COLOR)}
        {renderPlayerPieces(viewerPieces, VIEWER_COLOR)}
        {!isZoomed && youAnchor ? (
          <ArrowLabel
            anchor={youAnchor}
            label={youLabel}
            pillWidth={youPillW}
            pillHeight={pillH}
            text="You"
            colorIndex={VIEWER_COLOR}
          />
        ) : null}
        {!isZoomed && opponentAnchor ? (
          <ArrowLabel
            anchor={opponentAnchor}
            label={opponentLabel}
            pillWidth={opponentPillW}
            pillHeight={pillH}
            text="Opponent"
            colorIndex={OPPONENT_COLOR}
          />
        ) : null}
      </svg>
      <div className="lobby-map-preview-tags">
        {fogActive ? (
          <span className="lobby-map-preview-tag">
            {fogCoverage === "full" ? "Full-map fog" : "Rim fog"}
            {personalFog ? " · Personal" : " · Shared"}
          </span>
        ) : null}
        {crazyNumbers ? (
          <span className="lobby-map-preview-tag lobby-map-preview-tag--crazy">
            ♺ Numbers reshuffle every {crazyNumbersEvery} {crazyNumbersEvery === 1 ? "turn" : "turns"}
          </span>
        ) : null}
        {(() => {
          const label = buildTimerChip(
            roomRollPhaseSecondsPerTurn,
            roomMainPhaseSecondsPerTurn,
            roomDiscardPhaseSecondsPerTurn,
          );
          if (!label) return null;
          return (
            <span className="lobby-map-preview-tag lobby-map-preview-tag--timer">
              ⏱ {label}
            </span>
          );
        })()}
      </div>
      <div className="lobby-map-preview-zoom" aria-label="Zoom controls">
        <button
          type="button"
          className="lobby-map-preview-zoom-btn"
          onClick={() => zoomFromCenter(1.4)}
          disabled={zoom >= MAX_ZOOM - 1e-3}
          aria-label="Zoom in"
          title="Zoom in"
        >
          +
        </button>
        <button
          type="button"
          className="lobby-map-preview-zoom-btn"
          onClick={() => zoomFromCenter(1 / 1.4)}
          disabled={!isZoomed}
          aria-label="Zoom out"
          title="Zoom out"
        >
          −
        </button>
        {isZoomed ? (
          <button
            type="button"
            className="lobby-map-preview-zoom-btn lobby-map-preview-zoom-btn--reset"
            onClick={resetView}
            aria-label="Reset view"
            title="Reset view"
          >
            ⟳
          </button>
        ) : null}
      </div>
    </div>
  );
}
