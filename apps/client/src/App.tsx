import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence } from "framer-motion";
import { Trophy } from "lucide-react";
import { io, Socket } from "socket.io-client";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import type {
  ActionHint,
  BotDifficulty,
  FogCoverage,
  FogVisibility,
  GameCommand,
  GameMode,
  MapVariant,
  PlayerColorIndex,
  PlayerCount,
  PublicRoomSummary,
  Resource,
  TerrainMode,
  WireServerMessage,
} from "@catan/shared";
import {
  FOG_COVERAGES,
  FOG_VISIBILITIES,
  GAME_MODES,
  MAP_MAX_PLAYERS,
  MAP_VARIANTS,
  RESOURCES,
  TERRAIN_MODES,
} from "@catan/shared";
import type { GameState, SerializedGameState } from "@catan/engine";
import {
  canPay,
  COST_CITY,
  COST_ROAD,
  COST_SETTLEMENT,
  gameStateFromJson,
  legalRoadEdges,
  legalSettlementVertices,
  playersAdjacentToHex,
} from "@catan/engine";
import Board from "./Board";
import { BoardCanvas } from "./BoardCanvas";
import { BoardCanvasDice } from "./BoardCanvasDice";
import { deriveGameLogEvents, type LogEntry } from "./gameLogEvents";
import { emptyResourceBag } from "./tradeDraft";
import { AppShell } from "./ui/AppShell";
import { BankFlyAnchors } from "./ui/bankFlyAnchors/BankFlyAnchors";
import { BankSupplyStrip } from "./ui/BankSupplyStrip";
import { DevCheatPanel, type AnimationTriggers } from "./ui/DevCheatPanel";
import { GameDockBottomBar } from "./ui/GameDockBottomBar";
import { GameEventLog } from "./ui/GameEventLog";
import { AppToast } from "./ui/AppToast";
import { CardFlyOverlay } from "./ui/CardFlyOverlay";
import { KnightFlightOverlay } from "./ui/KnightFlightOverlay";
import { MapYourTurnFlash } from "./ui/MapYourTurnFlash";
import { MapPhaseSweep } from "./ui/MapPhaseSweep";
import { MatchStartOverlay } from "./ui/MatchStartOverlay";
import { CitySparklesOverlay } from "./ui/CitySparklesOverlay";
import { DevCardPlayOverlay, type DevCardPlayTrigger } from "./ui/DevCardPlayOverlay";
import { AwardTakeoverOverlay, type AwardTakeoverTrigger } from "./ui/AwardTakeoverOverlay";
import { WinCelebrationOverlay } from "./ui/WinCelebrationOverlay";
import { DevCardRevealOverlay } from "./ui/DevCardRevealOverlay";
import type { DevCardKind } from "@catan/shared";
import { resolveEndpoint, resolveFlightPoints } from "./ui/cardFlight/resolveFlightPoints";
import { useCardFlightManager } from "./ui/cardFlight/useCardFlightManager";
import { MapTradeOfferOverlay } from "./ui/MapTradeOfferOverlay";
import { GameView } from "./ui/GameView";
import { LobbyView } from "./ui/LobbyView";
import { PhaseBanner } from "./ui/PhaseBanner";
import { MatchSettingsPanel } from "./ui/MatchSettingsPanel";
import { MatchTimerBadge } from "./ui/matchTimer/MatchTimerBadge";
import { WinCelebrationModal } from "./ui/WinCelebrationModal";
import { PlayerRoster } from "./ui/PlayerRoster";
import { RoomJoinView } from "./ui/RoomJoinView";
import { generateRandomName } from "./randomName";
import { useMatchDuration } from "./hooks/useMatchDuration";
import { useMobileView } from "./hooks/useMobileView";
import { computeGameVisualDeltas } from "./hooks/gameVisualDeltas/computeGameVisualDeltas";
import { computeSwapSources, pickChitAnim, type ChitAnimKind } from "./board/chitAnim";
import {
  emptyGameVisualDeltas,
  type CardFlyEvent,
  type GameVisualDeltas,
} from "./hooks/gameVisualDeltas/types";
import type { ChatEntry } from "./chat/types";
import { GameChatPanel } from "./ui/GameChatPanel";
import type { MapTheme } from "./ui/mapThemeToggle.types";

const envSocket = import.meta.env.VITE_SOCKET_URL;
const SOCKET_URL =
  typeof envSocket === "string" && envSocket.trim() !== ""
    ? envSocket.trim()
    : import.meta.env.DEV
      ? "http://localhost:3001"
      : undefined;

const PLAYER_NAME_STORAGE_KEY = "islandMatchPlayerName";
const MAP_THEME_STORAGE_KEY = "islandMatchMapTheme";

function readStoredPlayerName(): string | null {
  try {
    const t = localStorage.getItem(PLAYER_NAME_STORAGE_KEY)?.trim();
    return t || null;
  } catch {
    return null;
  }
}

function normalizePathRoomCode(raw: string | undefined): string {
  return (raw ?? "").toUpperCase().trim();
}

type StoredCatanSession = {
  roomCode: string;
  playerSecret: string;
  playerIndex?: number;
};

function readStoredCatanSession(): StoredCatanSession | null {
  try {
    const saved = localStorage.getItem("catanSession");
    if (!saved) return null;
    const parsed = JSON.parse(saved) as {
      roomCode?: string;
      playerSecret?: string;
      playerIndex?: number;
    };
    const roomCode = normalizePathRoomCode(parsed.roomCode);
    const playerSecret = typeof parsed.playerSecret === "string" ? parsed.playerSecret : "";
    if (!roomCode || !playerSecret) return null;
    return {
      roomCode,
      playerSecret,
      playerIndex: typeof parsed.playerIndex === "number" ? parsed.playerIndex : undefined,
    };
  } catch {
    return null;
  }
}

function readStoredMapTheme(): MapTheme {
  try {
    const value = localStorage.getItem(MAP_THEME_STORAGE_KEY);
    return value === "day" ? "day" : "night";
  } catch {
    return "night";
  }
}

export default function PlayApp() {
  const { roomCode: roomCodeParam } = useParams<{ roomCode: string }>();
  const urlRoomCode = normalizePathRoomCode(roomCodeParam);
  const navigate = useNavigate();
  const location = useLocation();
  const urlRoomRef = useRef(urlRoomCode);
  urlRoomRef.current = urlRoomCode;
  const isSpectatePath = location.pathname.toLowerCase().startsWith("/spectate/");
  const urlIsSpectatePathRef = useRef(isSpectatePath);
  urlIsSpectatePathRef.current = isSpectatePath;

  const [socketBootId, setSocketBootId] = useState(0);
  const socketRef = useRef<Socket | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);

  const [roomCode, setRoomCode] = useState("");
  const [playerSecret, setPlayerSecret] = useState("");
  const [playerIndex, setPlayerIndex] = useState<number | null>(null);
  const [isSpectator, setIsSpectator] = useState(false);
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [playerNames, setPlayerNames] = useState<string[]>([]);
  const [playerIsBot, setPlayerIsBot] = useState<boolean[]>([]);
  const [playerBotDifficulty, setPlayerBotDifficulty] = useState<
    (BotDifficulty | null)[]
  >([]);
  const [playerColorIndices, setPlayerColorIndices] = useState<PlayerColorIndex[]>([]);
  const [playerHandSizes, setPlayerHandSizes] = useState<number[]>([]);
  const [playerDevCounts, setPlayerDevCounts] = useState<number[]>([]);
  const [lastAction, setLastAction] = useState<ActionHint | null>(null);
  const [aiBotAvailable, setAiBotAvailable] = useState(false);
  const [name, setName] = useState(() => readStoredPlayerName() ?? generateRandomName());
  const [mapTheme, setMapTheme] = useState<MapTheme>(() => readStoredMapTheme());
  const mobileView = useMobileView();
  const [joinCode, setJoinCode] = useState("");
  const [game, setGame] = useState<GameState | null>(null);
  const [version, setVersion] = useState(0);
  const [startCount, setStartCount] = useState<PlayerCount>(4);
  const [victoryPointsToWin, setVictoryPointsToWin] = useState<number>(10);
  const [beginnerMap, setBeginnerMap] = useState(false);
  const [crazyNumbers, setCrazyNumbers] = useState(false);
  const [crazyNumbersEvery, setCrazyNumbersEvery] = useState(3);
  const [gameMode, setGameMode] = useState<GameMode>("base");
  const [fogVisibility, setFogVisibility] = useState<FogVisibility>("shared");
  const [fogCoverage, setFogCoverage] = useState<FogCoverage>("rim");
  const [mapVariant, setMapVariant] = useState<MapVariant>("standard");
  const [terrainMode, setTerrainMode] = useState<TerrainMode>("random");
  const [roomRollPhaseSecondsPerTurn, setRoomRollPhaseSecondsPerTurn] = useState<number | null>(
    null,
  );
  const [roomMainPhaseSecondsPerTurn, setRoomMainPhaseSecondsPerTurn] = useState<number | null>(
    null,
  );
  const [rollTimerDeadlineMs, setRollTimerDeadlineMs] = useState<number | null>(null);
  const [rollTimerPausedLeftMs, setRollTimerPausedLeftMs] = useState<number | null>(null);
  const [mainTimerDeadlineMs, setMainTimerDeadlineMs] = useState<number | null>(null);
  const [mainTimerPausedLeftMs, setMainTimerPausedLeftMs] = useState<number | null>(null);
  const [roomDiscardPhaseSecondsPerTurn, setRoomDiscardPhaseSecondsPerTurn] = useState<
    number | null
  >(null);
  const [discardTimerDeadlineMs, setDiscardTimerDeadlineMs] = useState<number | null>(null);
  const [discardTimerPausedLeftMs, setDiscardTimerPausedLeftMs] = useState<number | null>(null);
  const [matchStartedAtMs, setMatchStartedAtMs] = useState<number | null>(null);
  const [matchEndedAtMs, setMatchEndedAtMs] = useState<number | null>(null);
  const [roomPublic, setRoomPublic] = useState(false);
  const [createAsPublic, setCreateAsPublic] = useState(false);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [totalPlayersOverall, setTotalPlayersOverall] = useState(0);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  /** Room code we have emitted JOIN_ROOM for but not yet received JOINED (avoids flashing join gate after home join). */
  const [pendingJoinTo, setPendingJoinTo] = useState<string | null>(null);
  const pendingJoinToRef = useRef<string | null>(null);
  pendingJoinToRef.current = pendingJoinTo;
  const [actionMode, setActionMode] = useState<"road" | "settlement" | "city" | null>(null);
  const [monoPick, setMonoPick] = useState<Resource>("wood");
  const [tradeTo, setTradeTo] = useState<number>(-1);
  const [tradeGive, setTradeGive] = useState(emptyResourceBag);
  const [tradeWant, setTradeWant] = useState(emptyResourceBag);
  const [discardDraft, setDiscardDraft] = useState(emptyResourceBag);
  const [yop, setYop] = useState<[Resource, Resource]>(["wheat", "wheat"]);
  const [gameLog, setGameLog] = useState<LogEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatEntry[]>([]);
  const [winEndModalDismissed, setWinEndModalDismissed] = useState(false);
  const prevGameRef = useRef<GameState | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const boardSvgRef = useRef<SVGSVGElement>(null);
  const boardDraggingRef = useRef(false);
  const pendingGameRef = useRef<GameState | null>(null);
  gameRef.current = game;
  const prevBuildCountsRef = useRef<{
    v: number;
    roads: number;
    settlements: number;
    cities: number;
  } | null>(null);
  const [gameVisualDeltas, setGameVisualDeltas] = useState<GameVisualDeltas>(emptyGameVisualDeltas);
  // "Crazy numbers" reshuffle animation. Persistent (never cleared): `seq` is
  // the game version at the last reshuffle — used as a remount nonce so the
  // chit animation replays once per reshuffle and not on unrelated updates.
  const [reshuffleAnim, setReshuffleAnim] = useState<{
    seq: number;
    kind: ChitAnimKind;
    /** Set for the "swap" animation — sources[h] = hex this chit's number came from. */
    sources?: number[];
  } | null>(null);
  // Knight-play flourish trigger — set when a `playKnight` ActionHint arrives,
  // cleared when the overlay finishes its flight.
  const [knightFlight, setKnightFlight] = useState<{
    player: number;
    targetHex: number;
    version: number;
  } | null>(null);
  // One-shot overlay triggers — non-null while the overlay animates, the
  // overlay clears via onDone. The numeric value is a re-mount nonce so
  // back-to-back triggers replay cleanly.
  const [yourTurnFlash, setYourTurnFlash] = useState<number | null>(null);
  const [phaseSweep, setPhaseSweep] = useState<{ label: string; trigger: number } | null>(null);
  const [matchStart, setMatchStart] = useState<number | null>(null);
  const [citySparkle, setCitySparkle] = useState<{ vertex: number; version: number } | null>(
    null,
  );
  const [devCardReveal, setDevCardReveal] = useState<{
    devKind: DevCardKind;
    version: number;
  } | null>(null);
  const [devCardPlay, setDevCardPlay] = useState<DevCardPlayTrigger | null>(null);
  const [awardTakeover, setAwardTakeover] = useState<AwardTakeoverTrigger | null>(null);
  /** Holds the "you/X wins!" pre-modal banner; cleared after the delay so the modal can take over. */
  const [winOverlay, setWinOverlay] = useState<{
    winnerName: string;
    version: number;
    youWon: boolean;
  } | null>(null);
  /**
   * Latched at the moment we detect a winner so the win banner can wait for any
   * dev-card / award / card-flight animations from the winning play to finish
   * before the banner (and the modal that follows it) takes over the screen.
   */
  const [pendingWinner, setPendingWinner] = useState<{
    winner: number;
    viewerSeat: number;
    version: number;
  } | null>(null);
  /** False until the win-overlay's hold elapses, gating when the win modal is allowed to mount. */
  const [winModalReady, setWinModalReady] = useState(false);
  const winOverlayTimerRef = useRef<number | null>(null);

  const winnerKey = game?.winner ?? null;
  useEffect(() => {
    // No winner yet (or game cleared): scrub all win-related state so the next
    // game starts fresh — the overlay/modal only matter when winner !== null.
    if (winnerKey === null) {
      if (winOverlayTimerRef.current != null) {
        window.clearTimeout(winOverlayTimerRef.current);
        winOverlayTimerRef.current = null;
      }
      setWinOverlay(null);
      setPendingWinner(null);
      setWinModalReady(false);
      setWinEndModalDismissed(false);
      return;
    }
    // Mid-game-join (no prior game state seen) — the diff effect can't catch a
    // null→non-null transition because there is no `prev`, so skip the overlay
    // and mount the modal immediately. Live-win cases always have a prev game
    // state, so the pendingWinner gate (further below) drives the
    // animations → overlay → timer → modal sequence and we must NOT flip the
    // ready flag here. Using `prevGameRef.current` rather than reading
    // `pendingWinner` avoids a stale-closure race where this effect was
    // scheduled before the layout-effect latched the pendingWinner.
    if (prevGameRef.current !== null) return;
    setWinModalReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winnerKey]);
  const yourTurnPrevRef = useRef<number | null>(null);
  const phaseSweepPrevRef = useRef<string | null>(null);
  const matchStartFiredRef = useRef(false);
  const cardFlights = useCardFlightManager();
  const visualDeltasTimeoutRef = useRef<number | null>(null);

  const [lobbyToast, setLobbyToast] = useState<{
    text: string;
    tone: "steal" | "error" | "info";
  } | null>(null);
  const lobbyToastTimeoutRef = useRef<number | null>(null);

  const dismissLobbyToast = useCallback(() => {
    if (lobbyToastTimeoutRef.current != null) {
      window.clearTimeout(lobbyToastTimeoutRef.current);
      lobbyToastTimeoutRef.current = null;
    }
    setLobbyToast(null);
  }, []);

  const showLobbyToast = useCallback((text: string, tone: "steal" | "error" | "info" = "error") => {
    if (lobbyToastTimeoutRef.current != null) {
      window.clearTimeout(lobbyToastTimeoutRef.current);
      lobbyToastTimeoutRef.current = null;
    }
    setLobbyToast({ text, tone });
    lobbyToastTimeoutRef.current = window.setTimeout(() => {
      setLobbyToast(null);
      lobbyToastTimeoutRef.current = null;
    }, 5200);
  }, []);

  const showLobbyToastRef = useRef(showLobbyToast);
  showLobbyToastRef.current = showLobbyToast;

  useEffect(() => {
    try {
      const t = name.trim();
      if (t) localStorage.setItem(PLAYER_NAME_STORAGE_KEY, t);
      else localStorage.removeItem(PLAYER_NAME_STORAGE_KEY);
    } catch {
      // ignore quota / private mode
    }
  }, [name]);

  useEffect(() => {
    try {
      localStorage.setItem(MAP_THEME_STORAGE_KEY, mapTheme);
    } catch {}
  }, [mapTheme]);

  const clearRoomSessionState = useCallback(() => {
    if (winOverlayTimerRef.current != null) {
      window.clearTimeout(winOverlayTimerRef.current);
      winOverlayTimerRef.current = null;
    }
    setWinOverlay(null);
    setPendingWinner(null);
    setWinModalReady(false);
    setRoomCode("");
    setPlayerSecret("");
    setPlayerIndex(null);
    setIsSpectator(false);
    setSpectatorCount(0);
    setPlayerNames([]);
    setPlayerIsBot([]);
    setPlayerBotDifficulty([]);
    setPlayerColorIndices([]);
    setPlayerHandSizes([]);
    setPlayerDevCounts([]);
    setLastAction(null);
    setJoinCode("");
    setGame(null);
    setVersion(0);
    setRoomPublic(false);
    setRoomRollPhaseSecondsPerTurn(null);
    setRoomMainPhaseSecondsPerTurn(null);
    setRollTimerDeadlineMs(null);
    setRollTimerPausedLeftMs(null);
    setMainTimerDeadlineMs(null);
    setMainTimerPausedLeftMs(null);
    setRoomDiscardPhaseSecondsPerTurn(null);
    setDiscardTimerDeadlineMs(null);
    setDiscardTimerPausedLeftMs(null);
    setGameLog([]);
    setChatMessages([]);
    setActionMode(null);
    setLobbyError(null);
  }, []);

  const resetConnectionFromRoom = useCallback(() => {
    localStorage.removeItem("catanSession");
    localStorage.removeItem("catanSpectateSession");
    setPendingJoinTo(null);
    clearRoomSessionState();
    socketRef.current?.disconnect();
    setSocketBootId((x) => x + 1);
  }, [clearRoomSessionState]);

  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  /** Skip URL effect once after intentional Leave (avoids race with stale roomCode on `/`). */
  const skipHomeUrlSyncRef = useRef(false);

  const appendLogEntries = useCallback((entries: LogEntry[]) => {
    if (entries.length === 0) return;
    setGameLog((prev) => [...prev, ...entries].slice(-280));
  }, []);
  const appendLogEntriesRef = useRef(appendLogEntries);
  appendLogEntriesRef.current = appendLogEntries;

  const roomCodeRef = useRef("");
  roomCodeRef.current = roomCode;

  const pushServerErrorLog = useCallback(
    (text: string) => {
      appendLogEntries([
        {
          id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          at: Date.now(),
          parts: [{ kind: "text", text }],
          tone: "error",
        },
      ]);
    },
    [appendLogEntries],
  );
  const pushServerErrorLogRef = useRef(pushServerErrorLog);
  pushServerErrorLogRef.current = pushServerErrorLog;

  const send = useCallback(
    (cmd: GameCommand) => {
      if (!socket) return;
      socket.emit("msg", { type: "COMMAND", command: cmd });
    },
    [socket],
  );

  const emitSetPlayerColor = useCallback(
    (colorIndex: PlayerColorIndex) => {
      if (!socket) return;
      socket.emit("msg", { type: "SET_PLAYER_COLOR", colorIndex });
    },
    [socket],
  );

  const emitAddBot = useCallback(
    (difficulty: BotDifficulty) => {
      if (!socket) return;
      socket.emit("msg", { type: "ADD_BOT", difficulty });
    },
    [socket],
  );

  const emitSetBotLobby = useCallback(
    (
      botPlayerIndex: number,
      name: string,
      colorIndex: PlayerColorIndex,
      difficulty: BotDifficulty,
    ) => {
      if (!socket) return;
      const n = name.trim().slice(0, 48);
      if (!n) return;
      socket.emit("msg", {
        type: "SET_BOT_LOBBY",
        botPlayerIndex,
        name: n,
        colorIndex,
        difficulty,
      });
    },
    [socket],
  );

  const sendChat = useCallback(
    (text: string) => {
      if (!socket) return;
      const t = text.trim();
      if (!t) return;
      socket.emit("msg", { type: "CHAT", text: t.slice(0, 500) });
    },
    [socket],
  );

  const handleStartCountChange = useCallback(
    (v: PlayerCount) => {
      setStartCount(v);
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", { type: "SET_ROOM_EXPECTED_PLAYERS", expectedPlayerCount: v });
      }
    },
    [socket, roomCode, playerIndex, game],
  );

  const handleVictoryPointsToWinChange = useCallback(
    (v: number) => {
      setVictoryPointsToWin(v);
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", { type: "SET_ROOM_VICTORY_POINTS_TO_WIN", victoryPointsToWin: v });
      }
    },
    [socket, roomCode, playerIndex, game],
  );

  const handleGameModeChange = useCallback(
    (v: GameMode) => {
      setGameMode(v);
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", { type: "SET_ROOM_GAME_MODE", gameMode: v });
      }
    },
    [socket, roomCode, playerIndex, game],
  );

  const handleFogVisibilityChange = useCallback(
    (v: FogVisibility) => {
      setFogVisibility(v);
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", { type: "SET_ROOM_FOG_VISIBILITY", fogVisibility: v });
      }
    },
    [socket, roomCode, playerIndex, game],
  );

  const handleFogCoverageChange = useCallback(
    (v: FogCoverage) => {
      setFogCoverage(v);
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", { type: "SET_ROOM_FOG_COVERAGE", fogCoverage: v });
      }
    },
    [socket, roomCode, playerIndex, game],
  );

  const handleMapVariantChange = useCallback(
    (v: MapVariant) => {
      setMapVariant(v);
      // A smaller map may not seat the current player count — clamp it.
      setStartCount((c) => (c > MAP_MAX_PLAYERS[v] ? MAP_MAX_PLAYERS[v] : c));
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", { type: "SET_ROOM_MAP_VARIANT", mapVariant: v });
      }
    },
    [socket, roomCode, playerIndex, game],
  );

  const handleTerrainModeChange = useCallback(
    (v: TerrainMode) => {
      setTerrainMode(v);
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", { type: "SET_ROOM_TERRAIN_MODE", terrainMode: v });
      }
    },
    [socket, roomCode, playerIndex, game],
  );

  const handleCrazyNumbersChange = useCallback(
    (on: boolean) => {
      setCrazyNumbers(on);
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", {
          type: "SET_ROOM_CRAZY_NUMBERS",
          crazyNumbers: on,
          crazyNumbersEvery,
        });
      }
    },
    [socket, roomCode, playerIndex, game, crazyNumbersEvery],
  );

  const handleCrazyNumbersEveryChange = useCallback(
    (v: number) => {
      setCrazyNumbersEvery(v);
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", {
          type: "SET_ROOM_CRAZY_NUMBERS",
          crazyNumbers,
          crazyNumbersEvery: v,
        });
      }
    },
    [socket, roomCode, playerIndex, game, crazyNumbers],
  );

  const emitPhaseTimers = useCallback(
    (roll: number | null, main: number | null, discard: number | null) => {
      if (socket && roomCode && playerIndex === 0 && !game) {
        socket.emit("msg", {
          type: "SET_ROOM_PHASE_TIMERS",
          rollPhaseSecondsPerTurn: roll,
          mainPhaseSecondsPerTurn: main,
          discardPhaseSecondsPerTurn: discard,
        });
      }
    },
    [socket, roomCode, playerIndex, game],
  );

  const handleRoomRollPhaseSecondsChange = useCallback(
    (roll: number | null) => {
      setRoomRollPhaseSecondsPerTurn(roll);
      emitPhaseTimers(roll, roomMainPhaseSecondsPerTurn, roomDiscardPhaseSecondsPerTurn);
    },
    [emitPhaseTimers, roomMainPhaseSecondsPerTurn, roomDiscardPhaseSecondsPerTurn],
  );

  const handleRoomMainPhaseSecondsChange = useCallback(
    (main: number | null) => {
      setRoomMainPhaseSecondsPerTurn(main);
      emitPhaseTimers(roomRollPhaseSecondsPerTurn, main, roomDiscardPhaseSecondsPerTurn);
    },
    [emitPhaseTimers, roomRollPhaseSecondsPerTurn, roomDiscardPhaseSecondsPerTurn],
  );

  const handleRoomDiscardPhaseSecondsChange = useCallback(
    (discard: number | null) => {
      setRoomDiscardPhaseSecondsPerTurn(discard);
      emitPhaseTimers(roomRollPhaseSecondsPerTurn, roomMainPhaseSecondsPerTurn, discard);
    },
    [emitPhaseTimers, roomRollPhaseSecondsPerTurn, roomMainPhaseSecondsPerTurn],
  );

  const tryStartGameFromLobby = useCallback(() => {
    if (playerNames.length < startCount) {
      showLobbyToast(
        `Need ${startCount} players in the room to start (${playerNames.length} joined).`,
        "error",
      );
      return;
    }
    send({
      type: "START_GAME",
      playerCount: startCount,
      beginnerMap,
      crazyNumbersEvery: crazyNumbers ? crazyNumbersEvery : 0,
      gameMode,
      fogVisibility,
      fogCoverage,
      mapVariant,
      terrainMode,
      boardSeed: Date.now(),
      victoryPointsToWin,
      rollPhaseSecondsPerTurn: roomRollPhaseSecondsPerTurn,
      mainPhaseSecondsPerTurn: roomMainPhaseSecondsPerTurn,
      discardPhaseSecondsPerTurn: roomDiscardPhaseSecondsPerTurn,
    });
  }, [
    playerNames.length,
    startCount,
    showLobbyToast,
    send,
    beginnerMap,
    crazyNumbers,
    crazyNumbersEvery,
    gameMode,
    fogVisibility,
    fogCoverage,
    mapVariant,
    terrainMode,
    victoryPointsToWin,
    roomRollPhaseSecondsPerTurn,
    roomMainPhaseSecondsPerTurn,
    roomDiscardPhaseSecondsPerTurn,
  ]);

  const leaveRoom = useCallback(() => {
    const sock = socketRef.current;
    if (sock?.connected) {
      sock.emit("msg", isSpectator ? { type: "LEAVE_SPECTATE" } : { type: "LEAVE_ROOM" });
    }
    dismissLobbyToast();
    skipHomeUrlSyncRef.current = true;
    resetConnectionFromRoom();
    navigate("/", { replace: true });
    window.setTimeout(() => {
      skipHomeUrlSyncRef.current = false;
    }, 0);
  }, [resetConnectionFromRoom, navigate, dismissLobbyToast, isSpectator]);

  useEffect(() => {
    setLobbyError(null);
    setPendingJoinTo((p) => {
      if (!p || !urlRoomCode) return p;
      return p === urlRoomCode.toUpperCase() ? p : null;
    });
  }, [urlRoomCode]);

  useEffect(() => {
    if (!urlRoomCode || !roomCode) return;
    if (roomCode.toUpperCase() === urlRoomCode) return;
    resetConnectionFromRoom();
  }, [urlRoomCode, roomCode, resetConnectionFromRoom]);

  /** Keep URL aligned with session, or drop session when user navigates to `/` while still joined. */
  useEffect(() => {
    if (skipHomeUrlSyncRef.current) return;
    if (!roomCode) return;
    const target = isSpectator ? `/spectate/${roomCode}` : `/room/${roomCode}`;
    if (location.pathname === target) return;
    if (location.pathname === "/") {
      if (isSpectator) {
        socketRef.current?.emit("msg", { type: "LEAVE_SPECTATE" });
      }
      resetConnectionFromRoom();
      return;
    }
    navigate(target, { replace: true });
  }, [roomCode, isSpectator, location.pathname, navigate, resetConnectionFromRoom]);

  useEffect(() => {
    if (playerIndex === null || !game) return;
    const others = Array.from({ length: game.playerCount }, (_, p) => p).filter(
      (p) => p !== playerIndex,
    );
    if (tradeTo !== -1 && others.length > 0 && !others.includes(tradeTo)) setTradeTo(others[0]!);
  }, [game, playerIndex, tradeTo]);

  useEffect(() => {
    const s = io(SOCKET_URL ?? window.location.origin, { transports: ["websocket", "polling"] });
    socketRef.current = s;
    setSocket(s);

    let spectateTimeoutHandle: number | null = null;

    const tryReconnect = () => {
      const saved = readStoredCatanSession();
      const pathRoom = urlRoomRef.current;
      if (saved && (!pathRoom || saved.roomCode === pathRoom)) {
        s.emit("msg", {
          type: "RECONNECT",
          roomCode: saved.roomCode,
          playerSecret: saved.playerSecret,
        });
        return;
      }
      if (urlIsSpectatePathRef.current && pathRoom) {
        s.emit("msg", { type: "SPECTATE_ROOM", roomCode: pathRoom });
        if (spectateTimeoutHandle != null) window.clearTimeout(spectateTimeoutHandle);
        spectateTimeoutHandle = window.setTimeout(() => {
          spectateTimeoutHandle = null;
          if (!roomCodeRef.current) {
            showLobbyToastRef.current(
              "Spectating is unavailable on this server.",
              "error",
            );
            navigateRef.current("/", { replace: true });
          }
        }, 5000);
      }
    };

    s.on("connect", tryReconnect);

    const clearSpectateTimeout = () => {
      if (spectateTimeoutHandle != null) {
        window.clearTimeout(spectateTimeoutHandle);
        spectateTimeoutHandle = null;
      }
    };

    s.on("msg", (m: WireServerMessage) => {
      if (m.type === "ROOM_STATUS") {
        const pathRoom = urlRoomRef.current;
        if (!pathRoom || m.roomCode.toUpperCase() !== pathRoom) return;
        if (m.status === "open") return;
        if (m.status === "started") {
          const saved = readStoredCatanSession();
          const code = m.roomCode.toUpperCase();
          if (saved && saved.roomCode === code) {
            setPendingJoinTo(null);
            setLobbyError(null);
            s.emit("msg", {
              type: "RECONNECT",
              roomCode: saved.roomCode,
              playerSecret: saved.playerSecret,
            });
            return;
          }
          setPendingJoinTo(null);
          setLobbyError(null);
          navigateRef.current(`/spectate/${code}`, { replace: true });
          return;
        }
        const msg =
          m.status === "not_found"
            ? "No room exists with that code."
            : "This lobby is full.";
        showLobbyToastRef.current(msg, "error");
        setPendingJoinTo(null);
        setLobbyError(null);
        navigateRef.current("/", { replace: true });
        return;
      }
      if (m.type === "KICKED") {
        showLobbyToastRef.current(
          m.message || "You were removed from the room by the host.",
          "error",
        );
        resetConnectionFromRoom();
        navigateRef.current("/", { replace: true });
        return;
      }
      if (m.type === "PLAYER_PRESENCE") {
        const label = m.playerName.trim() || `Player ${m.playerIndex}`;
        let line: string;
        if (m.event === "disconnected") line = `${label} disconnected.`;
        else if (m.event === "reconnected") line = `${label} reconnected.`;
        else if (m.reason === "kick") line = `${label} was removed by the host.`;
        else line = `${label} left the lobby.`;

        if (gameRef.current) {
          appendLogEntriesRef.current([
            {
              id: `presence-${m.event}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
              at: Date.now(),
              parts: [{ kind: "text", text: line }],
              tone: "info",
            },
          ]);
        } else if (roomCodeRef.current) {
          showLobbyToastRef.current(line, "info");
        }
        return;
      }
      if (m.type === "ERROR") {
        const pendingTarget = pendingJoinToRef.current;
        setPendingJoinTo(null);
        clearSpectateTimeout();
        // The match a user tried to join just started — silently redirect them
        // to spectate it instead of bouncing back to the lobby with an error.
        if (m.code === "MATCH_IN_PROGRESS") {
          const target = (pendingTarget ?? urlRoomRef.current ?? "").toUpperCase();
          const saved = readStoredCatanSession();
          if (saved && saved.roomCode === target) {
            setLobbyError(null);
            s.emit("msg", {
              type: "RECONNECT",
              roomCode: saved.roomCode,
              playerSecret: saved.playerSecret,
            });
            return;
          }
          if (target) {
            setLobbyError(null);
            navigateRef.current(`/spectate/${target}`, { replace: true });
            return;
          }
        }
        if (m.code === "ALREADY_PLAYER") {
          const saved = readStoredCatanSession();
          const target = (pendingTarget ?? urlRoomRef.current ?? saved?.roomCode ?? "").toUpperCase();
          if (saved && (!target || saved.roomCode === target)) {
            setLobbyError(null);
            s.emit("msg", {
              type: "RECONNECT",
              roomCode: saved.roomCode,
              playerSecret: saved.playerSecret,
            });
            navigateRef.current(`/room/${saved.roomCode}`, { replace: true });
            return;
          }
        }
        if (
          urlIsSpectatePathRef.current &&
          (m.code === "SPECTATE_FULL" || m.code === "ROOM_NOT_FOUND")
        ) {
          showLobbyToastRef.current(m.message, "error");
          navigateRef.current("/", { replace: true });
          return;
        }
        if (
          !gameRef.current &&
          (m.code === "NOT_IN_ROOM" || m.code === "ROOM_NOT_FOUND")
        ) {
          const saved = readStoredCatanSession();
          const pathRoom = urlRoomRef.current;
          if (saved && (!pathRoom || saved.roomCode === pathRoom)) {
            localStorage.removeItem("catanSession");
          }
        }
        if (!gameRef.current) setLobbyError(`${m.code}: ${m.message}`);
        else pushServerErrorLogRef.current(`${m.code}: ${m.message}`);
        return;
      }
      if (m.type === "JOINED") {
        flushSync(() => {
          setPendingJoinTo(null);
          setLobbyError(null);
          setRoomCode(m.roomCode);
          setPlayerSecret(m.playerSecret);
          setPlayerIndex(m.playerIndex);
          setIsSpectator(false);
        });
        localStorage.setItem(
          "catanSession",
          JSON.stringify({
            roomCode: m.roomCode,
            playerSecret: m.playerSecret,
            playerIndex: m.playerIndex,
          }),
        );
        localStorage.removeItem("catanSpectateSession");
        navigateRef.current(`/room/${m.roomCode}`, { replace: true });
      }
      if (m.type === "SPECTATING") {
        clearSpectateTimeout();
        flushSync(() => {
          setPendingJoinTo(null);
          setLobbyError(null);
          setRoomCode(m.roomCode);
          setPlayerSecret("");
          setPlayerIndex(null);
          setIsSpectator(true);
          setSpectatorCount(m.spectatorCount);
        });
        try {
          localStorage.setItem(
            "catanSpectateSession",
            JSON.stringify({ roomCode: m.roomCode }),
          );
        } catch {}
        navigateRef.current(`/spectate/${m.roomCode}`, { replace: true });
        return;
      }
      if (m.type === "SPECTATE_LEFT") {
        clearSpectateTimeout();
        localStorage.removeItem("catanSpectateSession");
        clearRoomSessionState();
        navigateRef.current("/", { replace: true });
        return;
      }
      if (m.type === "PUBLIC_ROOMS") {
        setPublicRooms(m.rooms);
        setTotalPlayersOverall(m.totalPlayers);
        return;
      }
      if (m.type === "CHAT_MESSAGE") {
        setChatMessages((prev) =>
          [
            ...prev,
            {
              id: `chat-${m.at}-${Math.random().toString(36).slice(2, 10)}`,
              playerIndex: m.playerIndex,
              playerName: m.playerName,
              text: m.text,
              at: m.at,
            },
          ].slice(-120),
        );
        return;
      }
      if (m.type === "STATE") {
        setVersion(m.version);
        if (typeof m.spectatorCount === "number") setSpectatorCount(m.spectatorCount);
        if (m.isSpectatorView) setIsSpectator(true);
        if (Array.isArray(m.playerNames)) setPlayerNames(m.playerNames);
        if (
          Array.isArray(m.playerIsBot) &&
          Array.isArray(m.playerNames) &&
          m.playerIsBot.length === m.playerNames.length
        ) {
          setPlayerIsBot(m.playerIsBot);
        } else if (Array.isArray(m.playerNames)) {
          setPlayerIsBot(m.playerNames.map(() => false));
        }
        if (
          Array.isArray(m.playerBotDifficulty) &&
          Array.isArray(m.playerNames) &&
          m.playerBotDifficulty.length === m.playerNames.length
        ) {
          setPlayerBotDifficulty(
            m.playerBotDifficulty as (BotDifficulty | null)[],
          );
        } else if (Array.isArray(m.playerNames)) {
          setPlayerBotDifficulty(m.playerNames.map(() => null));
        }
        if (Array.isArray(m.playerColorIndices)) {
          setPlayerColorIndices(m.playerColorIndices as PlayerColorIndex[]);
        }
        if (Array.isArray(m.playerHandSizes)) {
          setPlayerHandSizes(m.playerHandSizes);
        }
        if (Array.isArray(m.playerDevCounts)) {
          setPlayerDevCounts(m.playerDevCounts);
        }
        setLastAction(m.lastAction ?? null);
        if (typeof m.aiBotAvailable === "boolean") {
          setAiBotAvailable(m.aiBotAvailable);
        }
        if (typeof m.roomPublic === "boolean") setRoomPublic(m.roomPublic);
        if (
          typeof m.roomExpectedPlayers === "number" &&
          m.roomExpectedPlayers >= 2 &&
          m.roomExpectedPlayers <= 8
        ) {
          setStartCount(m.roomExpectedPlayers);
        }
        if (typeof m.roomCrazyNumbers === "boolean") {
          setCrazyNumbers(m.roomCrazyNumbers);
        }
        if (
          typeof m.roomCrazyNumbersEvery === "number" &&
          Number.isFinite(m.roomCrazyNumbersEvery) &&
          m.roomCrazyNumbersEvery >= 1
        ) {
          setCrazyNumbersEvery(Math.round(m.roomCrazyNumbersEvery));
        }
        if (
          typeof m.roomVictoryPointsToWin === "number" &&
          Number.isFinite(m.roomVictoryPointsToWin)
        ) {
          setVictoryPointsToWin(m.roomVictoryPointsToWin);
        }
        if (m.roomGameMode && GAME_MODES.includes(m.roomGameMode)) {
          setGameMode(m.roomGameMode);
        }
        if (m.roomFogVisibility && FOG_VISIBILITIES.includes(m.roomFogVisibility)) {
          setFogVisibility(m.roomFogVisibility);
        }
        if (m.roomFogCoverage && FOG_COVERAGES.includes(m.roomFogCoverage)) {
          setFogCoverage(m.roomFogCoverage);
        }
        if (m.roomMapVariant && MAP_VARIANTS.includes(m.roomMapVariant)) {
          setMapVariant(m.roomMapVariant);
        }
        if (m.roomTerrainMode && TERRAIN_MODES.includes(m.roomTerrainMode)) {
          setTerrainMode(m.roomTerrainMode);
        }
        if (m.roomRollPhaseSecondsPerTurn !== undefined) {
          setRoomRollPhaseSecondsPerTurn(m.roomRollPhaseSecondsPerTurn);
        }
        if (m.roomMainPhaseSecondsPerTurn !== undefined) {
          setRoomMainPhaseSecondsPerTurn(m.roomMainPhaseSecondsPerTurn);
        }
        if (m.roomDiscardPhaseSecondsPerTurn !== undefined) {
          setRoomDiscardPhaseSecondsPerTurn(m.roomDiscardPhaseSecondsPerTurn);
        }
        if (m.state) {
          const nextGame = gameStateFromJson(m.state as SerializedGameState);
          if (boardDraggingRef.current) {
            pendingGameRef.current = nextGame;
          } else {
            setGame(nextGame);
          }
          const rollOn = m.roomRollPhaseSecondsPerTurn != null && m.roomRollPhaseSecondsPerTurn > 0;
          const mainOn = m.roomMainPhaseSecondsPerTurn != null && m.roomMainPhaseSecondsPerTurn > 0;
          const discardOn =
            m.roomDiscardPhaseSecondsPerTurn != null && m.roomDiscardPhaseSecondsPerTurn > 0;
          setRollTimerDeadlineMs(rollOn ? (m.rollTimerDeadlineMs ?? null) : null);
          setRollTimerPausedLeftMs(rollOn ? (m.rollTimerPausedLeftMs ?? null) : null);
          setMainTimerDeadlineMs(mainOn ? (m.mainTimerDeadlineMs ?? null) : null);
          setMainTimerPausedLeftMs(mainOn ? (m.mainTimerPausedLeftMs ?? null) : null);
          setDiscardTimerDeadlineMs(discardOn ? (m.discardTimerDeadlineMs ?? null) : null);
          setDiscardTimerPausedLeftMs(discardOn ? (m.discardTimerPausedLeftMs ?? null) : null);
          setMatchStartedAtMs(m.matchStartedAtMs ?? null);
          setMatchEndedAtMs(m.matchEndedAtMs ?? null);
        } else {
          setGame(null);
          setRollTimerDeadlineMs(null);
          setRollTimerPausedLeftMs(null);
          setMainTimerDeadlineMs(null);
          setMainTimerPausedLeftMs(null);
          setDiscardTimerDeadlineMs(null);
          setDiscardTimerPausedLeftMs(null);
          setMatchStartedAtMs(null);
          setMatchEndedAtMs(null);
        }
      }
    });

    return () => {
      clearSpectateTimeout();
      s.removeAllListeners();
      socketRef.current = null;
      setSocket(null);
      s.disconnect();
    };
  }, [socketBootId]);

  useEffect(() => {
    return () => {
      if (winOverlayTimerRef.current != null) {
        window.clearTimeout(winOverlayTimerRef.current);
        winOverlayTimerRef.current = null;
      }
      if (lobbyToastTimeoutRef.current != null) {
        window.clearTimeout(lobbyToastTimeoutRef.current);
        lobbyToastTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!socket || roomCode || game) return;
    if (location.pathname !== "/") return;
    const tick = () => socket.emit("msg", { type: "LIST_PUBLIC_ROOMS" });
    tick();
    const id = window.setInterval(tick, 4000);
    return () => window.clearInterval(id);
  }, [socket, roomCode, game, location.pathname]);

  const isHost = useMemo(() => {
    if (!socket || !roomCode || !playerSecret || playerIndex !== 0) return false;
    return true;
  }, [socket, roomCode, playerSecret, playerIndex]);

  const active = game && playerIndex !== null && game.activePlayer === playerIndex;

  const matchDurationLabel = useMatchDuration(game, matchStartedAtMs, matchEndedAtMs);

  useEffect(() => {
    if (!game || playerIndex === null) {
      prevBuildCountsRef.current = null;
      return;
    }
    const p = playerIndex;
    const cur = {
      v: game.version,
      roads: game.roadsBuilt[p]!,
      settlements: game.settlementsBuilt[p]!,
      cities: game.citiesBuilt[p]!,
    };
    if (!active || game.phase !== "MAIN") {
      setActionMode(null);
      prevBuildCountsRef.current = cur;
      return;
    }
    const prev = prevBuildCountsRef.current;
    prevBuildCountsRef.current = cur;
    if (!prev || prev.v === cur.v) return;
    if (actionMode === "road" && cur.roads > prev.roads) setActionMode(null);
    else if (actionMode === "settlement" && cur.settlements > prev.settlements) setActionMode(null);
    else if (actionMode === "city" && cur.cities > prev.cities) setActionMode(null);
  }, [game, playerIndex, active, actionMode]);

  useEffect(() => {
    if (game?.phase !== "ENDED") setWinEndModalDismissed(false);
  }, [game?.phase]);

  const stableHv = useRef<Set<number>>(new Set());
  const stableHe = useRef<Set<number>>(new Set());
  const stableHh = useRef<Set<number>>(new Set());

  const { hv, he, hh } = useMemo(() => {
    const v = new Set<number>();
    const e = new Set<number>();
    const h = new Set<number>();
    if (game && playerIndex !== null && active) {
      const g = game;
      const p = playerIndex;
      if (g.phase === "SETUP_R1_SETTLEMENT" || g.phase === "SETUP_R2_SETTLEMENT") {
        legalSettlementVertices(g.graph, g.settlements, g.cities, g.roads, p, false).forEach((x) =>
          v.add(x),
        );
      } else if (g.phase === "SETUP_R1_ROAD" || g.phase === "SETUP_R2_ROAD") {
        if (g.lastSettlementVertex !== null)
          legalRoadEdges(
            g.graph,
            p,
            g.roads,
            g.settlements,
            g.cities,
            g.lastSettlementVertex,
          ).forEach((x) => e.add(x));
      } else if (g.phase === "ROBBER_MOVE") {
        for (let i = 0; i < g.graph.hexCount; i++) if (i !== g.robberHex) h.add(i);
      } else if (g.phase === "MAIN" || g.phase === "ROAD_BUILDING") {
        if (actionMode === "settlement") {
          if (canPay(g.resources[p], COST_SETTLEMENT) && g.settlementsBuilt[p] < 5) {
            legalSettlementVertices(g.graph, g.settlements, g.cities, g.roads, p, true).forEach(
              (x) => v.add(x),
            );
          }
        } else if (actionMode === "road" || g.phase === "ROAD_BUILDING") {
          const setupV = null;
          const legalE = legalRoadEdges(g.graph, p, g.roads, g.settlements, g.cities, setupV);
          const payRoad =
            g.phase === "MAIN" ? canPay(g.resources[p], COST_ROAD) && g.roadsBuilt[p] < 15 : true;
          if (payRoad) legalE.forEach((x) => e.add(x));
        } else if (actionMode === "city") {
          if (canPay(g.resources[p], COST_CITY) && g.citiesBuilt[p] < 4) {
            g.settlements.forEach((pl, vx) => {
              if (pl === p) v.add(vx);
            });
          }
        }
      }
    }
    const sameSet = (a: Set<number>, b: Set<number>) => {
      if (a.size !== b.size) return false;
      for (const x of a) if (!b.has(x)) return false;
      return true;
    };
    if (!sameSet(stableHv.current, v)) stableHv.current = v;
    if (!sameSet(stableHe.current, e)) stableHe.current = e;
    if (!sameSet(stableHh.current, h)) stableHh.current = h;
    return { hv: stableHv.current, he: stableHe.current, hh: stableHh.current };
  }, [game, playerIndex, active, actionMode]);

  const stealTargets = useMemo(() => {
    if (!game || game.phase !== "ROBBER_STEAL" || playerIndex === null) return [] as number[];
    const hex = game.robberMovedTo ?? game.robberHex;
    return playersAdjacentToHex(game.graph, hex, game.settlements, game.cities, game.activePlayer);
  }, [game, playerIndex]);

  const discardNeed =
    game && playerIndex !== null && game.phase === "DISCARD"
      ? game.discardRequired.get(playerIndex)
      : undefined;

  useEffect(() => {
    if (discardNeed === undefined) {
      setDiscardDraft(emptyResourceBag());
    }
  }, [discardNeed]);

  const namesForRoster = useMemo(() => {
    if (!game) return [];
    return Array.from({ length: game.playerCount }, (_, i) => playerNames[i] ?? `Player ${i}`);
  }, [game, playerNames]);

  /** Manual overlay triggers wired into the DEV panel — bypass the game state
   *  entirely and just push synthetic data into the same setters the diff
   *  effect already uses, so we can QA every animation without engineering
   *  the matching real-game condition. */
  const animationTriggers = useMemo<AnimationTriggers>(
    () => ({
      matchStart: () => setMatchStart(Date.now()),
      yourTurnFlash: () => setYourTurnFlash(Date.now()),
      phaseSweep: (label) => setPhaseSweep({ label, trigger: Date.now() }),
      devCardReveal: (devKind) => setDevCardReveal({ devKind, version: Date.now() }),
      devCardPlay: (kind, picks) =>
        setDevCardPlay({
          kind,
          playerName: namesForRoster[playerIndex ?? 0] ?? `Player ${playerIndex ?? 0}`,
          resources: kind === "yop" ? (picks ?? ["wheat", "ore"]) : undefined,
          resource: kind === "monopoly" ? "wheat" : undefined,
          monopolyTotal: kind === "monopoly" ? 5 : undefined,
          version: Date.now(),
        }),
      monopolyPlay: (player, lostFrom) => {
        const stamp = Date.now();
        setDevCardPlay({
          kind: "monopoly",
          playerName: namesForRoster[player] ?? `Player ${player}`,
          resource: "wheat",
          monopolyTotal: lostFrom.length * 2,
          version: stamp,
        });
        // Match real monopoly plays — flight one card per opponent so the
        // banner is backed by actual card motion (computeGameVisualDeltas
        // collectMonopolyFromHint does the same on `lastAction.kind === "monopoly"`).
        const svg = boardSvgRef.current;
        const graph = game?.graph;
        if (!svg || !graph) return;
        const viewer = playerIndex ?? 0;
        const events: CardFlyEvent[] = lostFrom.flatMap((from, fi) =>
          [0, 1].map((k) => ({
            id: `dev-mono-${stamp}-${from}-${k}`,
            resource: "wheat" as const,
            from: { kind: "player" as const, player: from },
            to: { kind: "player" as const, player },
            delayMs: fi * 120 + k * 60,
            revealed: true,
          })),
        );
        cardFlights.enqueue(events, (ev) =>
          resolveFlightPoints(ev, { graph, svg, viewerIndex: viewer }),
        );
      },
      knightFlight: (player, targetHex) =>
        setKnightFlight({ player, targetHex, version: Date.now() }),
      citySparkle: (vertex) => setCitySparkle({ vertex, version: Date.now() }),
      awardTakeover: (award, to, from) =>
        setAwardTakeover({
          award,
          toName: namesForRoster[to] ?? `Player ${to}`,
          fromName: from === null ? null : (namesForRoster[from] ?? `Player ${from}`),
          version: Date.now(),
        }),
      winOverlay: (winner) => {
        setWinOverlay({
          winnerName: namesForRoster[winner] ?? `Player ${winner}`,
          version: Date.now(),
          youWon: winner === playerIndex,
        });
        // Dev-only: clear the overlay after the hold without flipping
        // `winModalReady`, so the stats modal doesn't pop on top of a live game.
        if (winOverlayTimerRef.current != null) {
          window.clearTimeout(winOverlayTimerRef.current);
        }
        winOverlayTimerRef.current = window.setTimeout(() => {
          setWinOverlay(null);
          winOverlayTimerRef.current = null;
        }, 3000);
      },
      reshuffleChits: (kind) => setReshuffleAnim({ seq: Date.now(), kind }),
      cardFlyDemo: () => {
        const seat = playerIndex ?? 0;
        const svg = boardSvgRef.current;
        const graph = game?.graph;
        if (!svg || !graph) return;
        const stamp = Date.now();
        const events: CardFlyEvent[] = RESOURCES.map((r, i) => ({
          id: `dev-fly-${stamp}-${r}`,
          resource: r,
          from: { kind: "bank" },
          to: { kind: "player", player: seat },
          delayMs: i * 90,
          revealed: true,
        }));
        cardFlights.enqueue(events, (ev) =>
          resolveFlightPoints(ev, { graph, svg, viewerIndex: seat }),
        );
      },
    }),
    [namesForRoster, playerIndex, cardFlights, game],
  );

  const lobbyPlayerIsBotPadded = useMemo(
    () => playerNames.map((_, i) => playerIsBot[i] ?? false),
    [playerNames, playerIsBot],
  );

  const lobbyPlayerBotDifficultyPadded = useMemo<(BotDifficulty | null)[]>(
    () =>
      playerNames.map((_, i) =>
        playerIsBot[i] ? (playerBotDifficulty[i] ?? "hard") : null,
      ),
    [playerNames, playerIsBot, playerBotDifficulty],
  );

  useEffect(() => {
    if (game) return;
    prevGameRef.current = null;
    setGameLog([]);
    if (visualDeltasTimeoutRef.current != null) {
      window.clearTimeout(visualDeltasTimeoutRef.current);
      visualDeltasTimeoutRef.current = null;
    }
    setGameVisualDeltas(emptyGameVisualDeltas());
  }, [game]);

  useEffect(() => {
    if (!game) return;
    if (playerIndex === null && !isSpectator) return;
    const viewerSeat = playerIndex ?? -1;
    const prev = prevGameRef.current;
    if (!prev) {
      prevGameRef.current = game;
      appendLogEntries([
        {
          id: `welcome-${game.version}`,
          at: Date.now(),
          parts: [
            {
              kind: "text",
              text: "Match connected — rolls, trades, and builds appear in the game log.",
            },
          ],
          tone: "info",
        },
      ]);
      return;
    }
    if (prev.version < game.version) {
      const newEntries = deriveGameLogEvents(prev, game, namesForRoster, viewerSeat, lastAction);
      appendLogEntries(newEntries);
    }
    prevGameRef.current = game;
  }, [game, playerIndex, isSpectator, namesForRoster, appendLogEntries, lastAction]);

  useLayoutEffect(() => {
    if (!game) return;
    if (playerIndex === null && !isSpectator) return;
    const viewerSeat = playerIndex ?? -1;
    const prev = prevGameRef.current;
    if (!prev || prev.version >= game.version) return;
    const deltas = computeGameVisualDeltas(prev, game, viewerSeat, lastAction);
    setGameVisualDeltas(deltas);
    if (lastAction?.kind === "numbersShuffled") {
      const kind = pickChitAnim(game.version);
      const sources =
        kind === "swap" ? computeSwapSources(prev.number, game.number) : undefined;
      setReshuffleAnim({ seq: game.version, kind, sources });
    }
    if (lastAction?.kind === "playKnight") {
      setKnightFlight({
        player: lastAction.player,
        targetHex: lastAction.targetHex,
        version: game.version,
      });
    }
    // City placed or upgraded → spark burst at the vertex.
    if (deltas.cityUpgradedAtVertex !== null) {
      setCitySparkle({ vertex: deltas.cityUpgradedAtVertex, version: game.version });
    } else if (deltas.newCityAtVertices.size > 0) {
      const first = [...deltas.newCityAtVertices][0]!;
      setCitySparkle({ vertex: first, version: game.version });
    }
    // Monopoly — centered "X plays Monopoly" banner (matching YoP / Road
    // Building). The accompanying card flights are still emitted by
    // computeGameVisualDeltas.collectMonopolyFromHint.
    if (lastAction?.kind === "monopoly") {
      const total = lastAction.perPlayerLost.reduce((s, n) => s + n, 0);
      setDevCardPlay({
        kind: "monopoly",
        playerName: namesForRoster[lastAction.player] ?? `Player ${lastAction.player}`,
        resource: lastAction.resource,
        monopolyTotal: total,
        version: game.version,
      });
    }
    // Dev-card buy face-flip — only the buyer learns `devKind`.
    if (lastAction?.kind === "devBuy" && lastAction.devKind !== null) {
      setDevCardReveal({ devKind: lastAction.devKind, version: game.version });
    }
    // Year of Plenty play — public picks, announce to everyone.
    if (lastAction?.kind === "yop") {
      setDevCardPlay({
        kind: "yop",
        playerName: namesForRoster[lastAction.player] ?? `Player ${lastAction.player}`,
        resources: lastAction.resources,
        version: game.version,
      });
    }
    // Road Building play — engine signals it by transitioning into ROAD_BUILDING phase.
    if (prev.phase !== "ROAD_BUILDING" && game.phase === "ROAD_BUILDING") {
      setDevCardPlay({
        kind: "roadBuilding",
        playerName: namesForRoster[game.activePlayer] ?? `Player ${game.activePlayer}`,
        version: game.version,
      });
    }
    // Win celebration — latch the winner, but let the win-overlay gate (below)
    // wait for any dev-card / award / card-flight animations from the winning
    // play to finish before the banner takes over and the modal mounts.
    if (prev.winner === null && game.winner !== null) {
      setPendingWinner({
        winner: game.winner,
        viewerSeat,
        version: game.version,
      });
      setWinOverlay(null);
      setWinModalReady(false);
      if (winOverlayTimerRef.current != null) {
        window.clearTimeout(winOverlayTimerRef.current);
        winOverlayTimerRef.current = null;
      }
    }
    // Longest Road / Largest Army change-of-hands — fanfare for the new holder.
    // Skip when the award is relinquished to no-one (rare and uninteresting).
    if (prev.longestRoadPlayer !== game.longestRoadPlayer && game.longestRoadPlayer !== null) {
      const to = game.longestRoadPlayer;
      const from = prev.longestRoadPlayer;
      setAwardTakeover({
        award: "longestRoad",
        toName: namesForRoster[to] ?? `Player ${to}`,
        fromName: from === null ? null : (namesForRoster[from] ?? `Player ${from}`),
        version: game.version,
      });
    } else if (
      prev.largestArmyPlayer !== game.largestArmyPlayer &&
      game.largestArmyPlayer !== null
    ) {
      const to = game.largestArmyPlayer;
      const from = prev.largestArmyPlayer;
      setAwardTakeover({
        award: "largestArmy",
        toName: namesForRoster[to] ?? `Player ${to}`,
        fromName: from === null ? null : (namesForRoster[from] ?? `Player ${from}`),
        version: game.version,
      });
    }
    if (deltas.cardFlyEvents.length > 0) {
      const svg = boardSvgRef.current;
      const graph = game.graph;
      // Redirect pass: when a card is spent (an outgoing player→bank flight)
      // and a matching card is still flying INTO that player's hand, curve the
      // incoming card to the bank instead of landing it then re-launching it.
      const toEnqueue: CardFlyEvent[] = [];
      const usedIncoming = new Set<string>();
      for (const ev of deltas.cardFlyEvents) {
        if (svg && ev.from.kind === "player" && ev.to.kind === "bank") {
          const spender = ev.from.player;
          const incoming = cardFlights.flights.find(
            (f) =>
              f.status === "inflight" &&
              !usedIncoming.has(f.id) &&
              f.to.kind === "player" &&
              f.to.player === spender &&
              f.resource === ev.resource,
          );
          if (incoming) {
            const bankPoint = resolveEndpoint(
              { kind: "bank" },
              ev.resource,
              viewerSeat,
              svg,
              graph,
            );
            if (bankPoint) {
              usedIncoming.add(incoming.id);
              cardFlights.redirectToBank(incoming.id, bankPoint);
              continue;
            }
          }
        }
        toEnqueue.push(ev);
      }
      if (toEnqueue.length > 0) {
        cardFlights.enqueue(toEnqueue, (ev) =>
          resolveFlightPoints(ev, { graph, svg, viewerIndex: viewerSeat }),
        );
      }
    }
    if (visualDeltasTimeoutRef.current != null) {
      window.clearTimeout(visualDeltasTimeoutRef.current);
    }
    const visualHoldMs = deltas.revealingFogHexes.size > 0 ? 1200 : 900;
    visualDeltasTimeoutRef.current = window.setTimeout(() => {
      setGameVisualDeltas(emptyGameVisualDeltas());
      visualDeltasTimeoutRef.current = null;
    }, visualHoldMs);
  }, [game, playerIndex, isSpectator, cardFlights, lastAction]);

  // Win-overlay gate — wait for any dev-card play/reveal/knight flight, city
  // sparkle (settlement→city or fresh-city fanfare), award takeover, and
  // in-flight resource cards from the winning play to finish before the
  // "X wins!" banner takes over. The banner's own hold then gates the stats
  // modal (see the timeout below).
  const inflightCardCount = cardFlights.flights.length;
  useEffect(() => {
    if (!pendingWinner) return;
    if (devCardPlay !== null) return;
    if (devCardReveal !== null) return;
    if (knightFlight !== null) return;
    if (awardTakeover !== null) return;
    if (citySparkle !== null) return;
    if (inflightCardCount > 0) return;

    const { winner, viewerSeat, version } = pendingWinner;
    const winnerName = namesForRoster[winner] ?? `Player ${winner}`;
    setPendingWinner(null);
    setWinOverlay({
      winnerName,
      version,
      youWon: winner === viewerSeat,
    });
    setWinModalReady(false);
    if (winOverlayTimerRef.current != null) {
      window.clearTimeout(winOverlayTimerRef.current);
    }
    winOverlayTimerRef.current = window.setTimeout(() => {
      setWinOverlay(null);
      setWinModalReady(true);
      winOverlayTimerRef.current = null;
    }, 3000);
  }, [
    pendingWinner,
    devCardPlay,
    devCardReveal,
    knightFlight,
    awardTakeover,
    citySparkle,
    inflightCardCount,
    namesForRoster,
  ]);

  // "Your turn!" flash — fires when the active player transitions to the local
  // viewer (excluding the initial mount and the ENDED phase).
  useEffect(() => {
    if (!game || playerIndex === null) {
      yourTurnPrevRef.current = null;
      return;
    }
    const prev = yourTurnPrevRef.current;
    const cur = game.activePlayer;
    yourTurnPrevRef.current = cur;
    if (
      prev !== null &&
      prev !== playerIndex &&
      cur === playerIndex &&
      game.phase !== "ENDED"
    ) {
      setYourTurnFlash(game.version);
    }
  }, [game?.activePlayer, game?.phase, game?.version, playerIndex, game]);

  // Phase sweep — fires when the game enters a notable phase (skip the
  // ubiquitous MAIN ↔ PRE_ROLL transitions which the existing PhaseBanner covers).
  useEffect(() => {
    if (!game) {
      phaseSweepPrevRef.current = null;
      return;
    }
    const prev = phaseSweepPrevRef.current;
    const cur = game.phase;
    phaseSweepPrevRef.current = cur;
    if (prev !== null && prev !== cur) {
      const label =
        cur === "DISCARD"
          ? "Discard"
          : cur === "ROBBER_MOVE"
            ? "Robber moves"
            : cur === "ROBBER_STEAL"
              ? "Choose a victim"
              : cur === "ROAD_BUILDING"
                ? "Road Building"
                : cur === "ENDED"
                  ? "Match ended"
                  : null;
      if (label !== null) setPhaseSweep({ label, trigger: game.version });
    }
  }, [game?.phase, game?.version, game]);

  // Match-start opener — fires once per session entry to a non-null game state.
  useEffect(() => {
    if (!game) {
      matchStartFiredRef.current = false;
      return;
    }
    if (!matchStartFiredRef.current) {
      matchStartFiredRef.current = true;
      setMatchStart(Date.now());
    }
  }, [game]);

  const displayedResources = useMemo(() => {
    if (!game) return null;
    // Visualize each flight as a real card movement:
    //   pendingDeparture (source, !takenOff): cards still sitting in the source stack — add back
    //   arriving (destination, inflight): cards still mid-flight — subtract from destination
    const arriving: Record<Resource, number>[] = Array.from(
      { length: game.playerCount },
      () => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 }),
    );
    const pendingDeparture: Record<Resource, number>[] = Array.from(
      { length: game.playerCount },
      () => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 }),
    );
    for (const f of cardFlights.flights) {
      if (f.status !== "inflight") continue;
      if (f.to.kind === "player" && f.to.player < game.playerCount) {
        arriving[f.to.player]![f.resource] += 1;
      }
      if (
        f.from.kind === "player" &&
        f.from.player < game.playerCount &&
        !cardFlights.takenOffIds.has(f.id)
      ) {
        pendingDeparture[f.from.player]![f.resource] += 1;
      }
    }
    return game.resources.map((bag, p) => {
      const out = { ...bag };
      for (const r of RESOURCES) {
        out[r] = Math.max(0, (bag[r] ?? 0) - arriving[p]![r] + pendingDeparture[p]![r]);
      }
      return out;
    });
  }, [game, cardFlights.flights, cardFlights.takenOffIds]);

  const displayedGame = useMemo<GameState | null>(
    () => (game && displayedResources ? { ...game, resources: displayedResources } : game),
    [game, displayedResources],
  );

  const dockProps = useMemo(() => {
    if (!game || !displayedGame || playerIndex === null) return null;
    return {
      game: displayedGame,
      liveResources: game.resources[playerIndex]!,
      playerIndex,
      active: Boolean(active),
      send,
      actionMode,
      setActionMode,
      monoPick,
      setMonoPick,
      yop,
      setYop,
      tradeTo,
      setTradeTo,
      tradeGive,
      setTradeGive,
      tradeWant,
      setTradeWant,
      discardDraft,
      setDiscardDraft,
      discardNeed,
      stealTargets,
      playerHandSizes,
      playerNames: namesForRoster,
      playerColorIndices,
      roomRollPhaseSecondsPerTurn,
      roomMainPhaseSecondsPerTurn,
      roomDiscardPhaseSecondsPerTurn,
      rollTimerDeadlineMs,
      rollTimerPausedLeftMs,
      mainTimerDeadlineMs,
      mainTimerPausedLeftMs,
      discardTimerDeadlineMs,
      discardTimerPausedLeftMs,
    };
  }, [
    game,
    displayedGame,
    playerIndex,
    active,
    send,
    actionMode,
    monoPick,
    yop,
    tradeTo,
    tradeGive,
    tradeWant,
    discardDraft,
    discardNeed,
    stealTargets,
    playerHandSizes,
    namesForRoster,
    playerColorIndices,
    roomRollPhaseSecondsPerTurn,
    roomMainPhaseSecondsPerTurn,
    roomDiscardPhaseSecondsPerTurn,
    rollTimerDeadlineMs,
    rollTimerPausedLeftMs,
    mainTimerDeadlineMs,
    mainTimerPausedLeftMs,
    discardTimerDeadlineMs,
    discardTimerPausedLeftMs,
  ]);

  const handlePickVertex = useCallback(
    (v: number) => {
      if (!game) return;
      if (game.phase === "SETUP_R1_SETTLEMENT" || game.phase === "SETUP_R2_SETTLEMENT")
        send({ type: "PLACE_SETUP_SETTLEMENT", vertexId: v });
      else if (game.phase === "MAIN" && actionMode === "settlement")
        send({ type: "BUILD_SETTLEMENT", vertexId: v });
      else if (game.phase === "MAIN" && actionMode === "city")
        send({ type: "BUILD_CITY", vertexId: v });
    },
    [game, actionMode, send],
  );

  const handlePickEdge = useCallback(
    (edgeId: number) => {
      if (!game) return;
      if (game.phase === "SETUP_R1_ROAD" || game.phase === "SETUP_R2_ROAD")
        send({ type: "PLACE_SETUP_ROAD", edgeId });
      else send({ type: "BUILD_ROAD", edgeId });
    },
    [game, send],
  );

  const handlePickHex = useCallback(
    (hexId: number) => {
      send({ type: "MOVE_ROBBER", hexId });
    },
    [send],
  );

  const onBoardDragActiveChange = useCallback(
    (dragging: boolean) => {
      boardDraggingRef.current = dragging;
      if (!dragging && pendingGameRef.current) {
        setGame(pendingGameRef.current);
        pendingGameRef.current = null;
      }
    },
    [],
  );

  const handleRollDice = useCallback(() => {
    send({ type: "ROLL_DICE" });
  }, [send]);

  const handleKnightBeforeRoll = useCallback(() => {
    if (!game || playerIndex === null) return;
    const idx = game.devHands[playerIndex].findIndex((c) => c.kind === "knight");
    if (idx >= 0) send({ type: "PLAY_DEV_BEFORE_ROLL", handIndex: idx });
  }, [game, playerIndex, send]);

  const joinRoomByCode = useCallback(
    (code: string) => {
      if (!socket) return;
      const c = code.toUpperCase().trim();
      if (!c) return;
      setJoinCode(c);
      setLobbyError(null);
      setPendingJoinTo(c);
      const target = `/room/${c}`;
      if (location.pathname !== target) navigate(target, { replace: true });
      socket.emit("msg", { type: "JOIN_ROOM", roomCode: c, playerName: name || "Player" });
    },
    [socket, name, navigate, location.pathname],
  );

  const goToRoomJoinGate = useCallback(
    (code: string) => {
      const c = code.toUpperCase().trim();
      if (!c) return;
      setJoinCode(c);
      setLobbyError(null);
      const target = `/room/${c}`;
      if (location.pathname !== target) navigate(target, { replace: true });
    },
    [navigate, location.pathname],
  );

  const spectateRoomByCode = useCallback(
    (code: string) => {
      if (!socket) return;
      const c = code.toUpperCase().trim();
      if (!c) return;
      setLobbyError(null);
      const target = `/spectate/${c}`;
      if (location.pathname !== target) navigate(target, { replace: true });
      socket.emit("msg", { type: "SPECTATE_ROOM", roomCode: c });
    },
    [socket, navigate, location.pathname],
  );

  const onHomePath = location.pathname === "/";
  const inRoomForUrl = Boolean(
    urlRoomCode && roomCode && roomCode.toUpperCase() === urlRoomCode.toUpperCase(),
  );
  const joiningThisRoom = Boolean(
    pendingJoinTo &&
    urlRoomCode &&
    pendingJoinTo.toUpperCase() === urlRoomCode.toUpperCase() &&
    !roomCode,
  );
  const savedSessionForUrl = (() => {
    if (!urlRoomCode) return null;
    const saved = readStoredCatanSession();
    if (!saved || saved.roomCode !== urlRoomCode) return null;
    return saved;
  })();
  const reconnectingToRoom = Boolean(savedSessionForUrl && !roomCode && !isSpectator);
  const showJoinGate = Boolean(
    urlRoomCode &&
    !game &&
    !joiningThisRoom &&
    !reconnectingToRoom &&
    !isSpectatePath &&
    (!roomCode || roomCode.toUpperCase() !== urlRoomCode.toUpperCase()),
  );
  const showSpectatorConnecting = Boolean(
    isSpectatePath &&
    urlRoomCode &&
    !game &&
    !roomCode &&
    !savedSessionForUrl,
  );

  const lastInviteRoomProbeRef = useRef<{ code: string; t: number } | null>(null);
  useEffect(() => {
    if (!socket || !showJoinGate || !urlRoomCode) return;
    if (readStoredCatanSession()?.roomCode === urlRoomCode) return;
    const code = urlRoomCode.toUpperCase();
    const now = Date.now();
    const prev = lastInviteRoomProbeRef.current;
    if (prev && prev.code === code && now - prev.t < 900) return;
    lastInviteRoomProbeRef.current = { code, t: now };
    socket.emit("msg", { type: "CHECK_ROOM", roomCode: code });
  }, [socket, showJoinGate, urlRoomCode]);

  const lastSpectateEmitRef = useRef<{ code: string; t: number } | null>(null);
  useEffect(() => {
    if (!socket || !isSpectatePath || !urlRoomCode) return;
    if (roomCode && roomCode.toUpperCase() === urlRoomCode.toUpperCase() && isSpectator) return;
    const code = urlRoomCode.toUpperCase();
    const saved = readStoredCatanSession();
    if (saved && saved.roomCode === code) {
      const now = Date.now();
      const prev = lastSpectateEmitRef.current;
      if (prev && prev.code === code && now - prev.t < 900) return;
      lastSpectateEmitRef.current = { code, t: now };
      socket.emit("msg", {
        type: "RECONNECT",
        roomCode: saved.roomCode,
        playerSecret: saved.playerSecret,
      });
      return;
    }
    if (roomCode && roomCode.toUpperCase() === urlRoomCode.toUpperCase()) return;
    const now = Date.now();
    const prev = lastSpectateEmitRef.current;
    if (prev && prev.code === code && now - prev.t < 900) return;
    lastSpectateEmitRef.current = { code, t: now };
    socket.emit("msg", { type: "SPECTATE_ROOM", roomCode: code });
  }, [socket, isSpectatePath, urlRoomCode, roomCode, isSpectator]);

  if (!socket) {
    return (
      <>
        <AppShell>
          <p className="connecting">Connecting…</p>
        </AppShell>
        <AppToast toast={lobbyToast} />
      </>
    );
  }

  return (
    <>
      <AppShell playMode={!!game}>
        {!game && (
          <>
            {joiningThisRoom ? (
              <p className="connecting">Joining room…</p>
            ) : reconnectingToRoom ? (
              <p className="connecting">Reconnecting…</p>
            ) : showSpectatorConnecting ? (
              <p className="connecting">Connecting to spectator view…</p>
            ) : showJoinGate ? (
              <RoomJoinView
                roomCode={urlRoomCode}
                name={name}
                setName={(v) => {
                  setName(v);
                  setLobbyError(null);
                }}
                errorText={lobbyError}
                onJoin={() => {
                  if (!socket || !urlRoomCode) return;
                  setLobbyError(null);
                  setPendingJoinTo(urlRoomCode.toUpperCase());
                  socket.emit("msg", {
                    type: "JOIN_ROOM",
                    roomCode: urlRoomCode,
                    playerName: name || "Player",
                  });
                }}
              />
            ) : onHomePath && !roomCode ? (
              <LobbyView
                name={name}
                setName={setName}
                joinCode={joinCode}
                setJoinCode={setJoinCode}
                roomCode={roomCode}
                version={version}
                isHost={isHost}
                roomPublic={roomPublic}
                createAsPublic={createAsPublic}
                setCreateAsPublic={setCreateAsPublic}
                publicRooms={publicRooms}
                totalPlayersOverall={totalPlayersOverall}
                onRefreshPublicRooms={() => socket.emit("msg", { type: "LIST_PUBLIC_ROOMS" })}
                onSetRoomPublic={(isPublic) =>
                  socket.emit("msg", { type: "SET_ROOM_PUBLIC", isPublic })
                }
                onCreateRoom={() =>
                  socket.emit("msg", {
                    type: "CREATE_ROOM",
                    playerName: name || "Host",
                    isPublic: createAsPublic,
                  })
                }
                onJoinRoomByCode={joinRoomByCode}
                onSelectPublicRoom={goToRoomJoinGate}
                onSpectateRoomByCode={spectateRoomByCode}
                onKickPlayer={(playerIndex) =>
                  socket.emit("msg", { type: "KICK_PLAYER", playerIndex })
                }
                onLeave={leaveRoom}
                startCount={startCount}
                setStartCount={handleStartCountChange}
                victoryPointsToWin={victoryPointsToWin}
                setVictoryPointsToWin={handleVictoryPointsToWinChange}
                beginnerMap={beginnerMap}
                setBeginnerMap={setBeginnerMap}
                crazyNumbers={crazyNumbers}
                setCrazyNumbers={handleCrazyNumbersChange}
                crazyNumbersEvery={crazyNumbersEvery}
                setCrazyNumbersEvery={handleCrazyNumbersEveryChange}
                gameMode={gameMode}
                setGameMode={handleGameModeChange}
                fogVisibility={fogVisibility}
                setFogVisibility={handleFogVisibilityChange}
                fogCoverage={fogCoverage}
                setFogCoverage={handleFogCoverageChange}
                mapVariant={mapVariant}
                setMapVariant={handleMapVariantChange}
                terrainMode={terrainMode}
                setTerrainMode={handleTerrainModeChange}
                roomRollPhaseSecondsPerTurn={roomRollPhaseSecondsPerTurn}
                roomMainPhaseSecondsPerTurn={roomMainPhaseSecondsPerTurn}
                roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
                onRoomRollPhaseSecondsPerTurn={handleRoomRollPhaseSecondsChange}
                onRoomMainPhaseSecondsPerTurn={handleRoomMainPhaseSecondsChange}
                onRoomDiscardPhaseSecondsPerTurn={handleRoomDiscardPhaseSecondsChange}
                onStartGame={tryStartGameFromLobby}
                lobbyPlayerNames={playerNames}
                lobbyPlayerColorIndices={playerColorIndices}
                lobbyPlayerIsBot={lobbyPlayerIsBotPadded}
                lobbyPlayerBotDifficulty={lobbyPlayerBotDifficultyPadded}
                onSetPlayerColor={emitSetPlayerColor}
                onSetBotLobby={isHost ? emitSetBotLobby : undefined}
                viewerPlayerIndex={playerIndex}
                onAddBot={isHost ? emitAddBot : undefined}
                aiBotAvailable={aiBotAvailable}
                chatMessages={chatMessages}
                onSendChat={sendChat}
              />
            ) : onHomePath && roomCode ? (
              <p className="connecting">Entering room…</p>
            ) : inRoomForUrl ? (
              <LobbyView
                name={name}
                setName={setName}
                joinCode={joinCode}
                setJoinCode={setJoinCode}
                roomCode={roomCode}
                version={version}
                isHost={isHost}
                roomPublic={roomPublic}
                createAsPublic={createAsPublic}
                setCreateAsPublic={setCreateAsPublic}
                publicRooms={publicRooms}
                totalPlayersOverall={totalPlayersOverall}
                onRefreshPublicRooms={() => socket.emit("msg", { type: "LIST_PUBLIC_ROOMS" })}
                onSetRoomPublic={(isPublic) =>
                  socket.emit("msg", { type: "SET_ROOM_PUBLIC", isPublic })
                }
                onCreateRoom={() =>
                  socket.emit("msg", {
                    type: "CREATE_ROOM",
                    playerName: name || "Host",
                    isPublic: createAsPublic,
                  })
                }
                onJoinRoomByCode={joinRoomByCode}
                onSelectPublicRoom={goToRoomJoinGate}
                onSpectateRoomByCode={spectateRoomByCode}
                onKickPlayer={(playerIndex) =>
                  socket.emit("msg", { type: "KICK_PLAYER", playerIndex })
                }
                onLeave={leaveRoom}
                startCount={startCount}
                setStartCount={handleStartCountChange}
                victoryPointsToWin={victoryPointsToWin}
                setVictoryPointsToWin={handleVictoryPointsToWinChange}
                beginnerMap={beginnerMap}
                setBeginnerMap={setBeginnerMap}
                crazyNumbers={crazyNumbers}
                setCrazyNumbers={handleCrazyNumbersChange}
                crazyNumbersEvery={crazyNumbersEvery}
                setCrazyNumbersEvery={handleCrazyNumbersEveryChange}
                gameMode={gameMode}
                setGameMode={handleGameModeChange}
                fogVisibility={fogVisibility}
                setFogVisibility={handleFogVisibilityChange}
                fogCoverage={fogCoverage}
                setFogCoverage={handleFogCoverageChange}
                mapVariant={mapVariant}
                setMapVariant={handleMapVariantChange}
                terrainMode={terrainMode}
                setTerrainMode={handleTerrainModeChange}
                roomRollPhaseSecondsPerTurn={roomRollPhaseSecondsPerTurn}
                roomMainPhaseSecondsPerTurn={roomMainPhaseSecondsPerTurn}
                roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
                onRoomRollPhaseSecondsPerTurn={handleRoomRollPhaseSecondsChange}
                onRoomMainPhaseSecondsPerTurn={handleRoomMainPhaseSecondsChange}
                onRoomDiscardPhaseSecondsPerTurn={handleRoomDiscardPhaseSecondsChange}
                onStartGame={tryStartGameFromLobby}
                roomCardOnly
                lobbyPlayerNames={playerNames}
                lobbyPlayerColorIndices={playerColorIndices}
                lobbyPlayerIsBot={lobbyPlayerIsBotPadded}
                lobbyPlayerBotDifficulty={lobbyPlayerBotDifficultyPadded}
                onSetPlayerColor={emitSetPlayerColor}
                onSetBotLobby={isHost ? emitSetBotLobby : undefined}
                viewerPlayerIndex={playerIndex}
                onAddBot={isHost ? emitAddBot : undefined}
                aiBotAvailable={aiBotAvailable}
                chatMessages={chatMessages}
                onSendChat={sendChat}
              />
            ) : null}
          </>
        )}
        {game && (playerIndex !== null || isSpectator) && (
          <GameView
            mapTheme={mapTheme}
            phaseBanner={
              <PhaseBanner
                game={displayedGame ?? game}
                roomCode={roomCode}
                matchDurationLabel={matchDurationLabel}
                playerNames={namesForRoster}
                viewerIndex={playerIndex ?? -1}
                viewerIsActive={Boolean(active)}
                mapTheme={mapTheme}
                onMapThemeChange={setMapTheme}
                onLeave={leaveRoom}
                isSpectator={isSpectator}
                spectatorCount={spectatorCount}
                playerColorIndices={playerColorIndices}
                playerHandSizes={playerHandSizes}
                playerDevCounts={playerDevCounts}
                playerIsBot={lobbyPlayerIsBotPadded}
                playerBotDifficulty={lobbyPlayerBotDifficultyPadded}
              />
            }
            board={
              <div className={`board-frame map-theme-${mapTheme}`}>
                {mobileView ? <BankFlyAnchors /> : null}
                <BoardCanvas
                  onDragActiveChange={onBoardDragActiveChange}
                  topRight={
                    mobileView ? (
                      <MatchTimerBadge label={matchDurationLabel} compact />
                    ) : null
                  }
                  dice={
                    <BoardCanvasDice
                      game={game}
                      viewerIsActive={Boolean(active)}
                      viewerIndex={playerIndex ?? -1}
                      onRollDice={handleRollDice}
                      onKnightBeforeRoll={handleKnightBeforeRoll}
                    />
                  }
                >
                  <Board
                    state={game}
                    mapTheme={mapTheme}
                    playerColorIndices={playerColorIndices}
                    highlightVertices={hv}
                    highlightEdges={he}
                    highlightHexes={hh}
                    visualDeltas={gameVisualDeltas}
                    reshuffleAnim={reshuffleAnim}
                    onPickVertex={handlePickVertex}
                    onPickEdge={handlePickEdge}
                    onPickHex={handlePickHex}
                    svgRef={boardSvgRef}
                  />
                </BoardCanvas>
                <CardFlyOverlay
                  flights={cardFlights.flights}
                  viewerIndex={playerIndex ?? -1}
                  onCardTakeoff={cardFlights.markTakeoff}
                  onCardLanded={cardFlights.markLanded}
                  onCardPosition={cardFlights.reportPosition}
                />
                <KnightFlightOverlay
                  knightFlight={knightFlight}
                  graph={game.graph}
                  boardSvg={boardSvgRef.current}
                  viewerIndex={playerIndex ?? -1}
                  onDone={() => setKnightFlight(null)}
                />
                <MapYourTurnFlash
                  trigger={yourTurnFlash}
                  onDone={() => setYourTurnFlash(null)}
                />
                <MapPhaseSweep sweep={phaseSweep} onDone={() => setPhaseSweep(null)} />
                <MatchStartOverlay trigger={matchStart} onDone={() => setMatchStart(null)} />
                <CitySparklesOverlay
                  trigger={citySparkle}
                  graph={game.graph}
                  boardSvg={boardSvgRef.current}
                  onDone={() => setCitySparkle(null)}
                />
                <DevCardRevealOverlay
                  trigger={devCardReveal}
                  onDone={() => setDevCardReveal(null)}
                />
                <DevCardPlayOverlay
                  trigger={devCardPlay}
                  onDone={() => setDevCardPlay(null)}
                />
                <AwardTakeoverOverlay
                  trigger={awardTakeover}
                  onDone={() => setAwardTakeover(null)}
                />
                <AnimatePresence>
                  {!isSpectator && game.tradeOffer ? (
                    <MapTradeOfferOverlay
                      key="map-trade"
                      game={game}
                      viewerIndex={playerIndex ?? -1}
                      playerNames={namesForRoster}
                      playerColorIndices={playerColorIndices}
                      send={send}
                    />
                  ) : null}
                </AnimatePresence>
              </div>
            }
            playersRail={
              <>
                <BankSupplyStrip
                  bank={game.bank}
                  devDeckRemaining={game.devDeck.length}
                  bankDelta={gameVisualDeltas.bankDelta}
                  devDeckDelta={gameVisualDeltas.devDeckDelta}
                />
                <PlayerRoster
                  game={displayedGame ?? game}
                  viewerIndex={playerIndex ?? -1}
                  playerNames={namesForRoster}
                  playerColorIndices={playerColorIndices}
                  playerHandSizes={playerHandSizes}
                  playerDevCounts={playerDevCounts}
                  playerIsBot={lobbyPlayerIsBotPadded}
                  playerBotDifficulty={lobbyPlayerBotDifficultyPadded}
                  orientation="column"
                />
              </>
            }
            sidebar={
              <div className="game-sidebar-inner">
                <MatchSettingsPanel
                  game={displayedGame ?? game}
                  roomCode={roomCode}
                  playerNames={namesForRoster}
                  viewerIndex={playerIndex ?? -1}
                  viewerIsActive={Boolean(active)}
                  mapTheme={mapTheme}
                  onMapThemeChange={setMapTheme}
                  onLeave={leaveRoom}
                  isSpectator={isSpectator}
                  spectatorCount={spectatorCount}
                />
                <section className="game-event-log-panel" aria-label="Game log">
                  <h3 className="sidebar-section-title">Game log</h3>
                  <GameEventLog entries={gameLog} />
                </section>
                <section className="game-chat-panel" aria-label="Room chat">
                  <h3 className="sidebar-section-title">Chat</h3>
                  <GameChatPanel
                    messages={chatMessages}
                    viewerIndex={playerIndex ?? -1}
                    playerColorIndices={playerColorIndices}
                    onSend={sendChat}
                    readOnly={isSpectator}
                  />
                </section>
                <BankSupplyStrip
                  bank={game.bank}
                  devDeckRemaining={game.devDeck.length}
                  bankDelta={gameVisualDeltas.bankDelta}
                  devDeckDelta={gameVisualDeltas.devDeckDelta}
                />
                <div className="sidebar-opponents">
                  <h3 className="sidebar-section-title">Players</h3>
                  <PlayerRoster
                    game={displayedGame ?? game}
                    viewerIndex={playerIndex ?? -1}
                    playerNames={namesForRoster}
                    playerColorIndices={playerColorIndices}
                    playerHandSizes={playerHandSizes}
                    playerDevCounts={playerDevCounts}
                    playerIsBot={lobbyPlayerIsBotPadded}
                    playerBotDifficulty={lobbyPlayerBotDifficultyPadded}
                    orientation="column"
                  />
                </div>
              </div>
            }
            bottomBar={!isSpectator && dockProps ? <GameDockBottomBar {...dockProps} /> : null}
          />
        )}
        <WinCelebrationOverlay trigger={winOverlay} />
        {game &&
        (playerIndex !== null || isSpectator) &&
        game.phase === "ENDED" &&
        game.winner !== null &&
        winModalReady &&
        !winEndModalDismissed ? (
          <WinCelebrationModal
            game={game}
            playerNames={namesForRoster}
            viewerIndex={playerIndex ?? -1}
            isHost={isHost}
            onAnotherGame={() => socket?.emit("msg", { type: "RETURN_TO_LOBBY" })}
            onLeave={leaveRoom}
            onViewBoard={() => setWinEndModalDismissed(true)}
          />
        ) : null}
        {game &&
        (playerIndex !== null || isSpectator) &&
        game.phase === "ENDED" &&
        game.winner !== null &&
        winEndModalDismissed ? (
          <button
            type="button"
            className="win-modal-reopen"
            onClick={() => setWinEndModalDismissed(false)}
          >
            <Trophy size={18} strokeWidth={2.2} aria-hidden />
            Game results
          </button>
        ) : null}
      </AppShell>
      <AppToast toast={lobbyToast} />
      {import.meta.env.DEV && game && playerIndex !== null ? (
        <DevCheatPanel
          socket={socket}
          triggers={animationTriggers}
          playerIndex={playerIndex}
          playerNames={namesForRoster}
          game={game}
        />
      ) : null}
    </>
  );
}
