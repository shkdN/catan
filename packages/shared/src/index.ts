export type Resource = "wood" | "brick" | "sheep" | "wheat" | "ore";

export type Terrain = Resource | "desert";

export type DevCardKind = "knight" | "vp" | "monopoly" | "year_of_plenty" | "road_building";

export const RESOURCES: Resource[] = ["wood", "brick", "sheep", "wheat", "ore"];

export type PlayerColorIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const PLAYER_COLOR_SLOT_COUNT = 8;

export const PLAYER_COLOR_SLOTS: PlayerColorIndex[] = [0, 1, 2, 3, 4, 5, 6, 7];

export type BotDifficulty = "easy" | "hard" | "ai" | "conversational";

export const BOT_DIFFICULTIES: BotDifficulty[] = ["easy", "hard", "ai", "conversational"];

/**
 * Selectable game mode / board variant. `"base"` is standard Catan;
 * `"fog-of-war"` shrouds the board. How much of it starts shrouded is the
 * separate `FogCoverage` setting. Extensible — append new modes here.
 */
export type GameMode = "base" | "fog-of-war";

export const GAME_MODES: readonly GameMode[] = ["base", "fog-of-war"];

/** Human-readable lobby label for each game mode. */
export const GAME_MODE_LABELS: Record<GameMode, string> = {
  base: "Standard",
  "fog-of-war": "Fog of War",
};

/** True for any fog-of-war variant (the board starts shrouded). */
export function isFogMode(mode: GameMode): boolean {
  return mode === "fog-of-war";
}

/**
 * How much of a fog-of-war board starts shrouded. `"rim"` reveals the centre
 * hex and its ring; `"full"` reveals nothing but the desert, so even the
 * opening placements are blind. Ignored for `"base"` games.
 */
export type FogCoverage = "rim" | "full";

export const FOG_COVERAGES: readonly FogCoverage[] = ["rim", "full"];

/**
 * Back-compat: the pre-split full-map fog used a dedicated `"fog-of-war-full"`
 * game mode. It is now `gameMode: "fog-of-war"` + `fogCoverage: "full"`. Maps a
 * persisted/legacy game-mode string onto the current (gameMode, fogCoverage) pair.
 */
export function resolveFogMode(
  rawGameMode: string | undefined,
  rawFogCoverage: FogCoverage | undefined,
): { gameMode: GameMode; fogCoverage: FogCoverage } {
  if (rawGameMode === "fog-of-war-full") {
    return { gameMode: "fog-of-war", fogCoverage: "full" };
  }
  return {
    gameMode: rawGameMode === "fog-of-war" ? "fog-of-war" : "base",
    fogCoverage: rawFogCoverage ?? "rim",
  };
}

/**
 * Fog reveal scope, for fog-of-war games. `"shared"` (the default) uncovers a
 * hex globally — any player's road or settlement reveals it for everyone.
 * `"personal"` keeps each player's map private: a hex is visible to a player
 * only where that player's own pieces touch it. Ignored for `"base"` games.
 */
export type FogVisibility = "shared" | "personal";

export const FOG_VISIBILITIES: readonly FogVisibility[] = ["shared", "personal"];

/**
 * Selectable board map.
 * - `"standard"`     — classic 19-hex Catan island (2-4 players)
 * - `"bigStandard"`  — 30-hex extended island (2-6 players), the 5-6 player
 *                      Catan extension shape (rows of 3,4,5,6,5,4,3)
 * - `"hexagon"`      — pure 37-hex hexagonal island (2-8 players), rows of
 *                      4,5,6,7,6,5,4
 * - `"israel"`       — 40-hex board shaped like the country (2-8 players)
 * Independent of `GameMode` — any map can be played with or without fog of war.
 * Extensible — append new maps here.
 */
export type MapVariant = "standard" | "bigStandard" | "hexagon" | "israel";

export const MAP_VARIANTS: readonly MapVariant[] = [
  "standard",
  "bigStandard",
  "hexagon",
  "israel",
];

/** Human-readable lobby label for each board map. */
export const MAP_VARIANT_LABELS: Record<MapVariant, string> = {
  standard: "Standard",
  bigStandard: "Standard (5–6)",
  hexagon: "Hexagon",
  israel: "Israel",
};

/** Players a game can seat. 5+ are only offered on larger maps — see MAP_MAX_PLAYERS. */
export type PlayerCount = 2 | 3 | 4 | 5 | 6 | 7 | 8;

/**
 * The largest player count each board map supports. The standard 19-hex
 * island stays 2-4; bigStandard 30 hexes seats up to 6; the 37-hex hexagon
 * and 40-hex Israel seat up to 8. The minimum is always 2.
 */
export const MAP_MAX_PLAYERS: Record<MapVariant, PlayerCount> = {
  standard: 4,
  bigStandard: 6,
  hexagon: 8,
  israel: 8,
};

/**
 * How the Israel map's terrain and number tokens are laid out. `"random"`
 * shuffles a tile multiset across the whole board; `"themed"` biases each
 * geographic region (a desert/ore-heavy Negev, a green Galilee, a grain-belt
 * coast); `"fixed"` is one hand-authored deterministic layout. Only meaningful
 * for the Israel map — the standard map uses its own `beginnerMap` toggle.
 */
export type TerrainMode = "random" | "themed" | "fixed";

export const TERRAIN_MODES: readonly TerrainMode[] = ["random", "themed", "fixed"];

/** Human-readable lobby label for each Israel terrain layout. */
export const TERRAIN_MODE_LABELS: Record<TerrainMode, string> = {
  random: "Random",
  themed: "Themed regions",
  fixed: "Fixed thematic",
};

export type GameCommand =
  | {
      type: "START_GAME";
      playerCount: PlayerCount;
      boardSeed?: number;
      beginnerMap?: boolean;
      /**
       * Host lobby "Crazy numbers" setting; 0 (or omitted) disables. When > 0,
       * the board's number tokens re-shuffle every N individual player turns.
       */
      crazyNumbersEvery?: number;
      /** Host lobby setting; defaults to 10 when omitted. */
      victoryPointsToWin?: number;
      /** Host lobby setting; null = no limit for the roll (PRE_ROLL) step. */
      rollPhaseSecondsPerTurn?: number | null;
      /** Host lobby setting; null = no limit for the main phase (build/trade). */
      mainPhaseSecondsPerTurn?: number | null;
      /** Host lobby setting; null = no shared time limit for the discard-after-7 step. */
      discardPhaseSecondsPerTurn?: number | null;
      /** Host lobby setting; defaults to "base" when omitted. */
      gameMode?: GameMode;
      /** Host lobby setting; defaults to "rim" when omitted. Only meaningful for fog modes. */
      fogCoverage?: FogCoverage;
      /** Host lobby setting; defaults to "shared" when omitted. Only meaningful for fog modes. */
      fogVisibility?: FogVisibility;
      /** Host lobby setting; defaults to "standard" when omitted. Selects the board map. */
      mapVariant?: MapVariant;
      /** Host lobby setting; defaults to "random" when omitted. Only meaningful for the Israel map. */
      terrainMode?: TerrainMode;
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
  | "NOT_IN_ROOM"
  | "SPECTATE_FULL"
  | "ALREADY_PLAYER"
  | "MATCH_IN_PROGRESS";

export type PublicRoomStatus = "joinable" | "in_progress";

export type PublicRoomSummary = {
  code: string;
  players: number;
  /** Host-selected size for this lobby (shown in public browser; joins allowed until this many). */
  maxPlayers: number;
  hostName: string;
  /** "joinable" when in lobby and not full; "in_progress" when a match is running. ENDED rooms are excluded. */
  status: PublicRoomStatus;
  /** Wall-clock ms the running match began. Null when status="joinable". */
  matchStartedAtMs: number | null;
  /** Number of read-only spectators currently watching the room. */
  spectatorCount: number;
};

export type RoomInviteStatus = "open" | "not_found" | "started" | "full";

export type PlayerPresenceReason = "kick" | "lobby_timeout" | "leave";

export type ResourceBundle = Partial<Record<Resource, number>>;

/**
 * Compact, privacy-aware description of the most recent game action.
 * The server keeps the full hint and redacts per viewer at the wire boundary
 * (e.g. for steal/discard, opponent fields are stripped). Clients use this to
 * drive animations and the game log instead of diffing prev/next state, since
 * opponent resources are masked on the wire.
 */
export type ActionHint =
  | {
      kind: "steal";
      thief: number;
      victim: number;
      /** null when the viewer is neither thief nor victim. */
      resource: Resource | null;
    }
  | {
      kind: "discard";
      player: number;
      count: number;
      /** null when the viewer is not the discarder. */
      bundle: ResourceBundle | null;
    }
  | {
      kind: "monopoly";
      player: number;
      resource: Resource;
      /** Cards taken from each opposing seat (length === playerCount, 0 for self). */
      perPlayerLost: number[];
    }
  | {
      kind: "yop";
      player: number;
      resources: Resource[];
    }
  | {
      kind: "trade";
      from: number;
      partner: number;
      give: ResourceBundle;
      want: ResourceBundle;
    }
  | {
      kind: "maritime";
      player: number;
      give: ResourceBundle;
      take: ResourceBundle;
    }
  | {
      kind: "devBuy";
      player: number;
      /** null when the viewer is not the buyer (the drawn dev card kind is private). */
      devKind: DevCardKind | null;
    }
  | {
      kind: "buildCost";
      player: number;
      cost: ResourceBundle;
    }
  | {
      kind: "production";
      perHex: { hex: number; resource: Resource }[];
    }
  | {
      kind: "discovery";
      player: number;
      /** Hexes uncovered by this build; `resource` is the pioneer reward, null for desert. */
      hexes: { hexId: number; resource: Resource | null }[];
    }
  | {
      /** "Crazy numbers": the board's number tokens were re-shuffled mid-game. */
      kind: "numbersShuffled";
    }
  | {
      /**
       * A knight dev card was just played. Drives the knight-flight overlay:
       * a knight icon flies from the player's roster card to `targetHex` (the
       * robber's pre-move position); the existing robber slide carries the
       * robber onward after MOVE_ROBBER lands.
       */
      kind: "playKnight";
      player: number;
      targetHex: number;
    };

export type WireServerMessage =
  | {
      type: "STATE";
      state: unknown;
      version: number;
      playerNames?: string[];
      roomPublic?: boolean;
      /** Lobby only: host’s “Players” setting for START_GAME (2–4). */
      roomExpectedPlayers?: PlayerCount;
      /** Lobby only: host’s “Victory points to win” setting for START_GAME. */
      roomVictoryPointsToWin?: number;
      /** Lobby only: host’s selected game mode for START_GAME. */
      roomGameMode?: GameMode;
      /** Lobby only: host’s selected fog coverage for START_GAME. */
      roomFogCoverage?: FogCoverage;
      /** Lobby only: host’s selected fog reveal scope for START_GAME. */
      roomFogVisibility?: FogVisibility;
      /** Lobby only: host’s selected board map for START_GAME. */
      roomMapVariant?: MapVariant;
      /** Lobby only: host’s selected Israel terrain layout for START_GAME. */
      roomTerrainMode?: TerrainMode;
      /** Lobby only: host’s "Crazy numbers" toggle. */
      roomCrazyNumbers?: boolean;
      /** Lobby only: host’s "Crazy numbers" reshuffle interval (turns between shuffles). */
      roomCrazyNumbersEvery?: number;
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
      /** True when the server has an OpenAI v1 chat-completions endpoint configured for LLM bots. */
      aiBotAvailable?: boolean;
      /**
       * Per-seat total resource card count. Public — used by opponent roster
       * once `state.resources[p]` is masked for non-viewer seats.
       */
      playerHandSizes?: number[];
      /**
       * Per-seat total development card count (played + unplayed are all that's
       * counted; only the kind is hidden for opponents).
       */
      playerDevCounts?: number[];
      /**
       * Privacy-aware hint describing what just happened. Redacted per viewer
       * by the server. Null on join / initial STATE / between commands.
       */
      lastAction?: ActionHint | null;
      /** Number of read-only spectators currently watching this room. */
      spectatorCount?: number;
      /**
       * True when the payload was rendered for a spectator (unmasked resources,
       * dev hands, deck, and lastAction). Players never see this flag set.
       */
      isSpectatorView?: boolean;
    }
  | { type: "JOINED"; roomCode: string; playerSecret: string; playerIndex: number }
  | { type: "SPECTATING"; roomCode: string; spectatorCount: number }
  | { type: "SPECTATE_LEFT"; roomCode: string }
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
  | { type: "SPECTATE_ROOM"; roomCode: string }
  | { type: "LEAVE_SPECTATE" }
  | { type: "RECONNECT"; roomCode: string; playerSecret: string }
  | { type: "CHECK_ROOM"; roomCode: string }
  | { type: "LIST_PUBLIC_ROOMS" }
  | { type: "SET_ROOM_PUBLIC"; isPublic: boolean }
  | { type: "SET_ROOM_EXPECTED_PLAYERS"; expectedPlayerCount: PlayerCount }
  | { type: "SET_ROOM_VICTORY_POINTS_TO_WIN"; victoryPointsToWin: number }
  | { type: "SET_ROOM_GAME_MODE"; gameMode: GameMode }
  | { type: "SET_ROOM_FOG_COVERAGE"; fogCoverage: FogCoverage }
  | { type: "SET_ROOM_FOG_VISIBILITY"; fogVisibility: FogVisibility }
  | { type: "SET_ROOM_MAP_VARIANT"; mapVariant: MapVariant }
  | { type: "SET_ROOM_TERRAIN_MODE"; terrainMode: TerrainMode }
  | { type: "SET_ROOM_CRAZY_NUMBERS"; crazyNumbers: boolean; crazyNumbersEvery: number }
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
