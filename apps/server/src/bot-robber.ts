import {
  pickAutoRobberHex,
  pickAutoStealVictim,
  playersAdjacentToHex,
  totalCards,
  visibleVp,
} from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { Resource, Terrain } from "@catan/shared";
import type { BotContext } from "./bot-context.js";
import { pipWeight } from "./bot-scoring.js";

function terrainResource(t: Terrain): Resource | null {
  return t === "desert" ? null : (t as Resource);
}

/**
 * Pick a hex to place the robber on.
 * Hard bots evaluate every hex by:
 *   - Pip-weight × number of opponent buildings on it
 *   - Bonus for the leader's settlements
 *   - Bonus when the resource produced is one the leader needs (ore/wheat for cities)
 *   - Penalty for our own production on the hex
 */
export function chooseRobberHex(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
): number | null {
  if (!ctx.config.useSmartRobber) {
    return pickAutoRobberHex(game, selfIndex);
  }

  let bestHex = -1;
  let bestScore = -Infinity;
  const leader = ctx.leader;
  const leaderVp = leader != null ? ctx.visibleVp[leader] ?? 0 : 0;

  for (let h = 0; h < game.graph.hexCount; h++) {
    if (h === game.robberHex) continue;
    const t = game.terrain[h]!;
    const num = game.number[h] ?? null;
    const pw = pipWeight(num);
    const r = terrainResource(t);

    let oppScore = 0;
    let selfScore = 0;
    let touchesLeader = false;
    const oppPlayers = new Set<number>();
    for (const v of game.graph.hexVertices[h] ?? []) {
      const cp = game.cities.get(v);
      const sp = game.settlements.get(v);
      const p = cp ?? sp;
      if (p === undefined) continue;
      const buildingWeight = cp !== undefined ? 2 : 1;
      if (p === selfIndex) {
        selfScore += buildingWeight * pw;
      } else {
        oppPlayers.add(p);
        const vp = ctx.visibleVp[p] ?? 0;
        const vpFactor = 1 + Math.max(0, vp - 2) * 0.45;
        oppScore += buildingWeight * pw * vpFactor;
        if (leader === p) touchesLeader = true;
      }
    }
    if (oppScore <= 0) continue;

    let score = oppScore;
    if (touchesLeader) score *= 1 + ctx.config.blockLeaderWeight;
    /** Resource targeting: blocking ore/wheat hurts city rushers most. */
    if (r === "ore" || r === "wheat") score *= 1.18;
    /** Diversity of victims is good (more options to steal). */
    score += Math.min(oppPlayers.size, 3) * 0.4;
    /** Don't rob when the leader isn't on this hex but we are heavily. */
    score -= selfScore * 1.2;
    /** Slight penalty for desert (no production blocked). */
    if (t === "desert") score *= 0.4;
    /** Endgame: penalize hexes where we're not stopping someone close to winning. */
    if (leaderVp >= game.victoryPointsToWin - 2 && !touchesLeader) score *= 0.6;

    if (score > bestScore) {
      bestScore = score;
      bestHex = h;
    }
  }

  if (bestHex < 0 || bestScore <= 0) {
    return pickAutoRobberHex(game, selfIndex);
  }
  return bestHex;
}

/** Pick the steal victim from the adjacent opponents — leader > richest > most VP > random. */
export function chooseStealVictim(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
): number | null {
  if (!ctx.config.pickRichestVictim) {
    return pickAutoStealVictim(game, selfIndex);
  }
  const hex = game.robberMovedTo ?? game.robberHex;
  const victims = playersAdjacentToHex(
    game.graph,
    hex,
    game.settlements,
    game.cities,
    selfIndex,
  );
  if (victims.length === 0) return null;
  if (victims.length === 1) return victims[0]!;

  let best = victims[0]!;
  let bestScore = -Infinity;
  for (const v of victims) {
    const cards = totalCards(game.resources[v]!);
    if (cards === 0) continue;
    const vp = visibleVp(game, v);
    const leaderBonus = ctx.leader === v ? 3 : 0;
    const score = cards * 1.0 + vp * 0.6 + leaderBonus;
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  /** If everyone has 0 cards, fall back to anyone. */
  if (!Number.isFinite(bestScore)) return victims[0]!;
  return best;
}
