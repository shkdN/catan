import { useId } from "react";
import { Info } from "lucide-react";

type InfoTooltipProps = {
  /** Explanatory text shown in the tooltip bubble on hover or focus. */
  text: string;
  /** Accessible label for the trigger button. */
  label?: string;
};

/**
 * A small ⓘ trigger that reveals a parchment-themed tooltip on hover or focus.
 * `preventDefault` on the click keeps it inert when placed inside a `<label>`,
 * so it never toggles the control it sits beside.
 */
export function InfoTooltip({ text, label = "More information" }: InfoTooltipProps) {
  const bubbleId = useId();
  return (
    <span className="info-tip">
      <button
        type="button"
        className="info-tip-trigger"
        aria-label={label}
        aria-describedby={bubbleId}
        onClick={(e) => e.preventDefault()}
      >
        <Info size={13} aria-hidden />
      </button>
      <span id={bubbleId} className="info-tip-bubble" role="tooltip">
        {text}
      </span>
    </span>
  );
}
