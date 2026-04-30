import { useState } from "react";
import type { Socket } from "socket.io-client";
import { RESOURCES } from "@catan/shared";
import type { DevCardKind, Resource } from "@catan/shared";

const DEV_KINDS: { kind: DevCardKind; label: string }[] = [
  { kind: "knight", label: "Knight" },
  { kind: "vp", label: "VP" },
  { kind: "monopoly", label: "Monopoly" },
  { kind: "year_of_plenty", label: "Year of Plenty" },
  { kind: "road_building", label: "Road Building" },
];

type Props = {
  socket: Socket | null;
};

export function DevCheatPanel({ socket }: Props) {
  const [open, setOpen] = useState(false);

  if (!socket) return null;

  const giveResources = (r: Resource, n: number) => {
    socket.emit("msg", { type: "DEV_GIVE_RESOURCES", resources: { [r]: n } });
  };

  const giveAllResources = (n: number) => {
    const resources: Partial<Record<Resource, number>> = {};
    for (const r of RESOURCES) resources[r] = n;
    socket.emit("msg", { type: "DEV_GIVE_RESOURCES", resources });
  };

  const giveDevCard = (kind: DevCardKind) => {
    socket.emit("msg", { type: "DEV_GIVE_DEV_CARD", kind });
  };

  if (!open) {
    return (
      <button
        type="button"
        className="dev-cheat-toggle"
        onClick={() => setOpen(true)}
        title="Dev cheats (local only)"
        aria-label="Open dev cheats"
      >
        DEV
      </button>
    );
  }

  return (
    <div className="dev-cheat-panel" role="dialog" aria-label="Dev cheats">
      <div className="dev-cheat-head">
        <span>Dev cheats</span>
        <button
          type="button"
          className="dev-cheat-close"
          onClick={() => setOpen(false)}
          aria-label="Close dev cheats"
        >
          ×
        </button>
      </div>

      <div className="dev-cheat-section">
        <h4 className="dev-cheat-title">Give resources (yourself)</h4>
        {RESOURCES.map((r) => (
          <div key={r} className="dev-cheat-row">
            <span className="dev-cheat-label">{r}</span>
            <button type="button" onClick={() => giveResources(r, 1)}>+1</button>
            <button type="button" onClick={() => giveResources(r, 5)}>+5</button>
            <button type="button" onClick={() => giveResources(r, -1)}>−1</button>
          </div>
        ))}
        <div className="dev-cheat-row dev-cheat-row--all">
          <span className="dev-cheat-label">all</span>
          <button type="button" onClick={() => giveAllResources(1)}>+1 each</button>
          <button type="button" onClick={() => giveAllResources(5)}>+5 each</button>
        </div>
      </div>

      <div className="dev-cheat-section">
        <h4 className="dev-cheat-title">Give dev card (yourself)</h4>
        <div className="dev-cheat-dev-grid">
          {DEV_KINDS.map((d) => (
            <button key={d.kind} type="button" onClick={() => giveDevCard(d.kind)}>
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <p className="dev-cheat-hint">
        Resources are pulled from the bank (clamped to bank stock). Dev cards are conjured and
        playable immediately.
      </p>
    </div>
  );
}
