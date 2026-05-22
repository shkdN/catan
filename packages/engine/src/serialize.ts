import type { DevCardKind, Resource, Terrain } from "@catan/shared";
import { RESOURCES, isFogMode, resolveFogMode } from "@catan/shared";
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
 * Fog-of-war board mask. For a fog-of-war game in progress, hides the terrain
 * and production number of every hex not visible to the viewer: terrain is
 * replaced with a `"desert"` sentinel (clients and bots key off `fogHexes`,
 * never this value) and number with `null`. The hidden hex ids are listed in
 * `fogHexes`. A no-op for base-mode games and for ended games — the board
 * fully un-shrouds at game end.
 *
 * Visibility depends on `fogVisibility`: `"shared"` games mask off the global
 * `revealedHexes` (viewer-independent); `"personal"` games mask off the
 * viewer's own `playerRevealedHexes` row. When `viewerIndex` is omitted (e.g.
 * a spectator) the global union is used, so the result never leaks more than
 * a `"shared"` game would.
 */
export function applyFogMask(state: GameState, viewerIndex?: number): GameState {
  if (!isFogMode(state.gameMode) || state.phase === "ENDED") return state;
  const personalRow =
    state.fogVisibility === "personal" && viewerIndex !== undefined
      ? state.playerRevealedHexes?.[viewerIndex]
      : undefined;
  const revealed = new Set(personalRow ?? state.revealedHexes);
  const fogHexes: number[] = [];
  const terrain: Terrain[] = state.terrain.map((t, h) => {
    // The desert is never shrouded — it is a fixed landmark (robber start).
    if (revealed.has(h) || t === "desert") return t;
    fogHexes.push(h);
    return "desert";
  });
  const fog = new Set(fogHexes);
  const number: (number | null)[] = state.number.map((n, h) =>
    fog.has(h) ? null : n,
  );
  return { ...state, terrain, number, fogHexes };
}

/**
 * Project the engine state for delivery to a specific viewer. Hides opponent
 * resource breakdowns, opponent dev card identities, and the dev deck order,
 * then applies the fog-of-war board mask (a no-op outside fog-of-war games).
 *
 * Public state (settlements, cities, roads, bank, dice, robber,
 * largest-army/longest-road awards, etc.) passes through unchanged.
 *
 * When `phase === "ENDED"`, returns the unmasked state so the end-game stats
 * panel and winner totals can show VP cards — and the whole board.
 */
export function maskGameStateForViewer(state: GameState, viewerIndex: number): GameState {
  if (state.phase === "ENDED") return state;

  const resources = state.resources.map((r, p) =>
    p === viewerIndex ? r : emptyResources(),
  );
  const devHands = state.devHands.map((hand, p) =>
    p === viewerIndex ? hand : hiddenDevHand(hand, p),
  );
  return applyFogMask(
    {
      ...state,
      resources,
      devHands,
      devDeck: hiddenDevDeck(state.devDeck),
      // `devDiscard` is public (every played card is revealed when played).
    },
    viewerIndex,
  );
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
  const fog = resolveFogMode(raw.gameMode, raw.fogCoverage);
  return {
    ...raw,
    firstPlayer: raw.firstPlayer ?? 0,
    crazyNumbersEvery: raw.crazyNumbersEvery ?? 0,
    crazyNumbersTurnCounter: raw.crazyNumbersTurnCounter ?? 0,
    gameMode: fog.gameMode,
    mapVariant: raw.mapVariant ?? "standard",
    fogCoverage: fog.fogCoverage,
    fogVisibility: raw.fogVisibility ?? "shared",
    revealedHexes:
      raw.revealedHexes ?? Array.from({ length: raw.graph.hexCount }, (_, i) => i),
    diceSumCounts,
    devPlayedByKind,
    settlements: new Map(raw.settlements),
    cities: new Map(raw.cities),
    roads: new Map(raw.roads),
    discardRequired: new Map(raw.discardRequired),
    setupSecondSettlement: new Map(raw.setupSecondSettlement),
  };
}
