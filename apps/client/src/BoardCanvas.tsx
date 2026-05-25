import { memo, useCallback, useEffect, useRef, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  dice: ReactNode;
  onDragActiveChange?: (dragging: boolean) => void;
};

const ZOOM_MIN = 0.42;
const ZOOM_MAX = 2.4;
const ZOOM_STEP = 0.09;
const PAN_SLOP = 8;
const SUPPRESS_CLICK_MS = 380;

function applyTransform(el: HTMLElement | null, x: number, y: number, zoom: number) {
  if (!el) return;
  el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${zoom})`;
}

function clampPan(px: number, py: number, zoom: number, w: number, h: number) {
  const maxX = (w * (Math.abs(zoom - 1) + zoom + 1)) / 4;
  const maxY = (h * (Math.abs(zoom - 1) + zoom + 1)) / 4;
  return {
    x: Math.max(-maxX, Math.min(maxX, px)),
    y: Math.max(-maxY, Math.min(maxY, py)),
  };
}

function BoardCanvasInner({ children, dice, onDragActiveChange }: Props) {
  const outerRef = useRef<HTMLDivElement>(null);
  const panLayerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const suppressClickUntil = useRef(0);
  const panRafRef = useRef(0);
  const panSession = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
    dragging: boolean;
    captureActive: boolean;
  } | null>(null);

  const setPanDragging = useCallback(
    (active: boolean) => {
      panLayerRef.current?.classList.toggle("board-canvas-panlayer--dragging", active);
      onDragActiveChange?.(active);
    },
    [onDragActiveChange],
  );

  const flushPanTransform = useCallback(() => {
    panRafRef.current = 0;
    const { x, y } = panRef.current;
    applyTransform(panLayerRef.current, x, y, zoomRef.current);
  }, []);

  const schedulePanTransform = useCallback(() => {
    if (panRafRef.current) return;
    panRafRef.current = requestAnimationFrame(flushPanTransform);
  }, [flushPanTransform]);

  const applyZoom = useCallback(
    (nextZoom: number) => {
      zoomRef.current = nextZoom;
      const outer = outerRef.current;
      const w = outer?.offsetWidth ?? 0;
      const h = outer?.offsetHeight ?? 0;
      const c = clampPan(panRef.current.x, panRef.current.y, nextZoom, w, h);
      panRef.current = c;
      applyTransform(panLayerRef.current, c.x, c.y, nextZoom);
    },
    [],
  );

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dir = e.deltaY > 0 ? -1 : 1;
      const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomRef.current + dir * ZOOM_STEP));
      applyZoom(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyZoom]);

  const resetView = useCallback(() => {
    panRef.current = { x: 0, y: 0 };
    applyZoom(1);
  }, [applyZoom]);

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

  const onPanPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const s = panSession.current;
      if (!s || e.pointerId !== s.pointerId) return;
      const dx = e.clientX - s.startClientX;
      const dy = e.clientY - s.startClientY;
      if (!s.dragging) {
        if (dx * dx + dy * dy < PAN_SLOP * PAN_SLOP) return;
        s.dragging = true;
        setPanDragging(true);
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
      panRef.current = clampPan(s.origPanX + dx, s.origPanY + dy, zoomRef.current, w, h);
      schedulePanTransform();
    },
    [schedulePanTransform, setPanDragging],
  );

  const endPanSession = useCallback(
    (e: React.PointerEvent) => {
      const s = panSession.current;
      if (!s || e.pointerId !== s.pointerId) return;
      const wasDragging = s.dragging;
      const hadCapture = s.captureActive;
      panSession.current = null;
      if (panRafRef.current) {
        cancelAnimationFrame(panRafRef.current);
        panRafRef.current = 0;
      }
      if (hadCapture) {
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
      if (wasDragging) {
        setPanDragging(false);
        flushPanTransform();
        suppressClickUntil.current = Date.now() + SUPPRESS_CLICK_MS;
      }
    },
    [flushPanTransform, setPanDragging],
  );

  const onOuterClickCapture = useCallback((e: React.MouseEvent) => {
    if (Date.now() < suppressClickUntil.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  const zoomIn = useCallback(() => {
    applyZoom(Math.min(ZOOM_MAX, zoomRef.current + ZOOM_STEP));
  }, [applyZoom]);

  const zoomOut = useCallback(() => {
    applyZoom(Math.max(ZOOM_MIN, zoomRef.current - ZOOM_STEP));
  }, [applyZoom]);

  return (
    <div className="board-canvas-outer" ref={outerRef} onClickCapture={onOuterClickCapture}>
      <div className="board-canvas-toolbar">
        <button type="button" className="board-canvas-tool" onClick={zoomIn} title="Zoom in">
          +
        </button>
        <button type="button" className="board-canvas-tool" onClick={zoomOut} title="Zoom out">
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
      {dice}
    </div>
  );
}

export const BoardCanvas = memo(BoardCanvasInner);
