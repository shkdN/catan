import { useMemo } from "react";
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
 * Demo placements per map: two settlements (hex + corner) and two roads
 * (hex + side, where side `c` runs between corner c and c+1) for each player.
 * Each road sits on an edge that touches its paired settlement — side `c`
 * borders corner c and corner (c+1)%6 — so no piece floats unconnected.
 * Picked so the viewer (north) and opponent (south) footprints don't overlap
 * and produce a recognisable fog reveal in personal mode.
 */
type Placement = {
  settlements: ReadonlyArray<{ hex: number; corner: number }>;
  roads: ReadonlyArray<{ hex: number; side: number }>;
};

const PREVIEW_PLACEMENTS: Record<MapVariant, { viewer: Placement; opponent: Placement }> = {
  standard: {
    // Hex IDs (row-major from top): 0-2 top, 3-6, 7-11 mid, 12-15, 16-18 bottom.
    viewer: {
      settlements: [
        { hex: 1, corner: 3 }, //  top-row hex, lower-left vertex
        { hex: 5, corner: 0 }, //  upper-middle hex, upper-right vertex
      ],
      roads: [
        { hex: 1, side: 3 }, // hex 1 side 3 = edge corners 3→4 (touches corner 3)
        { hex: 5, side: 5 }, // hex 5 side 5 = edge corners 5→0 (touches corner 0)
      ],
    },
    opponent: {
      settlements: [
        { hex: 16, corner: 0 }, // bottom-row hex, upper-right vertex
        { hex: 17, corner: 1 }, // bottom-row hex, lower-right vertex
      ],
      roads: [
        { hex: 16, side: 0 }, // edge corners 0→1 (touches corner 0)
        { hex: 17, side: 1 }, // edge corners 1→2 (touches corner 1)
      ],
    },
  },
  israel: {
    // Hex IDs run row-major north → south. Hex 19 is the centroid; the
    // Galilee sits roughly 4-10, the Negev 25-32.
    viewer: {
      settlements: [
        { hex: 4, corner: 1 }, // Galilee
        { hex: 8, corner: 2 },
      ],
      roads: [
        { hex: 4, side: 0 }, // edge corners 0→1 (touches corner 1)
        { hex: 8, side: 2 }, // edge corners 2→3 (touches corner 2)
      ],
    },
    opponent: {
      settlements: [
        { hex: 26, corner: 4 }, // Negev
        { hex: 30, corner: 0 },
      ],
      roads: [
        { hex: 26, side: 4 }, // edge corners 4→5 (touches corner 4)
        { hex: 30, side: 5 }, // edge corners 5→0 (touches corner 0)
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

export function LobbyMapPreview({
  mapVariant,
  terrainMode,
  beginnerMap,
  gameMode,
  fogCoverage,
  fogVisibility,
  crazyNumbers,
  crazyNumbersEvery,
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

  const renderPlayerPieces = (
    pieces: typeof viewerPieces,
    colorIndex: number,
    hidden: boolean,
  ) => {
    if (hidden) return null;
    return (
      <g opacity={1}>
        {pieces.roads.map((r, i) => (
          <RoadMark key={`r-${colorIndex}-${i}`} {...r} colorIndex={colorIndex} />
        ))}
        {pieces.settlements.map((s, i) => (
          <SettlementMark key={`s-${colorIndex}-${i}`} x={s.x} y={s.y} colorIndex={colorIndex} />
        ))}
      </g>
    );
  };

  return (
    <div className="lobby-map-preview" aria-label="Board preview">
      <svg
        className="lobby-map-preview-svg"
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-hidden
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

        {/* Opponent always rendered; in personal fog they may sit on still-shrouded
            hexes, which is the point — you can see *your* footprint but theirs is
            hidden inside the shroud unless you happen to share a hex. */}
        {renderPlayerPieces(opponentPieces, OPPONENT_COLOR, personalFog)}
        {renderPlayerPieces(viewerPieces, VIEWER_COLOR, false)}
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
            ♺ Reshuffle every {crazyNumbersEvery} {crazyNumbersEvery === 1 ? "turn" : "turns"}
          </span>
        ) : null}
      </div>
      {fogActive ? (
        <div className="lobby-map-preview-legend" aria-hidden>
          <span className="lobby-map-preview-legend-item">
            <span
              className="lobby-map-preview-legend-swatch"
              style={{ background: PLAYER_ROOF[VIEWER_COLOR], borderColor: PLAYER_STROKE[VIEWER_COLOR] }}
            />
            You
          </span>
          <span className="lobby-map-preview-legend-item">
            <span
              className="lobby-map-preview-legend-swatch"
              style={{
                background: PLAYER_ROOF[OPPONENT_COLOR],
                borderColor: PLAYER_STROKE[OPPONENT_COLOR],
              }}
            />
            Opponent
          </span>
        </div>
      ) : null}
    </div>
  );
}
