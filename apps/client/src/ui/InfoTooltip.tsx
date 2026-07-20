import { Fragment, useEffect, useId, useState } from "react";
import { Info } from "lucide-react";
import { useMobileView } from "../hooks/useMobileView";
import type { HelpLine } from "./gameModeHelp";

type InfoTooltipProps = {
  lines: HelpLine[];
  label?: string;
};

export function InfoTooltip({ lines, label = "More information" }: InfoTooltipProps) {
  const bubbleId = useId();
  const mobile = useMobileView();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!mobile) setOpen(false);
  }, [mobile]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest(".info-tip")) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <span className={`info-tip${open ? " info-tip--open" : ""}`}>
      <button
        type="button"
        className="info-tip-trigger"
        aria-label={label}
        aria-describedby={bubbleId}
        aria-expanded={mobile ? open : undefined}
        onClick={(e) => {
          e.preventDefault();
          if (mobile) setOpen((v) => !v);
        }}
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
