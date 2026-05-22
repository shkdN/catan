import type { PlayerColorIndex } from "@catan/shared";
import {
  colorSlotForPlayer,
  PLAYER_FILL,
  PLAYER_ROOF,
  PLAYER_STROKE,
} from "../../playerColorTheme";
import { SPRITES } from "../spriteAssets";
import type { BuildPieceKind } from "./types";

type Props = {
  kind: BuildPieceKind;
  playerIndex: number;
  playerColorIndices?: readonly (PlayerColorIndex | undefined)[] | null;
  className?: string;
};

function RoadPieceIcon({
  accent,
  accentStroke,
  className,
}: {
  accent: string;
  accentStroke: string;
  className: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 14"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="1" y="3.2" width="34" height="7.6" rx="1.1" fill={accent} opacity={0.62} />
      <rect x="1" y="2.2" width="34" height="2.8" fill="#8d6e63" opacity={0.78} />
      <rect x="1" y="9" width="34" height="2.8" fill="#8d6e63" opacity={0.78} />
      <line
        x1="1"
        y1="7"
        x2="35"
        y2="7"
        stroke={accentStroke}
        strokeWidth="1.15"
        opacity={0.82}
      />
      <rect x="0.2" y="4.1" width="2.8" height="5.8" rx="0.45" fill="#5d4037" />
      <rect x="33" y="4.1" width="2.8" height="5.8" rx="0.45" fill="#5d4037" />
      <rect x="0.2" y="3.5" width="2.8" height="1.1" rx="0.3" fill="#6d4c41" />
      <rect x="33" y="3.5" width="2.8" height="1.1" rx="0.3" fill="#6d4c41" />
    </svg>
  );
}

function SettlementPieceIcon({
  stroke,
  roof,
  className,
}: {
  stroke: string;
  roof: string;
  className: string;
}) {
  return (
    <svg
      className={className}
      viewBox="-11 -12 22 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect
        x={-8}
        y={0.5}
        width={16}
        height={8}
        rx={1.1}
        fill="#5d4037"
        stroke={stroke}
        strokeWidth={1.1}
      />
      <polygon
        points="-10,0.5 0,-9.5 10,0.5"
        fill={roof}
        stroke={stroke}
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      <rect x={-7.5} y={-10} width={3.4} height={10.5} rx={0.35} fill="#4e342e" stroke={stroke} strokeWidth={0.75} />
      <rect x={-5.5} y={2.6} width={3} height={3.3} rx={0.35} fill="#3e2723" opacity={0.62} />
      <path
        d="M -2.8 8.5 Q 0 5.6 2.8 8.5 L 2.8 8.5 L -2.8 8.5 Z"
        fill="#2d1f1a"
        stroke={stroke}
        strokeWidth={0.65}
        opacity={0.9}
      />
      <rect
        x={-9}
        y={8.5}
        width={18}
        height={3.5}
        rx={1.2}
        fill="#2d1f1a"
        stroke={stroke}
        strokeWidth={0.85}
        opacity={0.95}
      />
    </svg>
  );
}

function CityPieceIcon({
  stroke,
  roof,
  className,
}: {
  stroke: string;
  roof: string;
  className: string;
}) {
  return (
    <svg
      className={className}
      viewBox="-19 -14 38 30"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect
        x={-16}
        y={2}
        width={32}
        height={9}
        rx={1.2}
        fill="#5d4037"
        stroke={stroke}
        strokeWidth={1.2}
      />
      <polygon
        points="-17,2 -6,-12 5,2"
        fill={roof}
        stroke={stroke}
        strokeWidth={1.15}
        strokeLinejoin="round"
      />
      <polygon
        points="-4,2 7,-12 18,2"
        fill={roof}
        stroke={stroke}
        strokeWidth={1.15}
        strokeLinejoin="round"
      />
      <rect x={-13} y={-9} width={4.5} height={11} rx={0.4} fill="#4e342e" stroke={stroke} strokeWidth={0.85} />
      <rect x={-2.5} y={-7} width={5} height={9} rx={0.5} fill="#5d4037" stroke={stroke} strokeWidth={1} />
      <polygon
        points="-3.5,-7 0,-14 3.5,-7"
        fill={roof}
        stroke={stroke}
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <rect
        x={-17}
        y={11}
        width={34}
        height={5}
        rx={1.5}
        fill="#2d1f1a"
        stroke={stroke}
        strokeWidth={1}
        opacity={0.95}
      />
    </svg>
  );
}

export function BuildPieceIcon({
  kind,
  playerIndex,
  playerColorIndices,
  className,
}: Props) {
  const slot = colorSlotForPlayer(playerIndex, playerColorIndices);
  const stroke = PLAYER_STROKE[slot]!;
  const roof = PLAYER_ROOF[slot]!;
  const fill = PLAYER_FILL[slot]!;
  const iconClass = className ?? "bottom-bar-build-icon";

  if (kind === "dev") {
    return (
      <img
        className={`${iconClass} bottom-bar-build-icon--dev`}
        src={SPRITES.developmentCard}
        alt=""
        aria-hidden
      />
    );
  }

  if (kind === "road") {
    return (
      <RoadPieceIcon
        accent={fill}
        accentStroke={stroke}
        className={`${iconClass} bottom-bar-build-icon--road`}
      />
    );
  }

  if (kind === "settlement") {
    return (
      <SettlementPieceIcon
        stroke={stroke}
        roof={roof}
        className={`${iconClass} bottom-bar-build-icon--settlement`}
      />
    );
  }

  return (
    <CityPieceIcon stroke={stroke} roof={roof} className={`${iconClass} bottom-bar-build-icon--city`} />
  );
}
