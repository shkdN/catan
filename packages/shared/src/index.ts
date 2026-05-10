export type Resource = "wood" | "brick" | "sheep" | "wheat" | "ore";

export type Terrain = Resource | "desert";

export type DevCardKind = "knight" | "vp" | "monopoly" | "year_of_plenty" | "road_building";

export const RESOURCES: Resource[] = ["wood", "brick", "sheep", "wheat", "ore"];

export type PlayerColorIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const PLAYER_COLOR_SLOT_COUNT = 8;

export const PLAYER_COLOR_SLOTS: PlayerColorIndex[] = [0, 1, 2, 3, 4, 5, 6, 7];

export type BotDifficulty = "easy" | "hard" | "ai";

export const BOT_DIFFICULTIES: BotDifficulty[] = ["easy", "hard", "ai"];

export type GameMode = "ffa" | "2v2";

export type TeamLabel = "A" | "B";

/** Required seat layout for 2v2: seats 0 and 3 are team B, seats 1 and 2 are team A. */
export const TEAM_LAYOUT_2V2: TeamLabel[] = ["B", "A", "A", "B"];

export const DEFAULT_LOBBY_TEAM_LAYOUT_4: TeamLabel[] = ["A", "A", "B", "B"];

export function lobbyTeamCounts(labels: TeamLabel[]): { a: number; b: number } {
  let a = 0;
  let b = 0;
  for (const l of labels) {
    if (l === "A") a += 1;
    else b += 1;
  }
  return { a, b };
}

export function isBalancedTwoVTwoFour(labels: TeamLabel[]): boolean {
  if (labels.length !== 4) return false;
  const { a, b } = lobbyTeamCounts(labels);
  return a === 2 && b === 2;
}

export function lobbySeatPermutationForEngineOrder(lobbyTeamLabels: TeamLabel[]): number[] {
  if (lobbyTeamLabels.length !== 4) {
    throw new Error("lobbySeatPermutationForEngineOrder requires length 4");
  }
  const target = TEAM_LAYOUT_2V2;
  const aSeats = lobbyTeamLabels
    .map((l, i) => (l === "A" ? i : -1))
    .filter((i): i is number => i >= 0)
    .sort((x, y) => x - y);
  const bSeats = lobbyTeamLabels
    .map((l, i) => (l === "B" ? i : -1))
    .filter((i): i is number => i >= 0)
    .sort((x, y) => x - y);
  if (aSeats.length !== 2 || bSeats.length !== 2) {
    throw new Error("lobbySeatPermutationForEngineOrder requires two A and two B");
  }
  const aQ = [...aSeats];
  const bQ = [...bSeats];
  const out: number[] = [];
  for (let g = 0; g < 4; g++) {
    const need = target[g];
    if (need === "A") {
      const next = aQ.shift();
      if (next === undefined) throw new Error("engine order A");
      out.push(next);
    } else {
      const next = bQ.shift();
      if (next === undefined) throw new Error("engine order B");
      out.push(next);
    }
  }
  return out;
}

/** Minimum victory-points-to-win threshold when game mode is "2v2" (team total). */
export const VP_TO_WIN_MIN_2V2 = 17;

export type GameCommand =
  | {
      type: "START_GAME";
      playerCount: 2 | 3 | 4;
      boardSeed?: number;
      beginnerMap?: boolean;
      /** Host lobby setting; defaults to 10 when omitted. */
      victoryPointsToWin?: number;
      /** Host lobby setting; null = no limit for the roll (PRE_ROLL) step. */
      rollPhaseSecondsPerTurn?: number | null;
      /** Host lobby setting; null = no limit for the main phase (build/trade). */
      mainPhaseSecondsPerTurn?: number | null;
      /** Host lobby setting; null = no shared time limit for the discard-after-7 step. */
      discardPhaseSecondsPerTurn?: number | null;
      /** Host lobby setting; defaults to "ffa" when omitted. */
      gameMode?: GameMode;
      /** Required when `gameMode === "2v2"`; length must equal `playerCount`. */
      teamLayout?: TeamLabel[];
    }
  | { type: "PLACE_SETUP_SETTLEMENT"; vertexId: number }
  | { type: "PLACE_SETUP_ROAD"; edgeId: number }
  | { type: "PLAY_DEV_BEFORE_ROLL"; handIndex: number }
  | { type: "ROLL_DICE" }
  | { type: "DISCARD"; cards: Partial<Record<Resource, number>> }
  | { type: "MOVE_ROBBER"; hexId: number }
  | { type: "CHOOSE_STEAL_TARGET"; victimPlayerIndex: number }
  | { type: "END_TURN" }
  | { type: "BUILD_ROAD"; edgeId: number }
  | { type: "BUILD_SETTLEMENT"; vertexId: number }
  | { type: "BUILD_CITY"; vertexId: number }
  | { type: "BUY_DEV_CARD" }
  | { type: "PLAY_KNIGHT"; handIndex: number }
  | { type: "PLAY_MONOPOLY"; handIndex: number; resource: Resource }
  | { type: "PLAY_YEAR_OF_PLENTY"; handIndex: number; picks: [Resource, Resource] }
  | { type: "PLAY_ROAD_BUILDING"; handIndex: number }
  | {
      type: "MARITIME_TRADE";
      give: Resource;
      giveAmount: number;
      take: Resource;
      takeAmount: number;
    }
  | {
      type: "OFFER_TRADE";
      to: number;
      give: Partial<Record<Resource, number>>;
      want: Partial<Record<Resource, number>>;
    }
  | {
      type: "OFFER_BROADCAST_TRADE";
      give: Partial<Record<Resource, number>>;
      want: Partial<Record<Resource, number>>;
    }
  | { type: "ACCEPT_TRADE" }
  | { type: "REJECT_TRADE" }
  | { type: "CANCEL_TRADE" }
  | { type: "COMPLETE_TRADE_WITH"; partner: number };

export type WireErrorCode =
  | "NOT_YOUR_TURN"
  | "INVALID_COMMAND"
  | "ILLEGAL_MOVE"
  | "ROOM_NOT_FOUND"
  | "NOT_IN_ROOM";

export type PublicRoomSummary = {
  code: string;
  players: number;
  /** Host-selected size for this lobby (shown in public browser; joins allowed until this many). */
  maxPlayers: number;
  hostName: string;
};

export type RoomInviteStatus = "open" | "not_found" | "started" | "full";

export type PlayerPresenceReason = "kick" | "lobby_timeout" | "leave";

export type WireServerMessage =
  | {
      type: "STATE";
      state: unknown;
      version: number;
      playerNames?: string[];
      roomPublic?: boolean;
      /** Lobby only: host’s “Players” setting for START_GAME (2–4). */
      roomExpectedPlayers?: 2 | 3 | 4;
      /** Lobby only: host’s “Victory points to win” setting for START_GAME. */
      roomVictoryPointsToWin?: number;
      /** Lobby and in-game: time limit for rolling (PRE_ROLL), or null for none. */
      roomRollPhaseSecondsPerTurn?: number | null;
      /** Lobby and in-game: time limit for the main phase (MAIN), or null for none. */
      roomMainPhaseSecondsPerTurn?: number | null;
      rollTimerDeadlineMs?: number | null;
      rollTimerPausedLeftMs?: number | null;
      mainTimerDeadlineMs?: number | null;
      mainTimerPausedLeftMs?: number | null;
      roomDiscardPhaseSecondsPerTurn?: number | null;
      discardTimerDeadlineMs?: number | null;
      discardTimerPausedLeftMs?: number | null;
      /** Wall-clock ms when the game was first created on the server. Survives client refresh. */
      matchStartedAtMs?: number | null;
      /** Wall-clock ms captured when the game first entered the ENDED phase. */
      matchEndedAtMs?: number | null;
      playerColorIndices?: PlayerColorIndex[];
      playerIsBot?: boolean[];
      /** Per-seat bot difficulty; null/undefined for human seats. */
      playerBotDifficulty?: (BotDifficulty | null)[];
      /** True when the server has an OpenAI v1 chat-completions endpoint configured for AI bots. */
      aiBotAvailable?: boolean;
      /** Lobby and in-game: host's "Game mode" setting. */
      roomGameMode?: GameMode;
      /** Lobby and in-game: per-seat team label when game mode is "2v2". */
      roomTeamLayout?: TeamLabel[];
      /** Index of the room host in `playerNames` (may differ from seat 0 after 2v2 reorder). */
      hostPlayerIndex?: number;
      /** This connection’s player index in `playerNames` (stable after server reorders for 2v2). */
      yourPlayerIndex?: number;
    }
  | { type: "JOINED"; roomCode: string; playerSecret: string; playerIndex: number }
  | {
      type: "PLAYER_PRESENCE";
      event: "disconnected" | "reconnected" | "left";
      playerIndex: number;
      playerName: string;
      /** Set when `event` is `"left"`. */
      reason?: PlayerPresenceReason;
    }
  | { type: "PUBLIC_ROOMS"; rooms: PublicRoomSummary[]; totalPlayers: number }
  | { type: "ROOM_STATUS"; roomCode: string; status: RoomInviteStatus }
  | { type: "KICKED"; message?: string }
  | { type: "ERROR"; code: WireErrorCode; message: string }
  | { type: "CHAT_MESSAGE"; playerIndex: number; playerName: string; text: string; at: number };

export type WireClientMessage =
  | { type: "CREATE_ROOM"; playerName: string; isPublic?: boolean }
  | { type: "JOIN_ROOM"; roomCode: string; playerName: string }
  | { type: "RECONNECT"; roomCode: string; playerSecret: string }
  | { type: "CHECK_ROOM"; roomCode: string }
  | { type: "LIST_PUBLIC_ROOMS" }
  | { type: "SET_ROOM_PUBLIC"; isPublic: boolean }
  | { type: "SET_ROOM_EXPECTED_PLAYERS"; expectedPlayerCount: 2 | 3 | 4 }
  | { type: "SET_ROOM_VICTORY_POINTS_TO_WIN"; victoryPointsToWin: number }
  | { type: "SET_ROOM_GAME_MODE"; gameMode: GameMode }
  | { type: "SET_ROOM_TEAM_LAYOUT"; teamLayout: TeamLabel[] }
  | {
      type: "SET_ROOM_PHASE_TIMERS";
      rollPhaseSecondsPerTurn: number | null;
      mainPhaseSecondsPerTurn: number | null;
      discardPhaseSecondsPerTurn: number | null;
    }
  /** Host only: clear finished game and return everyone to the lobby (waiting room). */
  | { type: "RETURN_TO_LOBBY" }
  /** Self-leave: remove from lobby outright, or convert to a bot mid-game so play can continue. */
  | { type: "LEAVE_ROOM" }
  | { type: "KICK_PLAYER"; playerIndex: number }
  | { type: "SET_PLAYER_COLOR"; colorIndex: PlayerColorIndex }
  | { type: "ADD_BOT"; difficulty?: BotDifficulty }
  | {
      type: "SET_BOT_LOBBY";
      botPlayerIndex: number;
      name: string;
      colorIndex: PlayerColorIndex;
      difficulty?: BotDifficulty;
    }
  | { type: "COMMAND"; command: GameCommand }
  | { type: "CHAT"; text: string }
  | { type: "DEV_GIVE_RESOURCES"; resources: Partial<Record<Resource, number>> }
  | { type: "DEV_GIVE_DEV_CARD"; kind: DevCardKind };
