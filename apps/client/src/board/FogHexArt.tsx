import { memo } from "react";
import type { FogHexArtProps } from "./fogHexArt.types";

function s(hexSize: number, n: number) {
  return (n / 72) * hexSize;
}

function FogHexArtInner({ cx, cy, hexSize, revealing, isDark }: FogHexArtProps) {
  const rootClass = revealing
    ? "board-hex-fog-art board-hex-fog-art--revealing"
    : "board-hex-fog-art";
  const pale = isDark ? "#9aa8b6" : "#e8eef4";
  const mid = isDark ? "#7d8c9a" : "#d0dbe6";
  const deep = isDark ? "#5c6a78" : "#b8c8d6";
  const veil = isDark ? "#4a5664" : "#c5d3df";

  return (
    <g className={rootClass} transform={`translate(${cx},${cy})`} pointerEvents="none">
      <rect
        className="board-hex-fog-art__veil"
        x={s(hexSize, -58)}
        y={s(hexSize, -52)}
        width={s(hexSize, 116)}
        height={s(hexSize, 104)}
        rx={s(hexSize, 28)}
        fill={veil}
        opacity={isDark ? 0.22 : 0.28}
        filter="url(#fogVeilBlur)"
      />
      <g className="board-hex-fog-art__layer board-hex-fog-art__layer--back" filter="url(#fogWispBlur)">
        <ellipse
          cx={s(hexSize, -16)}
          cy={s(hexSize, -10)}
          rx={s(hexSize, 36)}
          ry={s(hexSize, 22)}
          fill={mid}
          opacity={0.62}
        />
        <ellipse
          cx={s(hexSize, 20)}
          cy={s(hexSize, 6)}
          rx={s(hexSize, 32)}
          ry={s(hexSize, 20)}
          fill={deep}
          opacity={0.55}
        />
        <ellipse
          cx={s(hexSize, 0)}
          cy={s(hexSize, 14)}
          rx={s(hexSize, 40)}
          ry={s(hexSize, 18)}
          fill={pale}
          opacity={0.48}
        />
      </g>
      <g className="board-hex-fog-art__layer board-hex-fog-art__layer--mid" filter="url(#fogWispBlur)">
        <path
          d={`M ${s(hexSize, -28)} ${s(hexSize, 4)}
             C ${s(hexSize, -34)} ${s(hexSize, -16)} ${s(hexSize, -8)} ${s(hexSize, -22)} ${s(hexSize, 6)} ${s(hexSize, -18)}
             C ${s(hexSize, 22)} ${s(hexSize, -24)} ${s(hexSize, 28)} ${s(hexSize, -6)} ${s(hexSize, 24)} ${s(hexSize, 4)}
             C ${s(hexSize, 30)} ${s(hexSize, 18)} ${s(hexSize, 10)} ${s(hexSize, 22)} ${s(hexSize, -2)} ${s(hexSize, 20)}
             C ${s(hexSize, -18)} ${s(hexSize, 24)} ${s(hexSize, -32)} ${s(hexSize, 16)} ${s(hexSize, -28)} ${s(hexSize, 4)} Z`}
          fill={pale}
          opacity={0.72}
        />
        <path
          d={`M ${s(hexSize, -8)} ${s(hexSize, -6)}
             C ${s(hexSize, -4)} ${s(hexSize, -20)} ${s(hexSize, 14)} ${s(hexSize, -18)} ${s(hexSize, 22)} ${s(hexSize, -8)}
             C ${s(hexSize, 32)} ${s(hexSize, 2)} ${s(hexSize, 26)} ${s(hexSize, 14)} ${s(hexSize, 12)} ${s(hexSize, 16)}
             C ${s(hexSize, -2)} ${s(hexSize, 22)} ${s(hexSize, -16)} ${s(hexSize, 14)} ${s(hexSize, -8)} ${s(hexSize, -6)} Z`}
          fill={mid}
          opacity={0.68}
        />
      </g>
      <g
        className="board-hex-fog-art__layer board-hex-fog-art__layer--front"
        filter="url(#fogWispBlurFine)"
      >
        <ellipse
          cx={s(hexSize, -6)}
          cy={s(hexSize, -4)}
          rx={s(hexSize, 24)}
          ry={s(hexSize, 14)}
          fill={pale}
          opacity={0.78}
        />
        <ellipse
          cx={s(hexSize, 14)}
          cy={s(hexSize, 2)}
          rx={s(hexSize, 20)}
          ry={s(hexSize, 12)}
          fill="#ffffff"
          opacity={isDark ? 0.2 : 0.42}
        />
        <path
          d={`M ${s(hexSize, -18)} ${s(hexSize, 10)}
             Q ${s(hexSize, -6)} ${s(hexSize, -2)} ${s(hexSize, 8)} ${s(hexSize, 8)}
             Q ${s(hexSize, 20)} ${s(hexSize, 16)} ${s(hexSize, 4)} ${s(hexSize, 18)}
             Q ${s(hexSize, -10)} ${s(hexSize, 20)} ${s(hexSize, -18)} ${s(hexSize, 10)} Z`}
          fill={pale}
          opacity={0.55}
        />
        <path
          d={`M ${s(hexSize, 6)} ${s(hexSize, -12)}
             Q ${s(hexSize, 18)} ${s(hexSize, -4)} ${s(hexSize, 16)} ${s(hexSize, 6)}
             Q ${s(hexSize, 8)} ${s(hexSize, 14)} ${s(hexSize, -2)} ${s(hexSize, 10)}
             Q ${s(hexSize, -8)} ${s(hexSize, 2)} ${s(hexSize, 6)} ${s(hexSize, -12)} Z`}
          fill="#ffffff"
          opacity={isDark ? 0.16 : 0.35}
        />
      </g>
      <g className="board-hex-fog-art__layer board-hex-fog-art__layer--haze" filter="url(#fogWispBlurFine)">
        <ellipse
          cx={0}
          cy={0}
          rx={s(hexSize, 44)}
          ry={s(hexSize, 30)}
          fill={isDark ? "url(#fogHazeRadialDark)" : "url(#fogHazeRadial)"}
          opacity={isDark ? 0.5 : 0.65}
        />
      </g>
    </g>
  );
}

export const FogHexArt = memo(FogHexArtInner);
