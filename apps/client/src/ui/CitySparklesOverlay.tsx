import { useEffect, useState } from "react";
import type { BoardGraph } from "@catan/engine";
import { vertexPixel } from "@catan/engine";
import { ImpactSparkles } from "./ImpactSparkles";

const HEX_SIZE = 72;
const GOLD = "#f5cb6b";
const GOLD_RGB = "245, 203, 107";

type Point = { x: number; y: number };

type Props = {
  /** Set when a city was just placed or upgraded; cleared by onDone. */
  trigger: { vertex: number; version: number } | null;
  graph: BoardGraph | null;
  boardSvg: SVGSVGElement | null;
  onDone: () => void;
};

/**
 * Sparkle burst at a freshly placed or upgraded city vertex. Resolves the
 * vertex's SVG coords to a viewport pixel via the board SVG's CTM, then
 * renders the existing ImpactSparkles component.
 */
export function CitySparklesOverlay({ trigger, graph, boardSvg, onDone }: Props) {
  const [center, setCenter] = useState<Point | null>(null);

  useEffect(() => {
    if (!trigger || !graph || !boardSvg) {
      setCenter(null);
      return;
    }
    const ctm = boardSvg.getScreenCTM();
    if (!ctm) {
      onDone();
      return;
    }
    const v = vertexPixel(graph, trigger.vertex, HEX_SIZE);
    const p = boardSvg.createSVGPoint();
    p.x = v.x;
    p.y = v.y;
    const t = p.matrixTransform(ctm);
    setCenter({ x: t.x, y: t.y });
  }, [trigger, graph, boardSvg, onDone]);

  if (!trigger || !center) return null;
  return (
    <ImpactSparkles
      key={trigger.version}
      center={center}
      accentColor={GOLD}
      accentRgb={GOLD_RGB}
      onDone={onDone}
    />
  );
}
