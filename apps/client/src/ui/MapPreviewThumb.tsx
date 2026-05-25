import { useMemo } from "react";
import {
  buildBoardGraph,
  generateBoard,
  hexCenterPixel,
  MAP_DEFINITIONS,
} from "@catan/engine";
import type { MapVariant } from "@catan/shared";
import { TERRAIN_TILE_SPRITES } from "../tileAssets";

const HEX_SIZE = 18;
const PREVIEW_SEED = 0x5e77;

function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    pts.push(`${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`);
  }
  return pts.join(" ");
}

export type MapPreviewThumbProps = {
  mapVariant: MapVariant;
  className?: string;
};

/**
 * Static silhouette of a map's terrain layout, used inside the map-picker
 * dialog tiles so each option shows its actual shape (standard 19-hex island
 * vs. the long Israel silhouette). Deliberately simpler than `LobbyMapPreview`
 * — no number chits, fog, pieces, or animation; the picker is a snapshot, not
 * a sim. Uses the same deterministic preview seed so a hovered tile matches
 * the shape the in-lobby `LobbyMapPreview` will then expand on.
 */
export function MapPreviewThumb({ mapVariant, className }: MapPreviewThumbProps) {
  const { centers, terrain, viewBox } = useMemo(() => {
    const graph = buildBoardGraph(MAP_DEFINITIONS[mapVariant]);
    const board = generateBoard(graph, PREVIEW_SEED, { mapVariant });
    const cs = Array.from({ length: graph.hexCount }, (_, h) =>
      hexCenterPixel(graph, h, HEX_SIZE),
    );

    const pad = HEX_SIZE * 0.7;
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
    return {
      centers: cs,
      terrain: board.terrain,
      viewBox: {
        x: minX - pad,
        y: minY - pad,
        w: maxX - minX + pad * 2,
        h: maxY - minY + pad * 2,
      },
    };
  }, [mapVariant]);

  return (
    <svg
      className={["map-preview-thumb", className].filter(Boolean).join(" ")}
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-hidden
    >
      <defs>
        <linearGradient id={`thumbSea-${mapVariant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3a6c8c" />
          <stop offset="100%" stopColor="#1f4660" />
        </linearGradient>
      </defs>
      <rect
        x={viewBox.x}
        y={viewBox.y}
        width={viewBox.w}
        height={viewBox.h}
        fill={`url(#thumbSea-${mapVariant})`}
      />
      {centers.map((c, h) => {
        const pts = hexPoints(c.x, c.y, HEX_SIZE);
        const t = terrain[h] ?? "desert";
        return (
          <g key={`thumb-h${h}`}>
            <clipPath id={`thumbHexClip-${mapVariant}-${h}`}>
              <polygon points={pts} />
            </clipPath>
            <g clipPath={`url(#thumbHexClip-${mapVariant}-${h})`}>
              <image
                href={TERRAIN_TILE_SPRITES[t] ?? TERRAIN_TILE_SPRITES.desert!}
                x={c.x - HEX_SIZE}
                y={c.y - HEX_SIZE}
                width={HEX_SIZE * 2}
                height={HEX_SIZE * 2}
                preserveAspectRatio="xMidYMid slice"
              />
            </g>
            <polygon
              points={pts}
              fill="none"
              stroke="rgba(60, 36, 10, 0.55)"
              strokeWidth={0.6}
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </svg>
  );
}
