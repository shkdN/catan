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

  return (
    <div className="map-discard-overlay" role="dialog" aria-modal="true" aria-labelledby="map-discard-title">
      <div
        className="map-discard-scrim"
        aria-hidden
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      />
      <div
        className="map-discard-modal"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <header className="map-discard-header">
          <span className="map-discard-header-icon" aria-hidden>
            <CircleArrowDown size={28} strokeWidth={2} />
          </span>
          <div className="map-discard-header-text">
            <h2 id="map-discard-title" className="map-discard-title">
              Discard cards{" "}
              <span className={canConfirm ? "map-discard-count map-discard-count--ready" : "map-discard-count"}>
                ({selectedTotal}/{discardNeed})
              </span>
            </h2>
            <p className="map-discard-sub">
              A 7 was rolled. You have more than 7 resource cards — discard half (rounded down). You must discard{" "}
              <strong>{discardNeed}</strong> {discardNeed === 1 ? "card" : "cards"}.
            </p>
          </div>
        </header>

        <section className="map-discard-zone" aria-label="Cards selected to discard">
          <div className="map-discard-zone-inner">
            {RESOURCES.filter((r) => (draft[r] ?? 0) > 0).length === 0 ? (
              <p className="map-discard-zone-hint">Tap your hand below to choose cards to discard.</p>
            ) : (
              <div className="map-discard-picked">
                {RESOURCES.map((r) => {
                  const n = draft[r] ?? 0;
                  if (n <= 0) return null;
                  return (
                    <button
                      key={r}
                      type="button"
                      className={`map-discard-tile map-discard-tile--${r}`}
                      onClick={() => removeOne(r)}
                      title={`Remove one ${r} from discard`}
                    >
                      <ResourceGlyph resource={r} size={34} strokeWidth={2} />
                      <span className="map-discard-badge">{n}</span>
                    </button>
                  );
                })}
              </div>
            )}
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
              <Check size={22} strokeWidth={2.5} />
            </button>
          </div>
        </section>

        <section className="map-discard-hand" aria-label="Your hand">
          <div className="map-discard-hand-row">
            {RESOURCES.map((r) => {
              const n = remaining[r] ?? 0;
              if (n <= 0) return null;
              return (
                <button
                  key={r}
                  type="button"
                  className={`map-discard-tile map-discard-tile--${r} map-discard-tile--hand`}
                  onClick={() => addOne(r)}
                  disabled={!canAdd}
                  title={canAdd ? `Discard ${r}` : "Enough cards selected"}
                >
                  <ResourceGlyph resource={r} size={34} strokeWidth={2} />
                  <span className="map-discard-badge">{n}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
