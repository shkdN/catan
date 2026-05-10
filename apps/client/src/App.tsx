import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence } from "framer-motion";
import { Trophy } from "lucide-react";
import { io, Socket } from "socket.io-client";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import type {
  BotDifficulty,
  GameCommand,
  GameMode,
  PlayerColorIndex,
  PublicRoomSummary,
  Resource,
  TeamLabel,
  WireServerMessage,
} from "@catan/shared";
import {
  DEFAULT_LOBBY_TEAM_LAYOUT_4,
  isBalancedTwoVTwoFour,
  VP_TO_WIN_MIN_2V2,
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
import { deriveGameLogEvents, logEntryToPlainText, type LogEntry } from "./gameLogEvents";
import { emptyResourceBag } from "./tradeDraft";
import { AppShell } from "./ui/AppShell";
import { BankSupplyStrip } from "./ui/BankSupplyStrip";
import { DevCheatPanel } from "./ui/DevCheatPanel";
import { GameDockBottomBar } from "./ui/GameDockBottomBar";
import { GameEventLog } from "./ui/GameEventLog";
import { AppToast } from "./ui/AppToast";
import { MapGameToast, type MapToast } from "./ui/MapGameToast";
import { MapDiscardOverlay } from "./ui/MapDiscardOverlay";
import { MapStealChoiceOverlay } from "./ui/MapStealChoiceOverlay";
import { MapTradeOfferOverlay } from "./ui/MapTradeOfferOverlay";
import { GameView } from "./ui/GameView";
import { LobbyView } from "./ui/LobbyView";
import { PhaseBanner } from "./ui/PhaseBanner";
import { WinCelebrationModal } from "./ui/WinCelebrationModal";
import { PlayerRoster } from "./ui/PlayerRoster";
import { RoomJoinView } from "./ui/RoomJoinView";
import { generateRandomName } from "./randomName";
import { useMatchDuration } from "./hooks/useMatchDuration";
import { computeGameVisualDeltas } from "./hooks/gameVisualDeltas/computeGameVisualDeltas";
import { emptyGameVisualDeltas, type GameVisualDeltas } from "./hooks/gameVisualDeltas/types";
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

const MAP_TOAST_STICKY_DISCARD_WAIT_ID = "map-toast-discard-wait";
const MAP_TOAST_STICKY_ROBBER_WAIT_ID = "map-toast-robber-wait";

const MAP_TOAST_STICKY_IDS = new Set([
  MAP_TOAST_STICKY_DISCARD_WAIT_ID,
  MAP_TOAST_STICKY_ROBBER_WAIT_ID,
]);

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

  const [socketBootId, setSocketBootId] = useState(0);
  const socketRef = useRef<Socket | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);

  const [roomCode, setRoomCode] = useState("");
  const [playerSecret, setPlayerSecret] = useState("");
  const [playerIndex, setPlayerIndex] = useState<number | null>(null);
  const [hostPlayerIndex, setHostPlayerIndex] = useState<number | null>(null);
  const [playerNames, setPlayerNames] = useState<string[]>([]);
  const [playerIsBot, setPlayerIsBot] = useState<boolean[]>([]);
  const [playerBotDifficulty, setPlayerBotDifficulty] = useState<(BotDifficulty | null)[]>([]);
  const [playerColorIndices, setPlayerColorIndices] = useState<PlayerColorIndex[]>([]);
  const [aiBotAvailable, setAiBotAvailable] = useState(false);
  const [name, setName] = useState(() => readStoredPlayerName() ?? generateRandomName());
  const [mapTheme, setMapTheme] = useState<MapTheme>(() => readStoredMapTheme());
  const [joinCode, setJoinCode] = useState("");
  const [game, setGame] = useState<GameState | null>(null);
  const [version, setVersion] = useState(0);
  const [startCount, setStartCount] = useState<2 | 3 | 4>(4);
  const [victoryPointsToWin, setVictoryPointsToWin] = useState<number>(10);
  const [beginnerMap, setBeginnerMap] = useState(false);
  const [gameMode, setGameMode] = useState<GameMode>("ffa");
  const [teamLayout, setTeamLayout] = useState<TeamLabel[]>(() => [...DEFAULT_LOBBY_TEAM_LAYOUT_4]);
  const teamLayoutRef = useRef<TeamLabel[]>(teamLayout);
  teamLayoutRef.current = teamLayout;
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
  const [actionMode, setActionMode] = useState<"road" | "settlement" | "city" | null>(null);
  const [monoPick, setMonoPick] = useState<Resource>("wood");
  const [tradeTo, setTradeTo] = useState<number>(-1);
  const [tradeGive, setTradeGive] = useState(emptyResourceBag);
  const [tradeWant, setTradeWant] = useState(emptyResourceBag);
  const [discardDraft, setDiscardDraft] = useState(emptyResourceBag);
  const [yop, setYop] = useState<[Resource, Resource]>(["wheat", "wheat"]);
  const [gameLog, setGameLog] = useState<LogEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatEntry[]>([]);
  const [mapToasts, setMapToasts] = useState<MapToast[]>([]);
  const [winEndModalDismissed, setWinEndModalDismissed] = useState(false);
  const mapToastTimersRef = useRef<Map<string, number>>(new Map());
  const prevGameRef = useRef<GameState | null>(null);
  const gameRef = useRef<GameState | null>(null);
  gameRef.current = game;
  const prevBuildCountsRef = useRef<{
    v: number;
    roads: number;
    settlements: number;
    cities: number;
  } | null>(null);
  const [gameVisualDeltas, setGameVisualDeltas] = useState<GameVisualDeltas>(emptyGameVisualDeltas);
  const visualDeltasTimeoutRef = useRef<number | null>(null);

  const dismissMapToast = useCallback(() => {
    mapToastTimersRef.current.forEach((t) => window.clearTimeout(t));
    mapToastTimersRef.current.clear();
    setMapToasts([]);
  }, []);

  const showMapToast = useCallback(
    (
      text: string,
      tone: "steal" | "error" | "info",
      opts?: { stickyUntilDiscardPhaseEnds?: boolean; stickyUntilRobberMoved?: boolean },
    ) => {
      if (opts?.stickyUntilDiscardPhaseEnds) {
        const id = MAP_TOAST_STICKY_DISCARD_WAIT_ID;
        const existing = mapToastTimersRef.current.get(id);
        if (existing != null) {
          window.clearTimeout(existing);
          mapToastTimersRef.current.delete(id);
        }
        const toast: MapToast = { id, text, tone };
        setMapToasts((prev) => {
          const rest = prev.filter((t) => t.id !== id);
          return [...rest, toast].slice(-3);
        });
        return;
      }
      if (opts?.stickyUntilRobberMoved) {
        const id = MAP_TOAST_STICKY_ROBBER_WAIT_ID;
        const existing = mapToastTimersRef.current.get(id);
        if (existing != null) {
          window.clearTimeout(existing);
          mapToastTimersRef.current.delete(id);
        }
        const toast: MapToast = { id, text, tone };
        setMapToasts((prev) => {
          const rest = prev.filter((t) => t.id !== id);
          return [...rest, toast].slice(-3);
        });
        return;
      }
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const toast: MapToast = { id, text, tone };
      setMapToasts((prev) => {
        const sticky = prev.filter((t) => MAP_TOAST_STICKY_IDS.has(t.id));
        const rest = prev.filter((t) => !MAP_TOAST_STICKY_IDS.has(t.id));
        const cap = Math.max(0, 3 - sticky.length);
        return [...rest, toast].slice(-cap).concat(sticky);
      });
      const timer = window.setTimeout(() => {
        setMapToasts((prev) => prev.filter((t) => t.id !== id));
        const h = mapToastTimersRef.current.get(id);
        if (h != null) window.clearTimeout(h);
        mapToastTimersRef.current.delete(id);
      }, 4500);
      mapToastTimersRef.current.set(id, timer);
    },
    [],
  );

  const showMapToastRef = useRef(showMapToast);
  showMapToastRef.current = showMapToast;

  useEffect(() => {
    if (!game) {
      setMapToasts((prev) => prev.filter((t) => !MAP_TOAST_STICKY_IDS.has(t.id)));
      for (const sid of MAP_TOAST_STICKY_IDS) {
        const h = mapToastTimersRef.current.get(sid);
        if (h != null) {
          window.clearTimeout(h);
          mapToastTimersRef.current.delete(sid);
        }
      }
      return;
    }
    if (game.phase === "DISCARD") return;
    setMapToasts((prev) => prev.filter((t) => t.id !== MAP_TOAST_STICKY_DISCARD_WAIT_ID));
    const t = mapToastTimersRef.current.get(MAP_TOAST_STICKY_DISCARD_WAIT_ID);
    if (t != null) {
      window.clearTimeout(t);
      mapToastTimersRef.current.delete(MAP_TOAST_STICKY_DISCARD_WAIT_ID);
    }
  }, [game, game?.phase]);

  const hasGame = game != null;
  const robberWaitPhase = game?.phase;
  const robberWaitActive = game?.activePlayer;
  useEffect(() => {
    if (!hasGame) {
      setMapToasts((prev) => prev.filter((t) => t.id !== MAP_TOAST_STICKY_ROBBER_WAIT_ID));
      const h = mapToastTimersRef.current.get(MAP_TOAST_STICKY_ROBBER_WAIT_ID);
      if (h != null) {
        window.clearTimeout(h);
        mapToastTimersRef.current.delete(MAP_TOAST_STICKY_ROBBER_WAIT_ID);
      }
      return;
    }
    if (robberWaitPhase === "ROBBER_MOVE" && robberWaitActive != null) {
      const playerName = playerNames[robberWaitActive] ?? `Player ${robberWaitActive}`;
      showMapToastRef.current(`waiting for ${playerName} to move the robber`, "info", {
        stickyUntilRobberMoved: true,
      });
      return;
    }
    setMapToasts((prev) => prev.filter((t) => t.id !== MAP_TOAST_STICKY_ROBBER_WAIT_ID));
    const rt = mapToastTimersRef.current.get(MAP_TOAST_STICKY_ROBBER_WAIT_ID);
    if (rt != null) {
      window.clearTimeout(rt);
      mapToastTimersRef.current.delete(MAP_TOAST_STICKY_ROBBER_WAIT_ID);
    }
  }, [hasGame, robberWaitPhase, robberWaitActive, playerNames]);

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
    dismissMapToast();
    setRoomCode("");
    setPlayerSecret("");
    setPlayerIndex(null);
    setPlayerNames([]);
    setPlayerIsBot([]);
    setPlayerBotDifficulty([]);
    setPlayerColorIndices([]);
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
  }, [dismissMapToast]);

  const resetConnectionFromRoom = useCallback(() => {
    localStorage.removeItem("catanSession");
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

  const isHost = useMemo(() => {
    if (!socket || !roomCode || !playerSecret || playerIndex === null) return false;
    if (hostPlayerIndex !== null) return playerIndex === hostPlayerIndex;
    return playerIndex === 0;
  }, [socket, roomCode, playerSecret, playerIndex, hostPlayerIndex]);

  const handleStartCountChange = useCallback(
    (v: 2 | 3 | 4) => {
      setStartCount(v);
      if (socket && roomCode && isHost && !game) {
        socket.emit("msg", { type: "SET_ROOM_EXPECTED_PLAYERS", expectedPlayerCount: v });
      }
    },
    [socket, roomCode, isHost, game],
  );

  const handleVictoryPointsToWinChange = useCallback(
    (v: number) => {
      setVictoryPointsToWin(v);
      if (socket && roomCode && isHost && !game) {
        socket.emit("msg", { type: "SET_ROOM_VICTORY_POINTS_TO_WIN", victoryPointsToWin: v });
      }
    },
    [socket, roomCode, isHost, game],
  );

  const handleGameModeChange = useCallback(
    (mode: GameMode) => {
      setGameMode(mode);
      if (mode === "2v2") {
        setStartCount(4);
        setVictoryPointsToWin((prev) => Math.max(prev, VP_TO_WIN_MIN_2V2));
        setTeamLayout([...DEFAULT_LOBBY_TEAM_LAYOUT_4]);
      }
      if (socket && roomCode && isHost && !game) {
        socket.emit("msg", { type: "SET_ROOM_GAME_MODE", gameMode: mode });
      }
    },
    [socket, roomCode, isHost, game],
  );

  const handleTeamLabelChange = useCallback(
    (seatIndex: number, label: TeamLabel) => {
      const prev = teamLayoutRef.current;
      if (seatIndex < 0 || seatIndex >= prev.length) return;
      if (prev[seatIndex] === label) return;
      const next = [...prev];
      next[seatIndex] = label;
      teamLayoutRef.current = next;
      setTeamLayout(next);
      if (socket && roomCode && isHost && !game) {
        socket.emit("msg", { type: "SET_ROOM_TEAM_LAYOUT", teamLayout: next });
      }
    },
    [socket, roomCode, isHost, game],
  );

  const emitPhaseTimers = useCallback(
    (roll: number | null, main: number | null, discard: number | null) => {
      if (socket && roomCode && isHost && !game) {
        socket.emit("msg", {
          type: "SET_ROOM_PHASE_TIMERS",
          rollPhaseSecondsPerTurn: roll,
          mainPhaseSecondsPerTurn: main,
          discardPhaseSecondsPerTurn: discard,
        });
      }
    },
    [socket, roomCode, isHost, game],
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
    if (gameMode === "2v2") {
      if (startCount !== 4) {
        showLobbyToast("2v2 mode requires exactly 4 players.", "error");
        return;
      }
      if (!isBalancedTwoVTwoFour(teamLayout)) {
        showLobbyToast("2v2 needs two Team A seats and two Team B seats.", "error");
        return;
      }
      if (victoryPointsToWin < VP_TO_WIN_MIN_2V2) {
        showLobbyToast(`2v2 needs at least ${VP_TO_WIN_MIN_2V2} victory points.`, "error");
        return;
      }
    }
    send({
      type: "START_GAME",
      playerCount: startCount,
      beginnerMap,
      boardSeed: Date.now(),
      victoryPointsToWin,
      rollPhaseSecondsPerTurn: roomRollPhaseSecondsPerTurn,
      mainPhaseSecondsPerTurn: roomMainPhaseSecondsPerTurn,
      discardPhaseSecondsPerTurn: roomDiscardPhaseSecondsPerTurn,
      gameMode,
      teamLayout: gameMode === "2v2" ? [...teamLayout] : undefined,
    });
  }, [
    playerNames.length,
    startCount,
    showLobbyToast,
    send,
    beginnerMap,
    victoryPointsToWin,
    roomRollPhaseSecondsPerTurn,
    roomMainPhaseSecondsPerTurn,
    roomDiscardPhaseSecondsPerTurn,
    gameMode,
    teamLayout,
  ]);

  const leaveRoom = useCallback(() => {
    const sock = socketRef.current;
    if (sock?.connected) {
      sock.emit("msg", { type: "LEAVE_ROOM" });
    }
    dismissLobbyToast();
    skipHomeUrlSyncRef.current = true;
    resetConnectionFromRoom();
    navigate("/", { replace: true });
    window.setTimeout(() => {
      skipHomeUrlSyncRef.current = false;
    }, 0);
  }, [resetConnectionFromRoom, navigate, dismissLobbyToast]);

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
    const target = `/room/${roomCode}`;
    if (location.pathname === target) return;
    if (location.pathname === "/") {
      resetConnectionFromRoom();
      return;
    }
    navigate(target, { replace: true });
  }, [roomCode, location.pathname, navigate, resetConnectionFromRoom]);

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

    const tryReconnect = () => {
      const saved = localStorage.getItem("catanSession");
      if (!saved) return;
      let rc: string;
      let ps: string;
      try {
        const parsed = JSON.parse(saved) as { roomCode: string; playerSecret: string };
        rc = parsed.roomCode;
        ps = parsed.playerSecret;
      } catch {
        return;
      }
      const pathRoom = urlRoomRef.current;
      if (pathRoom) {
        if (rc.toUpperCase().trim() !== pathRoom) return;
      }
      s.emit("msg", { type: "RECONNECT", roomCode: rc, playerSecret: ps });
    };

    s.on("connect", tryReconnect);

    s.on("msg", (m: WireServerMessage) => {
      if (m.type === "ROOM_STATUS") {
        const pathRoom = urlRoomRef.current;
        if (!pathRoom || m.roomCode.toUpperCase() !== pathRoom) return;
        if (m.status === "open") return;
        const msg =
          m.status === "not_found"
            ? "No room exists with that code."
            : m.status === "started"
              ? "That match has already started."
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
          showMapToastRef.current(line, "info");
        } else if (roomCodeRef.current) {
          showLobbyToastRef.current(line, "info");
        }
        return;
      }
      if (m.type === "ERROR") {
        setPendingJoinTo(null);
        if (gameRef.current && m.code === "ILLEGAL_MOVE") {
          showMapToastRef.current(`${m.code}: ${m.message}`, "error");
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
        });
        localStorage.setItem(
          "catanSession",
          JSON.stringify({
            roomCode: m.roomCode,
            playerSecret: m.playerSecret,
            playerIndex: m.playerIndex,
          }),
        );
        navigateRef.current(`/room/${m.roomCode}`, { replace: true });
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
          setPlayerBotDifficulty(m.playerBotDifficulty as (BotDifficulty | null)[]);
        } else if (Array.isArray(m.playerNames)) {
          setPlayerBotDifficulty(m.playerNames.map(() => null));
        }
        if (Array.isArray(m.playerColorIndices)) {
          setPlayerColorIndices(m.playerColorIndices as PlayerColorIndex[]);
        }
        if (typeof m.aiBotAvailable === "boolean") {
          setAiBotAvailable(m.aiBotAvailable);
        }
        if (typeof m.roomPublic === "boolean") setRoomPublic(m.roomPublic);
        if (
          m.roomExpectedPlayers === 2 ||
          m.roomExpectedPlayers === 3 ||
          m.roomExpectedPlayers === 4
        ) {
          setStartCount(m.roomExpectedPlayers);
        }
        if (
          typeof m.roomVictoryPointsToWin === "number" &&
          Number.isFinite(m.roomVictoryPointsToWin)
        ) {
          setVictoryPointsToWin(m.roomVictoryPointsToWin);
        }
        if (m.roomGameMode === "ffa" || m.roomGameMode === "2v2") {
          setGameMode(m.roomGameMode);
        }
        if (
          Array.isArray(m.roomTeamLayout) &&
          m.roomTeamLayout.length > 0 &&
          m.roomTeamLayout.every((l) => l === "A" || l === "B")
        ) {
          setTeamLayout(m.roomTeamLayout as TeamLabel[]);
        }
        if (typeof m.hostPlayerIndex === "number") {
          setHostPlayerIndex(m.hostPlayerIndex);
        }
        if (typeof m.yourPlayerIndex === "number") {
          setPlayerIndex(m.yourPlayerIndex);
          const stored = (() => {
            try {
              return localStorage.getItem("catanSession");
            } catch {
              return null;
            }
          })();
          if (stored) {
            try {
              const o = JSON.parse(stored) as { roomCode?: string; playerSecret?: string };
              if (o.playerSecret) {
                localStorage.setItem(
                  "catanSession",
                  JSON.stringify({
                    ...o,
                    playerIndex: m.yourPlayerIndex,
                  }),
                );
              }
            } catch {
            }
          }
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
          setGame(nextGame);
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
      s.removeAllListeners();
      socketRef.current = null;
      setSocket(null);
      s.disconnect();
    };
  }, [socketBootId]);

  useEffect(() => {
    return () => {
      mapToastTimersRef.current.forEach((t) => window.clearTimeout(t));
      mapToastTimersRef.current.clear();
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

  const lobbyPlayerIsBotPadded = useMemo(
    () => playerNames.map((_, i) => playerIsBot[i] ?? false),
    [playerNames, playerIsBot],
  );

  const lobbyPlayerBotDifficultyPadded = useMemo<(BotDifficulty | null)[]>(
    () => playerNames.map((_, i) => (playerIsBot[i] ? (playerBotDifficulty[i] ?? "hard") : null)),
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
    if (!game || playerIndex === null) return;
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
      const newEntries = deriveGameLogEvents(prev, game, namesForRoster, playerIndex);
      appendLogEntries(newEntries);
      const mapToastEntries = newEntries.filter((e) => e.mapToast);
      for (const line of mapToastEntries) {
        const kind =
          line.tone === "you-lose" ||
          (line.tone === "you-gain" && /stole/i.test(logEntryToPlainText(line)))
            ? "steal"
            : "info";
        showMapToastRef.current(
          logEntryToPlainText(line),
          kind,
          line.mapToastStickyUntilDiscardDone ? { stickyUntilDiscardPhaseEnds: true } : undefined,
        );
      }

      // Toast only when a trade actually completes (cards switch hands).
      if (prev.tradeOffer && !game.tradeOffer) {
        const from = prev.tradeOffer.from;
        const isDirect = prev.tradeOffer.kind === "direct";
        const resKeys = ["wood", "brick", "sheep", "wheat", "ore"] as const;
        const fmtBundle = (items: { r: (typeof resKeys)[number]; n: number }[]) => {
          if (items.length === 0) return "nothing";
          return items.map((x) => `${x.n} ${x.r}`).join(", ");
        };
        const partner = (() => {
          if (isDirect) return prev.tradeOffer.to ?? null;
          for (let i = 0; i < prev.playerCount; i++) {
            if (i === from) continue;
            const before = prev.resources[i]!;
            const after = game.resources[i]!;
            const changed = resKeys.some((r) => (before as any)[r] !== (after as any)[r]);
            if (changed) return i;
          }
          return null;
        })();
        if (partner !== null) {
          const viewerInvolved = from === playerIndex || partner === playerIndex;
          const fromName = namesForRoster[from] ?? `Player ${from}`;
          const partnerName = namesForRoster[partner] ?? `Player ${partner}`;
          const beforeFrom = prev.resources[from]!;
          const afterFrom = game.resources[from]!;
          const beforeP = prev.resources[partner]!;
          const afterP = game.resources[partner]!;
          const anySwitch =
            resKeys.some((r) => (beforeFrom as any)[r] !== (afterFrom as any)[r]) &&
            resKeys.some((r) => (beforeP as any)[r] !== (afterP as any)[r]);
          if (anySwitch) {
            const fromDelta = resKeys.map((r) => ({
              r,
              d: (afterFrom as any)[r] - (beforeFrom as any)[r],
            })) as {
              r: (typeof resKeys)[number];
              d: number;
            }[];
            const fromGave = fromDelta.filter((x) => x.d < 0).map((x) => ({ r: x.r, n: -x.d }));
            const fromGot = fromDelta.filter((x) => x.d > 0).map((x) => ({ r: x.r, n: x.d }));

            if (viewerInvolved) {
              const youAreFrom = playerIndex === from;
              const other = youAreFrom ? partnerName : fromName;
              const gave = youAreFrom ? fmtBundle(fromGave) : fmtBundle(fromGot);
              const got = youAreFrom ? fmtBundle(fromGot) : fmtBundle(fromGave);
              showMapToastRef.current(`You traded ${gave} for ${got} with ${other}.`, "info");
            } else {
              showMapToastRef.current(
                `${fromName} traded ${fmtBundle(fromGave)} for ${fmtBundle(fromGot)} with ${partnerName}.`,
                "info",
              );
            }
          }
        }
      }

      // Toast when a maritime (bank) trade completes (bank + exactly one player change).
      // Derived from state diff so everyone sees the same amounts. Guarded so that
      // dice-roll distributions, builds, dev cards, monopoly, and year-of-plenty
      // don't masquerade as bank trades.
      const diceJustRolled = prev.dice === null && game.dice !== null;
      const buildingsChanged =
        prev.settlements.size !== game.settlements.size ||
        prev.cities.size !== game.cities.size ||
        prev.roads.size !== game.roads.size;
      const devHandsChanged = Array.from({ length: game.playerCount }, (_, i) => i).some(
        (i) => (prev.devHands[i]?.length ?? 0) !== (game.devHands[i]?.length ?? 0),
      );
      const inMain = prev.phase === "MAIN" && game.phase === "MAIN";
      if (inMain && !diceJustRolled && !buildingsChanged && !devHandsChanged) {
        const resKeys = ["wood", "brick", "sheep", "wheat", "ore"] as const;
        const fmtBundle = (items: { r: (typeof resKeys)[number]; n: number }[]) => {
          if (items.length === 0) return "nothing";
          return items.map((x) => `${x.n} ${x.r}`).join(", ");
        };
        const bankDelta = resKeys.map((r) => ({
          r,
          d: (game.bank as any)[r] - (prev.bank as any)[r],
        })) as {
          r: (typeof resKeys)[number];
          d: number;
        }[];
        const bankChanged = bankDelta.some((x) => x.d !== 0);
        if (bankChanged) {
          const changedPlayers = Array.from({ length: game.playerCount }, (_, p) => p).filter((p) =>
            resKeys.some((r) => (game.resources[p] as any)[r] !== (prev.resources[p] as any)[r]),
          );
          if (changedPlayers.length === 1) {
            const p = changedPlayers[0]!;
            const pDelta = resKeys.map((r) => ({
              r,
              d: (game.resources[p] as any)[r] - (prev.resources[p] as any)[r],
            })) as {
              r: (typeof resKeys)[number];
              d: number;
            }[];
            const pGave = pDelta.filter((x) => x.d < 0).map((x) => ({ r: x.r, n: -x.d }));
            const pGot = pDelta.filter((x) => x.d > 0).map((x) => ({ r: x.r, n: x.d }));
            // Sanity: player delta should oppose bank delta for at least one resource.
            const opposesBank = resKeys.some((r) => {
              const bd = bankDelta.find((x) => x.r === r)?.d ?? 0;
              const pd = pDelta.find((x) => x.r === r)?.d ?? 0;
              return bd !== 0 && pd !== 0 && Math.sign(bd) === -Math.sign(pd);
            });
            if (opposesBank && (pGave.length > 0 || pGot.length > 0)) {
              const who = p === playerIndex ? "You" : (namesForRoster[p] ?? `Player ${p}`);
              showMapToastRef.current(
                `${who} traded ${fmtBundle(pGave)} for ${fmtBundle(pGot)} with the bank.`,
                "info",
              );
            }
          }
        }
      }
    }
    prevGameRef.current = game;
  }, [game, playerIndex, namesForRoster, appendLogEntries]);

  useLayoutEffect(() => {
    if (!game || playerIndex === null) return;
    const prev = prevGameRef.current;
    if (!prev || prev.version >= game.version) return;
    setGameVisualDeltas(computeGameVisualDeltas(prev, game, playerIndex));
    if (visualDeltasTimeoutRef.current != null) {
      window.clearTimeout(visualDeltasTimeoutRef.current);
    }
    visualDeltasTimeoutRef.current = window.setTimeout(() => {
      setGameVisualDeltas(emptyGameVisualDeltas());
      visualDeltasTimeoutRef.current = null;
    }, 900);
  }, [game, playerIndex]);

  const dockProps = useMemo(() => {
    if (!game || playerIndex === null) return null;
    return {
      game,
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
      playerNames: namesForRoster,
      roomRollPhaseSecondsPerTurn,
      roomMainPhaseSecondsPerTurn,
      rollTimerDeadlineMs,
      rollTimerPausedLeftMs,
      mainTimerDeadlineMs,
      mainTimerPausedLeftMs,
    };
  }, [
    game,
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
    namesForRoster,
    roomRollPhaseSecondsPerTurn,
    roomMainPhaseSecondsPerTurn,
    rollTimerDeadlineMs,
    rollTimerPausedLeftMs,
    mainTimerDeadlineMs,
    mainTimerPausedLeftMs,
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
  const showJoinGate = Boolean(
    urlRoomCode &&
    !game &&
    !joiningThisRoom &&
    (!roomCode || roomCode.toUpperCase() !== urlRoomCode.toUpperCase()),
  );

  const lastInviteRoomProbeRef = useRef<{ code: string; t: number } | null>(null);
  useEffect(() => {
    if (!socket || !showJoinGate || !urlRoomCode) return;
    const code = urlRoomCode.toUpperCase();
    const now = Date.now();
    const prev = lastInviteRoomProbeRef.current;
    if (prev && prev.code === code && now - prev.t < 900) return;
    lastInviteRoomProbeRef.current = { code, t: now };
    socket.emit("msg", { type: "CHECK_ROOM", roomCode: code });
  }, [socket, showJoinGate, urlRoomCode]);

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
                onKickPlayer={(playerIndex) =>
                  socket.emit("msg", { type: "KICK_PLAYER", playerIndex })
                }
                onLeave={leaveRoom}
                startCount={startCount}
                setStartCount={handleStartCountChange}
                victoryPointsToWin={victoryPointsToWin}
                setVictoryPointsToWin={handleVictoryPointsToWinChange}
                gameMode={gameMode}
                setGameMode={handleGameModeChange}
                teamLayout={teamLayout}
                setTeamLabelAt={handleTeamLabelChange}
                beginnerMap={beginnerMap}
                setBeginnerMap={setBeginnerMap}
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
                hostPlayerIndex={hostPlayerIndex}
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
                onKickPlayer={(playerIndex) =>
                  socket.emit("msg", { type: "KICK_PLAYER", playerIndex })
                }
                onLeave={leaveRoom}
                startCount={startCount}
                setStartCount={handleStartCountChange}
                victoryPointsToWin={victoryPointsToWin}
                setVictoryPointsToWin={handleVictoryPointsToWinChange}
                gameMode={gameMode}
                setGameMode={handleGameModeChange}
                teamLayout={teamLayout}
                setTeamLabelAt={handleTeamLabelChange}
                beginnerMap={beginnerMap}
                setBeginnerMap={setBeginnerMap}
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
                hostPlayerIndex={hostPlayerIndex}
              />
            ) : null}
          </>
        )}
        {game && playerIndex !== null && (
          <GameView
            mapTheme={mapTheme}
            phaseBanner={
              <PhaseBanner
                game={game}
                roomCode={roomCode}
                matchDurationLabel={matchDurationLabel}
                playerNames={namesForRoster}
                viewerIndex={playerIndex}
                viewerIsActive={Boolean(active)}
                mapTheme={mapTheme}
                onMapThemeChange={setMapTheme}
                onLeave={leaveRoom}
              />
            }
            board={
              <div className={`board-frame map-theme-${mapTheme}`}>
                <BoardCanvas
                  game={game}
                  viewerIsActive={Boolean(active)}
                  viewerIndex={playerIndex}
                  onRollDice={handleRollDice}
                  onKnightBeforeRoll={handleKnightBeforeRoll}
                >
                  <Board
                    state={game}
                    mapTheme={mapTheme}
                    playerColorIndices={playerColorIndices}
                    highlightVertices={hv}
                    highlightEdges={he}
                    highlightHexes={hh}
                    visualDeltas={gameVisualDeltas}
                    onPickVertex={handlePickVertex}
                    onPickEdge={handlePickEdge}
                    onPickHex={handlePickHex}
                  />
                </BoardCanvas>
                <MapGameToast toasts={mapToasts} />
                <AnimatePresence>
                  {game.tradeOffer ? (
                    <MapTradeOfferOverlay
                      key="map-trade"
                      game={game}
                      viewerIndex={playerIndex}
                      playerNames={namesForRoster}
                      playerColorIndices={playerColorIndices}
                      send={send}
                    />
                  ) : null}
                  {discardNeed != null && game.phase === "DISCARD" ? (
                    <MapDiscardOverlay
                      key="map-discard"
                      game={game}
                      playerIndex={playerIndex}
                      discardNeed={discardNeed}
                      draft={discardDraft}
                      setDraft={setDiscardDraft}
                      send={send}
                      roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
                      discardTimerDeadlineMs={discardTimerDeadlineMs}
                      discardTimerPausedLeftMs={discardTimerPausedLeftMs}
                    />
                  ) : null}
                  {game.phase === "ROBBER_STEAL" && active && stealTargets.length > 0 ? (
                    <MapStealChoiceOverlay
                      key="map-steal"
                      game={game}
                      active={Boolean(active)}
                      stealTargets={stealTargets}
                      playerNames={namesForRoster}
                      playerColorIndices={playerColorIndices}
                      send={send}
                    />
                  ) : null}
                </AnimatePresence>
              </div>
            }
            sidebar={
              <div className="game-sidebar-inner">
                <section className="game-event-log-panel" aria-label="Game log">
                  <h3 className="sidebar-section-title">Game log</h3>
                  <GameEventLog entries={gameLog} />
                </section>
                <section className="game-chat-panel" aria-label="Room chat">
                  <h3 className="sidebar-section-title">Chat</h3>
                  <GameChatPanel
                    messages={chatMessages}
                    viewerIndex={playerIndex}
                    playerColorIndices={playerColorIndices}
                    onSend={sendChat}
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
                    game={game}
                    viewerIndex={playerIndex}
                    playerNames={namesForRoster}
                    playerColorIndices={playerColorIndices}
                    orientation="column"
                  />
                </div>
              </div>
            }
            bottomBar={dockProps ? <GameDockBottomBar {...dockProps} /> : null}
          />
        )}
        {game &&
        playerIndex !== null &&
        game.phase === "ENDED" &&
        game.winner !== null &&
        !winEndModalDismissed ? (
          <WinCelebrationModal
            game={game}
            playerNames={namesForRoster}
            viewerIndex={playerIndex}
            isHost={isHost}
            onAnotherGame={() => socket?.emit("msg", { type: "RETURN_TO_LOBBY" })}
            onLeave={leaveRoom}
            onViewBoard={() => setWinEndModalDismissed(true)}
          />
        ) : null}
        {game &&
        playerIndex !== null &&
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
        <DevCheatPanel socket={socket} />
      ) : null}
    </>
  );
}
