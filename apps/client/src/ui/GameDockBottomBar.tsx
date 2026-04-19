import { useEffect, useMemo, useState } from "react";
import {
  canPay,
  COST_CITY,
  COST_DEV,
  COST_ROAD,
  COST_SETTLEMENT,
  legalRoadEdges,
  legalSettlementVertices,
} from "@catan/engine";
import { RESOURCES } from "@catan/shared";
import type { DevCardKind, Resource } from "@catan/shared";
import { useTurnCountdown } from "../hooks/useTurnCountdown";
import {
  cityPiecesRemaining,
  roadPiecesRemaining,
  settlementPiecesRemaining,
} from "../buildingPieceLimits";
import type { GameDockSharedProps } from "../gameDockProps";
import { bagTotal, emptyResourceBag, toPartialOffer } from "../tradeDraft";
import { BuildCostTooltip } from "./BuildCostTooltip";
import { ResourceStrip } from "./ResourceStrip";
import { SPRITES } from "./spriteAssets";
import { TurnTimerPill } from "./TurnTimerPill";
import { resolveBankTrade } from "./tradePopover/bankTrade";
import { TradePopover } from "./tradePopover/TradePopover";
import type { TradePartnerOption } from "./tradePopover/types";

type Props = GameDockSharedProps;

export function GameDockBottomBar({
  game,
  playerIndex,
  active,
  send,
  actionMode,
  setActionMode,
  monoPick,
  setMonoPick,
  yop,
  setYop,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  rollTimerDeadlineMs,
  rollTimerPausedLeftMs,
  mainTimerDeadlineMs,
  mainTimerPausedLeftMs,
  playerNames,
  tradeTo,
  setTradeTo,
  tradeGive,
  setTradeGive,
  tradeWant,
  setTradeWant,
}: Props) {
  const [openDevKind, setOpenDevKind] = useState<DevCardKind | null>(null);
  const [tradeOpen, setTradeOpen] = useState(false);
  const myRes = game.resources[playerIndex]!;
  const affordRoad = canPay(myRes, COST_ROAD);
  const affordSettlement = canPay(myRes, COST_SETTLEMENT);
  const affordCity = canPay(myRes, COST_CITY);
  const affordDev = canPay(myRes, COST_DEV);
  const hasSettlementToUpgrade = [...game.settlements.entries()].some(
    ([, pl]) => pl === playerIndex,
  );
  const roadLimit = game.roadsBuilt[playerIndex] >= 15;
  const settlementsFull = game.settlementsBuilt[playerIndex] >= 5;
  const citiesFull = game.citiesBuilt[playerIndex] >= 4;
  const roadsLeft = roadPiecesRemaining(game.roadsBuilt[playerIndex]);
  const settlementsLeft = settlementPiecesRemaining(game.settlementsBuilt[playerIndex]);
  const citiesLeft = cityPiecesRemaining(game.citiesBuilt[playerIndex]);

  const legalRoadCount = useMemo(
    () =>
      legalRoadEdges(game.graph, playerIndex, game.roads, game.settlements, game.cities, null)
        .length,
    [game.graph, playerIndex, game.roads, game.settlements, game.cities],
  );

  const legalSettlementCount = useMemo(
    () =>
      legalSettlementVertices(
        game.graph,
        game.settlements,
        game.cities,
        game.roads,
        playerIndex,
        true,
      ).length,
    [game.graph, game.settlements, game.cities, game.roads, playerIndex],
  );

  const noRoadSites = !roadLimit && legalRoadCount === 0;
  const noSettlementSites = legalSettlementCount === 0;

  const roadBtnDisabled = roadLimit || (game.phase === "MAIN" && (!affordRoad || noRoadSites));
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
  const rob = game.phase === "ROBBER_MOVE" || game.phase === "ROBBER_STEAL";
  const rollTimerOn = roomRollPhaseSecondsPerTurn != null && roomRollPhaseSecondsPerTurn > 0;
  const mainTimerOn = roomMainPhaseSecondsPerTurn != null && roomMainPhaseSecondsPerTurn > 0;
  const rollSecondsLeft = useTurnCountdown(
    preRoll && rollTimerOn ? rollTimerDeadlineMs : null,
    preRoll && rollTimerOn ? rollTimerPausedLeftMs : null,
  );
  const mainSecondsLeft = useTurnCountdown(
    (main || rb || rob) && mainTimerOn ? mainTimerDeadlineMs : null,
    (main || rb || rob) && mainTimerOn ? mainTimerPausedLeftMs : null,
  );
  const showRobberTimerRow = rob && mainTimerOn && mainSecondsLeft !== null;
  const showBottomActionsRow = showBuildBar || showRobberTimerRow;
  const showRollTimerPill = preRoll && rollTimerOn && rollSecondsLeft !== null;
  const showTurnTimerPill = (main || rb || rob) && mainTimerOn && mainSecondsLeft !== null;
  const activePlayerDisplayName = playerNames[game.activePlayer] ?? `Player ${game.activePlayer}`;
  const endTurnAllowed = active && main;
  const endTurnTitle = endTurnAllowed
    ? undefined
    : !active
      ? "Not your turn"
      : preRoll
        ? "Roll the dice first"
        : rb
          ? "Finish placing free roads first"
          : rob
            ? "Finish the robber step first"
            : "Only during trade & build";
  const canUseDev = active && game.phase === "MAIN";
  const devHand = game.devHands[playerIndex] ?? [];

  const groupedDev = useMemo(() => {
    const entries = devHand.map((card, handIndex) => ({ card, handIndex }));
    const byKind = new Map<DevCardKind, { kind: DevCardKind; entries: typeof entries }>();
    for (const e of entries) {
      const cur = byKind.get(e.card.kind);
      if (cur) cur.entries.push(e);
      else byKind.set(e.card.kind, { kind: e.card.kind, entries: [e] });
    }
    const list = Array.from(byKind.values());
    list.sort((a, b) => a.kind.localeCompare(b.kind));
    return list.map((g) => {
      const playable = g.entries.find(
        (e) => canUseDev && !game.devPlayedThisTurn && e.card.boughtOnTurn !== game.turnNumber,
      );
      return {
        kind: g.kind,
        count: g.entries.length,
        playableHandIndex: playable ? playable.handIndex : null,
        playableBoughtOnTurn: playable ? playable.card.boughtOnTurn : null,
        allBoughtThisTurn: g.entries.every((e) => e.card.boughtOnTurn === game.turnNumber),
      };
    });
  }, [devHand, canUseDev, game.devPlayedThisTurn, game.turnNumber]);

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
      if (!hasSettlementToUpgrade)
        return "You need at least one settlement on the board to upgrade.";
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
    return undefined;
  }, [phaseBlock, game.phase, game.devDeck.length]);

  const roadLocked =
    mustBeActive || preRoll || (rb ? roadLimit : roadBtnDisabled && actionMode !== "road");
  const settlementLocked =
    mustBeActive || preRoll || rb || (settleBtnDisabled && actionMode !== "settlement");
  const cityLocked = mustBeActive || preRoll || rb || (cityBtnDisabled && actionMode !== "city");
  const devLocked = mustBeActive || preRoll || devBtnDisabled;

  const canUseTrade = active && game.phase === "MAIN";
  const tradeDraftSize = bagTotal(tradeGive) + bagTotal(tradeWant);
  const showTradePopover = tradeOpen || tradeDraftSize > 0;

  const remainingHand = useMemo(() => {
    const out = {} as Record<Resource, number>;
    for (const r of RESOURCES) {
      out[r] = Math.max(0, (myRes[r] ?? 0) - (tradeGive[r] ?? 0));
    }
    return out;
  }, [myRes, tradeGive]);
  const remainingHandTotal = RESOURCES.reduce((s, r) => s + (remainingHand[r] ?? 0), 0);

  const tradePartnerOptions = useMemo<TradePartnerOption[]>(() => {
    const opts: TradePartnerOption[] = [{ value: -1, label: "Everyone (broadcast)" }];
    for (let p = 0; p < game.playerCount; p++) {
      if (p === playerIndex) continue;
      opts.push({ value: p, label: playerNames[p] ?? `Player ${p}` });
    }
    return opts;
  }, [game.playerCount, playerIndex, playerNames]);

  const bankResolution = useMemo(
    () => resolveBankTrade({ game, playerIndex, give: tradeGive, want: tradeWant }),
    [game, playerIndex, tradeGive, tradeWant],
  );

  const clearTradeDraft = () => {
    setTradeGive(emptyResourceBag());
    setTradeWant(emptyResourceBag());
  };

  const handleHandCardClick = (r: Resource) => {
    if (!canUseTrade) return;
    const available = myRes[r] ?? 0;
    setTradeGive((prev) => {
      const current = prev[r] ?? 0;
      if (current >= available) return prev;
      return { ...prev, [r]: current + 1 };
    });
    setTradeOpen(true);
  };

  const handleDecrementGive = (r: Resource) => {
    setTradeGive((prev) => {
      const current = prev[r] ?? 0;
      if (current <= 0) return prev;
      return { ...prev, [r]: current - 1 };
    });
  };

  const handleIncrementWant = (r: Resource) => {
    if (!canUseTrade) return;
    setTradeWant((prev) => ({ ...prev, [r]: (prev[r] ?? 0) + 1 }));
    setTradeOpen(true);
  };

  const handleDecrementWant = (r: Resource) => {
    setTradeWant((prev) => {
      const current = prev[r] ?? 0;
      if (current <= 0) return prev;
      return { ...prev, [r]: current - 1 };
    });
  };

  const handleCloseTrade = () => {
    clearTradeDraft();
    setTradeOpen(false);
  };

  useEffect(() => {
    if (!canUseTrade) {
      setTradeGive(emptyResourceBag());
      setTradeWant(emptyResourceBag());
      setTradeOpen(false);
    }
  }, [canUseTrade, setTradeGive, setTradeWant]);

  const handlePropose = () => {
    if (!canUseTrade) return;
    if (bagTotal(tradeGive) < 1 || bagTotal(tradeWant) < 1) return;
    if (tradeTo === -1) {
      send({
        type: "OFFER_BROADCAST_TRADE",
        give: toPartialOffer(tradeGive),
        want: toPartialOffer(tradeWant),
      });
    } else {
      send({
        type: "OFFER_TRADE",
        to: tradeTo,
        give: toPartialOffer(tradeGive),
        want: toPartialOffer(tradeWant),
      });
    }
    clearTradeDraft();
    setTradeOpen(false);
  };

  const handleBankTrade = () => {
    if (!canUseTrade || !bankResolution) return;
    for (const t of bankResolution.takes) {
      send({
        type: "MARITIME_TRADE",
        give: bankResolution.give,
        giveAmount: t.amount * bankResolution.rate,
        take: t.resource,
        takeAmount: t.amount,
      });
    }
    clearTradeDraft();
    setTradeOpen(false);
  };

  return (
    <div className="bottom-bar">
      <div className="bottom-bar-hand">
        {showTradePopover ? (
          <TradePopover
            game={game}
            playerIndex={playerIndex}
            myRes={myRes}
            tradeGive={tradeGive}
            tradeWant={tradeWant}
            partner={tradeTo}
            partnerOptions={tradePartnerOptions}
            canUse={canUseTrade}
            bankResolution={bankResolution}
            onPartnerChange={setTradeTo}
            onDecrementGive={handleDecrementGive}
            onIncrementWant={handleIncrementWant}
            onDecrementWant={handleDecrementWant}
            onPropose={handlePropose}
            onBankTrade={handleBankTrade}
            onClose={handleCloseTrade}
          />
        ) : null}
        <div className="bottom-bar-hand-row">
          <ResourceStrip
            counts={remainingHand}
            total={remainingHandTotal}
            layout="bar"
            onResourceClick={canUseTrade ? handleHandCardClick : undefined}
          />
          {canUseTrade && !showTradePopover ? (
            <button
              type="button"
              className="bottom-bar-trade-toggle"
              onClick={() => setTradeOpen(true)}
              title="Open trade"
              aria-label="Open trade"
            >
              Trade
            </button>
          ) : null}
          <div className="bottom-bar-dev-strip" aria-label="Development cards">
            <span className="bottom-bar-dev-label">Dev</span>
            {devHand.length === 0 ? (
              <span className="bottom-bar-dev-empty card-muted">—</span>
            ) : (
              <div className="bottom-bar-dev-cards">
                {groupedDev.map((g) => {
                  const blocked = g.playableHandIndex === null || g.kind === "vp";
                  const isOpen = openDevKind === g.kind;
                  const kindLabel =
                    g.kind === "knight"
                      ? "Knight"
                      : g.kind === "road_building"
                        ? "Road Building"
                        : g.kind === "monopoly"
                          ? "Monopoly"
                          : g.kind === "year_of_plenty"
                            ? "Year of Plenty"
                            : g.kind === "vp"
                              ? "Victory Point"
                              : g.kind;

                  return (
                    <div
                      key={g.kind}
                      className={`bottom-bar-dev-pop${blocked ? " is-locked" : ""}`}
                    >
                      <button
                        type="button"
                        className="bottom-bar-dev-card"
                        aria-disabled={blocked}
                        title={
                          g.kind === "vp"
                            ? "Victory points are counted automatically."
                            : blocked
                              ? "No playable card of this type right now."
                              : kindLabel
                        }
                        onClick={() => {
                          if (blocked) return;
                          setOpenDevKind((prev) => (prev === g.kind ? null : g.kind));
                        }}
                      >
                        <img
                          className="bottom-bar-dev-icon"
                          src={SPRITES.developmentCard}
                          alt=""
                          aria-hidden
                        />
                        <span className="bottom-bar-dev-kind">
                          {kindLabel}
                          {g.count > 1 ? ` x${g.count}` : ""}
                        </span>
                      </button>
                      {isOpen && (
                        <div
                          className="bottom-bar-dev-panel"
                          role="dialog"
                          aria-label={`${kindLabel} actions`}
                        >
                          {g.kind === "vp" ? (
                            <p className="card-muted bottom-bar-dev-blocked" style={{ margin: 0 }}>
                              Victory points are counted automatically.
                            </p>
                          ) : blocked ? (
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
                          ) : g.kind === "knight" ? (
                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => {
                                send({ type: "PLAY_KNIGHT", handIndex: g.playableHandIndex! });
                                setOpenDevKind(null);
                              }}
                            >
                              Play Knight
                            </button>
                          ) : g.kind === "road_building" ? (
                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => {
                                send({
                                  type: "PLAY_ROAD_BUILDING",
                                  handIndex: g.playableHandIndex!,
                                });
                                setOpenDevKind(null);
                              }}
                            >
                              Play Road Building
                            </button>
                          ) : g.kind === "monopoly" ? (
                            <div className="bottom-bar-dev-actions">
                              <label className="field">
                                <span>Resource</span>
                                <select
                                  value={monoPick}
                                  onChange={(e) => setMonoPick(e.target.value as Resource)}
                                >
                                  {RESOURCES.map((r) => (
                                    <option key={r} value={r}>
                                      {r}
                                    </option>
                                  ))}
                                </select>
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
                                  setOpenDevKind(null);
                                }}
                              >
                                Play Monopoly
                              </button>
                            </div>
                          ) : g.kind === "year_of_plenty" ? (
                            <div className="bottom-bar-dev-actions">
                              <label className="field">
                                <span>Pick 1</span>
                                <select
                                  value={yop[0]}
                                  onChange={(e) => setYop([e.target.value as Resource, yop[1]])}
                                >
                                  {RESOURCES.map((r) => (
                                    <option key={r} value={r}>
                                      {r}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="field">
                                <span>Pick 2</span>
                                <select
                                  value={yop[1]}
                                  onChange={(e) => setYop([yop[0], e.target.value as Resource])}
                                >
                                  {RESOURCES.map((r) => (
                                    <option key={`b-${r}`} value={r}>
                                      {r}
                                    </option>
                                  ))}
                                </select>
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
                                  setOpenDevKind(null);
                                }}
                              >
                                Play Year of Plenty
                              </button>
                            </div>
                          ) : (
                            <p className="card-muted bottom-bar-dev-blocked" style={{ margin: 0 }}>
                              No actions available.
                            </p>
                          )}
                          <button
                            type="button"
                            className="btn-ghost bottom-bar-dev-close"
                            onClick={() => setOpenDevKind(null)}
                          >
                            Close
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      {showBottomActionsRow && (
        <div className="bottom-bar-actions">
          {showBuildBar ? (
            <div className="bottom-bar-build">
              <BuildCostTooltip cost={COST_ROAD} hand={myRes} label="Road" hint={roadHint}>
                <button
                  type="button"
                  className={`bottom-bar-build-btn${actionMode === "road" || rb ? " btn-primary" : ""}${
                    roadLocked ? " is-locked" : ""
                  }`}
                  aria-disabled={roadLocked}
                  tabIndex={roadLocked ? -1 : 0}
                  aria-label={`Road (${roadsLeft} left)`}
                  onClick={() => {
                    if (roadLocked) return;
                    if (rb) return;
                    if (actionMode === "road") setActionMode(null);
                    else setActionMode("road");
                  }}
                >
                  <span className="bottom-bar-build-limit" aria-hidden>
                    {roadsLeft}
                  </span>
                  Road
                </button>
              </BuildCostTooltip>
              <BuildCostTooltip
                cost={COST_SETTLEMENT}
                hand={myRes}
                label="Settlement"
                hint={settlementHint}
              >
                <button
                  type="button"
                  className={`bottom-bar-build-btn${actionMode === "settlement" ? " btn-primary" : ""}${
                    settlementLocked ? " is-locked" : ""
                  }`}
                  aria-disabled={settlementLocked}
                  tabIndex={settlementLocked ? -1 : 0}
                  aria-label={`Settlement (${settlementsLeft} left)`}
                  onClick={() => {
                    if (settlementLocked) return;
                    if (actionMode === "settlement") setActionMode(null);
                    else setActionMode("settlement");
                  }}
                >
                  <span className="bottom-bar-build-limit" aria-hidden>
                    {settlementsLeft}
                  </span>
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
                  aria-label={`City (${citiesLeft} left)`}
                  onClick={() => {
                    if (cityLocked) return;
                    if (actionMode === "city") setActionMode(null);
                    else setActionMode("city");
                  }}
                >
                  <span className="bottom-bar-build-limit" aria-hidden>
                    {citiesLeft}
                  </span>
                  City
                </button>
              </BuildCostTooltip>
              <BuildCostTooltip
                cost={COST_DEV}
                hand={myRes}
                label="Development card"
                hint={devHint}
              >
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
          ) : null}
          {showBottomActionsRow ? (
            <div className="bottom-bar-end-group">
              {showRollTimerPill ? (
                <div
                  className={`bottom-bar-timer-item${!active ? " bottom-bar-timer-item--observer" : ""}`}
                >
                  <span className="bottom-bar-timer-label">
                    {!active ? `${activePlayerDisplayName}'s roll` : "Roll"}
                  </span>
                  <TurnTimerPill
                    seconds={rollSecondsLeft}
                    warnSeconds={Math.min(12, roomRollPhaseSecondsPerTurn ?? 99)}
                    disabled={!active}
                  />
                </div>
              ) : null}
              {showTurnTimerPill ? (
                <div
                  className={`bottom-bar-timer-item${!active ? " bottom-bar-timer-item--observer" : ""}`}
                >
                  <span className="bottom-bar-timer-label">
                    {!active ? `${activePlayerDisplayName}'s turn` : "Turn"}
                  </span>
                  <TurnTimerPill
                    seconds={mainSecondsLeft}
                    warnSeconds={Math.min(20, roomMainPhaseSecondsPerTurn ?? 99)}
                    disabled={!active}
                  />
                </div>
              ) : null}
              <button
                type="button"
                className="btn-primary bottom-bar-end"
                disabled={!endTurnAllowed}
                title={endTurnTitle}
                onClick={() => {
                  if (!endTurnAllowed) return;
                  handleCloseTrade();
                  send({ type: "END_TURN" });
                }}
              >
                End turn
              </button>
            </div>
          ) : null}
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
