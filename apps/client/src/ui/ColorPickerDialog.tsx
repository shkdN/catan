import { useCallback, useEffect, useId } from "react";
import { PLAYER_COLOR_SLOTS, type PlayerColorIndex } from "@catan/shared";
import { PLAYER_ACCENT, PLAYER_COLOR_LABELS } from "../playerColorTheme";
import { isColorSlotDisabled } from "./colorPickerLogic";
import type { ColorPickerDialogProps } from "./colorPickerTypes";

export function ColorPickerDialog({
  open,
  onClose,
  currentColor,
  slotsTakenByOthers,
  onPick,
}: ColorPickerDialogProps) {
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
    (slot: PlayerColorIndex) => {
      if (isColorSlotDisabled(slot, currentColor, slotsTakenByOthers)) return;
      onPick(slot);
      onClose();
    },
    [currentColor, onClose, onPick, slotsTakenByOthers],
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
        className="dialog-card color-picker-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h3 id={titleId} className="dialog-title">
          Choose your color
        </h3>
        <p className="color-picker-hint">Colors already chosen by other players are unavailable.</p>
        <div className="color-picker-grid" role="group" aria-label="Color options">
          {PLAYER_COLOR_SLOTS.map((slot) => {
            const dis = isColorSlotDisabled(slot, currentColor, slotsTakenByOthers);
            const isCurrent = currentColor === slot;
            return (
              <button
                key={slot}
                type="button"
                className={`color-picker-tile${isCurrent ? " color-picker-tile--current" : ""}${
                  dis ? " color-picker-tile--disabled" : ""
                }`}
                disabled={dis}
                onClick={() => onChoose(slot)}
                title={dis ? "Taken" : PLAYER_COLOR_LABELS[slot]}
              >
                <span
                  className="color-picker-tile-swatch"
                  style={{ backgroundColor: PLAYER_ACCENT[slot] }}
                />
                <span className="color-picker-tile-label">{PLAYER_COLOR_LABELS[slot]}</span>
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
