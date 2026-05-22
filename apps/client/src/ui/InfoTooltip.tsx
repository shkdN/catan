import { Fragment, useId } from "react";
import { Info } from "lucide-react";
import type { HelpLine } from "./gameModeHelp";

type InfoTooltipProps = {
  /** Help lines shown in the tooltip bubble; each renders on its own row. */
  lines: HelpLine[];
  /** Accessible label for the trigger button. */
  label?: string;
};

/**
 * A small ⓘ trigger that reveals a parchment-themed tooltip on hover or focus.
 * `preventDefault` on the click keeps it inert when placed inside a `<label>`,
 * so it never toggles the control it sits beside.
 */
export function InfoTooltip({ lines, label = "More information" }: InfoTooltipProps) {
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
        {lines.map((line, i) => (
          <span key={i} className="info-tip-line">
            {line.label ? (
              <Fragment>
                <strong className="info-tip-line-label">{line.label}</strong>
                {" — "}
              </Fragment>
            ) : null}
            {line.text}
          </span>
        ))}
      </span>
    </span>
  );
}
