import type { BoardGraph, GameState, HarborKind } from "@catan/engine";
import type { PlayerColorIndex } from "@catan/shared";
import type { GameVisualDeltas } from "../../hooks/gameVisualDeltas/types";
import type { MapTheme } from "../../ui/mapThemeToggle.types";

export const HEX_SIZE = 72;

export type HexCenter = { x: number; y: number };

export type CoastalDock = {
  eid: number;
  mx: number;
  my: number;
  bx: number;
  by: number;
  v0x: number;
  v0y: number;
  v1x: number;
  v1y: number;
  harbor: HarborKind | null;
};

export type BoardLayout = {
  graph: BoardGraph;
  centers: HexCenter[];
  hexPaths: Path2D[];
  hexSkinPaths: Path2D[];
  hexBeachOuter: Path2D[];
  hexBeachMid: Path2D[];
  hexBeachInner: Path2D[];
  hexFlash: Path2D[];
  tradeDocks: CoastalDock[];
  vx0: number;
  vy0: number;
  vx1: number;
  vy1: number;
  cssWidth: number;
  cssHeight: number;
  /** Inverse: pixels per logical unit (cssWidth / (vx1-vx0)). */
  scale: number;
};

export type RendererInputs = {
  state: GameState;
  theme: MapTheme;
  highlightVertices: Set<number>;
  highlightEdges: Set<number>;
  highlightHexes: Set<number>;
  visualDeltas: GameVisualDeltas;
  playerColorIndices?: readonly (PlayerColorIndex | undefined)[];
};

export type HitResult =
  | { kind: "vertex"; id: number }
  | { kind: "edge"; id: number }
  | { kind: "hex"; id: number };
