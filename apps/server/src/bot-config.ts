import type { BotDifficulty } from "@catan/shared";

export type { BotDifficulty } from "@catan/shared";

export type BotConfig = {
  difficulty: BotDifficulty;

  /** Multiplier on raw pip-weight (production) in placement scoring. */
  pipWeight: number;
  /** Bonus per distinct produced resource at a vertex. */
  diversityWeight: number;
  /** Reward for ore+wheat coverage (city anchor). */
  cityKitWeight: number;
  /** Reward for wood+brick coverage (road anchor). */
  roadKitWeight: number;
  /** Reward for landing on a useful port. */
  portWeight: number;
  /** Reward for empty expansion lanes around the vertex. */
  expansionWeight: number;
  /** Penalty for opponent settlements adjacent to the vertex. */
  threatWeight: number;
  /** Penalty for being on a coast (only 1–2 hexes touching). */
  coastPenalty: number;
  /** Bonus for a 6/8 (red) hex in the vertex's hexes. */
  redNumberBonus: number;
  /** Reward for settling or building toward shrouded fog-of-war hexes (exploration). */
  explorationWeight: number;

  /** Smart robber: target leader / largest hand / deny longest road. */
  useSmartRobber: boolean;
  /** Bonus weighting for placing the robber on the leader. */
  blockLeaderWeight: number;
  /** Hard bots steal from richest opponent of the candidates. */
  pickRichestVictim: boolean;

  /** Multi-step build planning that maximizes VP gain this turn. */
  useBuildLookahead: boolean;
  /** Will the bot deny the leader by refusing trades they could exploit? */
  denyLeaderTrades: boolean;

  /** Trade evaluator edges (how much advantage required to accept/offer). */
  acceptTradeEdge: number;
  offerTradeEdge: number;
  /** When true, the bot prefers offers to non-leader humans. */
  preferNonLeaderTradePartner: boolean;

  /** Min total opponent stack of one resource before monopoly is played. */
  monopolyMinGain: number;
  /** Year-of-plenty: only when picks immediately enable a buy. */
  yopRequireImmediateBuy: boolean;
  /** Knight chase: play knight to overtake army leader. */
  chaseLargestArmy: boolean;
  /** Road building: only when it gains longest road or unlocks a top settlement. */
  smartRoadBuilding: boolean;

  /** Smart discard: keep wheat+ore when a city is on the build plan. */
  useSmartDiscard: boolean;

  /** When true, hard-bot MAIN/SETUP picks delegate to bot-mcts.ts instead of pure heuristic. */
  useRollouts: boolean;
  /** Total rollouts to attempt per MAIN-phase decision (split across candidates). */
  rolloutBudget: number;
  /** Max ply depth inside a single rollout before truncation + leaf evaluator. */
  rolloutDepth: number;
  /** Wall-clock budget per MAIN decision in ms. MCTS aborts and returns null when exceeded. */
  rolloutBudgetMs: number;
  /** Top-K setup vertex candidates by heuristic to evaluate via rollouts. */
  setupCandidateK: number;
  /** Rollouts per setup vertex candidate. */
  setupRollouts: number;
  /** Wall-clock budget per setup decision in ms. */
  setupBudgetMs: number;

  /** Tiny noise added to ties so easy bots are less robotic. */
  tieBreakerNoise: number;
};

/**
 * AI bots fall back to hard-bot heuristics whenever the LLM call fails or
 * returns an unusable command. Sharing the hard config keeps fallback play
 * strong without duplicating tuning numbers.
 */
const HARD_CONFIG: BotConfig = {
  difficulty: "hard",
  pipWeight: 1.0,
  diversityWeight: 1.55,
  cityKitWeight: 1.5,
  roadKitWeight: 0.95,
  portWeight: 1.25,
  expansionWeight: 1.15,
  threatWeight: 1.05,
  coastPenalty: 0.75,
  redNumberBonus: 0.75,
  explorationWeight: 1.1,

  useSmartRobber: true,
  blockLeaderWeight: 1.75,
  pickRichestVictim: true,

  useBuildLookahead: true,
  denyLeaderTrades: true,

  acceptTradeEdge: 0.3,
  offerTradeEdge: 0.45,
  preferNonLeaderTradePartner: true,

  monopolyMinGain: 4,
  yopRequireImmediateBuy: true,
  chaseLargestArmy: true,
  smartRoadBuilding: true,

  useSmartDiscard: true,

  useRollouts: true,
  rolloutBudget: 24,
  rolloutDepth: 14,
  rolloutBudgetMs: 700,
  setupCandidateK: 5,
  setupRollouts: 8,
  setupBudgetMs: 1500,

  tieBreakerNoise: 0.04,
};

export const BOT_CONFIG: Record<BotDifficulty, BotConfig> = {
  easy: {
    difficulty: "easy",
    pipWeight: 1.0,
    diversityWeight: 0.7,
    cityKitWeight: 0.4,
    roadKitWeight: 0.3,
    portWeight: 0.4,
    expansionWeight: 0.5,
    threatWeight: 0.6,
    coastPenalty: 0.3,
    redNumberBonus: 0.4,
    explorationWeight: 0.55,

    useSmartRobber: false,
    blockLeaderWeight: 0.4,
    pickRichestVictim: false,

    useBuildLookahead: false,
    denyLeaderTrades: false,

    acceptTradeEdge: -0.05,
    offerTradeEdge: 0.35,
    preferNonLeaderTradePartner: false,

    monopolyMinGain: 4,
    yopRequireImmediateBuy: false,
    chaseLargestArmy: false,
    smartRoadBuilding: false,

    useSmartDiscard: false,

    useRollouts: false,
    rolloutBudget: 0,
    rolloutDepth: 0,
    rolloutBudgetMs: 0,
    setupCandidateK: 0,
    setupRollouts: 0,
    setupBudgetMs: 0,

    tieBreakerNoise: 0.18,
  },
  hard: HARD_CONFIG,
  ai: { ...HARD_CONFIG, difficulty: "ai" },
  conversational: { ...HARD_CONFIG, difficulty: "conversational" },
};

export function botConfigFor(difficulty?: BotDifficulty | null): BotConfig {
  return BOT_CONFIG[difficulty ?? "hard"];
}
