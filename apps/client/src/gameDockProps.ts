import type { Dispatch, SetStateAction } from "react";
import type { GameCommand, PlayerColorIndex, Resource } from "@catan/shared";
import type { GameState } from "@catan/engine";

export type GameDockSharedProps = {
  game: GameState;
  playerIndex: number;
  active: boolean;
  send: (c: GameCommand) => void;
  actionMode: "road" | "settlement" | "city" | null;
  setActionMode: (m: "road" | "settlement" | "city" | null) => void;
  monoPick: Resource;
  setMonoPick: (r: Resource) => void;
  yop: [Resource, Resource];
  setYop: Dispatch<SetStateAction<[Resource, Resource]>>;
  /** -1 means "Everyone" (broadcast trade). */
  tradeTo: number;
  setTradeTo: (n: number) => void;
  tradeGive: Record<Resource, number>;
  setTradeGive: Dispatch<SetStateAction<Record<Resource, number>>>;
  tradeWant: Record<Resource, number>;
  setTradeWant: Dispatch<SetStateAction<Record<Resource, number>>>;
  discardDraft: Record<Resource, number>;
  setDiscardDraft: Dispatch<SetStateAction<Record<Resource, number>>>;
  discardNeed: number | undefined;
  stealTargets: number[];
  playerHandSizes: number[];
  playerNames: string[];
  playerColorIndices?: PlayerColorIndex[];
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
  rollTimerDeadlineMs: number | null;
  rollTimerPausedLeftMs: number | null;
  mainTimerDeadlineMs: number | null;
  mainTimerPausedLeftMs: number | null;
  discardTimerDeadlineMs: number | null;
  discardTimerPausedLeftMs: number | null;
};
