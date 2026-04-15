import { useMemo, useState } from "react";
import type { Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import { playerHarborPrivileges, totalCards } from "@catan/engine";
import { listMaritimeOptions } from "../maritimeUtils";
import { bagTotal, emptyResourceBag, toPartialOffer } from "../tradeDraft";
import type { GameDockSharedProps } from "../gameDockProps";
import { ResourcePile } from "./ResourcePile";
import { ResourceStepper } from "./ResourceStepper";
import { Select } from "./Select";

type Props = GameDockSharedProps;

export function GameDockSidebar({
  game,
  playerIndex,
  active,
  send,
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
  const [tradeTab, setTradeTab] = useState<"bank" | "players">("players");
  const [selectedMaritime, setSelectedMaritime] = useState<{
    give: Resource;
    giveAmount: number;
    take: Resource;
  } | null>(null);
  const [maritimeQty, setMaritimeQty] = useState(1);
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
  const broadcastTrade = tradeTo === -1;
  const partnerTotal = broadcastTrade ? 0 : totalCards(game.resources[tradeTo] ?? emptyResourceBag());
  const maxGive = useMemo(() => ({ ...myRes }), [myRes]);
  /** Opponents' hands are hidden; server still validates trades. */
  const maxWant = useMemo(
    () => Object.fromEntries(RESOURCES.map((r) => [r, 19])) as Record<Resource, number>,
    [],
  );
  const canPropose = bagTotal(tradeGive) >= 1 && bagTotal(tradeWant) >= 1;
  /** Trade + dev cards from the deck are only usable in MAIN on your turn; panels stay visible otherwise. */
  const canUseTradeDev = active && game.phase === "MAIN";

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

      <div className="dock-grid dock-grid-sidebar">
        <section className="dock-card">
          <h3>Development</h3>
          <p className="card-muted" style={{ margin: "0 0 8px", fontSize: "0.78rem" }}>
            Buy new cards from the <strong>Dev card</strong> button in the bar below.
          </p>
          <ul className="dev-list">
            {game.devHands[playerIndex].map((c, i) => {
              const blocked =
                !canUseTradeDev || c.boughtOnTurn === game.turnNumber || game.devPlayedThisTurn;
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
                      <select
                        value={monoPick}
                        disabled={blocked}
                        onChange={(e) => setMonoPick(e.target.value as Resource)}
                      >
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
                      <select
                        value={yop[0]}
                        disabled={blocked}
                        onChange={(e) => setYop([e.target.value as Resource, yop[1]])}
                      >
                        {RESOURCES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <select
                        value={yop[1]}
                        disabled={blocked}
                        onChange={(e) => setYop([yop[0], e.target.value as Resource])}
                      >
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

        <details className="chat-stub dock-trade-details">
          <summary>Trade</summary>
          <div className="dock-trade-details-body">
            {!canUseTradeDev && (
              <p className="card-muted" style={{ margin: "0 0 8px", fontSize: "0.78rem" }}>
                {active
                  ? "Unavailable until the main trade & build phase (e.g. finish robber or discard steps first)."
                  : "Available on your turn during the main phase."}
              </p>
            )}
            <p className="harbor-line card-muted">{harborText}</p>
            <div className="trade-tabs" role="tablist" aria-label="Trade tabs">
              <button
                type="button"
                className={`trade-tab-btn ${tradeTab === "bank" ? "is-active" : ""}`}
                role="tab"
                aria-selected={tradeTab === "bank"}
                onClick={() => setTradeTab("bank")}
              >
                Bank
              </button>
              <button
                type="button"
                className={`trade-tab-btn ${tradeTab === "players" ? "is-active" : ""}`}
                role="tab"
                aria-selected={tradeTab === "players"}
                onClick={() => setTradeTab("players")}
              >
                Players
              </button>
            </div>

            {tradeTab === "bank" && (
              <div role="tabpanel" aria-label="Bank trade">
                <p className="section-label">Bank (maritime)</p>
                {selectedMaritime && (
                  <div className="trade-domestic" style={{ marginTop: 0 }}>
                    <div className="trade-preview-bar" style={{ marginBottom: 8 }}>
                      <div className="trade-preview-side">
                        <span className="trade-preview-label">You give</span>
                        <ResourcePile
                          bundle={{ [selectedMaritime.give]: selectedMaritime.giveAmount * maritimeQty }}
                        />
                      </div>
                      <span className="trade-preview-mid" aria-hidden>
                        ⇄
                      </span>
                      <div className="trade-preview-side">
                        <span className="trade-preview-label">You receive</span>
                        <ResourcePile bundle={{ [selectedMaritime.take]: maritimeQty }} />
                      </div>
                    </div>
                    <label className="field" style={{ width: "100%" }}>
                      <span>Amount</span>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, Math.floor((myRes[selectedMaritime.give] ?? 0) / selectedMaritime.giveAmount))}
                        value={maritimeQty}
                        disabled={!canUseTradeDev}
                        onChange={(e) => {
                          const max = Math.max(
                            1,
                            Math.floor((myRes[selectedMaritime.give] ?? 0) / selectedMaritime.giveAmount),
                          );
                          const raw = Number(e.target.value) || 1;
                          setMaritimeQty(Math.min(max, Math.max(1, raw)));
                        }}
                      />
                    </label>
                    <div className="row" style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={
                          !canUseTradeDev ||
                          maritimeQty < 1 ||
                          (myRes[selectedMaritime.give] ?? 0) < selectedMaritime.giveAmount * maritimeQty
                        }
                        title={!canUseTradeDev ? "Only during your turn in the main phase" : "Confirm maritime trade"}
                        onClick={() => {
                          const giveTotal = selectedMaritime.giveAmount * maritimeQty;
                          const takeTotal = maritimeQty;
                          send({
                            type: "MARITIME_TRADE",
                            give: selectedMaritime.give,
                            giveAmount: giveTotal,
                            take: selectedMaritime.take,
                            takeAmount: takeTotal,
                          });
                          setSelectedMaritime(null);
                          setMaritimeQty(1);
                        }}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        disabled={!canUseTradeDev}
                        onClick={() => {
                          setSelectedMaritime(null);
                          setMaritimeQty(1);
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                <div className="maritime-grid colonist-maritime">
                  {maritime.map((opt) => (
                    <button
                      key={`${opt.give}-${opt.giveAmount}-${opt.take}`}
                      type="button"
                      className="maritime-trade-btn"
                      disabled={!canUseTradeDev}
                      title={
                        !canUseTradeDev
                          ? "Only during your turn in the main phase"
                          : `Select: trade ${opt.giveAmount} ${opt.give} for 1 ${opt.take} from the bank`
                      }
                      onClick={() => {
                        setSelectedMaritime({ give: opt.give, giveAmount: opt.giveAmount, take: opt.take });
                        setMaritimeQty(1);
                      }}
                    >
                      <span className="maritime-trade-inner">
                        <ResourcePile bundle={{ [opt.give]: opt.giveAmount }} compact />
                        <span className="maritime-arrow">→</span>
                        <ResourcePile bundle={{ [opt.take]: 1 }} compact />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tradeTab === "players" && (
              <div role="tabpanel" aria-label="Player trade">
                <p className="section-label">Offer players</p>
                <div className="trade-domestic">
                  <label className="field">
                    <span>Partner</span>
                    <Select
                      value={tradeTo}
                      disabled={!canUseTradeDev}
                      onChange={(e) => setTradeTo(Number(e.target.value))}
                    >
                      <option value={-1}>Everyone (broadcast)</option>
                      {Array.from({ length: game.playerCount }, (_, p) => p)
                        .filter((p) => p !== playerIndex)
                        .map((p) => (
                          <option key={p} value={p}>
                            {playerNames[p] ?? `Player ${p}`}
                          </option>
                        ))}
                    </Select>
                  </label>
                  <p className="partner-hand-hint card-muted">
                    {broadcastTrade ? (
                      <>Offer will be shown to everyone.</>
                    ) : (
                      <>
                        They hold <strong>{partnerTotal}</strong> resource cards (exact mix hidden).
                      </>
                    )}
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
                        disabled={!canUseTradeDev}
                        onChange={(r, n) => setTradeGive((g) => ({ ...g, [r]: n }))}
                      />
                    </div>
                    <div>
                      <span className="section-label">You receive</span>
                      <ResourceStepper
                        values={tradeWant}
                        max={maxWant}
                        disabled={!canUseTradeDev}
                        onChange={(r, n) => setTradeWant((g) => ({ ...g, [r]: n }))}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ marginTop: 10 }}
                    disabled={!canUseTradeDev || !canPropose}
                    title={
                      !canUseTradeDev
                        ? "Only during your turn in the main phase"
                        : !canPropose
                          ? "Add at least one card to give and one to receive"
                          : "Send this offer to the selected player"
                    }
                    onClick={() => {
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
                      setTradeGive(emptyResourceBag());
                      setTradeWant(emptyResourceBag());
                    }}
                  >
                    {broadcastTrade ? "Broadcast trade" : "Propose trade"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </details>
      </div>
    </div>
  );
}
