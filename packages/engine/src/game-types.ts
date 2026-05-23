import type {
  ActionHint,
  DevCardKind,
  FogCoverage,
  FogVisibility,
  GameMode,
  MapVariant,
  PlayerCount,
  Resource,
} from "@catan/shared";

export type DevPlayedByKind = Record<DevCardKind, number>;
import type { BoardGraph } from "./board-graph.js";

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export type DevHandCard = {
  id: string;
  kind: DevCardKind;
  boughtOnTurn: number;
};

export type TradeOffer = {
  kind: "direct" | "broadcast";
  from: number;
  /** Only set for direct trades. */
  to?: number;
  give: Partial<Record<Resource, number>>;
  want: Partial<Record<Resource, number>>;
  /** Broadcast only: players who have accepted/rejected so far. */
  accepted?: number[];
  rejected?: number[];
};

export type GamePhase =
  | "SETUP_R1_SETTLEMENT"
  | "SETUP_R1_ROAD"
  | "SETUP_R2_SETTLEMENT"
  | "SETUP_R2_ROAD"
  | "PRE_ROLL"
  | "ROLL"
  | "DISCARD"
  | "ROBBER_MOVE"
  | "ROBBER_STEAL"
  | "MAIN"
  | "ROAD_BUILDING"
  | "ENDED";

export type GameState = {
  version: number;
  graph: BoardGraph;
  playerCount: PlayerCount;
  /** Victory points required to end the game. */
  victoryPointsToWin: number;
  /** Selected game mode / board variant. */
  gameMode: GameMode;
  /** Which board map this game is played on (board shape, harbors, terrain). */
  mapVariant: MapVariant;
  /**
   * How much of a fog-of-war board starts shrouded — `"rim"` (centre revealed)
   * or `"full"` (blind opening). `"rim"` for base games.
   */
  fogCoverage: FogCoverage;
  /**
   * Fog reveal scope (fog-of-war games). `"shared"` reveals hexes globally;
   * `"personal"` keeps each player's visible map private. `"shared"` for base
   * games. See `playerRevealedHexes`.
   */
  fogVisibility: FogVisibility;
  /** RNG stream for steals etc. */
  rngState: number;
  turnNumber: number;
  /**
   * "Crazy numbers" interval — re-shuffle the board's number tokens every N
   * individual player turns (each MAIN-phase END_TURN). 0 = disabled.
   */
  crazyNumbersEvery: number;
  /** Count of MAIN-phase END_TURN commands executed; drives the reshuffle. */
  crazyNumbersTurnCounter: number;
  firstPlayer: number;
  activePlayer: number;
  phase: GamePhase;
  /** Hex terrain and production numbers */
  terrain: import("@catan/shared").Terrain[];
  number: (number | null)[];
  /**
   * Hex ids whose terrain/number are known. Base mode = every hex; fog-of-war
   * starts with the initial reveal (see `fogCoverage`) and grows as players
   * build. Authoritative on the engine's state.
   */
  revealedHexes: number[];
  /**
   * Per-player visible hex ids — present only for `fogVisibility: "personal"`
   * games, one row per seat. A player sees a hex where their own roads and
   * settlements touch it; `revealedHexes` stays the global union and still
   * drives the one-time pioneer reward. Undefined for shared-fog and base
   * games, which mask off `revealedHexes` alone.
   */
  playerRevealedHexes?: number[][];
  /**
   * Mask-only: hex ids hidden from the viewer, set by `applyFogMask` at the
   * wire boundary. Always undefined on the engine's authoritative state.
   */
  fogHexes?: number[];
  robberHex: number;
  bank: Record<Resource, number>;
  resources: Record<Resource, number>[];
  settlements: Map<number, number>;
  cities: Map<number, number>;
  roads: Map<number, number>;
  roadsBuilt: number[];
  settlementsBuilt: number[];
  citiesBuilt: number[];
  devDeck: DevCardKind[];
  devDiscard: DevCardKind[];
  devHands: DevHandCard[][];
  playedKnights: number[];
  longestRoadPlayer: number | null;
  largestArmyPlayer: number | null;
  dice: [number, number] | null;
  devPlayedThisTurn: boolean;
  /** Cannot play dev cards bought this turn */
  devBoughtThisTurn: boolean;
  /** Last settlement placed in setup (for road attachment) */
  lastSettlementVertex: number | null;
  /** Players who must still discard (count) */
  discardRequired: Map<number, number>;
  /** Robber move: hex chosen, waiting steal */
  robberMovedTo: number | null;
  /** Road building card: roads left to place */
  roadBuildingRemaining: number;
  tradeOffer: TradeOffer | null;
  winner: number | null;
  /** Second settlement in setup for income */
  setupSecondSettlement: Map<number, number>;
  /** Index 2–12: count of dice sums rolled (main phase). */
  diceSumCounts: number[];
  /** Dev cards played from hand this game (VP cards are not played until revealed). */
  devPlayedByKind: DevPlayedByKind[];
};

export type ApplyResult = {
  state: GameState;
  events?: string[];
  /**
   * Privacy-aware description of what this command did. The server keeps the
   * full hint and redacts per viewer at the wire boundary; clients consume it
   * for animations and the game log without diffing masked state.
   */
  lastAction?: ActionHint;
};
