import type { Socket } from "socket.io-client";

type Props = {
  socket: Socket;
  name: string;
  setName: (v: string) => void;
  joinCode: string;
  setJoinCode: (v: string) => void;
  roomCode: string;
  version: number;
  isHost: boolean;
  startCount: 2 | 3 | 4;
  setStartCount: (v: 2 | 3 | 4) => void;
  beginnerMap: boolean;
  setBeginnerMap: (v: boolean) => void;
  onStartGame: () => void;
};

export function LobbyView({
  socket,
  name,
  setName,
  joinCode,
  setJoinCode,
  roomCode,
  version,
  isHost,
  startCount,
  setStartCount,
  beginnerMap,
  setBeginnerMap,
  onStartGame,
}: Props) {
  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <p className="hero-eyebrow">Online board</p>
          <h1 className="hero-title">Trade, build, and settle the isle</h1>
          <p className="hero-sub">
            Create a room, share the code with friends, and play together in real time. Host picks player count and map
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
        <div className="row" style={{ marginTop: "0.75rem" }}>
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </label>
          <button
            type="button"
            className="btn-primary"
            onClick={() => socket.emit("msg", { type: "CREATE_ROOM", playerName: name || "Host" })}
          >
            Create room
          </button>
        </div>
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
          <button
            type="button"
            className="btn-ghost"
            onClick={() =>
              socket.emit("msg", { type: "JOIN_ROOM", roomCode: joinCode.trim(), playerName: name || "Player" })
            }
          >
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
              <label className="field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem" }}>
                <input type="checkbox" checked={beginnerMap} onChange={(e) => setBeginnerMap(e.target.checked)} />
                <span style={{ textTransform: "none", letterSpacing: "0", fontWeight: 500 }}>Beginner map</span>
              </label>
              <button type="button" className="btn-primary" onClick={onStartGame}>
                Start game
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
