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
  const panDrag = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    pointerId: number;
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

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 || !e.shiftKey) return;
      e.preventDefault();
      panDrag.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
        pointerId: e.pointerId,
      };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [pan.x, pan.y],
  );

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const d = panDrag.current;
    if (!d?.active || e.pointerId !== d.pointerId) return;
    setPan({
      x: d.origX + (e.clientX - d.startX),
      y: d.origY + (e.clientY - d.startY),
    });
  }, []);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    const d = panDrag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    panDrag.current = null;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }, []);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const diceA = game.dice?.[0] ?? null;
  const diceB = game.dice?.[1] ?? null;
  const showRoll = game.phase === "PRE_ROLL" && viewerIsActive && game.activePlayer === viewerIndex;
  const hasKnight =
    game.devHands[viewerIndex]?.some((c) => c.kind === "knight") ?? false;
  const canKnightBefore =
    showRoll && !game.devPlayedThisTurn && hasKnight;

  return (
    <div className="board-canvas-outer" ref={outerRef}>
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
        <span className="board-canvas-hint" title="Hold Shift and drag to pan the map">
          Shift+drag pan · wheel zoom
        </span>
      </div>
      <div
        className="board-canvas-panlayer"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="board-canvas-boardslot">{children}</div>
        <div className="board-canvas-dice" aria-label="Dice">
          <DiceDisplay a={diceA} b={diceB} />
          {showRoll && (
            <div className="board-canvas-dice-actions">
              <button type="button" className="btn-roll-dice board-canvas-rollbtn" onClick={onRollDice}>
                Roll dice
              </button>
              {canKnightBefore && (
                <button type="button" className="btn-knight-preroll" onClick={onKnightBeforeRoll}>
                  Knight first
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
