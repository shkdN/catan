import { createElement, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { PlayerColorIndex, Resource } from "@catan/shared";
import { colorSlotForPlayer, PLAYER_ROOF, PLAYER_STROKE } from "./playerColorTheme";
import { TERRAIN_TILE_SPRITES } from "./tileAssets";
import type { BoardGraph, GameState, HarborKind } from "@catan/engine";
import { edgeMidpoint, hexCenterPixel, vertexPixel } from "@catan/engine";
import { ResourceGlyph } from "./ui/ResourceGlyph";
import type { MapTheme } from "./ui/mapThemeToggle.types";
import { emptyGameVisualDeltas, type GameVisualDeltas } from "./hooks/gameVisualDeltas/types";
import { usePrefersReducedMotion } from "./hooks/usePrefersReducedMotion";
import { BoardRoadClipped } from "./board/BoardRoadClipped";
import { BoardRoadSegment } from "./board/BoardRoadSegment";
import { layoutBoardRoads } from "./board/roadLayout";

type CoastalDock = {
  eid: number;
  mx: number;
  my: number;
  bx: number;
  by: number;
  /** Settlement corners at the ends of this coastal hex edge (vertex pixels). */
  v0x: number;
  v0y: number;
  v1x: number;
  v1y: number;
  harbor: HarborKind | null;
};

/** Edges that carry a harbor token (2:1 or 3:1); used for dock art and pier lines. */
function collectCoastalDocks(
  graph: BoardGraph,
  size: number,
  centers: { x: number; y: number }[],
): CoastalDock[] {
  let islandCx = 0;
  let islandCy = 0;
  for (const c of centers) {
    islandCx += c.x;
    islandCy += c.y;
  }
  islandCx /= Math.max(1, centers.length);
  islandCy /= Math.max(1, centers.length);

  const badgeOffset = size * 1.4;

  const list: CoastalDock[] = [];
  for (let eid = 0; eid < graph.edgeCount; eid++) {
    const harbor = graph.edgeHarbor[eid];
    if (!harbor) continue;
    const [ha, hb] = graph.edgeHexes[eid]!;
    if (ha < 0 && hb < 0) continue;
    const m = edgeMidpoint(graph, eid, size);
    const mx = m.x;
    const my = m.y;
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
    const rdx = mx - islandCx;
    const rdy = my - islandCy;
    if (ox * rdx + oy * rdy < 0) {
      ox = ty;
      oy = -tx;
    }
    const bx = mx + ox * badgeOffset;
    const by = my + oy * badgeOffset;
    list.push({
      eid,
      mx,
      my,
      bx,
      by,
      v0x: p0.x,
      v0y: p0.y,
      v1x: p1.x,
      v1y: p1.y,
      harbor,
    });
  }
  return list;
}

/** Board scale — vertices/edges/chits derive from this via engine helpers. */
const HEX_SIZE = 72;

/** Pointy-top hex: image box (circumradius R) for `preserveAspectRatio="xMidYMid slice"` + clip. */
function hexTileImageRect(cx: number, cy: number, R: number) {
  const w = R * Math.sqrt(3);
  const h = 2 * R;
  return { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
}

function DockResourceIcon({ resource }: { resource: Resource }) {
  return (
    <foreignObject x={-28} y={-12} width={24} height={24} pointerEvents="none">
      {createElement(
        "div",
        {
          xmlns: "http://www.w3.org/1999/xhtml",
          className: "board-dock-res-fo-inner",
        },
        <ResourceGlyph resource={resource} size={22} strokeWidth={2.2} />,
      )}
    </foreignObject>
  );
}

type Props = {
  state: GameState;
  mapTheme: MapTheme;
  highlightVertices: Set<number>;
  highlightEdges: Set<number>;
  highlightHexes: Set<number>;
  onPickVertex: (v: number) => void;
  onPickEdge: (e: number) => void;
  onPickHex: (h: number) => void;
  playerColorIndices?: PlayerColorIndex[];
  /** Set by `BoardCanvas` so we can rematch backing-store size when map zoom changes. */
  boardCanvasZoom?: number;
  visualDeltas?: GameVisualDeltas;
};

export default function Board({
  state,
  mapTheme,
  highlightVertices,
  highlightEdges,
  highlightHexes,
  onPickVertex,
  onPickEdge,
  onPickHex,
  playerColorIndices,
  boardCanvasZoom = 1,
  visualDeltas: visualDeltasProp,
}: Props) {
  const visualDeltas = visualDeltasProp ?? emptyGameVisualDeltas();
  const { graph, terrain, number: pip, robberHex, roads, settlements, cities } = state;
  const centers = Array.from({ length: graph.hexCount }, (_, h) =>
    hexCenterPixel(graph, h, HEX_SIZE),
  );
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const c of centers) {
    minX = Math.min(minX, c.x - HEX_SIZE);
    maxX = Math.max(maxX, c.x + HEX_SIZE);
    minY = Math.min(minY, c.y - HEX_SIZE);
    maxY = Math.max(maxY, c.y + HEX_SIZE);
  }
  const pad = Math.round(HEX_SIZE * 1.6);
  const coastalDocks = collectCoastalDocks(graph, HEX_SIZE, centers);
  const tradeDocks = coastalDocks.filter((d) => d.harbor);
  const dockMargin = Math.round(HEX_SIZE * 1.35);
  let vx0 = minX - pad;
  let vy0 = minY - pad;
  let vx1 = maxX + pad;
  let vy1 = maxY + pad;
  for (const d of tradeDocks) {
    vx0 = Math.min(vx0, d.bx - dockMargin, d.v0x, d.v1x);
    vx1 = Math.max(vx1, d.bx + dockMargin, d.v0x, d.v1x);
    vy0 = Math.min(vy0, d.by - dockMargin, d.v0y, d.v1y);
    vy1 = Math.max(vy1, d.by + dockMargin, d.v0y, d.v1y);
  }
  const vb = `${vx0} ${vy0} ${vx1 - vx0} ${vy1 - vy0}`;

  function hexPolygon(h: number, radius = HEX_SIZE): string {
    const c = centers[h]!;
    const pts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 6;
      const x = c.x + radius * Math.cos(ang);
      const y = c.y + radius * Math.sin(ang);
      pts.push(`${x},${y}`);
    }
    return pts.join(" ");
  }

  const chitR = Math.round(HEX_SIZE * 0.36);
  const edgeHit = Math.round(HEX_SIZE * 0.22);

  const spriteHref = (t: string) => TERRAIN_TILE_SPRITES[t] ?? TERRAIN_TILE_SPRITES.desert!;

  const isDark = mapTheme === "night";
  const prefersReduced = usePrefersReducedMotion();
  const prevRobberRef = useRef<number | null>(null);
  const [robberSlide, setRobberSlide] = useState<{ x: number; y: number; id: number } | null>(null);
  const [robberPeek, setRobberPeek] = useState(false);
  const robberSlideId = useRef(0);

  useLayoutEffect(() => {
    if (prevRobberRef.current === null) {
      prevRobberRef.current = robberHex;
      return;
    }
    if (prevRobberRef.current === robberHex) return;
    const g = state.graph;
    const fromH = prevRobberRef.current;
    if (fromH < 0 || fromH >= g.hexCount || robberHex < 0 || robberHex >= g.hexCount) {
      prevRobberRef.current = robberHex;
      return;
    }
    const cTo = hexCenterPixel(g, robberHex, HEX_SIZE);
    const cFrom = hexCenterPixel(g, fromH, HEX_SIZE);
    prevRobberRef.current = robberHex;
    if (prefersReduced) return;
    const x = cFrom.x - cTo.x;
    const y = cFrom.y - cTo.y;
    robberSlideId.current += 1;
    setRobberSlide({ x, y, id: robberSlideId.current });
  }, [state.graph, robberHex, prefersReduced]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const [backing, setBacking] = useState<{
    rw: number;
    rh: number;
    cw: number;
    ch: number;
  } | null>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
      const cw = Math.max(1, r.width);
      const ch = Math.max(1, r.height);
      setBacking({
        rw: Math.round(cw * dpr),
        rh: Math.round(ch * dpr),
        cw,
        ch,
      });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener("resize", sync);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, [boardCanvasZoom]);

  const useHiResBacking = backing && backing.rw > 0 && backing.rh > 0;

  return (
    <div ref={wrapRef} className="board-svg-measure">
      <svg
        viewBox={vb}
        className="board-svg"
        role="img"
        aria-label="Island board"
        width={useHiResBacking ? backing.rw : undefined}
        height={useHiResBacking ? backing.rh : undefined}
        style={
          useHiResBacking
            ? {
                width: `${backing.cw}px`,
                height: `${backing.ch}px`,
                display: "block",
              }
            : { width: "100%", height: "100%", display: "block" }
        }
      >
        <defs>
          <pattern
            id="paperTile"
            patternUnits="objectBoundingBox"
            patternContentUnits="objectBoundingBox"
            x={0}
            y={0}
            width={1}
            height={1}
          >
            <image
              href="/textures/paper-tile.svg"
              x={0}
              y={0}
              width={1}
              height={1}
              preserveAspectRatio="xMidYMid slice"
              opacity={0.18}
            />
          </pattern>
          <pattern
            id="paperTileDark"
            patternUnits="objectBoundingBox"
            patternContentUnits="objectBoundingBox"
            x={0}
            y={0}
            width={1}
            height={1}
          >
            <image
              href="/textures/paper-tile.svg"
              x={0}
              y={0}
              width={1}
              height={1}
              preserveAspectRatio="xMidYMid slice"
              opacity={0.07}
            />
          </pattern>

          {Array.from({ length: graph.hexCount }, (_, h) => (
            <clipPath key={`hex-clip-${h}`} id={`boardHexClip${h}`}>
              <polygon points={hexPolygon(h, HEX_SIZE - 4)} />
            </clipPath>
          ))}

          <filter id="beachBlurOuter" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
          <filter id="beachBlurMid" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <filter id="beachBlurInner" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
          <radialGradient
            id="oceanDepth"
            cx={(minX + maxX) / 2}
            cy={(minY + maxY) / 2}
            r={Math.max(maxX - minX, maxY - minY) * 0.75}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#9fe1ff" />
            <stop offset="38%" stopColor="#72c6f1" />
            <stop offset="72%" stopColor="#4ca3d0" />
            <stop offset="100%" stopColor="#357ea8" />
          </radialGradient>
          <radialGradient
            id="oceanDepthNight"
            cx={(minX + maxX) / 2}
            cy={(minY + maxY) / 2}
            r={Math.max(maxX - minX, maxY - minY) * 0.75}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#15384d" />
            <stop offset="40%" stopColor="#0c2638" />
            <stop offset="75%" stopColor="#061622" />
            <stop offset="100%" stopColor="#02080e" />
          </radialGradient>
          <filter
            id="oceanCaustic"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            filterUnits="objectBoundingBox"
            primitiveUnits="userSpaceOnUse"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.018"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feColorMatrix
              in="noise"
              values="0 0 0 0 0.73
                      0 0 0 0 0.88
                      0 0 0 0 0.95
                      0 0 0 0.5 0"
              result="tinted"
            />
          </filter>
          <filter
            id="oceanGrain"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            filterUnits="objectBoundingBox"
            primitiveUnits="userSpaceOnUse"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.9 0.9"
              numOctaves="1"
              seed="2"
              result="grain"
            />
            <feColorMatrix
              in="grain"
              values="0 0 0 0 0.08
                      0 0 0 0 0.14
                      0 0 0 0 0.20
                      0 0 0 0.4 0"
            />
          </filter>
          <radialGradient
            id="oceanGodRays"
            cx={(minX + maxX) / 2}
            cy={minY - HEX_SIZE * 1.5}
            r={Math.max(maxX - minX, maxY - minY) * 0.9}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#f2c173" stopOpacity="0.18" />
            <stop offset="45%" stopColor="#b58c3f" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          <pattern
            id="waterWaves"
            patternUnits="userSpaceOnUse"
            width={140}
            height={70}
            x={0}
            y={0}
          >
            <path
              d="M 0 18 Q 35 8 70 18 T 140 18"
              stroke="#ffffff"
              strokeOpacity={0.28}
              strokeWidth={1.8}
              fill="none"
            />
            <path
              d="M 0 38 Q 35 28 70 38 T 140 38"
              stroke="#ffffff"
              strokeOpacity={0.18}
              strokeWidth={1.4}
              fill="none"
            />
            <path
              d="M 0 56 Q 35 46 70 56 T 140 56"
              stroke="#ffffff"
              strokeOpacity={0.22}
              strokeWidth={1.5}
              fill="none"
            />
            <animateTransform
              attributeName="patternTransform"
              type="translate"
              from="0 0"
              to="140 0"
              dur="9s"
              repeatCount="indefinite"
            />
          </pattern>
          <pattern
            id="waterWavesNight"
            patternUnits="userSpaceOnUse"
            width={140}
            height={70}
            x={0}
            y={0}
          >
            <path
              d="M 0 18 Q 35 8 70 18 T 140 18"
              stroke="#c5dde8"
              strokeOpacity={0.26}
              strokeWidth={1.75}
              fill="none"
            />
            <path
              d="M 0 38 Q 35 28 70 38 T 140 38"
              stroke="#c5dde8"
              strokeOpacity={0.17}
              strokeWidth={1.4}
              fill="none"
            />
            <path
              d="M 0 56 Q 35 46 70 56 T 140 56"
              stroke="#c5dde8"
              strokeOpacity={0.2}
              strokeWidth={1.45}
              fill="none"
            />
            <animateTransform
              attributeName="patternTransform"
              type="translate"
              from="0 0"
              to="140 0"
              dur="11s"
              repeatCount="indefinite"
            />
          </pattern>
          <filter id="tileEdgeFade" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3.5" />
          </filter>
          <filter id="roadBridgeDropShadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.1" floodColor="#000000" floodOpacity="0.2" />
          </filter>
          <filter id="roadWallInnerShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="-0.35" dy="0.65" stdDeviation="0.55" floodOpacity="0.18" />
          </filter>
          <pattern id="roadBrickBond" patternUnits="userSpaceOnUse" width={26} height={10} x={0} y={0}>
            <rect width={26} height={10} fill="#c8c0b2" opacity={0.38} />
            <rect x={1} y={1} width={11} height={3.5} rx={0.65} fill="#dcc8b4" />
            <rect x={13} y={1} width={11} height={3.5} rx={0.65} fill="#d8caba" />
            <rect x={7} y={5.1} width={11} height={3.5} rx={0.65} fill="#d9c4ae" />
            <rect x={19} y={5.1} width={11} height={3.5} rx={0.65} fill="#d3bfaa" />
            <line x1={0} y1={4.65} x2={26} y2={4.65} stroke="#a89888" strokeWidth={0.35} opacity={0.42} />
          </pattern>
          <pattern id="roadBrickBondDark" patternUnits="userSpaceOnUse" width={26} height={10} x={0} y={0}>
            <rect width={26} height={10} fill="#353028" opacity={0.55} />
            <rect x={1} y={1} width={11} height={3.5} rx={0.65} fill="#5c5248" />
            <rect x={13} y={1} width={11} height={3.5} rx={0.65} fill="#565048" />
            <rect x={7} y={5.1} width={11} height={3.5} rx={0.65} fill="#5e5448" />
            <rect x={19} y={5.1} width={11} height={3.5} rx={0.65} fill="#584e44" />
            <line x1={0} y1={4.65} x2={26} y2={4.65} stroke="#242018" strokeWidth={0.38} opacity={0.55} />
          </pattern>
          <linearGradient id="roadWallStone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#cfc4b6" />
            <stop offset="100%" stopColor="#b8aea2" />
          </linearGradient>
          <linearGradient id="roadWallStoneDark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7e7a76" />
            <stop offset="100%" stopColor="#454240" />
          </linearGradient>
          <linearGradient id="roadDeckShadeLight" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c4b8a8" stopOpacity={0.14} />
            <stop offset="48%" stopColor="#000000" stopOpacity={0} />
            <stop offset="100%" stopColor="#2a2018" stopOpacity={0.09} />
          </linearGradient>
          <linearGradient id="roadDeckShadeDark" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7a7068" stopOpacity={0.08} />
            <stop offset="50%" stopColor="#000000" stopOpacity={0} />
            <stop offset="100%" stopColor="#1a1410" stopOpacity={0.07} />
          </linearGradient>
          <filter
            id="paintedPieceDropShadow"
            x="-30%"
            y="-30%"
            width="160%"
            height="160%"
          >
            <feDropShadow
              dx="0"
              dy="1.2"
              stdDeviation="1.3"
              floodColor="#1a0f08"
              floodOpacity="0.45"
            />
          </filter>
          <filter
            id="paintedRobberShadow"
            x="-40%"
            y="-40%"
            width="180%"
            height="180%"
          >
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="2.5"
              floodColor="#1a0f08"
              floodOpacity="0.6"
            />
          </filter>
          <radialGradient id="paintedRobberCloak" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#4a3a5a" />
            <stop offset="55%" stopColor="#2a1f3d" />
            <stop offset="100%" stopColor="#0d0814" />
          </radialGradient>
          <radialGradient id="paintedRobberFace" cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#e8c39a" />
            <stop offset="70%" stopColor="#c08a52" />
            <stop offset="100%" stopColor="#6b4424" />
          </radialGradient>
          <radialGradient id="paintedChitWood" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="#fff6dc" />
            <stop offset="45%" stopColor="#f3e4c4" />
            <stop offset="85%" stopColor="#d9c49a" />
            <stop offset="100%" stopColor="#b5a07a" />
          </radialGradient>
          <filter id="paintedChitShadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="1.2" stdDeviation="1.3" floodColor="#3b2416" floodOpacity="0.55" />
          </filter>
        </defs>

        {/* Deep-sea radial gradient behind the waves — gives the ocean
            painterly depth (brighter teal near the island, fading to
            near-black at the edges). */}
        <rect
          className="board-svg-ocean-depth"
          x={vx0 - 4000}
          y={vy0 - 4000}
          width={vx1 - vx0 + 8000}
          height={vy1 - vy0 + 8000}
          fill={isDark ? "url(#oceanDepthNight)" : "url(#oceanDepth)"}
          pointerEvents="none"
        />
        {/* Painterly noise wash — breaks up the flat gradient */}
        <rect
          className="board-svg-ocean-grain"
          x={vx0 - 4000}
          y={vy0 - 4000}
          width={vx1 - vx0 + 8000}
          height={vy1 - vy0 + 8000}
          fill="#0c2a3a"
          opacity={0.18}
          filter="url(#oceanGrain)"
          pointerEvents="none"
        />
        {/* Soft warm light leak from above (sunset / torch glow) */}
        <rect
          className="board-svg-godrays"
          x={vx0 - 4000}
          y={vy0 - 4000}
          width={vx1 - vx0 + 8000}
          height={vy1 - vy0 + 8000}
          fill="url(#oceanGodRays)"
          pointerEvents="none"
        />
        {/* Animated water — a large transparent rect filled with the
            drifting wave pattern. Extends far beyond the viewBox so it
            covers the letterboxed area inside the SVG element, and since
            it lives inside the SVG it pans with the island. */}
        <rect
          className="board-svg-water"
          x={vx0 - 4000}
          y={vy0 - 4000}
          width={vx1 - vx0 + 8000}
          height={vy1 - vy0 + 8000}
          fill={isDark ? "url(#waterWavesNight)" : "url(#waterWaves)"}
          pointerEvents="none"
          opacity={0.55}
        />

        {/* Beach halo — three concentric rings behind each hex. Only the
            portions that aren't covered by neighboring hex tiles remain
            visible, producing a dirt→sand→shallow-water fringe along the
            coast. */}
        <g className="board-svg-beach" aria-label="Beach" pointerEvents="none">
          <g filter="url(#beachBlurOuter)">
            {Array.from({ length: graph.hexCount }, (_, h) => (
              <polygon
                key={`beach-outer-${h}`}
                points={hexPolygon(h, HEX_SIZE + 44)}
                fill={isDark ? "#243542" : "#9ed7ea"}
                opacity={isDark ? 0.48 : 0.7}
              />
            ))}
          </g>
          <g filter="url(#beachBlurMid)">
            {Array.from({ length: graph.hexCount }, (_, h) => (
              <polygon
                key={`beach-mid-${h}`}
                points={hexPolygon(h, HEX_SIZE + 28)}
                fill={isDark ? "#3d3628" : "#efdca2"}
                opacity={isDark ? 0.68 : 0.95}
              />
            ))}
          </g>
          <g filter="url(#beachBlurInner)">
            {Array.from({ length: graph.hexCount }, (_, h) => (
              <polygon
                key={`beach-inner-${h}`}
                points={hexPolygon(h, HEX_SIZE + 4)}
                fill={isDark ? "#1f1912" : "#b08a4a"}
              />
            ))}
          </g>
        </g>

        {Array.from({ length: graph.hexCount }, (_, h) => {
          const hi = highlightHexes.has(h);
          const prodFlash = visualDeltas.productionHexes.has(h);
          const t = terrain[h] ?? "desert";
          const skinR = HEX_SIZE - 4;
          const c = centers[h]!;
          const img = hexTileImageRect(c.x, c.y, skinR);
          return (
            <g key={`h${h}`}>
              <g clipPath={`url(#boardHexClip${h})`}>
                <image
                  className="board-svg-hex-skin"
                  href={spriteHref(t)}
                  x={img.x}
                  y={img.y}
                  width={img.width}
                  height={img.height}
                  preserveAspectRatio="xMidYMid slice"
                  pointerEvents="none"
                />
                {/* Soft dirt-colored fringe stamped along the tile's inner
                    perimeter, so the tile edge blends into the dirt ring
                    underneath instead of ending on a hard polygon line. */}
                <polygon
                  className="board-svg-tile-fringe"
                  points={hexPolygon(h, HEX_SIZE - 4)}
                  fill="none"
                  stroke="#8a6536"
                  strokeWidth={7}
                  strokeLinejoin="round"
                  filter="url(#tileEdgeFade)"
                  opacity={0.45}
                  pointerEvents="none"
                />
              </g>
              <polygon
                points={hexPolygon(h, skinR)}
                fill={isDark ? "url(#paperTileDark)" : "url(#paperTile)"}
                stroke="none"
                pointerEvents="none"
                opacity={isDark ? 0.12 : 0.2}
              />
              {hi ? (
                <>
                  <polygon
                    className="board-hex-robber-ring board-hit-pulse"
                    points={hexPolygon(h)}
                    fill="none"
                    stroke="#ffeb3b"
                    strokeWidth={3.8}
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                  <polygon
                    points={hexPolygon(h, skinR)}
                    fill="transparent"
                    stroke="none"
                    style={{ cursor: "pointer" }}
                    onClick={() => onPickHex(h)}
                  />
                </>
              ) : null}
              {prodFlash ? (
                <polygon
                  className="board-hex-produce-flash"
                  points={hexPolygon(h, HEX_SIZE + 1)}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  pointerEvents="none"
                  opacity={0.7}
                />
              ) : null}
            </g>
          );
        })}

        {/* Pier lines from open water to both settlement corners of the coastal hex edge */}
        <g aria-label="Dock connectors" pointerEvents="none">
          {tradeDocks.map((d) => (
            <g key={`dock-conn-${d.eid}`}>
              <line
                className="board-harbor-pier"
                x1={d.bx}
                y1={d.by}
                x2={d.v0x}
                y2={d.v0y}
                strokeWidth={HEX_SIZE * 0.046}
                strokeLinecap="round"
              />
              <line
                className="board-harbor-pier"
                x1={d.bx}
                y1={d.by}
                x2={d.v1x}
                y2={d.v1y}
                strokeWidth={HEX_SIZE * 0.046}
                strokeLinecap="round"
              />
            </g>
          ))}
        </g>

        {/* Nine harbor docks (2:1 / 3:1); fixed perimeter placement from engine (Colonist-style). */}
        <g aria-label="Coastal docks" pointerEvents="none">
          {tradeDocks.map((d) => {
            const hk = d.harbor!;
            const isGeneric = hk.type === "generic";
            const a11y =
              hk.type === "generic"
                ? "Generic port: trade three of one resource for one from the bank"
                : `Two-for-one ${hk.resource} port`;
            const res = hk.type === "specific" ? hk.resource : null;
            return (
              <g key={`dock-${d.eid}`} transform={`translate(${d.bx},${d.by})`}>
                <title>{a11y}</title>
                {isGeneric ? (
                  <>
                    <rect
                      className="board-harbor-chip"
                      x={-26}
                      y={-13}
                      width={52}
                      height={26}
                      rx={8}
                      strokeWidth={1.5}
                    />
                    <text
                      className="board-harbor-chip-text"
                      x={0}
                      y={5}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={14}
                      fontWeight={800}
                      fontFamily="DM Sans, system-ui, sans-serif"
                    >
                      3:1
                    </text>
                  </>
                ) : (
                  <>
                    <rect
                      className="board-harbor-chip"
                      x={-32}
                      y={-14}
                      width={64}
                      height={28}
                      rx={8}
                      strokeWidth={1.5}
                    />
                    <DockResourceIcon resource={res!} />
                    <text
                      className="board-harbor-chip-text"
                      x={14}
                      y={5}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={12}
                      fontWeight={800}
                      fontFamily="DM Sans, system-ui, sans-serif"
                    >
                      2:1
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </g>

        {/* Placed roads */}
        <g aria-label="Roads">
          {roads.size > 0
            ? (() => {
                const items = layoutBoardRoads(
                  graph,
                  roads,
                  HEX_SIZE,
                  visualDeltas,
                  playerColorIndices,
                );
                return (
                  <>
                    {items.map(
                      ({
                        eid,
                        renderLength,
                        fill,
                        stroke,
                        mx,
                        my,
                        ang,
                        spawnR,
                      }) => (
                        <g key={`road-${eid}`}>
                          <g transform={`translate(${mx},${my}) rotate(${ang})`}>
                            <BoardRoadClipped
                              clipId={`roadClip-${eid}`}
                              length={renderLength}
                              spawnR={spawnR}
                              prefersReduced={prefersReduced}
                            >
                              <BoardRoadSegment
                                length={renderLength}
                                accent={fill}
                                accentStroke={stroke}
                                brickPatternId={isDark ? "roadBrickBondDark" : "roadBrickBond"}
                                wallGradientId={isDark ? "roadWallStoneDark" : "roadWallStone"}
                                deckShadeGradientId={
                                  isDark ? "roadDeckShadeDark" : "roadDeckShadeLight"
                                }
                                pillarBodyFill={isDark ? "#7a4838" : "#a86858"}
                                pillarCapFill={isDark ? "#7d7874" : "#c9c0b6"}
                                isDark={isDark}
                              />
                            </BoardRoadClipped>
                          </g>
                        </g>
                      ),
                    )}
                  </>
                );
              })()
            : null}
        </g>

        {/* Settlements (vertices that are not cities) */}
        <g aria-label="Settlements">
          {[...settlements.entries()]
            .filter(([vid]) => !cities.has(vid))
            .map(([vid, pl]) => {
              const p = vertexPixel(graph, vid, HEX_SIZE);
              const sp = visualDeltas.spawningSettlementVertices.has(vid);
              const slot = colorSlotForPlayer(pl, playerColorIndices);
              const str = PLAYER_STROKE[slot]!;
              const roof = PLAYER_ROOF[slot]!;
              return (
                <g key={`set-${vid}`} transform={`translate(${p.x},${p.y})`} pointerEvents="none">
                  <g
                    className={sp ? "board-building-drop" : undefined}
                    filter="url(#paintedPieceDropShadow)"
                  >
                    <ellipse cx={0} cy={11.5} rx={10.5} ry={2.2} fill="#1a120e" opacity={0.2} />
                    <rect
                      x={-9}
                      y={8.5}
                      width={18}
                      height={3.5}
                      rx={1.2}
                      fill="#2d1f1a"
                      stroke={str}
                      strokeWidth={1}
                      opacity={0.95}
                    />
                    <rect
                      x={-8}
                      y={0.5}
                      width={16}
                      height={8}
                      rx={1.1}
                      fill="#5d4037"
                      stroke={str}
                      strokeWidth={1.25}
                    />
                    <rect x={-8} y={0.5} width={4} height={8} fill="#4a3428" opacity={0.38} />
                    <rect x={4} y={0.5} width={4} height={8} fill="#4a3428" opacity={0.38} />
                    <line
                      x1={-8}
                      y1={0.5}
                      x2={8}
                      y2={0.5}
                      stroke="#3e2723"
                      strokeWidth={1.15}
                      opacity={0.55}
                    />
                    <rect x={-7.5} y={-10} width={3.4} height={10.5} rx={0.35} fill="#4e342e" stroke={str} strokeWidth={0.85} />
                    <rect x={-8} y={-11.2} width={4.2} height={2.1} rx={0.45} fill="#3e2723" stroke={str} strokeWidth={0.7} />
                    <polygon
                      points="-10,0.5 0,-9.5 10,0.5"
                      fill={roof}
                      stroke={str}
                      strokeWidth={1.15}
                      strokeLinejoin="round"
                    />
                    <line x1={-3.5} y1={-7.8} x2={3.5} y2={-7.8} stroke="#2d1f1a" strokeWidth={0.85} opacity={0.32} />
                    <rect x={-5.5} y={2.6} width={3} height={3.3} rx={0.35} fill="#3e2723" opacity={0.62} />
                    <line x1={-4} y1={2.6} x2={-4} y2={5.9} stroke="#1a120e" strokeWidth={0.5} opacity={0.5} />
                    <line x1={-5.5} y1={4.25} x2={-2.5} y2={4.25} stroke="#1a120e" strokeWidth={0.5} opacity={0.5} />
                    <rect x={3} y={3.2} width={2.4} height={2.4} rx={0.28} fill="#3e2723" opacity={0.55} />
                    <line x1={4.2} y1={3.2} x2={4.2} y2={5.6} stroke="#1a120e" strokeWidth={0.45} opacity={0.48} />
                    <line x1={3} y1={4.4} x2={5.4} y2={4.4} stroke="#1a120e" strokeWidth={0.45} opacity={0.48} />
                    <path
                      d="M -2.8 8.5 Q 0 5.6 2.8 8.5 L 2.8 8.5 L -2.8 8.5 Z"
                      fill="#2d1f1a"
                      stroke={str}
                      strokeWidth={0.75}
                      opacity={0.9}
                    />
                    <line x1={0} y1={6.4} x2={0} y2={8.5} stroke="#1a120e" strokeWidth={0.55} opacity={0.42} />
                  </g>
                </g>
              );
            })}
        </g>

        {/* Cities */}
        <g aria-label="Cities">
          {cities.size > 0
            ? [...cities.entries()].map(([vid, pl]) => {
                const p = vertexPixel(graph, vid, HEX_SIZE);
                const up =
                  visualDeltas.cityUpgradedAtVertex === vid ||
                  visualDeltas.newCityAtVertices.has(vid)
                    ? "board-building-drop board-building-drop--city"
                    : undefined;
                const slot = colorSlotForPlayer(pl, playerColorIndices);
                const str = PLAYER_STROKE[slot]!;
                const roof = PLAYER_ROOF[slot]!;
                return (
                  <g
                    key={`city-${vid}`}
                    transform={`translate(${p.x},${p.y})`}
                    pointerEvents="none"
                  >
                    <g className={up} filter="url(#paintedPieceDropShadow)">
                      <ellipse cx={0} cy={15.5} rx={19} ry={2.8} fill="#1a120e" opacity={0.22} />
                      <rect
                        x={-17}
                        y={11}
                        width={34}
                        height={5}
                        rx={1.5}
                        fill="#2d1f1a"
                        stroke={str}
                        strokeWidth={1.1}
                        opacity={0.95}
                      />
                      <rect
                        x={-16}
                        y={2}
                        width={32}
                        height={9}
                        rx={1.2}
                        fill="#5d4037"
                        stroke={str}
                        strokeWidth={1.35}
                      />
                      <rect x={-16} y={2} width={6} height={9} fill="#4a3428" opacity={0.42} />
                      <rect x={10} y={2} width={6} height={9} fill="#4a3428" opacity={0.42} />
                      {[-14.5, -10.5, -6.5, -2.5, 1.5, 5.5, 9.5].map((mx, i) => (
                        <rect
                          key={i}
                          x={mx}
                          y={0}
                          width={3}
                          height={2}
                          rx={0.2}
                          fill="#6d4c41"
                          stroke={str}
                          strokeWidth={0.75}
                        />
                      ))}
                      <rect x={-13} y={-9} width={4.5} height={11} rx={0.4} fill="#4e342e" stroke={str} strokeWidth={0.9} />
                      <rect x={-13.75} y={-11} width={6} height={2.5} rx={0.5} fill="#3e2723" stroke={str} strokeWidth={0.75} />
                      <polygon
                        points="-17,2 -6,-12 5,2"
                        fill={roof}
                        stroke={str}
                        strokeWidth={1.25}
                        strokeLinejoin="round"
                      />
                      <polygon
                        points="-4,2 7,-12 18,2"
                        fill={roof}
                        stroke={str}
                        strokeWidth={1.25}
                        strokeLinejoin="round"
                        opacity={0.97}
                      />
                      <line x1={-6} y1={-11} x2={0.5} y2={-2} stroke="#2d1f1a" strokeWidth={1.2} opacity={0.35} />
                      <line x1={7} y1={-11} x2={0.5} y2={-2} stroke="#2d1f1a" strokeWidth={1.2} opacity={0.35} />
                      <rect x={-2.5} y={-7} width={5} height={9} rx={0.5} fill="#5d4037" stroke={str} strokeWidth={1.1} />
                      <polygon
                        points="-3.5,-7 0,-14 3.5,-7"
                        fill={roof}
                        stroke={str}
                        strokeWidth={1.15}
                        strokeLinejoin="round"
                      />
                      <rect x={-10.5} y={5} width={3.2} height={3.6} rx={0.35} fill="#3e2723" opacity={0.65} />
                      <line x1={-8.9} y1={5} x2={-8.9} y2={8.6} stroke="#1a120e" strokeWidth={0.55} opacity={0.55} />
                      <line x1={-10.5} y1={6.8} x2={-7.3} y2={6.8} stroke="#1a120e" strokeWidth={0.55} opacity={0.55} />
                      <rect x={7.3} y={5} width={3.2} height={3.6} rx={0.35} fill="#3e2723" opacity={0.65} />
                      <line x1={8.9} y1={5} x2={8.9} y2={8.6} stroke="#1a120e" strokeWidth={0.55} opacity={0.55} />
                      <line x1={7.3} y1={6.8} x2={10.5} y2={6.8} stroke="#1a120e" strokeWidth={0.55} opacity={0.55} />
                      <path
                        d="M -3.5 11.5 Q 0 8.5 3.5 11.5 L 3.5 14 L -3.5 14 Z"
                        fill="#2d1f1a"
                        stroke={str}
                        strokeWidth={0.9}
                        opacity={0.9}
                      />
                      <line x1={0} y1={9.2} x2={0} y2={14} stroke="#1a120e" strokeWidth={0.65} opacity={0.45} />
                    </g>
                  </g>
                );
              })
            : null}
        </g>

        {centers.map((c, h) => (
          <g key={`chit${h}`} pointerEvents="none" filter="url(#paintedChitShadow)">
            {pip[h] != null && (
              <>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={chitR}
                  fill="url(#paintedChitWood)"
                  stroke="#3b2416"
                  strokeWidth={Math.max(1.5, HEX_SIZE * 0.032)}
                />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={chitR - Math.round(HEX_SIZE * 0.045)}
                  fill="none"
                  stroke="#b58c3f"
                  strokeOpacity={0.7}
                  strokeWidth={Math.max(1, HEX_SIZE * 0.018)}
                />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={chitR - Math.round(HEX_SIZE * 0.075)}
                  fill="none"
                  stroke="rgba(91, 58, 34, 0.28)"
                  strokeWidth={1}
                />
              </>
            )}
          </g>
        ))}

        {centers.map((c, h) => (
          <g key={`t${h}`} pointerEvents="none">
            {pip[h] != null && (
              <text
                className={`board-hex-pip-num ${pip[h] === 6 || pip[h] === 8 ? "board-hex-pip-num--red" : ""}`}
                x={c.x}
                y={c.y + HEX_SIZE * 0.115}
                textAnchor="middle"
                fontSize={
                  pip[h] === 6 || pip[h] === 8
                    ? Math.round(HEX_SIZE * 0.36)
                    : Math.round(HEX_SIZE * 0.31)
                }
                fontWeight="700"
                fontFamily='Cinzel, "DM Sans", system-ui, serif'
                style={{
                  paintOrder: "stroke fill",
                  stroke: "rgba(255, 246, 220, 0.88)",
                  strokeWidth: Math.max(3, HEX_SIZE * 0.055),
                  letterSpacing: "0.02em",
                }}
              >
                {pip[h]}
              </text>
            )}
          </g>
        ))}

        {Array.from({ length: graph.edgeCount }, (_, e) => {
          const m = edgeMidpoint(graph, e, HEX_SIZE);
          const hi = highlightEdges.has(e);
          return (
            <g key={`e${e}`}>
              <rect
                x={m.x - edgeHit}
                y={m.y - edgeHit}
                width={edgeHit * 2}
                height={edgeHit * 2}
                rx={4}
                transform={`rotate(30 ${m.x} ${m.y})`}
                fill="transparent"
                stroke="none"
                style={{
                  cursor: hi ? "pointer" : "default",
                  pointerEvents: hi ? "auto" : "none",
                }}
                onClick={() => hi && onPickEdge(e)}
              />
              {hi && (
                <rect
                  className="board-hit-pulse"
                  x={m.x - 7}
                  y={m.y - 7}
                  width={14}
                  height={14}
                  rx={3}
                  transform={`rotate(30 ${m.x} ${m.y})`}
                  fill="rgba(255,214,120,0.92)"
                  stroke="#a06010"
                  strokeWidth={2}
                  pointerEvents="none"
                />
              )}
            </g>
          );
        })}

        {Array.from({ length: graph.vertexCount }, (_, v) => {
          const p = vertexPixel(graph, v, HEX_SIZE);
          const hi = highlightVertices.has(v);
          const hitR = Math.round(HEX_SIZE * 0.22);
          return (
            <g key={`v${v}`}>
              <circle
                cx={p.x}
                cy={p.y}
                r={hitR}
                fill="transparent"
                stroke="none"
                style={{
                  cursor: hi ? "pointer" : "default",
                  pointerEvents: hi ? "auto" : "none",
                }}
                onClick={() => hi && onPickVertex(v)}
              />
              {hi && (
                <circle
                  className="board-hit-pulse"
                  cx={p.x}
                  cy={p.y}
                  r={10}
                  fill="rgba(255,230,140,0.95)"
                  stroke="#b87300"
                  strokeWidth={2.5}
                  pointerEvents="none"
                />
              )}
            </g>
          );
        })}

        {(() => {
          const c = centers[robberHex]!;
          const y0 = c.y - 8;
          const doneId = robberSlide?.id;
          const pickThisHex = highlightHexes.has(robberHex);
          return (
            <g key="robber" transform={`translate(${c.x},${y0})`} aria-label="Robber">
              <motion.g
                key={robberSlide != null ? `r${robberSlide.id}` : "r0"}
                initial={robberSlide != null ? { x: robberSlide.x, y: robberSlide.y } : false}
                animate={{ x: 0, y: 0 }}
                transition={{
                  duration: robberSlide != null ? (prefersReduced ? 0.01 : 0.8) : 0,
                  ease: [0.4, 0, 0.2, 1],
                }}
                onAnimationComplete={() => {
                  if (doneId == null) return;
                  setRobberSlide((s) => (s?.id === doneId ? null : s));
                }}
                style={pickThisHex ? { cursor: "pointer" } : undefined}
              >
                <g
                  className={`board-robber-figure${robberPeek ? " board-robber-figure--peek" : ""}`}
                  filter="url(#paintedRobberShadow)"
                >
                  <ellipse cx={0} cy={18} rx={15} ry={4.5} fill="rgba(6,14,22,0.55)" />
                  <path
                    d="M-11 15 Q-13 -1 0 -15 Q13 -1 11 15 Z"
                    fill="url(#paintedRobberCloak)"
                    stroke="#0d0814"
                    strokeWidth={1.4}
                  />
                  <path
                    d="M-6 -6 Q-10 4 -8 13 L-11 15 L0 15 Q-2 4 -3 -4 Z"
                    fill="#0d0814"
                    opacity={0.35}
                  />
                  <circle
                    cx={0}
                    cy={-16}
                    r={7}
                    fill="url(#paintedRobberFace)"
                    stroke="#3d2918"
                    strokeWidth={1.1}
                  />
                  <path
                    d="M-8.5 -20.5 L8.5 -20.5 Q7 -13 6 -14 L-6 -14 Q-7 -13 -8.5 -20.5 Z"
                    fill="#0d0814"
                    stroke="#2a1f3d"
                    strokeWidth={0.8}
                  />
                  <circle cx={-2.4} cy={-16.5} r={0.9} fill="#8b2a1f" />
                  <circle cx={2.4} cy={-16.5} r={0.9} fill="#8b2a1f" />
                </g>
                <circle
                  className="board-robber-hit"
                  cx={0}
                  cy={2}
                  r={30}
                  fill="transparent"
                  onMouseEnter={() => setRobberPeek(true)}
                  onMouseLeave={() => setRobberPeek(false)}
                  onClick={pickThisHex ? () => onPickHex(robberHex) : undefined}
                />
              </motion.g>
            </g>
          );
        })()}
      </svg>
    </div>
  );
}
