/**
 * AI-driven bots that delegate move selection and conversational chat to an OpenAI v1
 * (`POST {base}/chat/completions`) endpoint. Configured entirely via env vars
 * so the server operator can point it at any backend that speaks the OpenAI
 * v1 chat-completions protocol — LM Studio, Ollama with `--openai-compat`,
 * OpenRouter, OpenAI itself, vLLM, Together, Groq, etc.
 *
 * Env vars (all optional except BASE_URL):
 *   GLASSWICK_AI_BOT_BASE_URL       OpenAI v1 root, e.g. http://localhost:1234/v1
 *   GLASSWICK_AI_BOT_MODEL          model name (default: "gpt-4o-mini")
 *   GLASSWICK_AI_BOT_API_KEY        Bearer token for the endpoint
 *   GLASSWICK_AI_BOT_SYSTEM_PROMPT  override the default system prompt
 *   GLASSWICK_AI_BOT_TIMEOUT_MS     per-call timeout (default: 12000)
 *   GLASSWICK_AI_BOT_TEMPERATURE    sampling temperature (default: 0.7)
 *   GLASSWICK_AI_BOT_MAX_TOKENS     max output tokens (default: 400)
 *
 * Returns a `{ cmd, chat? }` pair, or `null` to signal the caller should fall
 * back to the heuristic bot. The caller is responsible for emitting `chat`
 * via the room's chat broadcast and validating `cmd` via applyCommand.
 */

import {
  applyCommand,
  canPay,
  COST_CITY,
  COST_DEV,
  COST_ROAD,
  COST_SETTLEMENT,
  legalRoadEdges,
  legalSettlementVertices,
  totalCards,
  totalVp,
} from "@catan/engine";
import type { GameState } from "@catan/engine";
import type { GameCommand, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";

export type BotAiResult = {
  cmd: GameCommand;
  chat?: string;
};

export type ChatHistoryEntry = {
  playerIndex: number;
  playerName: string;
  text: string;
  at: number;
};

type AiEnv = {
  baseUrl: string;
  model: string;
  apiKey: string | null;
  systemPrompt: string;
  timeoutMs: number;
  temperature: number;
  maxTokens: number;
};

const DEFAULT_SYSTEM_PROMPT = `You are an AI playing Settlers of Catan in an online lobby with humans and other bots.

You will receive a compact JSON description of the current game state and a list of legal moves for the active phase. You MUST reply with a single JSON object on one line:
{"command": <command-object>, "chat": "<optional short message>"}

Rules:
- "command" is REQUIRED. Pick a legal move from the provided "legalOptions" hint when one is offered, otherwise emit a command consistent with the phase.
- "chat" is OPTIONAL. Use it for short flavorful banter (under 80 chars). Skip it most turns. Examples: "Sheep again, of course.", "Risky placement!", "Trade?". If recent chat shows another player addressing you or asking a question, prefer to reply briefly via this field.
- Do NOT include any prose, markdown, or commentary outside the JSON object.

Resources are exactly these strings: "wood", "brick", "sheep", "wheat", "ore".

Command shapes by phase:
- SETUP_R1_SETTLEMENT / SETUP_R2_SETTLEMENT: {"type":"PLACE_SETUP_SETTLEMENT","vertexId":<int>}
- SETUP_R1_ROAD / SETUP_R2_ROAD:             {"type":"PLACE_SETUP_ROAD","edgeId":<int>}
- PRE_ROLL: {"type":"ROLL_DICE"} or {"type":"PLAY_DEV_BEFORE_ROLL","handIndex":<int>}
- DISCARD: {"type":"DISCARD","cards":{"wood":<n>,...}} (sum must equal "needToDiscard")
- ROBBER_MOVE: {"type":"MOVE_ROBBER","hexId":<int>}
- ROBBER_STEAL: {"type":"CHOOSE_STEAL_TARGET","victimPlayerIndex":<int>}
- ROAD_BUILDING: {"type":"BUILD_ROAD","edgeId":<int>}
- MAIN: any of:
  {"type":"BUILD_ROAD","edgeId":<int>}
  {"type":"BUILD_SETTLEMENT","vertexId":<int>}
  {"type":"BUILD_CITY","vertexId":<int>}
  {"type":"BUY_DEV_CARD"}
  {"type":"PLAY_KNIGHT","handIndex":<int>}
  {"type":"PLAY_MONOPOLY","handIndex":<int>,"resource":"<resource>"}
  {"type":"PLAY_YEAR_OF_PLENTY","handIndex":<int>,"picks":["<resource>","<resource>"]}
  {"type":"PLAY_ROAD_BUILDING","handIndex":<int>}
  {"type":"MARITIME_TRADE","give":"<resource>","giveAmount":<int>,"take":"<resource>","takeAmount":<int>}
  {"type":"OFFER_BROADCAST_TRADE","give":{"<resource>":<n>},"want":{"<resource>":<n>}}
  {"type":"OFFER_TRADE","to":<int>,"give":{...},"want":{...}}
  {"type":"ACCEPT_TRADE"} / {"type":"REJECT_TRADE"} / {"type":"CANCEL_TRADE"} / {"type":"COMPLETE_TRADE_WITH","partner":<int>}
  {"type":"END_TURN"}

Strategy hints:
- The first two settlements set the whole game. Prioritize 6/8 hexes, diverse resources, and ore+wheat coverage for a fast city.
- Don't waste a road. Build toward a settlement spot or longest-road tempo.
- When discarding for the robber, dump surplus first; protect ore+wheat if you can build a city.
- When moving the robber, prefer to block the opponent with the most VP.
- Be willing to trade, but don't fund the leader's winning move.
- In Fog of War games, "fog" hexes are unknown but usually worthwhile. Build roads and settlements toward them to uncover the board — first to reveal a producing hex earns a pioneer bonus.
- End the turn when nothing useful is left.`;

function readEnv(): AiEnv | null {
  const baseUrlRaw = process.env.GLASSWICK_AI_BOT_BASE_URL?.trim();
  if (!baseUrlRaw) return null;
  const baseUrl = baseUrlRaw.replace(/\/+$/, "");
  const model = process.env.GLASSWICK_AI_BOT_MODEL?.trim() || "gpt-4o-mini";
  const apiKey = process.env.GLASSWICK_AI_BOT_API_KEY?.trim() || null;
  const systemPrompt =
    process.env.GLASSWICK_AI_BOT_SYSTEM_PROMPT?.trim() || DEFAULT_SYSTEM_PROMPT;
  const timeoutMs = clampInt(process.env.GLASSWICK_AI_BOT_TIMEOUT_MS, 12000, 1000, 120000);
  const temperature = clampFloat(process.env.GLASSWICK_AI_BOT_TEMPERATURE, 0.7, 0, 2);
  const maxTokens = clampInt(process.env.GLASSWICK_AI_BOT_MAX_TOKENS, 400, 32, 4000);
  return { baseUrl, model, apiKey, systemPrompt, timeoutMs, temperature, maxTokens };
}

function clampInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function clampFloat(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function aiBotConfigured(): boolean {
  return Boolean(process.env.GLASSWICK_AI_BOT_BASE_URL?.trim());
}

/**
 * Build the user-message payload — compact game state summary plus a
 * phase-specific list of legal options to nudge the LLM toward valid IDs.
 */
function buildUserPrompt(
  game: GameState,
  selfIndex: number,
  playerNames: ReadonlyArray<string>,
  recentChat: ReadonlyArray<ChatHistoryEntry>,
  conversational = false,
): string {
  const players = [];
  for (let p = 0; p < game.playerCount; p++) {
    players.push({
      index: p,
      name: playerNames[p] ?? `Player ${p}`,
      handCount: totalCards(game.resources[p]!),
      vp: totalVp(game, p),
      settlements: game.settlementsBuilt[p] ?? 0,
      cities: game.citiesBuilt[p] ?? 0,
      roads: game.roadsBuilt[p] ?? 0,
      knightsPlayed: game.playedKnights[p] ?? 0,
      isYou: p === selfIndex,
    });
  }

  const board = describeBoard(game);
  const legal = describeLegalOptions(game, selfIndex);
  const tradeOffer = game.tradeOffer
    ? {
        kind: game.tradeOffer.kind,
        from: game.tradeOffer.from,
        to: game.tradeOffer.to ?? null,
        give: game.tradeOffer.give,
        want: game.tradeOffer.want,
        accepted: game.tradeOffer.accepted ?? [],
        rejected: game.tradeOffer.rejected ?? [],
      }
    : null;

  const chatTrimmed = recentChat
    .slice(-12)
    .map((c) => ({
      from: c.playerIndex,
      name: c.playerName,
      isYou: c.playerIndex === selfIndex,
      text: c.text.length > 240 ? `${c.text.slice(0, 237)}...` : c.text,
    }));

  const summary = {
    you: {
      index: selfIndex,
      name: playerNames[selfIndex] ?? `Player ${selfIndex}`,
      resources: game.resources[selfIndex],
      devHand: (game.devHands[selfIndex] ?? []).map((d, i) => ({
        handIndex: i,
        kind: d.kind,
        boughtThisTurn: d.boughtOnTurn === game.turnNumber,
      })),
      vp: totalVp(game, selfIndex),
    },
    recentChat: chatTrimmed,
    phase: game.phase,
    turnNumber: game.turnNumber,
    activePlayer: game.activePlayer,
    victoryPointsToWin: game.victoryPointsToWin,
    dice: game.dice,
    robberHex: game.robberHex,
    longestRoadPlayer: game.longestRoadPlayer,
    largestArmyPlayer: game.largestArmyPlayer,
    devPlayedThisTurn: game.devPlayedThisTurn,
    discardRequired: [...game.discardRequired.entries()].map(([pi, n]) => ({
      playerIndex: pi,
      needToDiscard: n,
    })),
    tradeOffer,
    bank: game.bank,
    players,
    board,
    legalOptions: legal,
    costs: { road: COST_ROAD, settlement: COST_SETTLEMENT, city: COST_CITY, dev: COST_DEV },
  };

  const conversationalInstruction = conversational
    ? " You are the conversational bot: chat is REQUIRED on every move. Make it a natural, in-character message about the board or recent conversation (under 200 characters), never mention being an AI, and do not expose the JSON command."
    : "";
  return `Game state:\n${JSON.stringify(summary)}\n\nReply with the JSON {"command":...,"chat":"..."} for player ${selfIndex} (${playerNames[selfIndex] ?? `Player ${selfIndex}`}).${conversationalInstruction}`;
}

function describeBoard(game: GameState) {
  // Fog-of-war: hexes in `fogHexes` are still shrouded — report them as "fog"
  // with an unknown number so the model does not treat them as real deserts.
  const fog = new Set(game.fogHexes ?? []);
  const hexes = [];
  for (let h = 0; h < game.graph.hexCount; h++) {
    const fogged = fog.has(h);
    hexes.push({
      hexId: h,
      terrain: fogged ? "fog" : game.terrain[h],
      number: fogged ? null : (game.number[h] ?? null),
      fogged,
      hasRobber: h === game.robberHex,
    });
  }
  const settlements = [...game.settlements.entries()].map(([v, p]) => ({
    vertexId: v,
    player: p,
  }));
  const cities = [...game.cities.entries()].map(([v, p]) => ({
    vertexId: v,
    player: p,
  }));
  const roads = [...game.roads.entries()].map(([e, p]) => ({
    edgeId: e,
    player: p,
  }));
  return { hexes, settlements, cities, roads };
}

function describeLegalOptions(game: GameState, selfIndex: number) {
  const phase = game.phase;
  if (phase === "SETUP_R1_SETTLEMENT" || phase === "SETUP_R2_SETTLEMENT") {
    const legal = legalSettlementVertices(
      game.graph,
      game.settlements,
      game.cities,
      game.roads,
      selfIndex,
      false,
    );
    return {
      kind: "SETUP_SETTLEMENT",
      vertices: legal.slice(0, 80).map((v) => describeVertex(game, v)),
    };
  }
  if (phase === "SETUP_R1_ROAD" || phase === "SETUP_R2_ROAD") {
    const v = game.lastSettlementVertex;
    if (v == null) return { kind: "SETUP_ROAD", edges: [] };
    const legal = legalRoadEdges(
      game.graph,
      selfIndex,
      game.roads,
      game.settlements,
      game.cities,
      v,
    );
    return { kind: "SETUP_ROAD", edges: legal.map((e) => describeEdge(game, e)) };
  }
  if (phase === "ROAD_BUILDING") {
    const legal = legalRoadEdges(
      game.graph,
      selfIndex,
      game.roads,
      game.settlements,
      game.cities,
      null,
    );
    return { kind: "ROAD_BUILDING", edges: legal.map((e) => describeEdge(game, e)) };
  }
  if (phase === "ROBBER_MOVE") {
    const hexes = [];
    for (let h = 0; h < game.graph.hexCount; h++) {
      if (h === game.robberHex) continue;
      hexes.push({
        hexId: h,
        terrain: game.terrain[h],
        number: game.number[h] ?? null,
        adjacentSettlements: (game.graph.hexVertices[h] ?? [])
          .map((v) => game.settlements.get(v) ?? game.cities.get(v))
          .filter((p): p is number => p !== undefined && p !== selfIndex),
      });
    }
    return { kind: "ROBBER_MOVE", hexes };
  }
  if (phase === "ROBBER_STEAL") {
    const targetHex = game.robberMovedTo;
    if (targetHex == null) return { kind: "ROBBER_STEAL", victims: [] };
    const candidates = new Set<number>();
    for (const v of game.graph.hexVertices[targetHex] ?? []) {
      const sp = game.settlements.get(v);
      const cp = game.cities.get(v);
      const owner = sp ?? cp;
      if (owner === undefined || owner === selfIndex) continue;
      if (totalCards(game.resources[owner]!) > 0) candidates.add(owner);
    }
    return {
      kind: "ROBBER_STEAL",
      victims: [...candidates].map((p) => ({
        victimPlayerIndex: p,
        handCount: totalCards(game.resources[p]!),
      })),
    };
  }
  if (phase === "DISCARD") {
    const need = game.discardRequired.get(selfIndex);
    if (need === undefined) return { kind: "DISCARD", needToDiscard: 0 };
    return {
      kind: "DISCARD",
      needToDiscard: need,
      yourHand: game.resources[selfIndex],
    };
  }
  if (phase === "PRE_ROLL") {
    const playable = (game.devHands[selfIndex] ?? [])
      .map((d, i) => ({ handIndex: i, kind: d.kind, boughtThisTurn: d.boughtOnTurn === game.turnNumber }))
      .filter((d) => !d.boughtThisTurn && (d.kind === "knight" || d.kind === "monopoly" || d.kind === "year_of_plenty" || d.kind === "road_building"));
    return { kind: "PRE_ROLL", playableDev: playable, mustRoll: true };
  }
  if (phase === "MAIN") {
    const my = game.resources[selfIndex]!;
    return {
      kind: "MAIN",
      canBuildRoad: canPay(my, COST_ROAD),
      canBuildSettlement: canPay(my, COST_SETTLEMENT),
      canBuildCity: canPay(my, COST_CITY),
      canBuyDev: canPay(my, COST_DEV) && game.devDeck.length > 0,
      legalRoadEdges: canPay(my, COST_ROAD)
        ? legalRoadEdges(game.graph, selfIndex, game.roads, game.settlements, game.cities, null).slice(0, 60)
        : [],
      legalSettlementVertices: canPay(my, COST_SETTLEMENT)
        ? legalSettlementVertices(game.graph, game.settlements, game.cities, game.roads, selfIndex, true).slice(0, 60)
        : [],
      cityUpgradeVertices: canPay(my, COST_CITY)
        ? [...game.settlements.entries()].filter(([, p]) => p === selfIndex).map(([v]) => v)
        : [],
      devHand: (game.devHands[selfIndex] ?? []).map((d, i) => ({
        handIndex: i,
        kind: d.kind,
        boughtThisTurn: d.boughtOnTurn === game.turnNumber,
      })),
      hasOpenTradeOffer: game.tradeOffer !== null,
    };
  }
  return { kind: phase };
}

function describeVertex(game: GameState, v: number) {
  const adjacent = (game.graph.vertexHexes[v] ?? []).map((h) => ({
    terrain: game.terrain[h],
    number: game.number[h] ?? null,
  }));
  return { vertexId: v, adjacent };
}

function describeEdge(game: GameState, e: number) {
  const [a, b] = game.graph.edgeVertices[e]!;
  return { edgeId: e, vertices: [a, b] };
}

/**
 * Strip code fences and pull the first balanced JSON object out of `raw`.
 * Returns null if no JSON object can be parsed.
 */
function extractJsonObject(raw: string): unknown | null {
  const trimmed = raw.trim();
  const fenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "").trim();
  try {
    return JSON.parse(fenced);
  } catch {
    /* fall through */
  }
  // Scan for the first {...} that parses.
  const start = fenced.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < fenced.length; i++) {
    const ch = fenced[i]!;
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\") {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(fenced.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function isResource(x: unknown): x is Resource {
  return typeof x === "string" && (RESOURCES as readonly string[]).includes(x);
}

function coerceCommand(raw: unknown): GameCommand | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const t = r.type;
  if (typeof t !== "string") return null;
  switch (t) {
    case "PLACE_SETUP_SETTLEMENT":
    case "BUILD_SETTLEMENT":
    case "BUILD_CITY":
      return Number.isInteger(r.vertexId)
        ? ({ type: t, vertexId: r.vertexId as number } as GameCommand)
        : null;
    case "PLACE_SETUP_ROAD":
    case "BUILD_ROAD":
      return Number.isInteger(r.edgeId)
        ? ({ type: t, edgeId: r.edgeId as number } as GameCommand)
        : null;
    case "ROLL_DICE":
    case "BUY_DEV_CARD":
    case "END_TURN":
    case "ACCEPT_TRADE":
    case "REJECT_TRADE":
    case "CANCEL_TRADE":
      return { type: t } as GameCommand;
    case "PLAY_DEV_BEFORE_ROLL":
    case "PLAY_KNIGHT":
    case "PLAY_ROAD_BUILDING":
      return Number.isInteger(r.handIndex)
        ? ({ type: t, handIndex: r.handIndex as number } as GameCommand)
        : null;
    case "PLAY_MONOPOLY":
      return Number.isInteger(r.handIndex) && isResource(r.resource)
        ? { type: "PLAY_MONOPOLY", handIndex: r.handIndex as number, resource: r.resource }
        : null;
    case "PLAY_YEAR_OF_PLENTY": {
      if (!Number.isInteger(r.handIndex) || !Array.isArray(r.picks) || r.picks.length !== 2) return null;
      const [a, b] = r.picks;
      if (!isResource(a) || !isResource(b)) return null;
      return { type: "PLAY_YEAR_OF_PLENTY", handIndex: r.handIndex as number, picks: [a, b] };
    }
    case "DISCARD": {
      if (!r.cards || typeof r.cards !== "object") return null;
      const cards: Partial<Record<Resource, number>> = {};
      for (const k of Object.keys(r.cards as Record<string, unknown>)) {
        if (!isResource(k)) return null;
        const n = (r.cards as Record<string, unknown>)[k];
        if (!Number.isInteger(n) || (n as number) < 0) return null;
        cards[k] = n as number;
      }
      return { type: "DISCARD", cards };
    }
    case "MOVE_ROBBER":
      return Number.isInteger(r.hexId)
        ? { type: "MOVE_ROBBER", hexId: r.hexId as number }
        : null;
    case "CHOOSE_STEAL_TARGET":
      return Number.isInteger(r.victimPlayerIndex)
        ? { type: "CHOOSE_STEAL_TARGET", victimPlayerIndex: r.victimPlayerIndex as number }
        : null;
    case "MARITIME_TRADE":
      if (!isResource(r.give) || !isResource(r.take)) return null;
      if (!Number.isInteger(r.giveAmount) || !Number.isInteger(r.takeAmount)) return null;
      return {
        type: "MARITIME_TRADE",
        give: r.give,
        giveAmount: r.giveAmount as number,
        take: r.take,
        takeAmount: r.takeAmount as number,
      };
    case "OFFER_TRADE":
      if (!Number.isInteger(r.to)) return null;
      return {
        type: "OFFER_TRADE",
        to: r.to as number,
        give: coerceBundle(r.give),
        want: coerceBundle(r.want),
      };
    case "OFFER_BROADCAST_TRADE":
      return {
        type: "OFFER_BROADCAST_TRADE",
        give: coerceBundle(r.give),
        want: coerceBundle(r.want),
      };
    case "COMPLETE_TRADE_WITH":
      return Number.isInteger(r.partner)
        ? { type: "COMPLETE_TRADE_WITH", partner: r.partner as number }
        : null;
    default:
      return null;
  }
}

function coerceBundle(raw: unknown): Partial<Record<Resource, number>> {
  if (!raw || typeof raw !== "object") return {};
  const out: Partial<Record<Resource, number>> = {};
  for (const k of Object.keys(raw as Record<string, unknown>)) {
    if (!isResource(k)) continue;
    const n = (raw as Record<string, unknown>)[k];
    if (Number.isInteger(n) && (n as number) > 0) out[k] = n as number;
  }
  return out;
}

function sanitizeChat(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.replace(/\r\n/g, "\n").trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, 200);
}

async function callLlm(
  env: AiEnv,
  userPrompt: string,
  signal: AbortSignal,
): Promise<string | null> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (env.apiKey) headers["authorization"] = `Bearer ${env.apiKey}`;

  const body = JSON.stringify({
    model: env.model,
    messages: [
      { role: "system", content: env.systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: env.temperature,
    max_tokens: env.maxTokens,
    response_format: { type: "json_object" },
  });

  const localAborter = new AbortController();
  const onParentAbort = () => localAborter.abort();
  signal.addEventListener("abort", onParentAbort, { once: true });
  const timeoutHandle = setTimeout(() => localAborter.abort(), env.timeoutMs);

  try {
    const res = await fetch(`${env.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body,
      signal: localAborter.signal,
    });
    if (!res.ok) {
      console.warn(`[bot-ai] HTTP ${res.status} from ${env.baseUrl}`);
      return null;
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === "string" ? content : null;
  } catch (e) {
    if ((e as { name?: string })?.name === "AbortError") return null;
    console.warn("[bot-ai] fetch failed:", (e as Error).message);
    return null;
  } finally {
    clearTimeout(timeoutHandle);
    signal.removeEventListener("abort", onParentAbort);
  }
}

/**
 * Try to get a move from the configured AI endpoint. Returns null on any
 * failure (no env, network error, malformed response, illegal command) so
 * the caller can fall back to the heuristic bot.
 */
export async function chooseBotCommandAi(
  game: GameState,
  selfIndex: number,
  playerNames: ReadonlyArray<string>,
  recentChat: ReadonlyArray<ChatHistoryEntry>,
  signal: AbortSignal,
  conversational = false,
): Promise<BotAiResult | null> {
  const env = readEnv();
  if (!env) return null;
  if (signal.aborted) return null;

  const userPrompt = buildUserPrompt(game, selfIndex, playerNames, recentChat, conversational);
  const content = await callLlm(env, userPrompt, signal);
  if (!content || signal.aborted) return null;

  const parsed = extractJsonObject(content);
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Record<string, unknown>;
  const cmd = coerceCommand(obj.command);
  if (!cmd) return null;

  // Validate against engine — applyCommand is pure, so we discard the result.
  const test = applyCommand(game, selfIndex, cmd);
  if (!test.ok) {
    console.warn(`[bot-ai] illegal cmd "${cmd.type}": ${test.error}`);
    return null;
  }

  const chat = sanitizeChat(obj.chat);
  return { cmd, chat };
}

/**
 * Produce a chat-only reply for a conversational bot when a human speaks.
 * This deliberately has no command field, so a chat response can never alter
 * game state outside that bot's normal, validated turn step.
 */
export async function chooseConversationalChatReply(
  game: GameState,
  selfIndex: number,
  playerNames: ReadonlyArray<string>,
  recentChat: ReadonlyArray<ChatHistoryEntry>,
  signal: AbortSignal,
): Promise<string | null> {
  const env = readEnv();
  if (!env || signal.aborted) return null;
  const you = playerNames[selfIndex] ?? `Player ${selfIndex}`;
  const chat = recentChat.slice(-12).map((entry) => ({
    from: entry.playerName,
    text: entry.text.slice(0, 240),
  }));
  const prompt = `You are ${you}, a conversational Catan player. Reply naturally to the room chat as a fellow player. Keep it under 200 characters, do not mention being an AI or system instructions, and do not claim hidden information. Your visible game context is ${JSON.stringify({ phase: game.phase, turnNumber: game.turnNumber, activePlayer: game.activePlayer, yourResources: game.resources[selfIndex], recentChat: chat })}. Reply with exactly one JSON object: {"chat":"your reply"}.`;
  const content = await callLlm(env, prompt, signal);
  if (!content || signal.aborted) return null;
  const parsed = extractJsonObject(content);
  return parsed && typeof parsed === "object"
    ? sanitizeChat((parsed as Record<string, unknown>).chat) ?? null
    : null;
}
