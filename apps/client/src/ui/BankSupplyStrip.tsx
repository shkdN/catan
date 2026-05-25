import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import { DevCardStack } from "./DevCardStack";
import { ResourceStack } from "./ResourceStack";

type Props = {
  bank: Record<Resource, number>;
  devDeckRemaining: number;
  bankDelta?: Partial<Record<Resource, number>>;
  devDeckDelta?: number;
};

const BANK_STACK_DEPTH = 3;

export function BankSupplyStrip({ bank, devDeckRemaining, bankDelta, devDeckDelta = 0 }: Props) {
  return (
    <section className="bank-strip" aria-label="Bank supply">
      <header className="bank-strip-header">Bank</header>
      <div className="bank-strip-row">
        {RESOURCES.map((r) => {
          const n = bank[r] ?? 0;
          const d = bankDelta?.[r] ?? 0;
          const cellFlash =
            d < 0 ? " bank-strip-cell--flash-out" : d > 0 ? " bank-strip-cell--flash-in" : "";
          const emptyClass = n === 0 ? " bank-strip-cell--empty" : "";
          return (
            <div key={r} className={`bank-strip-cell${cellFlash}${emptyClass}`} title={r}>
              <span className="bank-strip-count">{n}</span>
              <ResourceStack
                resource={r}
                count={n > 0 ? BANK_STACK_DEPTH : 0}
                size="sm"
                showBadge={false}
                orientation="vertical"
              />
            </div>
          );
        })}
        <div
          className={`bank-strip-cell${devDeckDelta < 0 ? " bank-strip-cell--flash-out" : devDeckDelta > 0 ? " bank-strip-cell--flash-in" : ""}`}
          data-fly-anchor="dev-deck"
          title="Development cards in deck"
        >
          <span className="bank-strip-count">{devDeckRemaining}</span>
          <DevCardStack
            count={devDeckRemaining > 0 ? BANK_STACK_DEPTH : 0}
            size="sm"
            showBadge={false}
            orientation="vertical"
          />
        </div>
      </div>
    </section>
  );
}
