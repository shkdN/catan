/**
 * Bounded flat Monte-Carlo search layer for hard/ai bots.
 *
 * Three entry points:
 *   - `mctsPickMainAction` — picks among build / maritime / END_TURN candidates
 *     for a MAIN-phase decision.
 *   - `mctsPickSetupVertex` — picks the best setup-settlement vertex from the
 *     top-K legal candidates.
 *   - `runRollout` — internal, exported for tests; drives the heuristic policy
 *     forward from a state for up to `depth` plies and returns the leaf
 *     evaluation.
 *
 * The rollout policy is the existing heuristic in `chooseBotCommand`, called
 * with `suppressRollouts: true` so it can never re-enter MCTS, and
 * `suppressTradeOffers: true` so rollouts don't pile up stale broadcast offers.
 *
 * `applyCommand` clones the input internally (`structuredClone`), so we never
 * mutate the caller's state. Each rollout therefore has its own RNG path
 * automatically — different rollouts of the same starting state see different
 * dice and steal sequences, which is exactly the variance MCTS averages over.
 */

import { applyCommand, legalRoadEdges } from "@catan/engine";
import type { GameCommand, GameState } from "@catan/engine";
import type { BotConfig } from "./bot-config.js";
import { botConfigFor } from "./bot-config.js";
import type { BotContext } from "./bot-context.js";
import { generateBuildOptions } from "./bot-build-plan.js";
import { evaluateState } from "./bot-evaluator.js";
import { resourceValues } from "./bot-resource-value.js";
import {
  chooseBotCommand,
  chooseBotDiscard,
  topMaritimeTrades,
} from "./bot-policy.js";
import { scoreRoadTowardExpansion, scoreSettlementVertex } from "./bot-scoring.js";
import { resolveOwnTrade } from "./bot-trade.js";

export type MctsContext = {
  /** Wall-clock deadline (Date.now() ms) for the entire decision. */
  deadlineMs: number;
  /** Optional cancellation signal. */
  signal?: AbortSignal;
  /** Total rollouts to spend across all candidates. */
  rolloutBudget: number;
  /** Max plies inside a single rollout before truncation + leaf evaluator. */
  rolloutDepth: number;
  /** Always true inside MCTS — prevents recursion and trade-offer spam. */
  readonly suppressRollouts: true;
  readonly suppressTradeOffers: true;
};

export function mctsContextForMain(cfg: BotConfig, signal?: AbortSignal): MctsContext {
  return {
    deadlineMs: Date.now() + Math.max(0, cfg.rolloutBudgetMs),
    signal,
    rolloutBudget: Math.max(0, cfg.rolloutBudget),
    rolloutDepth: Math.max(0, cfg.rolloutDepth),
    suppressRollouts: true,
    suppressTradeOffers: true,
  };
}

export function mctsContextForSetup(cfg: BotConfig, signal?: AbortSignal): MctsContext {
  return {
    deadlineMs: Date.now() + Math.max(0, cfg.setupBudgetMs),
    signal,
    rolloutBudget: Math.max(0, cfg.setupCandidateK * cfg.setupRollouts),
    rolloutDepth: Math.max(0, cfg.rolloutDepth),
    suppressRollouts: true,
    suppressTradeOffers: true,
  };
}

/** Heuristic prior weight blended into MCTS mean — stabilizes tiny per-candidate samples. */
const PRIOR_WEIGHT = 0.25;

function aborted(mctsCtx: MctsContext): boolean {
  if (mctsCtx.signal?.aborted) return true;
  return Date.now() >= mctsCtx.deadlineMs;
}

/**
 * Drive the heuristic forward from `state` for up to `depth` plies, returning
 * the leaf evaluation. ROLLOUT-only: never opens new trade offers, never
 * re-enters MCTS.
 */
export function runRollout(
  state: GameState,
  selfIndex: number,
  depth: number,
  mctsCtx: MctsContext,
): number {
  let s = state;
  const rolloutCfg = botConfigFor("hard");
  for (let ply = 0; ply < depth; ply++) {
    if (s.phase === "ENDED") break;
    if (aborted(mctsCtx)) break;

    let actor: number;
    let cmd: GameCommand | null;

    if (s.phase === "DISCARD") {
      const it = s.discardRequired.keys().next();
      if (it.done) break;
      actor = it.value as number;
      const need = s.discardRequired.get(actor);
      if (need == null) break;
      const cards = chooseBotDiscard(s, actor, need, rolloutCfg);
      cmd = { type: "DISCARD", cards };
    } else {
      actor = s.activePlayer;
      const o = s.tradeOffer;
      if (s.phase === "MAIN" && o && o.from === actor) {
        /** Active player owns an open offer — force resolution so rollouts don't deadlock. */
        cmd = resolveOwnTrade(
          s,
          actor,
          s.playerCount,
          new Array(s.playerCount).fill(true) as boolean[],
          true,
          rolloutCfg,
        );
      } else {
        cmd = chooseBotCommand(s, actor, {
          playerCount: s.playerCount,
          isBot: new Array(s.playerCount).fill(true) as boolean[],
          forceResolveOwnTrade: true,
          alreadyOfferedThisTurn: true,
          difficulty: "hard",
          suppressRollouts: true,
          suppressTradeOffers: true,
        });
      }
    }

    if (!cmd) break;
    const r = applyCommand(s, actor, cmd);
    if (!r.ok) break;
    s = r.value.state;
  }
  return evaluateState(s, selfIndex);
}

type Candidate = {
  cmd: GameCommand;
  /** Heuristic score used as a Bayesian prior to stabilize rollout means. */
  heuristicScore: number;
};

function enumerateMainCandidates(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
): Candidate[] {
  const out: Candidate[] = [];
  const hand = game.resources[selfIndex]!;

  /** Build options — top-2 per kind for variety. */
  for (const opt of generateBuildOptions(game, selfIndex, hand, ctx, 2)) {
    out.push({ cmd: opt.cmd, heuristicScore: opt.score });
  }

  /** Maritime trades — top-2 by ranking. */
  for (const m of topMaritimeTrades(game, selfIndex, ctx, 2)) {
    out.push({ cmd: m.cmd, heuristicScore: m.score });
  }

  /** END_TURN always — gives MCTS the option to defer. */
  out.push({ cmd: { type: "END_TURN" }, heuristicScore: 0 });

  /** Sort descending so the highest-prior candidate gets sampled first if budget runs out. */
  out.sort((a, b) => b.heuristicScore - a.heuristicScore);
  return out;
}

export function mctsPickMainAction(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
  mctsCtx: MctsContext,
): GameCommand | null {
  if (mctsCtx.rolloutBudget <= 0 || mctsCtx.rolloutDepth <= 0) return null;
  if (aborted(mctsCtx)) return null;

  const candidates = enumerateMainCandidates(game, selfIndex, ctx);
  if (candidates.length === 0) return null;

  const perCandidate = Math.max(1, Math.floor(mctsCtx.rolloutBudget / candidates.length));

  let best: { cmd: GameCommand; value: number } | null = null;
  let totalRollouts = 0;

  for (const c of candidates) {
    if (aborted(mctsCtx)) break;

    const next = applyCommand(game, selfIndex, c.cmd);
    if (!next.ok) continue;

    let sum = 0;
    let count = 0;
    for (let i = 0; i < perCandidate; i++) {
      if (aborted(mctsCtx)) break;
      if (totalRollouts >= mctsCtx.rolloutBudget) break;
      sum += runRollout(next.value.state, selfIndex, mctsCtx.rolloutDepth, mctsCtx);
      count++;
      totalRollouts++;
    }

    /** Empty samples → prior dominates; full samples → mean dominates. */
    const mean = count > 0 ? sum / count : c.heuristicScore;
    const value = (1 - PRIOR_WEIGHT) * mean + PRIOR_WEIGHT * c.heuristicScore;

    if (!best || value > best.value) {
      best = { cmd: c.cmd, value };
    }
  }

  return best?.cmd ?? null;
}

/**
 * For setup, narrow the legal vertices to the top-K by heuristic score then
 * roll out from each. Each rollout drives the rest of setup (R2 placements
 * for opponents, then MAIN for everyone) using the heuristic, evaluates at
 * depth limit, and returns mean × prior-weighted score.
 */
export function mctsPickSetupVertex(
  game: GameState,
  selfIndex: number,
  ctx: BotContext,
  legal: number[],
  mctsCtx: MctsContext,
): number | null {
  if (legal.length === 0) return null;
  if (mctsCtx.rolloutBudget <= 0 || mctsCtx.rolloutDepth <= 0) return null;
  if (aborted(mctsCtx)) return null;

  const cfg = ctx.config;
  const topK = Math.max(1, cfg.setupCandidateK);
  const perCandidate = Math.max(1, cfg.setupRollouts);

  const values = resourceValues(game, selfIndex, ctx);
  const scored = legal.map((v) => ({
    v,
    score: scoreSettlementVertex(game, v, selfIndex, values, ctx),
  }));
  scored.sort((a, b) => b.score - a.score);
  const candidates = scored.slice(0, topK);
  if (candidates.length === 0) return null;

  let best: { v: number; value: number } | null = null;

  for (const c of candidates) {
    if (aborted(mctsCtx)) break;

    /** Place the settlement. */
    const placed = applyCommand(game, selfIndex, {
      type: "PLACE_SETUP_SETTLEMENT",
      vertexId: c.v,
    });
    if (!placed.ok) continue;

    /** If the engine moved us to SETUP_*_ROAD, pick the best heuristic road and apply it
     *  so the rollout starts after the paired road placement. */
    let stateAfter = placed.value.state;
    if (stateAfter.phase === "SETUP_R1_ROAD" || stateAfter.phase === "SETUP_R2_ROAD") {
      const roadLegal = legalRoadEdges(
        stateAfter.graph,
        selfIndex,
        stateAfter.roads,
        stateAfter.settlements,
        stateAfter.cities,
        c.v,
      );
      if (roadLegal.length > 0) {
        let bestEdge = roadLegal[0]!;
        let bestEdgeScore = -Infinity;
        for (const e of roadLegal) {
          const s = scoreRoadTowardExpansion(stateAfter, e, selfIndex, values, ctx);
          if (s > bestEdgeScore) {
            bestEdgeScore = s;
            bestEdge = e;
          }
        }
        const r = applyCommand(stateAfter, selfIndex, {
          type: "PLACE_SETUP_ROAD",
          edgeId: bestEdge,
        });
        if (r.ok) stateAfter = r.value.state;
      }
    }

    let sum = 0;
    let count = 0;
    for (let i = 0; i < perCandidate; i++) {
      if (aborted(mctsCtx)) break;
      sum += runRollout(stateAfter, selfIndex, mctsCtx.rolloutDepth, mctsCtx);
      count++;
    }

    const mean = count > 0 ? sum / count : c.score;
    const value = (1 - PRIOR_WEIGHT) * mean + PRIOR_WEIGHT * c.score;

    if (!best || value > best.value) {
      best = { v: c.v, value };
    }
  }

  return best?.v ?? null;
}
