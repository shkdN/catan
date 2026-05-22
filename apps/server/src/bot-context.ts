import {
  playerHarborPrivileges,
  totalCards,
  totalVp,
  visibleVp,
} from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { BotConfig } from "./bot-config.js";

export type PortInfo = {
  twoForOne: Set<Resource>;
  threeForOne: boolean;
};

/** Strategy archetype derived from the player's existing production mix. */
export type StrategyArchetype = "city" | "road" | "balanced" | "unknown";

/** Per-opponent inference: their strategy and the resources we should not feed them. */
export type OpponentInsight = {
  archetype: StrategyArchetype;
  /**
   * Resources we should be reluctant to give in trades — feeding their goal.
   * Empty for "unknown" archetypes.
   */
  goalResources: Set<Resource>;
};

export type BotContext = {
  config: BotConfig;
  /** Visible VP per player (settlements + cities + 2 LR + 2 LA). */
  visibleVp: number[];
  /** Total VP for self (includes hidden VP cards). */
  myTotalVp: number;
  /** Player most likely to be leading (visible VP, with longest road / army edge). */
  leader: number | null;
  /** Whether self is the leader (or tied for leader) in visible VP. */
  amLeader: boolean;
  /** Hand size per player (cards). */
  hands: number[];
  /** Estimated income per player per resource: pips/36 per turn. */
  income: Record<Resource, number>[];
  /** Pip-weight totals per player per resource (income * 36 — easier to reason about). */
  pips: Record<Resource, number>[];
  /** Total expected income per player (sum of resource pips/36). */
  totalIncome: number[];
  /** Port privileges per player. */
  ports: PortInfo[];
  /** VP-to-win remaining for self. */
  vpRemaining: number;
  /** Resource scarcity in bank: low = scarce. */
  bankScarcity: Record<Resource, number>;
  /** Shrouded fog-of-war hex ids (empty for base games and fully-revealed boards). */
  fogHexes: ReadonlySet<number>;
  /** Self's strategy archetype based on current production mix. */
  archetype: StrategyArchetype;
  /** Per-player opponent inference (length = playerCount; self entry is informational). */
  opponents: OpponentInsight[];
  /** True when the active phase is one of SETUP_*. */
  inSetup: boolean;
  /** True when we are placing the second setup settlement. */
  inSetupR2: boolean;
  /** True when fewer than ~8 main-phase turns have elapsed (early game). */
  earlyGame: boolean;
  /** True when we are within 2 VP of winning (late game). */
  endGame: boolean;
};

function emptyResources(): Record<Resource, number> {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

function pipChance(n: number | null | undefined): number {
  if (n == null) return 0;
  switch (n) {
    case 2:
    case 12:
      return 1 / 36;
    case 3:
    case 11:
      return 2 / 36;
    case 4:
    case 10:
      return 3 / 36;
    case 5:
    case 9:
      return 4 / 36;
    case 6:
    case 8:
      return 5 / 36;
    default:
      return 0;
  }
}

function computeIncome(g: GameState): Record<Resource, number>[] {
  const out: Record<Resource, number>[] = Array.from(
    { length: g.playerCount },
    () => emptyResources(),
  );
  for (let h = 0; h < g.graph.hexCount; h++) {
    const t = g.terrain[h];
    if (t === "desert") continue;
    if (h === g.robberHex) continue;
    const r = t as Resource;
    const p = pipChance(g.number[h] ?? null);
    if (p === 0) continue;
    for (const v of g.graph.hexVertices[h] ?? []) {
      const cp = g.cities.get(v);
      if (cp !== undefined) {
        out[cp]![r] += 2 * p;
        continue;
      }
      const sp = g.settlements.get(v);
      if (sp !== undefined) out[sp]![r] += p;
    }
  }
  return out;
}

function computeLeader(g: GameState, vis: number[]): number | null {
  let max = -1;
  let leader = -1;
  for (let p = 0; p < g.playerCount; p++) {
    if (vis[p]! > max) {
      max = vis[p]!;
      leader = p;
    }
  }
  return max >= 3 ? leader : null;
}

function computeArchetype(pips: Record<Resource, number>): StrategyArchetype {
  const total = pips.wood + pips.brick + pips.sheep + pips.wheat + pips.ore;
  if (total < 1.5) return "unknown";
  const cityShare = (pips.ore + pips.wheat) / total;
  const roadShare = (pips.wood + pips.brick) / total;
  if (cityShare >= 0.55 && pips.ore >= 1.5) return "city";
  if (roadShare >= 0.55 && pips.wood >= 1.5) return "road";
  return "balanced";
}

/**
 * Infer per-opponent strategy + the resources we should not feed them.
 *
 * Uses the production mix as the primary signal; lifts to "city" or "road"
 * earlier than self-archetype because we want to deny trades aggressively
 * (false positives are cheap — we just refuse a marginal trade).
 */
function buildOpponentInsight(
  g: GameState,
  pips: Record<Resource, number>,
  pi: number,
): OpponentInsight {
  const archetype = computeArchetype(pips);
  const goalResources = new Set<Resource>();
  if (archetype === "city") {
    goalResources.add("ore");
    goalResources.add("wheat");
  } else if (archetype === "road") {
    goalResources.add("wood");
    goalResources.add("brick");
  }
  /** Late-game knight chase signal: many played knights → they want sheep/wheat/ore. */
  const playedKnights = g.playedKnights[pi] ?? 0;
  if (playedKnights >= 2) {
    goalResources.add("sheep");
    goalResources.add("wheat");
    goalResources.add("ore");
  }
  /** If they hold longest road or are 1-2 away, more wood/brick is dangerous. */
  const myRoads = g.roadsBuilt[pi] ?? 0;
  if (g.longestRoadPlayer === pi || myRoads >= 4) {
    goalResources.add("wood");
    goalResources.add("brick");
  }
  return { archetype, goalResources };
}

function isSetupPhase(phase: GameState["phase"]): boolean {
  return (
    phase === "SETUP_R1_SETTLEMENT" ||
    phase === "SETUP_R1_ROAD" ||
    phase === "SETUP_R2_SETTLEMENT" ||
    phase === "SETUP_R2_ROAD"
  );
}

function isSetupR2(phase: GameState["phase"]): boolean {
  return phase === "SETUP_R2_SETTLEMENT" || phase === "SETUP_R2_ROAD";
}

export function buildBotContext(
  g: GameState,
  selfIndex: number,
  config: BotConfig,
): BotContext {
  const vis = Array.from({ length: g.playerCount }, (_, p) => visibleVp(g, p));
  const leader = computeLeader(g, vis);
  const myTotal = totalVp(g, selfIndex);
  const hands = Array.from(
    { length: g.playerCount },
    (_, p) => totalCards(g.resources[p]!),
  );
  const income = computeIncome(g);
  const pips: Record<Resource, number>[] = income.map((r) => {
    const out: Record<Resource, number> = emptyResources();
    for (const k of RESOURCES) out[k] = r[k] * 36;
    return out;
  });
  const totalIncome = income.map((r) =>
    RESOURCES.reduce((a, k) => a + r[k], 0),
  );
  const ports = Array.from({ length: g.playerCount }, (_, p) =>
    playerHarborPrivileges(g.graph, g.settlements, g.cities, p),
  );
  const bankScarcity: Record<Resource, number> = emptyResources();
  for (const r of RESOURCES) {
    bankScarcity[r] = Math.max(0, 1 - (g.bank[r] ?? 0) / 19);
  }
  /** Shrouded hexes from the fog mask (undefined/empty for base games). */
  const fogHexes = new Set<number>(g.fogHexes ?? []);
  const archetype = computeArchetype(pips[selfIndex]!);
  const opponents: OpponentInsight[] = Array.from(
    { length: g.playerCount },
    (_, p) => buildOpponentInsight(g, pips[p]!, p),
  );
  const inSetup = isSetupPhase(g.phase);
  const inSetupR2 = isSetupR2(g.phase);
  const earlyGame = g.turnNumber <= 8;
  const vpRemaining = Math.max(0, g.victoryPointsToWin - myTotal);
  const endGame = vpRemaining <= 2;
  return {
    config,
    visibleVp: vis,
    myTotalVp: myTotal,
    leader,
    amLeader: leader === selfIndex,
    hands,
    income,
    pips,
    totalIncome,
    ports,
    vpRemaining,
    bankScarcity,
    fogHexes,
    archetype,
    opponents,
    inSetup,
    inSetupR2,
    earlyGame,
    endGame,
  };
}
