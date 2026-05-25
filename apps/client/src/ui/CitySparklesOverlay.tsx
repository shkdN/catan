import { useEffect, useRef, useState } from "react";
import type { BoardGraph } from "@catan/engine";
import { vertexPixel } from "@catan/engine";
import { ImpactSparkles } from "./ImpactSparkles";

const HEX_SIZE = 72;
const GOLD = "#f5cb6b";
const GOLD_RGB = "245, 203, 107";

type Point = { x: number; y: number };

type Props = {
  trigger: { vertex: number; version: number } | null;
  graph: BoardGraph | null;
  boardSvg: SVGSVGElement | null;
  onDone: () => void;
};

export function CitySparklesOverlay({ trigger, graph, boardSvg, onDone }: Props) {
  const [center, setCenter] = useState<Point | null>(null);
  const onDoneRef = useRef(onDone);
  const activeVersionRef = useRef<number | null>(null);

  onDoneRef.current = onDone;

  useEffect(() => {
    if (!trigger) {
      activeVersionRef.current = null;
      setCenter(null);
      return;
    }
    if (!graph || !boardSvg) return;
    if (activeVersionRef.current === trigger.version) return;

    const ctm = boardSvg.getScreenCTM();
    if (!ctm) {
      onDoneRef.current();
      return;
    }
    const v = vertexPixel(graph, trigger.vertex, HEX_SIZE);
    const p = boardSvg.createSVGPoint();
    p.x = v.x;
    p.y = v.y;
    const t = p.matrixTransform(ctm);
    activeVersionRef.current = trigger.version;
    setCenter({ x: t.x, y: t.y });
  }, [trigger, graph, boardSvg]);

  if (!trigger || !center) return null;
  return (
    <ImpactSparkles
      key={trigger.version}
      center={center}
      accentColor={GOLD}
      accentRgb={GOLD_RGB}
      onDone={() => onDoneRef.current()}
    />
  );
}
