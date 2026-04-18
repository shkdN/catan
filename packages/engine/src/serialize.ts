import type { GameState } from "./game-types.js";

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
  return {
    ...raw,
    firstPlayer: raw.firstPlayer ?? 0,
    settlements: new Map(raw.settlements),
    cities: new Map(raw.cities),
    roads: new Map(raw.roads),
    discardRequired: new Map(raw.discardRequired),
    setupSecondSettlement: new Map(raw.setupSecondSettlement),
  };
}
