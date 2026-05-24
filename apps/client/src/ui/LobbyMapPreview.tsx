import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildBoardGraph,
  generateBoard,
  hexCenterPixel,
  MAP_DEFINITIONS,
  vertexPixel,
} from "@catan/engine";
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
        { hex: 0, corner: 0 }, // NE vertex of top-left hex (= NW vertex of hex 1). Touches {0, 1}
        { hex: 2, corner: 4 }, // NW vertex of top-right hex (= NE vertex of hex 1). Touches {1, 2}
      ],
      roads: [
        { hex: 0, side: 0 }, // E edge of hex 0 — between hex 0 and hex 1, touches corner 0
        { hex: 2, side: 4 }, // NW edge of hex 2 — coastline road off settlement 2 (corner 4)
        { hex: 0, side: 1 }, // SE edge of hex 0 — chains off road 1, uniquely uncovers hex 4
      ],
    },
    opponent: {
      settlements: [
        { hex: 16, corner: 1 }, // SE vertex of bottom-left hex (= shared with hex 17). Touches {16, 17}
        { hex: 18, corner: 3 }, // SW vertex of bottom-right hex (= shared with hex 17). Touches {17, 18}
      ],
      roads: [
        { hex: 16, side: 0 }, // E edge of hex 16 — between hex 16 and hex 17, touches corner 1
        { hex: 18, side: 3 }, // SW edge of hex 18 — between hex 17 and hex 18, touches corner 3
      ],
    },
  },
  bigStandard: {
    // Rows: 3 (h0-2), 4 (h3-6), 5 (h7-11), 6 (h12-17), 5 (h18-22),
    // 4 (h23-26), 3 (h27-29). Mirror the standard placement: viewer on the
    // top row, opponent on the bottom row — both outer rows are 3 hexes
    // wide, same as the standard map, so the placement reuses the same
    // corner/side indices.
    viewer: {
      settlements: [
        { hex: 0, corner: 0 }, // NE vertex of top-left hex (shared with hex 1). Touches {0, 1}
        { hex: 2, corner: 4 }, // NW vertex of top-right hex (shared with hex 1). Touches {1, 2}
      ],
      roads: [
        { hex: 0, side: 0 }, // E edge of hex 0 — between hex 0 and hex 1
        { hex: 2, side: 4 }, // NW edge of hex 2 — coastline off settlement 2
        { hex: 0, side: 1 }, // SE edge of hex 0 — chain road, uncovers hex 4 in r=-2 row
      ],
    },
    opponent: {
      settlements: [
        { hex: 27, corner: 1 }, // SE vertex of bottom-left hex (shared with hex 28). Touches {27, 28}
        { hex: 29, corner: 3 }, // SW vertex of bottom-right hex (shared with hex 28). Touches {28, 29}
      ],
      roads: [
        { hex: 27, side: 0 }, // E edge of hex 27 — between hex 27 and hex 28
        { hex: 29, side: 3 }, // W edge of hex 29 — between hex 28 and hex 29
      ],
    },
  },
  hexagon: {
    // Rows: 4 (h0-3), 5 (h4-8), 6 (h9-14), 7 (h15-21), 6 (h22-27),
    // 5 (h28-32), 4 (h33-36). Top row is 4 hexes wide so the second viewer
    // settlement sits on hex 3 (one further right than the standard map's
    // hex 2). Opponent uses the symmetric bottom row.
    viewer: {
      settlements: [
        { hex: 0, corner: 0 }, // NE vertex of top-left hex (shared with hex 1). Touches {0, 1}
        { hex: 3, corner: 4 }, // NW vertex of top-right hex (shared with hex 2). Touches {2, 3}
      ],
      roads: [
        { hex: 0, side: 0 }, // E edge of hex 0
        { hex: 3, side: 4 }, // NW edge of hex 3 — coastline off settlement 2
        { hex: 0, side: 1 }, // SE edge of hex 0 — chain, uncovers hex 5 in r=-2 row
      ],
    },
    opponent: {
      settlements: [
        { hex: 33, corner: 1 }, // SE vertex of bottom-left hex (shared with hex 34). Touches {33, 34}
        { hex: 36, corner: 3 }, // SW vertex of bottom-right hex (shared with hex 35). Touches {35, 36}
      ],
      roads: [
        { hex: 33, side: 0 }, // E edge of hex 33
        { hex: 36, side: 3 }, // W edge of hex 36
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
): string {
  const parts: string[] = [];
  if (roll != null) parts.push(`Roll ${formatTimerSeconds(roll)}`);
  if (main != null) parts.push(`Main ${formatTimerSeconds(main)}`);
  if (discard != null) parts.push(`Discard ${formatTimerSeconds(discard)}`);
  if (parts.length === 0) return "No limit";
  return parts.join(" · ");
}

/** ms between consecutive piece placements in the build animation. */
const BUILD_STEP_MS = 1000;
/** ticks the preview pauses after the last piece before resetting + looping. */
const BUILD_HOLD_TICKS = 3;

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
    viewBox,
    viewerPieces,
    opponentPieces,
    buildSteps,
    initialRevealed,
  } = useMemo(() => {
    const graph = buildBoardGraph(MAP_DEFINITIONS[mapVariant]);
    const board = generateBoard(graph, PREVIEW_SEED, { mapVariant, terrainMode, beginnerMap });
    const cs = Array.from({ length: graph.hexCount }, (_, h) =>
      hexCenterPixel(graph, h, HEX_SIZE),
    );

    const placements = PREVIEW_PLACEMENTS[mapVariant];
    const toVertexPx = (v: number) => vertexPixel(graph, v, HEX_SIZE);
    const toEdgeEnds = (e: number) => {
      const [v0, v1] = graph.edgeVertices[e]!;
      const p0 = vertexPixel(graph, v0, HEX_SIZE);
      const p1 = vertexPixel(graph, v1, HEX_SIZE);
      return { x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y };
    };

    const vertexTouchedHexes = (vid: number): number[] => [...(graph.vertexHexes[vid] ?? [])];
    const edgeTouchedHexes = (eid: number): number[] => {
      const [a, b] = graph.edgeHexes[eid] ?? [-1, -1];
      const out: number[] = [];
      if (a >= 0) out.push(a);
      if (b >= 0) out.push(b);
      return out;
    };

    // Pieces tagged with their build-step index so we can fade them in
    // sequentially during the loop.
    type Settlement = { x: number; y: number; stepIndex: number; touchedHexes: number[] };
    type Road = { x1: number; y1: number; x2: number; y2: number; stepIndex: number; touchedHexes: number[] };

    // Each player gets a personal queue ordered settle, road, settle, road,
    // ... + any trailing chain roads. Then we interleave the two queues so
    // the animation goes viewer, opponent, viewer, opponent, ... — mirroring
    // Catan's setup turn alternation rather than dumping all of one side's
    // pieces before the other side starts.
    type Pending =
      | { kind: "settle"; piece: Omit<Settlement, "stepIndex"> }
      | { kind: "road"; piece: Omit<Road, "stepIndex"> };

    const playerQueue = (placement: typeof placements.viewer): Pending[] => {
      const out: Pending[] = [];
      const settleAt = (i: number): Pending | null => {
        const sSpec = placement.settlements[i]!;
        const sVid = graph.hexVertices[sSpec.hex]?.[sSpec.corner] ?? -1;
        if (sVid < 0) return null;
        const px = toVertexPx(sVid);
        const touched = vertexTouchedHexes(sVid);
        return { kind: "settle", piece: { x: px.x, y: px.y, touchedHexes: touched } };
      };
      const roadAt = (i: number): Pending | null => {
        const rSpec = placement.roads[i]!;
        const rEid = graph.hexEdges[rSpec.hex]?.[rSpec.side] ?? -1;
        if (rEid < 0) return null;
        const ends = toEdgeEnds(rEid);
        const touched = edgeTouchedHexes(rEid);
        return { kind: "road", piece: { ...ends, touchedHexes: touched } };
      };
      const sCount = placement.settlements.length;
      const rCount = placement.roads.length;
      const interleaved = Math.min(sCount, rCount);
      for (let i = 0; i < interleaved; i++) {
        const s = settleAt(i);
        if (s) out.push(s);
        const r = roadAt(i);
        if (r) out.push(r);
      }
      for (let i = interleaved; i < sCount; i++) {
        const s = settleAt(i);
        if (s) out.push(s);
      }
      for (let i = interleaved; i < rCount; i++) {
        const r = roadAt(i);
        if (r) out.push(r);
      }
      return out;
    };

    const steps: { player: "viewer" | "opponent"; touchedHexes: number[] }[] = [];
    const viewerSettlements: Settlement[] = [];
    const viewerRoads: Road[] = [];
    const opponentSettlements: Settlement[] = [];
    const opponentRoads: Road[] = [];

    const viewerQueue = playerQueue(placements.viewer);
    const opponentQueue = playerQueue(placements.opponent);
    const lanes = [
      { player: "viewer" as const, queue: viewerQueue, sList: viewerSettlements, rList: viewerRoads },
      { player: "opponent" as const, queue: opponentQueue, sList: opponentSettlements, rList: opponentRoads },
    ];
    // Alternate by settle+road *pairs* rather than single pieces, so each
    // round reads as "viewer drops a settlement and its road, then opponent
    // drops theirs, then viewer's next pair, ..." — the same rhythm as a
    // real Catan setup turn. Trailing odd pieces (e.g. the viewer's chain
    // road on the standard map) tag onto the end of the last round.
    const PAIR = 2;
    const maxLen = Math.max(viewerQueue.length, opponentQueue.length);
    for (let i = 0; i < maxLen; i += PAIR) {
      for (const lane of lanes) {
        for (let j = 0; j < PAIR; j++) {
          const pending = lane.queue[i + j];
          if (!pending) continue;
          const stepIndex = steps.length;
          if (pending.kind === "settle") {
            lane.sList.push({ ...pending.piece, stepIndex });
          } else {
            lane.rList.push({ ...pending.piece, stepIndex });
          }
          steps.push({ player: lane.player, touchedHexes: pending.piece.touchedHexes });
        }
      }
    }

    const initial = new Set<number>();
    if (isFogMode(gameMode)) {
      board.terrain.forEach((t, h) => {
        if (t === "desert") initial.add(h);
      });
      if (fogCoverage === "rim") {
        initial.add(graph.centerHex);
        for (const n of graph.neighbors[graph.centerHex]!) initial.add(n);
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
      viewBox: vb,
      viewerPieces: { settlements: viewerSettlements, roads: viewerRoads },
      opponentPieces: { settlements: opponentSettlements, roads: opponentRoads },
      buildSteps: steps,
      initialRevealed: initial,
    };
  }, [mapVariant, terrainMode, beginnerMap, gameMode, fogCoverage]);

  const fogActive = isFogMode(gameMode);
  const personalFog = fogActive && fogVisibility === "personal";

  // ----- Build-sequence animation -----
  // Drive a loop that places one piece per tick. The fog under each hex a
  // piece touches fades out as the piece appears, so the preview demonstrates
  // both "buildings going up" and "fog clearing" the way it does in-game.
  const totalAnimSteps = buildSteps.length;
  const cycleTicks = totalAnimSteps + BUILD_HOLD_TICKS + 1; // +1 for the "all hidden" reset frame
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setTick(0);
  }, [mapVariant, terrainMode, beginnerMap, gameMode, fogCoverage, fogVisibility]);

  useEffect(() => {
    if (cycleTicks <= 1) return;
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % cycleTicks);
    }, BUILD_STEP_MS);
    return () => window.clearInterval(id);
  }, [cycleTicks]);

  const visiblePieces = Math.min(tick, totalAnimSteps);
  const revealedHexes = useMemo(() => {
    if (!fogActive) return null; // null sentinel → everything visible
    const revealed = new Set<number>(initialRevealed);
    for (let i = 0; i < visiblePieces; i++) {
      const s = buildSteps[i]!;
      // In personal-fog mode the opponent's pieces don't lift the viewer's fog.
      if (s.player === "opponent" && personalFog) continue;
      for (const h of s.touchedHexes) revealed.add(h);
    }
    return revealed;
  }, [fogActive, personalFog, initialRevealed, buildSteps, visiblePieces]);

  const isHexRevealed = (h: number): boolean =>
    revealedHexes === null || revealedHexes.has(h);

  const renderPlayerPieces = (pieces: typeof viewerPieces, colorIndex: number) => (
    <g>
      {pieces.roads.map((r, i) =>
        visiblePieces > r.stepIndex ? (
          <g
            key={`r-${colorIndex}-${i}-${r.stepIndex}`}
            className="lobby-preview-piece-spawn lobby-preview-piece-spawn--road"
          >
            <RoadMark x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} colorIndex={colorIndex} />
          </g>
        ) : null,
      )}
      {pieces.settlements.map((s, i) =>
        visiblePieces > s.stepIndex ? (
          <g
            key={`s-${colorIndex}-${i}-${s.stepIndex}`}
            className="lobby-preview-piece-spawn"
            style={
              {
                transformOrigin: `${s.x}px ${s.y}px`,
              } as React.CSSProperties
            }
          >
            <SettlementMark x={s.x} y={s.y} colorIndex={colorIndex} />
          </g>
        ) : null,
      )}
    </g>
  );

  // Anchor for the inline "YOU" tag drawn above the viewer's first settlement.
  // Kept in board coords so it scales with zoom.
  const youAnchor = viewerPieces.settlements[0];
  const youAnchorVisible =
    youAnchor != null && visiblePieces > youAnchor.stepIndex;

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
          const revealed = isHexRevealed(h);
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
                {fogActive ? (
                  <g
                    className="lobby-preview-fog-layer"
                    style={{ opacity: revealed ? 0 : 1 }}
                  >
                    <polygon points={pts} fill="url(#lobbyPreviewFog)" />
                    <FogHexArt cx={c.x} cy={c.y} hexSize={HEX_SIZE} />
                  </g>
                ) : null}
              </g>
              <polygon
                points={pts}
                fill="none"
                stroke="rgba(60, 36, 10, 0.55)"
                strokeWidth={0.8}
                strokeLinejoin="round"
              />
              {num != null ? (
                <g
                  className="lobby-preview-chit-layer"
                  style={{ opacity: revealed ? 1 : 0 }}
                  pointerEvents="none"
                >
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
        {/* Inline "You" tag drawn in board coords above the viewer's first
            settlement, so it stays glued to the piece — and visible — even
            when the user zooms or pans the preview. Held off until the
            settlement it points to has actually spawned in the build loop. */}
        {youAnchorVisible ? (
          // Outer <g> holds the SVG translate so the pill stays glued to the
          // settlement under zoom/pan. The inner <g> carries the spawn
          // animation — separating them avoids the CSS keyframe `transform`
          // overriding the SVG `transform` attribute (which would snap the
          // pill to the SVG origin mid-animation).
          <g
            transform={`translate(${youAnchor!.x}, ${youAnchor!.y - 10})`}
            pointerEvents="none"
          >
            <g className="lobby-preview-piece-spawn">
              <rect
                x={-9}
                y={-9}
                width={18}
                height={9}
                rx={2}
                fill={PLAYER_STROKE[VIEWER_COLOR]}
                stroke="#f6e8c8"
                strokeWidth={0.6}
              />
              <text
                x={0}
                y={-2.4}
                textAnchor="middle"
                fontSize={6}
                fontWeight={700}
                fontFamily='Cinzel, "DM Sans", system-ui, serif'
                fill="#f6e8c8"
                letterSpacing="0.08em"
              >
                YOU
              </text>
              <polygon
                points="-2.4,-0.4 2.4,-0.4 0,2.2"
                fill={PLAYER_STROKE[VIEWER_COLOR]}
                stroke="#f6e8c8"
                strokeWidth={0.4}
                strokeLinejoin="round"
              />
            </g>
          </g>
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
        <span className="lobby-map-preview-tag lobby-map-preview-tag--timer">
          ⏱{" "}
          {buildTimerChip(
            roomRollPhaseSecondsPerTurn,
            roomMainPhaseSecondsPerTurn,
            roomDiscardPhaseSecondsPerTurn,
          )}
        </span>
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
