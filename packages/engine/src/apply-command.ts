import type { ActionHint, DevCardKind, GameCommand, Resource, ResourceBundle } from "@catan/shared";
import { RESOURCES, isFogMode } from "@catan/shared";
import { assignNumbers, canMaritime } from "./board-gen.js";
import type { ApplyResult, GameState } from "./game-types.js";
import type { Result } from "./game-types.js";
import {
  canPay,
  COST_CITY,
  COST_DEV,
  COST_ROAD,
  COST_SETTLEMENT,
  legalRoadEdges,
  legalSettlementVertices,
  pay,
  playersAdjacentToHex,
  settlementTouchesHex,
  totalCards,
  totalVp,
} from "./rules-helpers.js";
import { computeLargestArmyHolder, computeLongestRoadHolder } from "./scoring.js";

function cloneState(s: GameState): GameState {
  return structuredClone(s);
}

function bumpDevPlayed(s: GameState, p: number, kind: DevCardKind): void {
  s.devPlayedByKind[p]![kind]++;
}

function rnd(s: GameState): number {
  let a = (s.rngState + 0x6d2b79f5) >>> 0;
  s.rngState = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function recomputeAwards(s: GameState): void {
  const lr = computeLongestRoadHolder(
    s.graph,
    s.playerCount,
    s.roads,
    s.settlements,
    s.cities,
    s.longestRoadPlayer,
  );
  s.longestRoadPlayer = lr.holder;
  const la = computeLargestArmyHolder(s.playedKnights, s.largestArmyPlayer);
  s.largestArmyPlayer = la.holder;
}

function checkWinner(s: GameState, player: number): void {
  if (s.phase === "ENDED") return;
  if (totalVp(s, player) >= s.victoryPointsToWin) {
    s.winner = player;
    s.phase = "ENDED";
  }
}

function playerOrderFromActive(s: GameState): number[] {
  return Array.from({ length: s.playerCount }, (_, k) => (s.activePlayer + k) % s.playerCount);
}

function distributeProduction(
  s: GameState,
  diceSum: number,
): { hex: number; resource: Resource }[] {
  type Payout = { player: number; res: Resource; amount: number };
  const list: Payout[] = [];
  const producingHexes: { hex: number; resource: Resource }[] = [];
  for (let h = 0; h < s.graph.hexCount; h++) {
    if (h === s.robberHex) continue;
    if (s.number[h] !== diceSum) continue;
    const terr = s.terrain[h];
    if (terr === "desert") continue;
    const res = terr as Resource;
    producingHexes.push({ hex: h, resource: res });
    for (let v = 0; v < s.graph.vertexCount; v++) {
      if (!settlementTouchesHex(s.graph, v, h)) continue;
      if (s.settlements.get(v) !== undefined) {
        const p = s.settlements.get(v)!;
        list.push({ player: p, res, amount: 1 });
      } else if (s.cities.get(v) !== undefined) {
        const p = s.cities.get(v)!;
        list.push({ player: p, res, amount: 2 });
      }
    }
  }
  const pri = new Map<number, number>();
  playerOrderFromActive(s).forEach((p, i) => pri.set(p, i));
  list.sort((a, b) => pri.get(a.player)! - pri.get(b.player)! || a.res.localeCompare(b.res));
  for (const { player, res, amount } of list) {
    let left = amount;
    while (left > 0 && s.bank[res] > 0) {
      s.bank[res]--;
      s.resources[player][res]++;
      left--;
    }
  }
  return producingHexes;
}

function beginMainTurn(s: GameState): void {
  s.phase = "PRE_ROLL";
  s.dice = null;
  s.devPlayedThisTurn = false;
  s.devBoughtThisTurn = false;
  s.tradeOffer = null;
}

/**
 * "Crazy numbers": re-shuffle the board's number tokens onto new producing
 * hexes. The token multiset is read from the current board (the non-null
 * values of `s.number`), so it is exactly correct for any map variant. Re-runs
 * the standard shuffle + no-adjacent-6/8 validation via `assignNumbers`,
 * advancing `s.rngState` deterministically through `rnd`. Returns true when the
 * board was re-shuffled; on the rare assign failure the old layout is kept.
 */
function reshuffleNumberTokens(s: GameState): boolean {
  const tokens = s.number.filter((n): n is number => n !== null);
  try {
    s.number = assignNumbers(s.graph, () => rnd(s), s.terrain, tokens);
    return true;
  } catch {
    return false;
  }
}

function afterSetupRoad(s: GameState): void {
  const n = s.playerCount;
  const first = s.firstPlayer;
  const lastR1 = (first + n - 1) % n;
  if (s.phase === "SETUP_R1_ROAD") {
    const p = s.activePlayer;
    if (p !== lastR1) {
      s.activePlayer = (p + 1) % n;
      s.phase = "SETUP_R1_SETTLEMENT";
    } else {
      s.phase = "SETUP_R2_SETTLEMENT";
    }
    return;
  }
  if (s.phase === "SETUP_R2_ROAD") {
    const p = s.activePlayer;
    if (p !== first) {
      s.activePlayer = (p - 1 + n) % n;
      s.phase = "SETUP_R2_SETTLEMENT";
    } else {
      s.turnNumber = 1;
      s.activePlayer = first;
      beginMainTurn(s);
    }
  }
}

function grantSecondSettlementResources(s: GameState, vertex: number, player: number): void {
  for (const h of s.graph.vertexHexes[vertex] ?? []) {
    const t = s.terrain[h];
    if (t === "desert") continue;
    const r = t as Resource;
    if (s.bank[r] > 0) {
      s.bank[r]--;
      s.resources[player][r]++;
    }
  }
}

/**
 * Fog-of-war: reveal the hexes a freshly placed piece touches. In personal-fog
 * games the touched hexes also join the builder's private `playerRevealedHexes`
 * row. Each hex uncovered globally for the first time outside the setup phases
 * pays its builder the pioneer bonus — +1 resource of that hex's terrain (a
 * revealed desert pays nothing). The pioneer race is global in every fog mode:
 * only the first reveal by any player pays, tracked via `revealedHexes`.
 * Returns the discoveries for the action hint; always empty for base-mode
 * games and for setup-phase placements.
 */
function revealOnBuild(
  s: GameState,
  touchedHexes: readonly number[],
  isSetup: boolean,
  player: number,
): { hexId: number; resource: Resource | null }[] {
  if (!isFogMode(s.gameMode)) return [];
  const discoveries: { hexId: number; resource: Resource | null }[] = [];
  const ownRevealed = s.playerRevealedHexes?.[player];
  for (const h of touchedHexes) {
    if (h < 0) continue;
    // Personal fog: the builder always uncovers what their own piece touches,
    // even a hex another player revealed earlier.
    if (ownRevealed && !ownRevealed.includes(h)) ownRevealed.push(h);
    // Global pioneer race: a hex pays its reward only on its first reveal by
    // anyone, so the bonus keys off the shared `revealedHexes` set.
    if (s.revealedHexes.includes(h)) continue;
    s.revealedHexes.push(h);
    if (isSetup) continue;
    const t = s.terrain[h];
    if (t === "desert") {
      discoveries.push({ hexId: h, resource: null });
      continue;
    }
    const r = t as Resource;
    if (s.bank[r] > 0) {
      s.bank[r]--;
      s.resources[player][r]++;
    }
    discoveries.push({ hexId: h, resource: r });
  }
  return discoveries;
}

export function applyCommand(
  state: GameState,
  playerIndex: number,
  cmd: GameCommand,
): Result<ApplyResult> {
  if (state.phase === "ENDED") return { ok: false, error: "Game ended" };
  const s = cloneState(state);
  s.version++;

  const mustBeActive = () => {
    if (s.activePlayer !== playerIndex) return { ok: false as const, error: "NOT_YOUR_TURN" };
    return { ok: true as const };
  };

  if (cmd.type === "PLACE_SETUP_SETTLEMENT") {
    if (s.phase !== "SETUP_R1_SETTLEMENT" && s.phase !== "SETUP_R2_SETTLEMENT")
      return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    const main = false;
    const legal = legalSettlementVertices(
      s.graph,
      s.settlements,
      s.cities,
      s.roads,
      playerIndex,
      main,
    );
    if (!legal.includes(cmd.vertexId)) return { ok: false, error: "Illegal settlement" };
    s.settlements.set(cmd.vertexId, playerIndex);
    s.settlementsBuilt[playerIndex]++;
    s.lastSettlementVertex = cmd.vertexId;
    revealOnBuild(s, s.graph.vertexHexes[cmd.vertexId] ?? [], true, playerIndex);
    if (s.phase === "SETUP_R2_SETTLEMENT") {
      grantSecondSettlementResources(s, cmd.vertexId, playerIndex);
      s.setupSecondSettlement.set(playerIndex, cmd.vertexId);
    }
    s.phase = s.phase === "SETUP_R1_SETTLEMENT" ? "SETUP_R1_ROAD" : "SETUP_R2_ROAD";
    return { ok: true, value: { state: s } };
  }

  if (cmd.type === "PLACE_SETUP_ROAD") {
    if (s.phase !== "SETUP_R1_ROAD" && s.phase !== "SETUP_R2_ROAD")
      return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.lastSettlementVertex === null) return { ok: false, error: "No settlement" };
    const legal = legalRoadEdges(
      s.graph,
      playerIndex,
      s.roads,
      s.settlements,
      s.cities,
      s.lastSettlementVertex,
    );
    if (!legal.includes(cmd.edgeId)) return { ok: false, error: "Illegal road" };
    s.roads.set(cmd.edgeId, playerIndex);
    s.roadsBuilt[playerIndex]++;
    revealOnBuild(s, s.graph.edgeHexes[cmd.edgeId] ?? [], true, playerIndex);
    recomputeAwards(s);
    afterSetupRoad(s);
    return { ok: true, value: { state: s } };
  }

  if (cmd.type === "PLAY_DEV_BEFORE_ROLL") {
    if (s.phase !== "PRE_ROLL") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.devPlayedThisTurn) return { ok: false, error: "Already played dev" };
    const card = s.devHands[playerIndex][cmd.handIndex];
    if (!card || card.kind !== "knight") return { ok: false, error: "Only knight before roll" };
    if (card.boughtOnTurn === s.turnNumber) return { ok: false, error: "Cannot play bought card" };
    s.devHands[playerIndex].splice(cmd.handIndex, 1);
    s.devDiscard.push("knight");
    bumpDevPlayed(s, playerIndex, "knight");
    s.playedKnights[playerIndex]++;
    s.devPlayedThisTurn = true;
    recomputeAwards(s);
    checkWinner(s, playerIndex);
    const targetHex = s.robberHex;
    if (s.winner === null) s.phase = "ROBBER_MOVE";
    return {
      ok: true,
      value: { state: s, lastAction: { kind: "playKnight", player: playerIndex, targetHex } },
    };
  }

  if (cmd.type === "ROLL_DICE") {
    if (s.phase !== "PRE_ROLL") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.phase === "PRE_ROLL" && !s.devPlayedThisTurn) {
      /** allow roll without playing dev */
    }
    const d1 = 1 + Math.floor(rnd(s) * 6);
    const d2 = 1 + Math.floor(rnd(s) * 6);
    s.dice = [d1, d2];
    const sum = d1 + d2;
    s.diceSumCounts[sum]++;
    if (sum === 7) {
      s.discardRequired.clear();
      for (let p = 0; p < s.playerCount; p++) {
        const tc = totalCards(s.resources[p]);
        if (tc > 7) s.discardRequired.set(p, Math.floor(tc / 2));
      }
      if (s.discardRequired.size > 0) s.phase = "DISCARD";
      else s.phase = "ROBBER_MOVE";
      return { ok: true, value: { state: s } };
    }
    const perHex = distributeProduction(s, sum);
    s.phase = "MAIN";
    return {
      ok: true,
      value: { state: s, lastAction: { kind: "production", perHex } },
    };
  }

  if (cmd.type === "DISCARD") {
    if (s.phase !== "DISCARD") return { ok: false, error: "Wrong phase" };
    const need = s.discardRequired.get(playerIndex);
    if (need === undefined) return { ok: false, error: "No discard needed" };
    let tot = 0;
    const cards = cmd.cards;
    for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[]) {
      const c = cards[r] ?? 0;
      if (c < 0 || c > (s.resources[playerIndex][r] ?? 0))
        return { ok: false, error: "Bad discard" };
      tot += c;
    }
    if (tot !== need) return { ok: false, error: "Wrong discard count" };
    const bundle: ResourceBundle = {};
    for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[]) {
      const c = cards[r] ?? 0;
      if (c > 0) bundle[r] = c;
      s.resources[playerIndex][r] -= c;
      s.bank[r] += c;
    }
    s.discardRequired.delete(playerIndex);
    if (s.discardRequired.size === 0) s.phase = "ROBBER_MOVE";
    return {
      ok: true,
      value: {
        state: s,
        lastAction: { kind: "discard", player: playerIndex, count: tot, bundle },
      },
    };
  }

  if (cmd.type === "MOVE_ROBBER") {
    if (s.phase !== "ROBBER_MOVE") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (cmd.hexId === s.robberHex) return { ok: false, error: "Must move robber" };
    if (cmd.hexId < 0 || cmd.hexId >= s.graph.hexCount) return { ok: false, error: "Bad hex" };
    s.robberHex = cmd.hexId;
    s.robberMovedTo = cmd.hexId;
    const victims = playersAdjacentToHex(s.graph, cmd.hexId, s.settlements, s.cities, playerIndex);
    if (victims.length === 0) {
      s.robberMovedTo = null;
      if (s.devPlayedThisTurn && s.dice === null) {
        /** knight before roll */
        s.phase = "PRE_ROLL";
      } else if (s.dice && s.dice[0] + s.dice[1] === 7) {
        s.phase = "MAIN";
      } else {
        s.phase = "MAIN";
      }
      return { ok: true, value: { state: s } };
    } else if (victims.length === 1) {
      const victim = victims[0]!;
      const picked = stealRandom(s, playerIndex, victim);
      s.robberMovedTo = null;
      s.phase = afterRobberMainPhase(s);
      if (picked !== null) {
        return {
          ok: true,
          value: {
            state: s,
            lastAction: {
              kind: "steal",
              thief: playerIndex,
              victim,
              resource: picked,
            },
          },
        };
      }
      return { ok: true, value: { state: s } };
    } else {
      s.phase = "ROBBER_STEAL";
      return { ok: true, value: { state: s } };
    }
  }

  if (cmd.type === "CHOOSE_STEAL_TARGET") {
    if (s.phase !== "ROBBER_STEAL") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    const hex = s.robberMovedTo ?? s.robberHex;
    const victims = playersAdjacentToHex(s.graph, hex, s.settlements, s.cities, playerIndex);
    if (!victims.includes(cmd.victimPlayerIndex)) return { ok: false, error: "Invalid victim" };
    const picked = stealRandom(s, playerIndex, cmd.victimPlayerIndex);
    s.robberMovedTo = null;
    s.phase = afterRobberMainPhase(s);
    if (picked !== null) {
      return {
        ok: true,
        value: {
          state: s,
          lastAction: {
            kind: "steal",
            thief: playerIndex,
            victim: cmd.victimPlayerIndex,
            resource: picked,
          },
        },
      };
    }
    return { ok: true, value: { state: s } };
  }

  function stealRandom(s: GameState, thief: number, victim: number): Resource | null {
    const opts: Resource[] = [];
    for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[]) {
      for (let k = 0; k < (s.resources[victim][r] ?? 0); k++) opts.push(r);
    }
    if (opts.length === 0) return null;
    const pick = opts[Math.floor(rnd(s) * opts.length)]!;
    s.resources[victim][pick]--;
    s.resources[thief][pick]++;
    return pick;
  }

  function afterRobberMainPhase(s: GameState): GameState["phase"] {
    if (s.dice === null) return "PRE_ROLL";
    return "MAIN";
  }

  if (cmd.type === "BUILD_ROAD") {
    if (s.phase !== "MAIN" && s.phase !== "ROAD_BUILDING")
      return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.roadsBuilt[playerIndex] >= 15) return { ok: false, error: "No roads" };
    const setupV = null;
    const legal =
      s.phase === "ROAD_BUILDING"
        ? legalRoadEdges(s.graph, playerIndex, s.roads, s.settlements, s.cities, setupV)
        : legalRoadEdges(s.graph, playerIndex, s.roads, s.settlements, s.cities, setupV);
    if (!legal.includes(cmd.edgeId)) return { ok: false, error: "Illegal road" };
    if (s.phase === "MAIN" && !canPay(s.resources[playerIndex], COST_ROAD))
      return { ok: false, error: "Cannot afford" };
    const wasMain = s.phase === "MAIN";
    if (wasMain) pay(s.resources[playerIndex], COST_ROAD);
    for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[]) {
      if (wasMain) s.bank[r] += COST_ROAD[r] ?? 0;
    }
    s.roads.set(cmd.edgeId, playerIndex);
    s.roadsBuilt[playerIndex]++;
    const roadDiscoveries = revealOnBuild(
      s,
      s.graph.edgeHexes[cmd.edgeId] ?? [],
      false,
      playerIndex,
    );
    recomputeAwards(s);
    if (s.phase === "ROAD_BUILDING") {
      s.roadBuildingRemaining--;
      if (s.roadBuildingRemaining <= 0) s.phase = "MAIN";
    }
    checkWinner(s, playerIndex);
    if (roadDiscoveries.length > 0) {
      return {
        ok: true,
        value: {
          state: s,
          lastAction: { kind: "discovery", player: playerIndex, hexes: roadDiscoveries },
        },
      };
    }
    if (wasMain) {
      const cost: ResourceBundle = {};
      for (const r of RESOURCES) if (COST_ROAD[r]) cost[r] = COST_ROAD[r]!;
      return {
        ok: true,
        value: {
          state: s,
          lastAction: { kind: "buildCost", player: playerIndex, cost },
        },
      };
    }
    return { ok: true, value: { state: s } };
  }

  if (cmd.type === "BUILD_SETTLEMENT") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.settlementsBuilt[playerIndex] >= 5) return { ok: false, error: "No settlements" };
    if (!canPay(s.resources[playerIndex], COST_SETTLEMENT))
      return { ok: false, error: "Cannot afford" };
    const legal = legalSettlementVertices(
      s.graph,
      s.settlements,
      s.cities,
      s.roads,
      playerIndex,
      true,
    );
    if (!legal.includes(cmd.vertexId)) return { ok: false, error: "Illegal settlement" };
    pay(s.resources[playerIndex], COST_SETTLEMENT);
    for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[])
      s.bank[r] += COST_SETTLEMENT[r] ?? 0;
    s.settlements.set(cmd.vertexId, playerIndex);
    s.settlementsBuilt[playerIndex]++;
    const settlementDiscoveries = revealOnBuild(
      s,
      s.graph.vertexHexes[cmd.vertexId] ?? [],
      false,
      playerIndex,
    );
    recomputeAwards(s);
    checkWinner(s, playerIndex);
    if (settlementDiscoveries.length > 0) {
      return {
        ok: true,
        value: {
          state: s,
          lastAction: {
            kind: "discovery",
            player: playerIndex,
            hexes: settlementDiscoveries,
          },
        },
      };
    }
    const settlementCost: ResourceBundle = {};
    for (const r of RESOURCES) if (COST_SETTLEMENT[r]) settlementCost[r] = COST_SETTLEMENT[r]!;
    return {
      ok: true,
      value: {
        state: s,
        lastAction: { kind: "buildCost", player: playerIndex, cost: settlementCost },
      },
    };
  }

  if (cmd.type === "BUILD_CITY") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.citiesBuilt[playerIndex] >= 4) return { ok: false, error: "No cities" };
    if (s.settlements.get(cmd.vertexId) !== playerIndex)
      return { ok: false, error: "No settlement" };
    if (!canPay(s.resources[playerIndex], COST_CITY)) return { ok: false, error: "Cannot afford" };
    pay(s.resources[playerIndex], COST_CITY);
    for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[])
      s.bank[r] += COST_CITY[r] ?? 0;
    s.settlements.delete(cmd.vertexId);
    s.cities.set(cmd.vertexId, playerIndex);
    s.settlementsBuilt[playerIndex]--;
    s.citiesBuilt[playerIndex]++;
    // Fog-of-war: no reveal hook needed — a city only upgrades the player's
    // own settlement, whose vertex hexes were revealed when it was placed.
    recomputeAwards(s);
    checkWinner(s, playerIndex);
    const cityCost: ResourceBundle = {};
    for (const r of RESOURCES) if (COST_CITY[r]) cityCost[r] = COST_CITY[r]!;
    return {
      ok: true,
      value: {
        state: s,
        lastAction: { kind: "buildCost", player: playerIndex, cost: cityCost },
      },
    };
  }

  if (cmd.type === "BUY_DEV_CARD") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.devDeck.length === 0) return { ok: false, error: "Empty deck" };
    if (!canPay(s.resources[playerIndex], COST_DEV)) return { ok: false, error: "Cannot afford" };
    pay(s.resources[playerIndex], COST_DEV);
    for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[])
      s.bank[r] += COST_DEV[r] ?? 0;
    const kind = s.devDeck.shift()!;
    s.devHands[playerIndex].push({
      id: `${s.turnNumber}-${playerIndex}-${s.devHands[playerIndex].length}`,
      kind,
      boughtOnTurn: s.turnNumber,
    });
    s.devBoughtThisTurn = true;
    checkWinner(s, playerIndex);
    return {
      ok: true,
      value: {
        state: s,
        lastAction: { kind: "devBuy", player: playerIndex, devKind: kind },
      },
    };
  }

  if (cmd.type === "PLAY_KNIGHT") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.devPlayedThisTurn) return { ok: false, error: "Already played dev" };
    const card = s.devHands[playerIndex][cmd.handIndex];
    if (!card || card.kind !== "knight") return { ok: false, error: "Not knight" };
    if (card.boughtOnTurn === s.turnNumber) return { ok: false, error: "Cannot play bought card" };
    s.devHands[playerIndex].splice(cmd.handIndex, 1);
    s.devDiscard.push("knight");
    bumpDevPlayed(s, playerIndex, "knight");
    s.playedKnights[playerIndex]++;
    s.devPlayedThisTurn = true;
    recomputeAwards(s);
    checkWinner(s, playerIndex);
    const targetHex = s.robberHex;
    if (s.winner === null) s.phase = "ROBBER_MOVE";
    return {
      ok: true,
      value: { state: s, lastAction: { kind: "playKnight", player: playerIndex, targetHex } },
    };
  }

  if (cmd.type === "PLAY_MONOPOLY") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.devPlayedThisTurn) return { ok: false, error: "Already played dev" };
    const card = s.devHands[playerIndex][cmd.handIndex];
    if (!card || card.kind !== "monopoly") return { ok: false, error: "Bad card" };
    if (card.boughtOnTurn === s.turnNumber) return { ok: false, error: "Cannot play bought card" };
    s.devHands[playerIndex].splice(cmd.handIndex, 1);
    s.devDiscard.push("monopoly");
    bumpDevPlayed(s, playerIndex, "monopoly");
    s.devPlayedThisTurn = true;
    const r = cmd.resource;
    const perPlayerLost: number[] = Array.from({ length: s.playerCount }, () => 0);
    for (let p = 0; p < s.playerCount; p++) {
      if (p === playerIndex) continue;
      const n = s.resources[p][r];
      perPlayerLost[p] = n;
      s.resources[p][r] = 0;
      s.resources[playerIndex][r] += n;
    }
    checkWinner(s, playerIndex);
    return {
      ok: true,
      value: {
        state: s,
        lastAction: {
          kind: "monopoly",
          player: playerIndex,
          resource: r,
          perPlayerLost,
        },
      },
    };
  }

  if (cmd.type === "PLAY_YEAR_OF_PLENTY") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.devPlayedThisTurn) return { ok: false, error: "Already played dev" };
    const card = s.devHands[playerIndex][cmd.handIndex];
    if (!card || card.kind !== "year_of_plenty") return { ok: false, error: "Bad card" };
    if (card.boughtOnTurn === s.turnNumber) return { ok: false, error: "Cannot play bought card" };
    const [a, b] = cmd.picks;
    if (a === b) {
      if (s.bank[a] < 2) return { ok: false, error: "Bank empty" };
    } else if (s.bank[a] < 1 || s.bank[b] < 1) return { ok: false, error: "Bank empty" };
    s.devHands[playerIndex].splice(cmd.handIndex, 1);
    s.devDiscard.push("year_of_plenty");
    bumpDevPlayed(s, playerIndex, "year_of_plenty");
    s.devPlayedThisTurn = true;
    if (a === b) {
      s.bank[a] -= 2;
      s.resources[playerIndex][a] += 2;
    } else {
      s.bank[a]--;
      s.bank[b]--;
      s.resources[playerIndex][a]++;
      s.resources[playerIndex][b]++;
    }
    checkWinner(s, playerIndex);
    return {
      ok: true,
      value: {
        state: s,
        lastAction: { kind: "yop", player: playerIndex, resources: [a, b] },
      },
    };
  }

  if (cmd.type === "PLAY_ROAD_BUILDING") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.devPlayedThisTurn) return { ok: false, error: "Already played dev" };
    const card = s.devHands[playerIndex][cmd.handIndex];
    if (!card || card.kind !== "road_building") return { ok: false, error: "Bad card" };
    if (card.boughtOnTurn === s.turnNumber) return { ok: false, error: "Cannot play bought card" };
    s.devHands[playerIndex].splice(cmd.handIndex, 1);
    s.devDiscard.push("road_building");
    bumpDevPlayed(s, playerIndex, "road_building");
    s.devPlayedThisTurn = true;
    s.roadBuildingRemaining = 2;
    s.phase = "ROAD_BUILDING";
    return { ok: true, value: { state: s } };
  }

  if (cmd.type === "MARITIME_TRADE") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (
      !canMaritime(
        s.graph,
        s.resources[playerIndex],
        s.bank,
        cmd.give,
        cmd.giveAmount,
        cmd.take,
        cmd.takeAmount,
        s.settlements,
        s.cities,
        playerIndex,
      )
    )
      return { ok: false, error: "Illegal maritime" };
    s.resources[playerIndex][cmd.give] -= cmd.giveAmount;
    s.bank[cmd.give] += cmd.giveAmount;
    s.bank[cmd.take] -= cmd.takeAmount;
    s.resources[playerIndex][cmd.take] += cmd.takeAmount;
    return {
      ok: true,
      value: {
        state: s,
        lastAction: {
          kind: "maritime",
          player: playerIndex,
          give: { [cmd.give]: cmd.giveAmount } as ResourceBundle,
          take: { [cmd.take]: cmd.takeAmount } as ResourceBundle,
        },
      },
    };
  }

  if (cmd.type === "OFFER_TRADE") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    if (cmd.to < 0 || cmd.to >= s.playerCount || cmd.to === playerIndex)
      return { ok: false, error: "Bad trade target" };
    const giveSum = RESOURCES.reduce((acc, r) => acc + (cmd.give[r] ?? 0), 0);
    const wantSum = RESOURCES.reduce((acc, r) => acc + (cmd.want[r] ?? 0), 0);
    if (giveSum < 1 || wantSum < 1)
      return {
        ok: false,
        error: "Trade must offer and request at least one card",
      };
    if (!canPay(s.resources[playerIndex], cmd.give as Record<Resource, number>))
      return { ok: false, error: "Cannot offer" };
    const want = cmd.want as Record<Resource, number>;
    for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[]) {
      if ((want[r] ?? 0) > (s.resources[cmd.to][r] ?? 0))
        return { ok: false, error: "Partner lacks" };
    }
    s.tradeOffer = {
      kind: "direct",
      from: playerIndex,
      to: cmd.to,
      give: cmd.give,
      want: cmd.want,
    };
    return { ok: true, value: { state: s } };
  }

  if (cmd.type === "OFFER_BROADCAST_TRADE") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    const giveSum = RESOURCES.reduce((acc, r) => acc + (cmd.give[r] ?? 0), 0);
    const wantSum = RESOURCES.reduce((acc, r) => acc + (cmd.want[r] ?? 0), 0);
    if (giveSum < 1 || wantSum < 1)
      return {
        ok: false,
        error: "Trade must offer and request at least one card",
      };
    if (!canPay(s.resources[playerIndex], cmd.give as Record<Resource, number>))
      return { ok: false, error: "Cannot offer" };
    const autoRejected: number[] = [];
    for (let p = 0; p < s.playerCount; p++) {
      if (p === playerIndex) continue;
      if (!canPay(s.resources[p], cmd.want as Record<Resource, number>)) autoRejected.push(p);
    }
    s.tradeOffer = {
      kind: "broadcast",
      from: playerIndex,
      give: cmd.give,
      want: cmd.want,
      accepted: [],
      rejected: autoRejected,
    };
    return { ok: true, value: { state: s } };
  }

  if (cmd.type === "ACCEPT_TRADE") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const o = s.tradeOffer;
    if (!o) return { ok: false, error: "No trade" };
    if (o.kind === "direct") {
      if (o.to !== playerIndex) return { ok: false, error: "No trade" };
      if (!canPay(s.resources[o.from], o.give as Record<Resource, number>))
        return { ok: false, error: "Stale" };
      if (!canPay(s.resources[o.to], o.want as Record<Resource, number>))
        return { ok: false, error: "Stale" };
      for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[]) {
        s.resources[o.from][r] -= o.give[r] ?? 0;
        s.resources[o.from][r] += o.want[r] ?? 0;
        s.resources[o.to][r] += o.give[r] ?? 0;
        s.resources[o.to][r] -= o.want[r] ?? 0;
      }
      const tradeHint: ActionHint = {
        kind: "trade",
        from: o.from,
        partner: o.to,
        give: { ...o.give },
        want: { ...o.want },
      };
      s.tradeOffer = null;
      checkWinner(s, o.from);
      return { ok: true, value: { state: s, lastAction: tradeHint } };
    }

    // Broadcast: any non-offerer can accept; it does not execute until offerer selects a partner.
    if (playerIndex === o.from) return { ok: false, error: "Not partner" };
    if (!canPay(s.resources[o.from], o.give as Record<Resource, number>))
      return { ok: false, error: "Stale" };
    if (!canPay(s.resources[playerIndex], o.want as Record<Resource, number>))
      return { ok: false, error: "Stale" };
    const accepted = (o.accepted ??= []);
    const rejected = (o.rejected ??= []);
    if (!accepted.includes(playerIndex)) accepted.push(playerIndex);
    const rejIdx = rejected.indexOf(playerIndex);
    if (rejIdx >= 0) rejected.splice(rejIdx, 1);
    return { ok: true, value: { state: s } };
  }

  if (cmd.type === "REJECT_TRADE" || cmd.type === "CANCEL_TRADE") {
    const o = s.tradeOffer;
    if (!o) return { ok: false, error: "No trade" };
    if (cmd.type === "REJECT_TRADE" && o.kind === "direct" && playerIndex !== o.to)
      return { ok: false, error: "Not partner" };
    if (cmd.type === "REJECT_TRADE" && o.kind === "broadcast" && playerIndex === o.from)
      return { ok: false, error: "Not partner" };
    if (cmd.type === "CANCEL_TRADE" && playerIndex !== o.from)
      return { ok: false, error: "Not offerer" };
    if (cmd.type === "CANCEL_TRADE") {
      s.tradeOffer = null;
      return { ok: true, value: { state: s } };
    }

    // REJECT_TRADE
    if (o.kind === "direct") {
      s.tradeOffer = null;
      return { ok: true, value: { state: s } };
    }
    const accepted = (o.accepted ??= []);
    const rejected = (o.rejected ??= []);
    const accIdx = accepted.indexOf(playerIndex);
    if (accIdx >= 0) accepted.splice(accIdx, 1);
    if (!rejected.includes(playerIndex)) rejected.push(playerIndex);
    return { ok: true, value: { state: s } };
  }

  if (cmd.type === "COMPLETE_TRADE_WITH") {
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    const m = mustBeActive();
    if (!m.ok) return m;
    const o = s.tradeOffer;
    if (!o || o.kind !== "broadcast") return { ok: false, error: "No trade" };
    if (playerIndex !== o.from) return { ok: false, error: "Not offerer" };
    const partner = cmd.partner;
    if (partner < 0 || partner >= s.playerCount || partner === o.from)
      return { ok: false, error: "Bad trade target" };
    if (!(o.accepted ?? []).includes(partner)) return { ok: false, error: "No trade" };
    if (!canPay(s.resources[o.from], o.give as Record<Resource, number>))
      return { ok: false, error: "Stale" };
    if (!canPay(s.resources[partner], o.want as Record<Resource, number>))
      return { ok: false, error: "Stale" };
    for (const r of ["wood", "brick", "sheep", "wheat", "ore"] as Resource[]) {
      s.resources[o.from][r] -= o.give[r] ?? 0;
      s.resources[o.from][r] += o.want[r] ?? 0;
      s.resources[partner][r] += o.give[r] ?? 0;
      s.resources[partner][r] -= o.want[r] ?? 0;
    }
    const broadcastTradeHint: ActionHint = {
      kind: "trade",
      from: o.from,
      partner,
      give: { ...o.give },
      want: { ...o.want },
    };
    s.tradeOffer = null;
    checkWinner(s, o.from);
    return { ok: true, value: { state: s, lastAction: broadcastTradeHint } };
  }

  if (cmd.type === "END_TURN") {
    const m = mustBeActive();
    if (!m.ok) return m;
    if (s.phase !== "MAIN") return { ok: false, error: "Wrong phase" };
    s.activePlayer = (s.activePlayer + 1) % s.playerCount;
    if (s.activePlayer === 0) s.turnNumber++;
    beginMainTurn(s);
    // "Crazy numbers": count this player turn and, on the configured cadence,
    // re-shuffle the board's number tokens before the next player rolls.
    s.crazyNumbersTurnCounter++;
    const shuffled =
      s.crazyNumbersEvery > 0 &&
      s.crazyNumbersTurnCounter % s.crazyNumbersEvery === 0 &&
      reshuffleNumberTokens(s);
    return {
      ok: true,
      value: shuffled
        ? { state: s, lastAction: { kind: "numbersShuffled" } }
        : { state: s },
    };
  }

  return { ok: false, error: "Unknown command" };
}
