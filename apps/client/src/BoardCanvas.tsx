import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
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

export function BoardCanvas({
  children,
  game,
  viewerIsActive,
  viewerIndex,
  onRollDice,
  onKnightBeforeRoll,
}: Props) {
  const outerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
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
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const onPanPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("button")) return;
      panSession.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
        dragging: false,
        captureActive: false,
      };
    },
    [pan.x, pan.y],
  );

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
    setPan({ x: s.origPanX + dx, y: s.origPanY + dy });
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
        className="board-canvas-panlayer"
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
        onPointerDown={onPanPointerDown}
        onPointerMove={onPanPointerMove}
        onPointerUp={endPanSession}
        onPointerCancel={endPanSession}
      >
        <div className="board-canvas-boardslot">
          {isValidElement(children)
            ? cloneElement(children as ReactElement<{ boardCanvasZoom?: number }>, {
                boardCanvasZoom: zoom,
              })
            : children}
        </div>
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
