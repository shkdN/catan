import { useMemo, type Dispatch, type SetStateAction } from "react";
import type { GameCommand, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { GameState } from "@catan/engine";
import {
  canPay,
  COST_CITY,
  COST_DEV,
  COST_ROAD,
  COST_SETTLEMENT,
  playerHarborPrivileges,
  totalCards,
} from "@catan/engine";
import { listMaritimeOptions } from "../maritimeUtils";
import { bagTotal, emptyResourceBag, toPartialOffer } from "../tradeDraft";
import { ResourcePile } from "./ResourcePile";
import { ResourceStrip } from "./ResourceStrip";
import { ResourceStepper } from "./ResourceStepper";

type Props = {
  game: GameState;
  playerIndex: number;
  active: boolean;
  send: (c: GameCommand) => void;
  actionMode: "road" | "settlement" | "city" | null;
  setActionMode: (m: "road" | "settlement" | "city" | null) => void;
  stealTargets: number[];
  discardNeed: number | undefined;
  discardDraft: Record<string, number>;
  setDiscardDraft: Dispatch<SetStateAction<Record<string, number>>>;
  monoPick: Resource;
  setMonoPick: (r: Resource) => void;
  yop: [Resource, Resource];
  setYop: Dispatch<SetStateAction<[Resource, Resource]>>;
  tradeTo: number;
  setTradeTo: (n: number) => void;
  tradeGive: Record<Resource, number>;
  setTradeGive: Dispatch<SetStateAction<Record<Resource, number>>>;
  tradeWant: Record<Resource, number>;
  setTradeWant: Dispatch<SetStateAction<Record<Resource, number>>>;
  playerNames: string[];
};

export function GameDock({
  game,
  playerIndex,
  active,
  send,
  actionMode,
  setActionMode,
  stealTargets,
  discardNeed,
  discardDraft,
  setDiscardDraft,
  monoPick,
  setMonoPick,
  yop,
  setYop,
  tradeTo,
  setTradeTo,
  tradeGive,
  setTradeGive,
  tradeWant,
  setTradeWant,
  playerNames,
}: Props) {
  const maritime = useMemo(() => listMaritimeOptions(game, playerIndex), [game, playerIndex]);
  const harbor = useMemo(
    () => playerHarborPrivileges(game.graph, game.settlements, game.cities, playerIndex),
    [game, playerIndex],
  );
  const harborText = useMemo(() => {
    const bits: string[] = [];
    if (harbor.threeForOne) bits.push("3:1 (generic port)");
    harbor.twoForOne.forEach((r) => bits.push(`2:1 ${r}`));
    return bits.length ? bits.join(" · ") : "No special ports (4:1 bank still available)";
  }, [harbor]);

  const myRes = game.resources[playerIndex]!;
  const partnerRes = game.resources[tradeTo] ?? emptyResourceBag();
  const maxGive = useMemo(() => {
    const m = { ...myRes };
    return m;
  }, [myRes]);
  const maxWant = useMemo(() => ({ ...partnerRes }), [partnerRes]);

  const canPropose = bagTotal(tradeGive) >= 1 && bagTotal(tradeWant) >= 1;

  const needRoadCost = game.phase === "MAIN";
  const affordRoad = canPay(myRes, COST_ROAD);
  const affordSettlement = canPay(myRes, COST_SETTLEMENT);
  const affordCity = canPay(myRes, COST_CITY);
  const affordDev = canPay(myRes, COST_DEV);
  const hasSettlementToUpgrade = [...game.settlements.entries()].some(([, pl]) => pl === playerIndex);
  const roadLimit = game.roadsBuilt[playerIndex] >= 15;
  const roadBtnDisabled = roadLimit || (needRoadCost && !affordRoad);
  const settleBtnDisabled = !affordSettlement || game.settlementsBuilt[playerIndex] >= 5;
  const cityBtnDisabled = !affordCity || game.citiesBuilt[playerIndex] >= 4 || !hasSettlementToUpgrade;

  return (
    <div className="dock-inner">
      {discardNeed !== undefined && (
        <section className="dock-card dock-card-alert">
          <h3>Discard {discardNeed}</h3>
          <div className="discard-rows" style={{ marginBottom: 8 }}>
            {RESOURCES.map((r) => (
              <label key={r} className="field" style={{ display: "flex", marginBottom: 6, width: "100%" }}>
                <span>{r}</span>
                <input
                  type="number"
                  min={0}
                  max={game.resources[playerIndex][r]}
                  value={discardDraft[r] ?? 0}
                  onChange={(e) =>
                    setDiscardDraft((d) => ({ ...d, [r]: Math.max(0, Number(e.target.value) || 0) }))
                  }
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              send({
                type: "DISCARD",
                cards: {
                  wood: discardDraft.wood,
                  brick: discardDraft.brick,
                  sheep: discardDraft.sheep,
                  wheat: discardDraft.wheat,
                  ore: discardDraft.ore,
                },
              })
            }
          >
            Submit discard
          </button>
        </section>
      )}

      {game.phase === "ROBBER_STEAL" && active && stealTargets.length > 0 && (
        <section className="dock-card dock-card-alert">
          <h3>Steal from</h3>
          <div className="row">
            {stealTargets.map((t) => (
              <button key={t} type="button" onClick={() => send({ type: "CHOOSE_STEAL_TARGET", victimPlayerIndex: t })}>
                {playerNames[t] ?? `Player ${t}`}
              </button>
            ))}
          </div>
        </section>
      )}

      {game.tradeOffer && (
        <section className="dock-card dock-card-trade">
          <h3>Incoming trade</h3>
          <div className="trade-offer-visual">
            <strong>{playerNames[game.tradeOffer.from] ?? `P${game.tradeOffer.from}`}</strong>
            <span className="trade-offer-gives">gives</span>
            <ResourcePile bundle={game.tradeOffer.give} />
            <span className="trade-offer-arrow" aria-hidden>
              →
            </span>
            <span className="trade-offer-wants">wants</span>
            <ResourcePile bundle={game.tradeOffer.want} />
          </div>
          {game.tradeOffer.to === playerIndex && (
            <div className="row">
              <button type="button" className="btn-primary" onClick={() => send({ type: "ACCEPT_TRADE" })}>
                Accept
              </button>
              <button type="button" onClick={() => send({ type: "REJECT_TRADE" })}>
                Reject
              </button>
            </div>
          )}
          {game.tradeOffer.from === playerIndex && (
            <button type="button" onClick={() => send({ type: "CANCEL_TRADE" })}>
              Cancel offer
            </button>
          )}
        </section>
      )}

      <ResourceStrip counts={game.resources[playerIndex]} total={totalCards(myRes)} />

      {active && (
        <div className="dock-grid">
          <section className="dock-card">
            <h3>Turn</h3>
            {game.phase === "PRE_ROLL" && (
              <p className="card-muted dock-preroll-hint" style={{ margin: 0 }}>
                Use the large <strong>Roll dice</strong> control in the top bar. You can also play a knight before rolling
                from there if you hold one.
              </p>
            )}
            {game.phase === "ROAD_BUILDING" && (
              <p className="card-muted" style={{ margin: 0 }}>
                Place {game.roadBuildingRemaining} free road(s) on the map.
              </p>
            )}
            {game.phase === "MAIN" && (
              <p className="card-muted" style={{ margin: 0 }}>
                Main phase — build, trade, or end your turn.
              </p>
            )}
          </section>

          <section className="dock-card">
            <h3>Build</h3>
            {game.phase === "MAIN" && (
              <>
                <div className="row" style={{ marginBottom: 8 }}>
                  <button type="button" className="btn-primary" onClick={() => send({ type: "END_TURN" })}>
                    End turn
                  </button>
                </div>
                <div className="build-costs card-muted">
                  <div className="build-cost-row">
                    <span>Road</span>
                    <ResourcePile bundle={COST_ROAD} compact />
                  </div>
                  <div className="build-cost-row">
                    <span>Settlement</span>
                    <ResourcePile bundle={COST_SETTLEMENT} compact />
                  </div>
                  <div className="build-cost-row">
                    <span>City</span>
                    <ResourcePile bundle={COST_CITY} compact />
                  </div>
                </div>
                <div className="row row-tight build-mode-buttons">
                  <button
                    type="button"
                    className={actionMode === "road" ? "btn-primary" : ""}
                    disabled={roadBtnDisabled && actionMode !== "road"}
                    title={
                      roadLimit
                        ? "Maximum roads (15) already placed"
                        : roadBtnDisabled && actionMode !== "road"
                          ? "Need 1 wood and 1 brick in hand to build a road"
                          : "Place a road on a highlighted edge"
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
                    title={
                      settleBtnDisabled && actionMode !== "settlement"
                        ? "Need wood, brick, sheep, and wheat (or settlement limit reached)"
                        : "Place a settlement on a highlighted corner"
                    }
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
                    title={
                      cityBtnDisabled && actionMode !== "city"
                        ? "Need 3 ore and 2 wheat, a settlement to upgrade, and city slots"
                        : "Upgrade a settlement to a city"
                    }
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
              </>
            )}
            {(game.phase === "MAIN" || game.phase === "ROAD_BUILDING") && actionMode && (
              <p className="dock-hint">
                {game.phase === "ROAD_BUILDING" || (actionMode === "road" && !roadBtnDisabled)
                  ? "Select a highlighted edge on the map."
                  : actionMode === "settlement" && !settleBtnDisabled
                    ? "Select a highlighted corner on the map."
                    : actionMode === "city" && !cityBtnDisabled
                      ? "Select one of your settlements to upgrade."
                      : "Choose a build mode above (only highlighted spots you can afford are valid)."}
              </p>
            )}
          </section>

          {game.phase === "MAIN" && (
            <section className="dock-card dock-card-wide">
              <h3>Trade</h3>
              <p className="harbor-line card-muted">{harborText}</p>
              <p className="section-label">Bank (maritime)</p>
              <div className="maritime-grid colonist-maritime">
                {maritime.map((opt) => (
                  <button
                    key={`${opt.give}-${opt.giveAmount}-${opt.take}`}
                    type="button"
                    className="maritime-trade-btn"
                    title={`Trade ${opt.giveAmount} ${opt.give} for 1 ${opt.take} from the bank`}
                    onClick={() =>
                      send({
                        type: "MARITIME_TRADE",
                        give: opt.give,
                        giveAmount: opt.giveAmount,
                        take: opt.take,
                        takeAmount: 1,
                      })
                    }
                  >
                    <span className="maritime-trade-inner">
                      <ResourcePile bundle={{ [opt.give]: opt.giveAmount }} compact />
                      <span className="maritime-arrow">→</span>
                      <ResourcePile bundle={{ [opt.take]: 1 }} compact />
                    </span>
                  </button>
                ))}
              </div>
              <p className="section-label">Offer players</p>
              <div className="trade-domestic">
                <label className="field">
                  <span>Partner</span>
                  <select value={tradeTo} onChange={(e) => setTradeTo(Number(e.target.value))}>
                    {Array.from({ length: game.playerCount }, (_, p) => p)
                      .filter((p) => p !== playerIndex)
                      .map((p) => (
                        <option key={p} value={p}>
                          {playerNames[p] ?? `Player ${p}`}
                        </option>
                      ))}
                  </select>
                </label>
                <p className="partner-hand-hint card-muted">
                  They have (max you can ask for): <ResourcePile bundle={partnerRes} compact />
                </p>
                <div className="trade-preview-bar">
                  <div className="trade-preview-side">
                    <span className="trade-preview-label">You give</span>
                    <ResourcePile bundle={tradeGive} />
                  </div>
                  <span className="trade-preview-mid" aria-hidden>
                    ⇄
                  </span>
                  <div className="trade-preview-side">
                    <span className="trade-preview-label">You receive</span>
                    <ResourcePile bundle={tradeWant} />
                  </div>
                </div>
                <div className="trade-columns">
                  <div>
                    <span className="section-label">You give</span>
                    <ResourceStepper
                      values={tradeGive}
                      max={maxGive}
                      onChange={(r, n) => setTradeGive((g) => ({ ...g, [r]: n }))}
                    />
                  </div>
                  <div>
                    <span className="section-label">You receive</span>
                    <ResourceStepper
                      values={tradeWant}
                      max={maxWant}
                      onChange={(r, n) => setTradeWant((g) => ({ ...g, [r]: n }))}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ marginTop: 10 }}
                  disabled={!canPropose}
                  title={
                    !canPropose
                      ? "Add at least one card to give and one to receive"
                      : "Send this offer to the selected player"
                  }
                  onClick={() =>
                    send({
                      type: "OFFER_TRADE",
                      to: tradeTo,
                      give: toPartialOffer(tradeGive),
                      want: toPartialOffer(tradeWant),
                    })
                  }
                >
                  Propose trade
                </button>
              </div>
            </section>
          )}

          {game.phase === "MAIN" && (
            <section className="dock-card">
              <h3>Development</h3>
              <div className="build-cost-row card-muted" style={{ marginBottom: 6 }}>
                <span>Dev card cost</span>
                <ResourcePile bundle={COST_DEV} compact />
              </div>
              <div className="row" style={{ marginBottom: 8 }}>
                <button
                  type="button"
                  disabled={!affordDev}
                  title={!affordDev ? "Need 1 sheep, 1 wheat, and 1 ore" : "Draw a development card"}
                  onClick={() => send({ type: "BUY_DEV_CARD" })}
                >
                  Buy dev card
                </button>
              </div>
              <ul className="dev-list">
                {game.devHands[playerIndex].map((c, i) => {
                  const blocked = c.boughtOnTurn === game.turnNumber || game.devPlayedThisTurn;
                  return (
                    <li key={c.id}>
                      <span className="dev-kind">{c.kind}</span>
                      {c.kind === "knight" && (
                        <button type="button" disabled={blocked} onClick={() => send({ type: "PLAY_KNIGHT", handIndex: i })}>
                          Play
                        </button>
                      )}
                      {c.kind === "road_building" && (
                        <button
                          type="button"
                          disabled={blocked}
                          onClick={() => send({ type: "PLAY_ROAD_BUILDING", handIndex: i })}
                        >
                          Play
                        </button>
                      )}
                      {c.kind === "monopoly" && (
                        <>
                          <select value={monoPick} onChange={(e) => setMonoPick(e.target.value as Resource)}>
                            {RESOURCES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={blocked}
                            onClick={() => send({ type: "PLAY_MONOPOLY", handIndex: i, resource: monoPick })}
                          >
                            Play
                          </button>
                        </>
                      )}
                      {c.kind === "year_of_plenty" && (
                        <>
                          <select value={yop[0]} onChange={(e) => setYop([e.target.value as Resource, yop[1]])}>
                            {RESOURCES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <select value={yop[1]} onChange={(e) => setYop([yop[0], e.target.value as Resource])}>
                            {RESOURCES.map((r) => (
                              <option key={`b-${r}`} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={blocked}
                            onClick={() => send({ type: "PLAY_YEAR_OF_PLENTY", handIndex: i, picks: yop })}
                          >
                            Play
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
