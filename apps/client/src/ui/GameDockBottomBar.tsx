import { useMemo } from "react";
import {
  canPay,
  COST_CITY,
  COST_DEV,
  COST_ROAD,
  COST_SETTLEMENT,
  legalRoadEdges,
  legalSettlementVertices,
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
  const settlementsFull = game.settlementsBuilt[playerIndex] >= 5;
  const citiesFull = game.citiesBuilt[playerIndex] >= 4;

  const legalRoadCount = useMemo(
    () =>
      legalRoadEdges(game.graph, playerIndex, game.roads, game.settlements, game.cities, null).length,
    [game.graph, playerIndex, game.roads, game.settlements, game.cities],
  );

  const legalSettlementCount = useMemo(
    () =>
      legalSettlementVertices(game.graph, game.settlements, game.cities, game.roads, playerIndex, true).length,
    [game.graph, game.settlements, game.cities, game.roads, playerIndex],
  );

  const noRoadSites = !roadLimit && legalRoadCount === 0;
  const noSettlementSites = legalSettlementCount === 0;

  const roadBtnDisabled =
    roadLimit || (game.phase === "MAIN" && (!affordRoad || noRoadSites));
  const settleBtnDisabled =
    !affordSettlement || settlementsFull || (game.phase === "MAIN" && noSettlementSites);
  const cityBtnDisabled = !affordCity || citiesFull || !hasSettlementToUpgrade;
  const devBtnDisabled = game.phase !== "MAIN" || !affordDev || game.devDeck.length === 0;

  const showBuildBar =
    game.phase === "MAIN" || game.phase === "ROAD_BUILDING" || game.phase === "PRE_ROLL";
  const mustBeActive = !active;

  const preRoll = game.phase === "PRE_ROLL";
  const main = game.phase === "MAIN";
  const rb = game.phase === "ROAD_BUILDING";

  const phaseBlock = useMemo(() => {
    if (mustBeActive) return "Not your turn.";
    if (preRoll) return "Roll the dice first.";
    return null;
  }, [mustBeActive, preRoll]);

  const roadHint = useMemo(() => {
    if (phaseBlock) return phaseBlock;
    if (rb) {
      if (roadLimit) return "You already have the maximum number of roads (15).";
      if (noRoadSites) return "No valid road edges touch your roads or settlements.";
      return `Free road: place ${game.roadBuildingRemaining} segment(s) on a highlighted edge.`;
    }
    if (main) {
      if (roadLimit) return "You already have the maximum number of roads (15).";
      if (!affordRoad) return undefined;
      if (noRoadSites) return "No valid road edges touch your roads or settlements.";
      return undefined;
    }
    return undefined;
  }, [phaseBlock, rb, main, roadLimit, noRoadSites, affordRoad, game.roadBuildingRemaining]);

  const settlementHint = useMemo(() => {
    if (phaseBlock) return phaseBlock;
    if (rb) return "Unavailable while placing free roads from Road Building.";
    if (main) {
      if (settlementsFull) return "You already have the maximum number of settlements (5).";
      if (!affordSettlement) return undefined;
      if (noSettlementSites)
        return "No valid site: you need your road next to an empty intersection that respects the distance rule (no settlement or city on adjacent intersections).";
      return undefined;
    }
    return undefined;
  }, [phaseBlock, rb, main, settlementsFull, affordSettlement, noSettlementSites]);

  const cityHint = useMemo(() => {
    if (phaseBlock) return phaseBlock;
    if (rb) return "Unavailable while placing free roads from Road Building.";
    if (main) {
      if (!hasSettlementToUpgrade) return "You need at least one settlement on the board to upgrade.";
      if (citiesFull) return "You already have the maximum number of cities (4).";
      if (!affordCity) return undefined;
      return undefined;
    }
    return undefined;
  }, [phaseBlock, rb, main, hasSettlementToUpgrade, citiesFull, affordCity]);

  const devHint = useMemo(() => {
    if (phaseBlock) return phaseBlock;
    if (game.phase !== "MAIN") return "Development cards can only be bought during the main phase.";
    if (game.devDeck.length === 0) return "The development card deck is empty.";
    if (!affordDev) return undefined;
    return "Draw the top development card (VP cards stay hidden until the end of the game).";
  }, [phaseBlock, game.phase, game.devDeck.length, affordDev]);

  const roadLocked =
    mustBeActive || preRoll || (rb ? roadLimit : roadBtnDisabled && actionMode !== "road");
  const settlementLocked =
    mustBeActive || preRoll || rb || (settleBtnDisabled && actionMode !== "settlement");
  const cityLocked = mustBeActive || preRoll || rb || (cityBtnDisabled && actionMode !== "city");
  const devLocked = mustBeActive || preRoll || devBtnDisabled;

  return (
    <div className="bottom-bar">
      <div className="bottom-bar-hand">
        <ResourceStrip counts={myRes} total={totalCards(myRes)} layout="bar" />
      </div>
      {showBuildBar && (
        <div className="bottom-bar-actions">
          <div className="bottom-bar-build">
            <BuildCostTooltip cost={COST_ROAD} hand={myRes} label="Road" hint={roadHint}>
              <button
                type="button"
                className={`bottom-bar-build-btn${actionMode === "road" || rb ? " btn-primary" : ""}${
                  roadLocked ? " is-locked" : ""
                }`}
                aria-disabled={roadLocked}
                tabIndex={roadLocked ? -1 : 0}
                aria-label="Road"
                onClick={() => {
                  if (roadLocked) return;
                  if (rb) return;
                  if (actionMode === "road") setActionMode(null);
                  else setActionMode("road");
                }}
              >
                Road
              </button>
            </BuildCostTooltip>
            <BuildCostTooltip cost={COST_SETTLEMENT} hand={myRes} label="Settlement" hint={settlementHint}>
              <button
                type="button"
                className={`bottom-bar-build-btn${actionMode === "settlement" ? " btn-primary" : ""}${
                  settlementLocked ? " is-locked" : ""
                }`}
                aria-disabled={settlementLocked}
                tabIndex={settlementLocked ? -1 : 0}
                aria-label="Settlement"
                onClick={() => {
                  if (settlementLocked) return;
                  if (actionMode === "settlement") setActionMode(null);
                  else setActionMode("settlement");
                }}
              >
                Settlement
              </button>
            </BuildCostTooltip>
            <BuildCostTooltip cost={COST_CITY} hand={myRes} label="City" hint={cityHint}>
              <button
                type="button"
                className={`bottom-bar-build-btn${actionMode === "city" ? " btn-primary" : ""}${
                  cityLocked ? " is-locked" : ""
                }`}
                aria-disabled={cityLocked}
                tabIndex={cityLocked ? -1 : 0}
                aria-label="City"
                onClick={() => {
                  if (cityLocked) return;
                  if (actionMode === "city") setActionMode(null);
                  else setActionMode("city");
                }}
              >
                City
              </button>
            </BuildCostTooltip>
            <BuildCostTooltip cost={COST_DEV} hand={myRes} label="Development card" hint={devHint}>
              <button
                type="button"
                className={`bottom-bar-build-btn bottom-bar-dev-buy${devLocked ? " is-locked" : ""}`}
                aria-disabled={devLocked}
                tabIndex={devLocked ? -1 : 0}
                aria-label="Development card"
                onClick={() => {
                  if (devLocked) return;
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
            <p className="bottom-bar-hint card-muted">
              Place {game.roadBuildingRemaining} free road(s).
            </p>
          )}
        </div>
      )}
    </div>
  );
}
