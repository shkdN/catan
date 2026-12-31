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
        style={
          illustration
            ? {
                backgroundImage: `url(${illustration}), linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(20,10,4,0.55) 100%), linear-gradient(135deg, rgba(180,130,70,0.18), rgba(30,16,4,0.35)), url(/textures/wood-tile.webp)`,
              }
            : undefined
        }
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
