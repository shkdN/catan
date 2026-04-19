import type { GameState } from "@catan/engine";
import type { Resource } from "@catan/shared";

export type ResourceBag = Record<Resource, number>;

export type BankTradeResolution = {
  give: Resource;
  giveAmount: number;
  take: Resource;
  takeAmount: number;
  rate: 2 | 3 | 4;
};

export type TradePartnerOption = {
  value: number;
  label: string;
};

export type TradePopoverProps = {
  game: GameState;
  playerIndex: number;
  myRes: ResourceBag;
  tradeGive: ResourceBag;
  tradeWant: ResourceBag;
  partner: number;
  partnerOptions: ReadonlyArray<TradePartnerOption>;
  canUse: boolean;
  bankResolution: BankTradeResolution | null;
  onPartnerChange: (p: number) => void;
  onDecrementGive: (r: Resource) => void;
  onIncrementWant: (r: Resource) => void;
  onDecrementWant: (r: Resource) => void;
  onPropose: () => void;
  onBankTrade: () => void;
  onClose: () => void;
};

export type ResolveBankTradeArgs = {
  game: GameState;
  playerIndex: number;
  give: ResourceBag;
  want: ResourceBag;
};
