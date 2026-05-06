# Bot AI Roadmap

This document captures the bot AI's current state, the realistic ceiling without machine learning, and what each next-tier upgrade would require. Use it to scope future bot work.

## Current state (post `bot-heuristic-upgrade` branch)

Three difficulty tiers wired through `apps/server/src/bot-config.ts`:

| Tier | Behavior |
|---|---|
| **easy** | Lighter heuristic. `useRollouts: false`, looser trade thresholds, no smart robber, no smart discard, no build lookahead, higher tie-breaker noise (0.18). Designed to feel beatable. |
| **hard** | Strong heuristic + PUCT search (`useRollouts: true`). R1↔R2 setup complementarity, road-spam gate, knight aggression, opponent-archetype-aware trade refusal, endgame mode, longest-road break bonus. |
| **ai** | Inherits hard. The LLM path (`bot-ai.ts`, OpenAI-v1 chat completions) runs first; on failure or absence falls back to the hard heuristic + search. |

### Search layer

- **Algorithm:** PUCT (AlphaZero-style: `Q + C_puct · prior · sqrt(N_parent) / (1 + N_child)`).
- **Prior:** softmax of heuristic candidate scores, temperature 4.
- **Evaluator:** terminal ±1.0; pre-terminal blends VP delta, income, hand value, longest-road residual, normalized to ~[-1, +1].
- **Rollout policy:** the existing heuristic (`chooseBotCommand`) called with `suppressRollouts: true` (recursion guard) and `suppressTradeOffers: true` (no rollout trade-offer spam).
- **Branch points:** MAIN-phase action selection; SETUP settlement vertex selection. SETUP road defaults to heuristic (`pickBestRoadEdge`).
- **Budgets (hard):** ~24 rollouts at depth 14 in 700 ms for MAIN; ~40 rollouts in 1500 ms for SETUP. Per-decision compute hides inside the existing 1.2 s+ drain delays.

### Estimated playing strength

| Bracket | vs current heuristic | vs human pro |
|---|---|---|
| **Today (post-PUCT)** | ~60–65% (MCTS wins) | ~25–35% |
| Strong amateur stack (rows 1–4 below) | +25–35% over today | ~35–45% |
| With learned value function | +10–15% on top | ~55–65% |
| Full AlphaZero-style RL | +15–20% on top | ~75–80% |

These are educated estimates calibrated against published Catan AI results (Catanatron's heuristic baseline ~50% vs random; their RL agent ~75% vs strong humans).

## Next-tier upgrades (no ML required)

Each row is independently shippable. ROI ordered by gain-per-effort.

### 1. Larger MCTS budget (trivial)
- Bump `rolloutBudget` and `rolloutBudgetMs` so PUCT gets 50–100 simulations per MAIN decision instead of ~14.
- Cost: config change + benchmarking. Drain delays still hide it on hard cmds (settle/city = 1750 ms post-delay) but END_TURN's 1350 ms gets tight.
- Estimated gain: +3–5%.
- **Caveat:** with `structuredClone`-per-`applyCommand`, ~50 ms/rollout is the practical floor without a faster cloning path.

### 2. UCB-tree expansion beyond the root (medium)
- Currently we expand the root once into all candidate children, then flat-rollout each. A real MCTS tree would expand promising children further, reducing variance.
- Cost: rewrite `bot-mcts.ts` with a node-allocation scheme; ~150–200 LOC.
- Estimated gain: +5–8%.
- **Caveat:** only worth doing once budget #1 is in place. Tree depth needs samples to be meaningful.

### 3. Joint R1+R2 setup search (medium)
- Today R1 MCTS rolls out R2 via the heuristic. A joint search over (R1, R2) pairs would catch cases where the heuristic's R2 doesn't actually complement the R1 we picked. With K=4 R1 × K=3 R2 pairs × 6 rollouts each = 72 rollouts, ~3.5 s. Setup placements get a 1750 ms post-delay each, so this fits in two consecutive placements without user-visible lag.
- Estimated gain: +3–5%.

### 4. Smarter trade negotiation (medium)
- Multi-resource bundles (e.g. "give 1 wood + 1 sheep, take 1 ore").
- Counter-offers when the partner declines (track recent rejections per turn).
- Use opponent-resource visibility (already in `BotContext.opponents`) to fish for trades that fund our archetype, not theirs.
- Cost: ~200 LOC and trade-offer rate-limiting.
- Estimated gain: +3–5%.

### 5. Robber targeting via archetype (small)
- `chooseRobberHex` already prefers ore/wheat slightly. Promote to: pick the hex that produces the leader's *goal resource* (from `OpponentInsight.goalResources`).
- Cost: ~30 LOC.
- Estimated gain: +1–2%.

### 6. Pre-roll dev card via search (small)
- Currently `chooseBotPreRollDev` only plays knight defensively or against juicy steal targets. Could MCTS-pick whether to play knight pre-roll vs. roll first. Limited upside since the heuristic already covers the obvious cases.
- Estimated gain: +1–2%.

### 7. State-cloning hot path (medium / risky)
- `applyCommand` calls `structuredClone(state)` on every step (~1 ms). For 100+ rollouts × 14 plies = 1400 clones per decision = 1.4 s purely on cloning. Hand-writing a domain-specific clone for `GameState` could drop this to ~0.1 ms — 10× speedup.
- Cost: tricky — need to clone Maps + arrays without missing any field, with a regression-test suite to verify equivalence with `structuredClone`. ~300 LOC.
- Estimated gain: enables 2–3× larger MCTS budget → +5–8% via row 1.
- **Risk:** subtle bugs (forgetting to clone a Map ref) could cause MCTS to corrupt the live state. Lock with a property-based test.

## Tier-change upgrades (require ML / training infrastructure)

Heuristics + search alone plateau around "strong amateur, occasionally beats pros." To consistently beat pros we need a learned policy or value function.

### 8. Learned value function (large)
- Replace `evaluateState` (a hand-written linear blend of features) with a small neural net trained on labeled positions. Input: feature vector ~50 floats (own/opponent VP, pip distribution, hand sizes, port privileges, dev-card counts). Output: scalar position value in [-1, +1].
- Training: 50–100k self-play games, label each midgame state with the eventual game outcome from that player's perspective.
- Inference: load weights at server start; ~0.1 ms/state. Faster than the current handwritten evaluator.
- **What's needed:**
  - Self-play harness (extension of `bot-fullgame.test.ts`) that emits (feature_vector, game_outcome) pairs.
  - Offline training pipeline (Python + PyTorch or similar). Can run on a laptop; no GPU strictly required for a small MLP (~10k parameters).
  - Model serialization (ONNX or just a JSON of weights).
  - JS-side inference: ~30 lines of plain TypeScript matrix math (no `tfjs` dep needed for a 50→64→1 MLP).
- Estimated gain: +10–15% over current.
- **Risk:** moderate. The bottleneck is data quality (self-play games need to be diverse enough to generalize) and feature engineering.

### 9. AlphaZero-style policy + value RL (very large)
- Two-headed network: policy head (probability distribution over candidate actions), value head (state value).
- Training: self-play with MCTS using the network's policy as the prior and value as the leaf evaluator. Iteratively retrain on (state, MCTS-policy, eventual_outcome) tuples.
- Inference: identical interface to row 8, just larger network.
- **What's needed:**
  - Action representation that fits a fixed-width policy head (Catan's action space is large — settlements × vertices, roads × edges, dev × types — needs careful encoding, probably ~150 outputs).
  - Multi-week training loop; roughly 1M self-play games for converging Catan agent (Catanatron's published numbers).
  - Significant compute: GPU recommended, but CPU works at ~10× the wall-clock.
- Estimated gain: +15–20% over row 8.
- **Risk:** high. This is a multi-week project. Fail modes include policy collapse (network only ever picks one action), value overfitting (memorizes the data without generalizing), and infrastructural complexity (reproducible training, model versioning, eval harness).

### 10. Opening book (small to medium, complements 8 / 9)
- Catan opening theory has converged on a few archetypes per board layout. A static lookup table for the top ~50 board configurations + the optimal R1 vertex for each side could replace setup MCTS for known boards.
- Cost: depends on whether we curate from human play data (small) or learn from self-play (medium, requires row 8 or 9 first).
- Estimated gain: +2–4%.

## What I'd recommend if pushing further

If the goal is "beat a pro player consistently":

1. **Stack rows 1, 2, 3, 5 first** (~1 week's work, all heuristic + search). Combined gain ~12–18%. Pushes us from "advanced amateur" to "strong amateur — beats pros maybe 40% of the time."
2. **Then row 8** (learned value function). ~2 weeks. The biggest single jump in strength achievable without building a full RL pipeline.
3. **Row 9 only if rows 1–8 aren't enough.** Major project; needs commitment.

If the goal is "make the bot noticeably smarter on hard mode":

- Just rows 1, 5, 4. ~2 days of focused work. Visible improvement, low risk.

## Constraints to keep in mind

- **Live-server compute budget.** Per-turn synchronous work over ~1.5 s starts to add user-visible lag because the drain layer's between-step delays cap around there. If we want bigger MCTS budgets, either widen drain delays or move MCTS into a worker thread (Node's `worker_threads`).
- **`structuredClone` cost.** Every `applyCommand` clones the full `GameState`. For a 4-player late-game state that's a few KB but ~1 ms of CPU. The hot path for any ML upgrade will hit this. Row 7 (custom clone) is the unblocker.
- **No model serving infrastructure exists today.** Whatever we ship needs to inline weights or load them at startup — no separate inference server to call.
- **Game state has hidden information** (dev cards, future dice). No deterministic-search algorithm can be optimal — the ceiling without a learned policy is meaningfully below the human pro ceiling.

## Pointers to existing code

- Search layer: `apps/server/src/bot-mcts.ts` (PUCT, runRollout, candidate enumeration).
- Leaf evaluator: `apps/server/src/bot-evaluator.ts`.
- Heuristic core: `apps/server/src/bot-policy.ts`, `bot-build-plan.ts`, `bot-scoring.ts`, `bot-resource-value.ts`.
- Per-opponent inference: `apps/server/src/bot-context.ts` (`OpponentInsight`, `buildOpponentInsight`).
- Engine purity guarantees: `packages/engine/src/apply-command.ts:22-23` (`structuredClone` on entry).
- Difficulty config: `apps/server/src/bot-config.ts` (`useRollouts`, `rolloutBudget`, `rolloutDepth`, `rolloutBudgetMs`, `setupCandidateK`, `setupRollouts`, `setupBudgetMs`).
- Tests covering MCTS: `apps/server/src/bot-mcts.test.ts`. Heuristic regression canary: `bot-fullgame.test.ts` (pinned with `suppressRollouts: true`).
