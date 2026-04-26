import type { BoardRoadSegmentProps } from "./types";

export function BoardRoadSegment({
  length,
  accent,
  accentStroke,
  brickPatternId,
  wallGradientId,
  deckShadeGradientId,
  pillarBodyFill,
  pillarCapFill,
  isDark,
}: BoardRoadSegmentProps) {
  const hx = length / 2;
  const deckHalf = 3.35;
  const wallHalfOuter = 5.5;
  const wallHalfInner = deckHalf;
  const wallMidTop = -(wallHalfOuter + wallHalfInner) / 2;
  const wallMidBottom = (wallHalfOuter + wallHalfInner) / 2;
  const pillarW = 2.2;
  const pillarH = 3.75;
  const capH = 0.95;
  const leftCx = -hx + 1.75;
  const rightCx = hx - 1.75;
  const accentDeckOpacity = isDark ? 0.5 : 0.58;
  const railOpacity = isDark ? 0.66 : 0.62;
  const centerOpacity = isDark ? 0.78 : 0.76;
  const centerW = isDark ? 0.96 : 0.96;
  const deckShadeLayerOpacity = isDark ? 0.44 : 0.58;
  const wallStrokeOpacity = isDark ? 0.58 : 0.36;
  const railStrokeW = isDark ? 0.88 : 0.92;

  return (
    <g pointerEvents="none">
      <ellipse
        cx={0}
        cy={1}
        rx={hx + 3}
        ry={7}
        fill="#0a1628"
        opacity={0.16}
        filter="url(#roadBridgeDropShadow)"
      />
      <rect
        x={-hx - 0.55}
        y={-wallHalfOuter - 0.28}
        width={length + 1.1}
        height={(wallHalfOuter + 0.28) * 2}
        rx={1.65}
        fill="#1a1510"
        opacity={0.08}
      />
      <rect
        x={-hx}
        y={-deckHalf}
        width={length}
        height={deckHalf * 2}
        fill={`url(#${brickPatternId})`}
      />
      <rect
        x={-hx}
        y={-deckHalf}
        width={length}
        height={deckHalf * 2}
        fill={`url(#${deckShadeGradientId})`}
        opacity={deckShadeLayerOpacity}
      />
      <rect
        x={-hx}
        y={-deckHalf}
        width={length}
        height={deckHalf * 2}
        fill={accent}
        opacity={accentDeckOpacity}
      />
      <rect
        x={-hx}
        y={-wallHalfOuter}
        width={length}
        height={wallHalfOuter - wallHalfInner}
        fill={`url(#${wallGradientId})`}
        stroke={accentStroke}
        strokeWidth={0.42}
        strokeOpacity={wallStrokeOpacity}
      />
      <rect
        x={-hx}
        y={wallHalfInner}
        width={length}
        height={wallHalfOuter - wallHalfInner}
        fill={`url(#${wallGradientId})`}
        stroke={accentStroke}
        strokeWidth={0.42}
        strokeOpacity={wallStrokeOpacity}
      />
      <line
        x1={-hx}
        y1={-deckHalf}
        x2={hx}
        y2={-deckHalf}
        stroke="#7a6e62"
        strokeWidth={0.38}
        opacity={0.32}
      />
      <line
        x1={-hx}
        y1={deckHalf}
        x2={hx}
        y2={deckHalf}
        stroke="#7a6e62"
        strokeWidth={0.38}
        opacity={0.32}
      />
      <line
        x1={-hx}
        y1={-deckHalf + 0.28}
        x2={hx}
        y2={-deckHalf + 0.28}
        stroke={accentStroke}
        strokeWidth={railStrokeW}
        opacity={railOpacity}
      />
      <line
        x1={-hx}
        y1={deckHalf - 0.28}
        x2={hx}
        y2={deckHalf - 0.28}
        stroke={accentStroke}
        strokeWidth={railStrokeW}
        opacity={railOpacity}
      />
      <line
        x1={-hx}
        y1={0}
        x2={hx}
        y2={0}
        stroke={accentStroke}
        strokeWidth={centerW}
        opacity={centerOpacity}
      />
      <g filter="url(#roadWallInnerShadow)">
        <rect
          x={leftCx - pillarW / 2}
          y={wallMidTop - pillarH / 2}
          width={pillarW}
          height={pillarH}
          rx={0.4}
          fill={pillarBodyFill}
          stroke="#6a5048"
          strokeWidth={0.32}
          opacity={0.88}
        />
        <rect
          x={leftCx - pillarW / 2 - 0.12}
          y={wallMidTop - pillarH / 2 - capH + 0.12}
          width={pillarW + 0.24}
          height={capH}
          rx={0.32}
          fill={pillarCapFill}
          stroke="#6e665e"
          strokeWidth={0.28}
          opacity={0.92}
        />
        <rect
          x={rightCx - pillarW / 2}
          y={wallMidTop - pillarH / 2}
          width={pillarW}
          height={pillarH}
          rx={0.4}
          fill={pillarBodyFill}
          stroke="#6a5048"
          strokeWidth={0.32}
          opacity={0.88}
        />
        <rect
          x={rightCx - pillarW / 2 - 0.12}
          y={wallMidTop - pillarH / 2 - capH + 0.12}
          width={pillarW + 0.24}
          height={capH}
          rx={0.32}
          fill={pillarCapFill}
          stroke="#6e665e"
          strokeWidth={0.28}
          opacity={0.92}
        />
        <rect
          x={leftCx - pillarW / 2}
          y={wallMidBottom - pillarH / 2}
          width={pillarW}
          height={pillarH}
          rx={0.4}
          fill={pillarBodyFill}
          stroke="#6a5048"
          strokeWidth={0.32}
          opacity={0.88}
        />
        <rect
          x={leftCx - pillarW / 2 - 0.12}
          y={wallMidBottom - pillarH / 2 - capH + 0.12}
          width={pillarW + 0.24}
          height={capH}
          rx={0.32}
          fill={pillarCapFill}
          stroke="#6e665e"
          strokeWidth={0.28}
          opacity={0.92}
        />
        <rect
          x={rightCx - pillarW / 2}
          y={wallMidBottom - pillarH / 2}
          width={pillarW}
          height={pillarH}
          rx={0.4}
          fill={pillarBodyFill}
          stroke="#6a5048"
          strokeWidth={0.32}
          opacity={0.88}
        />
        <rect
          x={rightCx - pillarW / 2 - 0.12}
          y={wallMidBottom - pillarH / 2 - capH + 0.12}
          width={pillarW + 0.24}
          height={capH}
          rx={0.32}
          fill={pillarCapFill}
          stroke="#6e665e"
          strokeWidth={0.28}
          opacity={0.92}
        />
      </g>
    </g>
  );
}
