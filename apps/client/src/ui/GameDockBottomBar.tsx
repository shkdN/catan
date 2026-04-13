import { canPay, COST_CITY, COST_ROAD, COST_SETTLEMENT, totalCards } from "@catan/engine";
import type { GameDockSharedProps } from "../gameDockProps";
import { ResourcePile } from "./ResourcePile";
import { ResourceStrip } from "./ResourceStrip";

type Props = GameDockSharedProps;

export function GameDockBottomBar({
  game,
  playerIndex,
  active,
  send,
  actionMode,
  setActionMode,
}: Props) {
  const myRes = game.resources[playerIndex]!;
  const needRoadCost = game.phase === "MAIN";
  const affordRoad = canPay(myRes, COST_ROAD);
  const affordSettlement = canPay(myRes, COST_SETTLEMENT);
  const affordCity = canPay(myRes, COST_CITY);
  const hasSettlementToUpgrade = [...game.settlements.entries()].some(([, pl]) => pl === playerIndex);
  const roadLimit = game.roadsBuilt[playerIndex] >= 15;
  const roadBtnDisabled = roadLimit || (needRoadCost && !affordRoad);
  const settleBtnDisabled = !affordSettlement || game.settlementsBuilt[playerIndex] >= 5;
  const cityBtnDisabled = !affordCity || game.citiesBuilt[playerIndex] >= 4 || !hasSettlementToUpgrade;

  const showMainBar =
    active && (game.phase === "MAIN" || game.phase === "ROAD_BUILDING" || game.phase === "PRE_ROLL");

  return (
    <div className="bottom-bar">
      <div className="bottom-bar-hand">
        <ResourceStrip counts={myRes} total={totalCards(myRes)} layout="bar" />
      </div>
      {showMainBar && (
        <div className="bottom-bar-actions">
          {game.phase === "PRE_ROLL" && (
            <p className="bottom-bar-hint card-muted">
              <strong>Click the dice</strong> on the right to roll. Drag the map to pan · wheel zooms.
            </p>
          )}
          {game.phase === "MAIN" && (
            <>
              <div className="bottom-bar-build">
                <button
                  type="button"
                  className={actionMode === "road" ? "btn-primary" : ""}
                  disabled={roadBtnDisabled && actionMode !== "road"}
                  title={
                    roadLimit
                      ? "Max roads placed"
                      : roadBtnDisabled && actionMode !== "road"
                        ? "Need wood + brick"
                        : "Road"
                  }
                  onClick={() => {
                    if (actionMode === "road") setActionMode(null);
                    else {
                      if (roadBtnDisabled) return;
                      setActionMode("road");
                    }
                  }}
                >
                  Road
                </button>
                <button
                  type="button"
                  className={actionMode === "settlement" ? "btn-primary" : ""}
                  disabled={settleBtnDisabled && actionMode !== "settlement"}
                  title="Settlement"
                  onClick={() => {
                    if (actionMode === "settlement") setActionMode(null);
                    else {
                      if (settleBtnDisabled) return;
                      setActionMode("settlement");
                    }
                  }}
                >
                  Settlement
                </button>
                <button
                  type="button"
                  className={actionMode === "city" ? "btn-primary" : ""}
                  disabled={cityBtnDisabled && actionMode !== "city"}
                  title="City"
                  onClick={() => {
                    if (actionMode === "city") setActionMode(null);
                    else {
                      if (cityBtnDisabled) return;
                      setActionMode("city");
                    }
                  }}
                >
                  City
                </button>
              </div>
              <div className="bottom-bar-costs card-muted" aria-hidden>
                <ResourcePile bundle={COST_ROAD} compact />
                <span className="bottom-bar-cost-sep">·</span>
                <ResourcePile bundle={COST_SETTLEMENT} compact />
                <span className="bottom-bar-cost-sep">·</span>
                <ResourcePile bundle={COST_CITY} compact />
              </div>
              <button type="button" className="btn-primary bottom-bar-end" onClick={() => send({ type: "END_TURN" })}>
                End turn
              </button>
            </>
          )}
          {game.phase === "ROAD_BUILDING" && (
            <p className="bottom-bar-hint card-muted">Place {game.roadBuildingRemaining} free road(s).</p>
          )}
          {(game.phase === "MAIN" || game.phase === "ROAD_BUILDING") && actionMode && (
            <p className="bottom-bar-hint">
              {game.phase === "ROAD_BUILDING" || (actionMode === "road" && !roadBtnDisabled)
                ? "Tap a highlighted edge."
                : actionMode === "settlement" && !settleBtnDisabled
                  ? "Tap a highlighted corner."
                  : actionMode === "city" && !cityBtnDisabled
                    ? "Tap your settlement to upgrade."
                    : "Pick a build mode you can afford."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
