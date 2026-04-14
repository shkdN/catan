type Props = {
  roomCode: string;
  name: string;
  setName: (v: string) => void;
  onJoin: () => void;
  errorText: string | null;
};

export function RoomJoinView({ roomCode, name, setName, onJoin, errorText }: Props) {
  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <p className="hero-eyebrow">Join a room</p>
          <h1 className="hero-title">Room {roomCode}</h1>
          <p className="hero-sub">Choose the name others will see, then join this lobby.</p>
          <p className="hero-tagline">Trade · Build · Settle</p>
        </div>
      </section>

      <div className="card">
        <h3>Join room</h3>
        <p className="card-muted" style={{ marginTop: 0 }}>
          You are not connected to this room yet. Ask the host for this link if you expected a different code.
        </p>
        {errorText ? (
          <p className="lobby-error" role="alert">
            {errorText}
          </p>
        ) : null}
        <div className="row" style={{ marginTop: "0.75rem" }}>
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </label>
          <button type="button" className="btn-primary" onClick={onJoin}>
            Join room
          </button>
        </div>
      </div>
    </>
  );
}
