import {
  canPay,
  COST_CITY,
  COST_DEV,
  COST_ROAD,
  COST_SETTLEMENT,
  totalCards,
} from "@catan/engine";
import type { GameDockSharedProps } from "../gameDockProps";
import { BuildCostTooltip } from "./BuildCostTooltip";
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
  const affordRoad = canPay(myRes, COST_ROAD);
  const affordSettlement = canPay(myRes, COST_SETTLEMENT);
  const affordCity = canPay(myRes, COST_CITY);
  const affordDev = canPay(myRes, COST_DEV);
  const hasSettlementToUpgrade = [...game.settlements.entries()].some(([, pl]) => pl === playerIndex);
  const roadLimit = game.roadsBuilt[playerIndex] >= 15;
  const roadBtnDisabled =
    roadLimit || (game.phase === "MAIN" && !affordRoad);
  const settleBtnDisabled = !affordSettlement || game.settlementsBuilt[playerIndex] >= 5;
  const cityBtnDisabled = !affordCity || game.citiesBuilt[playerIndex] >= 4 || !hasSettlementToUpgrade;
  const devBtnDisabled =
    game.phase !== "MAIN" || !affordDev || game.devDeck.length === 0;

  const showMainBar =
    active && (game.phase === "MAIN" || game.phase === "ROAD_BUILDING" || game.phase === "PRE_ROLL");

  const preRoll = game.phase === "PRE_ROLL";
  const main = game.phase === "MAIN";
  const rb = game.phase === "ROAD_BUILDING";

  return (
    <div className="bottom-bar">
      <div className="bottom-bar-hand">
        <ResourceStrip counts={myRes} total={totalCards(myRes)} layout="bar" />
      </div>
      {showMainBar && (
        <div className="bottom-bar-actions">
          {preRoll && (
            <p className="bottom-bar-hint card-muted">
              <strong>Click the dice</strong> on the board to roll. Drag the map to pan · wheel zooms.
            </p>
          )}
          <div className="bottom-bar-build">
            <BuildCostTooltip
              cost={COST_ROAD}
              hand={myRes}
              subtitle={
                preRoll ? "Roll the dice first." : roadLimit ? "Maximum roads (15) placed." : undefined
              }
            >
              <button
                type="button"
                className={actionMode === "road" || rb ? "btn-primary" : ""}
                disabled={preRoll || (rb ? roadLimit : roadBtnDisabled && actionMode !== "road")}
                aria-label="Road"
                onClick={() => {
                  if (preRoll) return;
                  if (rb) return;
                  if (actionMode === "road") setActionMode(null);
                  else {
                    if (roadBtnDisabled) return;
                    setActionMode("road");
                  }
                }}
              >
                Road
              </button>
            </BuildCostTooltip>
            <BuildCostTooltip
              cost={COST_SETTLEMENT}
              hand={myRes}
              subtitle={preRoll ? "Roll the dice first." : undefined}
            >
              <button
                type="button"
                className={actionMode === "settlement" ? "btn-primary" : ""}
                disabled={preRoll || rb || (settleBtnDisabled && actionMode !== "settlement")}
                aria-label="Settlement"
                onClick={() => {
                  if (preRoll || rb) return;
                  if (actionMode === "settlement") setActionMode(null);
                  else {
                    if (settleBtnDisabled) return;
                    setActionMode("settlement");
                  }
                }}
              >
                Settlement
              </button>
            </BuildCostTooltip>
            <BuildCostTooltip
              cost={COST_CITY}
              hand={myRes}
              subtitle={
                preRoll
                  ? "Roll the dice first."
                  : !hasSettlementToUpgrade
                    ? "Upgrade one of your settlements first."
                    : undefined
              }
            >
              <button
                type="button"
                className={actionMode === "city" ? "btn-primary" : ""}
                disabled={preRoll || rb || (cityBtnDisabled && actionMode !== "city")}
                aria-label="City"
                onClick={() => {
                  if (preRoll || rb) return;
                  if (actionMode === "city") setActionMode(null);
                  else {
                    if (cityBtnDisabled) return;
                    setActionMode("city");
                  }
                }}
              >
                City
              </button>
            </BuildCostTooltip>
            <BuildCostTooltip
              cost={COST_DEV}
              hand={myRes}
              subtitle={
                preRoll
                  ? "Roll the dice first."
                  : game.devDeck.length === 0
                    ? "No development cards left in the deck."
                    : undefined
              }
            >
              <button
                type="button"
                className="bottom-bar-dev-buy"
                disabled={preRoll || devBtnDisabled}
                aria-label="Development card"
                onClick={() => {
                  if (game.phase !== "MAIN" || !affordDev || game.devDeck.length === 0) return;
                  send({ type: "BUY_DEV_CARD" });
                }}
              >
                Dev card
              </button>
            </BuildCostTooltip>
          </div>
          {main && (
            <button type="button" className="btn-primary bottom-bar-end" onClick={() => send({ type: "END_TURN" })}>
              End turn
            </button>
          )}
          {rb && (
            <p className="bottom-bar-hint card-muted">Place {game.roadBuildingRemaining} free road(s).</p>
          )}
          {(main || rb) && actionMode && (
            <p className="bottom-bar-hint">
              {rb || (actionMode === "road" && !roadBtnDisabled)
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
