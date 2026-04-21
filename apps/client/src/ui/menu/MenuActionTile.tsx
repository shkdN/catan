import type { ReactNode } from "react";

type Props = {
  eyebrow: string;
  title: string;
  description: string;
  icon?: ReactNode;
  illustration?: string;
  onClick: () => void;
  accent?: "primary" | "secondary";
};

export function MenuActionTile({
  eyebrow,
  title,
  description,
  icon,
  illustration,
  onClick,
  accent = "secondary",
}: Props) {
  const cls = `menu-action-tile menu-action-tile--${accent}`;
  return (
    <button type="button" className={cls} onClick={onClick}>
      <div
        className="menu-action-tile-art"
        style={illustration ? { backgroundImage: `url(${illustration})` } : undefined}
        aria-hidden
      >
        {icon ? <div className="menu-action-tile-icon">{icon}</div> : null}
      </div>
      <div className="menu-action-tile-body">
        <span className="menu-action-tile-eyebrow">{eyebrow}</span>
        <span className="menu-action-tile-title engraved-ink">{title}</span>
        <span className="menu-action-tile-desc">{description}</span>
      </div>
    </button>
  );
}
