import { ArrowDown, ArrowUp } from "lucide-react";
import { playerHarborPrivileges, teammateOf } from "@catan/engine";
import { RESOURCES } from "@catan/shared";
import type { Resource } from "@catan/shared";
import { useMemo } from "react";
import { ResourceStack } from "../ResourceStack";
import { Select } from "../Select";
import type { BankTradeResolution, TradePopoverProps } from "./types";
import { PlayerTradeDocks } from "./PlayerTradeDocks";

function bagTotal(bag: Record<Resource, number>): number {
  return RESOURCES.reduce((s, r) => s + (bag[r] ?? 0), 0);
}

function bankButtonLabel(b: BankTradeResolution): string {
  return `Bank ${b.giveAmount}:${b.totalTake}`;
}

type PileRowProps = {
  bag: Record<Resource, number>;
  variant: "give" | "receive";
  emptyHint: string;
  onClickItem: ((r: Resource) => void) | null;
  disabled: boolean;
};

function PileRow({ bag, variant, emptyHint, onClickItem, disabled }: PileRowProps) {
  const items = RESOURCES.filter((r) => (bag[r] ?? 0) > 0);
  const aria = variant === "give" ? "Cards you give" : "Cards you want to receive";
  return (
    <div className="trade-pop-row" aria-label={aria}>
      <span
        className={`trade-pop-row-arrow${variant === "give" ? " trade-pop-row-arrow--receive" : " trade-pop-row-arrow--give"}`}
        aria-hidden
        title={aria}
      >
        {variant === "give" ? (
          <ArrowUp size={22} strokeWidth={2.6} />
        ) : (
          <ArrowDown size={22} strokeWidth={2.6} />
        )}
      </span>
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
    game,
    playerIndex,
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

  const ownedDocks = useMemo(() => {
    const h = playerHarborPrivileges(game.graph, game.settlements, game.cities, playerIndex);
    const twoForOne = RESOURCES.filter((r) => h.twoForOne.has(r));
    return { twoForOne, threeForOne: h.threeForOne };
  }, [game, playerIndex]);

  const giveTotal = bagTotal(tradeGive);
  const wantTotal = bagTotal(tradeWant);
  const hasOffer = giveTotal > 0 && wantTotal > 0;

  const teammateIdx = teammateOf(game, playerIndex);
  const partnerIsTeammate = teammateIdx !== null && partner === teammateIdx;
  const teammateQuotaUsed = partnerIsTeammate && game.teammateTradeUsedThisTurn;
  const teammateMustBeOneForOne = partnerIsTeammate && (giveTotal !== 1 || wantTotal !== 1);
  const teammateBlocked = teammateQuotaUsed || teammateMustBeOneForOne;
  const teammateWantCapHit = partnerIsTeammate && wantTotal >= 1;

  const canPropose = canUse && hasOffer && !teammateBlocked;
  const canBank = canUse && bankResolution !== null;

  const proposeLabel = partner === -1 ? "Offer to players" : "Propose trade";
  const proposeTitle = !canUse
    ? "Only during your turn in the main phase"
    : teammateQuotaUsed
      ? "You've already traded with your teammate this turn"
      : teammateMustBeOneForOne
        ? "Teammate trades must be exactly 1 resource for 1 resource"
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

      {partnerIsTeammate ? (
        <p
          className={`trade-pop-team-banner${teammateQuotaUsed ? " trade-pop-team-banner--used" : ""}`}
        >
          {teammateQuotaUsed
            ? "Teammate trade already used this turn."
            : "Teammate trade: 1 resource for 1 resource only."}
        </p>
      ) : null}

      <div className="trade-pop-bank-row">
        <div className="trade-pop-want-adders" aria-label="Add resource to receive">
          {RESOURCES.map((r) => {
            const wantAddDisabled =
              !canUse || teammateQuotaUsed || (teammateWantCapHit && (tradeWant[r] ?? 0) < 1);
            return (
              <button
                key={r}
                type="button"
                className="trade-pop-want-add"
                onClick={() => onIncrementWant(r)}
                disabled={wantAddDisabled}
                title={
                  !canUse
                    ? "Only during your turn in the main phase"
                    : teammateQuotaUsed
                      ? "Teammate trade already used this turn"
                      : teammateWantCapHit
                        ? "Teammate trades are limited to 1 resource"
                        : `Add 1 ${r} to receive`
                }
                aria-label={`Add 1 ${r} to receive`}
              >
                <ResourceStack resource={r} count={1} size="sm" showBadge={false} />
              </button>
            );
          })}
        </div>
        <PlayerTradeDocks twoForOne={ownedDocks.twoForOne} threeForOne={ownedDocks.threeForOne} />
      </div>

      <PileRow
        bag={tradeWant}
        variant="receive"
        emptyHint="Pick what you want above"
        onClickItem={onDecrementWant}
        disabled={!canUse}
      />

      <PileRow
        bag={tradeGive}
        variant="give"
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
                ? `Trade with the bank at ${bankResolution.giveAmount}:${bankResolution.totalTake}`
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
