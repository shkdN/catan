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
  playerNames,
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

  const showBuildBar = game.phase === "MAIN" || game.phase === "ROAD_BUILDING" || game.phase === "PRE_ROLL";
  const mustBeActive = !active;

  const preRoll = game.phase === "PRE_ROLL";
  const main = game.phase === "MAIN";
  const rb = game.phase === "ROAD_BUILDING";
  const rollerName = playerNames[game.activePlayer] ?? `Player ${game.activePlayer}`;

  const waitTurn = mustBeActive ? (preRoll ? `Waiting for ${rollerName} to roll.` : "Not your turn.") : undefined;

  return (
    <div className="bottom-bar">
      <div className="bottom-bar-hand">
        <ResourceStrip counts={myRes} total={totalCards(myRes)} layout="bar" />
      </div>
      {showBuildBar && (
        <div className="bottom-bar-actions">
          {preRoll && mustBeActive && (
            <p className="bottom-bar-hint card-muted">
              Waiting for <strong>{rollerName}</strong> to roll.
            </p>
          )}
          <div className="bottom-bar-build">
            <BuildCostTooltip
              cost={COST_ROAD}
              hand={myRes}
              subtitle={
                waitTurn ??
                (preRoll && active ? "Roll the dice first." : undefined) ??
                (roadLimit ? "Maximum roads (15) placed." : undefined)
              }
            >
              <button
                type="button"
                className={actionMode === "road" || rb ? "btn-primary" : ""}
                disabled={
                  mustBeActive ||
                  preRoll ||
                  (rb ? roadLimit : roadBtnDisabled && actionMode !== "road")
                }
                aria-label="Road"
                onClick={() => {
                  if (mustBeActive || preRoll) return;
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
              subtitle={waitTurn ?? (preRoll && active ? "Roll the dice first." : undefined)}
            >
              <button
                type="button"
                className={actionMode === "settlement" ? "btn-primary" : ""}
                disabled={
                  mustBeActive || preRoll || rb || (settleBtnDisabled && actionMode !== "settlement")
                }
                aria-label="Settlement"
                onClick={() => {
                  if (mustBeActive || preRoll || rb) return;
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
                waitTurn ??
                (preRoll && active ? "Roll the dice first." : undefined) ??
                (!hasSettlementToUpgrade ? "Upgrade one of your settlements first." : undefined)
              }
            >
              <button
                type="button"
                className={actionMode === "city" ? "btn-primary" : ""}
                disabled={mustBeActive || preRoll || rb || (cityBtnDisabled && actionMode !== "city")}
                aria-label="City"
                onClick={() => {
                  if (mustBeActive || preRoll || rb) return;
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
                waitTurn ??
                (preRoll && active ? "Roll the dice first." : undefined) ??
                (game.devDeck.length === 0 ? "No development cards left in the deck." : undefined)
              }
            >
              <button
                type="button"
                className="bottom-bar-dev-buy"
                disabled={mustBeActive || preRoll || devBtnDisabled}
                aria-label="Development card"
                onClick={() => {
                  if (mustBeActive || game.phase !== "MAIN" || !affordDev || game.devDeck.length === 0) return;
                  send({ type: "BUY_DEV_CARD" });
                }}
              >
                Dev card
              </button>
            </BuildCostTooltip>
          </div>
          {main && active && (
            <button type="button" className="btn-primary bottom-bar-end" onClick={() => send({ type: "END_TURN" })}>
              End turn
            </button>
          )}
          {rb && active && (
            <p className="bottom-bar-hint card-muted">Place {game.roadBuildingRemaining} free road(s).</p>
          )}
          {(main || rb) && actionMode && active && (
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
