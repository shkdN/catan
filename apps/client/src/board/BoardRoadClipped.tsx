import type { ReactNode } from "react";
import { useLayoutEffect, useRef } from "react";

type Props = {
  clipId: string;
  length: number;
  spawnR: boolean;
  prefersReduced: boolean;
  children: ReactNode;
};

const DURATION_MS = 450;
const CLIP_PAD_Y = 8;

function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3;
}

export function BoardRoadClipped({
  clipId,
  length,
  spawnR,
  prefersReduced,
  children,
}: Props) {
  const rectRef = useRef<SVGRectElement | null>(null);

  useLayoutEffect(() => {
    const rect = rectRef.current;
    if (!rect || length <= 0) return;

    if (!spawnR || prefersReduced) {
      rect.setAttribute("width", String(length));
      return;
    }

    rect.setAttribute("width", "0");

    let start: number | null = null;
    let raf = 0;
    let cancelled = false;

    function tick(now: number) {
      if (cancelled || !rect) return;
      if (start === null) start = now;
      const u = Math.min(1, (now - start) / DURATION_MS);
      const w = length * easeOutCubic(u);
      rect.setAttribute("width", String(w));
      if (u < 1) {
        raf = requestAnimationFrame(tick);
      }
    }

    raf = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [length, spawnR, prefersReduced]);

  const hx = length / 2;
  const h = CLIP_PAD_Y * 2 + 12;

  return (
    <g>
      <defs>
        <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
          <rect
            ref={rectRef}
            x={-hx}
            y={-h / 2}
            height={h}
          />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>{children}</g>
    </g>
  );
}
