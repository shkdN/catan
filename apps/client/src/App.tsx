import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type { GameCommand, PublicRoomSummary, Resource, WireServerMessage } from "@catan/shared";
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
import { deriveGameLogEvents, type LogEntry } from "./gameLogEvents";
import { emptyResourceBag } from "./tradeDraft";
import { AppShell } from "./ui/AppShell";
import { BankSupplyStrip } from "./ui/BankSupplyStrip";
import { GameDockBottomBar } from "./ui/GameDockBottomBar";
import { GameDockSidebar } from "./ui/GameDockSidebar";
import { GameEventLog } from "./ui/GameEventLog";
import { MapTradeOfferOverlay } from "./ui/MapTradeOfferOverlay";
import { GameView } from "./ui/GameView";
import { LobbyView } from "./ui/LobbyView";
import { PhaseBanner } from "./ui/PhaseBanner";
import { PlayerRoster } from "./ui/PlayerRoster";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3001";

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [roomCode, setRoomCode] = useState("");
  const [playerSecret, setPlayerSecret] = useState("");
  const [playerIndex, setPlayerIndex] = useState<number | null>(null);
  const [playerNames, setPlayerNames] = useState<string[]>([]);
  const [name, setName] = useState("Player");
  const [joinCode, setJoinCode] = useState("");
  const [game, setGame] = useState<GameState | null>(null);
  const [version, setVersion] = useState(0);
  const [startCount, setStartCount] = useState<2 | 3 | 4>(4);
  const [beginnerMap, setBeginnerMap] = useState(false);
  const [roomPublic, setRoomPublic] = useState(false);
  const [createAsPublic, setCreateAsPublic] = useState(false);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [actionMode, setActionMode] = useState<"road" | "settlement" | "city" | null>(null);
  const [discardDraft, setDiscardDraft] = useState<Record<string, number>>({});
  const [monoPick, setMonoPick] = useState<Resource>("wood");
  const [tradeTo, setTradeTo] = useState(1);
  const [tradeGive, setTradeGive] = useState(emptyResourceBag);
  const [tradeWant, setTradeWant] = useState(emptyResourceBag);
  const [yop, setYop] = useState<[Resource, Resource]>(["wheat", "wheat"]);
  const [gameLog, setGameLog] = useState<LogEntry[]>([]);
  const prevGameRef = useRef<GameState | null>(null);
  /** Tracks build counts across state versions so we can clear build mode after a successful place. */
  const prevBuildCountsRef = useRef<{ v: number; roads: number; settlements: number; cities: number } | null>(null);

  const appendLogEntries = useCallback((entries: LogEntry[]) => {
    if (entries.length === 0) return;
    setGameLog((prev) => [...prev, ...entries].slice(-280));
  }, []);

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

  useEffect(() => {
    if (playerIndex === null || !game) return;
    const others = Array.from({ length: game.playerCount }, (_, p) => p).filter((p) => p !== playerIndex);
    if (others.length > 0 && !others.includes(tradeTo)) setTradeTo(others[0]!);
  }, [game, playerIndex, tradeTo]);

  useEffect(() => {
    setTradeWant(emptyResourceBag());
  }, [tradeTo]);

  useEffect(() => {
    const s = io(SOCKET_URL, { transports: ["websocket", "polling"] });
    setSocket(s);
    s.on("msg", (m: WireServerMessage) => {
      if (m.type === "ERROR") {
        pushServerErrorLogRef.current(`${m.code}: ${m.message}`);
        return;
      }
      if (m.type === "JOINED") {
        setRoomCode(m.roomCode);
        setPlayerSecret(m.playerSecret);
        setPlayerIndex(m.playerIndex);
        localStorage.setItem(
          "catanSession",
          JSON.stringify({ roomCode: m.roomCode, playerSecret: m.playerSecret, playerIndex: m.playerIndex }),
        );
      }
      if (m.type === "PUBLIC_ROOMS") {
        setPublicRooms(m.rooms);
        return;
      }
      if (m.type === "STATE") {
        setVersion(m.version);
        if (Array.isArray(m.playerNames)) setPlayerNames(m.playerNames);
        if (typeof m.roomPublic === "boolean") setRoomPublic(m.roomPublic);
        if (m.state) setGame(gameStateFromJson(m.state as SerializedGameState));
        else setGame(null);
      }
    });
    const saved = localStorage.getItem("catanSession");
    if (saved) {
      try {
        const { roomCode: rc, playerSecret: ps } = JSON.parse(saved) as {
          roomCode: string;
          playerSecret: string;
          playerIndex: number;
        };
        s.emit("msg", { type: "RECONNECT", roomCode: rc, playerSecret: ps });
      } catch {
        /* ignore */
      }
    }
    return () => {
      s.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!socket || roomCode || game) return;
    const tick = () => socket.emit("msg", { type: "LIST_PUBLIC_ROOMS" });
    tick();
    const id = window.setInterval(tick, 4000);
    return () => window.clearInterval(id);
  }, [socket, roomCode, game]);

  const isHost = useMemo(() => {
    if (!socket || !roomCode || !playerSecret || playerIndex !== 0) return false;
    return true;
  }, [socket, roomCode, playerSecret, playerIndex]);

  const active = game && playerIndex !== null && game.activePlayer === playerIndex;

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

  const { hv, he, hh } = useMemo(() => {
    const v = new Set<number>();
    const e = new Set<number>();
    const h = new Set<number>();
    if (!game || playerIndex === null || !active) return { hv: v, he: e, hh: h };
    const g = game;
    const p = playerIndex;
    if (g.phase === "SETUP_R1_SETTLEMENT" || g.phase === "SETUP_R2_SETTLEMENT") {
      legalSettlementVertices(g.graph, g.settlements, g.cities, g.roads, p, false).forEach((x) => v.add(x));
    } else if (g.phase === "SETUP_R1_ROAD" || g.phase === "SETUP_R2_ROAD") {
      if (g.lastSettlementVertex !== null)
        legalRoadEdges(g.graph, p, g.roads, g.settlements, g.cities, g.lastSettlementVertex).forEach((x) =>
          e.add(x),
        );
    } else if (g.phase === "ROBBER_MOVE") {
      for (let i = 0; i < g.graph.hexCount; i++) if (i !== g.robberHex) h.add(i);
    } else if (g.phase === "MAIN" || g.phase === "ROAD_BUILDING") {
      if (actionMode === "settlement") {
        if (canPay(g.resources[p], COST_SETTLEMENT) && g.settlementsBuilt[p] < 5) {
          legalSettlementVertices(g.graph, g.settlements, g.cities, g.roads, p, true).forEach((x) => v.add(x));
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
    return { hv: v, he: e, hh: h };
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

  const namesForRoster = useMemo(() => {
    if (!game) return [];
    return Array.from({ length: game.playerCount }, (_, i) => playerNames[i] ?? `Player ${i}`);
  }, [game, playerNames]);

  useEffect(() => {
    if (game) return;
    prevGameRef.current = null;
    setGameLog([]);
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
      appendLogEntries(deriveGameLogEvents(prev, game, namesForRoster, playerIndex));
    }
    prevGameRef.current = game;
  }, [game, playerIndex, namesForRoster, appendLogEntries]);

  const dockProps = useMemo(() => {
    if (!game || playerIndex === null) return null;
    return {
      game,
      playerIndex,
      active: Boolean(active),
      send,
      actionMode,
      setActionMode,
      stealTargets,
      discardNeed,
      discardDraft,
      setDiscardDraft,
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
      playerNames: namesForRoster,
    };
  }, [
    game,
    playerIndex,
    active,
    send,
    actionMode,
    stealTargets,
    discardNeed,
    discardDraft,
    monoPick,
    yop,
    tradeTo,
    tradeGive,
    tradeWant,
    namesForRoster,
  ]);

  if (!socket) {
    return (
      <AppShell>
        <p className="connecting">Connecting…</p>
      </AppShell>
    );
  }

  const headerSubtitle = roomCode ? (game ? `Match · ${roomCode}` : `Lobby · ${roomCode}`) : "Play online";

  return (
    <AppShell subtitle={headerSubtitle} playMode={!!game}>
      {!game && (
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
          onRefreshPublicRooms={() => socket.emit("msg", { type: "LIST_PUBLIC_ROOMS" })}
          onSetRoomPublic={(isPublic) => socket.emit("msg", { type: "SET_ROOM_PUBLIC", isPublic })}
          onCreateRoom={() =>
            socket.emit("msg", {
              type: "CREATE_ROOM",
              playerName: name || "Host",
              isPublic: createAsPublic,
            })
          }
          onJoinRoomByCode={(code) => {
            const c = code.toUpperCase().trim();
            if (!c) return;
            setJoinCode(c);
            socket.emit("msg", { type: "JOIN_ROOM", roomCode: c, playerName: name || "Player" });
          }}
          startCount={startCount}
          setStartCount={setStartCount}
          beginnerMap={beginnerMap}
          setBeginnerMap={setBeginnerMap}
          onStartGame={() =>
            send({ type: "START_GAME", playerCount: startCount, beginnerMap, boardSeed: Date.now() })
          }
        />
      )}
      {game && playerIndex !== null && (
        <GameView
          phaseBanner={
            <PhaseBanner
              game={game}
              version={version}
              roomCode={roomCode}
              playerNames={namesForRoster}
              viewerIndex={playerIndex}
              viewerIsActive={Boolean(active)}
            />
          }
          board={
            <div className="board-frame">
              <BoardCanvas
                game={game}
                viewerIsActive={Boolean(active)}
                viewerIndex={playerIndex}
                onRollDice={() => send({ type: "ROLL_DICE" })}
                onKnightBeforeRoll={() => {
                  const idx = game.devHands[playerIndex].findIndex((c) => c.kind === "knight");
                  if (idx >= 0) send({ type: "PLAY_DEV_BEFORE_ROLL", handIndex: idx });
                }}
              >
                <Board
                  state={game}
                  highlightVertices={hv}
                  highlightEdges={he}
                  highlightHexes={hh}
                  onPickVertex={(v) => {
                    if (game.phase === "SETUP_R1_SETTLEMENT" || game.phase === "SETUP_R2_SETTLEMENT")
                      send({ type: "PLACE_SETUP_SETTLEMENT", vertexId: v });
                    else if (game.phase === "MAIN" && actionMode === "settlement")
                      send({ type: "BUILD_SETTLEMENT", vertexId: v });
                    else if (game.phase === "MAIN" && actionMode === "city") send({ type: "BUILD_CITY", vertexId: v });
                  }}
                  onPickEdge={(edgeId) => {
                    if (game.phase === "SETUP_R1_ROAD" || game.phase === "SETUP_R2_ROAD")
                      send({ type: "PLACE_SETUP_ROAD", edgeId });
                    else send({ type: "BUILD_ROAD", edgeId });
                  }}
                  onPickHex={(hexId) => send({ type: "MOVE_ROBBER", hexId })}
                />
              </BoardCanvas>
              <MapTradeOfferOverlay game={game} viewerIndex={playerIndex} playerNames={namesForRoster} send={send} />
            </div>
          }
          sidebar={
            <div className="game-sidebar-inner">
              <section className="game-event-log-panel" aria-label="Game log">
                <h3 className="sidebar-section-title">Game log</h3>
                <GameEventLog entries={gameLog} />
              </section>
              <BankSupplyStrip bank={game.bank} />
              <div className="sidebar-opponents">
                <h3 className="sidebar-section-title">Players</h3>
                <PlayerRoster
                  game={game}
                  viewerIndex={playerIndex}
                  playerNames={namesForRoster}
                  orientation="column"
                />
              </div>
              {dockProps ? <GameDockSidebar {...dockProps} /> : null}
            </div>
          }
          bottomBar={dockProps ? <GameDockBottomBar {...dockProps} /> : null}
        />
      )}
    </AppShell>
  );
}
