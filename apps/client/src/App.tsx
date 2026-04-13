import { useCallback, useEffect, useMemo, useState } from "react";
import { io, Socket } from "socket.io-client";
import type { GameCommand, Resource, WireServerMessage } from "@catan/shared";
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
import { emptyResourceBag } from "./tradeDraft";
import { AppShell } from "./ui/AppShell";
import { GameDock } from "./ui/GameDock";
import { GameView } from "./ui/GameView";
import { LobbyView } from "./ui/LobbyView";
import { PhaseBanner } from "./ui/PhaseBanner";
import { PlayerRoster } from "./ui/PlayerRoster";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3001";

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState("");
  const [playerSecret, setPlayerSecret] = useState("");
  const [playerIndex, setPlayerIndex] = useState<number | null>(null);
  const [playerNames, setPlayerNames] = useState<string[]>([]);
  const [name, setName] = useState("Player");
  const [joinCode, setJoinCode] = useState("");
  const [game, setGame] = useState<GameState | null>(null);
  const [version, setVersion] = useState(0);
  const [startCount, setStartCount] = useState<2 | 3 | 4>(4);
  const [beginnerMap, setBeginnerMap] = useState(true);
  const [actionMode, setActionMode] = useState<"road" | "settlement" | "city" | null>(null);
  const [discardDraft, setDiscardDraft] = useState<Record<string, number>>({});
  const [monoPick, setMonoPick] = useState<Resource>("wood");
  const [tradeTo, setTradeTo] = useState(1);
  const [tradeGive, setTradeGive] = useState(emptyResourceBag);
  const [tradeWant, setTradeWant] = useState(emptyResourceBag);
  const [yop, setYop] = useState<[Resource, Resource]>(["wheat", "wheat"]);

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
      setErr(null);
      if (m.type === "ERROR") setErr(`${m.code}: ${m.message}`);
      if (m.type === "JOINED") {
        setRoomCode(m.roomCode);
        setPlayerSecret(m.playerSecret);
        setPlayerIndex(m.playerIndex);
        localStorage.setItem(
          "catanSession",
          JSON.stringify({ roomCode: m.roomCode, playerSecret: m.playerSecret, playerIndex: m.playerIndex }),
        );
      }
      if (m.type === "STATE") {
        setVersion(m.version);
        if (Array.isArray(m.playerNames)) setPlayerNames(m.playerNames);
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

  const isHost = useMemo(() => {
    if (!socket || !roomCode || !playerSecret || playerIndex !== 0) return false;
    return true;
  }, [socket, roomCode, playerSecret, playerIndex]);

  const active = game && playerIndex !== null && game.activePlayer === playerIndex;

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
          socket={socket}
          name={name}
          setName={setName}
          joinCode={joinCode}
          setJoinCode={setJoinCode}
          roomCode={roomCode}
          version={version}
          isHost={isHost}
          startCount={startCount}
          setStartCount={setStartCount}
          beginnerMap={beginnerMap}
          setBeginnerMap={setBeginnerMap}
          onStartGame={() =>
            send({ type: "START_GAME", playerCount: startCount, beginnerMap, boardSeed: Date.now() })
          }
        />
      )}
      {err && <div className="error">{err}</div>}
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
              onRollDice={() => send({ type: "ROLL_DICE" })}
              onKnightBeforeRoll={() => {
                const idx = game.devHands[playerIndex].findIndex((c) => c.kind === "knight");
                if (idx >= 0) send({ type: "PLAY_DEV_BEFORE_ROLL", handIndex: idx });
              }}
            />
          }
          playerRoster={<PlayerRoster game={game} viewerIndex={playerIndex} playerNames={namesForRoster} />}
          board={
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
          }
          dock={
            <GameDock
              game={game}
              playerIndex={playerIndex}
              active={!!active}
              send={send}
              actionMode={actionMode}
              setActionMode={setActionMode}
              stealTargets={stealTargets}
              discardNeed={discardNeed}
              discardDraft={discardDraft}
              setDiscardDraft={setDiscardDraft}
              monoPick={monoPick}
              setMonoPick={setMonoPick}
              yop={yop}
              setYop={setYop}
              tradeTo={tradeTo}
              setTradeTo={setTradeTo}
              tradeGive={tradeGive}
              setTradeGive={setTradeGive}
              tradeWant={tradeWant}
              setTradeWant={setTradeWant}
              playerNames={namesForRoster}
            />
          }
        />
      )}
    </AppShell>
  );
}
