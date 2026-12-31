import { createElement, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";
import { motion } from "framer-motion";
import type { PlayerColorIndex, Resource } from "@catan/shared";
import { colorSlotForPlayer, PLAYER_ROOF, PLAYER_STROKE } from "./playerColorTheme";
import { TERRAIN_TILE_SPRITES } from "./tileAssets";
import type { BoardGraph, GameState, HarborKind } from "@catan/engine";
import { edgeMidpoint, hexCenterPixel, vertexPixel } from "@catan/engine";
import { ResourceGlyph } from "./ui/ResourceGlyph";
import type { MapTheme } from "./ui/mapThemeToggle.types";
import { emptyGameVisualDeltas, type GameVisualDeltas } from "./hooks/gameVisualDeltas/types";
import { BoardRoadClipped } from "./board/BoardRoadClipped";
import { BoardRoadSegment } from "./board/BoardRoadSegment";
import { FogHexArt } from "./board/FogHexArt";
import { layoutBoardRoads } from "./board/roadLayout";
import { chitAnimStyle, type ChitAnimKind } from "./board/chitAnim";
import { useMobileView } from "./hooks/useMobileView";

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
    // Point the badge away from the land hex this coastal edge borders — the
    // true seaward direction. Offsetting from the island centroid misfires on
    // a concave coastline (e.g. Israel), shoving the badge back over the board.
    const landHex = ha >= 0 ? ha : hb;
    const lc = centers[landHex]!;
    const rdx = mx - lc.x;
    const rdy = my - lc.y;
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

function DockResourceIcon({
  resource,
  cx = -16,
  cy = 0,
  size = 20,
}: {
  resource: Resource;
  cx?: number;
  cy?: number;
  size?: number;
}) {
  return (
    <foreignObject
      x={cx - size / 2}
      y={cy - size / 2}
      width={size}
      height={size}
      pointerEvents="none"
    >
      {createElement(
        "div",
        {
          xmlns: "http://www.w3.org/1999/xhtml",
          className: "board-dock-res-fo-inner",
        },
        <ResourceGlyph resource={resource} size={size - 2} strokeWidth={2.2} />,
      )}
    </foreignObject>
  );
}

type PieceColors = { stroke: string; roof: string };

const SettlementPiece = memo(function SettlementPiece({
  x,
  y,
  stroke: str,
  roof,
  spawning,
}: {
  x: number;
  y: number;
  spawning: boolean;
} & PieceColors) {
  return (
    <g transform={`translate(${x},${y})`} pointerEvents="none">
      <g className={spawning ? "board-building-drop" : undefined}>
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
});

const CityPiece = memo(function CityPiece({
  x,
  y,
  stroke: str,
  roof,
  upgrading,
}: {
  x: number;
  y: number;
  upgrading: "none" | "upgraded" | "new";
} & PieceColors) {
  const upClass =
    upgrading === "none"
      ? undefined
      : "board-building-drop board-building-drop--city";
  return (
    <g transform={`translate(${x},${y})`} pointerEvents="none">
      <g className={upClass}>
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
});

/** Slot-machine reshuffle: digits cycled through these values before settling. */
const SLOT_VALUES = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];

/** Number of two-dice combinations that produce a Catan number token. */
function pipWeight(pip: number): number {
  return pip >= 2 && pip <= 12 ? 6 - Math.abs(7 - pip) : 0;
}

const ChitPiece = memo(function ChitPiece({
  x,
  y,
  pip,
  chitR,
  shuffleAnim,
  animDelayMs,
  animVars,
  revealing,
}: {
  x: number;
  y: number;
  pip: number;
  chitR: number;
  shuffleAnim?: ChitAnimKind | null;
  animDelayMs?: number;
  animVars?: Record<string, string>;
  revealing?: boolean;
}) {
  // Slot-machine: cycle the displayed digit through random values for ~0.5s
  // after mount, then settle on the real pip. Other animations show the real
  // pip from frame 1, so displayPip === pip.
  const wantsSlot = shuffleAnim === "slotMachine";
  const [displayPip, setDisplayPip] = useState<number>(
    wantsSlot ? SLOT_VALUES[Math.floor(Math.random() * SLOT_VALUES.length)]! : pip,
  );
  useEffect(() => {
    if (!wantsSlot) {
      setDisplayPip(pip);
      return;
    }
    const iv = window.setInterval(() => {
      setDisplayPip(SLOT_VALUES[Math.floor(Math.random() * SLOT_VALUES.length)]!);
    }, 60);
    const settle = window.setTimeout(() => {
      window.clearInterval(iv);
      setDisplayPip(pip);
    }, 500);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(settle);
    };
  }, [wantsSlot, pip]);
  const isHot = displayPip === 6 || displayPip === 8;
  const fontSize = isHot ? Math.round(HEX_SIZE * 0.36) : Math.round(HEX_SIZE * 0.31);
  const weight = pipWeight(displayPip);
  const dotRadius = Math.max(1.8, HEX_SIZE * 0.03);
  const dotGap = dotRadius * 3;
  const dotsStartX = x - ((weight - 1) * dotGap) / 2;
  // On a reshuffle the chit remounts (its key changes); this one-shot CSS class
  // then plays once. `animationDelay` and scatter's --sx/--sy/--sr ride inline.
  const animClass = shuffleAnim ? `board-chit-anim board-chit-anim--${shuffleAnim}` : undefined;
  const animStyle: CSSProperties | undefined = shuffleAnim
    ? ({ animationDelay: `${animDelayMs ?? 0}ms`, ...animVars } as CSSProperties)
    : undefined;
  // Combine the reshuffle animation class with the fog-reveal-in class (they
  // can coexist if a chit is revealed by fog during a reshuffle).
  const revealClass = revealing ? "board-hex-chit--reveal-in" : undefined;
  const gClassName = [animClass, revealClass].filter(Boolean).join(" ") || undefined;
  return (
    <g pointerEvents="none" className={gClassName} style={animStyle}>
      {/* Soft baked drop shadow (replaces feDropShadow filter). */}
      <ellipse
        cx={x}
        cy={y + 2.2}
        rx={chitR + 0.6}
        ry={chitR * 0.45}
        fill="#3b2416"
        opacity={0.32}
      />
      <circle
        cx={x}
        cy={y}
        r={chitR}
        fill="url(#paintedChitWood)"
        stroke="#3b2416"
        strokeWidth={Math.max(1.5, HEX_SIZE * 0.032)}
      />
      <circle
        cx={x}
        cy={y}
        r={chitR - Math.round(HEX_SIZE * 0.045)}
        fill="none"
        stroke="#b58c3f"
        strokeOpacity={0.7}
        strokeWidth={Math.max(1, HEX_SIZE * 0.018)}
      />
      <circle
        cx={x}
        cy={y}
        r={chitR - Math.round(HEX_SIZE * 0.075)}
        fill="none"
        stroke="rgba(91, 58, 34, 0.28)"
        strokeWidth={1}
      />
      <text
        className={`board-hex-pip-num ${isHot ? "board-hex-pip-num--red" : ""}`}
        x={x}
        y={y + HEX_SIZE * 0.115}
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight="700"
        fontFamily='Cinzel, "DM Sans", system-ui, serif'
        style={{
          paintOrder: "stroke fill",
          stroke: "rgba(255, 246, 220, 0.88)",
          strokeWidth: Math.max(3, HEX_SIZE * 0.055),
          letterSpacing: "0.02em",
        }}
      >
        {displayPip}
      </text>
      <g
        className={`board-hex-pip-dots ${isHot ? "board-hex-pip-dots--red" : ""}`}
        aria-label={`${weight} out of 36 dice combinations`}
      >
        {Array.from({ length: weight }, (_, index) => (
          <circle
            key={index}
            cx={dotsStartX + index * dotGap}
            cy={y + HEX_SIZE * 0.19}
            r={dotRadius}
          />
        ))}
      </g>
    </g>
  );
});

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
  visualDeltas?: GameVisualDeltas;
  /** Set when the board's numbers were just re-shuffled; drives the chit animation. */
  reshuffleAnim?: {
    seq: number;
    kind: ChitAnimKind;
    /** "swap" only — sources[h] = hex this chit's number came from. */
    sources?: number[];
  } | null;
  svgRef?: RefObject<SVGSVGElement | null>;
};

function Board({
  state,
  mapTheme,
  highlightVertices,
  highlightEdges,
  highlightHexes,
  onPickVertex,
  onPickEdge,
  onPickHex,
  playerColorIndices,
  visualDeltas: visualDeltasProp,
  reshuffleAnim,
  svgRef,
}: Props) {
  const mobile = useMobileView();
  const visualDeltas = visualDeltasProp ?? emptyGameVisualDeltas();
  const { graph, terrain, number: pip, robberHex, roads, settlements, cities } = state;

  const centers = useMemo(
    () =>
      Array.from({ length: graph.hexCount }, (_, h) => hexCenterPixel(graph, h, HEX_SIZE)),
    [graph],
  );

  // Board centroid + furthest chit distance — drives the flip ripple.
  const chitCentroid = useMemo(() => {
    if (centers.length === 0) return { cx: 0, cy: 0, maxDist: 1 };
    let sx = 0;
    let sy = 0;
    for (const c of centers) {
      sx += c.x;
      sy += c.y;
    }
    const cx = sx / centers.length;
    const cy = sy / centers.length;
    let maxDist = 1;
    for (const c of centers) maxDist = Math.max(maxDist, Math.hypot(c.x - cx, c.y - cy));
    return { cx, cy, maxDist };
  }, [centers]);

  // Per-chit reshuffle animation timing/offsets. Recomputed only when a new
  // reshuffle arrives, so each entry stays referentially stable between
  // unrelated board updates and `ChitPiece`'s `memo` keeps skipping.
  const chitAnims = useMemo(() => {
    if (!reshuffleAnim) return null;
    const { seq, kind, sources } = reshuffleAnim;
    return centers.map((c, h) => {
      // "swap": each chit slides in from the hex its number came from.
      const src = kind === "swap" && sources ? centers[sources[h]] : undefined;
      return chitAnimStyle(
        kind,
        h,
        seq,
        c.x,
        c.y,
        chitCentroid.cx,
        chitCentroid.cy,
        chitCentroid.maxDist,
        src?.x,
        src?.y,
      );
    });
  }, [reshuffleAnim, centers, chitCentroid]);

  /** Fog-of-war: hex ids the viewer cannot see (empty outside fog games). */
  const fogSet = useMemo(() => new Set(state.fogHexes ?? []), [state.fogHexes]);

  const tradeDocks = useMemo(() => {
    const all = collectCoastalDocks(graph, HEX_SIZE, centers);
    return all.filter((d) => d.harbor);
  }, [graph, centers]);

  /** Adjacent-harbor stagger — proximity-based: any two harbours whose
   *  natural seaward positions land within `threshold` board units get
   *  pushed apart along their own edge tangents. Catches both shared-vertex
   *  pairs (adjacent edges of the same hex) AND non-shared pairs that just
   *  happen to point seaward in the same direction (e.g. two south-facing
   *  bottom-row hexes whose ports land on top of each other). Returns a
   *  per-dock {dx, dy} board-unit offset. */
  const dockStagger = useMemo(() => {
    const out: { dx: number; dy: number }[] = tradeDocks.map(() => ({
      dx: 0,
      dy: 0,
    }));
    if (tradeDocks.length === 0) return out;
    const naturalPushOut = 36;
    // Natural seaward positions (the centres we'd render at without staggering).
    const pos = tradeDocks.map((d) => {
      const sx0 = d.bx - d.mx;
      const sy0 = d.by - d.my;
      const sL = Math.hypot(sx0, sy0) || 1;
      return {
        x: d.bx + (sx0 / sL) * naturalPushOut,
        y: d.by + (sy0 / sL) * naturalPushOut,
      };
    });
    // Edge tangent unit vector per dock — the direction along the coast.
    const tangent = tradeDocks.map((d) => {
      const tdx = d.v1x - d.v0x;
      const tdy = d.v1y - d.v0y;
      const tL = Math.hypot(tdx, tdy) || 1;
      return { x: tdx / tL, y: tdy / tL };
    });
    // Threshold = roughly ship width — anything closer overlaps visually.
    const threshold = 110;
    const shift = 48;
    for (let i = 0; i < tradeDocks.length; i++) {
      for (let j = i + 1; j < tradeDocks.length; j++) {
        const dx = pos[j]!.x - pos[i]!.x;
        const dy = pos[j]!.y - pos[i]!.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= threshold) continue;
        // Push dock i along its tangent in the direction AWAY from j; project
        // (-dx, -dy) onto tangent and take its sign.
        const ti = tangent[i]!;
        const tj = tangent[j]!;
        const dirI = -dx * ti.x + -dy * ti.y >= 0 ? 1 : -1;
        const dirJ = dx * tj.x + dy * tj.y >= 0 ? 1 : -1;
        out[i]!.dx += ti.x * shift * dirI;
        out[i]!.dy += ti.y * shift * dirI;
        out[j]!.dx += tj.x * shift * dirJ;
        out[j]!.dy += tj.y * shift * dirJ;
      }
    }
    return out;
  }, [tradeDocks]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const [backing, setBacking] = useState<{
    rw: number;
    rh: number;
    cw: number;
    ch: number;
  } | null>(null);

  const { vx0, vy0, vx1, vy1, vb, minX, minY, maxX, maxY } = useMemo(() => {
    let mnx = Infinity,
      mny = Infinity,
      mxx = -Infinity,
      mxy = -Infinity;
    for (const c of centers) {
      mnx = Math.min(mnx, c.x - HEX_SIZE);
      mxx = Math.max(mxx, c.x + HEX_SIZE);
      mny = Math.min(mny, c.y - HEX_SIZE);
      mxy = Math.max(mxy, c.y + HEX_SIZE);
    }
    const pad = Math.round(HEX_SIZE * 0.95);
    const dockMargin = Math.round(HEX_SIZE * 1.05);
    let x0 = mnx - pad;
    let y0 = mny - pad;
    let x1 = mxx + pad;
    let y1 = mxy + pad;
    for (const d of tradeDocks) {
      x0 = Math.min(x0, d.bx - dockMargin, d.v0x, d.v1x);
      x1 = Math.max(x1, d.bx + dockMargin, d.v0x, d.v1x);
      y0 = Math.min(y0, d.by - dockMargin, d.v0y, d.v1y);
      y1 = Math.max(y1, d.by + dockMargin, d.v0y, d.v1y);
    }
    if (backing && backing.cw > 0 && backing.ch > 0) {
      const vw = x1 - x0;
      const vh = y1 - y0;
      const containerAspect = backing.cw / backing.ch;
      const viewAspect = vw / vh;
      if (containerAspect > viewAspect) {
        const extra = (vh * containerAspect - vw) / 2;
        x0 -= extra;
        x1 += extra;
      } else if (containerAspect < viewAspect) {
        const extra = (vw / containerAspect - vh) / 2;
        y0 -= extra;
        y1 += extra;
      }
    }
    return {
      vx0: x0,
      vy0: y0,
      vx1: x1,
      vy1: y1,
      vb: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`,
      minX: mnx,
      minY: mny,
      maxX: mxx,
      maxY: mxy,
    };
  }, [centers, tradeDocks, backing]);

  const hexPolygons = useMemo(() => {
    const make = (cx: number, cy: number, radius: number) => {
      const pts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 6;
        const x = cx + radius * Math.cos(ang);
        const y = cy + radius * Math.sin(ang);
        pts.push(`${x},${y}`);
      }
      return pts.join(" ");
    };
    const polys = {
      base: new Array<string>(centers.length),
      skin: new Array<string>(centers.length),
      beachOuter: new Array<string>(centers.length),
      beachMid: new Array<string>(centers.length),
      beachInner: new Array<string>(centers.length),
      flash: new Array<string>(centers.length),
    };
    for (let h = 0; h < centers.length; h++) {
      const c = centers[h]!;
      polys.base[h] = make(c.x, c.y, HEX_SIZE);
      polys.skin[h] = make(c.x, c.y, HEX_SIZE - 4);
      polys.beachOuter[h] = make(c.x, c.y, HEX_SIZE + 44);
      polys.beachMid[h] = make(c.x, c.y, HEX_SIZE + 28);
      polys.beachInner[h] = make(c.x, c.y, HEX_SIZE + 4);
      polys.flash[h] = make(c.x, c.y, HEX_SIZE + 1);
    }
    return polys;
  }, [centers]);

  const chitR = Math.round(HEX_SIZE * 0.36);
  const hitScale = mobile ? 0.38 : 0.22;
  const edgeHit = Math.round(HEX_SIZE * hitScale);
  const vertexHitR = Math.round(HEX_SIZE * hitScale);
  const pulseVertexR = mobile ? 14 : 10;
  const pulseEdgeHalf = mobile ? 10 : 7;

  const spriteHref = (t: string) => TERRAIN_TILE_SPRITES[t] ?? TERRAIN_TILE_SPRITES.desert!;

  const isDark = mapTheme === "night";

  const beachHalo = useMemo(
    () => (
      <g className="board-svg-beach" aria-label="Beach" pointerEvents="none">
        <g filter="url(#beachBlurOuter)">
          {hexPolygons.beachOuter.map((pts, h) => (
            <polygon
              key={`beach-outer-${h}`}
              points={pts}
              fill={isDark ? "#243542" : "#9ed7ea"}
              opacity={isDark ? 0.48 : 0.7}
            />
          ))}
        </g>
        <g filter="url(#beachBlurMid)">
          {hexPolygons.beachMid.map((pts, h) => (
            <polygon
              key={`beach-mid-${h}`}
              points={pts}
              fill={isDark ? "#3d3628" : "#efdca2"}
              opacity={isDark ? 0.68 : 0.95}
            />
          ))}
        </g>
        <g filter="url(#beachBlurInner)">
          {hexPolygons.beachInner.map((pts, h) => (
            <polygon
              key={`beach-inner-${h}`}
              points={pts}
              fill={isDark ? "#1f1912" : "#b08a4a"}
            />
          ))}
        </g>
      </g>
    ),
    [hexPolygons, isDark],
  );

  const roadItems = useMemo(
    () =>
      roads.size > 0
        ? layoutBoardRoads(graph, roads, HEX_SIZE, visualDeltas, playerColorIndices)
        : [],
    [graph, roads, visualDeltas, playerColorIndices],
  );

  const prevRobberRef = useRef<number | null>(null);
  const [robberSlide, setRobberSlide] = useState<{ x: number; y: number; id: number } | null>(null);
  // Setup / build placement ghost — the vertex currently being hovered over.
  const [hoverVertex, setHoverVertex] = useState<number | null>(null);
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
    const x = cFrom.x - cTo.x;
    const y = cFrom.y - cTo.y;
    robberSlideId.current += 1;
    setRobberSlide({ x, y, id: robberSlideId.current });
  }, [state.graph, robberHex]);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const sync = () => {
      const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      const cw = Math.max(1, el.offsetWidth);
      const ch = Math.max(1, el.offsetHeight);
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
  }, []);

  const useHiResBacking = backing && backing.rw > 0 && backing.rh > 0;

  return (
    <div ref={wrapRef} className="board-svg-measure">
      <svg
        ref={svgRef}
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

          {/* Fog-of-war shroud fill for hexes the viewer has not uncovered. */}
          <radialGradient id="fogTile" cx="0.5" cy="0.4" r="0.78">
            <stop offset="0%" stopColor="#6f7e8d" />
            <stop offset="55%" stopColor="#4b5663" />
            <stop offset="100%" stopColor="#2b333d" />
          </radialGradient>
          <radialGradient id="fogHazeRadial" cx="0.5" cy="0.45" r="0.55">
            <stop offset="0%" stopColor="#f4f8fc" stopOpacity="0.9" />
            <stop offset="55%" stopColor="#d8e4ee" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#a8b8c8" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="fogHazeRadialDark" cx="0.5" cy="0.45" r="0.55">
            <stop offset="0%" stopColor="#b8c4d0" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#7a8898" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4a5664" stopOpacity="0" />
          </radialGradient>
          <filter id="fogVeilBlur" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
          <filter id="fogWispBlur" x="-70%" y="-70%" width="240%" height="240%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <filter id="fogWispBlurFine" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.2" />
          </filter>

          {hexPolygons.skin.map((pts, h) => (
            <clipPath key={`hex-clip-${h}`} id={`boardHexClip${h}`}>
              <polygon points={pts} />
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
        </defs>

        {/* Deep-sea radial gradient behind the waves — gives the ocean
            painterly depth (brighter teal near the island, fading to
            near-black at the edges). The 1500-unit padding amply covers the
            worst-case visible area at minimum zoom (0.42) on the capped
            1080×760 canvas, plus generous pan slack. */}
        <rect
          className="board-svg-ocean-depth"
          x={vx0 - 700}
          y={vy0 - 700}
          width={vx1 - vx0 + 1400}
          height={vy1 - vy0 + 1400}
          fill={isDark ? "url(#oceanDepthNight)" : "url(#oceanDepth)"}
          pointerEvents="none"
        />
        {/* Soft warm light leak from above (sunset / torch glow) */}
        <rect
          className="board-svg-godrays"
          x={vx0 - 700}
          y={vy0 - 700}
          width={vx1 - vx0 + 1400}
          height={vy1 - vy0 + 1400}
          fill="url(#oceanGodRays)"
          pointerEvents="none"
        />
        {/* Animated water — a large transparent rect filled with the
            drifting wave pattern. Extends far beyond the viewBox so it
            covers the letterboxed area inside the SVG element, and since
            it lives inside the SVG it pans with the island. */}
        <rect
          className="board-svg-water"
          x={vx0 - 700}
          y={vy0 - 700}
          width={vx1 - vx0 + 1400}
          height={vy1 - vy0 + 1400}
          fill={isDark ? "url(#waterWavesNight)" : "url(#waterWaves)"}
          pointerEvents="none"
          opacity={0.55}
        />

        {/* Beach halo — three concentric rings behind each hex. Only the
            portions that aren't covered by neighboring hex tiles remain
            visible, producing a dirt→sand→shallow-water fringe along the
            coast. */}
        {beachHalo}

        {centers.map((c, h) => {
          const hi = highlightHexes.has(h);
          const prodFlash = visualDeltas.productionHexes.has(h);
          const fogged = fogSet.has(h);
          const fogRevealing = visualDeltas.revealingFogHexes.has(h);
          const showTerrain = !fogged || fogRevealing;
          const showFogShroud = fogged || fogRevealing;
          const t = terrain[h] ?? "desert";
          const skinR = HEX_SIZE - 4;
          const img = hexTileImageRect(c.x, c.y, skinR);
          const skinPts = hexPolygons.skin[h]!;
          return (
            <g key={`h${h}`}>
              <g clipPath={`url(#boardHexClip${h})`}>
                {showTerrain ? (
                  <image
                    className={
                      fogRevealing
                        ? "board-svg-hex-skin board-svg-hex-skin--fog-reveal"
                        : "board-svg-hex-skin"
                    }
                    href={spriteHref(t)}
                    x={img.x}
                    y={img.y}
                    width={img.width}
                    height={img.height}
                    preserveAspectRatio="xMidYMid slice"
                    pointerEvents="none"
                  />
                ) : null}
                {showFogShroud ? (
                  <>
                    <polygon
                      className={
                        fogRevealing
                          ? "board-hex-fog-shroud board-hex-fog-shroud--revealing"
                          : "board-hex-fog-shroud"
                      }
                      points={skinPts}
                      fill="url(#fogTile)"
                      stroke="none"
                      pointerEvents="none"
                    />
                    <FogHexArt
                      cx={c.x}
                      cy={c.y}
                      hexSize={HEX_SIZE}
                      revealing={fogRevealing}
                      isDark={isDark}
                    />
                  </>
                ) : null}
                {/* Soft dirt-colored fringe stamped along the tile's inner
                    perimeter, so the tile edge blends into the dirt ring
                    underneath instead of ending on a hard polygon line. */}
                <polygon
                  className="board-svg-tile-fringe"
                  points={skinPts}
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
                points={skinPts}
                fill={isDark ? "url(#paperTileDark)" : "url(#paperTile)"}
                stroke="none"
                pointerEvents="none"
                opacity={isDark ? 0.12 : 0.2}
              />
              {hi ? (
                <>
                  <polygon
                    className="board-hex-robber-ring board-hit-pulse"
                    points={hexPolygons.base[h]!}
                    fill="none"
                    stroke="#ffeb3b"
                    strokeWidth={3.8}
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                  <polygon
                    points={skinPts}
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
                  points={hexPolygons.flash[h]!}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  pointerEvents="none"
                  opacity={0.7}
                  style={{
                    // Sequence the flashes radially outward from the board
                    // centre, so the ring "sweeps" rather than blinking everywhere.
                    animationDelay: `${Math.round(
                      (Math.hypot(c.x - chitCentroid.cx, c.y - chitCentroid.cy) /
                        (chitCentroid.maxDist || 1)) *
                        260,
                    )}ms`,
                  }}
                />
              ) : null}
            </g>
          );
        })}

        {/* Wooden pier walkways from the harbor ship out to both settlement
            corners of the coastal hex edge. Drawn as a layered stroke pair
            (dark shadow + warm wood top) so they read as actual planks rather
            than thin lines. Endpoints are pulled in toward land to match the
            ship's pulled-in render position (see the dock render block below). */}
        <g aria-label="Dock connectors" pointerEvents="none">
          {tradeDocks.map((d, i) => {
            // Mirror the same pull-in math the ship uses so the piers actually
            // anchor at the ship's hull instead of pointing at empty water.
            const sx0 = d.bx - d.mx;
            const sy0 = d.by - d.my;
            const sL = Math.hypot(sx0, sy0) || 1;
            const sx = sx0 / sL;
            const sy = sy0 / sL;
            // Match the ship's render position: push out along seaward
            // direction + the per-harbor lateral nudge from dockStagger
            // (zero when the dock has no close neighbour, non-zero when it
            // needs to slide along its edge to clear an overlapping pair).
            const pushOut = 36;
            const shift = dockStagger[i]!;
            const cx = d.bx + sx * pushOut + shift.dx;
            const cy = d.by + sy * pushOut + shift.dy;
            return (
              <g key={`dock-conn-${d.eid}`}>
                {/* Shadow layer — thick dark stroke underneath. */}
                <line
                  className="board-harbor-pier board-harbor-pier-shadow"
                  x1={cx}
                  y1={cy}
                  x2={d.v0x}
                  y2={d.v0y}
                  strokeWidth={12}
                  strokeLinecap="round"
                />
                <line
                  className="board-harbor-pier board-harbor-pier-shadow"
                  x1={cx}
                  y1={cy}
                  x2={d.v1x}
                  y2={d.v1y}
                  strokeWidth={12}
                  strokeLinecap="round"
                />
                {/* Wood plank layer — warm brown on top. */}
                <line
                  className="board-harbor-pier board-harbor-pier-plank"
                  x1={cx}
                  y1={cy}
                  x2={d.v0x}
                  y2={d.v0y}
                  strokeWidth={8}
                  strokeLinecap="round"
                />
                <line
                  className="board-harbor-pier board-harbor-pier-plank"
                  x1={cx}
                  y1={cy}
                  x2={d.v1x}
                  y2={d.v1y}
                  strokeWidth={8}
                  strokeLinecap="round"
                />
                {/* Plank divider hairlines — short perpendicular ticks every
                    ~14 units along the walkway to suggest individual planks. */}
                {[0, 1].map((side) => {
                  const [vx, vy] = side === 0 ? [d.v0x, d.v0y] : [d.v1x, d.v1y];
                  const dx = vx - cx;
                  const dy = vy - cy;
                  const L = Math.hypot(dx, dy);
                  if (L < 1) return null;
                  const ux = dx / L;
                  const uy = dy / L;
                  const nx = -uy;
                  const ny = ux;
                  const tickHalf = 4;
                  const planks = Math.max(1, Math.floor(L / 14));
                  const ticks: { id: number; x1: number; y1: number; x2: number; y2: number }[] = [];
                  for (let i = 1; i < planks; i++) {
                    const t = (i / planks) * L;
                    const px = cx + ux * t;
                    const py = cy + uy * t;
                    ticks.push({
                      id: i,
                      x1: px - nx * tickHalf,
                      y1: py - ny * tickHalf,
                      x2: px + nx * tickHalf,
                      y2: py + ny * tickHalf,
                    });
                  }
                  return ticks.map((t) => (
                    <line
                      key={`tick-${d.eid}-${side}-${t.id}`}
                      className="board-harbor-pier-tick"
                      x1={t.x1}
                      y1={t.y1}
                      x2={t.x2}
                      y2={t.y2}
                      strokeWidth={1.1}
                    />
                  ));
                })}
              </g>
            );
          })}
        </g>

        {/* Harbor ports — painted merchant-cog PNG (harbor-ship.webp) with the
            ratio label painted on the white sail and a resource-tinted pennant
            (carrying the resource glyph, or the anchor sprite for 3:1) flying
            from the masthead. */}
        <g aria-label="Coastal docks" pointerEvents="none">
          {tradeDocks.map((d, i) => {
            const hk = d.harbor!;
            const isGeneric = hk.type === "generic";
            const a11y =
              hk.type === "generic"
                ? "Generic port: trade three of one resource for one from the bank"
                : `Two-for-one ${hk.resource} port`;
            const res = hk.type === "specific" ? hk.resource : null;
            // Ship artwork is 1024x1536 (2:3 portrait). Render large so it
            // reads as a real harbour next to the hex tiles, but push it
            // further out into the sea so the wooden piers have visible length
            // and the ship doesn't crowd the coastline hex art.
            const shipW = 100;
            const shipH = Math.round((shipW * 1536) / 1024); // ~150
            // Seaward unit vector — used to push the ship out from its anchor.
            const sx0 = d.bx - d.mx;
            const sy0 = d.by - d.my;
            const sL = Math.hypot(sx0, sy0) || 1;
            const sx = sx0 / sL;
            const sy = sy0 / sL;
            // Push out along the seaward direction + the per-harbor lateral
            // shift (matches the pier-render block above) so the ship lands
            // exactly where the piers terminate.
            const pushOut = 36;
            const shift = dockStagger[i]!;
            const cx = d.bx + sx * pushOut + shift.dx;
            const cy = d.by + sy * pushOut + shift.dy;
            // Ship sprite's bow points left in the source PNG. Mirror docks
            // on the left half of the board so every ship's bow points
            // horizontally inward toward the centre.
            const flipShip = cx < chitCentroid.cx;
            // Resource pennant — sits over the painted masthead pennant in
            // the asset (top of the mast). Resource-tinted, carrying the
            // glyph or anchor.
            const flagY = -shipH * 0.42;
            const flagW = 46;
            const flagH = 36;
            // Ratio label is painted on the white sail, roughly centred on
            // the cloth (sail spans ~ -shipH * 0.28 down to + shipH * 0.05).
            const sailY = -shipH * 0.08;
            return (
              <g key={`dock-${d.eid}`} transform={`translate(${cx},${cy})`}>
                <title>{a11y}</title>
                <image
                  className="board-harbor-ship-img"
                  href="/sprites/harbor-ship.webp"
                  x={-shipW / 2}
                  y={-shipH / 2}
                  width={shipW}
                  height={shipH}
                  preserveAspectRatio="xMidYMid meet"
                  transform={flipShip ? "scale(-1,1)" : undefined}
                />
                {/* Pennant — a small flag flying off the mast, resource-tinted
                    so the port type reads instantly by colour. Triangular tail
                    on the right side, mast pole on the left. */}
                <path
                  className={
                    isGeneric
                      ? "board-harbor-flag board-harbor-flag--generic"
                      : `board-harbor-flag board-harbor-flag--${res}`
                  }
                  d={`M 0 ${flagY - flagH / 2} L ${flagW} ${flagY - flagH / 2} L ${flagW - 5} ${flagY} L ${flagW} ${flagY + flagH / 2} L 0 ${flagY + flagH / 2} Z`}
                />
                {isGeneric ? (
                  <image
                    className="board-harbor-flag-icon"
                    href="/sprites/harbor-anchor.webp"
                    x={3}
                    y={flagY - 16}
                    width={32}
                    height={32}
                    preserveAspectRatio="xMidYMid meet"
                  />
                ) : (
                  <DockResourceIcon resource={res!} cx={19} cy={flagY} size={32} />
                )}
                {/* Ratio label painted on the white sail — dark sepia ink so
                    it reads against the parchment cloth like a ship name. */}
                <text
                  className="board-harbor-sail-text"
                  x={0}
                  y={sailY}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={18}
                  fontWeight={800}
                  fontFamily='Cinzel, "DM Sans", serif'
                >
                  {isGeneric ? "3:1" : "2:1"}
                </text>
              </g>
            );
          })}
        </g>

        {/* Placed roads */}
        <g aria-label="Roads">
          {roadItems.map(({ eid, renderLength, fill, stroke, mx, my, ang, spawnR }) => (
            <g key={`road-${eid}`}>
              <g transform={`translate(${mx},${my}) rotate(${ang})`}>
                <BoardRoadClipped
                  clipId={`roadClip-${eid}`}
                  length={renderLength}
                  spawnR={spawnR}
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
          ))}
        </g>

        {/* Settlements (vertices that are not cities) */}
        <g aria-label="Settlements">
          {[...settlements.entries()]
            .filter(([vid]) => !cities.has(vid))
            .map(([vid, pl]) => {
              const p = vertexPixel(graph, vid, HEX_SIZE);
              const sp = visualDeltas.spawningSettlementVertices.has(vid);
              const slot = colorSlotForPlayer(pl, playerColorIndices);
              return (
                <SettlementPiece
                  key={`set-${vid}`}
                  x={p.x}
                  y={p.y}
                  stroke={PLAYER_STROKE[slot]!}
                  roof={PLAYER_ROOF[slot]!}
                  spawning={sp}
                />
              );
            })}
        </g>

        {/* Cities */}
        <g aria-label="Cities">
          {cities.size > 0
            ? [...cities.entries()].map(([vid, pl]) => {
                const p = vertexPixel(graph, vid, HEX_SIZE);
                const upgrading: "none" | "upgraded" | "new" =
                  visualDeltas.cityUpgradedAtVertex === vid
                    ? "upgraded"
                    : visualDeltas.newCityAtVertices.has(vid)
                      ? "new"
                      : "none";
                const slot = colorSlotForPlayer(pl, playerColorIndices);
                return (
                  <CityPiece
                    key={`city-${vid}`}
                    x={p.x}
                    y={p.y}
                    stroke={PLAYER_STROKE[slot]!}
                    roof={PLAYER_ROOF[slot]!}
                    upgrading={upgrading}
                  />
                );
              })
            : null}
        </g>

        {centers.map((c, h) => {
          if (pip[h] == null) return null;
          const revealing = visualDeltas.revealingFogHexes.has(h);
          // Render fogged hexes only while they're mid-reveal (the chit animates in).
          if (fogSet.has(h) && !revealing) return null;
          const anim = chitAnims?.[h];
          return (
            <ChitPiece
              key={`chit${h}:${reshuffleAnim?.seq ?? 0}`}
              x={c.x}
              y={c.y}
              pip={pip[h]!}
              chitR={chitR}
              shuffleAnim={reshuffleAnim?.kind ?? null}
              animDelayMs={anim?.delayMs ?? 0}
              animVars={anim?.vars}
              revealing={revealing}
            />
          );
        })}

        {[...highlightEdges].map((e) => {
          const m = edgeMidpoint(graph, e, HEX_SIZE);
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
                style={{ cursor: "pointer" }}
                onClick={() => onPickEdge(e)}
              />
              <rect
                className="board-hit-pulse"
                x={m.x - pulseEdgeHalf}
                y={m.y - pulseEdgeHalf}
                width={pulseEdgeHalf * 2}
                height={pulseEdgeHalf * 2}
                rx={3}
                transform={`rotate(30 ${m.x} ${m.y})`}
                fill="rgba(255,214,120,0.92)"
                stroke="#a06010"
                strokeWidth={2}
                pointerEvents="none"
              />
            </g>
          );
        })}

        {[...highlightVertices].map((v) => {
          const p = vertexPixel(graph, v, HEX_SIZE);
          return (
            <g key={`v${v}`}>
              <circle
                cx={p.x}
                cy={p.y}
                r={vertexHitR}
                fill="transparent"
                stroke="none"
                style={{ cursor: "pointer" }}
                onClick={() => onPickVertex(v)}
                onPointerDown={() => {
                  if (mobile) setHoverVertex(v);
                }}
                onPointerEnter={() => setHoverVertex(v)}
                onPointerLeave={() =>
                  setHoverVertex((prev) => (prev === v ? null : prev))
                }
              />
              <circle
                className="board-hit-pulse"
                cx={p.x}
                cy={p.y}
                r={pulseVertexR}
                fill="rgba(255,230,140,0.95)"
                stroke="#b87300"
                strokeWidth={2.5}
                pointerEvents="none"
              />
            </g>
          );
        })}
        {/* Hover ghost: translucent settlement at the hovered legal vertex. */}
        {hoverVertex != null && highlightVertices.has(hoverVertex)
          ? (() => {
              const p = vertexPixel(graph, hoverVertex, HEX_SIZE);
              const slot = colorSlotForPlayer(state.activePlayer, playerColorIndices);
              return (
                <g
                  key={`v-ghost-${hoverVertex}`}
                  opacity={0.42}
                  pointerEvents="none"
                  aria-hidden
                >
                  <SettlementPiece
                    x={p.x}
                    y={p.y}
                    stroke={PLAYER_STROKE[slot]!}
                    roof={PLAYER_ROOF[slot]!}
                    spawning={false}
                  />
                </g>
              );
            })()
          : null}

        {(() => {
          const c = centers[robberHex]!;
          const y0 = c.y - 8;
          const doneId = robberSlide?.id;
          const pickThisHex = highlightHexes.has(robberHex);
          const figure = (
            <>
              <g
                className={`board-robber-figure${robberPeek ? " board-robber-figure--peek" : ""}`}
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
                onPointerEnter={() => setRobberPeek(true)}
                onPointerLeave={() => setRobberPeek(false)}
                onClick={pickThisHex ? () => onPickHex(robberHex) : undefined}
              />
            </>
          );
          return (
            <g key="robber" transform={`translate(${c.x},${y0})`} aria-label="Robber">
              {robberSlide != null ? (
                <motion.g
                  key={`r${robberSlide.id}`}
                  initial={{ x: robberSlide.x, y: robberSlide.y }}
                  animate={{ x: 0, y: 0 }}
                  transition={{ duration: 1.4, ease: [0.4, 0, 0.2, 1] }}
                  onAnimationComplete={() => {
                    if (doneId == null) return;
                    setRobberSlide((s) => (s?.id === doneId ? null : s));
                  }}
                  style={pickThisHex ? { cursor: "pointer" } : undefined}
                >
                  {figure}
                </motion.g>
              ) : (
                <g style={pickThisHex ? { cursor: "pointer" } : undefined}>{figure}</g>
              )}
            </g>
          );
        })()}
      </svg>
    </div>
  );
}

export default memo(Board);
