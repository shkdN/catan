import { PLAYER_ACCENT, PLAYER_STROKE, PLAYER_COLOR_LABELS } from "../../playerColorTheme";
import type { PlayerColorIndex } from "@catan/shared";

type Props = {
  colorIndex: PlayerColorIndex;
  size?: "sm" | "md" | "lg";
  monogram?: string;
  pulse?: boolean;
};

const PX: Record<NonNullable<Props["size"]>, number> = {
  sm: 32,
  md: 48,
  lg: 72,
};

export function PlayerCrest({ colorIndex, size = "md", monogram, pulse = false }: Props) {
  const pixels = PX[size];
  const accent = PLAYER_ACCENT[colorIndex] ?? "#888";
  const stroke = PLAYER_STROKE[colorIndex] ?? "#333";
  const label = PLAYER_COLOR_LABELS[colorIndex] ?? "";
  return (
    <span
      className={`player-crest player-crest--${size}${pulse ? " player-crest--pulse" : ""}`}
      style={{
        width: pixels,
        height: Math.round(pixels * 1.2),
      }}
      title={label}
    >
      <svg viewBox="0 0 48 58" width={pixels} height={Math.round(pixels * 1.2)} aria-hidden>
        <defs>
          <linearGradient id={`crestFill-${colorIndex}-${size}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="1" />
            <stop offset="100%" stopColor={stroke} stopOpacity="1" />
          </linearGradient>
          <linearGradient id={`crestBronze-${colorIndex}-${size}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e6b458" />
            <stop offset="55%" stopColor="#b58c3f" />
            <stop offset="100%" stopColor="#6b4b1c" />
          </linearGradient>
          <linearGradient id={`crestGloss-${colorIndex}-${size}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M4 5 C4 3 5 2 7 2 L41 2 C43 2 44 3 44 5 L44 32 C44 44 35 52 24 56 C13 52 4 44 4 32 Z"
          fill={`url(#crestFill-${colorIndex}-${size})`}
          stroke={`url(#crestBronze-${colorIndex}-${size})`}
          strokeWidth="2.5"
        />
        <path
          d="M4 5 C4 3 5 2 7 2 L41 2 C43 2 44 3 44 5 L44 32 C44 44 35 52 24 56 C13 52 4 44 4 32 Z"
          fill={`url(#crestGloss-${colorIndex}-${size})`}
        />
        {monogram ? (
          <text
            x="24"
            y="32"
            textAnchor="middle"
            fontFamily="Cinzel, serif"
            fontWeight="700"
            fontSize="20"
            fill="#fff8e6"
            style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,0.45)", strokeWidth: 1.5 }}
          >
            {monogram.slice(0, 2).toUpperCase()}
          </text>
        ) : null}
      </svg>
    </span>
  );
}
