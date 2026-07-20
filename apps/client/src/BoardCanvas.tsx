import { memo, useCallback, useEffect, useRef, type ReactNode } from "react";
import { useLandscapePhone } from "./hooks/useLandscapePhone";
import { useMobileView } from "./hooks/useMobileView";

type Props = {
  children: ReactNode;
  dice: ReactNode;
  onDragActiveChange?: (dragging: boolean) => void;
  topRight?: ReactNode;
};

const ZOOM_MIN = 0.42;
const ZOOM_MAX = 2.4;
const ZOOM_STEP = 0.09;
const ZOOM_MOBILE_DEFAULT = 1.15;
const ZOOM_LANDSCAPE_DEFAULT = 0.95;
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

function pointerDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function pointerMidpoint(
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function BoardCanvasInner({ children, dice, onDragActiveChange, topRight }: Props) {
  const mobile = useMobileView();
  const landscapePhone = useLandscapePhone();
  const outerRef = useRef<HTMLDivElement>(null);
  const panLayerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const suppressClickUntil = useRef(0);
  const panRafRef = useRef(0);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const panSession = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
    dragging: boolean;
    captureActive: boolean;
  } | null>(null);

  const defaultZoom = landscapePhone
    ? ZOOM_LANDSCAPE_DEFAULT
    : mobile
      ? ZOOM_MOBILE_DEFAULT
      : 1;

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

  const applyZoom = useCallback((nextZoom: number) => {
    zoomRef.current = nextZoom;
    const outer = outerRef.current;
    const w = outer?.offsetWidth ?? 0;
    const h = outer?.offsetHeight ?? 0;
    const c = clampPan(panRef.current.x, panRef.current.y, nextZoom, w, h);
    panRef.current = c;
    applyTransform(panLayerRef.current, c.x, c.y, nextZoom);
  }, []);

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

  useEffect(() => {
    if (!mobile && !landscapePhone) return;
    if (panRef.current.x !== 0 || panRef.current.y !== 0) return;
    const nearDefault =
      Math.abs(zoomRef.current - 1) < 0.001 ||
      Math.abs(zoomRef.current - ZOOM_MOBILE_DEFAULT) < 0.001 ||
      Math.abs(zoomRef.current - ZOOM_LANDSCAPE_DEFAULT) < 0.001;
    if (!nearDefault) return;
    applyZoom(defaultZoom);
  }, [mobile, landscapePhone, defaultZoom, applyZoom]);

  const resetView = useCallback(() => {
    panRef.current = { x: 0, y: 0 };
    applyZoom(defaultZoom);
  }, [applyZoom, defaultZoom]);

  const beginPinch = useCallback(() => {
    const pts = [...pointersRef.current.values()];
    if (pts.length < 2) return;
    const a = pts[0]!;
    const b = pts[1]!;
    const dist = pointerDistance(a, b);
    if (dist < 1) return;
    const mid = pointerMidpoint(a, b);
    pinchRef.current = {
      startDist: dist,
      startZoom: zoomRef.current,
      startMidX: mid.x,
      startMidY: mid.y,
      startPanX: panRef.current.x,
      startPanY: panRef.current.y,
    };
    if (panSession.current?.dragging) {
      setPanDragging(false);
    }
    panSession.current = null;
    setPanDragging(true);
  }, [setPanDragging]);

  const onPanPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("button")) return;
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointersRef.current.size >= 2) {
        beginPinch();
        return;
      }
      panSession.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: panRef.current.x,
        origPanY: panRef.current.y,
        dragging: false,
        captureActive: false,
      };
    },
    [beginPinch],
  );

  const onPanPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (pointersRef.current.has(e.pointerId)) {
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (pinchRef.current && pointersRef.current.size >= 2) {
        const pts = [...pointersRef.current.values()];
        const a = pts[0]!;
        const b = pts[1]!;
        const dist = pointerDistance(a, b);
        const mid = pointerMidpoint(a, b);
        const pinch = pinchRef.current;
        const ratio = dist / pinch.startDist;
        const nextZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, pinch.startZoom * ratio));
        const outer = outerRef.current;
        const w = outer?.offsetWidth ?? 0;
        const h = outer?.offsetHeight ?? 0;
        const dx = mid.x - pinch.startMidX;
        const dy = mid.y - pinch.startMidY;
        zoomRef.current = nextZoom;
        panRef.current = clampPan(pinch.startPanX + dx, pinch.startPanY + dy, nextZoom, w, h);
        schedulePanTransform();
        return;
      }

      const s = panSession.current;
      if (!s || e.pointerId !== s.pointerId || pinchRef.current) return;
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
      pointersRef.current.delete(e.pointerId);
      const wasPinching = pinchRef.current != null;

      if (pointersRef.current.size < 2 && pinchRef.current) {
        pinchRef.current = null;
        setPanDragging(false);
        flushPanTransform();
        suppressClickUntil.current = Date.now() + SUPPRESS_CLICK_MS;
      }

      if (pointersRef.current.size === 1 && wasPinching) {
        const remaining = [...pointersRef.current.entries()][0];
        if (remaining) {
          const [id, pt] = remaining;
          panSession.current = {
            pointerId: id,
            startClientX: pt.x,
            startClientY: pt.y,
            origPanX: panRef.current.x,
            origPanY: panRef.current.y,
            dragging: false,
            captureActive: false,
          };
        }
        return;
      }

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
      {topRight ? <div className="board-canvas-map-chrome">{topRight}</div> : null}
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
