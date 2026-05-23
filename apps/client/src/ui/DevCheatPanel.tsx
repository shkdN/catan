import { useMemo, useState } from "react";
import type { Socket } from "socket.io-client";
import { RESOURCES } from "@catan/shared";
import type { DevCardKind, Resource } from "@catan/shared";
import type { GameState } from "@catan/engine";
import type { ChitAnimKind } from "../board/chitAnim";

const DEV_KINDS: { kind: DevCardKind; label: string }[] = [
  { kind: "knight", label: "Knight" },
  { kind: "vp", label: "VP" },
  { kind: "monopoly", label: "Monopoly" },
  { kind: "year_of_plenty", label: "Year of Plenty" },
  { kind: "road_building", label: "Road Building" },
];

const PHASE_SWEEP_LABELS = [
  "Discard",
  "Robber moves",
  "Choose a victim",
  "Road Building",
  "Match ended",
] as const;

const CHIT_ANIM_KINDS: ChitAnimKind[] = [
  "flip",
  "spin",
  "swap",
  "pop",
  "gather",
  "wave",
  "cascade",
  "dissolve",
  "slotMachine",
  "tornado",
];

export type AnimationTriggers = {
  matchStart(): void;
  yourTurnFlash(): void;
  phaseSweep(label: (typeof PHASE_SWEEP_LABELS)[number]): void;
  devCardReveal(kind: DevCardKind): void;
  devCardPlay(
    kind: "roadBuilding" | "yop" | "monopoly",
    picks?: [Resource, Resource],
  ): void;
  monopolyLightning(player: number, lostFrom: number[]): void;
  knightFlight(player: number, targetHex: number): void;
  citySparkle(vertex: number): void;
  awardTakeover(
    award: "longestRoad" | "largestArmy",
    to: number,
    from: number | null,
  ): void;
  winOverlay(winner: number): void;
  reshuffleChits(kind: ChitAnimKind): void;
  cardFlyDemo(): void;
};

type Props = {
  socket: Socket | null;
  triggers: AnimationTriggers;
  playerIndex: number;
  playerNames: string[];
  game: GameState;
};

/**
 * Pick a vertex the picked player visibly owns (settlement or city). Falls
 * back to the lowest-id occupied vertex on the board, then to vertex 0 —
 * the city sparkle just needs a real coordinate to anchor to.
 */
function pickOwnedVertex(game: GameState, player: number): number {
  for (const [v, p] of game.settlements) if (p === player) return v;
  for (const [v, p] of game.cities) if (p === player) return v;
  const firstOccupied =
    [...game.settlements.keys()][0] ?? [...game.cities.keys()][0] ?? 0;
  return firstOccupied;
}

export function DevCheatPanel({
  socket,
  triggers,
  playerIndex,
  playerNames,
  game,
}: Props) {
  const [open, setOpen] = useState(false);
  const [devKind, setDevKind] = useState<DevCardKind>("knight");
  const [playKind, setPlayKind] = useState<"roadBuilding" | "yop" | "monopoly">("yop");
  const [sweepLabel, setSweepLabel] = useState<(typeof PHASE_SWEEP_LABELS)[number]>(
    "Robber moves",
  );
  const [chitKind, setChitKind] = useState<ChitAnimKind>("flip");
  const [awardKind, setAwardKind] = useState<"longestRoad" | "largestArmy">("longestRoad");
  const [targetSeat, setTargetSeat] = useState<number>(playerIndex);

  const seatOptions = useMemo(
    () =>
      Array.from({ length: game.playerCount }, (_, i) => ({
        value: i,
        label: playerNames[i] ?? `Player ${i}`,
      })),
    [game.playerCount, playerNames],
  );

  const opponents = useMemo(
    () => seatOptions.filter((o) => o.value !== playerIndex).map((o) => o.value),
    [seatOptions, playerIndex],
  );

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

      <div className="dev-cheat-section">
        <h4 className="dev-cheat-title">Trigger animations</h4>

        <div className="dev-cheat-row">
          <span className="dev-cheat-label">Subject</span>
          <select
            value={targetSeat}
            onChange={(e) => setTargetSeat(Number(e.target.value))}
            className="dev-cheat-select"
            aria-label="Target seat for player-scoped triggers"
          >
            {seatOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value === playerIndex ? `${o.label} (you)` : o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="dev-cheat-dev-grid">
          <button type="button" onClick={triggers.matchStart}>Match start</button>
          <button type="button" onClick={triggers.yourTurnFlash}>Your turn flash</button>
          <button type="button" onClick={triggers.cardFlyDemo}>Card fly (1× each)</button>
        </div>

        <div className="dev-cheat-trigger-row">
          <select
            value={sweepLabel}
            onChange={(e) =>
              setSweepLabel(e.target.value as (typeof PHASE_SWEEP_LABELS)[number])
            }
            className="dev-cheat-select"
            aria-label="Phase sweep label"
          >
            {PHASE_SWEEP_LABELS.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
          <button type="button" onClick={() => triggers.phaseSweep(sweepLabel)}>
            Phase sweep
          </button>
        </div>

        <div className="dev-cheat-trigger-row">
          <select
            value={devKind}
            onChange={(e) => setDevKind(e.target.value as DevCardKind)}
            className="dev-cheat-select"
            aria-label="Dev card kind"
          >
            {DEV_KINDS.map((d) => (
              <option key={d.kind} value={d.kind}>{d.label}</option>
            ))}
          </select>
          <button type="button" onClick={() => triggers.devCardReveal(devKind)}>
            Dev reveal
          </button>
        </div>

        <div className="dev-cheat-trigger-row">
          <select
            value={playKind}
            onChange={(e) =>
              setPlayKind(e.target.value as "roadBuilding" | "yop" | "monopoly")
            }
            className="dev-cheat-select"
            aria-label="Dev card play kind"
          >
            <option value="yop">Year of Plenty</option>
            <option value="roadBuilding">Road Building</option>
            <option value="monopoly">Monopoly</option>
          </select>
          <button
            type="button"
            onClick={() =>
              triggers.devCardPlay(
                playKind,
                playKind === "yop" ? ["wheat", "ore"] : undefined,
              )
            }
          >
            Dev play
          </button>
        </div>

        <div className="dev-cheat-trigger-row">
          <select
            value={awardKind}
            onChange={(e) => setAwardKind(e.target.value as "longestRoad" | "largestArmy")}
            className="dev-cheat-select"
            aria-label="Award kind"
          >
            <option value="longestRoad">Longest Road</option>
            <option value="largestArmy">Largest Army</option>
          </select>
          <button
            type="button"
            onClick={() => {
              // "Take from" the first opponent so the banner reads as a takeover.
              const from = opponents.length > 0 ? opponents[0]! : null;
              triggers.awardTakeover(awardKind, targetSeat, from);
            }}
          >
            Award (take)
          </button>
          <button
            type="button"
            onClick={() => triggers.awardTakeover(awardKind, targetSeat, null)}
            title="Fresh claim (no previous holder)"
          >
            Claim
          </button>
        </div>

        <div className="dev-cheat-trigger-row">
          <select
            value={chitKind}
            onChange={(e) => setChitKind(e.target.value as ChitAnimKind)}
            className="dev-cheat-select"
            aria-label="Reshuffle animation kind"
          >
            {CHIT_ANIM_KINDS.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
          <button type="button" onClick={() => triggers.reshuffleChits(chitKind)}>
            Reshuffle chits
          </button>
        </div>

        <div className="dev-cheat-dev-grid">
          <button
            type="button"
            onClick={() =>
              triggers.monopolyLightning(
                targetSeat,
                opponents.filter((p) => p !== targetSeat),
              )
            }
          >
            Monopoly bolts
          </button>
          <button
            type="button"
            onClick={() => triggers.knightFlight(targetSeat, game.robberHex)}
          >
            Knight flight
          </button>
          <button
            type="button"
            onClick={() => triggers.citySparkle(pickOwnedVertex(game, targetSeat))}
          >
            City sparkle
          </button>
          <button type="button" onClick={() => triggers.winOverlay(targetSeat)}>
            Win overlay
          </button>
        </div>
      </div>

      <p className="dev-cheat-hint">
        Resources are pulled from the bank (clamped to bank stock). Dev cards are conjured and
        playable immediately. Triggers fire the overlay only — game state is untouched.
      </p>
    </div>
  );
}
