import { useMemo } from "react";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import { canPay, COST_DEV, playerHarborPrivileges } from "@catan/engine";
import { listMaritimeOptions } from "../maritimeUtils";
import { bagTotal, emptyResourceBag, toPartialOffer } from "../tradeDraft";
import type { GameDockSharedProps } from "../gameDockProps";
import { ResourcePile } from "./ResourcePile";
import { ResourceStepper } from "./ResourceStepper";

type Props = GameDockSharedProps;

export function GameDockSidebar({
  game,
  playerIndex,
  active,
  send,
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
  const maxGive = useMemo(() => ({ ...myRes }), [myRes]);
  const maxWant = useMemo(() => ({ ...partnerRes }), [partnerRes]);
  const canPropose = bagTotal(tradeGive) >= 1 && bagTotal(tradeWant) >= 1;

  const affordDev = canPay(myRes, COST_DEV);

  return (
    <div className="dock-sidebar-inner">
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

      {active && (
        <div className="dock-grid dock-grid-sidebar">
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
