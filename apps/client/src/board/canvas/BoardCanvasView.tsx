import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { GameState } from "@catan/engine";
import type { PlayerColorIndex, Resource } from "@catan/shared";
import { emptyGameVisualDeltas, type GameVisualDeltas } from "../../hooks/gameVisualDeltas/types";
import type { MapTheme } from "../../ui/mapThemeToggle.types";
import { BoardRenderer } from "./BoardRenderer";
import { loadPaperTile, loadTerrainTiles } from "./assets/TerrainTileCache";
import { preloadHarborGlyphs, loadResourceGlyph } from "./assets/glyphCache";
import { hitTest } from "./hit/HitTester";
import { buildBoardLayout } from "./layout";
import type { BoardLayout } from "./types";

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
};

const ROBBER_HOVER_R = 30;
const HARBOR_RESOURCES: Resource[] = ["wood", "brick", "sheep", "wheat", "ore"];

// Wrap fills the panel area exactly. Pan/zoom limits in BoardCanvas keep the
// user from moving past the canvas edges, so we don't need to overscan.
const wrapStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "block",
};

export function BoardCanvasView(props: Props) {
  const {
    state,
    mapTheme,
    highlightVertices,
    highlightEdges,
    highlightHexes,
    onPickVertex,
    onPickEdge,
    onPickHex,
    playerColorIndices,
    visualDeltas,
  } = props;

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<BoardRenderer | null>(null);
  // Graph contents are structurally stable for a match, but each socket STATE
  // produces a freshly deserialized graph reference. Use a structural key so the
  // layout (and renderer that depends on it) survives across game ticks.
  const graphKey = `${state.graph.hexCount}:${state.graph.edgeCount}:${state.graph.vertexCount}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo<BoardLayout>(() => buildBoardLayout(state.graph), [graphKey]);
  const [assetsReady, setAssetsReady] = useState(false);
  const tileImagesRef = useRef<Record<string, HTMLImageElement> | null>(null);
  const paperImgRef = useRef<HTMLImageElement | null>(null);
  const glyphImagesRef = useRef<Partial<Record<Resource, HTMLImageElement>>>({});
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const highlightsRef = useRef({ highlightVertices, highlightEdges, highlightHexes });
  highlightsRef.current = { highlightVertices, highlightEdges, highlightHexes };
  const robberHexRef = useRef(state.robberHex);
  robberHexRef.current = state.robberHex;

  // Load assets once per session (module-level caches dedupe).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [tiles, paper] = await Promise.all([
          loadTerrainTiles().catch((err) => {
            console.warn("BoardCanvasView: tile load failed", err);
            return {} as Record<string, HTMLImageElement>;
          }),
          loadPaperTile().catch(() => null),
        ]);
        if (cancelled) return;
        tileImagesRef.current = tiles;
        paperImgRef.current = paper;
        // Glyphs are nice-to-have — load in background and render harbor docks
        // without resource icons until they arrive. Each is wrapped in catch.
        preloadHarborGlyphs(22).then(async () => {
          if (cancelled) return;
          const map: Partial<Record<Resource, HTMLImageElement>> = {};
          for (const r of HARBOR_RESOURCES) {
            try {
              map[r] = await loadResourceGlyph(r, 22);
            } catch {
              /* skip */
            }
          }
          if (cancelled) return;
          glyphImagesRef.current = map;
          rendererRef.current?.invalidateStatic();
        }).catch(() => {});
        // Cinzel may still be loading from the network — kick a static re-render
        // once it's ready so chit numbers don't stay in the fallback serif.
        if (typeof document !== "undefined" && document.fonts?.load) {
          document.fonts.load('700 26px "Cinzel"').then(() => {
            if (cancelled) return;
            rendererRef.current?.invalidateStatic();
          }).catch(() => {});
        }
        setAssetsReady(true);
      } catch (err) {
        console.warn("BoardCanvasView: asset bootstrap failed", err);
        setAssetsReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Create renderer when assets are ready and layout exists.
  useLayoutEffect(() => {
    if (!assetsReady) return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const tiles = tileImagesRef.current;
    if (!canvas || !wrap) return;

    const renderer = new BoardRenderer({
      dynamicCanvas: canvas,
      layout,
      tileImages: tiles ?? {},
      paperImg: paperImgRef.current,
      glyphImages: glyphImagesRef.current,
    });
    rendererRef.current = renderer;

    const updateDpr = () => {
      // Render at a higher effective DPR so CSS-zoom scaling stays sharp up to
      // ~zoom 2 without re-rasterizing on every zoom step. Tuned against memory
      // — at panel 1500×800, dpr 3 gives ~43 MB backing.
      const baseDpr = window.devicePixelRatio || 1;
      const effectiveDpr = Math.min(4, Math.max(1, baseDpr) * 1.5);
      renderer.setPixelRatio(effectiveDpr);
    };
    const syncSize = () => {
      const ww = Math.max(1, wrap.clientWidth);
      const wh = Math.max(1, wrap.clientHeight);
      // Canvas is panel-sized; visible area = canvas area.
      renderer.setSize(ww, wh, ww, wh);
    };
    updateDpr();
    syncSize();

    const ro = new ResizeObserver(syncSize);
    ro.observe(wrap);
    let mq: MediaQueryList | null = null;
    let mqHandler: (() => void) | null = null;
    try {
      mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mqHandler = () => {
        updateDpr();
        syncSize();
      };
      mq.addEventListener("change", mqHandler);
    } catch {
      /* matchMedia resolution query may not exist on older browsers */
    }
    window.addEventListener("resize", syncSize);

    return () => {
      window.removeEventListener("resize", syncSize);
      ro.disconnect();
      if (mq && mqHandler) mq.removeEventListener("change", mqHandler);
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [assetsReady, layout]);

  // Push inputs whenever they change.
  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    r.setInputs({
      state,
      theme: mapTheme,
      highlightVertices,
      highlightEdges,
      highlightHexes,
      visualDeltas: visualDeltas ?? emptyGameVisualDeltas(),
      playerColorIndices,
    });
  }, [state, mapTheme, highlightVertices, highlightEdges, highlightHexes, visualDeltas, playerColorIndices]);

  const getLocal = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !renderer) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    // Convert client coords → canvas-local CSS coords.
    const cssX = (clientX - rect.left) * (canvas.clientWidth / rect.width);
    const cssY = (clientY - rect.top) * (canvas.clientHeight / rect.height);
    // Invert the aspect-fit transform to get logical board coords.
    const fit = renderer.getFit();
    if (fit.scale <= 0) return null;
    return {
      x: (cssX - fit.offsetX) / fit.scale,
      y: (cssY - fit.offsetY) / fit.scale,
    };
  }, []);

  const onClick = useCallback((e: React.MouseEvent) => {
    const local = getLocal(e.clientX, e.clientY);
    if (!local) return;
    const ly = layoutRef.current;
    const hl = highlightsRef.current;
    const result = hitTest(
      {
        layout: ly,
        highlightVertices: hl.highlightVertices,
        highlightEdges: hl.highlightEdges,
        highlightHexes: hl.highlightHexes,
      },
      local.x,
      local.y,
    );
    if (!result) return;
    if (result.kind === "vertex") onPickVertex(result.id);
    else if (result.kind === "edge") onPickEdge(result.id);
    else onPickHex(result.id);
  }, [getLocal, onPickVertex, onPickEdge, onPickHex]);

  const lastCursorRef = useRef<"default" | "pointer">("default");
  const lastPeekRef = useRef(false);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const r = rendererRef.current;
    const canvas = canvasRef.current;
    if (!r || !canvas) return;
    const local = getLocal(e.clientX, e.clientY);
    if (!local) return;
    const ly = layoutRef.current;
    const hl = highlightsRef.current;

    const hit = hitTest(
      {
        layout: ly,
        highlightVertices: hl.highlightVertices,
        highlightEdges: hl.highlightEdges,
        highlightHexes: hl.highlightHexes,
      },
      local.x,
      local.y,
    );
    const wantCursor: "default" | "pointer" = hit ? "pointer" : "default";
    if (wantCursor !== lastCursorRef.current) {
      lastCursorRef.current = wantCursor;
      canvas.style.cursor = wantCursor;
    }

    const robberCenter = ly.centers[robberHexRef.current];
    if (robberCenter) {
      const rx = robberCenter.x - ly.vx0;
      const ry = robberCenter.y - ly.vy0 - 8 + 2;
      const dx = local.x - rx;
      const dy = local.y - ry;
      const peek = dx * dx + dy * dy <= ROBBER_HOVER_R * ROBBER_HOVER_R;
      if (peek !== lastPeekRef.current) {
        lastPeekRef.current = peek;
        r.setRobberPeek(peek);
      }
    }
  }, [getLocal]);

  const onPointerLeave = useCallback(() => {
    const r = rendererRef.current;
    const canvas = canvasRef.current;
    if (canvas && lastCursorRef.current !== "default") {
      lastCursorRef.current = "default";
      canvas.style.cursor = "default";
    }
    if (r && lastPeekRef.current) {
      lastPeekRef.current = false;
      r.setRobberPeek(false);
    }
  }, []);

  // Canvas fills the entire wrap area; the board is aspect-fit centered inside
  // via a draw-time transform managed by the renderer.
  const canvasStyle: CSSProperties = useMemo(
    () => ({
      display: "block",
      touchAction: "none",
      cursor: "default",
      width: "100%",
      height: "100%",
    }),
    [],
  );

  return (
    <div ref={wrapRef} className="board-canvas-measure" style={wrapStyle}>
      <canvas
        ref={canvasRef}
        className="board-canvas-render"
        style={canvasStyle}
        onClick={onClick}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      />
    </div>
  );
}
