import type { DevCardKind } from "@catan/shared";

export type GroupedDevRow = {
  kind: DevCardKind;
  count: number;
  playableHandIndex: number | null;
  playableBoughtOnTurn: number | null;
  allBoughtThisTurn: boolean;
};
