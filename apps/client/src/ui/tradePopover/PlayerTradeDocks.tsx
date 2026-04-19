import { ResourceGlyph } from "../ResourceGlyph";
import type { PlayerTradeDocksProps } from "./types";

export function PlayerTradeDocks({ twoForOne, threeForOne }: PlayerTradeDocksProps) {
  if (twoForOne.length === 0 && !threeForOne) return null;
  return (
    <div className="trade-pop-owned-docks" aria-label="Harbors you control">
      {twoForOne.map((r) => (
        <span key={r} className="trade-pop-dock-chip trade-pop-dock-chip--2" title={`2:1 ${r} port`}>
          <ResourceGlyph resource={r} size={15} strokeWidth={2} />
          <span className="trade-pop-dock-ratio">2:1</span>
        </span>
      ))}
      {threeForOne ? (
        <span className="trade-pop-dock-chip trade-pop-dock-chip--3" title="3:1 generic port">
          <span className="trade-pop-dock-any" aria-hidden>
            ?
          </span>
          <span className="trade-pop-dock-ratio">3:1</span>
        </span>
      ) : null}
    </div>
  );
}
