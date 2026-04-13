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
};

export function ResourceStrip({ counts, total }: Props) {
  return (
    <div className="card">
      <h3>Hand</h3>
      <div className="resource-strip">
        {RESOURCES.map((r) => {
          const Icon = iconFor[r];
          return (
            <div key={r} className="resource-chip" title={r}>
              <Icon size={20} strokeWidth={2} aria-hidden />
              <span className="name">{r}</span>
              <span className="count">{counts[r] ?? 0}</span>
            </div>
          );
        })}
      </div>
      <div className="divider" />
      <div className="card-muted" style={{ fontWeight: 600 }}>
        Total cards: {total}
      </div>
    </div>
  );
}
