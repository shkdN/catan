import { canPay } from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { GameCommand, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import {
  resourceValues,
  valueOfBundle,
  type ResourceValues,
} from "./bot-resource-value.js";

const ACCEPT_EDGE = 0.25;
const OFFER_EDGE = 0.5;

function canPayBundle(
  have: Record<Resource, number>,
  want: Partial<Record<Resource, number>>,
): boolean {
  for (const r of RESOURCES) {
    if ((want[r] ?? 0) > (have[r] ?? 0)) return false;
  }
  return true;
}

export function alreadyResponded(
  game: GameState,
  pi: number,
): boolean {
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

export function chooseBotTradeResponse(
  game: GameState,
  pi: number,
): GameCommand | null {
  if (!needsTradeResponse(game, pi)) return null;
  const o = game.tradeOffer!;
  const give = o.want as Record<Resource, number>;
  const have = game.resources[pi]!;
  if (!canPayBundle(have, give)) return { type: "REJECT_TRADE" };

  const values = resourceValues(game, pi);
  const gain = valueOfBundle(o.give, values);
  const cost = valueOfBundle(o.want, values);
  if (gain >= cost + ACCEPT_EDGE) return { type: "ACCEPT_TRADE" };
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
    if (values[r] > 0.8) continue;
    if (!best || count > best.count) best = { r, count, v: values[r] };
  }
  return best;
}

export function chooseBotTradeOffer(
  game: GameState,
  pi: number,
): GameCommand | null {
  if (game.phase !== "MAIN") return null;
  if (game.tradeOffer) return null;
  const have = game.resources[pi]!;
  const values = resourceValues(game, pi);
  const need = pickBiggestNeed(have, values);
  if (!need) return null;
  const surplus = pickBiggestSurplus(have, values, need.r);
  if (!surplus) return null;
  if (need.v < surplus.v + OFFER_EDGE) return null;
  const give: Partial<Record<Resource, number>> = { [surplus.r]: 1 };
  const want: Partial<Record<Resource, number>> = { [need.r]: 1 };
  return { type: "OFFER_BROADCAST_TRADE", give, want };
}

export function resolveOwnTrade(
  game: GameState,
  pi: number,
  playerCount: number,
  isBot: readonly boolean[],
  forceResolve: boolean,
): GameCommand | null {
  const o = game.tradeOffer;
  if (!o || o.from !== pi) return null;
  if (o.kind === "direct") {
    if (forceResolve) return { type: "CANCEL_TRADE" };
    return null;
  }
  const accepted = o.accepted ?? [];
  const rejected = o.rejected ?? [];
  if (accepted.length > 0) {
    const values = resourceValues(game, pi);
    let best = accepted[0]!;
    let bestScore = -Infinity;
    for (const p of accepted) {
      const score = valueOfBundle(o.give, values) + (isBot[p] ? 0 : 0.01);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return { type: "COMPLETE_TRADE_WITH", partner: best };
  }
  const others: number[] = [];
  for (let p = 0; p < playerCount; p++) if (p !== pi) others.push(p);
  const allResponded = others.every((p) => rejected.includes(p));
  if (allResponded || forceResolve) return { type: "CANCEL_TRADE" };
  return null;
}
