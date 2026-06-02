import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type TooltipProps = {
  /** Bubble body — plain text or rich markup (e.g. a title + description). */
  content: ReactNode;
  /** The element that triggers the tooltip on hover / focus. */
  children: ReactNode;
  /** Preferred side; flips automatically when it would leave the viewport. */
  placement?: "top" | "bottom";
  /** Extra class names merged onto the trigger wrapper. */
  className?: string;
};

const GAP = 8; // px between trigger and bubble, and from the viewport edge.

/**
 * Lightweight, reusable tooltip. The trigger wraps `children` and stays inline;
 * the bubble is rendered through a portal on `document.body` with `position:
 * fixed`, so it is never clipped by a scrolling sidebar or `overflow: hidden`
 * ancestor. Shown on hover and on keyboard focus, dismissed on blur or Escape.
 */
export function Tooltip({ content, children, placement = "top", className }: TooltipProps) {
  const id = useId();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);

  const reposition = useCallback(() => {
    const trigger = triggerRef.current;
    const bubble = bubbleRef.current;
    if (!trigger || !bubble) return;
    const t = trigger.getBoundingClientRect();
    const b = bubble.getBoundingClientRect();

    // Center horizontally on the trigger, then clamp inside the viewport.
    const left = Math.max(
      GAP,
      Math.min(t.left + t.width / 2 - b.width / 2, window.innerWidth - b.width - GAP),
    );

    const above = t.top - b.height - GAP;
    const below = t.bottom + GAP;
    let top = placement === "top" ? above : below;
    // Flip to the other side if the preferred one overflows.
    if (placement === "top" && above < GAP) top = below;
    else if (placement === "bottom" && below + b.height > window.innerHeight - GAP) top = above;

    setCoords({ left, top });
  }, [placement]);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    // Keep the bubble pinned to the trigger while scrolling / resizing.
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open, reposition]);

  const show = useCallback(() => setOpen(true), []);
  const hide = useCallback(() => {
    setOpen(false);
    setCoords(null);
  }, []);

  return (
    <span
      ref={triggerRef}
      className={`tooltip-trigger${className ? ` ${className}` : ""}`}
      tabIndex={0}
      aria-describedby={open ? id : undefined}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(e) => {
        if (e.key === "Escape") hide();
      }}
    >
      {children}
      {open
        ? createPortal(
            <div
              ref={bubbleRef}
              id={id}
              role="tooltip"
              className="tooltip-bubble"
              style={{
                left: coords?.left ?? 0,
                top: coords?.top ?? 0,
                // Hidden until measured so it never flashes at the wrong spot.
                visibility: coords ? "visible" : "hidden",
              }}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
