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

/**
 * PUCT exploration constant. Standard AlphaZero uses 1.0–2.5; we sit in the
 * middle. With evaluator output normalized to ~[-1, +1] and prior as a softmax
 * probability, this balances mean exploitation against prior-biased exploration.
 */
const C_PUCT = 1.5;

/** Softmax temperature for converting heuristic scores into a prior distribution. */
const PRIOR_TEMP = 4.0;

/** Convert raw heuristic scores to a probability distribution via softmax. */
function priorSoftmax(scores: number[], temp: number): number[] {
  if (scores.length === 0) return [];
  let max = -Infinity;
  for (const s of scores) if (s > max) max = s;
  const t = Math.max(0.1, temp);
  const exp = scores.map((s) => Math.exp((s - max) / t));
  let sum = 0;
  for (const e of exp) sum += e;
  if (sum === 0) return scores.map(() => 1 / scores.length);
  return exp.map((e) => e / sum);
}

/**
 * One PUCT-search node — child of an implicit root that represents the live
 * decision point. We pre-apply the candidate command before scoring, so each
 * node's `state` is already one ply ahead.
 */
type PuctNode = {
  cmd: GameCommand;
  state: GameState;
  prior: number;
  visits: number;
  totalScore: number;
};

function selectPuctChild(nodes: PuctNode[], parentVisits: number): PuctNode {
  let best = nodes[0]!;
  let bestScore = -Infinity;
  const sqrtParent = Math.sqrt(Math.max(1, parentVisits));
  for (const n of nodes) {
    const mean = n.visits === 0 ? 0 : n.totalScore / n.visits;
    const u = (C_PUCT * n.prior * sqrtParent) / (1 + n.visits);
    const score = mean + u;
    if (score > bestScore) {
      bestScore = score;
      best = n;
    }
  }
  return best;
}

function pickMostVisited(nodes: PuctNode[]): PuctNode {
  let best = nodes[0]!;
  for (const n of nodes) {
    /** Prefer most visits; break ties by mean rollout score. */
    if (n.visits > best.visits) {
      best = n;
    } else if (n.visits === best.visits && n.visits > 0) {
      const meanN = n.totalScore / n.visits;
      const meanB = best.totalScore / best.visits;
      if (meanN > meanB) best = n;
    }
  }
  return best;
}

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

/**
 * Build the PUCT tree of candidate children pre-applied from `game`. Returns
 * null if no candidate is legal (in which case the caller falls back to the
 * heuristic).
 */
function buildPuctNodes(
  game: GameState,
  selfIndex: number,
  candidates: Candidate[],
): PuctNode[] {
  const nodes: PuctNode[] = [];
  const rawScores: number[] = [];
  for (const c of candidates) {
    const r = applyCommand(game, selfIndex, c.cmd);
    if (!r.ok) continue;
    rawScores.push(c.heuristicScore);
    nodes.push({
      cmd: c.cmd,
      state: r.value.state,
      prior: 0,
      visits: 0,
      totalScore: 0,
    });
  }
  const probs = priorSoftmax(rawScores, PRIOR_TEMP);
  for (let i = 0; i < nodes.length; i++) nodes[i]!.prior = probs[i]!;
  return nodes;
}

/**
 * PUCT main loop: select the most-promising node by mean + prior-weighted
 * exploration, simulate one rollout, backpropagate. Loop until budget exhausts.
 */
function runPuctSearch(
  nodes: PuctNode[],
  selfIndex: number,
  mctsCtx: MctsContext,
): void {
  let totalVisits = 0;
  while (totalVisits < mctsCtx.rolloutBudget) {
    if (aborted(mctsCtx)) break;
    const node = selectPuctChild(nodes, totalVisits);
    const score = runRollout(node.state, selfIndex, mctsCtx.rolloutDepth, mctsCtx);
    node.visits += 1;
    node.totalScore += score;
    totalVisits += 1;
  }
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

  const nodes = buildPuctNodes(game, selfIndex, candidates);
  if (nodes.length === 0) return null;

  runPuctSearch(nodes, selfIndex, mctsCtx);

  /** No rollouts completed (deadline hit immediately) → fall back to highest prior. */
  const totalVisits = nodes.reduce((acc, n) => acc + n.visits, 0);
  if (totalVisits === 0) {
    let bestPriorIdx = 0;
    for (let i = 1; i < nodes.length; i++) {
      if (nodes[i]!.prior > nodes[bestPriorIdx]!.prior) bestPriorIdx = i;
    }
    return nodes[bestPriorIdx]!.cmd;
  }

  return pickMostVisited(nodes).cmd;
}

/**
 * For setup, narrow the legal vertices to the top-K by heuristic score then
 * run PUCT search across them. Each rollout drives the rest of setup (R2
 * placements for opponents, then MAIN for everyone) via the heuristic, then
 * the leaf evaluator scores the truncated state.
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

  const values = resourceValues(game, selfIndex, ctx);
  const scored = legal.map((v) => ({
    v,
    score: scoreSettlementVertex(game, v, selfIndex, values, ctx),
  }));
  scored.sort((a, b) => b.score - a.score);
  const candidates = scored.slice(0, topK);
  if (candidates.length === 0) return null;

  /** Pre-apply each candidate (settlement + paired heuristic road) to get a search node. */
  type SetupNode = PuctNode & { vertexId: number };
  const setupNodes: SetupNode[] = [];
  const rawScores: number[] = [];
  for (const c of candidates) {
    const placed = applyCommand(game, selfIndex, {
      type: "PLACE_SETUP_SETTLEMENT",
      vertexId: c.v,
    });
    if (!placed.ok) continue;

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

    rawScores.push(c.score);
    setupNodes.push({
      cmd: { type: "PLACE_SETUP_SETTLEMENT", vertexId: c.v },
      state: stateAfter,
      prior: 0,
      visits: 0,
      totalScore: 0,
      vertexId: c.v,
    });
  }

  if (setupNodes.length === 0) return null;
  const probs = priorSoftmax(rawScores, PRIOR_TEMP);
  for (let i = 0; i < setupNodes.length; i++) setupNodes[i]!.prior = probs[i]!;

  runPuctSearch(setupNodes, selfIndex, mctsCtx);

  const totalVisits = setupNodes.reduce((acc, n) => acc + n.visits, 0);
  if (totalVisits === 0) {
    /** Deadline hit before any rollout — fall back to highest prior. */
    let bestPriorIdx = 0;
    for (let i = 1; i < setupNodes.length; i++) {
      if (setupNodes[i]!.prior > setupNodes[bestPriorIdx]!.prior) bestPriorIdx = i;
    }
    return setupNodes[bestPriorIdx]!.vertexId;
  }

  return (pickMostVisited(setupNodes) as SetupNode).vertexId;
}
