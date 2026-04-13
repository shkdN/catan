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
  /** Resource amounts to show (only >0 rendered). */
  bundle: Partial<Record<Resource, number>>;
  /** Smaller chips for inline use. */
  compact?: boolean;
  className?: string;
};

/** Colonist-style horizontal pile: icon + count per resource. */
export function ResourcePile({ bundle, compact, className }: Props) {
  const items = RESOURCES.filter((r) => (bundle[r] ?? 0) > 0);
  if (items.length === 0) {
    return <span className="resource-pile-empty card-muted">—</span>;
  }
  const iconSize = compact ? 16 : 20;
  return (
    <span className={`resource-pile${compact ? " resource-pile--compact" : ""}${className ? ` ${className}` : ""}`}>
      {items.map((r) => {
        const Icon = iconFor[r];
        const n = bundle[r] ?? 0;
        return (
          <span key={r} className="resource-pile-item" title={`${n} ${r}`}>
            <Icon size={iconSize} strokeWidth={2} aria-hidden />
            <span className="resource-pile-n">×{n}</span>
          </span>
        );
      })}
    </span>
  );
}
