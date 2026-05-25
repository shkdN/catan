import { useCallback, useEffect, useId } from "react";
import {
  MAP_MAX_PLAYERS,
  MAP_VARIANTS,
  MAP_VARIANT_LABELS,
  type MapVariant,
} from "@catan/shared";
import { MapPreviewThumb } from "./MapPreviewThumb";

export type MapPickerDialogProps = {
  open: boolean;
  onClose: () => void;
  currentMap: MapVariant;
  onPick: (m: MapVariant) => void;
};

/**
 * Visual map picker: replaces the old dropdown so the host sees each map's
 * shape before picking. Tiles are buttons — click commits the choice and
 * closes the dialog. The Israel tile gets a hint badge for its bigger player
 * cap so the host doesn't need to read separate help text to discover the
 * difference between maps.
 */
export function MapPickerDialog({
  open,
  onClose,
  currentMap,
  onPick,
}: MapPickerDialogProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const onChoose = useCallback(
    (m: MapVariant) => {
      onPick(m);
      onClose();
    },
    [onClose, onPick],
  );

  if (!open) return null;

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="dialog-card map-picker-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h3 id={titleId} className="dialog-title">
          Choose a map
        </h3>
        <p className="map-picker-hint">
          Click a board to use it for this match.
        </p>
        <div className="map-picker-grid" role="group" aria-label="Map options">
          {MAP_VARIANTS.map((m) => {
            const isCurrent = currentMap === m;
            return (
              <button
                key={m}
                type="button"
                className={`map-picker-tile${isCurrent ? " map-picker-tile--current" : ""}`}
                onClick={() => onChoose(m)}
                aria-pressed={isCurrent}
                title={`${MAP_VARIANT_LABELS[m]} — up to ${MAP_MAX_PLAYERS[m]} players`}
              >
                <span className="map-picker-tile-preview">
                  <MapPreviewThumb mapVariant={m} />
                </span>
                <span className="map-picker-tile-info">
                  <span className="map-picker-tile-name">
                    {MAP_VARIANT_LABELS[m]}
                  </span>
                  <span className="map-picker-tile-players">
                    Up to {MAP_MAX_PLAYERS[m]} players
                  </span>
                </span>
                {isCurrent ? (
                  <span className="map-picker-tile-current-badge" aria-hidden>
                    Selected
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn-ghost btn-compact" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
