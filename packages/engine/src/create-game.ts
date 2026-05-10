import type { DevCardKind, GameMode, Resource, TeamLabel } from "@catan/shared";
import type { DevPlayedByKind } from "./game-types.js";
import { buildStandardBoardGraph } from "./board-graph.js";
import { generateBoard } from "./board-gen.js";
import { createRng, shuffleInPlace } from "./rng.js";
import type { GameState } from "./game-types.js";

function emptyDevPlayedRow(): DevPlayedByKind {
  return { knight: 0, vp: 0, monopoly: 0, year_of_plenty: 0, road_building: 0 };
}

function buildDevDeck(rng: () => number): DevCardKind[] {
  const deck: DevCardKind[] = [
    ...Array(14).fill("knight"),
    ...Array(5).fill("vp"),
    ...Array(2).fill("monopoly"),
    ...Array(2).fill("year_of_plenty"),
    ...Array(2).fill("road_building"),
  ] as DevCardKind[];
  shuffleInPlace(deck, rng);
  return deck;
}

export function createGameState(
  playerCount: 2 | 3 | 4,
  seed: number,
  beginnerMap: boolean,
  victoryPointsToWin: number = 10,
  gameMode: GameMode = "ffa",
  teamLayout: TeamLabel[] | null = null,
): GameState {
  if (gameMode === "2v2") {
    if (playerCount !== 4) {
      throw new Error("2v2 mode requires exactly 4 players");
    }
    if (!teamLayout || teamLayout.length !== playerCount) {
      throw new Error("2v2 mode requires a teamLayout of length playerCount");
    }
    let aCount = 0;
    let bCount = 0;
    for (const label of teamLayout) {
      if (label === "A") aCount++;
      else if (label === "B") bCount++;
    }
    if (aCount !== 2 || bCount !== 2) {
      throw new Error("2v2 teamLayout must contain exactly two A's and two B's");
    }
  }
  const rng = createRng(seed);
  const harborResourceRng = createRng((seed ^ 0x85ebca6b) >>> 0);
  const graph = buildStandardBoardGraph({ harborResourceRng });
  const board = generateBoard(graph, seed, beginnerMap);
  const bank: Record<Resource, number> = {
    wood: 19,
    brick: 19,
    sheep: 19,
    wheat: 19,
    ore: 19,
  };
  const resources = Array.from({ length: playerCount }, () => ({
    wood: 0,
    brick: 0,
    sheep: 0,
    wheat: 0,
    ore: 0,
  }));
  const devDeck = buildDevDeck(rng);
  let firstPlayer: number;
  if (gameMode === "2v2") {
    // With seating [B, A, A, B] starting at seat 0, the standard snake setup
    // produces B1, A1, A2, B2, B2, A2, A1, B1 — giving Team A the desired
    // 2nd/3rd/6th/7th picks and Team B the 1st/4th/5th/8th picks.
    firstPlayer = 0;
  } else {
    const firstPlayerRng = createRng((seed ^ 0x9e37dead) >>> 0);
    firstPlayer = Math.floor(firstPlayerRng() * playerCount);
  }
  return {
    version: 1,
    graph,
    playerCount,
    victoryPointsToWin,
    rngState: (seed ^ 0x9e3779b9) >>> 0,
    turnNumber: 1,
    firstPlayer,
    activePlayer: firstPlayer,
    phase: "SETUP_R1_SETTLEMENT",
    terrain: [...board.terrain],
    number: [...board.number],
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
    gameMode,
    teamLayout: gameMode === "2v2" ? teamLayout : null,
    winningTeam: null,
    teammateTradeUsedThisTurn: false,
  };
}
