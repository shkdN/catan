import type { DevPlayedByKind, GameState } from "./game-types.js";

function emptyDevPlayedRow(): DevPlayedByKind {
  return { knight: 0, vp: 0, monopoly: 0, year_of_plenty: 0, road_building: 0 };
}

export type SerializedGameState = Omit<
  GameState,
  | "settlements"
  | "cities"
  | "roads"
  | "discardRequired"
  | "setupSecondSettlement"
> & {
  settlements: [number, number][];
  cities: [number, number][];
  roads: [number, number][];
  discardRequired: [number, number][];
  setupSecondSettlement: [number, number][];
};

export function gameStateToJson(s: GameState): SerializedGameState {
  return {
    ...s,
    settlements: [...s.settlements.entries()],
    cities: [...s.cities.entries()],
    roads: [...s.roads.entries()],
    discardRequired: [...s.discardRequired.entries()],
    setupSecondSettlement: [...s.setupSecondSettlement.entries()],
  };
}

export function gameStateFromJson(raw: SerializedGameState): GameState {
  const n = raw.playerCount;
  const diceSumCounts =
    raw.diceSumCounts && raw.diceSumCounts.length === 13
      ? [...raw.diceSumCounts]
      : Array.from({ length: 13 }, () => 0);
  const devPlayedByKind =
    raw.devPlayedByKind && raw.devPlayedByKind.length === n
      ? raw.devPlayedByKind.map((row) => ({ ...emptyDevPlayedRow(), ...row }))
      : Array.from({ length: n }, () => emptyDevPlayedRow());
  return {
    ...raw,
    firstPlayer: raw.firstPlayer ?? 0,
    diceSumCounts,
    devPlayedByKind,
    settlements: new Map(raw.settlements),
    cities: new Map(raw.cities),
    roads: new Map(raw.roads),
    discardRequired: new Map(raw.discardRequired),
    setupSecondSettlement: new Map(raw.setupSecondSettlement),
    gameMode: raw.gameMode ?? "ffa",
    teamLayout: raw.teamLayout ?? null,
    winningTeam: raw.winningTeam ?? null,
    teammateTradeUsedThisTurn: raw.teammateTradeUsedThisTurn ?? false,
  };
}
