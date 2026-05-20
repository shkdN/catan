import type { PublicRoomSummary } from "@catan/shared";
import { MenuDialog } from "./MenuDialog";

type Props = {
  open: boolean;
  onClose: () => void;
  publicRooms: PublicRoomSummary[];
  onRefresh: () => void;
  onSelectPublicRoom: (code: string) => void;
  onSpectateRoomByCode: (code: string) => void;
};

function formatElapsedSince(startedAtMs: number | null): string | null {
  if (startedAtMs == null) return null;
  const elapsed = Math.max(0, Date.now() - startedAtMs);
  const totalMin = Math.floor(elapsed / 60_000);
  if (totalMin < 1) return "just started";
  if (totalMin < 60) return `${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function PublicRoomsDialog({
  open,
  onClose,
  publicRooms,
  onRefresh,
  onSelectPublicRoom,
  onSpectateRoomByCode,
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
          Open camps that aren't full, plus matches in progress you can watch.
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
            const inProgress = r.status === "in_progress";
            const elapsed = formatElapsedSince(r.matchStartedAtMs);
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
                  {inProgress ? (
                    <span className="public-room-card-meta">
                      Live{elapsed ? ` · ${elapsed}` : ""}
                      {r.spectatorCount > 0 ? ` · ${r.spectatorCount} watching` : ""}
                    </span>
                  ) : r.spectatorCount > 0 ? (
                    <span className="public-room-card-meta">{r.spectatorCount} watching</span>
                  ) : null}
                </div>
                {inProgress ? (
                  <button
                    type="button"
                    className="btn-primary btn-compact public-room-join"
                    onClick={() => {
                      onSpectateRoomByCode(r.code);
                      onClose();
                    }}
                  >
                    Spectate
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-primary btn-compact public-room-join"
                    onClick={() => {
                      onSelectPublicRoom(r.code);
                      onClose();
                    }}
                  >
                    Join
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </MenuDialog>
  );
}
