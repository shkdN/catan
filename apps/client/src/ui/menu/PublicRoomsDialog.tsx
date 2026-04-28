import type { PublicRoomSummary } from "@catan/shared";
import { MenuDialog } from "./MenuDialog";

type Props = {
  open: boolean;
  onClose: () => void;
  publicRooms: PublicRoomSummary[];
  onRefresh: () => void;
  onJoinRoomByCode: (code: string) => void;
};

export function PublicRoomsDialog({
  open,
  onClose,
  publicRooms,
  onRefresh,
  onJoinRoomByCode,
}: Props) {
  return (
    <MenuDialog
      open={open}
      onClose={onClose}
      eyebrow="Public ledger"
      title="Open Lobbies"
      size="lg"
    >
      <div className="public-rooms-dialog-header">
        <p className="menu-dialog-lead public-rooms-dialog-lead">
          Open camps that aren't full. The scroll refreshes automatically.
        </p>
        <button type="button" className="btn-ghost btn-compact" onClick={onRefresh}>
          Refresh
        </button>
      </div>
      {publicRooms.length === 0 ? (
        <div className="public-rooms-empty">
          <p>No open lobbies right now.</p>
          <p className="public-rooms-empty-sub">Create one to light the beacon yourself.</p>
        </div>
      ) : (
        <ul className="public-rooms-grid">
          {publicRooms.map((r) => {
            const pips = new Array(r.maxPlayers).fill(0).map((_, i) => i < r.players);
            return (
              <li key={r.code} className="public-room-card">
                <div className="public-room-card-main">
                  <span className="public-room-card-code" translate="no">
                    {r.code}
                  </span>
                  <span className="public-room-card-host">Host: {r.hostName}</span>
                  <span className="public-room-card-pips" aria-label={`${r.players} of ${r.maxPlayers} players`}>
                    {pips.map((filled, i) => (
                      <span
                        key={i}
                        className={`public-room-pip${filled ? " public-room-pip--filled" : ""}`}
                        aria-hidden
                      />
                    ))}
                    <span className="public-room-card-count">
                      {r.players}/{r.maxPlayers}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-primary btn-compact public-room-join"
                  onClick={() => {
                    onJoinRoomByCode(r.code);
                    onClose();
                  }}
                >
                  Join
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </MenuDialog>
  );
}
