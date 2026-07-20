import { useEffect, useMemo, useRef, useState } from "react";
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
import { BuildPieceIcon } from "./buildPiece/BuildPieceIcon";
import { DevPlayPanel } from "./devStrip/DevPlayPanel";
import { devKindLabel } from "./devStrip/devKindLabel";
import { MapDiscardOverlay } from "./MapDiscardOverlay";
import { MapStealChoiceOverlay } from "./MapStealChoiceOverlay";

type Props = GameDockSharedProps & {
  /**
   * Authoritative local-player resources (engine state) — used for build
   * affordability so a card is spendable the instant it is received, even
   * while its fly-in animation is still playing. The animation-delayed
   * `game.resources` is kept only for the resource-strip display.
   */
  liveResources: Record<Resource, number>;
};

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
  roomDiscardPhaseSecondsPerTurn,
  rollTimerDeadlineMs,
  rollTimerPausedLeftMs,
  mainTimerDeadlineMs,
  mainTimerPausedLeftMs,
  discardTimerDeadlineMs,
  discardTimerPausedLeftMs,
  playerNames,
  playerColorIndices,
  tradeTo,
  setTradeTo,
  tradeGive,
  setTradeGive,
  tradeWant,
  setTradeWant,
  discardDraft,
  setDiscardDraft,
  discardNeed,
  stealTargets,
  playerHandSizes,
  liveResources,
}: Props) {
  const [openDevKind, setOpenDevKind] = useState<DevCardKind | null>(null);
  const [devListOpen, setDevListOpen] = useState(false);
  const devPopoverRootRef = useRef<HTMLDivElement>(null);
  const [tradeOpen, setTradeOpen] = useState(false);
  const myRes = game.resources[playerIndex]!;
  // Affordability reads the authoritative hand, not the animation-delayed
  // `myRes` — a freshly-received card must be usable before its fly-in lands.
  const affordRoad = canPay(liveResources, COST_ROAD);
  const affordSettlement = canPay(liveResources, COST_SETTLEMENT);
  const affordCity = canPay(liveResources, COST_CITY);
  const affordDev = canPay(liveResources, COST_DEV);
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

  const remainingHand = useMemo(() => {
    const out = {} as Record<Resource, number>;
    for (const r of RESOURCES) {
      out[r] = Math.max(0, (myRes[r] ?? 0) - (tradeGive[r] ?? 0) - (discardDraft[r] ?? 0));
    }
    return out;
  }, [myRes, tradeGive, discardDraft]);

  const discardPhase = game.phase === "DISCARD";
  const rob = game.phase === "ROBBER_MOVE" || game.phase === "ROBBER_STEAL";
  const setupPhase = game.phase.startsWith("SETUP_");
  const showBuildBar =
    game.phase === "MAIN" ||
    game.phase === "ROAD_BUILDING" ||
    game.phase === "PRE_ROLL" ||
    setupPhase ||
    discardPhase ||
    rob;
  const buildCostHand = discardPhase ? remainingHand : liveResources;
  const mustBeActive = !active;

  const preRoll = game.phase === "PRE_ROLL";
  const main = game.phase === "MAIN";
  const rb = game.phase === "ROAD_BUILDING";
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

  const groupedDevForList = useMemo(() => {
    const list = [...groupedDev];
    list.sort((a, b) => {
      const aVp = a.kind === "vp";
      const bVp = b.kind === "vp";
      if (aVp !== bVp) return aVp ? 1 : -1;
      return a.kind.localeCompare(b.kind);
    });
    return list;
  }, [groupedDev]);

  useEffect(() => {
    if (devHand.length <= 1) setDevListOpen(false);
  }, [devHand.length]);

  useEffect(() => {
    const popOpen = devListOpen || openDevKind !== null;
    if (!popOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const root = devPopoverRootRef.current;
      const target = e.target;
      if (target instanceof Element && target.closest(".ui-select-popup")) return;
      if (!root?.contains(e.target as Node)) {
        setDevListOpen(false);
        setOpenDevKind(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [devListOpen, openDevKind]);

  const selectedDevGroup =
    openDevKind == null ? null : groupedDev.find((g) => g.kind === openDevKind) ?? null;

  const phaseBlock = useMemo(() => {
    if (discardPhase) {
      if (discardNeed != null) return "Finish discarding first.";
      return "Waiting for players to finish discarding.";
    }
    if (setupPhase) return "Complete setup placement first.";
    if (mustBeActive) return "Not your turn.";
    if (preRoll) return "Roll the dice first.";
    if (rob && active) return "Finish the robber step first.";
    return null;
  }, [discardPhase, discardNeed, setupPhase, mustBeActive, preRoll, rob, active]);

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
    mustBeActive ||
    setupPhase ||
    preRoll ||
    discardPhase ||
    rob ||
    (rb ? roadLimit : roadBtnDisabled && actionMode !== "road");
  const settlementLocked =
    mustBeActive ||
    setupPhase ||
    preRoll ||
    rb ||
    discardPhase ||
    rob ||
    (settleBtnDisabled && actionMode !== "settlement");
  const cityLocked =
    mustBeActive ||
    setupPhase ||
    preRoll ||
    rb ||
    discardPhase ||
    rob ||
    (cityBtnDisabled && actionMode !== "city");
  const devLocked = mustBeActive || setupPhase || preRoll || discardPhase || rob || devBtnDisabled;

  const canUseTrade = active && game.phase === "MAIN";
  const isDiscarding = game.phase === "DISCARD" && discardNeed != null;
  const discardSelectedTotal = bagTotal(discardDraft);
  const canAddToDiscard = isDiscarding && discardSelectedTotal < (discardNeed ?? 0);
  const tradeDraftSize = bagTotal(tradeGive) + bagTotal(tradeWant);
  const showTradePopover = tradeOpen || tradeDraftSize > 0;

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
    if (isDiscarding) {
      if (!canAddToDiscard) return;
      const available = myRes[r] ?? 0;
      setDiscardDraft((prev) => {
        const current = prev[r] ?? 0;
        if (current >= available) return prev;
        return { ...prev, [r]: current + 1 };
      });
      return;
    }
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
        {isDiscarding ? (
          <MapDiscardOverlay
            game={game}
            playerIndex={playerIndex}
            discardNeed={discardNeed}
            draft={discardDraft}
            setDraft={setDiscardDraft}
            send={send}
            roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
            discardTimerDeadlineMs={discardTimerDeadlineMs}
            discardTimerPausedLeftMs={discardTimerPausedLeftMs}
          />
        ) : null}
        {game.phase === "ROBBER_STEAL" && active && stealTargets.length > 0 ? (
          <MapStealChoiceOverlay
            game={game}
            active={active}
            stealTargets={stealTargets}
            playerNames={playerNames}
            playerColorIndices={playerColorIndices}
            playerHandSizes={playerHandSizes}
            send={send}
          />
        ) : null}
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
            onResourceClick={
              isDiscarding
                ? canAddToDiscard
                  ? handleHandCardClick
                  : undefined
                : canUseTrade
                  ? handleHandCardClick
                  : undefined
            }
            clickTitle={isDiscarding ? (r) => `Discard 1 ${r}` : (r) => `Add 1 ${r} to trade`}
          />
          <button
            type="button"
            className={`bottom-bar-trade-toggle${showTradePopover && canUseTrade ? " bottom-bar-trade-toggle--active" : ""}`}
            disabled={!canUseTrade}
            aria-pressed={canUseTrade && showTradePopover}
            onClick={() => {
              if (!canUseTrade) return;
              if (showTradePopover) handleCloseTrade();
              else setTradeOpen(true);
            }}
            title={
              !canUseTrade
                ? !active
                  ? "Not your turn"
                  : "Only during trade & build"
                : showTradePopover
                  ? "Close trade"
                  : "Open trade"
            }
            aria-label={
              !canUseTrade
                ? !active
                  ? "Trade — not your turn"
                  : "Trade — only during main phase"
                : showTradePopover
                  ? "Close trade"
                  : "Open trade"
            }
          >
            Trade
          </button>
        </div>
      </div>
      <div className="bottom-bar-dev-strip" aria-label="Development cards">
        <span className="bottom-bar-dev-label">Dev</span>
        <div ref={devPopoverRootRef} className="bottom-bar-dev-popover-root">
          {devHand.length === 0 ? (
            <span className="bottom-bar-dev-empty card-muted">—</span>
          ) : devHand.length > 1 ? (
            <div className="bottom-bar-dev-cards">
              <div className="bottom-bar-dev-pop">
                <button
                  type="button"
                  className={`bottom-bar-dev-card${devListOpen ? " bottom-bar-dev-card--open" : ""}`}
                  aria-expanded={devListOpen}
                  aria-haspopup="dialog"
                  title="Your development cards"
                  onClick={() => {
                    setDevListOpen((v) => {
                      const next = !v;
                      if (next) setOpenDevKind(null);
                      return next;
                    });
                  }}
                >
                  <img
                    className="bottom-bar-dev-icon"
                    src={SPRITES.developmentCard}
                    alt=""
                    aria-hidden
                  />
                  <span className="bottom-bar-dev-kind">
                    Cards ({devHand.length})
                  </span>
                </button>
                {devListOpen ? (
                  <div
                    className="bottom-bar-dev-panel bottom-bar-dev-list-panel"
                    role="dialog"
                    aria-label="Your development cards"
                  >
                    <div className="bottom-bar-dev-panel-title">Your development cards</div>
                    <div className="bottom-bar-dev-list-rows">
                      {groupedDevForList.map((g) => {
                        const rowBlocked = g.playableHandIndex === null || g.kind === "vp";
                        const rowLabel = `${devKindLabel(g.kind)}${g.count > 1 ? ` x${g.count}` : ""}`;
                        return (
                          <button
                            key={g.kind}
                            type="button"
                            className={`bottom-bar-dev-list-row${
                              g.kind === "vp" ? " bottom-bar-dev-list-row--vp" : ""
                            }${rowBlocked ? " is-locked" : ""}`}
                            disabled={rowBlocked}
                            title={
                              g.kind === "vp"
                                ? "Victory points are counted automatically."
                                : rowBlocked
                                  ? "No playable card of this type right now."
                                  : rowLabel
                            }
                            onClick={() => {
                              if (rowBlocked) return;
                              setDevListOpen(false);
                              setOpenDevKind(g.kind);
                            }}
                          >
                            {rowLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                {selectedDevGroup ? (
                  <div
                    className="bottom-bar-dev-panel bottom-bar-dev-panel--play"
                    role="dialog"
                    aria-label={`${devKindLabel(selectedDevGroup.kind)} actions`}
                  >
                    <div className="bottom-bar-dev-panel-title">
                      {devKindLabel(selectedDevGroup.kind)}
                    </div>
                    <DevPlayPanel
                      g={selectedDevGroup}
                      game={game}
                      mustBeActive={mustBeActive}
                      send={send}
                      monoPick={monoPick}
                      setMonoPick={setMonoPick}
                      yop={yop}
                      setYop={setYop}
                      onClose={() => setOpenDevKind(null)}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="bottom-bar-dev-cards">
              {groupedDev.map((g) => {
                const blocked = g.playableHandIndex === null || g.kind === "vp";
                const isOpen = openDevKind === g.kind;
                const kindLabel = devKindLabel(g.kind);

                return (
                  <div
                    key={g.kind}
                    className={`bottom-bar-dev-pop${blocked ? " is-locked" : ""}`}
                  >
                    <button
                      type="button"
                      className={`bottom-bar-dev-card${isOpen ? " bottom-bar-dev-card--open" : ""}`}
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
                    {isOpen ? (
                      <div
                        className="bottom-bar-dev-panel bottom-bar-dev-panel--play"
                        role="dialog"
                        aria-label={`${kindLabel} actions`}
                      >
                        <div className="bottom-bar-dev-panel-title">{kindLabel}</div>
                        <DevPlayPanel
                          g={g}
                          game={game}
                          mustBeActive={mustBeActive}
                          send={send}
                          monoPick={monoPick}
                          setMonoPick={setMonoPick}
                          yop={yop}
                          setYop={setYop}
                          onClose={() => setOpenDevKind(null)}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {showBottomActionsRow && (
        <div className="bottom-bar-actions">
          {showBuildBar ? (
            <div className="bottom-bar-build">
              <BuildCostTooltip cost={COST_ROAD} hand={buildCostHand} label="Road" hint={roadHint}>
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
                  <BuildPieceIcon kind="road" playerIndex={playerIndex} playerColorIndices={playerColorIndices} />
                </button>
              </BuildCostTooltip>
              <BuildCostTooltip
                cost={COST_SETTLEMENT}
                hand={buildCostHand}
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
                  <BuildPieceIcon kind="settlement" playerIndex={playerIndex} playerColorIndices={playerColorIndices} />
                </button>
              </BuildCostTooltip>
              <BuildCostTooltip cost={COST_CITY} hand={buildCostHand} label="City" hint={cityHint}>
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
                  <BuildPieceIcon kind="city" playerIndex={playerIndex} playerColorIndices={playerColorIndices} />
                </button>
              </BuildCostTooltip>
              <BuildCostTooltip
                cost={COST_DEV}
                hand={buildCostHand}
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
                  <BuildPieceIcon kind="dev" playerIndex={playerIndex} playerColorIndices={playerColorIndices} />
                </button>
              </BuildCostTooltip>
            </div>
          ) : null}
          {showBottomActionsRow && !discardPhase ? (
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
