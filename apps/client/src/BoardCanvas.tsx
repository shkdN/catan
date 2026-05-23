import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { GameState } from "@catan/engine";
import { DiceDisplay } from "./ui/DiceDisplay";

type Props = {
  children: ReactNode;
  game: GameState;
  viewerIsActive: boolean;
  viewerIndex: number;
  onRollDice: () => void;
  onKnightBeforeRoll: () => void;
};

const ZOOM_MIN = 0.42;
const ZOOM_MAX = 2.4;
const ZOOM_STEP = 0.09;
/** Pixels moved before treating pointer gesture as pan (not a map click). */
const PAN_SLOP = 8;
/** Ignore accidental map clicks immediately after a pan. */
const SUPPRESS_CLICK_MS = 380;

function applyTransform(el: HTMLElement | null, x: number, y: number, zoom: number) {
  if (!el) return;
  el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${zoom})`;
}

/**
 * Clamp pan so the map itself anchors the drag — once any edge of the
 * (scaled) SVG reaches the opposite edge of the canvas, panning stops.
 * Past that point the map would be fully out of view, which is what the
 * user wants to prevent.
 *
 * The panlayer is canvas-sized (W×H) and scales around its centre. After
 * `translate(px, py) scale(z)`, the SVG's right edge sits at
 * `W/2 + px + W·z/2` and its left edge at `W/2 + px - W·z/2`. To keep at
 * least a sliver of the map visible:
 *   left edge ≤ W:  px ≤  W·(z + 1)/2
 *   right edge ≥ 0: px ≥ -W·(z + 1)/2
 * So `|px| ≤ W·(z + 1)/2`. This works at every zoom — when zoomed out the
 * map can still slide most of the way off; when zoomed in there's
 * proportionally more room.
 */
function clampPan(px: number, py: number, zoom: number, w: number, h: number) {
  const maxX = (w * (zoom + 1)) / 2;
  const maxY = (h * (zoom + 1)) / 2;
  return {
    x: Math.max(-maxX, Math.min(maxX, px)),
    y: Math.max(-maxY, Math.min(maxY, py)),
  };
}

export function BoardCanvas({
  children,
  game,
  viewerIsActive,
  viewerIndex,
  onRollDice,
  onKnightBeforeRoll,
}: Props) {
  const outerRef = useRef<HTMLDivElement>(null);
  const panLayerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const panRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const suppressClickUntil = useRef(0);
  const panSession = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
    dragging: boolean;
    /** Only set after movement exceeds slop so simple taps reach the board SVG. */
    captureActive: boolean;
  } | null>(null);

  // Re-apply transform whenever zoom (React state) changes. Also re-clamp
  // the pan against the new zoom so zooming out can snap an out-of-range
  // pan back inside the allowed envelope.
  useEffect(() => {
    zoomRef.current = zoom;
    const outer = outerRef.current;
    const w = outer?.offsetWidth ?? 0;
    const h = outer?.offsetHeight ?? 0;
    const c = clampPan(panRef.current.x, panRef.current.y, zoom, w, h);
    panRef.current = c;
    applyTransform(panLayerRef.current, c.x, c.y, zoom);
  }, [zoom]);

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dir = e.deltaY > 0 ? -1 : 1;
      setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z + dir * ZOOM_STEP)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const resetView = useCallback(() => {
    panRef.current = { x: 0, y: 0 };
    applyTransform(panLayerRef.current, 0, 0, 1);
    setZoom(1);
  }, []);

  const onPanPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest("button")) return;
    panSession.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: panRef.current.x,
      origPanY: panRef.current.y,
      dragging: false,
      captureActive: false,
    };
  }, []);

  const onPanPointerMove = useCallback((e: React.PointerEvent) => {
    const s = panSession.current;
    if (!s || e.pointerId !== s.pointerId) return;
    const dx = e.clientX - s.startClientX;
    const dy = e.clientY - s.startClientY;
    if (!s.dragging) {
      if (dx * dx + dy * dy < PAN_SLOP * PAN_SLOP) return;
      s.dragging = true;
      const el = e.currentTarget as HTMLElement;
      try {
        el.setPointerCapture(e.pointerId);
        s.captureActive = true;
      } catch {
        /* ignore */
      }
    }
    const outer = outerRef.current;
    const w = outer?.offsetWidth ?? 0;
    const h = outer?.offsetHeight ?? 0;
    const c = clampPan(s.origPanX + dx, s.origPanY + dy, zoomRef.current, w, h);
    panRef.current = c;
    applyTransform(panLayerRef.current, c.x, c.y, zoomRef.current);
  }, []);

  const endPanSession = useCallback((e: React.PointerEvent) => {
    const s = panSession.current;
    if (!s || e.pointerId !== s.pointerId) return;
    const wasDragging = s.dragging;
    const hadCapture = s.captureActive;
    panSession.current = null;
    if (hadCapture) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    if (wasDragging) suppressClickUntil.current = Date.now() + SUPPRESS_CLICK_MS;
  }, []);

  const onOuterClickCapture = useCallback((e: React.MouseEvent) => {
    if (Date.now() < suppressClickUntil.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  const diceA = game.dice?.[0] ?? null;
  const diceB = game.dice?.[1] ?? null;
  const showRoll = game.phase === "PRE_ROLL" && viewerIsActive && game.activePlayer === viewerIndex;
  const hasKnight =
    game.devHands[viewerIndex]?.some((c) => c.kind === "knight") ?? false;
  const canKnightBefore =
    showRoll && !game.devPlayedThisTurn && hasKnight;
  const yourTurn = viewerIsActive && game.activePlayer === viewerIndex && game.phase !== "ENDED";
  const rollGlow = yourTurn && game.phase === "PRE_ROLL";

  return (
    <div className="board-canvas-outer" ref={outerRef} onClickCapture={onOuterClickCapture}>
      <div className="board-canvas-toolbar">
        <button type="button" className="board-canvas-tool" onClick={() => setZoom((z) => Math.min(ZOOM_MAX, z + ZOOM_STEP))} title="Zoom in">
          +
        </button>
        <button type="button" className="board-canvas-tool" onClick={() => setZoom((z) => Math.max(ZOOM_MIN, z - ZOOM_STEP))} title="Zoom out">
          −
        </button>
        <button type="button" className="board-canvas-tool" onClick={resetView} title="Reset pan & zoom">
          ⟲
        </button>
      </div>
      <div
        ref={panLayerRef}
        className="board-canvas-panlayer"
        style={{ transform: "translate3d(0px, 0px, 0) scale(1)" }}
        onPointerDown={onPanPointerDown}
        onPointerMove={onPanPointerMove}
        onPointerUp={endPanSession}
        onPointerCancel={endPanSession}
      >
        <div className="board-canvas-boardslot">{children}</div>
      </div>

      <div
        className="board-dice-fixed"
        onWheel={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="board-dice-stack">
          {canKnightBefore && (
            <button type="button" className="btn-knight-preroll board-dice-knight" onClick={() => onKnightBeforeRoll()}>
              Knight first
            </button>
          )}
          {showRoll ? (
            <button
              type="button"
              className={`board-dice-roll-hit${rollGlow ? " board-dice-roll-hit--glow" : ""}`}
              onClick={() => onRollDice()}
              title="Roll dice"
            >
              <DiceDisplay a={diceA} b={diceB} />
            </button>
          ) : (
            <div className={`board-dice-static${yourTurn ? " board-dice-static--your-turn" : ""}`}>
              <DiceDisplay a={diceA} b={diceB} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
