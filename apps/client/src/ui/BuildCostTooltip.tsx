import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import { Cloud, Mountain, ToyBrick, Trees, Wheat } from "lucide-react";
import type { ReactNode } from "react";

const iconFor: Record<Resource, typeof Trees> = {
  wood: Trees,
  brick: ToyBrick,
  sheep: Cloud,
  wheat: Wheat,
  ore: Mountain,
};

function expandCost(cost: Record<Resource, number>): Resource[] {
  const list: Resource[] = [];
  for (const r of RESOURCES) {
    const n = cost[r] ?? 0;
    for (let i = 0; i < n; i++) list.push(r);
  }
  return list;
}

type Props = {
  cost: Record<Resource, number>;
  hand: Record<Resource, number>;
  children: ReactNode;
  /** Action name shown above the cost strip (e.g. “Road”). */
  label: string;
  /** Rule / status text shown under the cost strip (custom tooltip body). */
  hint?: string;
};

/** Colonist-style hover panel: horizontal resource “cards” + caret; dim slots you cannot cover from hand. */
export function BuildCostTooltip({ cost, hand, children, label, hint }: Props) {
  const seq = expandCost(cost);
  const rem: Record<Resource, number> = { ...hand };
  const slots = seq.map((r) => {
    const ok = (rem[r] ?? 0) > 0;
    if (ok) rem[r] = (rem[r] ?? 0) - 1;
    return { r, ok };
  });

  return (
    <span className="build-cost-tip-wrap">
      {children}
      <span className="build-cost-tip" role="tooltip">
        <span className="build-cost-tip-panel">
          <span className="build-cost-tip-label">{label}</span>
          {slots.length > 0 ? (
            <span className="build-cost-tip-cards">
              {slots.map((s, i) => {
                const Ic = iconFor[s.r];
                return (
                  <span
                    key={`${s.r}-${i}`}
                    className={`build-cost-tip-card build-cost-tip-card--${s.r}${s.ok ? "" : " build-cost-tip-card--missing"}`}
                  >
                    <Ic size={20} strokeWidth={2} aria-hidden />
                  </span>
                );
              })}
            </span>
          ) : null}
          {hint ? <span className="build-cost-tip-hint">{hint}</span> : null}
        </span>
        <span className="build-cost-tip-caret" aria-hidden />
      </span>
    </span>
  );
}
