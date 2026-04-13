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
  bank: Record<Resource, number>;
};

export function BankSupplyStrip({ bank }: Props) {
  return (
    <section className="bank-strip" aria-label="Bank supply">
      <header className="bank-strip-header">Bank</header>
      <div className="bank-strip-row">
        {RESOURCES.map((r) => {
          const Icon = iconFor[r];
          const n = bank[r] ?? 0;
          return (
            <div key={r} className="bank-strip-cell" title={r}>
              <span className="bank-strip-count">{n}</span>
              <Icon size={18} strokeWidth={2} aria-hidden />
            </div>
          );
        })}
      </div>
    </section>
  );
}
