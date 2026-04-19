import { RESOURCES } from "@catan/shared";
import type { Resource } from "@catan/shared";
import { ResourceStack } from "../ResourceStack";
import { Select } from "../Select";
import type { BankTradeResolution, TradePopoverProps } from "./types";

function bagTotal(bag: Record<Resource, number>): number {
  return RESOURCES.reduce((s, r) => s + (bag[r] ?? 0), 0);
}

function bankButtonLabel(b: BankTradeResolution): string {
  return `Bank ${b.giveAmount}:${b.takeAmount}`;
}

type PileRowProps = {
  bag: Record<Resource, number>;
  label: string;
  emptyHint: string;
  onClickItem: ((r: Resource) => void) | null;
  disabled: boolean;
};

function PileRow({ bag, label, emptyHint, onClickItem, disabled }: PileRowProps) {
  const items = RESOURCES.filter((r) => (bag[r] ?? 0) > 0);
  return (
    <div className="trade-pop-row">
      <span className="trade-pop-row-label">{label}</span>
      {items.length === 0 ? (
        <span className="trade-pop-row-empty card-muted">{emptyHint}</span>
      ) : (
        <span className="trade-pop-row-pile">
          {items.map((r) => {
            const n = bag[r] ?? 0;
            const clickable = Boolean(onClickItem) && !disabled;
            return (
              <button
                key={r}
                type="button"
                className={`trade-pop-card${clickable ? " trade-pop-card--clickable" : ""}`}
                onClick={() => {
                  if (!clickable) return;
                  onClickItem?.(r);
                }}
                disabled={!clickable}
                title={clickable ? `Remove 1 ${r}` : `${n} ${r}`}
                aria-label={clickable ? `Remove 1 ${r} (${n} selected)` : `${n} ${r}`}
              >
                <ResourceStack resource={r} count={n} size="sm" />
              </button>
            );
          })}
        </span>
      )}
    </div>
  );
}

export function TradePopover(props: TradePopoverProps) {
  const {
    tradeGive,
    tradeWant,
    partner,
    partnerOptions,
    canUse,
    bankResolution,
    onPartnerChange,
    onDecrementGive,
    onIncrementWant,
    onDecrementWant,
    onPropose,
    onBankTrade,
    onClose,
  } = props;

  const giveTotal = bagTotal(tradeGive);
  const wantTotal = bagTotal(tradeWant);
  const hasOffer = giveTotal > 0 && wantTotal > 0;
  const canPropose = canUse && hasOffer;
  const canBank = canUse && bankResolution !== null;

  const proposeLabel = partner === -1 ? "Offer to players" : "Propose trade";
  const proposeTitle = !canUse
    ? "Only during your turn in the main phase"
    : !hasOffer
      ? "Add at least one card to give and one to receive"
      : proposeLabel;

  return (
    <div className="trade-pop" role="dialog" aria-label="Trade">
      <div className="trade-pop-head">
        <span className="trade-pop-title">Trade</span>
        <button
          type="button"
          className="trade-pop-close"
          onClick={onClose}
          aria-label="Close trade"
          title="Cancel trade"
        >
          <span aria-hidden>×</span>
        </button>
      </div>

      <div className="trade-pop-partner">
        <label className="trade-pop-partner-label">Partner</label>
        <Select
          value={partner}
          disabled={!canUse}
          onChange={(e) => onPartnerChange(Number(e.target.value))}
        >
          {partnerOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </div>

      <div className="trade-pop-want-adders" aria-label="Add resource to receive">
        {RESOURCES.map((r) => (
          <button
            key={r}
            type="button"
            className="trade-pop-want-add"
            onClick={() => onIncrementWant(r)}
            disabled={!canUse}
            title={canUse ? `Add 1 ${r} to receive` : "Only during your turn in the main phase"}
            aria-label={`Add 1 ${r} to receive`}
          >
            <ResourceStack resource={r} count={1} size="sm" showBadge={false} />
          </button>
        ))}
      </div>

      <PileRow
        bag={tradeWant}
        label="You receive"
        emptyHint="Pick what you want above"
        onClickItem={onDecrementWant}
        disabled={!canUse}
      />

      <PileRow
        bag={tradeGive}
        label="You give"
        emptyHint="Click cards in your hand to give"
        onClickItem={onDecrementGive}
        disabled={!canUse}
      />

      <div className="trade-pop-actions">
        <button
          type="button"
          className="btn-primary trade-pop-propose"
          onClick={onPropose}
          disabled={!canPropose}
          title={proposeTitle}
        >
          {proposeLabel}
        </button>
        <button
          type="button"
          className="btn-ghost trade-pop-bank"
          onClick={onBankTrade}
          disabled={!canBank}
          title={
            !canUse
              ? "Only during your turn in the main phase"
              : bankResolution
                ? `Trade with the bank at ${bankResolution.giveAmount}:${bankResolution.takeAmount}`
                : "Pick a bank-eligible give/receive combination (2:1 harbor, 3:1 harbor, or 4:1)"
          }
        >
          {bankResolution ? bankButtonLabel(bankResolution) : "Bank"}
        </button>
      </div>

      {!canUse && (
        <p className="card-muted trade-pop-hint">
          Trading is only available on your turn during the main phase.
        </p>
      )}
    </div>
  );
}
