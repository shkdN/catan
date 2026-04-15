import { useEffect, useMemo, useState } from "react";
import type { GameCommand, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { GameState } from "@catan/engine";
import { Check, CircleArrowDown } from "lucide-react";
import { ResourceGlyph } from "./ResourceGlyph";

type Props = {
  game: GameState;
  playerIndex: number;
  discardNeed: number | undefined;
  send: (c: GameCommand) => void;
};

function emptyDraft(): Record<Resource, number> {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

export function MapDiscardOverlay({ game, playerIndex, discardNeed, send }: Props) {
  const [draft, setDraft] = useState<Record<Resource, number>>(emptyDraft);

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

  function StackButton({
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
        className={`map-discard-stack map-discard-stack--${resource} ${
          variant === "hand" ? "map-discard-stack--hand" : ""
        }`}
        style={{ ["--stack" as any]: visible } as any}
        data-count={count}
        onClick={onClick}
        disabled={disabled}
        title={title}
      >
        {Array.from({ length: visible }, (_, i) => (
          <span
            // order matters for stacking; later = top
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

  return (
    <div className="map-discard-overlay" role="dialog" aria-modal="false" aria-labelledby="map-discard-title">
      <div className="map-discard-panel" onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
        <header className="map-discard-header">
          <span className="map-discard-header-icon" aria-hidden>
            <CircleArrowDown size={18} strokeWidth={2.2} />
          </span>
          <h2 id="map-discard-title" className="map-discard-title">
            Discard cards{" "}
            <span className={canConfirm ? "map-discard-count map-discard-count--ready" : "map-discard-count"}>
              ({selectedTotal}/{discardNeed})
            </span>
          </h2>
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
              <StackButton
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
              <StackButton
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
      </div>
    </div>
  );
}
