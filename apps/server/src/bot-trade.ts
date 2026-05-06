import { canPay, totalVp } from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { GameCommand, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { BotConfig } from "./bot-config.js";
import { buildBotContext, type BotContext } from "./bot-context.js";
import { botConfigFor } from "./bot-config.js";
import {
  resourceValues,
  valueOfBundle,
  type ResourceValues,
} from "./bot-resource-value.js";

function canPayBundle(
  have: Record<Resource, number>,
  want: Partial<Record<Resource, number>>,
): boolean {
  for (const r of RESOURCES) {
    if ((want[r] ?? 0) > (have[r] ?? 0)) return false;
  }
  return true;
}

export function alreadyResponded(game: GameState, pi: number): boolean {
  const o = game.tradeOffer;
  if (!o || o.kind !== "broadcast") return false;
  return (o.accepted ?? []).includes(pi) || (o.rejected ?? []).includes(pi);
}

export function needsTradeResponse(game: GameState, pi: number): boolean {
  if (game.phase !== "MAIN") return false;
  const o = game.tradeOffer;
  if (!o) return false;
  if (o.from === pi) return false;
  if (o.kind === "direct") return o.to === pi;
  return !alreadyResponded(game, pi);
}

/**
 * Estimate how many of the offered "want" resources are within one buy
 * of letting the offerer win. Used to refuse trades that hand them a victory.
 */
function tradeWouldFinishOffender(
  game: GameState,
  offererIndex: number,
  give: Partial<Record<Resource, number>>,
  want: Partial<Record<Resource, number>>,
): boolean {
  const offererTotal = totalVp(game, offererIndex);
  const remaining = game.victoryPointsToWin - offererTotal;
  if (remaining > 1) return false;
  /** Simulate post-trade hand. */
  const after: Record<Resource, number> = {
    ...game.resources[offererIndex]!,
  };
  for (const r of RESOURCES) {
    after[r] = (after[r] ?? 0) - (give[r] ?? 0) + (want[r] ?? 0);
  }
  /** A city or a settlement after trade = +1 VP = win. */
  if (
    after.ore >= 3 &&
    after.wheat >= 2 &&
    (game.citiesBuilt[offererIndex] ?? 0) < 4
  ) {
    return true;
  }
  if (
    after.wood >= 1 &&
    after.brick >= 1 &&
    after.sheep >= 1 &&
    after.wheat >= 1 &&
    (game.settlementsBuilt[offererIndex] ?? 0) < 5
  ) {
    return true;
  }
  return false;
}

export function chooseBotTradeResponse(
  game: GameState,
  pi: number,
  config?: BotConfig,
): GameCommand | null {
  if (!needsTradeResponse(game, pi)) return null;
  const cfg = config ?? botConfigFor("hard");
  const ctx = buildBotContext(game, pi, cfg);

  const o = game.tradeOffer!;
  const give = o.want as Record<Resource, number>;
  const have = game.resources[pi]!;
  if (!canPayBundle(have, give)) return { type: "REJECT_TRADE" };

  const values = resourceValues(game, pi, ctx);
  const gain = valueOfBundle(o.give, values);
  const cost = valueOfBundle(o.want, values);

  /** Hard bots refuse to fund the offerer's winning move. */
  if (cfg.denyLeaderTrades) {
    if (tradeWouldFinishOffender(game, o.from, o.give, o.want)) {
      return { type: "REJECT_TRADE" };
    }
    /** Also refuse to give resources to the visible-VP leader unless we're equally close. */
    if (
      ctx.leader === o.from &&
      ctx.leader !== pi &&
      ctx.visibleVp[o.from]! >= ctx.visibleVp[pi]! + 1 &&
      gain - cost < cfg.acceptTradeEdge + 0.4
    ) {
      return { type: "REJECT_TRADE" };
    }

    /**
     * Archetype-aware refusal: if the trade would hand the offerer a resource
     * they specifically need for their inferred strategy (city / road / army),
     * require a meaningfully better gain to accept. Mild gap → reject.
     */
    const opp = ctx.opponents[o.from];
    if (opp && opp.goalResources.size > 0) {
      let feedingGoal = false;
      for (const r of RESOURCES) {
        if ((o.want[r] ?? 0) > 0 && opp.goalResources.has(r)) {
          feedingGoal = true;
          break;
        }
      }
      if (feedingGoal && gain - cost < cfg.acceptTradeEdge + 0.5) {
        return { type: "REJECT_TRADE" };
      }
    }
  }

  if (gain >= cost + cfg.acceptTradeEdge) return { type: "ACCEPT_TRADE" };
  return { type: "REJECT_TRADE" };
}

function pickBiggestNeed(
  have: Record<Resource, number>,
  values: ResourceValues,
): { r: Resource; v: number } | null {
  let best: { r: Resource; v: number } | null = null;
  for (const r of RESOURCES) {
    if ((have[r] ?? 0) >= 2) continue;
    if (values[r] <= 0.6) continue;
    if (!best || values[r] > best.v) best = { r, v: values[r] };
  }
  return best;
}

function pickBiggestSurplus(
  have: Record<Resource, number>,
  values: ResourceValues,
  exclude: Resource,
): { r: Resource; count: number; v: number } | null {
  let best: { r: Resource; count: number; v: number } | null = null;
  for (const r of RESOURCES) {
    if (r === exclude) continue;
    const count = have[r] ?? 0;
    if (count < 3) continue;
    if (values[r] > 0.85) continue;
    if (!best || count > best.count) best = { r, count, v: values[r] };
  }
  return best;
}

/**
 * Pick a likely trade partner to direct-target instead of broadcasting.
 * MUST have the requested resource on hand — the engine rejects direct offers
 * to a partner who can't pay the want bundle.
 */
function pickDirectTarget(
  game: GameState,
  pi: number,
  ctx: BotContext,
  wantR: Resource,
  wantAmount: number,
): number | null {
  let best: { p: number; score: number } | null = null;
  for (let p = 0; p < game.playerCount; p++) {
    if (p === pi) continue;
    /** Engine requires the partner can actually pay the want bundle. */
    if ((game.resources[p]?.[wantR] ?? 0) < wantAmount) continue;
    /** Skip the leader — we don't want to fund them. */
    if (ctx.leader === p && ctx.leader !== pi) continue;
    const inc = ctx.income[p]?.[wantR] ?? 0;
    const hand = ctx.hands[p] ?? 0;
    if (hand === 0) continue;
    const score = inc * 6 + Math.min(hand, 8) * 0.05 + 0.3;
    if (!best || score > best.score) best = { p, score };
  }
  return best ? best.p : null;
}

export function chooseBotTradeOffer(
  game: GameState,
  pi: number,
  config?: BotConfig,
): GameCommand | null {
  if (game.phase !== "MAIN") return null;
  if (game.tradeOffer) return null;
  const cfg = config ?? botConfigFor("hard");
  const ctx = buildBotContext(game, pi, cfg);
  const have = game.resources[pi]!;
  const values = resourceValues(game, pi, ctx);
  const need = pickBiggestNeed(have, values);
  if (!need) return null;
  const surplus = pickBiggestSurplus(have, values, need.r);
  if (!surplus) return null;
  if (need.v < surplus.v + cfg.offerTradeEdge) return null;

  /**
   * When the surplus is truly excessive (≥6 of one resource) and the value
   * gap is large (≥1.4), float a 2-for-1 to make the offer more enticing —
   * helps unstick bots sitting on huge wood/sheep piles late game.
   */
  const valueGap = need.v - surplus.v;
  const offerTwoForOne = surplus.count >= 6 && valueGap >= 1.4;
  const giveAmount = offerTwoForOne ? 2 : 1;
  const give: Partial<Record<Resource, number>> = { [surplus.r]: giveAmount };
  const want: Partial<Record<Resource, number>> = { [need.r]: 1 };

  /** When we have a clear non-leader partner who likely produces what we want, prefer a direct offer. */
  const directTarget = pickDirectTarget(game, pi, ctx, need.r, 1);
  if (directTarget != null) {
    return { type: "OFFER_TRADE", to: directTarget, give, want };
  }
  return { type: "OFFER_BROADCAST_TRADE", give, want };
}

export function resolveOwnTrade(
  game: GameState,
  pi: number,
  playerCount: number,
  isBot: readonly boolean[],
  forceResolve: boolean,
  config?: BotConfig,
): GameCommand | null {
  const o = game.tradeOffer;
  if (!o || o.from !== pi) return null;
  const cfg = config ?? botConfigFor("hard");
  if (o.kind === "direct") {
    if (forceResolve) return { type: "CANCEL_TRADE" };
    return null;
  }
  const accepted = o.accepted ?? [];
  const rejected = o.rejected ?? [];
  if (accepted.length > 0) {
    const ctx = buildBotContext(game, pi, cfg);
    let best = accepted[0]!;
    let bestScore = -Infinity;
    for (const p of accepted) {
      let score = 0;
      /** Avoid handing the leader more resources. */
      if (cfg.preferNonLeaderTradePartner && ctx.leader === p) score -= 1;
      /** Slightly prefer humans (they're noisier sources of value than bots). */
      score += isBot[p] ? 0 : 0.05;
      /** Bot-bot trades fine, but don't help an opponent close to winning. */
      if (totalVp(game, p) >= game.victoryPointsToWin - 1) score -= 5;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (bestScore <= -4) {
      /** All accepters are too dangerous to trade with. */
      if (forceResolve) return { type: "CANCEL_TRADE" };
      return null;
    }
    return { type: "COMPLETE_TRADE_WITH", partner: best };
  }
  const others: number[] = [];
  for (let p = 0; p < playerCount; p++) if (p !== pi) others.push(p);
  const allResponded = others.every((p) => rejected.includes(p));
  if (allResponded || forceResolve) return { type: "CANCEL_TRADE" };
  return null;
}
