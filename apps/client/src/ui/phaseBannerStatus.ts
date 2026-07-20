import { totalVp, type GameState } from "@catan/engine";

export function phaseShortLabel(phase: GameState["phase"]): string {
  switch (phase) {
    case "SETUP_R1_SETTLEMENT":
      return "Setup · S1";
    case "SETUP_R1_ROAD":
      return "Setup · R1";
    case "SETUP_R2_SETTLEMENT":
      return "Setup · S2";
    case "SETUP_R2_ROAD":
      return "Setup · R2";
    case "PRE_ROLL":
      return "Roll";
    case "ROLL":
      return "Rolling";
    case "MAIN":
      return "Main";
    case "ROAD_BUILDING":
      return "Roads";
    case "ROBBER_MOVE":
      return "Robber";
    case "ROBBER_STEAL":
      return "Steal";
    case "DISCARD":
      return "Discard";
    case "ENDED":
      return "Ended";
  }
}

export function phaseStatusText(args: {
  game: GameState;
  playerNames: string[];
  viewerIndex: number;
  viewerIsActive: boolean;
}): string {
  const { game, playerNames, viewerIndex, viewerIsActive } = args;
  const activeName = playerNames[game.activePlayer] ?? `Player ${game.activePlayer}`;
  const youAreActive = viewerIndex === game.activePlayer;

  if (game.phase === "DISCARD") {
    const need = game.discardRequired.get(viewerIndex);
    if (need != null) {
      return `Discard ${need} card${need === 1 ? "" : "s"} (half your hand, rounded down).`;
    }
    return "Waiting for players to finish discarding.";
  }

  if (game.phase === "ENDED" && game.winner !== null) {
    const w = game.winner;
    const winnerLabel = playerNames[w] ?? `Player ${w}`;
    const vp = totalVp(game, w);
    const goal = game.victoryPointsToWin;
    if (viewerIndex === w) return `You won with ${vp} victory points (${goal} to win).`;
    return `${winnerLabel} won with ${vp} victory points (${goal} to win).`;
  }
  if (game.phase === "PRE_ROLL" && youAreActive && viewerIsActive) {
    return "Your turn — roll the dice on the map.";
  }
  if (youAreActive) return "Now playing: You";
  return `Now playing: ${activeName}`;
}

export function phaseChipLabel(args: {
  game: GameState;
  viewerIndex: number;
}): string {
  const { game, viewerIndex } = args;
  const youAreActive = viewerIndex === game.activePlayer;
  if (game.phase === "PRE_ROLL" && !youAreActive) return "Wait";
  return phaseShortLabel(game.phase === "PRE_ROLL" ? "PRE_ROLL" : game.phase);
}
