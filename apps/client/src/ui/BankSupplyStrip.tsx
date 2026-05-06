import { memo } from "react";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import { ResourceGlyph } from "./ResourceGlyph";
import { SPRITES } from "./spriteAssets";

type Props = {
  bank: Record<Resource, number>;
  devDeckRemaining: number;
  bankDelta?: Partial<Record<Resource, number>>;
  devDeckDelta?: number;
};

export const BankSupplyStrip = memo(function BankSupplyStrip({ bank, devDeckRemaining, bankDelta, devDeckDelta = 0 }: Props) {
  return (
    <section className="bank-strip" aria-label="Bank supply">
      <header className="bank-strip-header">Bank</header>
      <div className="bank-strip-row">
        {RESOURCES.map((r) => {
          const n = bank[r] ?? 0;
          const d = bankDelta?.[r] ?? 0;
          const cellFlash =
            d < 0 ? " bank-strip-cell--flash-out" : d > 0 ? " bank-strip-cell--flash-in" : "";
          return (
            <div key={r} className={`bank-strip-cell${cellFlash}`} title={r}>
              <span className="bank-strip-count">{n}</span>
              <ResourceGlyph resource={r} size={18} strokeWidth={2} />
            </div>
          );
        })}
        <div
          className={`bank-strip-cell${devDeckDelta < 0 ? " bank-strip-cell--flash-out" : devDeckDelta > 0 ? " bank-strip-cell--flash-in" : ""}`}
          title="Development cards in deck"
        >
          <span className="bank-strip-count">{devDeckRemaining}</span>
          <img
            className="bank-strip-dev-icon"
            src={SPRITES.developmentCard}
            width={18}
            height={18}
            alt=""
            aria-hidden
          />
        </div>
      </div>
    </section>
  );
});
