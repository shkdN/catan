import { useEffect, useId, type ReactNode } from "react";

type Props = {
  open: boolean;
  title: string;
  eyebrow?: string;
  onClose: () => void;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
};

export function MenuDialog({ open, title, eyebrow, onClose, size = "md", children }: Props) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="menu-dialog-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`menu-dialog menu-dialog--${size} surface-parchment frame-bronze`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button
          type="button"
          className="menu-dialog-close"
          onClick={onClose}
          aria-label="Close"
        >
          <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden>
            <path
              d="M4 4 L16 16 M16 4 L4 16"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <div className="menu-dialog-header">
          {eyebrow ? <span className="menu-dialog-eyebrow">{eyebrow}</span> : null}
          <h2 id={titleId} className="menu-dialog-title engraved-ink">
            {title}
          </h2>
        </div>
        <div className="menu-dialog-body">{children}</div>
      </div>
    </div>
  );
}
