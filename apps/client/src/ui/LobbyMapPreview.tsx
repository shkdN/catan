import { useMemo } from "react";
import {
  buildBoardGraph,
  generateBoard,
  hexCenterPixel,
  MAP_DEFINITIONS,
} from "@catan/engine";
import { isFogMode } from "@catan/shared";
import { TERRAIN_TILE_SPRITES } from "../tileAssets";
import { FogHexArt } from "../board/FogHexArt";
import type { LobbyMapPreviewProps } from "./lobbyMapPreview.types";

const HEX_SIZE = 26;
const PREVIEW_SEED = 0x5e77;

function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    pts.push(`${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`);
  }
  return pts.join(" ");
}

export function LobbyMapPreview({
  mapVariant,
  terrainMode,
  beginnerMap,
  gameMode,
  fogCoverage,
  fogVisibility,
}: LobbyMapPreviewProps) {
  const { centers, terrain, numbers, fogged, viewBox } = useMemo(() => {
    const graph = buildBoardGraph(MAP_DEFINITIONS[mapVariant]);
    const board = generateBoard(graph, PREVIEW_SEED, { mapVariant, terrainMode, beginnerMap });
    const cs = Array.from({ length: graph.hexCount }, (_, h) =>
      hexCenterPixel(graph, h, HEX_SIZE),
    );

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

    return {
      centers: cs,
      terrain: board.terrain,
      numbers: board.number,
      fogged: foggedSet,
      viewBox: vb,
    };
  }, [mapVariant, terrainMode, beginnerMap, gameMode, fogCoverage]);

  const fogActive = isFogMode(gameMode);
  const personalFog = fogActive && fogVisibility === "personal";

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
      </svg>
      {fogActive ? (
        <span className="lobby-map-preview-tag">
          {fogCoverage === "full" ? "Full-map fog" : "Rim fog"}
          {personalFog ? " · Personal" : " · Shared"}
        </span>
      ) : null}
    </div>
  );
}
