import { generateRandomName } from "../randomName";

type Props = {
  roomCode: string;
  name: string;
  setName: (v: string) => void;
  onJoin: () => void;
  errorText: string | null;
};

export function RoomJoinView({ roomCode, name, setName, onJoin, errorText }: Props) {
  return (
    <div className="lobby-home lobby-join-page">
      <section className="hero hero--room-link">
        <div className="hero-inner">
          <p className="hero-eyebrow">You have an invite</p>
          <h1 className="hero-title">Join this room</h1>
          <p className="hero-sub">Pick the name others will see, then enter the lobby.</p>
          <p className="hero-tagline">Trade · Build · Settle</p>
        </div>
      </section>

      <div className="card lobby-room-card lobby-join-card">
        <div className="room-code-heading room-code-heading--solo">
          <div className="room-code-heading-main">
            <p className="room-code-heading-label">Room code</p>
            <p className="room-code-heading-value" translate="no">
              {roomCode}
            </p>
          </div>
        </div>
        <p className="card-muted lobby-room-lead">
          If this is not the room you expected, ask the host for the correct link.
        </p>
        {errorText ? (
          <p className="lobby-error" role="alert">
            {errorText}
          </p>
        ) : null}
        <div className="lobby-panel-actions lobby-join-actions">
          <label className="field lobby-field-grow">
            <span>Your name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="How you appear in the lobby" />
          </label>
          <button type="button" className="btn-ghost btn-compact" onClick={() => setName(generateRandomName())}>
            Randomize
          </button>
          <button type="button" className="btn-primary lobby-panel-primary" onClick={onJoin}>
            Join room
          </button>
        </div>
      </div>
    </div>
  );
}
