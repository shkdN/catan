import type { Dispatch, ReactNode, SetStateAction } from "react";
import { RESOURCES } from "@catan/shared";
import type { GameCommand, Resource } from "@catan/shared";
import type { GameState } from "@catan/engine";
import type { GroupedDevRow } from "./types";
import { Select } from "../Select";

type Props = {
  g: GroupedDevRow;
  game: GameState;
  mustBeActive: boolean;
  send: (c: GameCommand) => void;
  monoPick: Resource;
  setMonoPick: (r: Resource) => void;
  yop: [Resource, Resource];
  setYop: Dispatch<SetStateAction<[Resource, Resource]>>;
  onClose: () => void;
};

export function DevPlayPanel({
  g,
  game,
  mustBeActive,
  send,
  monoPick,
  setMonoPick,
  yop,
  setYop,
  onClose,
}: Props) {
  const blocked = g.playableHandIndex === null || g.kind === "vp";

  const closeBtn = (
    <button type="button" className="btn-ghost bottom-bar-dev-close" onClick={onClose}>
      Close
    </button>
  );

  const footer = <div className="bottom-bar-dev-play-footer">{closeBtn}</div>;

  let inner: ReactNode;

  if (g.kind === "vp") {
    inner = (
      <>
        <p className="card-muted bottom-bar-dev-blocked" style={{ margin: 0 }}>
          Victory points are counted automatically.
        </p>
        {footer}
      </>
    );
  } else if (blocked) {
    inner = (
      <>
        <p className="card-muted bottom-bar-dev-blocked">
          {mustBeActive
            ? "Not your turn."
            : game.phase !== "MAIN"
              ? "Playable only during the main phase."
              : game.devPlayedThisTurn
                ? "You already played a development card this turn."
                : g.allBoughtThisTurn
                  ? "You can’t play a development card on the same turn you bought it."
                  : "No playable card of this type right now."}
        </p>
        {footer}
      </>
    );
  } else if (g.kind === "knight") {
    inner = (
      <div className="bottom-bar-dev-play-primary-row">
        <button
          type="button"
          className="btn-primary bottom-bar-dev-play-primary-btn"
          onClick={() => {
            send({ type: "PLAY_KNIGHT", handIndex: g.playableHandIndex! });
            onClose();
          }}
        >
          Play Knight
        </button>
        {closeBtn}
      </div>
    );
  } else if (g.kind === "road_building") {
    inner = (
      <div className="bottom-bar-dev-play-primary-row">
        <button
          type="button"
          className="btn-primary bottom-bar-dev-play-primary-btn"
          onClick={() => {
            send({
              type: "PLAY_ROAD_BUILDING",
              handIndex: g.playableHandIndex!,
            });
            onClose();
          }}
        >
          Play Road Building
        </button>
        {closeBtn}
      </div>
    );
  } else if (g.kind === "monopoly") {
    inner = (
      <>
        <div className="bottom-bar-dev-actions">
          <label className="field">
            <span>Resource</span>
            <Select value={monoPick} onChange={(e) => setMonoPick(e.target.value as Resource)}>
              {RESOURCES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </label>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              send({
                type: "PLAY_MONOPOLY",
                handIndex: g.playableHandIndex!,
                resource: monoPick,
              });
              onClose();
            }}
          >
            Play Monopoly
          </button>
        </div>
        {footer}
      </>
    );
  } else if (g.kind === "year_of_plenty") {
    inner = (
      <>
        <div className="bottom-bar-dev-actions">
          <label className="field">
            <span>Pick 1</span>
            <Select value={yop[0]} onChange={(e) => setYop([e.target.value as Resource, yop[1]])}>
              {RESOURCES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </label>
          <label className="field">
            <span>Pick 2</span>
            <Select value={yop[1]} onChange={(e) => setYop([yop[0], e.target.value as Resource])}>
              {RESOURCES.map((r) => (
                <option key={`b-${r}`} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </label>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              send({
                type: "PLAY_YEAR_OF_PLENTY",
                handIndex: g.playableHandIndex!,
                picks: yop,
              });
              onClose();
            }}
          >
            Play Year of Plenty
          </button>
        </div>
        {footer}
      </>
    );
  } else {
    inner = (
      <>
        <p className="card-muted bottom-bar-dev-blocked" style={{ margin: 0 }}>
          No actions available.
        </p>
        {footer}
      </>
    );
  }

  return <div className="bottom-bar-dev-play-wrap">{inner}</div>;
}
