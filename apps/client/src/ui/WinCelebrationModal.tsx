import { useEffect, useId, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { totalVp, type GameState } from "@catan/engine";
import { usePrefersReducedMotion, motionDurations } from "../hooks/usePrefersReducedMotion";
import { EndGameStatsPanel } from "./endGameStats/EndGameStatsPanel";

type Props = {
  game: GameState;
  playerNames: string[];
  viewerIndex: number;
  isHost: boolean;
  onAnotherGame: () => void;
  onLeave: () => void;
  onViewBoard: () => void;
};

const CONFETTI_COLORS = ["#e8b923", "#c44c9a", "#3daf6f", "#4a9eff", "#e9744f", "#9b7bed", "#5cdbd3"];

function mulberry32(initial: number) {
  let state = initial >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type ConfettiSpec = {
  id: number;
  leftPct: number;
  delayS: number;
  durationS: number;
  sizePx: number;
  driftPx: number;
  color: string;
};

function buildConfetti(version: number, winner: number): ConfettiSpec[] {
  const rnd = mulberry32((version >>> 0) * 1009 + winner * 7919 + 0x9e3779b9);
  return Array.from({ length: 56 }, (_, i) => {
    const a = rnd();
    const b = rnd();
    const c = rnd();
    const d = rnd();
    const e = rnd();
    return {
      id: i,
      leftPct: a * 100,
      delayS: b * 2.4,
      durationS: 2.9 + c * 2.6,
      sizePx: 6 + d * 9,
      driftPx: (e - 0.5) * 140,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
    };
  });
}

export function WinCelebrationModal({
  game,
  playerNames,
  viewerIndex,
  isHost,
  onAnotherGame,
  onLeave,
  onViewBoard,
}: Props) {
  const reduced = usePrefersReducedMotion();
  const dur = motionDurations(reduced);
  const titleId = useId();
  const subtitleId = useId();
  const anotherRef = useRef<HTMLButtonElement>(null);
  const leaveRef = useRef<HTMLButtonElement>(null);

  const winner = game.winner;
  const confetti = useMemo(() => {
    if (winner === null) return [];
    return buildConfetti(game.version, winner);
  }, [game.version, winner]);

  useEffect(() => {
    const ref = isHost ? anotherRef : leaveRef;
    const t = window.setTimeout(() => ref.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [isHost]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  if (winner === null) return null;

  const winnerName = playerNames[winner] ?? `Player ${winner}`;
  const vp = totalVp(game, winner);
  const goal = game.victoryPointsToWin;
  const youWon = viewerIndex === winner;

  return (
    <motion.div
      className="win-modal-backdrop"
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: dur.slow, ease: [0.2, 0, 0.2, 1] }}
    >
      <div className="win-modal-confetti" aria-hidden>
        {confetti.map((c) => (
          <span
            key={c.id}
            className="win-modal-confetti-piece"
            style={{
              left: `${c.leftPct}%`,
              animationDelay: `${c.delayS}s`,
              animationDuration: `${c.durationS}s`,
              width: c.sizePx,
              height: Math.max(4, c.sizePx * 0.55),
              background: c.color,
              ["--win-confetti-drift" as string]: `${c.driftPx}px`,
            }}
          />
        ))}
      </div>

      <motion.div
        className="win-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitleId}
        initial={reduced ? { opacity: 0, scale: 0.98 } : { opacity: 0, scale: 0.92, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: dur.slow, ease: [0.2, 0, 0.2, 1] }}
      >
        <button
          type="button"
          className="win-modal-dismiss"
          onClick={onViewBoard}
          aria-label="Close and view the board"
        >
          <X size={20} strokeWidth={2.2} aria-hidden />
        </button>
        <p className="win-modal-eyebrow">Game over</p>
        <h2 id={titleId} className="win-modal-title">
          {youWon ? "You won!" : `${winnerName} wins!`}
        </h2>
        <p id={subtitleId} className="win-modal-subtitle">
          {youWon ? (
            <>
              You reached <strong>{vp}</strong> victory points ({goal} to win). Great game.
            </>
          ) : (
            <>
              <strong>{winnerName}</strong> finished with <strong>{vp}</strong> victory points ({goal} to win).
            </>
          )}
        </p>
        <EndGameStatsPanel game={game} playerNames={playerNames} />
        <div className="win-modal-actions">
          <button
            ref={leaveRef}
            type="button"
            className="btn-ghost btn-compact win-modal-btn"
            onClick={onLeave}
          >
            Leave
          </button>
          <button
            ref={anotherRef}
            type="button"
            className="btn-primary btn-compact win-modal-btn win-modal-btn--primary"
            disabled={!isHost}
            title={isHost ? undefined : "Only the host can return everyone to the waiting room."}
            onClick={onAnotherGame}
          >
            Another game
          </button>
        </div>
        {!isHost ? (
          <p className="win-modal-host-hint">Waiting for the host to start another game, or leave when you are ready.</p>
        ) : null}
      </motion.div>
    </motion.div>
  );
}
