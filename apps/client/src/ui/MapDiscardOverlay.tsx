import type { Dispatch, SetStateAction } from "react";
import { useMemo } from "react";
import { motion } from "framer-motion";
import type { GameCommand, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { GameState } from "@catan/engine";
import { Check, CircleArrowDown } from "lucide-react";
import { usePrefersReducedMotion, motionDurations } from "../hooks/usePrefersReducedMotion";
import { useSharedDiscardCountdown } from "../hooks/useSharedDiscardCountdown";
import { ResourceGlyph } from "./ResourceGlyph";
import { TurnTimerPill } from "./TurnTimerPill";

type Props = {
  game: GameState;
  playerIndex: number;
  discardNeed: number | undefined;
  draft: Record<Resource, number>;
  setDraft: Dispatch<SetStateAction<Record<Resource, number>>>;
  send: (c: GameCommand) => void;
  roomDiscardPhaseSecondsPerTurn: number | null;
  discardTimerDeadlineMs: number | null;
  discardTimerPausedLeftMs: number | null;
};

type DiscardCard = { resource: Resource; count: number };

function DiscardStackButton({
  resource,
  count,
  onClick,
  title,
}: {
  resource: Resource;
  count: number;
  onClick: () => void;
  title: string;
}) {
  const visible = Math.max(1, Math.min(count, 6));
  return (
    <button
      type="button"
      className={`map-discard-stack map-discard-stack--${resource}`}
      style={{ ["--stack" as any]: visible } as any}
      data-count={count}
      onClick={onClick}
      title={title}
    >
      {Array.from({ length: visible }, (_, i) => (
        <span
          key={i}
          className="map-discard-stack-card"
          style={{ ["--i" as any]: i } as any}
          aria-hidden
        />
      ))}
      <span className="map-discard-stack-top" aria-hidden>
        <ResourceGlyph resource={resource} size={20} strokeWidth={2} />
        <span className="map-discard-badge">{count}</span>
      </span>
    </button>
  );
}

export function MapDiscardOverlay({
  game,
  playerIndex: _playerIndex,
  discardNeed,
  draft,
  setDraft,
  send,
  roomDiscardPhaseSecondsPerTurn,
  discardTimerDeadlineMs,
  discardTimerPausedLeftMs,
}: Props) {
  const reduced = usePrefersReducedMotion();
  const dur = motionDurations(reduced);
  const discardSecondsLeft = useSharedDiscardCountdown(
    game.phase,
    roomDiscardPhaseSecondsPerTurn,
    discardTimerDeadlineMs,
    discardTimerPausedLeftMs,
  );

  const selectedTotal = useMemo(() => RESOURCES.reduce((s, r) => s + (draft[r] ?? 0), 0), [draft]);

  const selectedCards = useMemo<DiscardCard[]>(
    () =>
      RESOURCES.filter((r) => (draft[r] ?? 0) > 0).map((r) => ({
        resource: r,
        count: draft[r] ?? 0,
      })),
    [draft],
  );

  function removeOne(r: Resource) {
    setDraft((d) => {
      const cur = d[r] ?? 0;
      if (cur <= 0) return d;
      return { ...d, [r]: cur - 1 };
    });
  }

  if (discardNeed === undefined) return null;

  const canConfirm = selectedTotal === discardNeed;
  const discardTimerCap = roomDiscardPhaseSecondsPerTurn ?? 0;
  const showSharedTimer = discardTimerCap > 0 && discardSecondsLeft != null;

  return (
    <motion.div
      className="map-discard-overlay"
      role="dialog"
      aria-modal="false"
      aria-labelledby="map-discard-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: dur.med, ease: [0.2, 0, 0, 1] }}
    >
      <motion.div
        className="map-discard-panel"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        initial={{ scale: 0.95, y: 10, opacity: 0.8 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.97, y: 8, opacity: 0 }}
        transition={{ duration: dur.slow, ease: [0.2, 0, 0.2, 1] }}
      >
        <header className="map-discard-header">
          <span className="map-discard-header-icon" aria-hidden>
            <CircleArrowDown size={18} strokeWidth={2.2} />
          </span>
          <div className="map-discard-header-main">
            <h2 id="map-discard-title" className="map-discard-title">
              Discard cards{" "}
              <span
                className={
                  canConfirm ? "map-discard-count map-discard-count--ready" : "map-discard-count"
                }
              >
                ({selectedTotal}/{discardNeed})
              </span>
            </h2>
            {showSharedTimer ? (
              <div className="map-discard-timer" aria-label="Time left to discard">
                <span className="map-discard-timer-label">Time</span>
                <TurnTimerPill
                  seconds={discardSecondsLeft}
                  warnSeconds={Math.min(20, discardTimerCap)}
                />
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="map-discard-confirm"
            disabled={!canConfirm}
            title={canConfirm ? "Confirm discard" : `Select ${discardNeed - selectedTotal} more`}
            onClick={() =>
              send({
                type: "DISCARD",
                cards: {
                  wood: draft.wood,
                  brick: draft.brick,
                  sheep: draft.sheep,
                  wheat: draft.wheat,
                  ore: draft.ore,
                },
              })
            }
          >
            <Check size={18} strokeWidth={2.8} />
          </button>
        </header>

        <p className="map-discard-sub">
          7 was rolled! You have more than 7 cards. You need to discard{" "}
          <strong>{discardNeed}</strong>.
        </p>

        <section className="map-discard-row" aria-label="Cards selected to discard">
          {selectedCards.length === 0 ? (
            <span className="map-discard-row-hint">
              Tap cards in your hand below to choose discards.
            </span>
          ) : (
            selectedCards.map(({ resource, count }) => (
              <DiscardStackButton
                key={resource}
                resource={resource}
                count={count}
                onClick={() => removeOne(resource)}
                title={`Remove one ${resource} from discard`}
              />
            ))
          )}
        </section>
      </motion.div>
    </motion.div>
  );
}
