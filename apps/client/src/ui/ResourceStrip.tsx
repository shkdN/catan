import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import { Cloud, Mountain, ToyBrick, Trees, Wheat } from "lucide-react";

const iconFor: Record<Resource, typeof Trees> = {
  wood: Trees,
  brick: ToyBrick,
  sheep: Cloud,
  wheat: Wheat,
  ore: Mountain,
};

type Props = {
  counts: Record<Resource, number>;
  total: number;
  /** Compact horizontal strip for the bottom action bar */
  layout?: "panel" | "bar";
};

export function ResourceStrip({ counts, total, layout = "panel" }: Props) {
  const strip = (
    <div className={`resource-strip${layout === "bar" ? " resource-strip--bar" : ""}`}>
      {RESOURCES.map((r) => {
        const Icon = iconFor[r];
        return (
          <div key={r} className="resource-chip" title={r}>
            <Icon size={layout === "bar" ? 22 : 20} strokeWidth={2} aria-hidden />
            {layout === "panel" ? <span className="name">{r}</span> : null}
            <span className="count">{counts[r] ?? 0}</span>
          </div>
        );
      })}
    </div>
  );

  if (layout === "bar") {
    return (
      <div className="resource-strip-bar-wrap">
        {strip}
        <span className="resource-strip-bar-total" title="Total cards">
          <svg
            className="resource-strip-bar-total-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden
          >
            <rect x="8" y="5" width="11" height="15" rx="2.2" stroke="currentColor" strokeWidth="2" />
            <rect x="5" y="4" width="11" height="15" rx="2.2" stroke="currentColor" strokeWidth="2" opacity="0.85" />
          </svg>
          {total}
        </span>
      </div>
    );
  }

  return (
    <div className="card">
      <h3>Hand</h3>
      {strip}
      <div className="divider" />
      <div className="card-muted" style={{ fontWeight: 600 }}>
        Total cards: {total}
      </div>
    </div>
  );
}
