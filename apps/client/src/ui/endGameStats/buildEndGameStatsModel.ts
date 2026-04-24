import type { GameState } from "@catan/engine";
import { totalVp, visibleVp } from "@catan/engine";
import type { EndGameStatsModel, PlayerEndGameRow } from "./types";

function safeDiceCounts(game: GameState): number[] {
  const c = game.diceSumCounts;
  if (c && c.length === 13) return c;
  return Array.from({ length: 13 }, () => 0);
}

function safeDevPlayed(game: GameState, playerIndex: number) {
  const rows = game.devPlayedByKind;
  if (rows && rows[playerIndex]) return rows[playerIndex]!;
  return {
    knight: 0,
    vp: 0,
    monopoly: 0,
    year_of_plenty: 0,
    road_building: 0,
  };
}

export function buildEndGameStatsModel(
  game: GameState,
  playerNames: string[],
): EndGameStatsModel {
  const dice = safeDiceCounts(game);
  let totalDiceRolls = 0;
  let sevensRolled = 0;
  const diceHistogram = [] as EndGameStatsModel["diceHistogram"];
  for (let sum = 2; sum <= 12; sum++) {
    const count = dice[sum] ?? 0;
    totalDiceRolls += count;
    if (sum === 7) sevensRolled = count;
    diceHistogram.push({ sum, count });
  }

  const rows: PlayerEndGameRow[] = [];
  for (let p = 0; p < game.playerCount; p++) {
    const hand = game.devHands[p] ?? [];
    const vpCardsInHand = hand.filter((c) => c.kind === "vp").length;
    const dp = safeDevPlayed(game, p);
    rows.push({
      playerIndex: p,
      displayName: playerNames[p] ?? `Player ${p}`,
      totalVp: totalVp(game, p),
      visibleVp: visibleVp(game, p),
      vpCardsInHand,
      devPlayed: {
        knights: dp.knight,
        monopoly: dp.monopoly,
        yearOfPlenty: dp.year_of_plenty,
        roadBuilding: dp.road_building,
      },
      roadsBuilt: game.roadsBuilt[p] ?? 0,
      settlementsBuilt: game.settlementsBuilt[p] ?? 0,
      citiesBuilt: game.citiesBuilt[p] ?? 0,
      playedKnights: game.playedKnights[p] ?? 0,
      hasLongestRoad: game.longestRoadPlayer === p,
      hasLargestArmy: game.largestArmyPlayer === p,
    });
  }
  rows.sort((a, b) => b.totalVp - a.totalVp || a.playerIndex - b.playerIndex);

  return {
    diceHistogram,
    totalDiceRolls,
    sevensRolled,
    roundNumber: game.turnNumber,
    players: rows,
  };
}
