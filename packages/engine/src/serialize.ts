import type { DevCardKind, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { DevHandCard, DevPlayedByKind, GameState } from "./game-types.js";

function emptyDevPlayedRow(): DevPlayedByKind {
  return { knight: 0, vp: 0, monopoly: 0, year_of_plenty: 0, road_building: 0 };
}

function emptyResources(): Record<Resource, number> {
  const out = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  return out;
}

/**
 * Build a placeholder dev hand of the right length, with sentinel kind/id
 * values. The kind value is meaningless and MUST NOT be inspected client-side
 * for non-viewer seats. Length is preserved so opponent dev card counts stay
 * accurate via `hand.length`.
 */
function hiddenDevHand(real: DevHandCard[], seat: number): DevHandCard[] {
  return real.map((_, i) => ({
    id: `:hidden:${seat}:${i}`,
    kind: "knight" as DevCardKind,
    boughtOnTurn: -1,
  }));
}

function hiddenDevDeck(real: DevCardKind[]): DevCardKind[] {
  // Length must be preserved (used by `devDeckDelta`, "deck remaining" UI, etc.).
  // The card kinds are private — never inspect deck contents client-side.
  return real.map(() => "knight" as DevCardKind);
}

/**
 * Project the engine state for delivery to a specific viewer. Hides opponent
 * resource breakdowns, opponent dev card identities, and the dev deck order.
 *
 * Public state (board, settlements, cities, roads, bank, dice, robber,
 * largest-army/longest-road awards, etc.) passes through unchanged.
 *
 * When `phase === "ENDED"`, returns the unmasked state so the end-game stats
 * panel and winner totals can show VP cards.
 */
export function maskGameStateForViewer(state: GameState, viewerIndex: number): GameState {
  if (state.phase === "ENDED") return state;

  const resources = state.resources.map((r, p) =>
    p === viewerIndex ? r : emptyResources(),
  );
  const devHands = state.devHands.map((hand, p) =>
    p === viewerIndex ? hand : hiddenDevHand(hand, p),
  );
  return {
    ...state,
    resources,
    devHands,
    devDeck: hiddenDevDeck(state.devDeck),
    // `devDiscard` is public (every played card is revealed when played).
  };
}

export function computePlayerHandSizes(state: GameState): number[] {
  return state.resources.map((r) => RESOURCES.reduce((s, k) => s + (r[k] ?? 0), 0));
}

export function computePlayerDevCounts(state: GameState): number[] {
  return state.devHands.map((h) => h.length);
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
  };
}
