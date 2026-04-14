import { useId } from "react";
import type { PublicRoomSummary } from "@catan/shared";
import { ToggleSwitch } from "./ToggleSwitch";

function LobbyPlayerRoster({
  lobbyPlayerNames,
  viewerPlayerIndex,
}: {
  lobbyPlayerNames: string[];
  viewerPlayerIndex: number | null;
}) {
  if (lobbyPlayerNames.length === 0) return null;
  return (
    <div className="lobby-players-block">
      <p className="section-label" style={{ marginTop: "0.85rem", marginBottom: "0.35rem" }}>
        In this room
      </p>
      <ol className="lobby-player-list">
        {lobbyPlayerNames.map((playerName, i) => (
          <li key={`${i}-${playerName}`} className="lobby-player-list-item">
            <span className="lobby-player-name">{playerName}</span>
            {i === 0 ? <span className="lobby-player-badge">Host</span> : null}
            {viewerPlayerIndex === i ? (
              <span className="lobby-player-badge lobby-player-badge--you">You</span>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

type Props = {
  name: string;
  setName: (v: string) => void;
  joinCode: string;
  setJoinCode: (v: string) => void;
  roomCode: string;
  version: number;
  isHost: boolean;
  roomPublic: boolean;
  createAsPublic: boolean;
  setCreateAsPublic: (v: boolean) => void;
  publicRooms: PublicRoomSummary[];
  onRefreshPublicRooms: () => void;
  onSetRoomPublic: (isPublic: boolean) => void;
  onCreateRoom: () => void;
  startCount: 2 | 3 | 4;
  setStartCount: (v: 2 | 3 | 4) => void;
  beginnerMap: boolean;
  setBeginnerMap: (v: boolean) => void;
  onStartGame: () => void;
  onJoinRoomByCode: (code: string) => void;
  /** When true, only the in-room lobby card (no hero, create, public list, or manual code). */
  roomCardOnly?: boolean;
  /** Names in join order (index 0 is host); empty when not in a lobby room. */
  lobbyPlayerNames: string[];
  viewerPlayerIndex: number | null;
};

function InRoomLobbyCard({
  roomCode,
  version,
  isHost,
  roomPublic,
  onSetRoomPublic,
  startCount,
  setStartCount,
  beginnerMap,
  setBeginnerMap,
  onStartGame,
  lobbyPlayerNames,
  viewerPlayerIndex,
}: Pick<
  Props,
  | "roomCode"
  | "version"
  | "isHost"
  | "roomPublic"
  | "onSetRoomPublic"
  | "startCount"
  | "setStartCount"
  | "beginnerMap"
  | "setBeginnerMap"
  | "onStartGame"
  | "lobbyPlayerNames"
  | "viewerPlayerIndex"
>) {
  const ids = useId();
  return (
    <div className="card">
      <h3>Room {roomCode}</h3>
      <p className="card-muted" style={{ marginTop: 0 }}>
        Share this code. Sync v{version}.
      </p>
      <LobbyPlayerRoster lobbyPlayerNames={lobbyPlayerNames} viewerPlayerIndex={viewerPlayerIndex} />
      {!isHost && (
        <p className="card-muted" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
          You are in the room. Wait for the host to start the game.
        </p>
      )}
      {isHost && (
        <div style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
          <p className="section-label" style={{ marginTop: 0 }}>
            Host — room visibility
          </p>
          <div className="switch-field">
            <ToggleSwitch
              id={`${ids}-room-public`}
              checked={roomPublic}
              onCheckedChange={onSetRoomPublic}
            />
            <label htmlFor={`${ids}-room-public`} className="switch-field-label">
              Public room (listed for players browsing open games)
            </label>
          </div>
          <p className="section-label" style={{ marginTop: "1rem" }}>
            Host — start match
          </p>
          <div className="row">
            <label className="field">
              <span>Players</span>
              <select value={startCount} onChange={(e) => setStartCount(Number(e.target.value) as 2 | 3 | 4)}>
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={4}>4</option>
              </select>
            </label>
            <div className="switch-field switch-field--inline">
              <ToggleSwitch
                id={`${ids}-beginner`}
                checked={beginnerMap}
                onCheckedChange={setBeginnerMap}
              />
              <label htmlFor={`${ids}-beginner`} className="switch-field-label">
                Beginner map
              </label>
            </div>
            <button type="button" className="btn-primary" onClick={onStartGame}>
              Start game
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LobbyHomePanel({
  name,
  setName,
  joinCode,
  setJoinCode,
  roomCode,
  version,
  isHost,
  roomPublic,
  createAsPublic,
  setCreateAsPublic,
  publicRooms,
  onRefreshPublicRooms,
  onSetRoomPublic,
  onCreateRoom,
  startCount,
  setStartCount,
  beginnerMap,
  setBeginnerMap,
  onStartGame,
  onJoinRoomByCode,
  lobbyPlayerNames,
  viewerPlayerIndex,
}: Omit<Props, "roomCardOnly">) {
  const homeIds = useId();

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <p className="hero-eyebrow">Online board</p>
          <h1 className="hero-title">Trade, build, and settle the isle</h1>
          <p className="hero-sub">
            Create a room, share the code with friends, or browse open public lobbies. Host picks player count and map
            style before sailing.
          </p>
          <p className="hero-tagline">Trade · Build · Settle</p>
        </div>
      </section>

      <div className="card">
        <h3>{roomCode ? `Room ${roomCode}` : "Lobby"}</h3>
        <p className="card-muted" style={{ marginTop: 0 }}>
          {roomCode ? `Share this code. Sync v${version}.` : "Create a new room or join with a code."}
        </p>
        {roomCode ? <LobbyPlayerRoster lobbyPlayerNames={lobbyPlayerNames} viewerPlayerIndex={viewerPlayerIndex} /> : null}
        <div className="row" style={{ marginTop: "0.75rem" }}>
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </label>
          <button type="button" className="btn-primary" onClick={onCreateRoom}>
            Create room
          </button>
        </div>
        {!roomCode && (
          <div className="switch-field" style={{ marginTop: "0.65rem" }}>
            <ToggleSwitch
              id={`${homeIds}-create-public`}
              checked={createAsPublic}
              onCheckedChange={setCreateAsPublic}
            />
            <label htmlFor={`${homeIds}-create-public`} className="switch-field-label">
              List this room publicly (others can join from the browser below)
            </label>
          </div>
        )}
        <div className="row" style={{ marginTop: "0.65rem" }}>
          <label className="field">
            <span>Room code</span>
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="ABCD"
              style={{ width: "6rem", letterSpacing: "0.12em", fontWeight: 700 }}
            />
          </label>
          <button type="button" className="btn-ghost" onClick={() => onJoinRoomByCode(joinCode.trim())}>
            Join
          </button>
        </div>
        {roomCode && !isHost && (
          <p className="card-muted" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
            You are in the room. Wait for the host to start the game.
          </p>
        )}
        {roomCode && isHost && (
          <div style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
            <p className="section-label" style={{ marginTop: 0 }}>
              Host — room visibility
            </p>
            <div className="switch-field">
              <ToggleSwitch
                id={`${homeIds}-room-public`}
                checked={roomPublic}
                onCheckedChange={onSetRoomPublic}
              />
              <label htmlFor={`${homeIds}-room-public`} className="switch-field-label">
                Public room (listed for players browsing open games)
              </label>
            </div>
            <p className="section-label" style={{ marginTop: "1rem" }}>
              Host — start match
            </p>
            <div className="row">
              <label className="field">
                <span>Players</span>
                <select value={startCount} onChange={(e) => setStartCount(Number(e.target.value) as 2 | 3 | 4)}>
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                  <option value={4}>4</option>
                </select>
              </label>
              <div className="switch-field switch-field--inline">
                <ToggleSwitch
                  id={`${homeIds}-beginner`}
                  checked={beginnerMap}
                  onCheckedChange={setBeginnerMap}
                />
                <label htmlFor={`${homeIds}-beginner`} className="switch-field-label">
                  Beginner map
                </label>
              </div>
              <button type="button" className="btn-primary" onClick={onStartGame}>
                Start game
              </button>
            </div>
          </div>
        )}
      </div>

      {!roomCode && (
        <div className="card" style={{ marginTop: "1rem" }}>
          <div className="public-rooms-header">
            <h3 style={{ margin: 0 }}>Public rooms</h3>
            <button type="button" className="btn-ghost btn-compact" onClick={onRefreshPublicRooms}>
              Refresh
            </button>
          </div>
          <p className="card-muted" style={{ marginTop: "0.35rem" }}>
            Open lobbies in progress (not full, match not started). Updates every few seconds.
          </p>
          {publicRooms.length === 0 ? (
            <p className="card-muted" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
              No public rooms right now.
            </p>
          ) : (
            <ul className="public-rooms-list">
              {publicRooms.map((r) => (
                <li key={r.code} className="public-rooms-row">
                  <div>
                    <code className="public-rooms-code">{r.code}</code>
                    <span className="card-muted public-rooms-meta">
                      {" "}
                      · {r.players}/{r.maxPlayers} · host {r.hostName}
                    </span>
                  </div>
                  <button type="button" className="btn-primary btn-compact" onClick={() => onJoinRoomByCode(r.code)}>
                    Join
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

export function LobbyView({
  roomCardOnly = false,
  ...rest
}: Props) {
  if (roomCardOnly) {
    return (
      <InRoomLobbyCard
        roomCode={rest.roomCode}
        version={rest.version}
        isHost={rest.isHost}
        roomPublic={rest.roomPublic}
        onSetRoomPublic={rest.onSetRoomPublic}
        startCount={rest.startCount}
        setStartCount={rest.setStartCount}
        beginnerMap={rest.beginnerMap}
        setBeginnerMap={rest.setBeginnerMap}
        onStartGame={rest.onStartGame}
        lobbyPlayerNames={rest.lobbyPlayerNames}
        viewerPlayerIndex={rest.viewerPlayerIndex}
      />
    );
  }

  return <LobbyHomePanel {...rest} />;
}
