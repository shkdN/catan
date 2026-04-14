import type { GameCommand } from "@catan/shared";
import type { GameState } from "@catan/engine";
import { ArrowDown, ArrowUp, Check, User, Users, X } from "lucide-react";
import { ResourcePile } from "./ResourcePile";

const PLAYER_ACCENT = ["#e53935", "#1e88e5", "#fdd835", "#43a047"];

type Props = {
  game: GameState;
  viewerIndex: number;
  playerNames: string[];
  send: (c: GameCommand) => void;
};

export function MapTradeOfferOverlay({ game, viewerIndex, playerNames, send }: Props) {
  const offer = game.tradeOffer;
  if (!offer) return null;

  const fromName = playerNames[offer.from] ?? `Player ${offer.from}`;
  const toName = playerNames[offer.to] ?? `Player ${offer.to}`;
  const fromColor = PLAYER_ACCENT[offer.from % PLAYER_ACCENT.length]!;
  const toColor = PLAYER_ACCENT[offer.to % PLAYER_ACCENT.length]!;
  const isFrom = offer.from === viewerIndex;
  const isTo = offer.to === viewerIndex;
  const isWatcher = !isFrom && !isTo;

  return (
    <div
      className="map-trade-overlay"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="map-trade-card">
        <div className="map-trade-rows">
          <div className="map-trade-row">
            <div className="map-trade-avatar" style={{ borderColor: fromColor }} aria-hidden title={fromName}>
              {offer.from === viewerIndex ? <User size={20} strokeWidth={2.2} /> : <Users size={20} strokeWidth={2.2} />}
            </div>
            <ArrowDown className="map-trade-arrow map-trade-arrow--give" size={18} aria-hidden />
            <div className="map-trade-pile">
              <span className="map-trade-label">{fromName} gives</span>
              <ResourcePile bundle={offer.give} compact />
            </div>
          </div>
          <div className="map-trade-row">
            <div className="map-trade-avatar" style={{ borderColor: toColor }} aria-hidden title={toName}>
              {offer.to === viewerIndex ? <User size={20} strokeWidth={2.2} /> : <Users size={20} strokeWidth={2.2} />}
            </div>
            <ArrowUp className="map-trade-arrow map-trade-arrow--want" size={18} aria-hidden />
            <div className="map-trade-pile">
              <span className="map-trade-label">{toName} gives</span>
              <ResourcePile bundle={offer.want} compact />
            </div>
          </div>
        </div>
        <div className="map-trade-actions">
          {isWatcher && <p className="map-trade-watcher card-muted">Between {fromName} and {toName}.</p>}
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
          {isFrom && (
            <button type="button" className="map-trade-btn map-trade-btn--cancel" onClick={() => send({ type: "CANCEL_TRADE" })}>
              Cancel offer
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
