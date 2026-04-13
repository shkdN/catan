import type { GameState } from "@catan/engine";
import { DiceDisplay } from "./DiceDisplay";

type Props = {
  game: GameState;
  version: number;
  roomCode: string;
  playerNames: string[];
  viewerIndex: number;
  /** True when this client is the active player (their turn to act). */
  viewerIsActive: boolean;
  onRollDice: () => void;
  onKnightBeforeRoll: () => void;
};

function phaseShortLabel(phase: GameState["phase"]): string {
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

export function PhaseBanner({
  game,
  version,
  roomCode,
  playerNames,
  viewerIndex,
  viewerIsActive,
  onRollDice,
  onKnightBeforeRoll,
}: Props) {
  const diceA = game.dice?.[0] ?? null;
  const diceB = game.dice?.[1] ?? null;
  const activeName = playerNames[game.activePlayer] ?? `Player ${game.activePlayer}`;
  const showRollCta = game.phase === "PRE_ROLL" && viewerIsActive && game.activePlayer === viewerIndex;
  const hasKnight =
    game.devHands[viewerIndex]?.some((c) => c.kind === "knight") ?? false;
  const canKnightBefore =
    showRollCta && !game.devPlayedThisTurn && hasKnight;

  return (
    <div className="phase-banner phase-banner--play">
      <div className="phase-banner-left">
        <div className="phase-banner-room">
          <span className="phase-label">Match</span>
          <code className="phase-room-code">{roomCode}</code>
          <span className="phase-version" title="State version">
            v{version}
          </span>
        </div>
        <DiceDisplay a={diceA} b={diceB} />
      </div>

      <div className="phase-banner-mid">
        {showRollCta ? (
          <div className="phase-roll-cta">
            <button type="button" className="btn-roll-dice" onClick={onRollDice}>
              Roll dice
            </button>
            {canKnightBefore && (
              <button type="button" className="btn-knight-preroll" onClick={onKnightBeforeRoll}>
                Knight first
              </button>
            )}
          </div>
        ) : (
          <div className="phase-wait-hint">
            {game.phase === "PRE_ROLL" ? (
              <span>
                Waiting for <strong>{activeName}</strong> to roll…
              </span>
            ) : (
              <span className="phase-phase-line">
                <span className="phase-chip">{phaseShortLabel(game.phase)}</span>
                <span className="phase-turn-who">
                  Turn: <strong>{activeName}</strong>
                  {viewerIndex === game.activePlayer ? " (you)" : ""}
                </span>
              </span>
            )}
          </div>
        )}
      </div>

      <div className="phase-banner-right">
        <div className="phase-phase-block">
          <span className="phase-chip phase-chip--muted">{phaseShortLabel(game.phase)}</span>
          <div className="phase-active-line">
            <span className="phase-active-label">Active</span>
            <strong className="phase-active-name">{activeName}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
