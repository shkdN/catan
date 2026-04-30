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
  /** Total expected income per player (sum of resource pips/36). */
  totalIncome: number[];
  /** Port privileges per player. */
  ports: PortInfo[];
  /** VP-to-win remaining for self. */
  vpRemaining: number;
  /** Resource scarcity in bank: low = scarce. */
  bankScarcity: Record<Resource, number>;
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
  return {
    config,
    visibleVp: vis,
    myTotalVp: myTotal,
    leader,
    amLeader: leader === selfIndex,
    hands,
    income,
    totalIncome,
    ports,
    vpRemaining: Math.max(0, g.victoryPointsToWin - myTotal),
    bankScarcity,
  };
}
