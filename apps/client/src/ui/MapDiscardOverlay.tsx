import { useEffect, useMemo, useState } from "react";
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
  send: (c: GameCommand) => void;
  roomDiscardPhaseSecondsPerTurn: number | null;
  discardTimerDeadlineMs: number | null;
  discardTimerPausedLeftMs: number | null;
};

function emptyDraft(): Record<Resource, number> {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

function DiscardStackButton({
  resource,
  count,
  onClick,
  disabled,
  title,
  variant,
}: {
  resource: Resource;
  count: number;
  onClick: () => void;
  disabled?: boolean;
  title: string;
  variant: "hand" | "discard";
}) {
  const visible = Math.max(1, Math.min(count, 6));
  return (
    <button
      type="button"
      className={`map-discard-stack map-discard-stack--${resource} ${variant === "hand" ? "map-discard-stack--hand" : ""}`}
      style={{ ["--stack" as any]: visible } as any}
      data-count={count}
      onClick={onClick}
      disabled={disabled}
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
  playerIndex,
  discardNeed,
  send,
  roomDiscardPhaseSecondsPerTurn,
  discardTimerDeadlineMs,
  discardTimerPausedLeftMs,
}: Props) {
  const reduced = usePrefersReducedMotion();
  const dur = motionDurations(reduced);
  const [draft, setDraft] = useState<Record<Resource, number>>(emptyDraft);
  const discardSecondsLeft = useSharedDiscardCountdown(
    game.phase,
    roomDiscardPhaseSecondsPerTurn,
    discardTimerDeadlineMs,
    discardTimerPausedLeftMs,
  );

  useEffect(() => {
    if (discardNeed === undefined) {
      setDraft(emptyDraft());
      return;
    }
    setDraft(emptyDraft());
  }, [discardNeed]);

  const hand = game.resources[playerIndex]!;

  const remaining = useMemo(() => {
    const out = {} as Record<Resource, number>;
    for (const r of RESOURCES) {
      out[r] = Math.max(0, (hand[r] ?? 0) - (draft[r] ?? 0));
    }
    return out;
  }, [hand, draft]);

  const selectedTotal = useMemo(
    () => RESOURCES.reduce((s, r) => s + (draft[r] ?? 0), 0),
    [draft],
  );

  if (discardNeed === undefined) return null;

  const canAdd = selectedTotal < discardNeed;

  function addOne(r: Resource) {
    if (!canAdd) return;
    if ((remaining[r] ?? 0) <= 0) return;
    setDraft((d) => ({ ...d, [r]: (d[r] ?? 0) + 1 }));
  }

  function removeOne(r: Resource) {
    setDraft((d) => {
      const cur = d[r] ?? 0;
      if (cur <= 0) return d;
      return { ...d, [r]: cur - 1 };
    });
  }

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
              <span className={canConfirm ? "map-discard-count map-discard-count--ready" : "map-discard-count"}>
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
          7 was rolled! You have more than 7 cards. You need to discard <strong>{discardNeed}</strong>.
        </p>

        <section className="map-discard-row" aria-label="Cards selected to discard">
          {RESOURCES.map((r) => {
            const n = draft[r] ?? 0;
            if (n <= 0) return null;
            return (
              <DiscardStackButton
                key={r}
                resource={r}
                count={n}
                variant="discard"
                onClick={() => removeOne(r)}
                title={`Remove one ${r} from discard`}
              />
            )
          })}
          {RESOURCES.every((r) => (draft[r] ?? 0) === 0) ? (
            <span className="map-discard-row-hint">Tap cards below to choose discards.</span>
          ) : null}
        </section>

        <section className="map-discard-row map-discard-row--hand" aria-label="Your hand">
          {RESOURCES.map((r) => {
            const n = remaining[r] ?? 0;
            if (n <= 0) return null;
            return (
              <DiscardStackButton
                key={r}
                resource={r}
                count={n}
                variant="hand"
                onClick={() => addOne(r)}
                disabled={!canAdd}
                title={canAdd ? `Discard ${r}` : "Enough cards selected"}
              />
            )
          })}
        </section>
      </motion.div>
    </motion.div>
  );
}
