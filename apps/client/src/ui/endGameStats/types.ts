export type DevPlayedBreakdown = {
  knights: number
  monopoly: number
  yearOfPlenty: number
  roadBuilding: number
}

export type PlayerEndGameRow = {
  playerIndex: number
  displayName: string
  totalVp: number
  visibleVp: number
  vpCardsInHand: number
  devPlayed: DevPlayedBreakdown
  roadsBuilt: number
  settlementsBuilt: number
  citiesBuilt: number
  playedKnights: number
  hasLongestRoad: boolean
  hasLargestArmy: boolean
}

export type DiceHistogramEntry = {
  sum: number
  count: number
}

export type DiceRollBarPoint = {
  name: string
  count: number
  fill: string
}

export type EndGameStatsModel = {
  diceHistogram: DiceHistogramEntry[]
  totalDiceRolls: number
  sevensRolled: number
  roundNumber: number
  players: PlayerEndGameRow[]
}
