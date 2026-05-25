import { isFogMode } from "@catan/shared";
import type {
  DevCardKind,
  FogCoverage,
  FogVisibility,
  GameMode,
  MapVariant,
  PlayerCount,
  Resource,
  Terrain,
  TerrainMode,
} from "@catan/shared";
import type { DevPlayedByKind } from "./game-types.js";
import { buildBoardGraph, MAP_DEFINITIONS, type BoardGraph } from "./board-graph.js";
import { generateBoard } from "./board-gen.js";
import { createRng, shuffleInPlace } from "./rng.js";
import type { GameState } from "./game-types.js";

function emptyDevPlayedRow(): DevPlayedByKind {
  return { knight: 0, vp: 0, monopoly: 0, year_of_plenty: 0, road_building: 0 };
}

/**
 * Development-card deck. The 25-card base deck (≤4 players) scales to a
 * 34-card deck for 5–6-player games (Catan's 5–6 extension) and a 45-card
 * deck for 7–8 players on the Israel map, so it does not run dry.
 */
function buildDevDeck(rng: () => number, playerCount: PlayerCount): DevCardKind[] {
  const tier = playerCount >= 7 ? 2 : playerCount >= 5 ? 1 : 0;
  const knights = [14, 20, 26][tier];
  const vps = [5, 6, 8][tier];
  const monos = [2, 3, 4][tier];
  const yops = [2, 3, 4][tier];
  const roads = [2, 2, 3][tier];
  const deck: DevCardKind[] = [
    ...Array(knights).fill("knight"),
    ...Array(vps).fill("vp"),
    ...Array(monos).fill("monopoly"),
    ...Array(yops).fill("year_of_plenty"),
    ...Array(roads).fill("road_building"),
  ] as DevCardKind[];
  shuffleInPlace(deck, rng);
  return deck;
}

/**
 * Hexes visible at game start. Base mode reveals the whole board. A fog game
 * with `"rim"` coverage reveals the centre hex + its ring; `"full"` coverage
 * reveals nothing but the desert, leaving every other hex shrouded so the
 * opening placements are blind. Either way the desert stays visible — it is a
 * fixed landmark (the robber starts on it).
 */
function initialRevealedHexes(
  graph: BoardGraph,
  gameMode: GameMode,
  fogCoverage: FogCoverage,
  terrain: readonly Terrain[],
): number[] {
  if (!isFogMode(gameMode)) {
    return Array.from({ length: graph.hexCount }, (_, i) => i);
  }
  const revealed = new Set<number>();
  if (fogCoverage === "rim") {
    const center = graph.centerHex;
    revealed.add(center);
    for (const n of graph.neighbors[center]!) revealed.add(n);
  }
  terrain.forEach((t, h) => {
    if (t === "desert") revealed.add(h);
  });
  return [...revealed];
}

export function createGameState(
  playerCount: PlayerCount,
  seed: number,
  beginnerMap: boolean,
  victoryPointsToWin: number = 10,
  gameMode: GameMode = "base",
  fogVisibility: FogVisibility = "shared",
  fogCoverage: FogCoverage = "rim",
  mapVariant: MapVariant = "standard",
  terrainMode: TerrainMode = "random",
  crazyNumbersEvery: number = 0,
): GameState {
  const rng = createRng(seed);
  const harborResourceRng = createRng((seed ^ 0x85ebca6b) >>> 0);
  const graph = buildBoardGraph(MAP_DEFINITIONS[mapVariant], { harborResourceRng });
  const board = generateBoard(graph, seed, { mapVariant, terrainMode, beginnerMap });
  const revealedHexes = initialRevealedHexes(graph, gameMode, fogCoverage, board.terrain);
  // Personal fog: each seat starts with its own copy of the initial reveal and
  // diverges as players build. Undefined for shared-fog and base games.
  const playerRevealedHexes =
    isFogMode(gameMode) && fogVisibility === "personal"
      ? Array.from({ length: playerCount }, () => [...revealedHexes])
      : undefined;
  // 19 per resource for ≤4 players; 24 for 5–6 (Catan 5–6 extension); 30 for
  // 7–8 (Israel map only — keeps the bank from draining on the bigger board).
  const perResource = playerCount >= 7 ? 30 : playerCount >= 5 ? 24 : 19;
  const bank: Record<Resource, number> = {
    wood: perResource,
    brick: perResource,
    sheep: perResource,
    wheat: perResource,
    ore: perResource,
  };
  const resources = Array.from({ length: playerCount }, () => ({
    wood: 0,
    brick: 0,
    sheep: 0,
    wheat: 0,
    ore: 0,
  }));
  const devDeck = buildDevDeck(rng, playerCount);
  const firstPlayerRng = createRng((seed ^ 0x9e37dead) >>> 0);
  const firstPlayer = Math.floor(firstPlayerRng() * playerCount);
  return {
    version: 1,
    graph,
    playerCount,
    victoryPointsToWin,
    gameMode,
    mapVariant,
    fogCoverage,
    fogVisibility,
    rngState: (seed ^ 0x9e3779b9) >>> 0,
    turnNumber: 1,
    crazyNumbersEvery,
    crazyNumbersTurnCounter: 0,
    firstPlayer,
    activePlayer: firstPlayer,
    phase: "SETUP_R1_SETTLEMENT",
    terrain: [...board.terrain],
    number: [...board.number],
    revealedHexes,
    playerRevealedHexes,
    robberHex: board.robberHex,
    bank,
    resources,
    settlements: new Map(),
    cities: new Map(),
    roads: new Map(),
    roadsBuilt: Array(playerCount).fill(0),
    settlementsBuilt: Array(playerCount).fill(0),
    citiesBuilt: Array(playerCount).fill(0),
    devDeck,
    devDiscard: [],
    devHands: Array.from({ length: playerCount }, () => []),
    playedKnights: Array(playerCount).fill(0),
    longestRoadPlayer: null,
    largestArmyPlayer: null,
    dice: null,
    devPlayedThisTurn: false,
    devBoughtThisTurn: false,
    lastSettlementVertex: null,
    discardRequired: new Map(),
    robberMovedTo: null,
    roadBuildingRemaining: 0,
    tradeOffer: null,
    winner: null,
    setupSecondSettlement: new Map(),
    diceSumCounts: Array.from({ length: 13 }, () => 0),
    devPlayedByKind: Array.from({ length: playerCount }, () => emptyDevPlayedRow()),
  };
}
