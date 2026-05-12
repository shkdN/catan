import { motion } from "framer-motion";
import type { GameCommand, PlayerColorIndex, Resource } from "@catan/shared";
import { RESOURCES } from "@catan/shared";
import type { GameState } from "@catan/engine";
import { ArrowDown, ArrowUp, Check, User, Users, X } from "lucide-react";
import { colorSlotForPlayer, PLAYER_ACCENT } from "../playerColorTheme";
import { ResourceStack } from "./ResourceStack";

function TradeBundle({ bundle }: { bundle: Partial<Record<Resource, number>> }) {
  const items = RESOURCES.filter((r) => (bundle[r] ?? 0) > 0);
  if (items.length === 0) {
    return <span className="map-trade-bundle-empty card-muted">—</span>;
  }
  return (
    <span className="map-trade-bundle">
      {items.map((r) => {
        const n = bundle[r] ?? 0;
        return (
          <ResourceStack
            key={r}
            resource={r}
            count={n}
            size="sm"
            title={n > 1 ? `${n}× ${r}` : r}
          />
        );
      })}
    </span>
  );
}

type Props = {
  game: GameState;
  viewerIndex: number;
  playerNames: string[];
  playerColorIndices?: PlayerColorIndex[];
  send: (c: GameCommand) => void;
};

export function MapTradeOfferOverlay({ game, viewerIndex, playerNames, playerColorIndices, send }: Props) {
  const offer = game.tradeOffer;
  if (!offer) return null;

  const fromName = playerNames[offer.from] ?? `Player ${offer.from}`;
  const fromColor = PLAYER_ACCENT[colorSlotForPlayer(offer.from, playerColorIndices)]!;
  const isFrom = offer.from === viewerIndex;
  const isBroadcast = offer.kind === "broadcast";
  const toIndex = offer.kind === "direct" ? offer.to : undefined;
  const toName = offer.kind === "direct" ? (playerNames[toIndex ?? -1] ?? `Player ${toIndex}`) : "Everyone";
  const toColor =
    offer.kind === "direct" && typeof toIndex === "number"
      ? PLAYER_ACCENT[colorSlotForPlayer(toIndex, playerColorIndices)]!
      : "#9aa0a6";
  const isTo = offer.kind === "direct" && toIndex === viewerIndex;
  const isWatcher = isBroadcast ? !isFrom : !isFrom && !isTo;
  const accepted = offer.kind === "broadcast" ? (offer.accepted ?? []) : [];
  const rejected = offer.kind === "broadcast" ? (offer.rejected ?? []) : [];
  const viewerAccepted = offer.kind === "broadcast" ? accepted.includes(viewerIndex) : false;
  const viewerRejected = offer.kind === "broadcast" ? rejected.includes(viewerIndex) : false;
  const responseRows =
    offer.kind === "broadcast"
      ? Array.from({ length: game.playerCount }, (_, p) => p)
          .filter((p) => p !== offer.from)
          .map((p) => {
            const name = playerNames[p] ?? `Player ${p}`;
            const status = accepted.includes(p) ? "Accepted" : rejected.includes(p) ? "Rejected" : "Pending";
            return { p, name, status };
          })
      : [];

  const viewerInvolved = isFrom || isTo || (isBroadcast && !isFrom);
  const giveLabel = viewerInvolved ? (isFrom ? "You give" : "You get") : `${fromName} gives`;
  const wantLabel = viewerInvolved ? (isFrom ? "You get" : "You give") : isBroadcast ? "Accepter gives" : `${toName} gives`;

  return (
    <motion.div
      className="map-trade-overlay"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.32, ease: [0.2, 0, 0, 1] }}
    >
      <motion.div
        className="map-trade-card"
        initial={{ scale: 0.94, y: 8, opacity: 0.7 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, y: 6, opacity: 0 }}
        transition={{ duration: 0.5, ease: [0.2, 0, 0.2, 1] }}
      >
        <div className="map-trade-rows">
          <div className="map-trade-row">
            <div className="map-trade-avatar" style={{ borderColor: fromColor }} aria-hidden title={fromName}>
              {offer.from === viewerIndex ? <User size={20} strokeWidth={2.2} /> : <Users size={20} strokeWidth={2.2} />}
            </div>
            <ArrowDown className="map-trade-arrow map-trade-arrow--give" size={18} aria-hidden />
            <div className="map-trade-pile">
              <span className="map-trade-label">{giveLabel}</span>
              <TradeBundle bundle={offer.give} />
            </div>
          </div>
          <div className="map-trade-row">
            <div className="map-trade-avatar" style={{ borderColor: toColor }} aria-hidden title={toName}>
              {isTo ? <User size={20} strokeWidth={2.2} /> : <Users size={20} strokeWidth={2.2} />}
            </div>
            <ArrowUp className="map-trade-arrow map-trade-arrow--want" size={18} aria-hidden />
            <div className="map-trade-pile">
              <span className="map-trade-label">{wantLabel}</span>
              <TradeBundle bundle={offer.want} />
            </div>
          </div>
        </div>
        <div className="map-trade-actions">
          {isWatcher && (
            <p className="map-trade-watcher card-muted">
              {isBroadcast ? (
                <>
                  Broadcast offer from {fromName}.
                </>
              ) : (
                <>
                  Between {fromName} and {toName}.
                </>
              )}
            </p>
          )}

          {isTo && (
            <>
              <button
                type="button"
                className="map-trade-btn map-trade-btn--accept"
                title="Accept trade"
                onClick={() => send({ type: "ACCEPT_TRADE" })}
              >
                <Check size={20} strokeWidth={2.5} aria-hidden />
                <span>Accept</span>
              </button>
              <button
                type="button"
                className="map-trade-btn map-trade-btn--reject"
                title="Reject trade"
                onClick={() => send({ type: "REJECT_TRADE" })}
              >
                <X size={20} strokeWidth={2.5} aria-hidden />
                <span>Reject</span>
              </button>
            </>
          )}

          {isBroadcast && !isFrom && !isTo && (
            <>
              <button
                type="button"
                className="map-trade-btn map-trade-btn--accept"
                title={viewerAccepted ? "You already accepted" : "Accept trade"}
                onClick={() => send({ type: "ACCEPT_TRADE" })}
                disabled={viewerAccepted}
              >
                <Check size={20} strokeWidth={2.5} aria-hidden />
                <span>{viewerAccepted ? "Accepted" : "Accept"}</span>
              </button>
              <button
                type="button"
                className="map-trade-btn map-trade-btn--reject"
                title={viewerRejected ? "You already rejected" : "Reject trade"}
                onClick={() => send({ type: "REJECT_TRADE" })}
                disabled={viewerRejected}
              >
                <X size={20} strokeWidth={2.5} aria-hidden />
                <span>{viewerRejected ? "Rejected" : "Reject"}</span>
              </button>
            </>
          )}

          {isFrom && (
            <>
              {isBroadcast && (
                <div className="map-trade-responses" aria-label="Trade responses">
                  {responseRows.map((r) => (
                    <div key={r.p} className="map-trade-response-row">
                      <span className="map-trade-response-name">{r.name}</span>
                      <span className={`map-trade-response-status map-trade-response-status--${r.status.toLowerCase()}`}>
                        {r.status}
                      </span>
                      {r.status === "Accepted" && (
                        <button
                          type="button"
                          className="map-trade-btn map-trade-btn--accept map-trade-btn--compact"
                          title={`Complete trade with ${r.name}`}
                          onClick={() => send({ type: "COMPLETE_TRADE_WITH", partner: r.p })}
                        >
                          <Check size={18} strokeWidth={2.5} aria-hidden />
                          <span>Choose</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="map-trade-btn map-trade-btn--cancel"
                onClick={() => send({ type: "CANCEL_TRADE" })}
              >
                {isBroadcast ? "Cancel broadcast" : "Cancel offer"}
              </button>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
